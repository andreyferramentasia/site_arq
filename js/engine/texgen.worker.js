// Web Worker: gera as texturas fora do thread principal (a página não trava no carregamento).
import { generate } from './texgen.js';

onmessage = (e) => {
  const out = [], transfer = [];
  for (const { name, N } of e.data) {
    const r = generate(name, N);
    out.push({ name, N, srgb: r.srgb, data: r.data });
    transfer.push(r.data.buffer);
  }
  postMessage(out, transfer);
};
