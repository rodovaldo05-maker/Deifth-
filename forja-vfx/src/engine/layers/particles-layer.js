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
uniform int uSprite;
varying float vT; varying float vRnd;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float ang = vRnd * 6.2832 + vT * (vRnd - 0.5) * 6.0;
  vec2 rc = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * c;
  float d = length(c) * 2.0;
  float a; float hotK = 0.0; float shade = 1.0;
  float life = smoothstep(0.0, 0.06, vT) * (1.0 - smoothstep(0.55, 1.0, vT));
  if (uSprite == 1) {            // faísca: núcleo duro e cruz de brilho
    float cross_ = max(0.0, 1.0 - abs(rc.x) * 9.0) * max(0.0, 1.0 - abs(rc.y) * 2.2) + max(0.0, 1.0 - abs(rc.y) * 9.0) * max(0.0, 1.0 - abs(rc.x) * 2.2);
    a = clamp(pow(max(0.0, 1.0 - d), 4.0) * 1.6 + cross_ * 0.7, 0.0, 1.0);
    hotK = pow(max(0.0, 1.0 - d), 6.0);
  } else if (uSprite == 2) {     // fragmento: losango irregular com faces
    vec2 q = abs(rc) * vec2(1.0, 1.0 + vRnd);
    float m = q.x + q.y;
    if (m > 0.48) discard;
    a = 1.0;
    shade = 0.55 + 0.75 * step(0.0, rc.x + rc.y * 0.4) * 0.6 + 0.2 * step(0.0, rc.y);
  } else if (uSprite == 3) {     // fumaça: mancha macia com ruído, cresce e dissolve
    float n = vnoise(rc * 5.0 + vRnd * 17.0 + vT * 1.5) * 0.6 + vnoise(rc * 11.0 - vRnd * 9.0) * 0.4;
    a = (1.0 - smoothstep(0.2, 1.0, d)) * smoothstep(0.15, 0.75, n + 0.25 - d * 0.3);
    life = smoothstep(0.0, 0.25, vT) * (1.0 - smoothstep(0.4, 1.0, vT));
  } else if (uSprite == 4) {     // gota / glóbulo: esfera sombreada
    if (d > 1.0) discard;
    float z = sqrt(max(0.0, 1.0 - d * d));
    vec3 n = normalize(vec3(c * 2.0, z));
    shade = 0.45 + 0.6 * max(0.0, dot(n, normalize(vec3(-0.4, 0.6, 0.7))));
    hotK = pow(max(0.0, dot(reflect(vec3(0, 0, -1), n), normalize(vec3(-0.4, 0.6, 0.7)))), 20.0);
    a = smoothstep(1.0, 0.85, d);
    life = smoothstep(0.0, 0.03, vT) * (1.0 - smoothstep(0.8, 1.0, vT));
  } else if (uSprite == 5) {     // risco vertical (chuva): fino na tela, sem girar
    a = (1.0 - smoothstep(0.02, 0.08, abs(c.x))) * (1.0 - smoothstep(0.25, 0.5, abs(c.y)));
    hotK = 0.25 * (1.0 - smoothstep(0.0, 0.03, abs(c.x)));
  } else {                       // brilho suave
    if (d > 1.0) discard;
    a = 1.0 - smoothstep(0.15, 1.0, d);
    hotK = pow(max(0.0, 1.0 - d), 3.0) * 0.55 * (1.0 - vT);
  }
  vec3 col = mix(uColor, uColor2, vT) * shade;
  col = mix(col, vec3(1.0), clamp(hotK, 0.0, 1.0));
  gl_FragColor = vec4(col * uIntensity, a * life * uOpacity);
  ${OUTPUT}
}`;

const SPRITES = { soft: 0, spark: 1, shard: 2, smoke: 3, drop: 4, streak: 5 };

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
        uSize: { value: 0.1 }, uSizeEnd: { value: 0.02 }, uScale: { value: 600 }, uSprite: { value: 0 },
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
    u.uSprite.value = SPRITES[p.sprite] ?? 0;
  }

  dispose() {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}
