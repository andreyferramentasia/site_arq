import * as THREE from 'three';
import { mulberry } from '../rand.js';

/** Texturas pesadas (ruído) geradas num Web Worker; se o worker falhar, gera aqui mesmo. */
export async function proceduralTextures(tier, anisotropy) {
  const T = tier.tex;
  const jobs = [
    ['floor', T], ['floorRough', T], ['plasterCol', 512], ['plasterRough', 512], ['plasterBump', 512],
    ['grass', 512], ['soil', 256], ['waterNormal', 512], ['bark', 256], ['windows', 128],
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
   Atlas de folhas 2x2 (desenho vetorial com nervuras e variação):
   [0,0] folha tropical larga  [.5,0] galho com folhas (copa de árvore)
   [0,.5] folha-coração (jiboia) [.5,.5] folha de palmeira
   A base de cada folha fica embaixo da célula (pivô da geometria).
   ------------------------------------------------------------------ */
export function leafAtlas(size = 1024) {
  const r = mulberry(99), R = (a, b) => a + (b - a) * r();
  return canvasTex(size, size, (g) => {
    const k = size / 1024;
    g.scale(k, k);
    const path = (cx, base, tip, w, bulge = .18) => {
      const L = base - tip;
      g.beginPath(); g.moveTo(cx, base);
      g.bezierCurveTo(cx - w * 1.08, base - L * bulge, cx - w * .9, tip + L * .32, cx, tip);
      g.bezierCurveTo(cx + w * .9, tip + L * .32, cx + w * 1.08, base - L * bulge, cx, base);
      g.closePath();
    };
    const speckle = (x0, y0, w, h, n) => { for (let i = 0; i < n; i++) { g.fillStyle = r() < .5 ? `rgba(0,0,0,${R(.03, .09)})` : `rgba(255,255,200,${R(.02, .06)})`; g.fillRect(x0 + r() * w, y0 + r() * h, R(1, 3), R(1, 3)); } };
    // folha detalhada: gradientes + nervuras + borda
    const leaf = (cx, base, tip, w, pal, veins = 14, bulge) => {
      const L = base - tip;
      g.save(); path(cx, base, tip, w, bulge); g.clip();
      let gr = g.createLinearGradient(cx - w, 0, cx + w, 0);
      gr.addColorStop(0, pal[0]); gr.addColorStop(.42, pal[1]); gr.addColorStop(.5, pal[2]); gr.addColorStop(.58, pal[1]); gr.addColorStop(1, pal[0]);
      g.fillStyle = gr; g.fillRect(cx - w * 1.2, tip, w * 2.4, L);
      gr = g.createLinearGradient(0, base, 0, tip);
      gr.addColorStop(0, 'rgba(210,220,120,.28)'); gr.addColorStop(.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,30,5,.25)');
      g.fillStyle = gr; g.fillRect(cx - w * 1.2, tip, w * 2.4, L);
      // brilho especular suave numa metade
      gr = g.createLinearGradient(cx - w, 0, cx, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,240,.1)');
      g.fillStyle = gr; g.fillRect(cx - w, tip, w, L);
      // nervuras laterais
      g.strokeStyle = pal[3]; g.lineWidth = Math.max(1.2, w / 70);
      for (let i = 1; i < veins; i++) {
        const t = i / veins, y = base - L * t * .95, ew = w * Math.sin(Math.PI * Math.min(1, t * 1.05)) * .95;
        g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx - ew * .5, y - L * .03, cx - ew, y - L * .09); g.stroke();
        g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + ew * .5, y - L * .03, cx + ew, y - L * .09); g.stroke();
      }
      speckle(cx - w, tip, w * 2, L, (w * L) / 90);
      g.restore();
      // nervura central
      gr = g.createLinearGradient(0, base, 0, tip); gr.addColorStop(0, pal[4]); gr.addColorStop(1, 'rgba(180,200,120,.2)');
      g.strokeStyle = gr; g.lineWidth = Math.max(1.5, w / 26); g.beginPath(); g.moveTo(cx, base); g.lineTo(cx, tip + L * .05); g.stroke();
      // borda escura
      g.strokeStyle = 'rgba(15,35,10,.55)'; g.lineWidth = 2.2; path(cx, base, tip, w, bulge); g.stroke();
    };
    const pals = [
      ['#1d3f16', '#3a7a2a', '#4c8d36', 'rgba(185,215,130,.32)', '#b8d08a'],
      ['#22421a', '#467f2c', '#5a9238', 'rgba(195,220,140,.3)', '#c2d494'],
      ['#2a4a1b', '#52842f', '#6a9a3d', 'rgba(205,225,150,.3)', '#cbd99c'],
      ['#183614', '#2f6625', '#3e7a30', 'rgba(170,205,120,.3)', '#a8c47c'],
    ];
    const at = (x, y, ang, fn) => { g.save(); g.translate(x, y); g.rotate(ang); fn(); g.restore(); };

    // [0,0] folha tropical larga
    leaf(256, 508, 8, 160, pals[1], 18, .2);

    // [.5,0] galho com folhas (cartão de copa)
    g.save(); g.translate(512, 0);
    g.strokeStyle = '#5a4733'; g.lineCap = 'round';
    g.lineWidth = 9; g.beginPath(); g.moveTo(256, 512); g.bezierCurveTo(250, 380, 268, 200, 250, 30); g.stroke();
    const twigs = [[256, 430, -.9], [258, 360, .8], [262, 290, -.75], [258, 220, .85], [252, 150, -.7], [252, 90, .6]];
    g.lineWidth = 4;
    for (const [x, y, a] of twigs) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * 110, y - Math.cos(a) * 110); g.stroke(); }
    const spots = [];
    for (const [x, y, a] of twigs) for (let j = 0; j < 3; j++) { const d = 40 + j * 38; spots.push([x + Math.sin(a) * d, y - Math.cos(a) * d, a + R(-.5, .5)]); }
    spots.push([250, 40, 0], [244, 120, -.3], [262, 250, .3]);
    for (const [x, y, a] of spots) at(x, y, a, () => leaf(0, 0, -R(95, 130), R(30, 40), pals[(r() * 4) | 0], 7, .25));
    g.restore();

    // [0,.5] folha-coração (jiboia), com variegado
    g.save(); g.translate(0, 512);
    g.strokeStyle = '#6f8f3e'; g.lineWidth = 9; g.beginPath(); g.moveTo(256, 512); g.lineTo(256, 440); g.stroke();
    const heart = () => { g.beginPath(); g.moveTo(256, 440); g.bezierCurveTo(196, 505, 40, 470, 52, 320); g.bezierCurveTo(64, 185, 190, 96, 256, 18); g.bezierCurveTo(322, 96, 448, 185, 460, 320); g.bezierCurveTo(472, 470, 316, 505, 256, 440); g.closePath(); };
    g.save(); heart(); g.clip();
    let gr = g.createRadialGradient(256, 330, 20, 256, 260, 280); gr.addColorStop(0, '#5c9a3a'); gr.addColorStop(.6, '#3f7d2b'); gr.addColorStop(1, '#244d19');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(232,236,140,${R(.12, .35)})`; g.lineWidth = R(3, 12); const a = R(-1.3, 1.3); g.beginPath(); g.moveTo(256, 420); g.quadraticCurveTo(256 + Math.sin(a) * 120, 420 - Math.cos(a) * 160, 256 + Math.sin(a) * 260, 420 - Math.cos(a) * 330); g.stroke(); }
    g.strokeStyle = 'rgba(200,225,140,.35)'; g.lineWidth = 2.5;
    for (let i = 1; i < 7; i++) { const y = 420 - i * 55; g.beginPath(); g.moveTo(256, y); g.quadraticCurveTo(180, y - 20, 90 + i * 12, y - 70); g.moveTo(256, y); g.quadraticCurveTo(332, y - 20, 422 - i * 12, y - 70); g.stroke(); }
    speckle(40, 18, 430, 480, 2200);
    g.restore();
    g.strokeStyle = '#c3d58e'; g.lineWidth = 5; g.beginPath(); g.moveTo(256, 440); g.lineTo(256, 40); g.stroke();
    g.strokeStyle = 'rgba(20,40,12,.55)'; g.lineWidth = 2.4; heart(); g.stroke();
    g.restore();

    // [.5,.5] folha de palmeira (ráquis + folíolos)
    g.save(); g.translate(512, 512);
    for (let y = 500; y > 14; y -= 8.5) {
      const t = 1 - y / 512, L = 235 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), .7) + 12;
      for (const s of [-1, 1]) at(256, y, s * R(.95, 1.15), () => leaf(0, 0, -L, R(7, 10), pals[(r() * 4) | 0], 2, .3));
    }
    g.strokeStyle = '#9aa860'; g.lineWidth = 7; g.beginPath(); g.moveTo(256, 512); g.lineTo(256, 6); g.stroke();
    g.restore();
  }, { flipY: false });
}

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
    const x = cx * cs, y = cy * cs, v = r(), lit = v > .5, warm = r();
    // vidro: reflexo do céu (claro em cima, escuro embaixo) + leve variação por painel
    const gr = g.createLinearGradient(0, y, 0, y + cs), t = r() * 14;
    gr.addColorStop(0, `rgb(${120 + t},${142 + t},${158 + t})`); gr.addColorStop(.55, `rgb(${58 + t},${72 + t},${84 + t})`); gr.addColorStop(1, `rgb(${40 + t},${48 + t},${56 + t})`);
    g.fillStyle = gr; g.fillRect(x, y, cs, cs);
    if (lit) {
      const k = .75 + warm * .25, wr = 255 * k | 0, wg = (200 + warm * 30) * k | 0, wb = (140 + warm * 40) * k | 0;
      for (const [ctx, a] of [[g, .92], [e, 1]]) {
        const rg = ctx.createLinearGradient(0, y + cs * .12, 0, y + cs * .9);
        rg.addColorStop(0, `rgba(${wr},${wg},${wb},${a})`); rg.addColorStop(1, `rgba(${wr * .45 | 0},${wg * .4 | 0},${wb * .35 | 0},${a})`);
        ctx.fillStyle = rg; ctx.fillRect(x + cs * .06, y + cs * .12, cs * .88, cs * .78);
        ctx.fillStyle = `rgba(255,246,225,${a})`; ctx.fillRect(x + cs * (.2 + r() * .3), y + cs * .14, cs * .3, cs * .035);   // luminária
      }
      // móveis e pessoas em silhueta
      g.fillStyle = 'rgba(40,30,22,.75)'; e.fillStyle = '#120c06';
      for (let i = 0, n = 1 + (r() * 3 | 0); i < n; i++) { const fx = x + cs * (.1 + r() * .7), fw = cs * (.08 + r() * .18), fh = cs * (.08 + r() * .22); g.fillRect(fx, y + cs * .9 - fh, fw, fh); e.fillRect(fx, y + cs * .9 - fh, fw, fh); }
    } else if (r() > .5) { g.fillStyle = 'rgba(70,64,58,.5)'; g.fillRect(x + cs * .06, y + cs * .5, cs * .88, cs * .4); }
    // cortina em parte dos vãos
    if (r() > .55) { const cw = cs * (.15 + r() * .3), left = r() > .5; g.fillStyle = lit ? 'rgba(240,226,204,.85)' : 'rgba(200,196,188,.8)'; g.fillRect(left ? x + cs * .06 : x + cs * .94 - cw, y + cs * .12, cw, cs * .78); if (lit) { e.fillStyle = 'rgba(150,110,70,1)'; e.fillRect(left ? x + cs * .06 : x + cs * .94 - cw, y + cs * .12, cw, cs * .78); } }
    // reflexo diagonal
    g.fillStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(x + cs * .2, y + cs * .12); g.lineTo(x + cs * .45, y + cs * .12); g.lineTo(x + cs * .15, y + cs * .9); g.lineTo(x + cs * .06, y + cs * .9); g.fill();
    // caixilho de alumínio e testeira da laje
    g.fillStyle = '#3a3d41'; g.fillRect(x, y, cs * .05, cs); g.fillRect(x + cs * .5 - 1, y + cs * .12, 2, cs * .78);
    g.fillStyle = '#e9e5de'; g.fillRect(x, y, cs, cs * .1); g.fillStyle = '#b9b4ac'; g.fillRect(x, y + cs * .1, cs, cs * .025);
    g.fillStyle = '#2e3135'; g.fillRect(x, y + cs * .9, cs, cs * .03);
  }
  const mk = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  return { map: mk(C), emissive: mk(E) };
}
