// Renderizador: ACES, sRGB, sombras seletivas, bloom, MSAA/FXAA, escala de resolução e qualidade adaptativa.
// Reduz efeitos antes de comprometer responsividade (guia 13).
import * as THREE from 'three';
import { EffectComposer } from '../../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../vendor/three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from '../../vendor/three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from '../../vendor/three/addons/shaders/FXAAShader.js';

export const QUALITY = {
  baixo: { res: 0.6, shadows: true, shadowMap: 1024, bloom: false, msaa: 0, fxaa: false, grass: 0.25, particles: 0.45, maxDpr: 1 },
  medio: { res: 0.8, shadows: true, shadowMap: 1024, bloom: true, msaa: 0, fxaa: true, grass: 0.55, particles: 0.7, maxDpr: 1.5 },
  alto: { res: 1.0, shadows: true, shadowMap: 2048, bloom: true, msaa: 4, fxaa: false, grass: 1, particles: 1, maxDpr: 1.5 },
  ultra: { res: 1.0, shadows: true, shadowMap: 4096, bloom: true, msaa: 4, fxaa: false, grass: 1.4, particles: 1.3, maxDpr: 2 },
};
export const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900);

export class Renderer {
  constructor(canvasParent, settings) {
    this.settings = settings;
    const r = this.r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__test });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    canvasParent.appendChild(r.domElement);
    r.domElement.id = 'game-canvas';
    this.camera = new THREE.PerspectiveCamera(settings.fov || 62, 1, 0.2, 900);
    this.scene = null;
    this.adapt = { t: 0, frames: 0, acc: 0, scale: 1, cooldown: 3 };
    this.applySettings(settings);
    window.addEventListener('resize', () => this.resize());
  }
  get preset() {
    let q = this.settings.quality;
    if (q === 'auto') q = isMobile() ? 'medio' : 'alto';
    return { id: q, ...QUALITY[q] || QUALITY.alto };
  }
  applySettings(s) {
    this.settings = s;
    const p = this.preset;
    this.r.shadowMap.enabled = s.shadows && p.shadows;
    this.r.shadowMap.needsUpdate = true;
    this._buildComposer();
    this.resize();
    if (this.onQuality) this.onQuality(p);
  }
  _buildComposer() {
    const p = this.preset, s = this.settings;
    if (this.composer) { this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); }
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: s.aa ? p.msaa : 0 });
    this.composer = new EffectComposer(this.r, rt);
    this.renderPass = new RenderPass(this.scene || new THREE.Scene(), this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = null; this.fxaa = null;
    if (s.bloom && p.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), s.reduceFlash ? 0.32 : 0.48, 0.5, 0.86); this.composer.addPass(this.bloom); }
    this.composer.addPass(new OutputPass());
    if (s.aa && (p.fxaa || !p.msaa)) { this.fxaa = new ShaderPass(FXAAShader); this.composer.addPass(this.fxaa); }
  }
  setScene(scene) { this.scene = scene; this.renderPass.scene = scene; }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const p = this.preset;
    const dpr = Math.min(window.devicePixelRatio || 1, p.maxDpr) * p.res * (this.settings.resScale || 1) * this.adapt.scale;
    this.r.setPixelRatio(dpr);
    this.r.setSize(w, h);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    if (this.fxaa) this.fxaa.material.uniforms.resolution.value.set(1 / (w * dpr), 1 / (h * dpr));
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.dpr = dpr;
  }
  // qualidade adaptativa: reduz resolução se o quadro passar do orçamento de forma sustentada
  adaptFrame(dt) {
    if (this.settings.quality !== 'auto') return;
    const A = this.adapt; A.t += dt; A.frames++; A.acc += dt; A.cooldown -= dt;
    if (A.t < 2) return;
    const avg = A.acc / A.frames; A.t = 0; A.frames = 0; A.acc = 0;
    const budget = (this.settings.fps === 30 ? 1 / 30 : 1 / 60) * 1.2;
    if (A.cooldown > 0) return;
    if (avg > budget && A.scale > 0.55) { A.scale = Math.max(0.55, A.scale - 0.1); this.resize(); A.cooldown = 3; }
    else if (avg < budget * 0.7 && A.scale < 1) { A.scale = Math.min(1, A.scale + 0.05); this.resize(); A.cooldown = 5; }
  }
  render() { this.composer.render(); }
}
