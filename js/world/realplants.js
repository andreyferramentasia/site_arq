// Plantas: modelos 3D escaneados do Poly Haven (licença CC0: uso livre, inclusive comercial),
// hospedados no próprio site em assets/models/<pasta>/. (As jiboias pendentes ficam em vines.js.)
// Carregam DEPOIS que a página aparece (não atrasam a abertura), em qualquer aparelho,
// e são desenhadas com instancing (1 chamada de desenho por variação × material).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mat } from './builder.js';
import { FOLIAGE_U } from '../engine/materials.js';

export const PLANT_BASE = 'assets/models/';
export const LIB = {   // tipo → pasta em assets/models e arquivo .gltf
  pachira: ['pachira', 'pachira_aquatica_01'],       // árvore-da-fortuna (4 variações, até 1,9 m)
  calathea: ['calathea', 'calathea_orbifolia_01'],   // folhagem larga (5 variações)
  anthurium: ['anturio', 'anthurium_botany_01'],     // antúrio
  fern: ['samambaia', 'fern_02'],                    // samambaia (4 variações)
  shrub: ['arbusto', 'shrub_03'],                    // arbusto baixo (4 variações)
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
  /** light = usar só as variações mais leves de cada planta (celular / máquinas fracas). */
  constructor(scene, { base = PLANT_BASE, light = false } = {}) { this.scene = scene; this.base = base; this.light = light; this.slots = []; this.kinds = {}; this.meshes = []; this.seed = 1; }
  /** Reserva um lugar: tipo, posição, escala, giro, variação fixa (opcional) e inclinação (rx; PI = de cabeça para baixo). */
  add(kind, x, y, z, scale = 1, ry = Math.random() * Math.PI * 2, variant = null, rx = 0) { this.slots.push({ kind, x, y, z, scale, ry, rx, variant, seed: this.seed++ * 7919 }); }
  /** Igual a add, mas pela altura final em metros (miniaturas das maquetes). */
  addH(kind, x, y, z, height, ry = Math.random() * Math.PI * 2) { this.slots.push({ kind, x, y, z, height, ry, rx: 0, variant: null, seed: this.seed++ * 7919 }); }

  async load() {
    const kinds = [...new Set(this.slots.map(s => s.kind))], loader = new GLTFLoader();
    const results = await Promise.allSettled(kinds.map(async k => {
      const [dir, file] = LIB[k], g = await loader.loadAsync(`${this.base}${dir}/${file}_1k.gltf`);
      this._prepare(k, g.scene); this._place(k);
    }));
    results.forEach((r, i) => { if (r.status === 'rejected') console.warn('[plantas] falhou:', kinds[i], r.reason); });
    return this.meshes.length > 0;
  }
  _prepare(kind, root) {
    root.updateMatrixWorld(true);
    const groups = new Map();   // agrupa as malhas por sufixo _a, _b… (cada sufixo = uma variação)
    root.traverse(o => {
      if (!o.isMesh) return;
      const key = (o.name.match(/_([a-z])$/) || [, '_'])[1];
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
      const m = o.material; if (m.alphaTest > 0 || /leaf|leaves/i.test(m.name) || !/bark|trunk|pot/i.test(m.name)) addTranslucency(m);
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
        mine.forEach((s, i) => { const k = s.height ? s.height / v.height : s.scale; im.setMatrixAt(i, mat(s.x, s.y, s.z, s.rx, s.ry, 0, k, k, k).multiply(part.local)); });
        im.castShadow = im.receiveShadow = true;
        im.computeBoundingSphere();
        im.matrixAutoUpdate = false; im.updateMatrix();
        this.scene.add(im); this.meshes.push(im);
      }
    });
  }
}
