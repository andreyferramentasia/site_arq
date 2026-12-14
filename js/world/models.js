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

/** suaviza um polígono fechado (cantos arredondados, forma orgânica) — Chaikin */
function chaikin(pts, it = 4) {
  for (let k = 0; k < it; k++) { const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length];
    o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } pts = o; }
  return pts;
}
/** [x, z] locais → Shape para extrudeUp (que devolve z = -v) */
const shapeXZ = (pts, holes = []) => { const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z)).reverse())); return s; };
const isCW = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a > 0; };
/** retângulo de cantos arredondados no plano (x, y) */
function roundRect(w, h, r, n = 6) {
  const pts = [], c = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, PI / 2], [-w / 2 + r, -h / 2 + r, PI], [w / 2 - r, -h / 2 + r, PI * 1.5]];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + i / n * PI / 2; pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r)); }
  return pts;
}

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
export function buildModels({ scene, B, M, P, projects, OBST, BLOBS }) {
  const halos = [];
  const box = (k, x, y, z, w, h, d, ry = 0) => B.add(k, new THREE.BoxGeometry(w, h, d), mat(x, y + h / 2, z, 0, ry, 0));
  /** volume de vidro com n pavimentos (altura total h) */
  const glassBox = (x, y, z, w, h, d, floors, ry = 0, cw = .12) =>
    B.add('mqGlass', facadeUV(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), h / floors, cw), mat(x, y, z, 0, ry, 0));
  const rail = (pts, x, y, z, h = .05, ry = 0, closed = true) => B.add('mqRail', band(pts, h, closed), mat(x, y, z, 0, ry, 0));
  const rectPts = (w, d) => [new THREE.Vector2(-w / 2, -d / 2), new THREE.Vector2(w / 2, -d / 2), new THREE.Vector2(w / 2, d / 2), new THREE.Vector2(-w / 2, d / 2)];
  const greenery = (x, y, z, rx, rz, n, ry = 0) => {
    for (let j = 0; j < n; j++) { const a = R(0, PI * 2), c = Math.cos(ry), s = Math.sin(ry), lx = Math.cos(a) * rx, lz = Math.sin(a) * rz;
      P.addH('fern', x + lx * c + lz * s, y, z - lx * s + lz * c, R(.05, .08)); }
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
      for (let i = 0; i < 30; i++) { const a = R(a0, a1), rr = R(1.45, 1.8); P.addH('fern', x + Math.cos(a) * rr, top, z - Math.sin(a) * rr, R(.05, .08)); }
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
      for (let i = 0; i < 9; i++) { const a = R(0, PI * 2), rr = R(0, .9); P.addH('pine', x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, R(.35, .55)); }
      return y + 1.5;
    },

    sail(x, y, z) {   // Torre Verde: lâminas brancas em vela, terraços verdes em todos os andares, base com diagrid
      // base: corpo de vidro oval com treliça diagonal (diagrid) e anel branco em balanço por cima
      const bx = 1.45, bz = .95, bh = .5, per = ovalPts(bx, bz, 64, 2.6);
      B.add('mqGlass', facadeUV(extrudeUp(shapeOf(per), bh), bh / 2, .12, true), mat(x, y, z));
      const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), strut = new THREE.BoxGeometry(.016, bh * 1.41, .016);
      for (let i = 0; i < per.length; i += 2) { const a = per[i], b = per[(i + 1) % per.length];
        const t = new THREE.Vector3(b.x - a.x, 0, -(b.y - a.y)).normalize();
        for (const sg of [1, -1]) { q.setFromUnitVectors(up, t.clone().multiplyScalar(sg).add(up).normalize());
          B.add('mqWhite', strut, new THREE.Matrix4().compose(new THREE.Vector3(x + a.x * 1.01, y + bh / 2, z - a.y * 1.01), q, new THREE.Vector3(1, .7, 1))); } }
      const ring = shapeOf(ovalPts(bx + .22, bz + .2, 64, 2.6)); ring.holes.push(new THREE.Path(ovalPts(bx - .05, bz - .1, 64, 2.6).reverse()));
      B.add('mqWhite', extrudeUp(ring, .1), mat(x, y + bh, z));
      B.add('mqWhite', extrudeUp(shapeOf(ovalPts(bx - .04, bz - .08, 64, 2.6)), .03), mat(x, y + bh + .04, z));
      for (let i = 0; i < 9; i++) { const a = R(0, PI * 2), rr = R(.6, .95); P.addH('palm', x + Math.cos(a) * bx * rr, y + bh + .07, z + Math.sin(a) * bz * rr, R(.22, .32)); }
      // torre: lajes que giram e se inclinam aos poucos, vidro recuado e floreiras com plantas pendentes
      const N = 20, fh = .15, y0 = y + bh + .1;
      for (let i = 0; i < N; i++) { const t = i / N, yy = y0 + i * fh, ox = .12 * Math.sin(t * PI) - .1 * t, ry = .25 * t;
        B.add('mqWhite', extrudeUp(shapeOf(ovalPts(.78, .42, 40, 3.2)), .03), mat(x + ox, yy + fh - .03, z, 0, ry, 0));
        B.add('mqGlass', facadeUV(extrudeUp(shapeOf(ovalPts(.66, .34, 40, 3.2)), fh - .03), fh, .1, true), mat(x + ox, yy, z, 0, ry, 0));
        const c = Math.cos(ry), sn = Math.sin(ry);
        for (let j = 0; j < 7; j++) { const lx = -.6 + j * .2, lz = .4; P.addH('fern', x + ox + lx * c + lz * sn, yy + fh, z - lx * sn + lz * c, R(.05, .08)); }
      }
      // duas lâminas em vela (perfil curvo extrudado)
      const blade = (side, yA, yB, x0, lean, bulge, th, d) => { const L = [], Rr = [];
        for (let i = 0; i <= 24; i++) { const t = i / 24, yy = yA + (yB - yA) * t, xx = side * (x0 + lean * t * t + bulge * Math.sin(t * PI));
          L.push(new THREE.Vector2(xx, yy)); Rr.push(new THREE.Vector2(xx + side * th * (1 - .55 * t), yy)); }
        const sh = new THREE.Shape([...L, ...Rr.reverse()]);
        return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 3, curveSegments: 4 }).translate(0, 0, -d / 2); };
      B.add('mqWhite', blade(1, 0, N * fh + .35, .8, -.2, .12, .2, .9), mat(x, y0 - .02, z, 0, .1, 0));
      B.add('mqWhite', blade(-1, .9, N * fh - .4, .74, .1, .22, .16, .7), mat(x, y0, z, 0, .1, 0));
      return y0 + N * fh + .4;
    },
    park(x, y, z) {   // Parque: quatro "pétalas" de cobertura branca em estrela, bordas em LED e um programa em cada pátio
      B.add('mqConc', new THREE.CylinderGeometry(2.95, 2.95, .03, 64), mat(x, y + .015, z));
      B.add('mqWhite', new THREE.CylinderGeometry(.55, .6, .06, 32), mat(x, y + .03, z));   // praça central
      const court = [], lobes = [[PI / 2, 2.55, .62], [PI * 1.15, 2.4, .58], [-PI * .18, 2.5, .6], [-PI * .62, 2.2, .52]];
      lobes.forEach(([th, Rr, sp], k) => {
        const tri = [[Math.cos(th) * .45, Math.sin(th) * .45], [Math.cos(th - sp) * Rr, Math.sin(th - sp) * Rr], [Math.cos(th + sp) * Rr, Math.sin(th + sp) * Rr]];
        const out = chaikin(tri, 5), cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3 + Math.cos(th) * .18, cz = (tri[0][1] + tri[1][1] + tri[2][1]) / 3 + Math.sin(th) * .18;
        const hole = out.map(([a, b]) => [cx + (a - cx) * .58, cz + (b - cz) * .58]);
        const o = isCW(out) ? out.slice().reverse() : out, h = isCW(hole) ? hole : hole.slice().reverse();
        // cobertura inclinada: baixa na borda externa, sobe até a borda do pátio (que é iluminada)
        const lo = .07, hi = .5 - k * .06;
        const roof = new THREE.ShapeGeometry(shapeXZ(o, [h]), 2).rotateX(-PI / 2), rp = roof.attributes.position;
        const near = (px, pz, pts) => pts.reduce((m, [a, b]) => Math.min(m, Math.hypot(px - a, pz - b)), 1e9);
        for (let i = 0; i < rp.count; i++) { const px = rp.getX(i), pz = rp.getZ(i); rp.setY(i, near(px, pz, hole) < near(px, pz, out) ? hi : lo); }
        roof.computeVertexNormals(); B.add('mqWhite', roof, mat(x, y + .03, z));
        const wall = (pts, hh) => { const v = pts.map(([a, b]) => new THREE.Vector2(a, b)); B.add('mqWhite', band(v, hh), mat(x, y + .03, z)); B.add('mqWhite', band(v.slice().reverse(), hh), mat(x, y + .03, z)); };
        wall(hole, hi); wall(out, lo);
        const tube = (pts, yy, r) => B.add('glow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(x + a, yy, z + b)), true), 160, r, 4, true));
        tube(hole, y + .03 + hi, .014); tube(out, y + .03 + lo, .012);
        B.add('lawn', extrudeUp(shapeXZ(h.slice().reverse()), .01, 2), mat(x, y + .03, z));
        if (k === 0) court.push(new THREE.BoxGeometry(.5, .012, .9).rotateY(th - PI / 2).translate(x + cx, y + .045, z + cz));   // quadras
        else if (k === 1) for (let j = 0; j < 9; j++) P.addH('pine', x + cx + R(-.3, .3), y + .04, z + cz + R(-.3, .3), R(.2, .32));   // bosque
        else if (k === 2) for (let j = 0; j < 3; j++) { const d = (j - 1) * .2; B.add('soil', new THREE.BoxGeometry(.42, .03, .14), mat(x + cx - Math.sin(th) * d, y + .045, z + cz + Math.cos(th) * d, 0, -th, 0)); greenery(x + cx - Math.sin(th) * d, y + .06, z + cz + Math.cos(th) * d, .15, .05, 4); }   // canteiros
        else greenery(x + cx, y + .04, z + cz, .2, .2, 6);
      });
      const cm = new THREE.Mesh(mergeGeometries(court), new THREE.MeshStandardMaterial({ color: 0x5f86c9, roughness: .55 })); cm.receiveShadow = true; scene.add(cm);
      return y + .4;
    },
    pier(x, y, z) {   // Píer: pavilhão de cobertura em balanço sobre a água, forro de madeira e fachada de vidro
      const wm = new THREE.Mesh(new THREE.CircleGeometry(2.72, 64).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: 0x40606e, roughness: .06, metalness: .25, envMapIntensity: 1.6 }));
      wm.position.set(x, y + .012, z); wm.receiveShadow = true; scene.add(wm);   // espelho d'água opaco (a água do lago é translúcida e some sobre a grama)
      const ry = 0, c = Math.cos(ry), sn = Math.sin(ry), L = (u, w) => [x + u * c + w * sn, z - u * sn + w * c];
      const at = (u, w, yy, rz = 0) => { const [ax, az] = L(u, w); return mat(ax, yy, az, 0, ry, rz); };
      B.add('mqConc', new THREE.BoxGeometry(3.7, .1, 1.15), at(.2, 0, y + .06));   // píer
      B.add('mqWhite', new THREE.BoxGeometry(3.74, .025, 1.2), at(.2, 0, y + .12));
      const [qx, qz] = L(.4, -1.45); B.add('mqConc', new THREE.BoxGeometry(2.6, .12, .55), mat(qx, y + .06, qz, 0, ry, 0));   // cais de pedra
      // cobertura: perfil em cunha (bico em balanço à frente, cauda ondulada atrás)
      const top = [[-1.55, .66], [-.9, .6], [-.2, .5], [.25, .3], [.55, .16], [.9, .2], [1.2, .12], [1.55, .08]], bot = [[1.55, .02], [.2, .02], [-.15, .03], [-1.55, .6]];
      const sh = new THREE.Shape([...top, ...bot].map(([u, v]) => new THREE.Vector2(u, v)));
      const roof = new THREE.ExtrudeGeometry(sh, { depth: .95, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -.475);
      const [px, pz] = L(0, 0), yb = y + .135;
      B.add('mqWhite', roof, mat(px, yb, pz, 0, ry, 0));
      // forro de madeira sob o balanço (plano inclinado) e caixa de vidro
      B.add('mqWood', new THREE.BoxGeometry(Math.hypot(1.4, .57), .008, .9), at(-.85, 0, yb + .3, Math.atan2(-.57, 1.4)));
      { const [gx, gz] = L(-.7, 0); glassBox(gx, yb, gz, .02, .22, .85, 1, ry, .12); }   // fachada de vidro sob o forro
      for (let i = 0; i < 14; i++) { const u = -1.45 + i * .09, v = .6 - (u + 1.55) / 1.4 * .57 - .024;   // pontos de luz no forro
        for (const w of [-.25, .1, .38]) { const [lx, lz] = L(u + (w > 0 ? .04 : 0), w); B.add('down', new THREE.SphereGeometry(.009, 6, 4), mat(lx, yb + v, lz)); } }
      for (let i = 0; i < 9; i++) { const [hx, hz] = L(R(-1.5, .4), R(-.4, .4)); B.add('dark', new THREE.CylinderGeometry(.012, .012, .07, 5), mat(hx, yb + .035, hz)); }   // pessoas
      return yb + .75;
    },
    blu(x, y, z) {   // Le Blu: torre de varandas curvas brancas com faixa verde, base com pórticos arredondados e painéis de muxarabi
      const ph = .62, w = 1.9, d = 1.3;
      glassBox(x, y, z, w - .12, ph, d - .12, 2, 0, .16);
      // pórticos brancos de cantos arredondados na frente e nas laterais
      const frame = (fw, fh, cxx, czz, ry, fill) => { const o = roundRect(fw, fh, .14), i = roundRect(fw - .1, fh - .1, .1);
        const s2 = new THREE.Shape(o); s2.holes.push(new THREE.Path(i.slice().reverse()));
        B.add('mqWhite', new THREE.ExtrudeGeometry(s2, { depth: .09, bevelEnabled: false, curveSegments: 4 }).translate(0, fh / 2, -.045), mat(cxx, y, czz, 0, ry, 0));
        if (fill) B.add('mqWood', new THREE.BoxGeometry(fw - .1, fh - .1, .02).translate(0, fh / 2, 0), mat(cxx, y, czz, 0, ry, 0)); };
      frame(.95, ph, x - .45, z + d / 2, 0, true); frame(.8, ph * .92, x + .45, z + d / 2, 0, false); frame(1.25, ph, x - w / 2, z, PI / 2, true); frame(1.25, ph * .9, x + w / 2, z, PI / 2, true);
      box('mqWood', x + .45, y + ph * .45, z + d / 2 + .12, .7, .03, .25);   // marquise
      // torre: lajes onduladas (sacadas curvas alternadas), vidro, faixa verde vertical
      const N = 26, fh = .14, y0 = y + ph, tw = 1.25, td = .95;
      B.add('mqGlass', facadeUV(new THREE.BoxGeometry(tw * .84, N * fh, td * .84).translate(0, N * fh / 2, 0), fh, .12), mat(x, y0, z));
      for (let i = 0; i <= N; i++) { const yy = y0 + i * fh - .025, sg = i % 2 ? 1 : -1, pts = [];
        for (let k = 0; k < 64; k++) { const a = k / 64 * PI * 2, ca = Math.cos(a), sa = Math.sin(a), bump = 1 + .07 * sg * Math.sin(a * 2);
          pts.push(new THREE.Vector2(tw / 2 * Math.sign(ca) * Math.abs(ca) ** .35 * bump, td / 2 * Math.sign(sa) * Math.abs(sa) ** .35 * (1 + .05 * sg * Math.cos(a * 3)))); }
        B.add('mqWhite', extrudeUp(shapeOf(pts), .03), mat(x, yy, z));
        if (i > 0 && i < 13) for (let j = 0; j < 3; j++) P.addH('fern', x - .15 + j * .12, yy + .03, z + td / 2 * .95, R(.05, .08));   // faixa verde
      }
      box('mqWhite', x, y0 + N * fh, z, tw * .7, .12, td * .6);
      for (let i = 0; i < 6; i++) { const a = R(-.4, PI + .4); P.addH('palm', x + Math.cos(a) * 1.25, y, z + Math.sin(a) * .95 + .1, R(.4, .6)); }
      return y0 + N * fh + .2;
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
    if (p.model !== 'pier') for (let i = 0; i < Math.round(r * 10); i++) { const a = R(0, PI * 2), rr = R(r - .75, r - .3); P.addH('pine', p.x + Math.cos(a) * rr, 1.02, p.z + Math.sin(a) * rr, R(.25, .45)); }
    const topY = MODELS[p.model](p.x, 1.04, p.z, r);
    p.topY = topY; p.hotspotY = topY + .9;
    const pick = new THREE.Mesh(new THREE.CylinderGeometry(r, r, topY + .5, 12));
    pick.position.set(p.x, (topY + .5) / 2, p.z); pick.updateMatrixWorld(); pick.userData.i = idx; picks.push(pick);
  });
  scene.add(new THREE.Mesh(mergeGeometries(halos), M.halo));
  return picks;
}
