import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, flipFaces, extrudeUp } from './builder.js';
import { canvasTex } from '../engine/textures.js';
import { R, rnd } from '../rand.js';
import { RAD, H, MZ_Y, MZ_R, MZ_T, FLARE_R, COLUMNS, SKYLIGHTS, POOL, POOL_W, WALL, PLANTERS, PODS } from './layout.js';

const V3 = THREE.Vector3, PI = Math.PI;

/* ---------- lago ---------- */
export const poolCurve = new THREE.CatmullRomCurve3(POOL.map(([x, z]) => new V3(x, 0, z)));
// colunas que ficam dentro do lago (o traçado passa por elas) e o "t" de cada uma na curva
export const WATER_COLS = COLUMNS.map(([x, z]) => { let best = 1e9, bt = 0;
  for (let i = 0; i <= 600; i++) { const p = poolCurve.getPointAt(i / 600), d = Math.hypot(p.x - x, p.z - z); if (d < best) { best = d; bt = i / 600; } }
  return best < .6 ? { t: bt, x, z } : null; }).filter(Boolean);
// jardins-ilha dentro do lago (posição ao longo da curva), longe das colunas
export const ISLANDS = [.13, .475, .79].filter(t => WATER_COLS.every(c => Math.abs(t - c.t) > .09));
// largura: margens onduladas (curvas orgânicas) e alargamento em volta das colunas e dos jardins
export const poolOff = t => POOL_W * Math.pow(Math.sin(PI * t), .55) * (1 + .2 * Math.sin(t * PI * 7 + .6))
  + WATER_COLS.reduce((a, c) => a + 1.3 * Math.exp(-(((t - c.t) / .04) ** 2)), 0)
  + ISLANDS.reduce((a, ti) => a + 1.7 * Math.exp(-(((t - ti) / .05) ** 2)), 0);
function poolSide(extra, ext, sign, N = 160) {
  const D = N * 3, pts = [];   // amostra densa → tira laços → suaviza → reamostra em N+1 pontos
  for (let i = 0; i <= D; i++) {
    const t = i / D, p = poolCurve.getPointAt(t), tg = poolCurve.getTangentAt(t), n = new V3(-tg.z, 0, tg.x);
    const q = p.clone().addScaledVector(n, sign * (poolOff(t) + extra));
    if (i === 0) q.addScaledVector(tg, -ext); if (i === D) q.addScaledVector(tg, ext);
    pts.push(q);
  }
  return resample(smooth(unloop(pts), 24), N);
}
// no lado de dentro de uma curva o deslocamento passa do raio e a linha se cruza (bico em "V"): corta o laço
function unloop(P) {
  const cross = (a, b, c, d) => { const r = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x); if (Math.abs(r) < 1e-9) return null;
    const u = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / r, v = ((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / r;
    return u > 0 && u < 1 && v > 0 && v < 1 ? a.clone().lerp(b, u) : null; };
  const out = [P[0]];
  for (let i = 0; i < P.length - 1; i++) {
    let hit = null, hj = -1;
    for (let j = P.length - 2; j > i + 1; j--) { const x = cross(P[i], P[i + 1], P[j], P[j + 1]); if (x) { hit = x; hj = j; break; } }
    if (hit) { out.push(hit); i = hj; }
    out.push(P[i + 1]);
  }
  return out;
}
function smooth(P, passes) {
  for (let k = 0; k < passes; k++) P = P.map((p, i) => i === 0 || i === P.length - 1 ? p : new V3((P[i - 1].x + 2 * p.x + P[i + 1].x) / 4, 0, (P[i - 1].z + 2 * p.z + P[i + 1].z) / 4));
  return P;
}
function resample(P, N) {
  const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + P[i].distanceTo(P[i - 1]));
  const out = []; let j = 0;
  for (let i = 0; i <= N; i++) { const d = i / N * L[L.length - 1]; while (j < P.length - 2 && L[j + 1] < d) j++;
    const f = (d - L[j]) / ((L[j + 1] - L[j]) || 1); out.push(P[j].clone().lerp(P[j + 1], Math.min(1, Math.max(0, f)))); }
  return out;
}
const poolOutline = (extra, ext) => [...poolSide(extra, ext, 1), ...poolSide(extra, ext, -1).reverse()];
const toV2 = pts => pts.map(p => new THREE.Vector2(p.x, -p.z));   // (x,z) do mundo → shape deitado

