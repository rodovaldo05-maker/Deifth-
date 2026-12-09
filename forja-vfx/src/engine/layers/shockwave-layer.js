// Impact Engine (parte visual sem estado): anéis que se expandem e
// dissipam, cúpula de energia e clarão central. Pode repetir em intervalo.

import * as THREE from 'three';
import { BaseLayer } from './common.js';
import { SNOISE3, OUTPUT } from '../glsl.js';
import { hashSeed } from '../rng.js';

const plane = new THREE.PlaneGeometry(2, 2);
let dome = null;
const getDome = () => (dome ||= new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2));

const RING_VERT = /* glsl */`varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FRAG = /* glsl */`
${SNOISE3}
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uAlpha;
uniform float uProg; uniform float uThick; uniform float uSeed;
varying vec2 vP;
void main(){
  float d = length(vP) * 1.2;
  float ang = atan(vP.y, vP.x);
  float n = snoise(vec3(cos(ang) * 3.0, sin(ang) * 3.0, uSeed));
  float w = uThick * (0.35 + uProg) * (0.8 + 0.4 * n);
  float ring = exp(-pow((d - uProg) / max(w, 1e-3), 2.0));
  float lead = exp(-pow((d - uProg - w * 0.3) / max(w * 0.35, 1e-3), 2.0));
  float fill = (1.0 - smoothstep(0.0, uProg + 1e-3, d)) * 0.22 * (1.0 - uProg);
  float a = (ring * (0.75 + 0.25 * n) + fill) * uAlpha;
  vec3 col = mix(uColor, uColor2, lead * 0.8);
  gl_FragColor = vec4(col * uIntensity, a);
  ${OUTPUT}
}`;

const DOME_VERT = /* glsl */`varying vec3 vN; varying vec3 vV; varying float vH;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vH = position.y; gl_Position = projectionMatrix * mv; }`;
const DOME_FRAG = /* glsl */`
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uAlpha;
varying vec3 vN; varying vec3 vV; varying float vH;
void main(){
  float fres = pow(1.0 - abs(dot(vN, vV)), 2.0);
  float a = (fres * 0.9 + 0.08) * uAlpha * (1.0 - vH * 0.5);
  gl_FragColor = vec4(mix(uColor, uColor2, fres) * uIntensity, a);
  ${OUTPUT}
}`;

const FLASH_VERT = /* glsl */`uniform float uSize; uniform float uLift; varying vec2 vP;
void main(){ vec4 mv = modelViewMatrix * vec4(0.0, uLift, 0.0, 1.0); mv.xy += position.xy * uSize; vP = position.xy; gl_Position = projectionMatrix * mv; }`;
const FLASH_FRAG = /* glsl */`
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uAlpha;
varying vec2 vP;
void main(){
  float d = length(vP);
  float ang = atan(vP.y, vP.x);
  float rays = pow(abs(sin(ang * 4.0)), 18.0) * max(0.0, 1.0 - d);
  float a = (pow(max(0.0, 1.0 - d), 3.0) + rays * 0.6) * uAlpha;
  gl_FragColor = vec4(mix(uColor, uColor2, pow(max(0.0, 1.0 - d), 2.0)) * uIntensity * 1.6, a);
  ${OUTPUT}
}`;

const easeOut = x => 1 - Math.pow(1 - x, 3);

function shaderMat(vert, frag, extra = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag,
    uniforms: {
      uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() }, uIntensity: { value: 1 }, uAlpha: { value: 1 },
      ...extra,
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

export class ShockwaveLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.root = new THREE.Group();
    this.root.name = 'shockwave:' + layer.id;
    this.pivot = new THREE.Group();
    this.root.add(this.pivot);
    this.rings = [];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(plane, shaderMat(RING_VERT, RING_FRAG, { uProg: { value: 0 }, uThick: { value: 0.1 }, uSeed: { value: i * 3.1 } }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.015 + i * 0.002;
      m.frustumCulled = false;
      m.renderOrder = 3;
      this.pivot.add(m);
      this.rings.push(m);
    }
    this.dome = new THREE.Mesh(getDome(), shaderMat(DOME_VERT, DOME_FRAG));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 4;
    this.flash = new THREE.Mesh(plane, shaderMat(FLASH_VERT, FLASH_FRAG, { uSize: { value: 1 }, uLift: { value: 0.2 } }));
    this.flash.frustumCulled = false;
    this.flash.renderOrder = 12;
    this.pivot.add(this.dome, this.flash);
  }

  render(t) {
    const L = this.layer, p = L.params;
    const active = t >= L.start && t < L.end;
    this.root.visible = active;
    if (!active) return;
    const pos = this.updateAnchor();
    this.root.position.set(pos[0], pos[1], pos[2]);
    this.pivot.rotation.x = p.orientation === 'vertical' ? Math.PI / 2 : 0;
    const tau = t - L.start;
    const cycle = p.interval > 0 ? tau % p.interval : tau;
    const T = p.expandTime;
    const seed = (hashSeed(this.ctx.seed(), L.id) % 997) * 0.31;
    const set = (mat, alpha) => {
      const u = mat.uniforms;
      u.uColor.value.set(p.color); u.uColor2.value.set(p.color2);
      u.uIntensity.value = p.intensity; u.uAlpha.value = alpha * p.opacity;
    };
    const n = Math.round(p.rings);
    this.rings.forEach((m, j) => {
      const k = (cycle - j * T * 0.22) / T;
      m.visible = j < n && k >= 0 && k <= 1;
      if (!m.visible) return;
      m.scale.setScalar(p.size * 1.2);
      set(m.material, Math.pow(1 - k, 1.5) * (j === 0 ? 1 : 0.7));
      const u = m.material.uniforms;
      u.uProg.value = easeOut(k);
      u.uThick.value = p.thickness * (j === 0 ? 1 : 0.6);
      u.uSeed.value = seed + j * 3.1 + Math.floor(tau / Math.max(p.interval, 1e-3)) * 1.7;
    });
    const kd = cycle / (T * 0.9);
    this.dome.visible = p.dome && kd >= 0 && kd <= 1;
    if (this.dome.visible) {
      this.dome.scale.setScalar(Math.max(0.01, p.size * 0.45 * easeOut(kd)));
      set(this.dome.material, Math.pow(1 - kd, 2));
    }
    const kf = cycle / (T * 0.45);
    this.flash.visible = p.flash && kf >= 0 && kf <= 1;
    if (this.flash.visible) {
      const u = this.flash.material.uniforms;
      u.uSize.value = p.size * 0.35 * (0.6 + 0.8 * easeOut(kf));
      u.uLift.value = 0.15;
      set(this.flash.material, Math.pow(1 - kf, 2.2));
    }
  }

  dispose() {
    for (const m of this.rings) m.material.dispose();
    this.dome.material.dispose();
    this.flash.material.dispose();
  }
}
