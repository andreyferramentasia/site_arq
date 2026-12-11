import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
/** Matriz de transformação: posição, rotação (rx=inclinação, ry=giro) e escala. */
export function mat(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
}

const KEEP = new Set(['position', 'normal', 'uv']);
/**
 * "Baldes" por material: toda geometria estática do mesmo material vira UMA malha
 * (uma chamada de desenho). É a principal otimização da cena.
 */
export class Buckets {
  constructor() { this.lists = new Map(); this.uvWorld = {}; }
  add(name, geo, m) {
    let g = geo.clone();
    if (m) g.applyMatrix4(m);
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k);
    if (this.uvWorld[name]) boxUV(g, this.uvWorld[name]);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!this.lists.has(name)) this.lists.set(name, []);
    this.lists.get(name).push(g);
  }
  build(scene, M, { noShadow = [], noCast = [] } = {}) {
    for (const [name, list] of this.lists) {
      if (!list.length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(list), M[name]);
      mesh.castShadow = !noShadow.includes(name) && !noCast.includes(name);
      mesh.receiveShadow = !noShadow.includes(name);
      mesh.name = 'merged:' + name;
      scene.add(mesh);
      list.forEach(g => g.dispose());
    }
    this.lists.clear();
  }
}

/** Inverte as faces (para ver o lado de dentro de cilindros etc.). */
export function flipFaces(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of ['position', 'normal', 'uv']) {
    const a = g.attributes[k]; if (!a) continue;
    const n = a.itemSize, arr = a.array;
    for (let i = 0; i < a.count; i += 3) for (let c = 0; c < n; c++) { const t = arr[(i + 1) * n + c]; arr[(i + 1) * n + c] = arr[(i + 2) * n + c]; arr[(i + 2) * n + c] = t; }
  }
  const nr = g.attributes.normal.array; for (let i = 0; i < nr.length; i++) nr[i] = -nr[i];
  return g;
}
/** UV por projeção cúbica em coordenadas de mundo (s repetições por metro): densidade de textura igual em todas as peças. */
export function boxUV(g, s) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
    uv[i * 2] = u * s; uv[i * 2 + 1] = v * s;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
export function scaleUV(g, su, sv) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; }
/** Extrusão de um Shape 2D (x,y) deitada no piso, subindo em +y. */
export const extrudeUp = (shape, depth, seg = 6) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: seg }).rotateX(-Math.PI / 2);
