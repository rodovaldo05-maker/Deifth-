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
// Distorção de calor/energia (guia cap. 12): no máximo 4 fontes por quadro, raio limitado, só desliza a UV
// da imagem já renderizada (sem refazer a cena). Desligada em 'baixo' e pela opção "Distorção de calor".
export const HAZE_MAX = 4;
const HazeShader = {
  uniforms: { tDiffuse: { value: null }, uSrc: { value: Array.from({ length: HAZE_MAX }, () => new THREE.Vector4()) }, uAspect: { value: 1 }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec4 uSrc[${HAZE_MAX}]; uniform float uAspect, uTime; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main(){
      vec2 off = vec2(0.0);
      for (int i = 0; i < ${HAZE_MAX}; i++) {
        vec4 s = uSrc[i]; if (s.w <= 0.0) continue;
        vec2 d = vUv - s.xy; d.x *= uAspect;
        float m = 1.0 - smoothstep(0.0, 1.0, length(d) / s.z); if (m <= 0.0) continue;
        vec2 q = (vUv - s.xy) * vec2(uAspect, 1.0) / s.z * 3.2;
        off += m * m * s.w * vec2(n(q + vec2(0.0, -uTime * 2.6)) - 0.5, n(q * 1.37 + vec2(5.2, -uTime * 3.4)) - 0.5);
      }
      gl_FragColor = texture2D(tDiffuse, vUv + off * 0.022);
    }`,
};
const _hv = new THREE.Vector3(), _hc = new THREE.Vector3();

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
    this.bloom = null; this.fxaa = null; this.haze = null;
    if (s.haze !== false && p.id !== 'baixo') { this.haze = new ShaderPass(HazeShader); this.haze.enabled = false; this.composer.addPass(this.haze); }
    if (s.bloom && p.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), s.reduceFlash ? 0.32 : 0.48, 0.5, 0.86); this.composer.addPass(this.bloom); }
    this.composer.addPass(new OutputPass());
    if (s.aa && (p.fxaa || !p.msaa)) { this.fxaa = new ShaderPass(FXAAShader); this.composer.addPass(this.fxaa); }
  }
  // fontes: [{pos: Vector3 (mundo), r: raio em metros, k: força 0..1}]; mantém as 4 mais fortes visíveis na tela
  setHaze(list, t) {
    const H = this.haze; this.hazeInfo = { on: !!H, n: 0 };
    if (!H) return;
    const cam = this.camera, U = H.uniforms, src = U.uSrc.value, tanH = Math.tan(cam.fov * Math.PI / 360);
    const vis = [];
    cam.getWorldPosition(_hc);
    for (const h of list) {
      if (!(h.k > 0.01)) continue;
      const dist = _hv.copy(h.pos).sub(_hc).length(); if (dist < 0.3) continue;
      _hv.copy(h.pos).project(cam); if (_hv.z > 1 || Math.abs(_hv.x) > 1.4 || Math.abs(_hv.y) > 1.4) continue;
      const r = Math.min(0.45, h.r / (dist * tanH) * 0.5); if (r < 0.006) continue;
      vis.push({ x: _hv.x * 0.5 + 0.5, y: _hv.y * 0.5 + 0.5, r, k: Math.min(1, h.k) * (this.settings.reduceFlash ? 0.6 : 1) });
    }
    vis.sort((a, b) => b.k * b.r - a.k * a.r);
    const n = Math.min(HAZE_MAX, vis.length);
    for (let i = 0; i < HAZE_MAX; i++) { const v = vis[i]; if (i < n) src[i].set(v.x, v.y, v.r, v.k); else src[i].set(0, 0, 1, 0); }
    U.uAspect.value = cam.aspect; U.uTime.value = t || 0;
    H.enabled = n > 0; this.hazeInfo.n = n;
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
