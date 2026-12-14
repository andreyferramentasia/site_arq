// Jiboias pendentes (claraboias e borda do mezanino): folhas-coração ao longo de um caule.
// Única vegetação gerada pelo código: não existe jiboia pronta com licença livre. As demais
// plantas são modelos 3D em assets/models (ver realplants.js).
import * as THREE from 'three';
import { mat } from './builder.js';
import { R } from '../rand.js';

const V3 = THREE.Vector3;
const HEART = [0, .5];   // célula da folha-coração no atlas (textures.js → leafAtlas)

/** Folha com curvatura real: dobra em "V" na nervura central + arco ao longo do comprimento. */
function leafGeo() {
  const g = new THREE.PlaneGeometry(1, 1, 2, 4).translate(0, .5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.abs(x) * .3 + y * y * .22); }
  g.computeVertexNormals();
  return g;
}
const tint = ao => { const v = R(.82, 1.06) * ao; return new THREE.Color(v * R(.92, 1.06), v * R(.95, 1.05), v * R(.82, .98)); };

export class Vines {
  constructor(density = 1) { this.d = density; this.leaves = []; this.stems = []; this.chunks = []; }

  vine(x, y, z, len, size = .15) {
    const ph = R(0, 6.3), sway = R(.04, .12), n = Math.max(4, Math.round(len / .11 * Math.sqrt(this.d)));
    let px = x, pz = z;
    for (let i = 0; i <= n; i++) {
      const t = i / n, py = y - t * len, nx = x + Math.sin(t * 4 + ph) * sway * t, nz = z + Math.cos(t * 3 + ph) * sway * t;
      if (i) this.stems.push(px, y - (i - 1) / n * len, pz, nx, py, nz);
      px = nx; pz = nz;
      const s = size * R(.7, 1.2) * (1 - .35 * t);
      this.leaves.push({ m: mat(nx, py, nz, R(1.1, 2.0), R(0, 6.3), R(-.4, .4), s * .9, s, s), col: tint(R(.75, 1.05)), c: new V3(nx, py + .05, nz) });
    }
  }

  /** InstancedMesh por bloco espacial de 14 m (o que está fora da tela não é desenhado). */
  build(scene, M) {
    const geo0 = leafGeo(), CH = 14, _p = new V3(), groups = new Map();
    for (const it of this.leaves) {
      _p.setFromMatrixPosition(it.m);
      const key = `${Math.floor(_p.x / CH)},${Math.floor(_p.z / CH)},${_p.y > 8 ? 1 : 0}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(it);
    }
    for (const list of groups.values()) {
      const n = list.length, geo = geo0.clone();
      const atl = new Float32Array(n * 2), cen = new Float32Array(n * 3);
      const im = new THREE.InstancedMesh(geo, M.foliage, n);
      list.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.col); atl[i * 2] = HEART[0]; atl[i * 2 + 1] = HEART[1]; cen[i * 3] = it.c.x; cen[i * 3 + 1] = it.c.y; cen[i * 3 + 2] = it.c.z; });
      geo.setAttribute('aAtlas', new THREE.InstancedBufferAttribute(atl, 2));
      geo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(cen, 3));
      im.customDepthMaterial = M.foliageDepth;
      im.castShadow = im.receiveShadow = true;
      im.computeBoundingSphere();
      scene.add(im);
      this.chunks.push(im);
    }
    if (this.stems.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.stems, 3));
      scene.add(new THREE.LineSegments(g, M.stem));
    }
    this.leaves = null;
  }
}