export function buildArchitecture({ scene, B, M, P, tier, OBST, BLOBS, projectImg }) {
  // P = plantas reais (modelos em assets/models)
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
  for (const sd of [1, -1]) {   // LED contínuo: rente à água (por baixo da mureta) e no topo da mureta, nas duas margens
    B.add('glow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(poolSide(-.03, 0, sd, 220).filter((_, i) => i > 6 && i < 214).map(p => p.setY(.06))), 400, .03, 5));
    B.add('glow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(poolSide(.36, 0, sd).filter((_, i) => i > 10 && i < 150).map(p => p.setY(.3))), 260, .022, 4));
  }
  for (let i = 0; i <= 30; i++) { const t = i / 30, p = poolCurve.getPointAt(t); OBST.push([p.x, p.z, poolOff(t) + .35]); }
  // borda do lago sem vegetação; os sorteios são mantidos para não mudar a posição do resto das plantas
  for (let t = .03; t < .97; t += .04 / Math.max(.5, tier.foliage)) { rnd(); rnd(); R(0, 1); }
  if (tier.mirror) {   // reflexo real no piso polido e na água (só em máquinas fortes)
    const m = new Reflector(new THREE.PlaneGeometry(2 * RAD, 2 * RAD), { textureWidth: 512, textureHeight: 512, color: 0x8f8a84, clipBias: .003 });
    m.rotation.x = -PI / 2; m.position.y = -.02; scene.add(m); out.mirror = m;
  }

  const VERDE = 0xa8ffa0;   // tom multiplicado sobre a textura: trepadeiras verdes e vivas (as sem tom foram removidas)
  /* ---------- colunas-árvore ---------- */
  // perfil do topo escalado para FLARE_R (o raio final toca o teto exatamente em H)
  const k = (FLARE_R - .72) / (6.3 - .72);
  const prof = new THREE.SplineCurve([[.75, 0], [.66, 3], [.62, 6], [.72, 8.5], [1.1, 10.5], [2.0, 12.3], [3.4, 13.6], [5.0, 14.5], [6.3, H + .03]]
    .map(([r, y]) => new THREE.Vector2(y > 8 ? .72 + (r - .72) * k : r, y))).getPoints(44);
  // caneluras: nervuras arredondadas separadas por sulcos estreitos, que sobem e se abrem com a copa até o teto
  const colGeo = (() => { const ribs = 16, g = new THREE.LatheGeometry(prof, ribs * 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 1e-4) continue;
      const a = Math.atan2(x, z), rib = Math.pow(Math.abs(Math.sin(a * ribs / 2)), .5);   // 1 no meio da nervura, 0 no sulco
      const k = 1 - .08 * (1 - rib) * Math.min(1, 1.6 - p.getY(i) / H);                  // sulco ~8% do raio, suaviza rente ao teto
      p.setX(i, x * k); p.setZ(i, z * k);
    }
    g.computeVertexNormals(); return g; })();
  const ringY = H - .22, ringR = (() => { for (let i = 1; i < prof.length; i++) if (prof[i].y >= ringY) { const a = prof[i - 1], b = prof[i]; return a.x + (b.x - a.x) * (ringY - a.y) / (b.y - a.y); } return FLARE_R; })();
  for (const [x, z] of COLUMNS) {
    B.add('ceiling', colGeo, mat(x, 0, z, 0, R(0, 6), 0));
    if (WATER_COLS.some(c => c.x === x && c.z === z)) {   // pilastra dentro d'água: base redonda branca + LED na linha d'água
      B.add('white', new THREE.CylinderGeometry(1.05, 1.12, .3, 48, 1), mat(x, .15, z));
      B.add('glow', new THREE.TorusGeometry(1.13, .03, 5, 80).rotateX(PI / 2), mat(x, .05, z));
    }
    B.add('glow', new THREE.TorusGeometry(ringR + .02, .035, 5, 110).rotateX(PI / 2), mat(x, ringY, z));
    OBST.push([x, z, .75]); BLOBS.push([x, z, 2.2, 1]);
  }
  R(0, 6); R(0, 6);   // as 2 colunas removidas: mantém os sorteios para o resto da cena não mudar de lugar

  /* ---------- teto com claraboias ---------- */
  // grande abertura orgânica no teto (a claraboia central vira um vão com galeria e cúpula maior)
  const OCULUS = 1, [ox, oz, or] = SKYLIGHTS[OCULUS], ON = 180;
  const ocR = a => or * .92 * (1 + .13 * Math.sin(2 * a + .8) + .06 * Math.sin(3 * a + 2.1));   // contorno orgânico
  const SW = .95;   // largura da curva que desce do teto até a beirada do vão
  const ocPt = (a, extra = 0) => new V3(ox + Math.cos(a) * (ocR(a) + extra), 0, oz + Math.sin(a) * (ocR(a) + extra));
  const ceil = new THREE.Shape(); ceil.absarc(0, 0, RAD + .3, 0, PI * 2, false);
  for (const [i, [x, z, r]] of SKYLIGHTS.entries()) {
    if (i === OCULUS) { ceil.holes.push(new THREE.Path([...Array(ON).keys()].map(k => { const p = ocPt(k / ON * PI * 2, SW); return new THREE.Vector2(p.x, p.z); }).reverse())); continue; }   // teto: shape em (x, z)
    const h = new THREE.Path(); h.absarc(x, z, r, 0, PI * 2, true); ceil.holes.push(h); }
  B.add('ceiling', new THREE.ShapeGeometry(ceil, 64).rotateX(PI / 2), mat(0, H, 0));
  if (tier.mirror) {   // reflexo real e suave no teto envernizado (só no nível alto): espelho translúcido logo abaixo do teto
    const cm = new Reflector(new THREE.ShapeGeometry(ceil, 64), { textureWidth: 1024, textureHeight: 1024, clipBias: .003, multisample: 0 });
    cm.rotation.x = PI / 2; cm.position.y = H - .004; cm.renderOrder = 2;
    Object.assign(cm.material, { transparent: true, depthWrite: false });
    cm.material.uniforms.opacity = { value: .08 };   // só um brilho: mais que isso vira espelho
    cm.material.fragmentShader = cm.material.fragmentShader.replace('uniform vec3 color;', 'uniform vec3 color;\nuniform float opacity;')
      .replace('gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );', 'gl_FragColor = vec4( base.rgb, opacity );');
    scene.add(cm); out.ceilMirror = cm;
  }
  const lines = [];
  for (const [i, [x, z, r]] of SKYLIGHTS.entries()) {
    if (i === OCULUS) continue;
    B.add('ceiling', flipFaces(new THREE.CylinderGeometry(r, r, .8, 72, 1, true)), mat(x, H + .4, z));
    B.add('glow', new THREE.TorusGeometry(r - .04, .035, 5, 130).rotateX(PI / 2), mat(x, H - .02, z));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 10, 0, PI * 2, 0, PI / 2), M.glass);
    dome.position.set(x, H + .8, z); dome.scale.y = .6; scene.add(dome);
    for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; for (let j = 0; j < 16; j++) { const v0 = j / 16 * PI / 2, v1 = (j + 1) / 16 * PI / 2;
      lines.push(x + Math.cos(a) * Math.cos(v0) * r, H + .8 + Math.sin(v0) * r * .6, z + Math.sin(a) * Math.cos(v0) * r, x + Math.cos(a) * Math.cos(v1) * r, H + .8 + Math.sin(v1) * r * .6, z + Math.sin(a) * Math.cos(v1) * r); } }
    for (let j = 1; j <= 5; j++) { const v = j / 6 * PI / 2; for (let i = 0; i < 56; i++) { const a0 = i / 56 * PI * 2, a1 = (i + 1) / 56 * PI * 2;
      lines.push(x + Math.cos(a0) * Math.cos(v) * r, H + .8 + Math.sin(v) * r * .6, z + Math.sin(a0) * Math.cos(v) * r, x + Math.cos(a1) * Math.cos(v) * r, H + .8 + Math.sin(v) * r * .6, z + Math.sin(a1) * Math.cos(v) * r); } }
    const strands = Math.round(r * 1.6 * .7 * Math.max(.6, tier.foliage));   // trepadeiras pendentes na borda da claraboia
    for (let k = 0; k < strands; k++) { const a = k / strands * PI * 2 + R(-.15, .15), rr = r + R(.1, .4); const hh = R(1.6, 4.5); if (k % 2) P.addHang('creeper', x + Math.cos(a) * rr, H - .02, z + Math.sin(a) * rr, hh, undefined, VERDE); }   // só as verdes
  }
  { // beirada da grande abertura: curva contínua com LED por baixo
    // borda com movimento: o teto curva suave para baixo até a beirada (perfil arredondado varrido ao longo do contorno);
    // a profundidade ondula em volta do vão. Sem abas: uma superfície contínua só.
    const drop = a => .55 + .85 * Math.pow(.5 + .5 * Math.sin(2 * a + 2.4), 1.5);
    const NP = 28, pos = [], idx = [], led = [];
    for (let k = 0; k <= ON; k++) {
      const a = k / ON * PI * 2, d = drop(a);
      const prof = new THREE.SplineCurve([[SW, 0], [SW * .55, -.1 * d], [SW * .22, -.5 * d], [.06, -.92 * d], [0, -d], [-.07, -.9 * d], [-.07, -.35 * d], [-.04, .04]]
        .map(([o, y]) => new THREE.Vector2(o, y))).getPoints(NP - 1);
      for (const q of prof) { const p = ocPt(a, q.x); pos.push(p.x, H + q.y, p.z); }
      if (k < ON) { const p = ocPt(a, .04); led.push(new V3(p.x, H - d - .015, p.z)); }
    }
    for (let k = 0; k < ON; k++) for (let j = 0; j < NP - 1; j++) { const a = k * NP + j, b = (k + 1) * NP + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const lipG = new THREE.BufferGeometry(); lipG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lipG.setIndex(idx); lipG.computeVertexNormals();
    B.add('ceiling', lipG);
    B.add('glow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(led, true), 400, .035, 5, true));
    // galeria acima do vão: guarda-corpo de vidro curvo + corrimão, jardineira e trepadeiras caindo pelo vão
    const railPts = [...Array(ON).keys()].map(k => ocPt(k / ON * PI * 2, .15));
    const rp = [], ri = [];
    railPts.concat([railPts[0]]).forEach(p => rp.push(p.x, H + .05, p.z, p.x, H + 1.1, p.z));
    for (let k = 0; k < ON; k++) { const a = k * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals();
    const glassM = new THREE.MeshStandardMaterial({ color: 0xc4e6da, roughness: .03, metalness: .35, envMapIntensity: 1.6, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide });
    const rail = new THREE.Mesh(rg, glassM); rail.renderOrder = 2; scene.add(rail);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts.map(p => p.clone().setY(H + 1.12)), true), 300, .028, 6, true), new THREE.MeshStandardMaterial({ color: 0xd9dcdc, roughness: .22, metalness: .9 })));
    const pn = Math.round(28 * Math.max(.6, tier.foliage));
    for (let k = 0; k < pn; k++) { const a = k / pn * PI * 2 + R(-.05, .05), q = ocPt(a, R(.8, 1.3)), t = rnd();
      if (k % 7 === 0) P.add('pachira', q.x, H, q.z, R(2, 2.6)); else if (t < .45) P.add('calathea', q.x, H, q.z, R(2.4, 3)); else if (t < .75) P.add('anthurium', q.x, H, q.z, R(2.2, 2.8)); else P.add('shrub', q.x, H, q.z, R(1.6, 2)); }
    const hn = Math.round(30 * .7 * Math.max(.6, tier.foliage));
    for (let k = 0; k < hn; k++) { const a = k / hn * PI * 2 + R(-.06, .06), q = ocPt(a, -R(.12, .25)); const hh = R(2.2, 5); if (k % 2) P.addHang('creeper', q.x, H + .25, q.z, hh, undefined, VERDE); }
    // tambor + cúpula maior sobre a galeria
    const Rd = or * 1.2 + 2.8, Hd = 3.4;
    B.add('ceiling', flipFaces(new THREE.CylinderGeometry(Rd, Rd, Hd, 96, 1, true)), mat(ox, H + Hd / 2, oz));
    B.add('glow', new THREE.TorusGeometry(Rd - .05, .04, 5, 160).rotateX(PI / 2), mat(ox, H + Hd - .05, oz));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(Rd, 48, 12, 0, PI * 2, 0, PI / 2), M.glass); dome.position.set(ox, H + Hd, oz); dome.scale.y = .55; scene.add(dome);
    for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2; for (let j = 0; j < 16; j++) { const v0 = j / 16 * PI / 2, v1 = (j + 1) / 16 * PI / 2;
      lines.push(ox + Math.cos(a) * Math.cos(v0) * Rd, H + Hd + Math.sin(v0) * Rd * .55, oz + Math.sin(a) * Math.cos(v0) * Rd, ox + Math.cos(a) * Math.cos(v1) * Rd, H + Hd + Math.sin(v1) * Rd * .55, oz + Math.sin(a) * Math.cos(v1) * Rd); } }
    for (let j = 1; j <= 6; j++) { const v = j / 7 * PI / 2; for (let i = 0; i < 72; i++) { const a0 = i / 72 * PI * 2, a1 = (i + 1) / 72 * PI * 2;
      lines.push(ox + Math.cos(a0) * Math.cos(v) * Rd, H + Hd + Math.sin(v) * Rd * .55, oz + Math.sin(a0) * Math.cos(v) * Rd, ox + Math.cos(a1) * Math.cos(v) * Rd, H + Hd + Math.sin(v) * Rd * .55, oz + Math.sin(a1) * Math.cos(v) * Rd); } }
    // piso da galeria (face de cima do teto em volta do vão, até o tambor)
    const gf = new THREE.Shape(); gf.absarc(ox, -oz, Rd, 0, PI * 2, false); gf.holes.push(new THREE.Path(toV2([...Array(ON).keys()].map(k => ocPt(k / ON * PI * 2))).reverse()));
    B.add('white', new THREE.ShapeGeometry(gf, 64).rotateX(-PI / 2), mat(0, H + .01, 0));
  }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf2ede6, transparent: true, opacity: .85 }))); }

  /* ---------- mezanino (2º andar em anel) ---------- */
  const ring = new THREE.Shape(); ring.absarc(0, 0, RAD + .2, 0, PI * 2, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, MZ_R, 0, PI * 2, true); ring.holes.push(hole);
  B.add('white', extrudeUp(ring, MZ_T, 96), mat(0, MZ_Y - MZ_T, 0));
  { const sof = new THREE.RingGeometry(MZ_R + .02, RAD + .2, 240, 6).rotateX(PI / 2);   // forro: porcelanato sem junta, virado para baixo
    const ps = sof.attributes.position, uv = sof.attributes.uv; for (let i = 0; i < ps.count; i++) uv.setXY(i, ps.getX(i), ps.getZ(i));   // UV em metros
    B.add('porcelain', sof, mat(0, MZ_Y - MZ_T - .003, 0)); }
  if (tier.mirror) {   // reflexo real e suave no porcelanato do forro (só no nível alto)
    const zm = new Reflector(new THREE.RingGeometry(MZ_R + .02, RAD + .2, 240, 6), { textureWidth: 1024, textureHeight: 1024, clipBias: .003, multisample: 0 });
    zm.rotation.x = PI / 2; zm.position.y = MZ_Y - MZ_T - .0045; zm.renderOrder = 2;
    Object.assign(zm.material, { transparent: true, depthWrite: false });
    zm.material.uniforms.opacity = { value: .044 };   // só um brilho: mais forte, as esquadrias refletidas parecem juntas
    zm.material.fragmentShader = zm.material.fragmentShader.replace('uniform vec3 color;', 'uniform vec3 color;\nuniform float opacity;')
      .replace('gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );', 'gl_FragColor = vec4( base.rgb, opacity );');
    scene.add(zm); out.mzMirror = zm;
  }
  // os espelhos (piso, teto, forro do mezanino) não se refletem uns nos outros (evita recursão)
  { const ms = [out.mirror, out.ceilMirror, out.mzMirror].filter(Boolean);
    for (const a of ms) { const f = a.onBeforeRender, others = ms.filter(b => b !== a);
      a.onBeforeRender = function (...args) { const v = others.map(b => b.visible); for (const b of others) b.visible = false; f.apply(this, args); others.forEach((b, i) => b.visible = v[i]); }; } }
  // guarda-corpo de vidro sem moldura (curvo, contínuo): vidro levemente esverdeado, emendas entre painéis, perfil na base e corrimão de inox
  { const gr = MZ_R + .12, gh = 1.05, panels = Math.round(PI * 2 * gr / 1.6);
    const railGlass = new THREE.MeshStandardMaterial({ color: 0xc4e6da, roughness: .03, metalness: .35, envMapIntensity: 1.6, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide });
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(gr, gr, gh, 220, 1, true), railGlass); rail.position.y = MZ_Y + .08 + gh / 2; rail.renderOrder = 2; scene.add(rail);
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x8fc4b0, roughness: .1, metalness: .2, transparent: true, opacity: .6, depthWrite: false });   // borda do vidro (verde)
    const seams = new THREE.InstancedMesh(new THREE.BoxGeometry(.03, gh, .025), edgeMat, panels); seams.renderOrder = 2;
    for (let i = 0; i < panels; i++) { const a = i / panels * PI * 2; seams.setMatrixAt(i, mat(Math.cos(a) * gr, MZ_Y + .08 + gh / 2, Math.sin(a) * gr, 0, -a, 0)); }
    scene.add(seams);
    const steel = new THREE.MeshStandardMaterial({ color: 0xd9dcdc, roughness: .22, metalness: .9 });
    const cap = new THREE.Mesh(new THREE.TorusGeometry(gr, .028, 8, 260).rotateX(PI / 2), steel); cap.position.y = MZ_Y + .08 + gh + .02; scene.add(cap);   // corrimão
    for (const d of [.045, -.045]) { const shoe = new THREE.Mesh(new THREE.CylinderGeometry(gr + d, gr + d, .1, 200, 1, true), steel); shoe.material.side = THREE.DoubleSide; shoe.position.y = MZ_Y + .05; scene.add(shoe); } }   // perfil da base (dos dois lados do vidro)
  B.add('glow', new THREE.TorusGeometry(MZ_R + .05, .045, 5, 240).rotateX(PI / 2), mat(0, MZ_Y - MZ_T - .01, 0));
  const dl = new THREE.CircleGeometry(.11, 14).rotateX(PI / 2);
  const spots = [];
  for (const rr of [29.5, 33, 36.5, 40]) { const n = Math.round(PI * 2 * rr / 3.2); for (let i = 0; i < n; i++) { const a = (i + rr) / n * PI * 2; spots.push([Math.cos(a) * rr, Math.sin(a) * rr]); B.add('down', dl, mat(Math.cos(a) * rr, MZ_Y - MZ_T - .006, Math.sin(a) * rr)); } }
  { // halo suave de luz no porcelanato em volta de cada spot (aditivo, barato)
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.12, 'rgba(255,255,255,.55)'); gr.addColorStop(.4, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const hm = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(.55, .42, .3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(PI / 2), hm, spots.length); halo.renderOrder = 3;
    spots.forEach(([x, z], i) => halo.setMatrixAt(i, mat(x, MZ_Y - MZ_T - .008, z))); scene.add(halo); }
  if (tier.name !== 'low') {   // luzes reais: alguns spots de verdade iluminam o piso sob o mezanino
    const nL = tier.name === 'high' ? 12 : 6, y = MZ_Y - MZ_T - .03;
    for (let i = 0; i < nL; i++) { const a = (i + .5) / nL * PI * 2, rr = i % 2 ? 36.5 : 32;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr, sl = new THREE.SpotLight(0xffe4c4, 240, 0, 1.0, .85, 2);
      sl.position.set(x, y, z); sl.target.position.set(x, 0, z); scene.add(sl, sl.target); } }
  const supN = 14, supR = MZ_R + 3.5;
  for (let i = 0; i < supN; i++) { const a = (i + .5) / supN * PI * 2, x = Math.cos(a) * supR, z = Math.sin(a) * supR;
    B.add('white', new THREE.CylinderGeometry(.14, .15, MZ_Y - MZ_T, 20), mat(x, (MZ_Y - MZ_T) / 2, z)); OBST.push([x, z, .18]); BLOBS.push([x, z, .5, .8]); }
  // jardineira contínua na borda do mezanino + plantas pendentes
  const trough = new THREE.Shape(); trough.absarc(0, 0, MZ_R + 1.3, 0, PI * 2, false);
  const th = new THREE.Path(); th.absarc(0, 0, MZ_R + .4, 0, PI * 2, true); trough.holes.push(th);
  B.add('white', extrudeUp(trough, .55, 96), mat(0, MZ_Y, 0));
  B.add('soil', new THREE.RingGeometry(MZ_R + .45, MZ_R + 1.25, 160, 1).rotateX(-PI / 2), mat(0, MZ_Y + .5, 0));
  const edgeN = Math.round(PI * 2 * MZ_R / 2.6);
  for (let i = 0; i < edgeN; i++) { const a = i / edgeN * PI * 2 + R(-.03, .03), rr = MZ_R + .85, x = Math.cos(a) * rr, z = Math.sin(a) * rr, k = rnd();
    if (k < .45) P.add('calathea', x, MZ_Y + .5, z, R(2.2, 2.8)); else if (k < .75) P.add('anthurium', x, MZ_Y + .5, z, R(2, 2.6)); else P.add('shrub', x, MZ_Y + .5, z, R(1.6, 2.1)); }
  const vineN = Math.round(PI * 2 * MZ_R / 2.6 * .7 * Math.max(.6, tier.foliage));   // trepadeiras caindo da jardineira do mezanino
  for (let i = 0; i < vineN; i++) { const a = i / vineN * PI * 2 + R(-.02, .02), rr = MZ_R - R(.08, .25); const hh = R(1.4, 3.6); if (i % 2) P.addHang('creeper', Math.cos(a) * rr, MZ_Y + .45, Math.sin(a) * rr, hh, undefined, VERDE); }
  for (let i = 0; i < 12; i++) {   // vasos com palmeiras e folhagens no mezanino
    const a = i / 12 * PI * 2 + .2, rr = R(32, 38), x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    B.add('white', new THREE.CylinderGeometry(.75, .6, .8, 28), mat(x, MZ_Y + .4, z)); B.add('soil', new THREE.CircleGeometry(.7, 20).rotateX(-PI / 2), mat(x, MZ_Y + .79, z));
    if (i % 2) P.addH('palm', x, MZ_Y + .78, z, R(3.5, 4.8)); else P.add('pachira', x, MZ_Y + .78, z, R(1.4, 1.8));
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
    // quadro 20% maior, mais à esquerda (perto da logo, sem encostar) e mais alto
    // encostado na parede curva: as bordas de trás do quadro (mais estreito, em pé) tocam a parede, sem vão que gere sombra
    const qh0 = 4.3 * 1.368, half = (qh0 * .8 + .3) / 2, back = .14;
    const [x, y, z, ry] = onWall(PI / 2 - .215, Math.sqrt((WR - .01) ** 2 - half * half) - back, 4.3);
    // quadro em pé (imagem 4:5): mesma altura de antes
    const qh = 4.3 * 1.368, qw = qh * .8;
    const tex = new THREE.TextureLoader().load('assets/quadro-torre.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(qw, qh), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(.95, .94, .92) }));
    scr.position.set(x, y, z); scr.rotation.y = ry; scene.add(scr);
    B.add('dark', new THREE.BoxGeometry(qw + .3, qh + .3, .12), mat(x - Math.sin(ry) * .08, y, z - Math.cos(ry) * .08, 0, ry, 0));
  }
  // letreiro "pintado" na parede: superfície curva que acompanha a parede (4 cm à frente), sem gravar profundidade
  // (assim a oclusão de ambiente não enxerga um retângulo invisível na frente da parede)
  const logoMat = new THREE.MeshBasicMaterial({ transparent: true, color: 0x5a5148, depthWrite: false, side: THREE.BackSide });
  { const lr = WR - .04, len = 8.4 / lr, g = new THREE.CylinderGeometry(lr, lr, 4.2, 48, 1, true, PI / 2 + .17 - len / 2, len), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));   // visto por dentro: desespelha
    const lg = new THREE.Mesh(g, logoMat); lg.position.set(cx, 5.6, cz); lg.renderOrder = 3; scene.add(lg); }
  const logoImg = new Image();   // letreiro oficial (branco sobre transparente), tingido pela cor do material
  const drawLogo = () => {
    logoMat.map?.dispose();
    logoMat.map = canvasTex(1024, 512, g => {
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
    const ring = (kind, n, rr, sc) => { for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + R(-.3, .3); P.add(kind, x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, sc * R(.85, 1.15)); } };
    if (type === 'tree') { P.add('pachira', x, y, z, R(3, 3.6)); ring('fern', 4, r * .6, 3.4); ring('calathea', 3, r * .45, 3); }
    else if (type === 'palm') { const roof = Math.hypot(x, z) > MZ_R - 1.5 ? MZ_Y - MZ_T - y - .4 : 12;   // sob o mezanino: não atravessa a laje
      P.addH('palm', x, y, z, Math.min(R(5, 7), roof)); ring('calathea', 3, r * .4, 3.2); ring('fern', 4, r * .65, 3.4); }
    else { P.add('anthurium', x, y, z, s * 2.6); ring('anthurium', 2, r * .4, s * 2.2); ring('calathea', 4, r * .6, s * 2.2); ring('fern', 4, r * .75, 3.2); }
  }
  for (let i = 0; i < 15; i++) R();   // jardineira removida do corredor (-12.5, -3): mantém os sorteios para o resto da cena não mudar de lugar
  // jardins-ilha dentro do lago: contorno orgânico, mureta branca baixa, LED na linha d'água e folhagem densa
  for (const [n, t] of ISLANDS.entries()) {
    const c = poolCurve.getPointAt(t), tg = poolCurve.getTangentAt(t), nr = new V3(-tg.z, 0, tg.x);
    const ra = R(1.5, 1.9), rb = Math.min(1.35, poolOff(t) - .85), ph = n * 2.1;
    const blob = k => { const pts = []; for (let i = 0; i < 64; i++) { const a = i / 64 * PI * 2, w = (1 + .13 * Math.sin(3 * a + ph) + .06 * Math.sin(5 * a + ph * 2)) * k;
      pts.push(c.clone().addScaledVector(tg, Math.cos(a) * ra * w).addScaledVector(nr, Math.sin(a) * rb * w)); } return pts; };
    const out = blob(1), inn = blob(.9);
    const rim = new THREE.Shape(toV2(out)); rim.holes.push(new THREE.Path(toV2(inn).reverse()));
    B.add('white', extrudeUp(rim, .34, 4));
    B.add('soil', new THREE.ShapeGeometry(new THREE.Shape(toV2(inn))).rotateX(-PI / 2), mat(0, .3, 0));
    B.add('glow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(out.map(p => p.clone().setY(.05)), true), 160, .03, 5, true));
    P.add(n % 2 ? 'pachira' : 'anthurium', c.x, .3, c.z, n % 2 ? R(2.4, 2.8) : R(3.2, 3.8));
    for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + R(-.2, .2), w = R(.45, .7), q = c.clone().addScaledVector(tg, Math.cos(a) * ra * w).addScaledVector(nr, Math.sin(a) * rb * w);
      const k = rnd(); if (k < .4) P.add('calathea', q.x, .3, q.z, R(2.8, 3.5)); else if (k < .75) P.add('fern', q.x, .3, q.z, R(3.2, 4)); else P.add('anthurium', q.x, .3, q.z, R(2.6, 3.2)); }
  }
  // bancos-concha (daybed oval estofado): encosto alto atrás, baixo na frente, gomos verticais e almofada plana
  { const shellGeo = podShell(), seatGeo = new THREE.SphereGeometry(1, 40, 12);
    const leather = new THREE.MeshStandardMaterial({ color: 0xe3ddd2, roughness: .42, side: THREE.DoubleSide });
    const cushion = new THREE.MeshStandardMaterial({ color: 0xf2eee7, roughness: .75 });
    for (const [x, z] of PODS) {
      const ry = Math.atan2(-x, -z);   // a frente (abertura) vira para o centro do átrio
      const shell = new THREE.Mesh(shellGeo, leather); shell.position.set(x, 0, z); shell.rotation.y = ry; shell.castShadow = shell.receiveShadow = true; scene.add(shell);
      const seat = new THREE.Mesh(seatGeo, cushion); seat.scale.set(.88, .12, .56); seat.position.set(x - Math.sin(ry) * .06, .47, z - Math.cos(ry) * .06); seat.rotation.y = ry; seat.castShadow = seat.receiveShadow = true; scene.add(seat);
      OBST.push([x, z, 1.2]); BLOBS.push([x, z, 1.6, 1]);
    } }
  return out;
}

