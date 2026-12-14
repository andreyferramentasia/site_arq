import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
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

/** Pós-processamento + redimensionamento. A resolução é fixa pelo nível escolhido (não muda sozinha). */
export class Pipeline {
  constructor(renderer, scene, camera, tier) {
    Object.assign(this, { renderer, scene, camera, tier });
    this.pr = Math.min(devicePixelRatio || 1, tier.prMax);
    this.useComposer = true;
    this.mirror = null;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: tier.msaa, depthTexture: tier.ao ? new THREE.DepthTexture(1, 1) : null });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    if (tier.ao) {
      // oclusão de ambiente (sombra de contato em cantos, sulcos, sob plantas e móveis). Usa a profundidade da própria
      // cena: folhas recortadas ficam certas e o vidro (que não grava profundidade) não escurece nada.
      this.ao = new GTAOPass(scene, camera, 1, 1, undefined,
        { radius: .3, distanceExponent: 1, thickness: 1, scale: .8, samples: tier.ao, distanceFallOff: 1, screenSpaceRadius: false },
        { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: tier.ao });
      this.ao.setGBuffer(rt.depthTexture);   // depois do construtor (passar no construtor quebra no r170)
      this.ao.blendIntensity = .7;   // suave: sombra de contato sem escurecer demais sulcos e cantos
      this.composer.addPass(this.ao);
    }
    if (tier.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .3, .5, 1.05); this.composer.addPass(this.bloom); }
    this.composer.addPass(new OutputPass());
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
}
