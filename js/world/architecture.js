import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, flipFaces, extrudeUp } from './builder.js';
import { canvasTex } from '../engine/textures.js';
import { R, rnd } from '../rand.js';
import { RAD, H, MZ_Y, MZ_R, MZ_T, FLARE_R, COLUMNS, SKYLIGHTS, POOL, POOL_W, WALL, PLANTERS, CENTRAL_GARDEN, PODS } from './layout.js';

const V3 = THREE.Vector3, PI = Math.PI;

/* ---------- lago ---------- */
export const poolCurve = new THREE.CatmullRomCurve3(POOL.map(([x, z]) => new V3(x, 0, z)));
export const poolOff = t => POOL_W * Math.pow(Math.sin(PI * t), .55);
function poolSide(extra, ext, sign, N = 160) {
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = poolCurve.getPointAt(t), tg = poolCurve.getTangentAt(t), n = new V3(-tg.z, 0, tg.x);
    const q = p.clone().addScaledVector(n, sign * (poolOff(t) + extra));
    if (i === 0) q.addScaledVector(tg, -ext); if (i === N) q.addScaledVector(tg, ext);
    pts.push(q);
  }
  return pts;
}
const poolOutline = (extra, ext) => [...poolSide(extra, ext, 1), ...poolSide(extra, ext, -1).reverse()];
const toV2 = pts => pts.map(p => new THREE.Vector2(p.x, -p.z));   // (x,z) do mundo → shape deitado

