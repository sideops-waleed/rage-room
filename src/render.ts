import { N8AOPostPass } from 'n8ao';
import { BlendFunction, BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { ACESFilmicToneMapping, CubeCamera, HalfFloatType, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, type Vector3, WebGLCubeRenderTarget, WebGLRenderer } from 'three';

export type Quality = 'high' | 'medium' | 'low';

export class View {
  renderer: WebGLRenderer;
  scene = new Scene();
  camera = new PerspectiveCamera(72, 1, 0.04, 40);
  quality: Quality;
  scale = 1;
  private composer: EffectComposer;
  private ao: N8AOPostPass;
  private slow = 0;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false, stencil: false, depth: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.add(this.camera);
    this.composer = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ao = new N8AOPostPass(this.scene, this.camera, 1, 1);
    Object.assign(this.ao.configuration, { aoRadius: 0.45, distanceFalloff: 0.4, intensity: 2.6, halfRes: true, gammaCorrection: false });
    this.ao.setQualityMode('Medium');
    this.composer.addPass(this.ao);
    this.composer.addPass(new EffectPass(this.camera, new SMAAEffect(),
      new BloomEffect({ blendFunction: BlendFunction.ADD, mipmapBlur: true, luminanceThreshold: 1.7, luminanceSmoothing: 0.5, intensity: 0.4 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), new VignetteEffect({ darkness: 0.42, offset: 0.28 })));
    this.setQuality(quality);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  setQuality(quality: Quality) {
    this.quality = quality;
    this.ao.enabled = quality !== 'low';
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.quality === 'high' ? 1.5 : this.quality === 'medium' ? 1.25 : 1) * this.scale);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Photographs the room itself so metal, glass and shadows pick up its real colours. The second pass adds bounced light. */
  captureSurroundings(at: Vector3, hide: () => void, show: () => void) {
    const generator = new PMREMGenerator(this.renderer);
    const tone = this.renderer.toneMapping;
    hide();
    for (let pass = 0; pass < 2; pass++) {
      const target = new WebGLCubeRenderTarget(256, { type: HalfFloatType });
      const cube = new CubeCamera(0.05, 30, target);
      cube.position.copy(at);
      cube.update(this.renderer, this.scene);
      const old = this.scene.environment;
      this.scene.environment = generator.fromCubemap(target.texture).texture;
      old?.dispose();
      target.dispose();
    }
    show();
    this.renderer.toneMapping = tone ?? ACESFilmicToneMapping;
    generator.dispose();
  }

  render(dt: number) { this.composer.render(dt); }

  /** Lowers the cost step by step when frames take too long: shading first, then resolution. */
  adapt(dt: number) {
    this.slow = Math.max(0, this.slow + (dt > 1 / 42 ? dt : -dt * 0.5));
    if (this.slow < 2) return;
    this.slow = 0;
    if (this.quality === 'high') this.setQuality('medium');
    else if (this.quality === 'medium') this.setQuality('low');
    else if (this.scale > 0.6) { this.scale -= 0.15; this.resize(); }
  }
}
