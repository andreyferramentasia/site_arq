// Níveis de qualidade. Na 1ª visita o nível é escolhido pelo hardware; depois vale o que o visitante
// escolheu no botão de qualidade (salvo no navegador). Também pode ser forçado na URL: ?q=low|medium|high.
// A qualidade NÃO muda sozinha durante a visita.
export const isTouch = matchMedia('(pointer:coarse)').matches;
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const TIERS = {
  //        resolução máx | sombra | piso espelhado | brilho | antisserrilhado | densidade vegetação | textura | oclusão de ambiente (amostras)
  high:   { name: 'high',   prMax: 2,    shadow: 4096, mirror: true,  bloom: true,  msaa: 4, foliage: 1.0,  tex: 1024, envBounce: true, ao: 16 },
  medium: { name: 'medium', prMax: 1.5,  shadow: 2048, mirror: false, bloom: true,  msaa: 2, foliage: .7,   tex: 1024, envBounce: true, ao: 8 },
  low:    { name: 'low',    prMax: 1.25, shadow: 1024, mirror: false, bloom: false, msaa: 0, foliage: .42,  tex: 512,  envBounce: false, ao: 0 },
};

export function detectTier(gl) {
  const forced = new URLSearchParams(location.search).get('q') || savedQuality();
  if (forced && TIERS[forced]) return TIERS[forced];
  let gpu = '';
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)); } catch (e) { /* sem info */ }
  const cores = navigator.hardwareConcurrency || 4;
  const small = Math.min(innerWidth, innerHeight) < 600;
  if (isTouch || small || cores <= 4 || /swiftshader|llvmpipe|software|mali|adreno [1-5]/i.test(gpu)) return TIERS.low;
  if (/intel|uhd|iris|apple m1(?! (pro|max))/i.test(gpu) || cores <= 6) return TIERS.medium;
  return TIERS.high;
}

const KEY = 'castro-qualidade';
export function savedQuality() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
/** Salva a escolha do visitante e recarrega a página (sombra, antisserrilhado e plantas são montados na abertura). */
export function setQuality(name) {
  if (!TIERS[name]) return;
  try { localStorage.setItem(KEY, name); } catch (e) { /* navegação privada: vale só nesta visita via URL */ }
  const u = new URL(location.href); u.searchParams.delete('q'); if (savedQuality() !== name) u.searchParams.set('q', name);
  location.replace(u);
}