/** Sombras de contato (oclusão fake): 1 malha para todas. */
export function buildBlobs(scene, M, BLOBS) {
  if (!BLOBS.length) return;
  const geos = BLOBS.map(([x, z, r]) => new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-PI / 2).translate(x, .006, z));
  const mesh = new THREE.Mesh(mergeGeometries(geos), M.blob); mesh.renderOrder = 2; scene.add(mesh);
}

/** Concha do banco: perfil (base → parede externa → borda arredondada → parede interna → assento) girado numa elipse;
 *  a altura da borda varia com o ângulo (encosto alto atrás, frente baixa) e o raio leva gomos de estofado. */
function podShell() {
  const U = 120, NP = 44, AX = 1.15, AZ = .8, GOMOS = 16;
  const pos = [], idx = [];
  for (let i = 0; i <= U; i++) {
    const t = i / U * PI * 2, back = Math.pow((1 - Math.cos(t)) / 2, 1.6);   // t = PI: costas (−z local); t = 0: frente (+z)
    const h = .58 + .47 * back;
    const prof = new THREE.SplineCurve([[0, 0], [.8, 0], [.97, .07], [1, .22], [1, h - .14], [.97, h - .03], [.9, h], [.84, h - .05], [.8, .44 + (h - .5) * .6], [.76, .4], [.6, .36], [0, .36]]
      .map(([r, y]) => new THREE.Vector2(r, y))).getPoints(NP - 1);
    const gomo = 1 - .055 * (1 - Math.pow(Math.abs(Math.cos(t * GOMOS / 2)), .25));
    for (const p of prof) { const r = p.x * gomo; pos.push(Math.sin(t) * r * AX, p.y, Math.cos(t) * r * AZ); }
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < NP - 1; j++) {
    const a = i * NP + j, b = (i + 1) * NP + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
