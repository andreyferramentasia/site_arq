import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, extrudeUp } from './builder.js';
import { R } from '../rand.js';

/*
  Maquetes "de render": cada projeto é montado com
   - mqWhite (reboco branco PBR)   - mqWood (madeira PBR)   - mqConc (concreto aparente PBR)
   - mqGlass (fachada de vidro com caixilhos e ambientes acesos, 1 linha da textura = 1 pavimento)
   - mqRail  (guarda-corpo de vidro)
  Tudo entra nos "baldes" → poucas chamadas de desenho para os 6 projetos.
*/
const PI = Math.PI, CELLS = 8;

function ovalPts(rx, rz, n = 56, p = 2.4) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2, c = Math.cos(a), s = Math.sin(a);
    pts.push(new THREE.Vector2(rx * Math.sign(c) * Math.abs(c) ** (2 / p), rz * Math.sign(s) * Math.abs(s) ** (2 / p))); }
  return pts;
}
const shapeOf = pts => new THREE.Shape(pts.concat([pts[0]]));
function arcShape(R1, R0, a0, a1, n = 44) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; i ? s.lineTo(Math.cos(a) * R1, Math.sin(a) * R1) : s.moveTo(Math.cos(a) * R1, Math.sin(a) * R1); }
  for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; s.lineTo(Math.cos(a) * R0, Math.sin(a) * R0); }
  return s;
}
const arcPts = (Rr, a0, a1, n = 44) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return new THREE.Vector2(Math.cos(a) * Rr, Math.sin(a) * Rr); });

