// Níveis de qualidade. O nível é escolhido pelo hardware e pode ser forçado na URL: ?q=low|medium|high
export const isTouch = matchMedia('(pointer:coarse)').matches;
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const TIERS = {
  //        resolução máx | sombra | piso espelhado | brilho | antisserrilhado | densidade vegetação | textura
  high:   { name: 'high',   prMax: 1.75, shadow: 4096, mirror: true,  bloom: true,  msaa: 4, foliage: 1.0,  tex: 1024, envBounce: true },
  medium: { name: 'medium', prMax: 1.5,  shadow: 2048, mirror: false, bloom: true,  msaa: 2, foliage: .7,   tex: 1024, envBounce: true },
  low:    { name: 'low',    prMax: 1.25, shadow: 1024, mirror: false, bloom: false, msaa: 0, foliage: .42,  tex: 512,  envBounce: false },
};

export function detectTier(gl) {
  const forced = new URLSearchParams(location.search).get('q');
  if (forced && TIERS[forced]) return TIERS[forced];
  let gpu = '';
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)); } catch (e) { /* sem info */ }
  const cores = navigator.hardwareConcurrency || 4;
  const small = Math.min(innerWidth, innerHeight) < 600;
  if (isTouch || small || cores <= 4 || /swiftshader|llvmpipe|software|mali|adreno [1-5]/i.test(gpu)) return TIERS.low;
  if (/intel|uhd|iris|apple m1(?! (pro|max))/i.test(gpu) || cores <= 6) return TIERS.medium;
  return TIERS.high;
}
