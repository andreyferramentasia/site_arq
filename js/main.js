// Ponto de entrada: monta a cena, conecta interface ↔ 3D e roda o loop.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createRenderer, Pipeline } from './engine/renderer.js';
import { proceduralTextures, leafAtlas } from './engine/textures.js';
import { createMaterials, U, FOLIAGE_U } from './engine/materials.js';
import { loadPBR, PBR_SETS } from './engine/pbr.js';
import { isTouch } from './engine/quality.js';
import { Buckets } from './world/builder.js';
import { Foliage } from './world/vegetation.js';
import { buildArchitecture, buildBlobs, poolCurve } from './world/architecture.js';
import { buildModels } from './world/models.js';
import { buildShowLights } from './world/showlights.js';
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
const atlas = leafAtlas(tier.tex);                            // canvas (rápido)
const T = await texturesP;
const M = createMaterials(T, atlas, tier);
const B = new Buckets(), F = new Foliage(tier.foliage), OBST = [], BLOBS = [];
// plantas fotorrealistas: só nos níveis médio/alto (no celular economiza ~12 MB); ?plants=0 desliga
const P = tier.name !== 'low' && new URLSearchParams(location.search).get('plants') !== '0' ? new RealPlants(scene) : null;
const arch = buildArchitecture({ scene, B, M, F, P, tier, OBST, BLOBS, projectImg: PROJECTS[0].img });
for (const [k, [, s]] of Object.entries(PBR_SETS)) B.uvWorld[k] = s;   // textura PBR em escala de mundo
const picks = buildModels({ scene, B, M, F, projects: PROJECTS, OBST, BLOBS });
const show = buildShowLights({ scene, B, projects: PROJECTS, tier });
B.build(scene, M, { noShadow: ['glow', 'down', 'mqRail'], noCast: ['soil', 'lawn'] });
F.build(scene, M);
buildBlobs(scene, M, BLOBS);
scene.updateMatrixWorld(true);
scene.traverse(o => { if (o.isMesh || o.isLineSegments) o.matrixAutoUpdate = false; });   // cena estática

const pipe = new Pipeline(renderer, scene, camera, tier);
if (arch.mirror) { pipe.mirror = arch.mirror; pipe.resize(); }
let foliageLOD = 1;
pipe.onDegrade = () => {   // FPS muito baixo: desliga o que mais pesa, em etapas
  if (arch.mirror?.visible) { arch.mirror.visible = false; for (const m of [M.floor, M.water]) { m.transparent = false; m.opacity = 1; m.needsUpdate = true; } }
  else if (pipe.useComposer) pipe.useComposer = false;
  else foliageLOD = .6;
  body.classList.add('lowfx');
};

/* ---------- luz do sol (2 ambientações) ---------- */
const SUN = {
  golden: { pos: [-38, 52, 28], color: 0xffcf98, i: 2.5, hemi: .55, exp: .95, fog: 0xe6d4bc },
  day: { pos: [-18, 66, 12], color: 0xfff3e2, i: 2.3, hemi: .7, exp: 1, fog: 0xe4e6e6 },
};
let sunMode = 'golden', bounceEnv = null;
function applySun() {
  const s = SUN[sunMode];
  sun.position.set(...s.pos); sun.color.set(s.color); sun.intensity = s.i;
  hemi.intensity = s.hemi; renderer.toneMappingExposure = s.exp; scene.fog.color.set(s.fog);
  sun.updateMatrixWorld(); sun.shadow.camera.updateProjectionMatrix();
  F.fullForShadow(); renderer.shadowMap.needsUpdate = true;
  FOLIAGE_U.uSunCol.value.copy(sun.color).multiplyScalar(s.i * .4);
}
/** "Luz rebatida": captura o próprio salão como ambiente (GI aproximada, 1x por mudança de luz). */
function bounce() {
  if (!tier.envBounce) return;
  const mv = arch.mirror?.visible; if (arch.mirror) arch.mirror.visible = false;
  const rt = pmrem.fromScene(scene, 0, .1, 450, { size: 128, position: new V3(0, 6, 6) });
  if (arch.mirror) arch.mirror.visible = mv;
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
  hint: () => ui.toast(isTouch ? 'Use o joystick para andar e arraste para olhar' : 'WASD para caminhar · arraste para olhar · clique nos projetos · ESC para sair'),
};
const hotspots = new Hotspots($('#hotspots'), [
  ...PROJECTS.map((p, i) => ({ name: p.name, sub: p.cat, pos: [p.x, p.hotspotY, p.z], action: () => actions.goToProject(i) })),
  ...EXTRA_HOTSPOTS.map(h => ({ ...h, action: h.action.startsWith('panel:') ? () => ui.openPanel(h.action.slice(6)) : () => rig.flyTo(new V3(...h.to), new V3(...h.look), 1.8, null, true) })),
]);
minimap = new Minimap($('#minimap'), { projects: PROJECTS, poolCurve, onProject: i => actions.goToProject(i) });

/* ---------- loop ---------- */
const clock = new THREE.Clock(), sunDir = new V3();
let lodT = 0;
function frame() {
  const raw = clock.getDelta(), dt = Math.min(raw, .05);
  U.time.value += dt;
  arch.sky.material.uniforms.uTime.value = U.time.value;
  T.waterNormal.offset.x += dt * .012; T.waterNormal.offset.y += dt * .007;
  rig.update(dt);
  sunDir.copy(sun.position).sub(sun.target.position).normalize().transformDirection(camera.matrixWorldInverse);
  FOLIAGE_U.uSunDir.value.copy(sunDir);
  if ((lodT -= dt) <= 0) { F.updateLOD(camera.position, foliageLOD * (tier.name === 'low' ? .75 : 1)); lodT = .25; }
  hotspots.update(camera);
  minimap.update(rig.C.pos, rig.C.yaw);
  pipe.render();
  pipe.adapt(raw);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) renderer.setAnimationLoop(null); else { clock.getDelta(); pipe.resetAdapt(); renderer.setAnimationLoop(frame); }
});

// pré-compila os shaders (sem travadas), faz 1 quadro, calcula a luz rebatida e mostra
rig.update(0);
try { await renderer.compileAsync(scene, camera); } catch (e) { /* segue */ }
frame();
bounce();
renderer.setAnimationLoop(frame);
requestAnimationFrame(() => { ui.ready(); setTimeout(() => ui.showCard(0), 900); });
// depois que a página apareceu: baixa as plantas reais, refaz a sombra e a luz rebatida
loadPBR(M, tier, ANI).then(ok => { if (ok) { pipe.render(); bounce(); } });
P?.load().then(ok => { if (!ok) return; F.fullForShadow(); renderer.shadowMap.needsUpdate = true; renderer.compileAsync?.(scene, camera).finally(() => { pipe.render(); bounce(); }); });
window.__castro = { renderer, scene, tier, pipe, rig, F, M, P, show };   // útil para depurar no console