export function buildArchitecture({ scene, B, M, F, P, tier, OBST, BLOBS, projectImg }) {
  // P = plantas reais (Poly Haven) quando disponível; senão, vegetação procedural
  const out = {};

  /* ---------- piso + lago ---------- */
  const inner = poolOutline(0, 0), outer = poolOutline(.35, .4);
  const floorShape = new THREE.Shape(); floorShape.absarc(0, 0, RAD + .2, 0, PI * 2, false);
  floorShape.holes.push(new THREE.Path(toV2(inner)));
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(floorShape, 96).rotateX(-PI / 2), M.floor);
  floor.receiveShadow = true; floor.renderOrder = 1; scene.add(floor);
  const curb = new THREE.Shape(toV2(outer)); curb.holes.push(new THREE.Path(toV2(inner)));
  B.add('white', extrudeUp(curb, .3, 4));
  const water = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(toV2(inner))).rotateX(-PI / 2), M.water);
  water.position.y = -.004; water.receiveShadow = true; water.renderOrder = 1; scene.add(water);
  out.water = water;
  B.add('glow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(poolSide(1.05, 0, -1).filter((_, i) => i > 8 && i < 152)), 260, .04, 5));
  B.add('glow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(poolSide(.36, 0, 1).filter((_, i) => i > 10 && i < 150).map(p => p.setY(.3))), 260, .022, 4));
  for (let i = 0; i <= 30; i++) { const t = i / 30, p = poolCurve.getPointAt(t); OBST.push([p.x, p.z, poolOff(t) + .35]); }
  for (let t = .03; t < .97; t += .04 / Math.max(.5, tier.foliage)) {       // plantas na borda do lago
    const p = poolCurve.getPointAt(t), tg = poolCurve.getTangentAt(t), s = rnd() < .5 ? 1 : -1, n = new V3(-tg.z * s, 0, tg.x * s), o = poolOff(t) + .1;
    const px = p.x + n.x * o, pz = p.z + n.z * o;
    if (P) { const k = rnd(); if (k < .4) P.add('calathea', px, .3, pz, R(2.6, 3.4)); else if (k < .7) P.add('fern', px, .3, pz, R(3, 3.8)); else P.add('anthurium', px, .3, pz, R(2.4, 3.2)); }
    else if (rnd() < .3) F.fern(px, pz, .3, R(.8, 1.2), 7); else F.tropical(px, pz, .3, R(.7, 1.1), 12);
  }
  if (tier.mirror) {   // reflexo real no piso polido e na água (só em máquinas fortes)
    const m = new Reflector(new THREE.PlaneGeometry(2 * RAD, 2 * RAD), { textureWidth: 512, textureHeight: 512, color: 0x8f8a84, clipBias: .003 });
    m.rotation.x = -PI / 2; m.position.y = -.02; scene.add(m); out.mirror = m;
  }

  /* ---------- colunas-árvore ---------- */
  // perfil do topo escalado para FLARE_R (o raio final toca o teto exatamente em H)
  const k = (FLARE_R - .72) / (6.3 - .72);
  const prof = new THREE.SplineCurve([[.75, 0], [.66, 3], [.62, 6], [.72, 8.5], [1.1, 10.5], [2.0, 12.3], [3.4, 13.6], [5.0, 14.5], [6.3, H + .03]]
    .map(([r, y]) => new THREE.Vector2(y > 8 ? .72 + (r - .72) * k : r, y))).getPoints(44);
  const colGeo = new THREE.LatheGeometry(prof, 48);
  const ringY = H - .22, ringR = (() => { for (let i = 1; i < prof.length; i++) if (prof[i].y >= ringY) { const a = prof[i - 1], b = prof[i]; return a.x + (b.x - a.x) * (ringY - a.y) / (b.y - a.y); } return FLARE_R; })();
  for (const [x, z] of COLUMNS) {
    B.add('white', colGeo, mat(x, 0, z, 0, R(0, 6), 0));
    B.add('glow', new THREE.TorusGeometry(ringR + .02, .035, 5, 110).rotateX(PI / 2), mat(x, ringY, z));
    OBST.push([x, z, .75]); BLOBS.push([x, z, 2.2, 1]);
  }

  /* ---------- teto com claraboias ---------- */
  const ceil = new THREE.Shape(); ceil.absarc(0, 0, RAD + .3, 0, PI * 2, false);
  for (const [x, z, r] of SKYLIGHTS) { const h = new THREE.Path(); h.absarc(x, z, r, 0, PI * 2, true); ceil.holes.push(h); }
  B.add('white', new THREE.ShapeGeometry(ceil, 64).rotateX(PI / 2), mat(0, H, 0));
  const lines = [];
  for (const [x, z, r] of SKYLIGHTS) {
    B.add('white', flipFaces(new THREE.CylinderGeometry(r, r, .8, 72, 1, true)), mat(x, H + .4, z));
    B.add('glow', new THREE.TorusGeometry(r - .04, .035, 5, 130).rotateX(PI / 2), mat(x, H - .02, z));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 10, 0, PI * 2, 0, PI / 2), M.glass);
    dome.position.set(x, H + .8, z); dome.scale.y = .6; scene.add(dome);
    for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; for (let j = 0; j < 16; j++) { const v0 = j / 16 * PI / 2, v1 = (j + 1) / 16 * PI / 2;
      lines.push(x + Math.cos(a) * Math.cos(v0) * r, H + .8 + Math.sin(v0) * r * .6, z + Math.sin(a) * Math.cos(v0) * r, x + Math.cos(a) * Math.cos(v1) * r, H + .8 + Math.sin(v1) * r * .6, z + Math.sin(a) * Math.cos(v1) * r); } }
    for (let j = 1; j <= 5; j++) { const v = j / 6 * PI / 2; for (let i = 0; i < 56; i++) { const a0 = i / 56 * PI * 2, a1 = (i + 1) / 56 * PI * 2;
      lines.push(x + Math.cos(a0) * Math.cos(v) * r, H + .8 + Math.sin(v) * r * .6, z + Math.sin(a0) * Math.cos(v) * r, x + Math.cos(a1) * Math.cos(v) * r, H + .8 + Math.sin(v) * r * .6, z + Math.sin(a1) * Math.cos(v) * r); } }
    const strands = Math.round(r * 6 * Math.max(.5, tier.foliage));
    for (let k = 0; k < strands; k++) { const a = R(0, PI * 2), rr = r - R(.05, .35); F.vine(x + Math.cos(a) * rr, H - .05, z + Math.sin(a) * rr, R(1.2, 5.5), .17); }
  }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf2ede6, transparent: true, opacity: .85 }))); }

  /* ---------- mezanino (2º andar em anel) ---------- */
  const ring = new THREE.Shape(); ring.absarc(0, 0, RAD + .2, 0, PI * 2, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, MZ_R, 0, PI * 2, true); ring.holes.push(hole);
  B.add('white', extrudeUp(ring, MZ_T, 96), mat(0, MZ_Y - MZ_T, 0));
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(MZ_R + .12, MZ_R + .12, 1.05, 160, 1, true), M.glass); rail.position.y = MZ_Y + .52; scene.add(rail);
  B.add('white', new THREE.TorusGeometry(MZ_R + .12, .035, 6, 220).rotateX(PI / 2), mat(0, MZ_Y + 1.05, 0));
  for (let i = 0; i < 90; i++) { const a = i / 90 * PI * 2; B.add('white', new THREE.BoxGeometry(.04, 1.05, .04), mat(Math.cos(a) * (MZ_R + .12), MZ_Y + .52, Math.sin(a) * (MZ_R + .12))); }
  B.add('glow', new THREE.TorusGeometry(MZ_R + .05, .045, 5, 240).rotateX(PI / 2), mat(0, MZ_Y - MZ_T - .01, 0));
  const dl = new THREE.CircleGeometry(.11, 14).rotateX(PI / 2);
  for (const rr of [29.5, 33, 36.5, 40]) { const n = Math.round(PI * 2 * rr / 3.2); for (let i = 0; i < n; i++) { const a = (i + rr) / n * PI * 2; B.add('down', dl, mat(Math.cos(a) * rr, MZ_Y - MZ_T - .006, Math.sin(a) * rr)); } }
  const supN = 28, supR = MZ_R + 3.5;
  for (let i = 0; i < supN; i++) { const a = (i + .5) / supN * PI * 2, x = Math.cos(a) * supR, z = Math.sin(a) * supR;
    B.add('white', new THREE.CylinderGeometry(.28, .3, MZ_Y - MZ_T, 20), mat(x, (MZ_Y - MZ_T) / 2, z)); OBST.push([x, z, .3]); BLOBS.push([x, z, .9, .8]); }
  // jardineira contínua na borda do mezanino + plantas pendentes
  const trough = new THREE.Shape(); trough.absarc(0, 0, MZ_R + 1.3, 0, PI * 2, false);
  const th = new THREE.Path(); th.absarc(0, 0, MZ_R + .4, 0, PI * 2, true); trough.holes.push(th);
  B.add('white', extrudeUp(trough, .55, 96), mat(0, MZ_Y, 0));
  B.add('soil', new THREE.RingGeometry(MZ_R + .45, MZ_R + 1.25, 160, 1).rotateX(-PI / 2), mat(0, MZ_Y + .5, 0));
  const edgeN = Math.round(PI * 2 * MZ_R / 2.6);
  for (let i = 0; i < edgeN; i++) { const a = i / edgeN * PI * 2 + R(-.03, .03), rr = MZ_R + .85;
    if (rnd() < .25) F.fern(Math.cos(a) * rr, Math.sin(a) * rr, MZ_Y + .5, R(.7, 1), 6); else F.tropical(Math.cos(a) * rr, Math.sin(a) * rr, MZ_Y + .5, R(.6, .95), 9); }
  const vineN = Math.round(PI * 2 * MZ_R / 1.5 * Math.max(.5, tier.foliage));
  for (let i = 0; i < vineN; i++) { const a = i / vineN * PI * 2 + R(-.02, .02), rr = MZ_R - R(.05, .25); F.vine(Math.cos(a) * rr, MZ_Y + .35, Math.sin(a) * rr, R(1.2, 4.2), .15); }
  for (let i = 0; i < 12; i++) {   // vasos com palmeiras e folhagens no mezanino
    const a = i / 12 * PI * 2 + .2, rr = R(32, 38), x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    B.add('white', new THREE.CylinderGeometry(.75, .6, .8, 28), mat(x, MZ_Y + .4, z)); B.add('soil', new THREE.CircleGeometry(.7, 20).rotateX(-PI / 2), mat(x, MZ_Y + .79, z));
    if (i % 2) F.palm(x, z, MZ_Y + .75, R(3.5, 5)); else if (P) P.add('pachira', x, MZ_Y + .78, z, R(1.4, 1.8)); else F.tropical(x, z, MZ_Y + .75, 1.3, 18);
  }

  /* ---------- fachada de vidro ---------- */
  const facade = new THREE.Mesh(new THREE.CylinderGeometry(RAD, RAD, H, 128, 1, true), M.glass); facade.position.y = H / 2; scene.add(facade);
  for (let i = 0; i < 140; i++) { const a = i / 140 * PI * 2; B.add('white', new THREE.BoxGeometry(.12, H, .22), mat(Math.cos(a) * RAD, H / 2, Math.sin(a) * RAD, 0, -a, 0)); }
  for (const y of [3.2, 10.8]) B.add('white', new THREE.TorusGeometry(RAD, .1, 6, 200).rotateX(PI / 2), mat(0, y, 0));

  /* ---------- parede curva: logo + painel ---------- */
  const { cx, cz, r: WR, t0, tl, h: WH } = WALL;
  B.add('white', flipFaces(new THREE.CylinderGeometry(WR, WR, WH, 72, 1, true, t0, tl)), mat(cx, WH / 2, cz));
  B.add('white', new THREE.CylinderGeometry(WR + .35, WR + .35, WH, 72, 1, true, t0, tl), mat(cx, WH / 2, cz));
  B.add('white', new THREE.RingGeometry(WR, WR + .35, 72, 1, t0 - PI / 2, tl).rotateX(-PI / 2), mat(cx, WH, cz));
  for (const y of [.03, WH - .6]) B.add('glow', new THREE.TorusGeometry(WR - .15, .04, 5, 130, tl).rotateX(PI / 2).rotateY(t0 + tl - PI / 2), mat(cx, y, cz));
  const onWall = (th, r, y) => [cx + Math.sin(th) * r, y, cz + Math.cos(th) * r, th + PI];
  {
    const [x, y, z, ry] = onWall(PI / 2 - .22, WR - .45, 3.6);
    const tex = new THREE.TextureLoader().load(projectImg, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 4.3), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(.95, .93, .9) }));
    scr.position.set(x, y, z); scr.rotation.y = ry; scene.add(scr);
    B.add('dark', new THREE.BoxGeometry(7.85, 4.55, .12), mat(x - Math.sin(ry) * .08, y, z - Math.cos(ry) * .08, 0, ry, 0));
  }
  const logoMat = new THREE.MeshBasicMaterial({ transparent: true, color: 0x5a5148 });
  { const [x, y, z, ry] = onWall(PI / 2 + .17, WR - .2, 5.4); const lg = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.8), logoMat); lg.position.set(x, y, z); lg.rotation.y = ry; scene.add(lg); }
  const logoImg = new Image();   // letreiro oficial (branco sobre transparente), tingido pela cor do material
  const drawLogo = () => {
    logoMat.map?.dispose();
    logoMat.map = canvasTex(1024, 512, g => {
      g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(70, 120); g.quadraticCurveTo(90, 60, 190, 40); g.stroke();
      if (logoImg.complete && logoImg.naturalWidth) { const w = 900; g.drawImage(logoImg, 60, 165, w, w * logoImg.naturalHeight / logoImg.naturalWidth); }
    });
    logoMat.needsUpdate = true;
  };
  logoImg.onload = drawLogo; logoImg.src = 'assets/logo-castro.png';
  drawLogo();
  for (let k = 0; k < 70; k++) { const th = t0 + k / 69 * tl; OBST.push([cx + Math.sin(th) * (WR + .2), cz + Math.cos(th) * (WR + .2), .55]); }

  /* ---------- céu e entorno: foto 360° desfocada (Poly Haven, CC0) ----------
     Antes da foto carregar, mostra o gradiente procedural. As árvores de fora
     vêm da própria foto, sem geometria. */
  const skyU = { uTime: { value: 0 }, uTex: { value: null }, uMix: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uTime, uMix; uniform sampler2D uTex; varying vec3 vP;
      float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y); }
      float fb(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*ns(p); p*=2.03; a*=.5; } return s; }
      void main(){ float h=clamp(vP.y,0.,1.); vec3 c=mix(vec3(.84,.82,.77),vec3(.3,.53,.84),pow(h,.5));
        if (uMix < 1.) { vec2 uv=vP.xz/(vP.y+.18)*1.4+vec2(uTime*.006,0.);
          float cl=smoothstep(.48,.8,fb(uv)); c=mix(c,vec3(.98,.96,.92),cl*.8*smoothstep(.02,.3,h)); }
        if (uMix > 0.) { vec3 d=normalize(vP);
          vec2 e=vec2(atan(d.z,d.x)*.15915494+.5, asin(clamp(d.y,-1.,1.))*.31830989+.5);
          c=mix(c,texture2D(uTex,e).rgb,uMix); }
        gl_FragColor=vec4(c,1.); }`,
  }));
  scene.add(sky); out.sky = sky;
  new THREE.TextureLoader().load('assets/sky-garden.webp', t => {
    t.colorSpace = THREE.NoColorSpace;          // o shader escreve a cor direto na tela
    t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;   // sem costura no 0°/360°
    t.wrapS = THREE.RepeatWrapping;
    skyU.uTex.value = t;
    const t0 = performance.now(), fade = () => { skyU.uMix.value = Math.min(1, (performance.now() - t0) / 900); if (skyU.uMix.value < 1) requestAnimationFrame(fade); };
    fade();
  });
  const lawn = new THREE.Mesh(new THREE.RingGeometry(RAD + .2, 220, 96, 1).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: (() => { const t = M.lawn.map.clone(); t.repeat.set(110, 110); t.needsUpdate = true; return t; })(), roughness: 1 }));
  lawn.receiveShadow = true; scene.add(lawn);

  /* ---------- paisagismo do térreo ---------- */
  const planter = (x, z, r, h = .5) => {
    B.add('white', new THREE.CylinderGeometry(r, r * 1.04, h, 44, 1), mat(x, h / 2, z));
    B.add('soil', new THREE.CircleGeometry(r * .94, 32).rotateX(-PI / 2), mat(x, h + .01, z));
    OBST.push([x, z, r + .3]); BLOBS.push([x, z, r + .7, .8]);
    return h + .01;
  };
  for (const [x, z, r, s, type] of PLANTERS) {
    const y = planter(x, z, r);
    if (P) {
      const ring = (kind, n, rr, sc) => { for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + R(-.3, .3); P.add(kind, x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, sc * R(.85, 1.15)); } };
      if (type === 'tree') { P.add('pachira', x, y, z, R(3, 3.6)); ring('fern', 4, r * .6, 3.4); ring('calathea', 3, r * .45, 3); }
      else if (type === 'palm') { F.palm(x, z, y, R(5, 7)); ring('calathea', 3, r * .4, 3.2); ring('fern', 4, r * .65, 3.4); }
      else { P.add('anthurium', x, y, z, s * 2.6); ring('anthurium', 2, r * .4, s * 2.2); ring('calathea', 4, r * .6, s * 2.2); ring('fern', 4, r * .75, 3.2); }
    } else if (type === 'tree') { F.tree(x, z, y, R(6, 8), R(2, 2.6), 150); F.fern(x, z, y, 1, 8); }
    else if (type === 'palm') { F.palm(x, z, y, R(5, 7)); F.tropical(x, z, y, s * .8, 14); }
    else { F.tropical(x, z, y, s * 1.15, 34); F.fern(x + .3, z - .2, y, s * .8, 8); }
  }
  { const [x, z, r] = CENTRAL_GARDEN, y = planter(x, z, r, .55);
    if (P) { P.add('pachira', x, y, z, 4.4, .6, 3); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; P.add(i % 3 === 0 ? 'anthurium' : i % 2 ? 'calathea' : 'fern', x + Math.cos(a) * 1.75, y, z + Math.sin(a) * 1.75, R(2.8, 3.6)); } }
    else { F.tree(x, z, y, 8.5, 3.2, 320); F.tropical(x + .4, z, y, 1.6, 30); F.fern(x - .8, z + .5, y, 1.2, 10); } }
  for (const [x, z, ry] of PODS) {
    B.add('white', new THREE.SphereGeometry(1, 36, 18), mat(x, .42, z, 0, ry, 0, 1.15, .44, .95));
    B.add('white', new THREE.TorusGeometry(.8, .25, 16, 44).rotateX(PI / 2), mat(x, .72, z, 0, ry, 0, 1.1, 1, .9));
    OBST.push([x, z, 1.2]); BLOBS.push([x, z, 1.6, 1]);
  }
  return out;
}

/** Sombras de contato (oclusão fake): 1 malha para todas. */
export function buildBlobs(scene, M, BLOBS) {
  if (!BLOBS.length) return;
  const geos = BLOBS.map(([x, z, r]) => new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-PI / 2).translate(x, .006, z));
  const mesh = new THREE.Mesh(mergeGeometries(geos), M.blob); mesh.renderOrder = 2; scene.add(mesh);
}
