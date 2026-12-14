// Plantas: modelos 3D hospedados no próprio site em assets/models/<pasta>/ (origem e licença
// de cada um em assets/models/LICENCA.txt). Nenhuma planta é gerada pelo código.
// Carregam DEPOIS que a página aparece (não atrasam a abertura), em qualquer aparelho,
// e são desenhadas com instancing (1 chamada de desenho por variação × material).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mat } from './builder.js';
import { FOLIAGE_U } from '../engine/materials.js';

export const PLANT_BASE = 'assets/models/';
// variações descartadas (ex.: VarC da trepadeira é só galho seco)
const SKIP = { creeper: ['C'] };

export const LIB = {   // tipo → arquivo dentro de assets/models
  pachira: 'pachira/pachira_aquatica_01_1k.gltf',      // árvore-da-fortuna (4 variações, até 1,9 m) · Poly Haven
  calathea: 'calathea/calathea_orbifolia_01_1k.gltf',  // folhagem larga (5 variações) · Poly Haven
  anthurium: 'anturio/anthurium_botany_01_1k.gltf',    // antúrio · Poly Haven
  fern: 'samambaia/fern_02_1k.gltf',                   // samambaia (4 variações) · Poly Haven
  shrub: 'arbusto/shrub_03_1k.gltf',                   // arbusto baixo (4 variações) · Poly Haven
  palm: 'palmeira/alexandra_palm.gltf',                // palmeira-real (4 variações × 3 níveis de detalhe) · Quixel Megascans / Fab
  pine: 'pinheiro/pine_tree_218poly.glb',              // pinheiro leve (436 triângulos) das maquetes · KJ3D / Fab
  creeper: 'trepadeira/broom_creeper.gltf',           // trepadeira pendente (9 variações × 3 LODs) · Quixel Megascans / Fab
};

/** Translucidez nas folhas (luz atravessa quando o sol está atrás). */
function addTranslucency(m) {
  if (m.userData.trans) return; m.userData.trans = true;
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = sh => {
    sh.uniforms.uSunDir = FOLIAGE_U.uSunDir; sh.uniforms.uSunCol = FOLIAGE_U.uSunCol;
    sh.fragmentShader = 'uniform vec3 uSunDir; uniform vec3 uSunCol;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    { vec3 V = normalize(vViewPosition); float back = pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 4.0);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uSunCol * (back * .45 + .04); }`);
  };
  m.customProgramCacheKey = () => 'ph-leaf-' + m.uuid;
}

export class RealPlants {
  /** light = usar só as variações mais leves de cada planta; lod = nível de detalhe dos modelos que trazem LOD (0 = máximo). */
  constructor(scene, { base = PLANT_BASE, light = false, lod = 0 } = {}) { this.scene = scene; this.base = base; this.light = light; this.lod = lod; this.slots = []; this.kinds = {}; this.meshes = []; this.seed = 1; }
  /** Reserva um lugar: tipo, posição, escala, giro, variação fixa (opcional) e inclinação (rx; PI = de cabeça para baixo). */
  add(kind, x, y, z, scale = 1, ry = Math.random() * Math.PI * 2, variant = null, rx = 0) { this.slots.push({ kind, x, y, z, scale, ry, rx, variant, seed: this.seed++ * 7919 }); }
  /** Igual a add, mas pela altura final em metros (miniaturas das maquetes). */
  addH(kind, x, y, z, height, ry = Math.random() * Math.PI * 2) { this.slots.push({ kind, x, y, z, height, ry, rx: 0, variant: null, seed: this.seed++ * 7919 }); }
  /** Planta pendente: (x, y, z) é o ponto de onde ela pende; height = comprimento até a ponta. */
  addHang(kind, x, y, z, height, ry = Math.random() * Math.PI * 2, tint = null) { this.slots.push({ kind, x, y, z, height, ry, rx: 0, hang: true, tint, variant: null, seed: this.seed++ * 7919 }); }

