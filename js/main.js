// Ponto de entrada: monta a cena, conecta interface ↔ 3D e roda o loop.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createRenderer, Pipeline } from './engine/renderer.js';
import { proceduralTextures } from './engine/textures.js';
import { createMaterials, U, FOLIAGE_U } from './engine/materials.js';
import { loadPBR, PBR_SETS } from './engine/pbr.js';
import { isTouch } from './engine/quality.js';
import { Buckets } from './world/builder.js';
import { buildArchitecture, buildBlobs, poolCurve } from './world/architecture.js';
import { buildModels } from './world/models.js';
import { buildShowLights } from './world/showlights.js';
import { buildPavilions } from './world/pavilions.js';
import { buildCafe } from './world/furniture.js';
import { CAFE } from './world/layout.js';
import { RealPlants } from './world/realplants.js';
import { CameraRig } from './controls.js';
import { Hotspots, Minimap } from './overlay.js';
import { initUI } from './ui.js';
import { toggleSound } from './audio.js';
import { PROJECTS, EXTRA_HOTSPOTS } from './data.js';

const $ = s => document.querySelector(s), body = document.body, V3 = THREE.Vector3;
let rig = null, minimap = null;

/* ---------- interface (funciona mesmo sem WebGL) ---------- */
const actions = {
  goToProject: i => { ui.showCard(i); rig?.goToProject(PROJECTS[i]); },
  enterExplore: () => rig?.enterExplore(),
  exitExplore: () => rig?.exitExplore(),
  step: i => { if (!rig) return; rig.exitExplore(true); rig.startStep(i); },
  toggleSun: () => toggleSun(),
  toggleSound,
  toggleMap: () => minimap?.toggle(),
};
const ui = initUI(actions);
if (isTouch) body.classList.add('touch');

/* ---------- renderizador ---------- */
const canvas = $('#gl');
let renderer, tier;
try { ({ renderer, tier } = createRenderer(canvas)); }
catch (err) { canvas.remove(); ui.ready(); ui.showCard(0); throw err; }
if (tier.name === 'low') body.classList.add('lowfx');
ui.setQuality(tier.name);
const ANI = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe6d4bc, 50, 170);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .4;
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .1, 600);

