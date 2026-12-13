// Renderizador: ACES, sRGB, sombras seletivas, bloom, MSAA/FXAA, escala de resolução e qualidade adaptativa.
// Reduz efeitos antes de comprometer responsividade (guia 13).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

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
  // qualidade adaptativa (só no modo "auto"): reduz a resolução quando o quadro passa do orçamento de forma
  // sustentada e VOLTA quando o desempenho volta. Mediana por janela de 2 s (engasgos isolados não contam);
  // reduz após 2 janelas lentas seguidas e sobe após 2 janelas na taxa da tela (60/120 Hz); piso 0,7.
  // Se subir e logo precisar descer de novo, segura um teto por 60 s (sem alternar sem parar).
  adaptFrame(dt) {
    if (this.settings.quality !== 'auto') return;
    const A = this.adapt;
    if (!A.ft) Object.assign(A, { ft: [], t: 0, slowW: 0, fastW: 0, cooldown: Math.max(0, A.cooldown || 0), ceil: 1, ceilT: 0, upT: -1e9, clock: 0 });
    A.clock += dt; A.cooldown -= dt; A.ceilT -= dt;
    if (dt <= 0 || dt > 0.25) { A.ft.length = 0; A.t = 0; return; }   // aba oculta, pausa longa: descarta a janela
    A.ft.push(dt); A.t += dt;
    if (A.t < 2) return;
    const ft = A.ft.sort((a, b) => a - b), med = ft[ft.length >> 1];
    A.ft = []; A.t = 0; A.med = med;
    const target = this.settings.fps === 30 ? 1 / 30 : 1 / 60;
    if (med > target * 1.25) { A.slowW++; A.fastW = 0; } else if (med <= target * 1.08) { A.fastW++; A.slowW = 0; } else { A.slowW = 0; A.fastW = 0; }
    if (A.ceilT <= 0) A.ceil = 1;
    if (A.cooldown > 0) return;
    if (A.slowW >= 2 && A.scale > 0.7 + 1e-6) {
      if (A.clock - A.upT < 8) { A.ceil = A.scale - 0.1; A.ceilT = 60; }      // subiu e não aguentou
      A.scale = Math.max(0.7, +(A.scale - 0.1).toFixed(2)); A.slowW = 0; A.cooldown = 3.5; this.resize();
    } else if (A.fastW >= 2 && A.scale < Math.min(1, A.ceil) - 1e-6) {
      A.scale = Math.min(1, A.ceil, +(A.scale + 0.1).toFixed(2)); A.fastW = 0; A.cooldown = 3.5; A.upT = A.clock; this.resize();
    }
  }
  render() { this.composer.render(); }
}
