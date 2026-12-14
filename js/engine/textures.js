import * as THREE from 'three';
import { mulberry } from '../rand.js';

/** Texturas pesadas (ruído) geradas num Web Worker; se o worker falhar, gera aqui mesmo. */
export async function proceduralTextures(tier, anisotropy) {
  const T = tier.tex;
  const jobs = [
    ['floor', T], ['floorRough', T], ['porcelain', T], ['plasterCol', 512], ['plasterRough', 512], ['plasterBump', 512],
    ['grass', 512], ['soil', 256], ['waterNormal', 512], ['windows', 128],
  ].map(([name, N]) => ({ name, N }));
  let results;
  try {
    results = await new Promise((resolve, reject) => {
      const w = new Worker(new URL('./texgen.worker.js', import.meta.url), { type: 'module' });
      w.onmessage = e => { resolve(e.data); w.terminate(); };
      w.onerror = e => { w.terminate(); reject(e); };
      w.postMessage(jobs);
    });
  } catch (err) {
    const { generate } = await import('./texgen.js');
    results = jobs.map(j => ({ ...j, ...generate(j.name, j.N) }));
  }
  const out = {};
  for (const r of results) {
    const t = new THREE.DataTexture(r.data, r.N, r.N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = anisotropy;
    t.colorSpace = r.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    out[r.name] = t;
  }
  return out;
}

export function canvasTex(w, h, draw, { srgb = true, flipY = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = flipY; t.anisotropy = 4;
  return t;
}

export const glowRingTex = () => canvasTex(256, 256, g => {
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.66, 'rgba(255,255,255,0)'); gr.addColorStop(.8, 'rgba(255,255,255,1)');
  gr.addColorStop(.86, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
});
// sombra de contato (oclusão) sob colunas, pedestais, vasos
export const blobTex = () => canvasTex(128, 128, g => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(.45, 'rgba(0,0,0,.4)'); gr.addColorStop(.75, 'rgba(0,0,0,.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});


/* ------------------------------------------------------------------
   Fachada de vidro "de render": 8x8 vãos por repetição. Cada vão tem
   caixilho de alumínio, vidro com reflexo do céu e, em parte deles,
   um ambiente aceso (parede quente, luminária, móveis, cortina).
   Retorna { map, emissive } — o emissive só tem os ambientes acesos.
   ------------------------------------------------------------------ */
export function facadeTex(N = 512) {
  const r = mulberry(91), cells = 8, cs = N / cells;
  const C = document.createElement('canvas'); C.width = C.height = N;
  const E = document.createElement('canvas'); E.width = E.height = N;
  const g = C.getContext('2d'), e = E.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, N, N);
  for (let cy = 0; cy < cells; cy++) for (let cx = 0; cx < cells; cx++) {
    const x = cx * cs, y = cy * cs, v = r(), lit = v > .7, warm = r();
    // vidro: reflexo do céu (claro em cima, escuro embaixo) + leve variação por painel
    const gr = g.createLinearGradient(0, y, 0, y + cs), t = r() * 14;
    gr.addColorStop(0, `rgb(${150 + t},${172 + t},${186 + t})`); gr.addColorStop(.5, `rgb(${84 + t},${102 + t},${116 + t})`); gr.addColorStop(1, `rgb(${52 + t},${62 + t},${72 + t})`);
    g.fillStyle = gr; g.fillRect(x, y, cs, cs);
    if (lit) {
      const k = .85 + warm * .15, wr = 255 * k | 0, wg = (226 + warm * 22) * k | 0, wb = (180 + warm * 40) * k | 0;
      for (const [ctx, a] of [[g, .92], [e, 1]]) {
        const rg = ctx.createLinearGradient(0, y + cs * .12, 0, y + cs * .9);
        rg.addColorStop(0, `rgba(${wr},${wg},${wb},${a})`); rg.addColorStop(1, `rgba(${wr * .7 | 0},${wg * .66 | 0},${wb * .6 | 0},${a})`);
        ctx.fillStyle = rg; ctx.fillRect(x + cs * .06, y + cs * .12, cs * .88, cs * .78);
        ctx.fillStyle = `rgba(255,246,225,${a})`; ctx.fillRect(x + cs * (.2 + r() * .3), y + cs * .14, cs * .3, cs * .035);   // luminária
      }
      // móveis e pessoas em silhueta
      g.fillStyle = 'rgba(70,60,52,.6)'; e.fillStyle = '#3a2c1e';
      for (let i = 0, n = r() * 2.2 | 0; i < n; i++) { const fx = x + cs * (.1 + r() * .7), fw = cs * (.08 + r() * .18), fh = cs * (.08 + r() * .22); g.fillRect(fx, y + cs * .9 - fh, fw, fh); e.fillRect(fx, y + cs * .9 - fh, fw, fh); }
    }
    // cortina em parte dos vãos
    if (r() > .7) { const cw = cs * (.15 + r() * .3), left = r() > .5; g.fillStyle = lit ? 'rgba(240,226,204,.85)' : 'rgba(200,196,188,.8)'; g.fillRect(left ? x + cs * .06 : x + cs * .94 - cw, y + cs * .12, cw, cs * .78); if (lit) { e.fillStyle = 'rgba(150,110,70,1)'; e.fillRect(left ? x + cs * .06 : x + cs * .94 - cw, y + cs * .12, cw, cs * .78); } }
    // reflexo diagonal
    g.fillStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.moveTo(x + cs * .2, y + cs * .12); g.lineTo(x + cs * .45, y + cs * .12); g.lineTo(x + cs * .15, y + cs * .9); g.lineTo(x + cs * .06, y + cs * .9); g.fill();
    // caixilho de alumínio e testeira da laje
    g.fillStyle = '#3a3d41'; g.fillRect(x, y, cs * .05, cs); g.fillRect(x + cs * .5 - 1, y + cs * .12, 2, cs * .78);
    g.fillStyle = '#3a3d41'; g.fillRect(x, y, cs, cs * .04);
    g.fillStyle = '#2e3135'; g.fillRect(x, y + cs * .9, cs, cs * .03);
  }
  const mk = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  return { map: mk(C), emissive: mk(E) };
}
