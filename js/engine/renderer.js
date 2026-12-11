import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { detectTier } from './quality.js';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  const tier = detectTier(renderer.getContext());
  renderer.toneMapping = THREE.NeutralToneMapping;   // preserva o branco da arquitetura melhor que ACES
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;             // cena estática: a sombra é calculada uma vez
  return { renderer, tier };
}

/** Pós-processamento + redimensionamento + qualidade adaptativa (ajusta a resolução pelo FPS). */
export class Pipeline {
  constructor(renderer, scene, camera, tier) {
    Object.assign(this, { renderer, scene, camera, tier });
    this.pr = Math.min(devicePixelRatio || 1, tier.prMax);
    this.useComposer = true;
    this.mirror = null;
    this.onDegrade = null;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: tier.msaa });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    if (tier.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .3, .5, 1.05); this.composer.addPass(this.bloom); }
    this.composer.addPass(new OutputPass());
    this._acc = 0; this._n = 0; this._good = 0;
    addEventListener('resize', () => this.resize());
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, pr = this.pr;
    this.camera.aspect = w / h; this.camera.fov = w / h < 1 ? 72 : 58; this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    if (this.mirror) this.mirror.getRenderTarget().setSize(w * pr * .5 | 0, h * pr * .5 | 0);
  }
  render() { if (this.useComposer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
  /** Mede o FPS a cada ~1,2 s: abaixa a resolução se estiver lento, sobe se sobrar desempenho. */
  adapt(rawDt) {
    const now = performance.now();
    this._t0 ??= now;
    // ignora os 3 s iniciais (compilação/carregamento) e quadros "pausados" (aba sem foco, alt-tab)
    if (now - this._t0 < 3000 || rawDt > .25) { this._acc = 0; this._n = 0; return; }
    this._acc += rawDt; this._n++;
    if (this._acc < 1.2) return;
    const fps = this._n / this._acc; this._acc = 0; this._n = 0;
    const max = Math.min(devicePixelRatio || 1, this.tier.prMax);
    if (fps < 45 && this.pr > .7) { this.pr = Math.max(.7, this.pr - .15); this._good = 0; this._bad = 0; this.resize(); }
    else if (fps < 30) { if (++this._bad >= 3) { this._bad = 0; this.onDegrade?.(); } }
    else if (fps > 57 && this.pr < max && ++this._good > 2) { this.pr = Math.min(max, this.pr + .1); this._good = 0; this.resize(); }
    else this._bad = 0;
  }
  /** Reinicia a medição (ex.: ao voltar para a aba). */
  resetAdapt() { this._t0 = performance.now(); this._acc = 0; this._n = 0; }
}
