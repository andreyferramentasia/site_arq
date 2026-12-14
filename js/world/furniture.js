// Cafeteria: mesas e cadeiras de bistrô (modelo "Bistrot table and chair", Romain Ferre, Fab, CC-BY —
// créditos em assets/models/LICENCA.txt). O arquivo traz 1 mesa + 1 cadeira; aqui elas são separadas,
// centralizadas no chão e repetidas por instâncias (1 desenho por peça, qualquer número de mesas).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const URL = 'assets/models/cafe-bistro/bistro.gltf';
const IS_TABLE = /plateau|bord|bistrot_table/i;

/**
 * sets: [{ x, z, chairs, rot }] — mesa em (x, z) com `chairs` cadeiras em volta (viradas para a mesa).
 * Retorna uma Promise (carrega depois que a página aparece).
 */
export function buildCafe({ scene, sets, OBST, BLOBS }) {
  for (const s of sets) { OBST.push([s.x, s.z, 1.05]); BLOBS.push([s.x, s.z, 1.3, .7]); }
  return new GLTFLoader().loadAsync(URL).then(gltf => {
    const root = gltf.scene; root.updateMatrixWorld(true);
    const parts = { table: [], chair: [] };
    root.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.transparent) { m.transparent = false; m.alphaTest = .5; m.depthWrite = true; }   // tecido do encosto: recorte, sem erro de ordem
      parts[IS_TABLE.test(o.name) ? 'table' : 'chair'].push(o);
    });
    // centraliza cada peça: base no chão, centro em (0, 0); acha para onde fica o encosto da cadeira
    const frame = list => { const b = new THREE.Box3(); list.forEach(o => b.expandByObject(o)); const c = b.getCenter(new THREE.Vector3());
      return { off: new THREE.Matrix4().makeTranslation(-c.x, -b.min.y, -c.z), c }; };
    const T = frame(parts.table), C = frame(parts.chair);
    const back = new THREE.Box3(); parts.chair.filter(o => /tissu|BezierCurve\.013|BezierCurve\.017/i.test(o.name)).forEach(o => back.expandByObject(o));
    const bc = back.isEmpty() ? new THREE.Vector3(0, 0, -1).add(C.c) : back.getCenter(new THREE.Vector3());
    const backAng = Math.atan2(bc.z - C.c.z, bc.x - C.c.x);   // ângulo (no plano) do encosto em relação ao centro da cadeira

    const tables = sets.map(s => new THREE.Matrix4().makeRotationY(s.rot || 0).setPosition(s.x, 0, s.z));
    const chairs = [];
    for (const s of sets) for (let i = 0; i < s.chairs; i++) {
      const a = (s.rot || 0) + i / s.chairs * Math.PI * 2 + .35, d = .66;
      // gira a cadeira para o encosto apontar para fora (ângulo a): a frente fica virada para a mesa
      chairs.push(new THREE.Matrix4().makeRotationY(backAng - a).setPosition(s.x + Math.cos(a) * d, 0, s.z + Math.sin(a) * d));
    }
    const place = (list, frameOff, mats) => {
      for (const o of list) {
        const local = frameOff.clone().multiply(o.matrixWorld);
        const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length);
        mats.forEach((m, i) => im.setMatrixAt(i, m.clone().multiply(local)));
        im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im);
      }
    };
    place(parts.table, T.off, tables); place(parts.chair, C.off, chairs);
    return true;
  }).catch(e => { console.warn('cafeteria: não carregou', e); return false; });
}
