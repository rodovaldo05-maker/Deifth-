// Pós-processamento: bloom (neon), desfoque radial periférico pela velocidade (centro nítido),
// aberração cromática leve no nitro, vinheta. Tudo opcional por configuração.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from '../vendor/three/addons/postprocessing/OutputPass.js';

const SpeedShader = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 }, nitro: { value: 0 }, vignette: { value: 0.35 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; uniform float nitro; uniform float vignette; varying vec2 vUv;
    void main(){
      vec2 c = vUv - vec2(0.5, 0.48);
      float r = length(c);
      float k = smoothstep(0.18, 0.75, r) * amount;
      vec4 col = vec4(0.0);
      const int S = 8;
      for (int i = 0; i < S; i++) {
        float t = float(i) / float(S - 1);
        vec2 uv = vUv - c * k * 0.09 * t;
        col += texture2D(tDiffuse, uv);
      }
      col /= float(S);
      if (nitro > 0.001) {
        float ca = nitro * 0.004 * smoothstep(0.2, 0.8, r);
        col.r = mix(col.r, texture2D(tDiffuse, vUv + c * ca).r, 0.8);
        col.b = mix(col.b, texture2D(tDiffuse, vUv - c * ca).b, 0.8);
        col.rgb += vec3(0.25, 0.1, 0.6) * nitro * smoothstep(0.45, 0.85, r) * 0.25;
      }
      col.rgb *= 1.0 - vignette * smoothstep(0.35, 0.95, r);
      gl_FragColor = col;
    }`,
};

export class Post {
  constructor(renderer, scene, camera, settings) {
    this.renderer = renderer; this.settings = settings;
    this.composer = new EffectComposer(renderer);
    this.render = new RenderPass(scene, camera);
    this.composer.addPass(this.render);
    const size = renderer.getSize(new THREE.Vector2());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.42, 0.5, 0.92);
    this.composer.addPass(this.bloom);
    this.speed = new ShaderPass(SpeedShader);
    this.composer.addPass(this.speed);
    this.composer.addPass(new OutputPass());
    this.apply();
  }
  apply() {
    const s = this.settings;
    this.bloom.enabled = s.bloom !== false;
    this.speed.enabled = true;
  }
  // menus: bloom contido (só LEDs e faróis brilham) e vinheta mais forte para destacar o carro
  setMenu(on) {
    if (this.menu === on) return;
    this.menu = on;
    this.bloom.strength = on ? 0.32 : 0.42; this.bloom.threshold = on ? 1.0 : 0.92; this.bloom.radius = on ? 0.35 : 0.5;
    this.speed.uniforms.vignette.value = on ? 0.5 : 0.35;
  }
  setScene(scene, camera) { this.render.scene = scene; this.render.camera = camera; }
  setSize(w, h) { this.composer.setSize(w, h); this.bloom.resolution.set(w / 2, h / 2); }
  draw(speedKmh, nitro) {
    const s = this.settings;
    const mb = s.motionBlur === false || s.reduceMotion ? 0 : Math.max(0, Math.min(1, (speedKmh - 120) / 250));
    this.speed.uniforms.amount.value += (mb + (nitro ? 0.3 : 0) - this.speed.uniforms.amount.value) * 0.1;
    this.speed.uniforms.nitro.value += ((nitro && !s.reduceMotion ? 1 : 0) - this.speed.uniforms.nitro.value) * 0.1;
    this.composer.render();
  }
}
