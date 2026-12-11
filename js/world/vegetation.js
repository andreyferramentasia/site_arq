import * as THREE from 'three';
import { mat } from './builder.js';
import { rnd, R } from '../rand.js';

const V3 = THREE.Vector3;
const ATLAS = { broad: [0, 0], twig: [.5, 0], heart: [0, .5], frond: [.5, .5] };

/* Geometrias com curvatura real (não são cartões planos):
   dobra em "V" na nervura central + arco ao longo do comprimento. */
function bent(wSeg, hSeg, fold, arch) {
  const g = new THREE.PlaneGeometry(1, 1, wSeg, hSeg).translate(0, .5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.abs(x) * fold + y * y * arch); }
  g.computeVertexNormals();
  return g;
}
const GEOS = () => ({ leaf: bent(2, 4, .3, .22), card: bent(1, 2, .05, .14), frond: bent(2, 10, .32, .75) });

/** Cor por instância = variação natural × oclusão (folhas internas/baixas mais escuras). */
function tint(ao = 1, warm = 0) {
  const v = R(.82, 1.06) * ao;
  return new THREE.Color(v * R(.92, 1.06) * (1 + warm * .25), v * R(.95, 1.05), v * R(.82, .98) * (1 - warm * .3));
}

export class Foliage {
  constructor(density = 1) {
    this.d = density;
    this.items = { leaf: [], card: [], frond: [] };
    this.trunks = []; this.stems = []; this.mini = [];
    this.chunks = [];
    this.hold = 0;
  }
  push(kind, atlas, m, col, center) { this.items[kind].push({ m, col, a: ATLAS[atlas], c: center }); }
  keep(p = 1) { return rnd() < this.d * p; }

  /* ---------- plantas ---------- */
  tropical(x, z, y0, s, n) {         // folhagem tropical larga (costela-de-adão, bananeira-de-jardim…)
    const center = new V3(x, y0 + .45 * s, z);
    n = Math.max(6, Math.round(n * Math.sqrt(this.d)));
    for (let i = 0; i < n; i++) {
      const a = R(0, Math.PI * 2), tilt = R(.5, 1.45), len = s * R(.5, .95), rr = R(0, .22) * s;
      const ao = .5 + .5 * (tilt / 1.45);
      this.push('leaf', 'broad', mat(x + Math.cos(a) * rr, y0 + R(.1, .45) * s, z + Math.sin(a) * rr, tilt, Math.PI / 2 - a, R(-.35, .35), len * R(.72, .9), len, len), tint(ao), center);
    }
  }
  fern(x, z, y0, s, n) {             // samambaia / palmeirinha baixa
    const center = new V3(x, y0 + .3 * s, z);
    for (let i = 0; i < n; i++) {
      const a = R(0, Math.PI * 2), tilt = R(.7, 1.4), len = s * R(.6, 1);
      this.push('frond', 'frond', mat(x, y0 + .05, z, tilt, Math.PI / 2 - a, R(-.2, .2), len * .42, len, len * .6), tint(R(.7, 1)), center);
    }
  }
  tree(x, z, y0, h, cr, n) {         // árvore: tronco + galhos + copa em cachos
    this.trunks.push(mat(x, y0, z, 0, R(0, 6), 0, h * .065, h * .72, h * .065));
    const crown = new V3(x, y0 + h * .78, z), clusters = [crown.clone().add(new V3(0, cr * .35, 0))];
    const nb = 4 + (rnd() * 2 | 0);
    for (let b = 0; b < nb; b++) {
      const a = b / nb * Math.PI * 2 + R(-.4, .4), tilt = R(.55, .95), len = h * R(.3, .42), y = y0 + h * R(.48, .62);
      this.trunks.push(mat(x, y, z, tilt, Math.PI / 2 - a, 0, h * .028, len, h * .028));
      clusters.push(new V3(x + Math.sin(tilt) * Math.cos(a) * len, y + Math.cos(tilt) * len, z + Math.sin(tilt) * Math.sin(a) * len));
    }
    n = Math.round(n * this.d);
    for (let i = 0; i < n; i++) {
      const c = clusters[i % clusters.length], cR = cr * R(.5, .75);
      const u = R(0, Math.PI * 2), v = Math.acos(R(-.75, 1)), rr = cR * Math.cbrt(rnd());
      const p = new V3(c.x + Math.sin(v) * Math.cos(u) * rr, c.y + Math.cos(v) * rr * .75, c.z + Math.sin(v) * Math.sin(u) * rr);
      const ao = THREE.MathUtils.clamp(.45 + .55 * (rr / cR) * (.75 + .25 * Math.cos(v)), .35, 1.05);
      const s = cr * R(.55, .78);
      this.push('card', 'twig', mat(p.x, p.y, p.z, R(-.4, 1.9), R(0, 6.3), R(-.6, .6), s, s, s * .5), tint(ao), crown);
    }
  }
  palm(x, z, y0, h) {
    this.trunks.push(mat(x, y0, z, R(-.05, .05), 0, R(-.05, .05), .17, h, .17));
    const top = new V3(x, y0 + h, z);
    for (let i = 0; i < 15; i++) {
      const a = i / 15 * Math.PI * 2 + R(-.15, .15), tilt = R(.85, 1.65), L = R(2.6, 3.5), old = i % 6 === 0;
      this.push('frond', 'frond', mat(x, y0 + h, z, old ? 2.2 : tilt, Math.PI / 2 - a, R(-.2, .2), L * .36, L, L * .55), old ? new THREE.Color(1.05, .8, .45) : tint(R(.8, 1)), top);
    }
  }
  vine(x, y, z, len, size = .15) {   // jiboia pendente: folhas-coração ao longo do caule
    const ph = R(0, 6.3), sway = R(.04, .12), n = Math.max(4, Math.round(len / .11 * Math.sqrt(this.d)));
    let px = x, pz = z;
    for (let i = 0; i <= n; i++) {
      const t = i / n, py = y - t * len, nx = x + Math.sin(t * 4 + ph) * sway * t, nz = z + Math.cos(t * 3 + ph) * sway * t;
      if (i) this.stems.push(px, y - (i - 1) / n * len, pz, nx, py, nz);
      px = nx; pz = nz;
      const s = size * R(.7, 1.2) * (1 - .35 * t);
      this.push('leaf', 'heart', mat(nx, py, nz, R(1.1, 2.0), R(0, 6.3), R(-.4, .4), s * .9, s, s), tint(R(.75, 1.05)), new V3(nx, py + .05, nz));
    }
  }
  miniTree(x, y, z, s = 1) {         // árvores de maquete
    this.trunks.push(mat(x, y, z, 0, 0, 0, .012 * s, .14 * s, .012 * s));
    this.mini.push([mat(x, y + .15 * s, z, R(0, 3), R(0, 3), 0, .09 * s, .11 * s, .09 * s), new THREE.Color().setHSL(R(.22, .3), R(.4, .6), R(.22, .34))]);
  }

