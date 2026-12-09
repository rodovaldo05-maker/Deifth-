// Fitas em espiral (água, vento, energia). A trajetória é uma hélice
// calculada no vertex shader a partir do tempo, então não há estado e o
// scrub é exato. A fita fica voltada para a câmera, como os raios.

import * as THREE from 'three';
import { BaseLayer, envelope } from './common.js';
import { OUTPUT } from '../glsl.js';
import { createRng, hashSeed } from '../rng.js';

const SEGMENTS = 72;

const VERT = /* glsl */`
attribute float aU;       // 0 = cauda, 1 = cabeça
attribute float aSide;
attribute vec3 aRib;      // fase, ângulo inicial, variação
uniform float uTime; uniform float uSpeed; uniform float uLen; uniform float uTurns;
uniform float uRadius; uniform float uHeight; uniform float uFlare; uniform float uWobble; uniform float uWidth;
varying float vU; varying float vSide; varying float vP; varying float vSeed;
vec3 helix(float p){
  float a = aRib.y + p * uTurns * 6.2832;
  float r = uRadius * (1.0 + uFlare * p) * (1.0 + uWobble * 0.35 * sin(p * 9.0 + aRib.z * 20.0 + uTime * 2.0));
  float y = p * uHeight + uWobble * 0.12 * sin(a * 2.0 + uTime * 3.0 + aRib.z * 7.0);
  return vec3(cos(a) * r, y, sin(a) * r);
}
void main(){
  float head = fract(aRib.x + uTime * uSpeed * 0.25) * (1.0 + uLen);
  float p = head - uLen * (1.0 - aU);
  vec3 c = helix(p);
  vec3 c2 = helix(p + 0.01);
  vec4 mv = modelViewMatrix * vec4(c, 1.0);
  vec3 t = (modelViewMatrix * vec4(c2 - c, 0.0)).xyz;
  vec3 s = cross(t, normalize(mv.xyz));
  float l = length(s);
  s = l > 1e-6 ? s / l : vec3(1.0, 0.0, 0.0);
  float taper = pow(sin(3.14159 * clamp(aU, 0.0, 1.0)), 0.6);
  mv.xyz += s * aSide * uWidth * (0.25 + 0.75 * taper) * (0.8 + 0.4 * aRib.z);
  vU = aU; vSide = aSide; vP = p; vSeed = aRib.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uOpacity;
uniform float uTime; uniform float uSpeed; uniform int uStyle;
varying float vU; varying float vSide; varying float vP; varying float vSeed;
void main(){
  if (vP < 0.0 || vP > 1.0) discard;          // fora da hélice
  float d = abs(vSide);
  float ends = smoothstep(0.0, 0.08, vP) * (1.0 - smoothstep(0.92, 1.0, vP));
  float tail = pow(vU, 1.4);
  vec3 col; float a;
  if (uStyle == 1) {                          // vento: traço fino que some na cauda
    a = (1.0 - smoothstep(0.2, 1.0, d)) * pow(vU, 2.2) * 0.8;
    col = mix(uColor, uColor2, pow(vU, 3.0));
  } else if (uStyle == 2) {                   // energia: núcleo muito claro
    a = (1.0 - smoothstep(0.0, 1.0, d)) * tail;
    col = mix(uColor, uColor2, pow(1.0 - d, 3.0));
  } else {                                    // água: corpo cheio, reflexos correndo e borda de espuma
    float flow = sin((vU * 14.0 - uTime * uSpeed * 6.0) + vSeed * 30.0) * 0.5 + 0.5;
    float hl = smoothstep(0.75, 1.0, flow) * (1.0 - d);
    float rim = smoothstep(0.65, 0.95, d);
    a = (1.0 - smoothstep(0.85, 1.0, d)) * (0.35 + 0.65 * tail);
    col = mix(uColor * 0.7, uColor, 1.0 - d) + uColor2 * (hl * 0.9 + rim * 0.6);
  }
  gl_FragColor = vec4(col * uIntensity, a * ends * uOpacity);
  ${OUTPUT}
}`;

const STYLES = { water: 0, wind: 1, energy: 2 };

export class RibbonsLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        uTime: { value: 0 }, uSpeed: { value: 1 }, uLen: { value: 0.4 }, uTurns: { value: 1.5 }, uRadius: { value: 0.7 },
        uHeight: { value: 2 }, uFlare: { value: 0 }, uWobble: { value: 0.1 }, uWidth: { value: 0.08 },
        uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() }, uIntensity: { value: 1 }, uOpacity: { value: 1 }, uStyle: { value: 0 },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.root = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.root.name = 'ribbons:' + layer.id;
    this.root.frustumCulled = false;
    this.root.renderOrder = 7;
    this.key = '';
    this.setLayer(layer);
  }

  setLayer(layer) {
    super.setLayer(layer);
    const key = [layer.params.count, this.ctx.seed(), layer.id].join('|');
    if (key !== this.key) { this.key = key; this.rebuild(); }
  }

  rebuild() {
    const n = Math.round(this.layer.params.count);
    const rng = createRng(hashSeed(this.ctx.seed(), this.layer.id, 'fitas'));
    const verts = n * (SEGMENTS + 1) * 2;
    const u = new Float32Array(verts), side = new Float32Array(verts), rib = new Float32Array(verts * 3);
    const index = [];
    for (let r = 0; r < n; r++) {
      const phase = r / n + rng.range(-0.08, 0.08), a0 = (r / n) * Math.PI * 2 + rng.range(-0.3, 0.3), v = rng();
      for (let i = 0; i <= SEGMENTS; i++) {
        for (let s = 0; s < 2; s++) {
          const k = (r * (SEGMENTS + 1) + i) * 2 + s;
          u[k] = i / SEGMENTS; side[k] = s ? 1 : -1;
          rib[k * 3] = phase; rib[k * 3 + 1] = a0; rib[k * 3 + 2] = v;
        }
        if (i < SEGMENTS) {
          const b = (r * (SEGMENTS + 1) + i) * 2;
          index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3)); // calculada no shader
    g.setAttribute('aU', new THREE.BufferAttribute(u, 1));
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    g.setAttribute('aRib', new THREE.BufferAttribute(rib, 3));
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
    u.uTime.value = t; u.uSpeed.value = p.speed; u.uLen.value = p.length; u.uTurns.value = p.turns;
    u.uRadius.value = p.radius; u.uHeight.value = p.height; u.uFlare.value = p.flare; u.uWobble.value = p.wobble;
    u.uWidth.value = p.width;
    u.uColor.value.set(p.color); u.uColor2.value.set(p.color2);
    u.uIntensity.value = p.intensity; u.uOpacity.value = p.opacity * env;
    u.uStyle.value = STYLES[p.style] ?? 0;
  }

  dispose() {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}
