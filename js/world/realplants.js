// Plantas fotorrealistas escaneadas do Poly Haven (licença CC0: uso livre, inclusive comercial).
// Carregadas DEPOIS que a página já apareceu (não atrasam a abertura) e desenhadas com instancing.
// Para hospedar os arquivos no próprio site: baixe as pastas para assets/models/<id>/ e troque PLANT_BASE.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mat } from './builder.js';
import { FOLIAGE_U } from '../engine/materials.js';

export const PLANT_BASE = 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/';
export const LIB = {
  pachira: 'pachira_aquatica_01',     // árvore-da-fortuna (4 variações, até 1,9 m)
  calathea: 'calathea_orbifolia_01',  // folhagem larga (5 variações)
  anthurium: 'anthurium_botany_01',   // antúrio
  fern: 'fern_02',                    // samambaia (4 variações)
  shrub: 'shrub_03',                  // arbusto baixo (4 variações)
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
  constructor(scene, base = PLANT_BASE) { this.scene = scene; this.base = base; this.slots = []; this.kinds = {}; this.meshes = []; this.seed = 1; }
  /** Reserva um lugar: tipo, posição, escala, giro e (opcional) variação fixa. */
  add(kind, x, y, z, scale = 1, ry = Math.random() * Math.PI * 2, variant = null) { this.slots.push({ kind, x, y, z, scale, ry, variant, seed: this.seed++ * 7919 }); }

  /** No CDN do Poly Haven as texturas ficam em outra pasta: a API diz o endereço real de cada arquivo. */
  async _loader(id) {
    const manager = new THREE.LoadingManager();
    if (this.base === PLANT_BASE) {
      const info = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
      const inc = info?.gltf?.['1k']?.gltf?.include || {};
      manager.setURLModifier(url => { for (const k in inc) if (url.endsWith('/' + k)) return inc[k].url; return url; });
    }
    return new GLTFLoader(manager);
  }
  async load() {
    const kinds = [...new Set(this.slots.map(s => s.kind))];
    const results = await Promise.allSettled(kinds.map(async k => {
      const id = LIB[k], g = await (await this._loader(id)).loadAsync(`${this.base}${id}/${id}_1k.gltf`);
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
      return { height: box.max.y - box.min.y, parts: meshes.map(o => ({ geo: o.geometry, mat: o.material, local: off.clone().multiply(o.matrixWorld) })) };
    });
  }
  _place(kind) {
    const variants = this.kinds[kind];
    const slots = this.slots.filter(s => s.kind === kind);
    variants.forEach((v, vi) => {
      const mine = slots.filter(s => (s.variant ?? s.seed) % variants.length === vi);
      if (!mine.length) return;
      for (const part of v.parts) {
        const im = new THREE.InstancedMesh(part.geo, part.mat, mine.length);
        mine.forEach((s, i) => im.setMatrixAt(i, mat(s.x, s.y, s.z, 0, s.ry, 0, s.scale, s.scale, s.scale).multiply(part.local)));
        im.castShadow = im.receiveShadow = true;
        im.computeBoundingSphere();
        im.matrixAutoUpdate = false; im.updateMatrix();
        this.scene.add(im); this.meshes.push(im);
      }
    });
  }
}
