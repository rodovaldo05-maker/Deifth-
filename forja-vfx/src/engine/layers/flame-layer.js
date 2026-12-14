// Chamas: quadros que giram só em torno do eixo vertical (a chama sempre
// "sobe"), com shader de fogo por ruído: línguas ascendentes, núcleo claro,
// corpo laranja e pontas escuras. Sem estado: função do tempo.

import * as THREE from 'three';
import { BaseLayer, envelope } from './common.js';
import { SNOISE3, OUTPUT } from '../glsl.js';
import { createRng, hashSeed } from '../rng.js';

const VERT = /* glsl */`
attribute vec3 aCenter;
attribute vec2 aCorner;
attribute float aSeed;
attribute float aScale;
uniform float uWidth; uniform float uHeight; uniform float uTime; uniform float uFlicker;
varying vec2 vUv; varying float vSeed;
void main(){
  // eixo "direita" da câmera projetado no plano horizontal (billboard cilíndrico)
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  right.y = 0.0;
  right = length(right) > 1e-4 ? normalize(right) : vec3(1.0, 0.0, 0.0);
  float flick = 1.0 + uFlicker * 0.35 * sin(uTime * (7.0 + aSeed * 5.0) + aSeed * 40.0) * sin(uTime * 3.1 + aSeed * 9.0);
  float h = uHeight * aScale * flick;
  vec3 p = aCenter + right * aCorner.x * uWidth * aScale + vec3(0.0, aCorner.y * h, 0.0);
  vUv = vec2(aCorner.x, aCorner.y);
  vSeed = aSeed;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */`
${SNOISE3}
uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
uniform float uIntensity; uniform float uOpacity; uniform float uTime; uniform float uSpeed; uniform float uTurb;
varying vec2 vUv; varying float vSeed;
void main(){
  float y = vUv.y;
  float x = vUv.x * 2.0;               // -1..1
  float n = fbm3(vec3(vUv.x * 2.6, y * 2.4 - uTime * uSpeed * 1.7, vSeed * 13.0));
  float n2 = snoise(vec3(vUv.x * 6.0, y * 5.0 - uTime * uSpeed * 3.2, vSeed * 7.0 + 3.0));
  x += (n * 0.55 + n2 * 0.18) * uTurb * y;
  // perfil em gota: largo embaixo, afinando para cima
  float w = mix(1.0, 0.08, pow(y, 0.75)) * (0.85 + 0.15 * sin(y * 3.0 + vSeed));
  float d = abs(x) / max(w, 1e-3);
  float heat = (1.0 - d) * 1.05 - y * 0.7 + n * 0.3 * uTurb;
  // línguas: recortes que sobem e se soltam na metade de cima
  float tg = snoise(vec3(vUv.x * 3.5 + vSeed * 3.0, y * 3.2 - uTime * uSpeed * 2.6, vSeed * 5.0 + 11.0));
  float tongue = smoothstep(-0.15, 0.35, tg + 0.75 - y * 1.1);
  heat *= mix(1.0, tongue, smoothstep(0.2, 0.75, y));
  heat *= smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.82, 1.0, y));
  heat = clamp(heat, 0.0, 1.0);
  vec3 col = mix(uC3, uC2, smoothstep(0.05, 0.4, heat));
  col = mix(col, uC1, smoothstep(0.7, 1.0, heat) * (1.0 - y));
  float a = smoothstep(0.0, 0.3, heat) * 0.85;
  gl_FragColor = vec4(col * uIntensity * (0.45 + heat * 0.45), a * uOpacity);
  ${OUTPUT}
}`;

export class FlameLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uC3: { value: new THREE.Color() },
        uIntensity: { value: 1 }, uOpacity: { value: 1 }, uTime: { value: 0 }, uSpeed: { value: 1 }, uTurb: { value: 0.5 },
        uWidth: { value: 0.5 }, uHeight: { value: 1 }, uFlicker: { value: 0.3 },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.root = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.root.name = 'flame:' + layer.id;
    this.root.frustumCulled = false;
    this.root.renderOrder = 8;
    this.key = '';
    this.setLayer(layer);
  }

  setLayer(layer) {
    super.setLayer(layer);
    const p = layer.params;
    const key = [p.mode, p.count, p.radius, this.ctx.seed(), layer.id].join('|');
    if (key !== this.key) { this.key = key; this.rebuild(); }
  }

  // um quadro por chama; posições e escalas sorteadas com semente fixa
  rebuild() {
    const L = this.layer, p = L.params;
    const rng = createRng(hashSeed(this.ctx.seed(), L.id, 'chamas'));
    const flames = [];
    if (p.mode === 'single') flames.push([0, 0, 0, 1]);
    else {
      const n = Math.round(p.count);
      for (let i = 0; i < n; i++) {
        if (p.mode === 'ring') {
          const a = (i / n) * Math.PI * 2 + rng.range(-0.15, 0.15);
          const r = p.radius * rng.range(0.9, 1.08);
          flames.push([Math.cos(a) * r, 0, Math.sin(a) * r, rng.range(0.6, 1)]);
        } else {
          const a = rng() * Math.PI * 2, r = p.radius * Math.sqrt(rng()) * 0.9;
          const center = 1 - r / Math.max(1e-3, p.radius);
          flames.push([Math.cos(a) * r, 0, Math.sin(a) * r, 0.45 + 0.55 * center * rng.range(0.8, 1.1)]);
        }
      }
    }
    const n = flames.length;
    const center = new Float32Array(n * 4 * 3), corner = new Float32Array(n * 4 * 2), seed = new Float32Array(n * 4), scale = new Float32Array(n * 4);
    const index = [];
    const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];
    flames.forEach(([x, y, z, s], i) => {
      const sd = rng();
      for (let k = 0; k < 4; k++) {
        const v = i * 4 + k;
        center.set([x, y, z], v * 3);
        corner.set(corners[k], v * 2);
        seed[v] = sd; scale[v] = s;
      }
      const b = i * 4;
      index.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3)); // posição real vem do shader
    g.setAttribute('aCenter', new THREE.BufferAttribute(center, 3));
    g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));
    g.setIndex(index);
    this.root.geometry.dispose();
    this.root.geometry = g;
  }

  render(t) {
    const L = this.layer, p = L.params;
    const env = envelope(t, L.start, L.end, p.fadeIn, p.fadeOut);
    this.root.visible = env > 0.001;
    if (!this.root.visible) return;
    const pos = this.updateAnchor();
    this.root.position.set(pos[0], pos[1], pos[2]);
    const u = this.material.uniforms;
    u.uC1.value.set(p.color); u.uC2.value.set(p.color2); u.uC3.value.set(p.color3);
    u.uIntensity.value = p.intensity;
    u.uOpacity.value = p.opacity * env;
    u.uTime.value = t;
    u.uSpeed.value = p.speed;
    u.uTurb.value = p.turbulence;
    u.uWidth.value = p.size;
    u.uHeight.value = p.height * (0.4 + 0.6 * env); // cresce ao acender
    u.uFlicker.value = p.flicker;
  }

  dispose() {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}
