// Gerador pseudo-aleatório com semente: a cena sai sempre igual (e dá para depurar).
export function mulberry(a) {
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export const rnd = mulberry(7);
export const R = (a, b) => a + (b - a) * rnd();