  /* ---------- montagem: InstancedMesh por bloco espacial (14 m) ---------- */
  build(scene, M) {
    const geos = GEOS(), CH = 14, _p = new V3();
    for (const kind of Object.keys(this.items)) {
      const groups = new Map();
      for (const it of this.items[kind]) {
        _p.setFromMatrixPosition(it.m);
        const key = `${Math.floor(_p.x / CH)},${Math.floor(_p.z / CH)},${_p.y > 8 ? 1 : 0}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(it);
      }
      for (const list of groups.values()) {
        for (let i = list.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [list[i], list[j]] = [list[j], list[i]]; } // embaralha → LOD remove folhas aleatórias
        const n = list.length, geo = geos[kind].clone();
        const atl = new Float32Array(n * 2), cen = new Float32Array(n * 3);
        const im = new THREE.InstancedMesh(geo, M.foliage, n);
        list.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.col); atl[i * 2] = it.a[0]; atl[i * 2 + 1] = it.a[1]; cen[i * 3] = it.c.x; cen[i * 3 + 1] = it.c.y; cen[i * 3 + 2] = it.c.z; });
        geo.setAttribute('aAtlas', new THREE.InstancedBufferAttribute(atl, 2));
        geo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(cen, 3));
        im.customDepthMaterial = M.foliageDepth;
        im.castShadow = im.receiveShadow = true;
        im.computeBoundingSphere();
        scene.add(im);
        this.chunks.push({ im, full: n, sphere: im.boundingSphere });
      }
    }
    if (this.trunks.length) {
      const t = new THREE.InstancedMesh(new THREE.CylinderGeometry(.6, 1, 1, 8, 1).translate(0, .5, 0), M.trunk, this.trunks.length);
      this.trunks.forEach((m, i) => t.setMatrixAt(i, m)); t.castShadow = t.receiveShadow = true; t.computeBoundingSphere(); scene.add(t);
    }
    if (this.mini.length) {
      const t = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), M.mini, this.mini.length);
      this.mini.forEach(([m, c], i) => { t.setMatrixAt(i, m); t.setColorAt(i, c); }); t.castShadow = t.receiveShadow = true; t.computeBoundingSphere(); scene.add(t);
    }
    if (this.stems.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.stems, 3));
      scene.add(new THREE.LineSegments(g, M.stem));
    }
    this.items = null;
  }
  /** LOD: blocos distantes desenham só parte das folhas (as sombras já estão "assadas"). */
  updateLOD(cam, factor = 1) {
    if (this.hold > 0) { this.hold--; for (const c of this.chunks) c.im.count = c.full; return; }
    for (const c of this.chunks) {
      const d = Math.max(0, cam.distanceTo(c.sphere.center) - c.sphere.radius);
      const k = THREE.MathUtils.clamp(1.2 - d / 50, .3, 1) * factor;
      c.im.count = Math.max(1, Math.ceil(c.full * Math.min(1, k)));
    }
  }
  /** Antes de recalcular a sombra: todas as folhas visíveis por alguns quadros. */
  fullForShadow() { this.hold = 3; }
}
