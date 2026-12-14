// Geração de texturas procedurais (sem THREE, sem DOM): roda dentro de um Web Worker
// e também no thread principal como alternativa. Todas repetem sem emenda (tileable).
import { mulberry } from '../rand.js';

const memo = new Map();
/** fbm de value-noise periódico, valores 0..1 */
function noise(N, base, oct, seed) {
  const key = `${N}|${base}|${oct}|${seed}`;
  if (memo.has(key)) return memo.get(key);
  const out = new Float32Array(N * N); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const cells = base << o, r = mulberry(seed + o * 101), g = new Float32Array(cells * cells);
    for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < N; y++) {
      const fy = y / N * cells, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty), y0 = iy * cells, y1 = ((iy + 1) % cells) * cells;
      for (let x = 0; x < N; x++) {
        const fx = x / N * cells, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), x1 = (ix + 1) % cells;
        const a = g[y0 + ix], b = g[y0 + x1], c = g[y1 + ix], d = g[y1 + x1];
        out[y * N + x] += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy);
      }
    }
    tot += amp; amp *= .5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  memo.set(key, out);
  return out;
}
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
function rgba(N, fn) { const d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; const c = fn(x, y, i); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } return d; }
const gray = v => { v = 255 * clamp01(v); return [v, v, v]; };

// junta das placas: 2x2 placas por textura
const joint = (x, y, N) => { const h = N / 2, jx = Math.min(x % h, h - (x % h)), jy = Math.min(y % h, h - (y % h)); return Math.min(jx, jy); };

const JOBS = {
  // porcelanato polido marmorizado (textura = 4 m, placas 2 m)
  floor(N) {
    const a = noise(N, 4, 5, 11), b = noise(N, 8, 4, 23), c = noise(N, 32, 3, 29);
    return { srgb: true, data: rgba(N, (x, y, i) => {
      const u = x / N, v = y / N;
      const v1 = Math.pow(1 - Math.abs(Math.sin((u * 2 + v) * Math.PI * 2 + a[i] * 9)), 26);
      const v2 = Math.pow(1 - Math.abs(Math.sin((u - v * 3) * Math.PI * 2 + b[i] * 8)), 40);
      let k = .95 + (a[i] - .5) * .08 + (c[i] - .5) * .025 - (v1 * .15 + v2 * .1);
      if (joint(x, y, N) < 1.2) k *= .8;
      k = clamp01(k); return [255 * k, 247 * k, 235 * k];
    }) };
  },
  // porcelanato polido sem junta (forro do mezanino): mesmo marmorizado, sem as linhas entre placas
  porcelain(N) {
    const a = noise(N, 4, 5, 13), b = noise(N, 8, 4, 27), c = noise(N, 32, 3, 31);
    return { srgb: true, data: rgba(N, (x, y, i) => {
      const u = x / N, v = y / N;
      const v1 = Math.pow(1 - Math.abs(Math.sin((u * 2 + v) * Math.PI * 2 + a[i] * 9)), 30);
      const v2 = Math.pow(1 - Math.abs(Math.sin((u - v * 3) * Math.PI * 2 + b[i] * 8)), 46);
      const k = clamp01(.97 + (a[i] - .5) * .05 + (c[i] - .5) * .02 - (v1 * .11 + v2 * .07));
      return [255 * k, 250 * k, 243 * k];
    }) };
  },
  floorRough(N) {
    const b = noise(N, 8, 4, 23);
    return { srgb: false, data: rgba(N, (x, y, i) => gray(joint(x, y, N) < 1.6 ? .75 : .07 + b[i] * .2)) };
  },
  // reboco/concreto branco
  plasterCol(N) {
    const p = noise(N, 24, 4, 5), m = noise(N, 4, 3, 9);
    return { srgb: true, data: rgba(N, (x, y, i) => { const k = .9 + m[i] * .1 - (p[i] - .5) * .035; return [232 * k, 224 * k, 212 * k]; }) };
  },
  plasterRough(N) { const p = noise(N, 24, 4, 5), m = noise(N, 4, 3, 9); return { srgb: false, data: rgba(N, (x, y, i) => gray(.32 + m[i] * .3 + p[i] * .08)) }; },
  plasterBump(N) { const p = noise(N, 24, 4, 5), m = noise(N, 4, 3, 9); return { srgb: false, data: rgba(N, (x, y, i) => gray(p[i] * .75 + m[i] * .25)) }; },
  // grama com variação de tom e "folhinhas"
  grass(N) {
    const a = noise(N, 64, 3, 31), b = noise(N, 6, 3, 37), c = noise(N, 128, 2, 39);
    return { srgb: true, data: rgba(N, (x, y, i) => { const k = .5 + a[i] * .6 + c[i] * .3, l = b[i]; return [(62 + l * 50) * k, (96 + l * 45) * k, (40 + l * 18) * k]; }) };
  },
  soil(N) {
    const a = noise(N, 32, 4, 61), b = noise(N, 128, 2, 67);
    return { srgb: true, data: rgba(N, (x, y, i) => { const k = .55 + a[i] * .35 + b[i] * .25; return [92 * k, 72 * k, 55 * k]; }) };
  },
  // normal map da água
  waterNormal(N) {
    const h = noise(N, 8, 4, 41);
    return { srgb: false, data: rgba(N, (x, y) => {
      const dx = h[y * N + (x + 1) % N] - h[y * N + (x - 1 + N) % N], dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
      const nx = -dx * 14, ny = -dy * 14, l = Math.hypot(nx, ny, 1);
      return [(nx / l * .5 + .5) * 255, (ny / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255];
    }) };
  },
  // janelas das maquetes (vidro + algumas acesas)
  windows(N) {
    const r = mulberry(77), cells = 8, cs = N / cells, lit = [];
    for (let i = 0; i < cells * cells; i++) lit.push(r());
    return { srgb: true, data: rgba(N, (x, y) => {
      const cx = x / cs | 0, cy = y / cs | 0, fx = x % cs, fy = y % cs, v = lit[cy * cells + cx];
      const frame = fx < cs * .14 || fx > cs * .86 || fy < cs * .2 || fy > cs * .82;
      if (frame) return [225, 220, 212];
      if (v > .78) { const k = .6 + v * .4; return [255 * k, 222 * k, 178 * k]; }
      const g = 95 + v * 45 + (fy / cs) * 40; return [g * .86, g * .96, g * 1.08];
    }) };
  },
};

export function generate(name, N) { return JOBS[name](N); }
