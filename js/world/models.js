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
    sail(x, y, z) {   // Torre Verde: lâmina torcida (face verde × face de vidro com LEDs), faixa branca em "S" que vira gancho no topo, base-barco com diagrid
      const W = 1.35, D = .62, N = 30, fh = .155;
      // ---- base em forma de barco: treliça de losangos sobre vidro, borda branca grossa e terraço com palmeiras
      const px = x - .35, bx = 1.42, bz = .78, bh = .4, per = ovalPts(bx, bz, 72, 3.2);
      B.add('mqGlass', facadeUV(extrudeUp(shapeOf(ovalPts(bx - .04, bz - .04, 72, 3.2)), bh), bh / 3, .1, true), mat(px, y, z));
      const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), strut = new THREE.BoxGeometry(.022, bh * .72, .02);
      for (let row = 0; row < 2; row++) for (let i = 0; i < per.length; i++) { const a = per[i], b = per[(i + 1) % per.length];
        const t = new THREE.Vector3(b.x - a.x, 0, -(b.y - a.y)).normalize(), bulge = 1 + .03 * Math.sin((row + .5) / 2 * PI);
        for (const sg of [1, -1]) { q.setFromUnitVectors(up, t.clone().multiplyScalar(sg).add(up).normalize());
          B.add('mqWhite', strut, new THREE.Matrix4().compose(new THREE.Vector3(px + a.x * bulge, y + bh * (.25 + row * .5), z - a.y * bulge), q, new THREE.Vector3(1, .72, 1))); } }
      const rim = shapeOf(ovalPts(bx + .2, bz + .16, 72, 3.2)); rim.holes.push(new THREE.Path(ovalPts(bx - .1, bz - .1, 72, 3.2).reverse()));
      B.add('ceiling', new THREE.ExtrudeGeometry(rim, { depth: .13, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 3, curveSegments: 6 }).rotateX(-PI / 2), mat(px, y + bh, z));
      B.add('mqWhite', extrudeUp(shapeOf(ovalPts(bx - .08, bz - .08, 72, 3.2)), .04), mat(px, y + bh + .06, z));
      const roofY = y + bh + .1;
      for (let i = 0; i < 10; i++) { const a = R(PI * .55, PI * 1.45), rr = R(.55, .9); P.addH('palm', px + Math.cos(a) * bx * rr, roofY, z + Math.sin(a) * bz * rr, R(.22, .34)); }
      // ---- torre: cada andar gira um pouco e desliza (torção em "S")
      const y0 = roofY + .22, H = N * fh;
      const ry = t => .85 * (t - .5), ox = t => .2 * Math.sin(PI * t) - .06 * t;
      const F = (t, lx, lz) => { const r = ry(t), c = Math.cos(r), sn = Math.sin(r); return [x + ox(t) + lx * c + lz * sn, z - lx * sn + lz * c]; };
      glassBox(x, roofY, z, W * .8, .22, D * .8, 1, ry(0), .14);   // térreo envidraçado (pilotis)
      for (let i = 0; i < 4; i++) P.addH('palm', x + R(-.5, .5), roofY, z + D * .55 + R(0, .15), R(.2, .3));
      for (let i = 0; i < N; i++) { const t = (i + .5) / N, yy = y0 + i * fh, r = ry(t), [cx, cz] = F(t, 0, 0);
        B.add('mqWhite', extrudeUp(new THREE.Shape(roundRect(W, D + .08, .05)), .025), mat(cx, yy + fh - .025, cz, 0, r, 0));
        B.add('mqGlass', facadeUV(extrudeUp(new THREE.Shape(roundRect(W - .06, D - .1, .03)), fh - .025), fh, .1), mat(cx, yy, cz, 0, r, 0));
        const [bxx, bzz] = F(t, 0, D / 2 + .03); B.add('mqWhite', new THREE.BoxGeometry(W - .08, .045, .05), mat(bxx, yy + fh, bzz, 0, r, 0));   // floreira
        for (let k = 0; k < 8; k++) { const [fx, fz] = F(t, -W / 2 + .1 + k * (W - .2) / 7, D / 2 + .04); P.addH('fern', fx, yy + fh + .03, fz, R(.06, .1)); }
      }
      // ---- faixas brancas: malha "lofted" (seção retangular arredondada que acompanha a torção)
      const loft = (levels) => { const S = 24, pos = [], uv = [], idx = [];
        for (const [yy, t, side, th, hz] of levels) { const cxl = side * (W / 2 + th / 2 - .03);
          for (let k = 0; k <= S; k++) { const a = (k / S + .25) * PI * 2, ca = Math.cos(a), sa = Math.sin(a);
            const [wx, wz] = F(t, cxl + th / 2 * Math.sign(ca) * Math.abs(ca) ** .45, hz * Math.sign(sa) * Math.abs(sa) ** .45); pos.push(wx, yy, wz); uv.push(k / S * 8, yy * 6); } }
        for (let l = 0; l < levels.length - 1; l++) for (let k = 0; k < S; k++) { const a = l * (S + 1) + k, b = a + 1, c2 = a + S + 1, d = b + S + 1; idx.push(a, c2, b, b, c2, d); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx); g.computeVertexNormals(); return g; };
      const M2 = 48, hz0 = D / 2 + .08, right = [], left = [];
      for (let k = 0; k <= M2; k++) { const s2 = k / M2, yy = roofY - .05 + s2 * (H + .3), t = Math.max(0, Math.min(1, (yy - y0) / H));
        const th = .13 + .55 * (1 - s2) ** 4, end = Math.min(1, (1 - s2) / .03 + .15);   // alarga embaixo e se funde à borda da base
        right.push([yy, t, 1, th * Math.min(1, end), hz0 * Math.min(1, end ** .5)]); }
      for (let k = 0; k <= M2; k++) { const s2 = k / M2, t = .16 + s2 * .84, yy = y0 + t * H + .04;
        const th = .08 + .1 * Math.sin(PI * s2) ** .8, e0 = Math.min(1, s2 / .06), e1 = Math.min(1, (1 - s2) / .03 + .2);   // ponta de baixo arredondada (solta)
        left.push([yy, t, -1, th * Math.min(e0 ** .5, e1), hz0 * Math.min(e0 ** .35, e1 ** .5)]); }
      B.add('ceiling', loft(right)); B.add('ceiling', loft(left));   // branco acetinado (o mesmo das colunas): painéis lisos como no render
      // ---- gancho no topo: sai da faixa direita, passa por cima e avança sobre a face de vidro
      const topY = y0 + H + .02, [hx, hzz] = F(1, .2, -.12);
      B.add('ceiling', new THREE.ExtrudeGeometry(new THREE.Shape(roundRect(W * .9, D + .36, .14)), { depth: .12, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 3 }).rotateX(-PI / 2), mat(hx, topY, hzz, 0, ry(1), 0));
      // ---- linhas de LED na face de vidro, acompanhando a curva
      for (const b0 of [-.32, .02, .34]) { const pts = [];
        for (let k = 0; k <= 30; k++) { const t = k / 30, [lx, lz] = F(t, b0 + .14 * Math.sin(PI * t * .9), -(D - .1) / 2 - .012); pts.push(new THREE.Vector3(lx, y0 + t * H, lz)); }
        B.add('glow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .008, 4)); }
      return topY + .2;
    },
    pier(x, y, z) {   // Pavilhão do Píer: cunha em balanço com lateral de madeira iluminada, placa branca no topo e cauda branca ondulada
      const wm = new THREE.Mesh(new THREE.CircleGeometry(2.62, 72).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: 0x3e5c6a, roughness: .05, metalness: .3, envMapIntensity: 1.7 }));
      wm.position.set(x, y + .012, z); wm.receiveShadow = true; scene.add(wm);   // espelho d'água (opaco: a água do lago é translúcida)
      const ry = 0, c = Math.cos(ry), sn = Math.sin(ry), L = (u, w) => [x + u * c + w * sn, z - u * sn + w * c];
      const at = (u, w, yy, rz = 0) => { const [ax, az] = L(u, w); return mat(ax, yy, az, 0, ry, rz); };
      const prism = (pts, depth, bevel = 0) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))),
        { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -depth / 2);
      // píer: base de concreto escuro na água + tablado branco com borda
      B.add('mqConc', new THREE.BoxGeometry(3.5, .09, 1.02), at(.1, 0, y + .055));
      B.add('mqWhite', new THREE.BoxGeometry(3.6, .035, 1.12), at(.1, 0, y + .115));
      const yb = y + .133;
      // cais de pedra ao lado, com uma cobertura leve sobre pilares finos
      B.add('mqConc', new THREE.BoxGeometry(2.1, .16, .62), at(.75, -1.55, y + .08));
      B.add('mqWhite', new THREE.BoxGeometry(1.5, .014, .42), at(.85, -1.55, y + .43));
      for (const u of [.2, .7, 1.2]) for (const w of [-1.4, -1.7]) B.add('dark', new THREE.CylinderGeometry(.008, .008, .27, 5), at(u + .05, w, y + .295));
      // cunha: lateral e forro de madeira (acesos como ao pôr do sol)
      const wedge = prism([[-1.55, .66], [.05, .62], [.05, .0]], .9);
      const woodLit = new THREE.MeshStandardMaterial({ color: 0xc89466, roughness: .55, emissive: 0xffa860, emissiveIntensity: .6 });
      const wg = new THREE.Mesh(wedge, woodLit); wg.applyMatrix4(at(0, 0, yb)); wg.castShadow = wg.receiveShadow = true; scene.add(wg);
      wg.onBeforeRender = () => { if (woodLit.map !== M.mqWood.map) { woodLit.map = woodLit.emissiveMap = M.mqWood.map; woodLit.color.copy(M.mqWood.color); woodLit.needsUpdate = true; } };   // acompanha a textura de madeira PBR (chega depois)
      // placa branca do topo (em balanço) e contorno branco da lateral
      B.add('mqWhite', prism([[-1.62, .705], [-1.62, .655], [.12, .615], [.12, .67]], .97), at(0, 0, yb));
      const hyp = Math.hypot(1.6, .66), ang = Math.atan2(.66, -1.6);
      for (const w of [-.465, .465]) B.add('mqWhite', new THREE.BoxGeometry(hyp, .035, .035), at(-.75, w, yb + .33, ang));
      // pontos de luz no forro inclinado e a entrada de vidro acesa no fundo
      const nU = -.38, nV = -.92;
      for (let i = 0; i < 15; i++) { const u = -1.45 + i * .1, v = (.05 - u) / 1.6 * .66;
        for (const w of [-.3, 0, .3]) B.add('down', new THREE.SphereGeometry(.008, 6, 4), at(u + nU * .012, w, yb + v + nV * .012)); }
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(.34, .7).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, .72, .38) }));
      glow.applyMatrix4(at(-.12 + nU * .01, 0, yb + .07 + nV * .01, ang)); scene.add(glow);
      // cauda branca: sobe pelo fundo da cunha e desce ondulando ao longo do píer
      const tail = new THREE.SplineCurve([[.0, .66], [.25, .55], [.5, .3], [.8, .17], [1.15, .14], [1.45, .18], [1.68, .16]].map(([u, v]) => new THREE.Vector2(u, v))).getPoints(40);
      B.add('mqWhite', prism([...tail.map(p => [p.x, p.y]), [1.7, .0], [.0, .0]], .62, .05), at(0, -.08, yb));
      // pessoas no píer
      for (let i = 0; i < 12; i++) { const u = R(-1.6, .6), w = R(-.45, .45); B.add('dark', new THREE.CylinderGeometry(.011, .011, .07, 5), at(u, w, yb + .035)); }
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
