import * as THREE from 'three';
import { glowRingTex, blobTex, facadeTex } from './textures.js';
import { createPBRMaterials } from './pbr.js';

export const U = { time: { value: 0 } };
export const FOLIAGE_U = {
  uTime: U.time,
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },   // direção do sol (espaço de câmera)
  uSunCol: { value: new THREE.Color(1, .9, .7) },
};

// reboco 3x mais fino (teto/colunas): a textura do salão em escala de parede fica manchada num teto liso
const fine = t => { if (!t) return t; const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(3, 3); c.needsUpdate = true; return c; };

export function createMaterials(T, tier) {
  const rep = (t, r) => { t.repeat.set(r, r); return t; };
  rep(T.floor, .25); rep(T.floorRough, .25);
  for (const k of ['plasterCol', 'plasterRough', 'plasterBump']) rep(T[k], .3);
  rep(T.grass, 3); rep(T.soil, 2); rep(T.waterNormal, .3);
  const M = {
    white: new THREE.MeshStandardMaterial({ map: T.plasterCol, roughnessMap: T.plasterRough, roughness: 1, bumpMap: T.plasterBump, bumpScale: .9 }),
    // teto e colunas: branco acetinado envernizado (reflete suave a luz do salão e os LEDs), reboco fino por baixo
    ceiling: tier.name === 'low'
      ? new THREE.MeshStandardMaterial({ map: fine(T.plasterCol), bumpMap: fine(T.plasterBump), bumpScale: .2, color: 0xf8f5f0, roughness: .38, metalness: 0, envMapIntensity: 1.3, emissive: 0xfff3e6, emissiveIntensity: .07, side: THREE.DoubleSide })
      : new THREE.MeshPhysicalMaterial({ map: fine(T.plasterCol), bumpMap: fine(T.plasterBump), bumpScale: .2, color: 0xf8f5f0, roughness: .4, metalness: 0,
        clearcoat: .7, clearcoatRoughness: .12, envMapIntensity: 1.4, emissive: 0xfff3e6, emissiveIntensity: .07, side: THREE.DoubleSide }),   // emissivo leve = luz rebatida do piso
    floor: new THREE.MeshStandardMaterial({ map: T.floor, roughnessMap: T.floorRough, roughness: 1, color: 0xeee6da, transparent: tier.mirror, opacity: tier.mirror ? .8 : 1 }),
    // forro do mezanino: porcelanato polido sem junta (visto de baixo), brilho espelhado suave
    porcelain: tier.name === 'low'
      ? new THREE.MeshStandardMaterial({ map: rep(T.porcelain, .25), roughness: .12, metalness: 0, envMapIntensity: .96 })
      : new THREE.MeshPhysicalMaterial({ map: rep(T.porcelain, .25), roughness: .1, metalness: 0, clearcoat: .8, clearcoatRoughness: .04, envMapIntensity: 1.2, emissive: 0xfff6ec, emissiveIntensity: .05 }),
    water: new THREE.MeshStandardMaterial({ color: 0x4f6a5c, roughness: .06, metalness: .1, normalMap: T.waterNormal, normalScale: new THREE.Vector2(.45, .45), transparent: tier.mirror, opacity: tier.mirror ? .5 : 1 }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.45, .8) }),
    down: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 1.5) }),
    win: new THREE.MeshStandardMaterial({ map: T.windows, emissiveMap: T.windows, emissive: 0xffb066, emissiveIntensity: .22, roughness: .2, metalness: .1 }),
    lawn: new THREE.MeshStandardMaterial({ map: T.grass, roughness: .95 }),
    soil: new THREE.MeshStandardMaterial({ map: T.soil, roughness: 1 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x24211e, roughness: .35 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xd8ecf7, roughness: .04, metalness: .1, transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide }),
    halo: new THREE.MeshBasicMaterial({ map: glowRingTex(), color: new THREE.Color(.75, .48, .24), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    blob: new THREE.MeshBasicMaterial({ map: blobTex(), color: 0x2a2118, transparent: true, depthWrite: false, opacity: .9 }),
    // maquetes "de render"
    ...createPBRMaterials(tier),
    mqRail: new THREE.MeshStandardMaterial({ color: 0xcfe4ea, roughness: .05, metalness: .2, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide }),
  };
  const fac = facadeTex(tier.name === 'low' ? 256 : 512);
  M.mqGlass = new THREE.MeshStandardMaterial({ map: fac.map, emissiveMap: fac.emissive, emissive: 0xffffff, emissiveIntensity: .7, roughness: .07, metalness: .25, envMapIntensity: 1.5 });
  return M;
}
