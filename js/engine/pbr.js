// Materiais PBR "de render" para as maquetes, com texturas CC0 do Poly Haven (CDN).
// As texturas nascem como placeholders 1x1 (o shader já compila com map/normal/arm);
// quando as imagens chegam, só trocamos a imagem — sem recompilar e sem travadas.
import * as THREE from 'three';

const API = 'https://api.polyhaven.com/files/';
/** material → [id no Poly Haven, repetições por metro] */
export const PBR_SETS = {
  mqWhite: ['white_plaster_02', 1.2],
  mqWood: ['fine_grained_wood', 1.6],
  mqConc: ['concrete_wall_008', .9],
};

function placeholder(rgb, srgb) {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const g = c.getContext('2d'); g.fillStyle = `rgb(${rgb})`; g.fillRect(0, 0, 1, 1);
  const t = new THREE.Texture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.flipY = false;   // as imagens chegam como ImageBitmap já invertido
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Cria os 3 materiais (cor sólida até as texturas carregarem). */
export function createPBRMaterials(tier) {
  const full = tier.name !== 'low';
  const make = (tint, base, opts = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 1, metalness: 0, map: placeholder(base, true), ...opts });
    if (full) {
      m.normalMap = placeholder([128, 128, 255], false);
      m.normalScale = new THREE.Vector2(.8, .8);
      m.roughnessMap = placeholder([255, 200, 0], false);   // arm: G = rugosidade
      m.aoMap = m.roughnessMap; m.aoMapIntensity = .8;      // arm: R = oclusão
    }
    return m;
  };
  return {
    mqWhite: make(0xffffff, [236, 233, 228]),
    mqWood: make(0xffe6cc, [150, 104, 66]),
    mqConc: make(0xf2efe9, [176, 172, 166]),
  };
}

/** Baixa as texturas e troca as imagens dos placeholders. */
export async function loadPBR(M, tier, anisotropy) {
  const full = tier.name !== 'low';
  const loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY' });
  const img = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
  // nova textura com as mesmas propriedades do placeholder → o programa do shader é reaproveitado
  const tex = (bmp, like) => {
    const t = new THREE.Texture(bmp);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = like.colorSpace;
    t.anisotropy = anisotropy; t.needsUpdate = true;
    like.dispose();
    return t;
  };
  const jobs = Object.entries(PBR_SETS).map(async ([key, [id]]) => {
    const files = await (await fetch(API + id)).json();
    const m = M[key], url = k => files[k]['1k'].jpg.url;
    const [col, nor, arm] = await Promise.all([img(url('Diffuse')), full ? img(url('nor_gl')) : null, full ? img(url('arm')) : null]);
    m.map = tex(col, m.map);
    if (nor) m.normalMap = tex(nor, m.normalMap);
    if (arm) m.roughnessMap = m.aoMap = tex(arm, m.roughnessMap);
  });
  const res = await Promise.allSettled(jobs);
  return res.some(r => r.status === 'fulfilled');
}