  async load() {
    const kinds = [...new Set(this.slots.map(s => s.kind))], loader = new GLTFLoader();
    const results = await Promise.allSettled(kinds.map(async k => {
      const g = await loader.loadAsync(this.base + LIB[k]);
      this._prepare(k, g.scene); this._place(k);
    }));
    results.forEach((r, i) => { if (r.status === 'rejected') console.warn('[plantas] falhou:', kinds[i], r.reason); });
    return this.meshes.length > 0;
  }
  _prepare(kind, root) {
    root.updateMatrixWorld(true);
    // agrupa as malhas por variação: sufixo _a, _b… (Poly Haven) ou _VarA, _VarA_LOD1… (Megascans, escolhe o LOD)
    const groups = new Map(), hasLod = [];
    root.traverse(o => { if (o.isMesh && /_LOD\d$/.test(o.name)) hasLod.push(o); });
    const lods = new Set(hasLod.map(o => +o.name.slice(-1)).concat(hasLod.length ? [0] : []));
    const lod = Math.min(this.lod, Math.max(0, ...lods));
    root.traverse(o => {
      if (!o.isMesh) return;
      const mv = o.name.match(/_Var([A-Z])(?:_LOD(\d))?$/);
      if (mv && (+(mv[2] || 0) !== lod || (SKIP[kind] || []).includes(mv[1]))) return;
      const key = mv ? mv[1] : (o.name.match(/_([a-z])$/) || [, '_'])[1];
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
      const m = o.material;
      if (m.transparent && m.map) { m.transparent = false; m.alphaTest = .5; m.depthWrite = true; }   // recorte em vez de transparência: sem erro de ordem nas cópias
      if (m.alphaTest > 0 || /leaf|leaves/i.test(m.name) || !/bark|trunk|pot/i.test(m.name)) addTranslucency(m);
    });
    this.kinds[kind] = [...groups.values()].map(meshes => {
      const box = new THREE.Box3(); meshes.forEach(o => box.expandByObject(o));
      const c = box.getCenter(new THREE.Vector3());
      const off = new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z);   // base da planta na origem
      const tris = meshes.reduce((a, o) => a + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0);
      return { height: box.max.y - box.min.y, tris, parts: meshes.map(o => ({ geo: o.geometry, mat: o.material, local: off.clone().multiply(o.matrixWorld) })) };
    });
  }
  _place(kind) {
    const variants = this.kinds[kind];
    const slots = this.slots.filter(s => s.kind === kind);
    // metade mais leve das variações: usada nas miniaturas e em todo o modo "light"
    const all = variants.map((_, i) => i), light = [...all].sort((a, b) => variants[a].tris - variants[b].tris).slice(0, Math.ceil(all.length / 2));
    const pick = s => s.variant != null ? s.variant % variants.length : ((this.light || s.height) ? light : all)[s.seed % (this.light || s.height ? light : all).length];
    variants.forEach((v, vi) => {
      const mine = slots.filter(s => pick(s) === vi);
      if (!mine.length) return;
      for (const part of v.parts) {
        const im = new THREE.InstancedMesh(part.geo, part.mat, mine.length);
        mine.forEach((s, i) => { const k = s.height ? s.height / v.height : s.scale; im.setMatrixAt(i, mat(s.x, s.hang ? s.y - v.height * k : s.y, s.z, s.rx, s.ry, 0, k, k, k).multiply(part.local)); });
        if (mine.some(s => s.tint != null)) { const c = new THREE.Color(); mine.forEach((s, i) => im.setColorAt(i, c.set(s.tint ?? 0xffffff))); }   // tom por cópia (ex.: trepadeiras mais verdes)
        im.castShadow = im.receiveShadow = true;
        im.computeBoundingSphere();
        im.matrixAutoUpdate = false; im.updateMatrix();
        this.scene.add(im); this.meshes.push(im);
      }
    });
  }
}
