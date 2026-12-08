// Camada de partículas: liga a simulação pura (ParticleSim) a um THREE.Points
// com shader próprio (gradiente de cor, tamanho e opacidade ao longo da vida).

import * as THREE from 'three';
import { BaseLayer } from './common.js';
import { ParticleSim } from '../particle-sim.js';
import { hashSeed } from '../rng.js';
import { OUTPUT } from '../glsl.js';

const VERT = /* glsl */`
attribute float aT;
attribute float aRnd;
uniform float uSize; uniform float uSizeEnd; uniform float uScale;
varying float vT; varying float vRnd;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float s = mix(uSize, uSizeEnd, aT) * (0.7 + 0.6 * aRnd);
  gl_PointSize = clamp(s * uScale / max(0.05, -mv.z), 1.0, 256.0);
  vT = aT; vRnd = aRnd;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uOpacity;
varying float vT; varying float vRnd;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float soft = 1.0 - smoothstep(0.15, 1.0, d);
  float hot = pow(max(0.0, 1.0 - d), 3.0);
  float life = smoothstep(0.0, 0.06, vT) * (1.0 - smoothstep(0.55, 1.0, vT));
  vec3 col = mix(uColor, uColor2, vT);
  col = mix(col, vec3(1.0), hot * 0.55 * (1.0 - vT));
  gl_FragColor = vec4(col * uIntensity, soft * life * uOpacity);
  ${OUTPUT}
}`;

export class ParticlesLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.sim = new ParticleSim(10);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() },
        uIntensity: { value: 1 }, uOpacity: { value: 1 },
        uSize: { value: 0.1 }, uSizeEnd: { value: 0.02 }, uScale: { value: 600 },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.root = new THREE.Points(new THREE.BufferGeometry(), this.material);
    this.root.name = 'particles:' + layer.id;
    this.root.frustumCulled = false;
    this.root.renderOrder = 10;
    this.setLayer(layer);
  }

  setLayer(layer) {
    super.setLayer(layer);
    const prevCap = this.sim.capacity;
    this.sim.configure(layer.params, hashSeed(this.ctx.seed(), layer.id), layer.start, layer.end);
    if (this.sim.capacity !== prevCap || !this.root.geometry.attributes.position) this.rebuildGeometry();
    const blend = layer.params.blending === 'normal' ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (this.material.blending !== blend) { this.material.blending = blend; this.material.needsUpdate = true; }
  }

  rebuildGeometry() {
    this.root.geometry.dispose();
    const g = new THREE.BufferGeometry();
    const dyn = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(this.sim.pos, 3));
    g.setAttribute('aT', dyn(this.sim.t, 1));
    g.setAttribute('aRnd', dyn(this.sim.rnd, 1));
    g.setDrawRange(0, 0);
    this.root.geometry = g;
  }

  reset() { this.sim.reset(); }

  step(dt) { this.sim.step(dt, this.updateAnchor()); }

  render() {
    const p = this.layer.params, u = this.material.uniforms, g = this.root.geometry;
    const n = this.sim.count;
    this.liveCount = n;
    this.root.visible = n > 0;
    g.setDrawRange(0, n);
    if (n > 0) {
      for (const name of ['position', 'aT', 'aRnd']) {
        const a = g.attributes[name];
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * a.itemSize);
        a.needsUpdate = true;
      }
    }
    u.uColor.value.set(p.color);
    u.uColor2.value.set(p.color2);
    u.uIntensity.value = p.intensity;
    u.uOpacity.value = p.opacity;
    u.uSize.value = p.size;
    u.uSizeEnd.value = p.sizeEnd;
    u.uScale.value = this.ctx.pixelScale();
  }

  dispose() {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}
