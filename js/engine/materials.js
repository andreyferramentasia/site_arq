import * as THREE from 'three';
import { glowRingTex, blobTex, facadeTex } from './textures.js';
import { createPBRMaterials } from './pbr.js';

export const U = { time: { value: 0 } };
export const FOLIAGE_U = {
  uTime: U.time,
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },   // direção do sol (espaço de câmera)
  uSunCol: { value: new THREE.Color(1, .9, .7) },
  uSpread: { value: .62 },                          // quanto a normal "abre" a partir do centro da copa
};

const ATLAS_UV = `
#ifdef USE_MAP
  vMapUv = vec2(uv.x, 1.0 - uv.y) * 0.5 + aAtlas;
#endif`;

/** Material da vegetação: atlas + normais volumétricas + translucidez + vento. */
function foliageMaterial(atlas, a2c) {
  const m = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: .5, side: THREE.DoubleSide, roughness: .58, metalness: 0, alphaToCoverage: a2c });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, FOLIAGE_U);
    sh.vertexShader = `uniform float uTime; uniform float uSpread;
attribute vec2 aAtlas; attribute vec3 aCenter;
` + sh.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>' + ATLAS_UV)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
  {
    vec3 wp = (instanceMatrix * vec4(position, 1.0)).xyz;
    vec3 od = wp - aCenter; float l = length(od);
    if (l > 1e-3) transformedNormal = normalize(mix(transformedNormal, normalize((viewMatrix * vec4(od / l, 0.0)).xyz), uSpread));
  }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 ip = instanceMatrix[3].xyz;
    float ph = uTime * 1.25 + ip.x * .37 + ip.z * .29;
    float w = (sin(ph) + .45 * sin(ph * 2.7 + 1.3)) * .018;
    transformed.x += w * position.y; transformed.z += w * .7 * position.y;
  }`);
    sh.fragmentShader = `uniform vec3 uSunDir; uniform vec3 uSunCol;
` + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  normal = normalize(vNormal);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  {
    vec3 V = normalize(vViewPosition);
    float back = pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 4.0);
    float wrap = clamp(dot(normal, uSunDir) * .5 + .5, 0.0, 1.0);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * uSunCol * (back * .5 + wrap * .07);
  }`);
  };
  m.customProgramCacheKey = () => 'foliage-v1';
  return m;
}
function foliageDepth(atlas) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas, alphaTest: .5 });
  d.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec2 aAtlas;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>' + ATLAS_UV); };
  d.customProgramCacheKey = () => 'foliage-depth-v1';
  return d;
}

export function createMaterials(T, atlas, tier) {
  const rep = (t, r) => { t.repeat.set(r, r); return t; };
  rep(T.floor, .25); rep(T.floorRough, .25);
  for (const k of ['plasterCol', 'plasterRough', 'plasterBump']) rep(T[k], .3);
  rep(T.grass, 3); rep(T.soil, 2); rep(T.waterNormal, .3);
  T.bark.repeat.set(2, 1);
  const M = {
    white: new THREE.MeshStandardMaterial({ map: T.plasterCol, roughnessMap: T.plasterRough, roughness: 1, bumpMap: T.plasterBump, bumpScale: .9 }),
    floor: new THREE.MeshStandardMaterial({ map: T.floor, roughnessMap: T.floorRough, roughness: 1, color: 0xeee6da, transparent: tier.mirror, opacity: tier.mirror ? .8 : 1 }),
    water: new THREE.MeshStandardMaterial({ color: 0x4f6a5c, roughness: .06, metalness: .1, normalMap: T.waterNormal, normalScale: new THREE.Vector2(.45, .45), transparent: tier.mirror, opacity: tier.mirror ? .5 : 1 }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.45, .8) }),
    down: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 1.5) }),
    win: new THREE.MeshStandardMaterial({ map: T.windows, emissiveMap: T.windows, emissive: 0xffb066, emissiveIntensity: .22, roughness: .2, metalness: .1 }),
    lawn: new THREE.MeshStandardMaterial({ map: T.grass, roughness: .95 }),
    soil: new THREE.MeshStandardMaterial({ map: T.soil, roughness: 1 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x24211e, roughness: .35 }),
    trunk: new THREE.MeshStandardMaterial({ map: T.bark, roughness: .92 }),
    mini: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, flatShading: true }),
    glass: new THREE.MeshStandardMaterial({ color: 0xd8ecf7, roughness: .04, metalness: .1, transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide }),
    halo: new THREE.MeshBasicMaterial({ map: glowRingTex(), color: new THREE.Color(.75, .48, .24), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    blob: new THREE.MeshBasicMaterial({ map: blobTex(), color: 0x2a2118, transparent: true, depthWrite: false, opacity: .9 }),
    stem: new THREE.LineBasicMaterial({ color: 0x3f5a2a }),
    foliage: foliageMaterial(atlas, tier.msaa > 0),
    foliageDepth: foliageDepth(atlas),
    // maquetes "de render"
    ...createPBRMaterials(tier),
    mqRail: new THREE.MeshStandardMaterial({ color: 0xcfe4ea, roughness: .05, metalness: .2, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide }),
  };
  const fac = facadeTex(tier.name === 'low' ? 256 : 512);
  M.mqGlass = new THREE.MeshStandardMaterial({ map: fac.map, emissiveMap: fac.emissive, emissive: 0xffffff, emissiveIntensity: .7, roughness: .07, metalness: .25, envMapIntensity: 1.5 });
  return M;
}