const hemi = new THREE.HemisphereLight(0xe8f0ff, 0xbfa882, .55);
const sun = new THREE.DirectionalLight(0xffcf98, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(tier.shadow, tier.shadow);
Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 5, far: 200 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .045; sun.shadow.radius = 3;
scene.add(hemi, sun, sun.target);

/* ---------- construção ---------- */
const texturesP = proceduralTextures(tier, ANI);              // worker em paralelo
const T = await texturesP;
const M = createMaterials(T, tier);
const B = new Buckets(), OBST = [], BLOBS = [];
// todas as plantas são modelos reais (assets/models), em qualquer aparelho; o nível só muda a quantidade
const P = new RealPlants(scene, { light: tier.name === 'low', lod: { high: 0, medium: 1, low: 2 }[tier.name] });
const arch = buildArchitecture({ scene, B, M, P, tier, OBST, BLOBS, projectImg: PROJECTS[0].img });
for (const [k, [, s]] of Object.entries(PBR_SETS)) B.uvWorld[k] = s;   // textura PBR em escala de mundo
const picks = buildModels({ scene, B, M, P, projects: PROJECTS, OBST, BLOBS });
const cafeP = buildCafe({ scene, sets: CAFE, OBST, BLOBS });   // cafeteria (carrega em paralelo)
buildPavilions({ scene, B, M, P, projects: PROJECTS, OBST });
const show = buildShowLights({ scene, B, projects: PROJECTS, tier });
B.build(scene, M, { noShadow: ['glow', 'down', 'mqRail'], noCast: ['soil', 'lawn'] });
buildBlobs(scene, M, BLOBS);
scene.updateMatrixWorld(true);
scene.traverse(o => { if (o.isMesh || o.isLineSegments) o.matrixAutoUpdate = false; });   // cena estática

const pipe = new Pipeline(renderer, scene, camera, tier);
if (arch.mirror) { pipe.mirror = arch.mirror; pipe.resize(); }

/* ---------- luz do sol (2 ambientações) ---------- */
const SUN = {
  golden: { pos: [-38, 52, 28], color: 0xffcf98, i: 2.5, hemi: .55, ground: 0xbfa882, exp: .95, fog: 0xe6d4bc },
  day: { pos: [34, 58, -14], color: 0xfffaf2, i: 2.5, hemi: .78, ground: 0xdcd8d0, exp: 1.04, fog: 0xeef0f0 },   // manhã: luz branca (padrão)
};
let sunMode = 'day', bounceEnv = null;   // abre com a luz branca da manhã
function applySun() {
  const s = SUN[sunMode];
  sun.position.set(...s.pos); sun.color.set(s.color); sun.intensity = s.i;
  hemi.intensity = s.hemi; hemi.groundColor.set(s.ground); renderer.toneMappingExposure = s.exp; scene.fog.color.set(s.fog);
  sun.updateMatrixWorld(); sun.shadow.camera.updateProjectionMatrix();
  renderer.shadowMap.needsUpdate = true;
  FOLIAGE_U.uSunCol.value.copy(sun.color).multiplyScalar(s.i * .4);
}
/** "Luz rebatida": captura o próprio salão como ambiente (GI aproximada, 1x por mudança de luz). */
function bounce() {
  if (!tier.envBounce) return;
  const mv = arch.mirror?.visible; if (arch.mirror) arch.mirror.visible = false; const cv = arch.ceilMirror?.visible; if (arch.ceilMirror) arch.ceilMirror.visible = false; const zv = arch.mzMirror?.visible; if (arch.mzMirror) arch.mzMirror.visible = false;
  const rt = pmrem.fromScene(scene, 0, .1, 450, { size: 128, position: new V3(0, 6, 6) });
  if (arch.mirror) arch.mirror.visible = mv; if (arch.ceilMirror) arch.ceilMirror.visible = cv; if (arch.mzMirror) arch.mzMirror.visible = zv;
  bounceEnv?.dispose(); bounceEnv = rt;
  scene.environment = rt.texture; scene.environmentIntensity = .75;
}
function toggleSun() { sunMode = sunMode === 'golden' ? 'day' : 'golden'; applySun(); pipe.render(); bounce(); return sunMode; }
applySun();

/* ---------- câmera, hotspots, minimapa ---------- */
rig = new CameraRig({ camera, canvas, obstacles: OBST, picks, joyEl: $('#joy') });
rig.on = {
  mode: m => ui.setMode(m),
  step: i => ui.setStep(i),
  pick: i => actions.goToProject(i),
  progress: p => ui.setProgress(p),
  arrive: i => ui.showCard(i),
  hint: () => ui.toast(isTouch ? 'Use o joystick para andar e arraste para olhar' : 'WASD para caminhar · arraste para olhar · clique nos projetos · ESC para sair'),
};
const hotspots = new Hotspots($('#hotspots'), [
  ...PROJECTS.map((p, i) => ({ name: p.name, sub: p.cat, pos: [p.x, p.hotspotY, p.z], action: () => actions.goToProject(i) })),
  ...EXTRA_HOTSPOTS.map(h => ({ ...h, action: h.action.startsWith('panel:') ? () => ui.openPanel(h.action.slice(6)) : () => rig.flyTo(new V3(...h.to), new V3(...h.look), 1.8, null, true) })),
]);
minimap = new Minimap($('#minimap'), { projects: PROJECTS, poolCurve, onProject: i => actions.goToProject(i) });

/* ---------- passeio automático: sem mexer no site por IDLE_S segundos, caminha por todos os projetos ---------- */
const IDLE_S = 20;
let idle = 0;
const wake = () => { idle = 0; rig.stopAuto(); };
for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, wake, { capture: true, passive: true });

/* ---------- loop ---------- */
const clock = new THREE.Clock(), sunDir = new V3();
function frame() {
  const raw = clock.getDelta(), dt = Math.min(raw, .05);
  U.time.value += dt;
  idle += dt;
  if (idle > IDLE_S && !ui.isPanelOpen() && !ui.isMenuOpen()) rig.startAuto(PROJECTS);
  arch.sky.material.uniforms.uTime.value = U.time.value;
  T.waterNormal.offset.x += dt * .012; T.waterNormal.offset.y += dt * .007;
  rig.update(dt);
  sunDir.copy(sun.position).sub(sun.target.position).normalize().transformDirection(camera.matrixWorldInverse);
  FOLIAGE_U.uSunDir.value.copy(sunDir);
  hotspots.update(camera);
  minimap.update(rig.C.pos, rig.C.yaw);
  pipe.render();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) renderer.setAnimationLoop(null); else { clock.getDelta(); renderer.setAnimationLoop(frame); }
});

// pré-compila os shaders (sem travadas), faz 1 quadro, calcula a luz rebatida e mostra
rig.update(0);
try { await renderer.compileAsync(scene, camera); } catch (e) { /* segue */ }
frame();
bounce();
renderer.setAnimationLoop(frame);
requestAnimationFrame(() => ui.ready());   // o card do projeto só abre ao clicar (aberto na entrada, tampava a logo)
// depois que a página apareceu: carrega as plantas (assets/models), refaz a sombra e a luz rebatida
loadPBR(M, tier, ANI).then(ok => { if (ok) { pipe.render(); bounce(); } });
cafeP.then(ok => { if (ok) { renderer.shadowMap.needsUpdate = true; pipe.render(); } });
P.load().then(ok => { if (!ok) return; renderer.shadowMap.needsUpdate = true; renderer.compileAsync?.(scene, camera).finally(() => { pipe.render(); bounce(); }); });
window.__castro = { renderer, scene, tier, pipe, rig, M, P, show };   // útil para depurar no console