/** Faixa vertical (só as paredes) ao longo de uma polilinha 2D (x, z) — guarda-corpos. */
function band(pts, h, closed = true) {
  const P = [], N = [], UV = [], n = pts.length, segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n], dx = b.x - a.x, dz = b.y - a.y, l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l;
    const q = [[a.x, 0, a.y], [b.x, 0, b.y], [b.x, h, b.y], [a.x, 0, a.y], [b.x, h, b.y], [a.x, h, a.y]];
    for (const v of q) { P.push(...v); N.push(nx, 0, nz); UV.push(0, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  return g;
}

/**
 * UV de fachada (em coordenadas locais, antes de posicionar): cada linha da textura = 1 pavimento,
 * cada coluna = 1 vão de largura cw. polar=true para volumes curvos (u = comprimento de arco).
 */
function facadeUV(g, floorH, cw, polar = false) {
  if (g.index) g = g.toNonIndexed();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), k = 1 / (cw * CELLS);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let u;
    if (polar) u = (Math.atan2(z, x) + PI) * Math.hypot(x, z);
    else u = Math.abs(n.getX(i)) > Math.abs(n.getZ(i)) ? z : x;
    uv[i * 2] = u * k; uv[i * 2 + 1] = y / (floorH * CELLS) + .002;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Pedestais iluminados + maquetes de cada projeto. Retorna as malhas de clique. */
export function buildModels({ scene, B, M, F, projects, OBST, BLOBS }) {
  const halos = [];
  const box = (k, x, y, z, w, h, d, ry = 0) => B.add(k, new THREE.BoxGeometry(w, h, d), mat(x, y + h / 2, z, 0, ry, 0));
  /** volume de vidro com n pavimentos (altura total h) */
  const glassBox = (x, y, z, w, h, d, floors, ry = 0, cw = .12) =>
    B.add('mqGlass', facadeUV(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), h / floors, cw), mat(x, y, z, 0, ry, 0));
  const rail = (pts, x, y, z, h = .05, ry = 0, closed = true) => B.add('mqRail', band(pts, h, closed), mat(x, y, z, 0, ry, 0));
  const rectPts = (w, d) => [new THREE.Vector2(-w / 2, -d / 2), new THREE.Vector2(w / 2, -d / 2), new THREE.Vector2(w / 2, d / 2), new THREE.Vector2(-w / 2, d / 2)];
  const greenery = (x, y, z, rx, rz, n, ry = 0) => {
    for (let j = 0; j < n; j++) { const a = R(0, PI * 2), c = Math.cos(ry), s = Math.sin(ry), lx = Math.cos(a) * rx, lz = Math.sin(a) * rz;
      F.mini.push([mat(x + lx * c + lz * s, y, z - lx * s + lz * c, 0, R(0, 3), 0, R(.05, .08), R(.04, .06), R(.05, .08)), new THREE.Color().setHSL(R(.22, .3), R(.4, .6), R(.2, .32))]); }
  };
  /** torre retangular: lajes brancas com sacada, vidro recuado, guarda-corpo e um painel de madeira */
  const tower = (x, y, z, w, d, floors, fh, ry = 0, wood = true) => {
    const h = floors * fh;
    glassBox(x, y, z, w * .84, h, d * .84, floors, ry);
    for (let i = 0; i <= floors; i++) {
      const yy = y + i * fh - .03, ov = i % 2 ? 1.1 : 1.04;
      box('mqWhite', x, yy, z, w * ov, .03, d * ov, ry);
      if (i && i < floors) rail(rectPts(w * ov, d * ov), x, yy + .03, z, .045, ry);
    }
    if (wood) { const c = Math.cos(ry), s = Math.sin(ry), off = d * .43; box('mqWood', x - s * off, y, z - c * off, w * .3, h, d * .03, ry); }
    box('mqConc', x, y + h, z, w * .5, .12, d * .5, ry);   // casa de máquinas
    return y + h + .12;
  };

  const MODELS = {
    era(x, y, z) {   // Torre ERA: lajes orgânicas giradas, vidro curvo, guarda-corpos e jardins nas varandas
      const N = 16, fh = .19;
      box('mqConc', x, y, z, 2.3, .08, 1.6);
      for (let i = 0; i < N; i++) {
        const k = Math.sin(i * .55) * .15, rx = 1.65 + k, rz = 1.08 - k * .5, yy = y + .08 + i * fh, ry = i * .045;
        const pts = ovalPts(rx, rz);
        B.add('mqWhite', extrudeUp(shapeOf(pts), .05), mat(x, yy + fh - .05, z, 0, ry, 0));
        B.add('mqWood', extrudeUp(shapeOf(ovalPts(rx * .9, rz * .88)), .008), mat(x, yy + fh - .058, z, 0, ry, 0));   // forro de madeira
        B.add('mqGlass', facadeUV(extrudeUp(shapeOf(ovalPts(rx * .76, rz * .74, 48)), fh - .062), fh, .11, true), mat(x, yy, z, 0, ry, 0));
        rail(pts.map(v => v.clone().multiplyScalar(.995)), x, yy + fh, z, .055, ry);
        greenery(x, yy + fh + .03, z, rx * .9, rz * .88, 7, ry);
      }
      const top = y + .08 + N * fh;
      B.add('mqWood', new THREE.TorusGeometry(.9, .025, 6, 48).rotateX(PI / 2).scale(1.3, 1, .9), mat(x, top + .25, z));   // coroa
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; box('mqWhite', x + Math.cos(a) * 1.17, top, z + Math.sin(a) * .81, .03, .25, .03); }
      return top + .3;
    },
    house(x, y, z) {   // Fludita House: térreo de vidro + volume superior em balanço com brises de madeira
      box('mqConc', x, y, z, 2.6, .06, 1.8);
      const g = y + .06;
      glassBox(x - .25, g, z + .05, 1.7, .36, .85, 1, 0, .16);
      box('mqWood', x - 1.12, g, z + .05, .1, .36, .9); box('mqWhite', x + .62, g, z + .05, .06, .36, .9);
      box('mqWhite', x - .2, g + .36, z + .05, 2.05, .05, 1.15);
      const ry = .5, u = g + .41, c = Math.cos(ry), s = Math.sin(ry);
      box('mqWhite', x + .3, u, z - .15, 1.75, .34, .9, ry);
      glassBox(x + .3 + s * .455, u + .05, z - .15 + c * .455, 1.5, .22, .02, 1, ry, .14);   // janela em fita
      for (let i = 0; i < 22; i++) { const t = -.82 + i * .078; box('mqWood', x + .3 + c * t + s * .47, u, z - .15 - s * t + c * .47, .022, .34, .03, ry); }   // brises
      box('mqWhite', x + .3, u + .34, z - .15, 1.95, .04, 1.08, ry);
      B.add('lawn', new THREE.BoxGeometry(1.7, .02, .8), mat(x + .3, u + .39, z - .15, 0, ry, 0));
      // piscina + deck
      box('mqWood', x + .35, y + .06, z + .95, 1.5, .02, .55);
      B.add('water', new THREE.BoxGeometry(1.1, .02, .3), mat(x + .3, y + .09, z + .95));
      rail(rectPts(2.5, 1.7), x, g, z, .04);
      return u + .45;
    },
    school(x, y, z) {   // Escola SESI: concreto aparente sobre pilotis, faixas de vidro e brises verticais
      box('mqConc', x, y, z, 2.5, .05, 2.4);
      const g = y + .05;
      // bloco principal em L
      for (let i = 0; i < 6; i++) box('mqConc', x - 1.05 + i * .4, g, z - .75, .05, .2, .05);   // pilotis
      glassBox(x - .1, g, z - .75, 2.0, .2, .4, 1, 0, .16);
      box('mqConc', x, g + .2, z - .75, 2.3, .03, .7);
      glassBox(x, g + .23, z - .75, 2.25, .22, .64, 1, 0, .14);
      for (let i = 0; i < 26; i++) box('mqConc', x - 1.12 + i * .09, g + .23, z - .42, .02, .22, .06);   // brises
      box('mqConc', x, g + .45, z - .75, 2.35, .05, .72);
      // bloco lateral (ginásio) com cobertura curva de madeira
      box('mqConc', x + .8, g, z + .45, 1.0, .32, .9);
      glassBox(x + .8, g + .08, z + .45, 1.02, .16, .7, 1, 0, .2);
      B.add('mqWood', new THREE.CylinderGeometry(.6, .6, 1.04, 24, 1, true, PI / 2 - PI / 2.6, PI / 1.3).rotateZ(PI / 2).scale(1, .35, .8), mat(x + .8, g + .245, z + .45));
      // pátio coberto e pergolado
      for (let i = 0; i < 9; i++) box('mqWood', x - .55, g + .3, z + .05 + i * .1, .9, .02, .03);
      for (let i = 0; i < 4; i++) box('mqWhite', x - .95 + i * .27, g, z + .85, .03, .3, .03);
      greenery(x - .55, g, z + .45, .3, .3, 10);
      return g + .55;
    },
    condo(x, y, z) {
      box('mqConc', x, y, z, 2.6, .05, 2.5);
      const g = y + .05;
      const t1 = tower(x - .75, g, z + .4, .72, .72, 14, .16);
      tower(x + .65, g, z + .3, .68, .68, 12, .16, .3);
      tower(x - .05, g, z - .8, .62, .85, 10, .16, -.2);
      greenery(x, g, z, 1.1, 1.0, 26);
      return t1;
    },
    hotel(x, y, z) {   // hotel em arco: vidro, lajes com sacada contínua, guarda-corpo e pergolado na cobertura
      const fl = 6, fh = .18, a0 = -.2, a1 = 3.6;
      for (let i = 0; i < fl; i++) { const yy = y + i * fh;
        B.add('mqGlass', facadeUV(extrudeUp(arcShape(1.82, 1.42, a0, a1), fh - .04), fh, .12, true), mat(x, yy, z));
        B.add('mqWhite', extrudeUp(arcShape(1.98 - i * .02, 1.3, a0 - .04, a1 + .04), .04), mat(x, yy + fh - .04, z));
        rail(arcPts(1.97 - i * .02, a0 - .04, a1 + .04).map(v => new THREE.Vector2(v.x, -v.y)), x, yy + fh, z, .045, 0, false);
      }
      const top = y + fl * fh;
      for (let i = 0; i < 40; i++) { const a = a0 + (a1 - a0) * i / 39; B.add('mqWood', new THREE.BoxGeometry(.5, .02, .025), mat(x + Math.cos(a) * 1.62, top + .22, z - Math.sin(a) * 1.62, 0, a, 0)); }
      for (let i = 0; i < 12; i++) { const a = a0 + (a1 - a0) * i / 11; box('mqWhite', x + Math.cos(a) * 1.62, top, z - Math.sin(a) * 1.62, .025, .22, .025); }
      for (let i = 0; i < 30; i++) { const a = R(a0, a1), rr = R(1.45, 1.8); F.mini.push([mat(x + Math.cos(a) * rr, top, z - Math.sin(a) * rr, 0, R(0, 3), 0, R(.05, .08), R(.04, .06), R(.05, .08)), new THREE.Color().setHSL(R(.22, .3), R(.4, .6), R(.2, .32))]); }
      return top + .3;
    },
    mall(x, y, z) {
      for (let i = 0; i < 2; i++) {
        B.add('mqGlass', facadeUV(extrudeUp(arcShape(2.28, 1.5, 0, PI * 2, 72), .26), .26, .16, true), mat(x, y + i * .3, z));
        B.add('mqWhite', extrudeUp(arcShape(2.45, 1.44, 0, PI * 2, 72), .04), mat(x, y + i * .3 + .26, z));
      }
      rail(arcPts(2.43, 0, PI * 2, 72), x, y + .6, z, .05, 0, false);
      B.add('mqWood', extrudeUp(arcShape(2.75, 2.3, -.5, .5, 16), .03), mat(x, y + .34, z));   // marquise
      const d = new THREE.Mesh(new THREE.SphereGeometry(2, 36, 10, 0, PI * 2, 0, PI / 2), M.glass); d.position.set(x, y + .6, z); d.scale.y = .45; scene.add(d);
      for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; B.add('mqConc', new THREE.CylinderGeometry(.04, .06, .6, 10), mat(x + Math.cos(a) * 2.35, y + .3, z + Math.sin(a) * 2.35)); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI; B.add('mqWhite', new THREE.TorusGeometry(2, .012, 4, 48, PI).rotateY(a).scale(1, .45, 1), mat(x, y + .6, z)); }   // costelas da cúpula
      for (let i = 0; i < 9; i++) { const a = R(0, PI * 2), rr = R(0, .9); F.miniTree(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, R(1.5, 2.2)); }
      return y + 1.5;
    },
  };

  const picks = [];
  projects.forEach((p, idx) => {
    const r = p.r;
    const prof = [[r - .3, 0], [r - .32, .5], [r - .12, .72], [r + .04, .86], [r + .02, 1.0], [r - .12, 1.02]].map(([a, b]) => new THREE.Vector2(a, b));
    B.add('white', new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(16), 72), mat(p.x, 0, p.z));
    B.add('glow', new THREE.TorusGeometry(r - .27, .035, 5, 130).rotateX(PI / 2), mat(p.x, .62, p.z));
    B.add('lawn', new THREE.CircleGeometry(r - .1, 56).rotateX(-PI / 2), mat(p.x, 1.02, p.z));
    const Rh = (r + .15) / .8; halos.push(new THREE.RingGeometry(Rh * .62, Rh, 72, 1).rotateX(-PI / 2).translate(p.x, .012, p.z));
    OBST.push([p.x, p.z, r + .25]); BLOBS.push([p.x, p.z, r + 1.1, 1]);
    for (let i = 0; i < Math.round(r * 10); i++) { const a = R(0, PI * 2), rr = R(r - .75, r - .3); F.miniTree(p.x + Math.cos(a) * rr, 1.02, p.z + Math.sin(a) * rr, R(.8, 1.35)); }
    const topY = MODELS[p.model](p.x, 1.04, p.z, r);
    p.topY = topY; p.hotspotY = topY + .9;
    const pick = new THREE.Mesh(new THREE.CylinderGeometry(r, r, topY + .5, 12));
    pick.position.set(p.x, (topY + .5) / 2, p.z); pick.updateMatrixWorld(); pick.userData.i = idx; picks.push(pick);
  });
  scene.add(new THREE.Mesh(mergeGeometries(halos), M.halo));
  return picks;
}
