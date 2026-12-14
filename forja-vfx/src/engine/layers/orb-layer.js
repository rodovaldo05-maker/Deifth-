// Orbe de energia: núcleo com plasma na superfície, halo em billboard e
// anéis finos orbitando em eixos diferentes, tudo pulsando. Sem estado.

import * as THREE from 'three';
import { BaseLayer, envelope } from './common.js';
import { SNOISE3, OUTPUT } from '../glsl.js';
import { createRng, hashSeed } from '../rng.js';

const sphere = new THREE.SphereGeometry(1, 40, 24);
const plane = new THREE.PlaneGeometry(2, 2);
const torus = new THREE.TorusGeometry(1, 0.012, 6, 120);

const CORE_VERT = /* glsl */`varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`;
const CORE_FRAG = /* glsl */`
${SNOISE3}
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uAlpha; uniform float uTime; uniform float uTurb;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){
  float facing = abs(dot(vN, vV));
  float plasma = fbm3(vP * 2.6 + vec3(0.0, uTime * 0.9, uTime * 0.4)) * 0.5 + 0.5;
  float veins = 1.0 - abs(snoise(vP * 4.0 + uTime * 0.7));
  veins = pow(veins, 6.0) * uTurb;
  vec3 col = mix(uColor, uColor2, pow(facing, 1.5) * (0.6 + 0.4 * plasma));
  col += uColor2 * veins;
  float a = (0.55 + 0.45 * facing) * uAlpha;
  gl_FragColor = vec4(col * uIntensity * (0.8 + plasma * 0.5), a);
  ${OUTPUT}
}`;

const HALO_VERT = /* glsl */`uniform float uSize; varying vec2 vP;
void main(){ vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * uSize; vP = position.xy; gl_Position = projectionMatrix * mv; }`;
const HALO_FRAG = /* glsl */`
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uAlpha; uniform float uTime;
varying vec2 vP;
void main(){
  float d = length(vP);
  float ang = atan(vP.y, vP.x);
  float streak = pow(abs(sin(ang * 3.0 + uTime * 0.7)), 30.0) * 0.4 + pow(abs(sin(ang * 5.0 - uTime * 1.1)), 40.0) * 0.3;
  float a = (pow(max(0.0, 1.0 - d), 2.4) + streak * max(0.0, 1.0 - d)) * uAlpha;
  gl_FragColor = vec4(mix(uColor, uColor2, pow(max(0.0, 1.0 - d), 4.0)) * uIntensity, a);
  ${OUTPUT}
}`;

const RING_FRAG = /* glsl */`
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uAlpha; uniform float uTime; uniform float uPhase;
varying vec2 vUv;
void main(){
  float head = fract(vUv.x - uTime * 0.35 + uPhase);
  float a = (0.25 + 0.75 * pow(head, 3.0)) * uAlpha;
  gl_FragColor = vec4(mix(uColor, uColor2, pow(head, 6.0)) * uIntensity, a);
  ${OUTPUT}
}`;
const RING_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

function mat(vert, frag, extra = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag,
    uniforms: { uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() }, uIntensity: { value: 1 }, uAlpha: { value: 1 }, uTime: { value: 0 }, ...extra },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

export class OrbLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.root = new THREE.Group();
    this.root.name = 'orb:' + layer.id;
    this.core = new THREE.Mesh(sphere, mat(CORE_VERT, CORE_FRAG, { uTurb: { value: 0.6 } }));
    this.core.material.side = THREE.FrontSide;
    this.halo = new THREE.Mesh(plane, mat(HALO_VERT, HALO_FRAG, { uSize: { value: 1 } }));
    this.rings = [];
    for (let i = 0; i < 6; i++) {
      const r = new THREE.Mesh(torus, mat(RING_VERT, RING_FRAG, { uPhase: { value: i * 0.37 } }));
      r.frustumCulled = false;
      this.rings.push(r);
      this.root.add(r);
    }
    for (const m of [this.core, this.halo]) { m.frustumCulled = false; this.root.add(m); }
    this.core.renderOrder = 9; this.halo.renderOrder = 11;
    this.q = new THREE.Quaternion(); this.axis = new THREE.Vector3(); this.spin = new THREE.Quaternion(); this.z = new THREE.Vector3(0, 0, 1);
    this.key = '';
  }

  render(t) {
    const L = this.layer, p = L.params;
    const env = envelope(t, L.start, L.end, p.fadeIn, p.fadeOut);
    this.root.visible = env > 0.001;
    if (!this.root.visible) return;
    const pos = this.updateAnchor();
    this.root.position.set(pos[0], pos[1], pos[2]);
    const pulse = 1 + p.pulse * 0.5 * Math.sin(t * Math.PI * 2 * p.pulseRate) + p.pulse * 0.15 * Math.sin(t * 23.0);
    const size = p.size * (0.3 + 0.7 * env) * pulse;
    const apply = (m, alpha, intensity = p.intensity) => {
      const u = m.material.uniforms;
      u.uColor.value.set(p.color); u.uColor2.value.set(p.color2);
      u.uIntensity.value = intensity; u.uAlpha.value = alpha * p.opacity * env; u.uTime.value = t;
    };
    this.core.scale.setScalar(size);
    apply(this.core, 1, p.intensity * pulse);
    this.core.material.uniforms.uTurb.value = p.turbulence;
    this.halo.visible = p.halo > 0;
    this.halo.material.uniforms.uSize.value = size * p.halo;
    apply(this.halo, 0.85, p.intensity * (0.7 + 0.3 * pulse));
    const rng = createRng(hashSeed(this.ctx.seed(), L.id, 'aneis'));
    this.rings.forEach((r, i) => {
      // eixos sorteados com semente fixa; rotação proporcional ao tempo
      const ax = rng.signed(), ay = rng.signed(), az = rng.signed(), tilt = rng() * Math.PI, dir = rng() < 0.5 ? -1 : 1;
      r.visible = i < Math.round(p.rings);
      if (!r.visible) return;
      this.axis.set(ax, ay, az).normalize();
      this.q.setFromAxisAngle(this.axis, tilt);
      this.spin.setFromAxisAngle(this.z, t * p.speed * dir * (1 + i * 0.3));
      r.quaternion.copy(this.q).multiply(this.spin);
      r.scale.setScalar(size * p.ringSize * (1 + i * 0.12));
      apply(r, 0.9);
    });
  }

  dispose() {
    this.core.material.dispose();
    this.halo.material.dispose();
    for (const r of this.rings) r.material.dispose();
  }
}
