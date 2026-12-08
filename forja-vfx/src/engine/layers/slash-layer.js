// Corte (slash): arco em crescente que varre um ângulo rapidamente e
// some deixando o brilho da cauda. Desenhado num plano por shader em
// coordenadas polares. Sem estado: função do tempo.

import * as THREE from 'three';
import { BaseLayer } from './common.js';
import { SNOISE3, OUTPUT } from '../glsl.js';

const plane = new THREE.PlaneGeometry(2, 2);
const TAU = Math.PI * 2;

const VERT = /* glsl */`varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */`
${SNOISE3}
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uAlpha; uniform float uTime;
uniform float uScale; uniform float uRadius; uniform float uThick;
uniform float uStart; uniform float uDir; uniform float uHead; uniform float uTrail; uniform float uFade;
varying vec2 vP;
const float TAU = 6.28318530718;
void main(){
  vec2 p = vP * uScale;
  float r = length(p);
  float ang = atan(p.y, p.x);
  // progresso angular a partir do início do arco, no sentido do golpe
  float rel = mod(uDir * (ang - uStart), TAU);
  float behind = uHead - rel;               // quanto atrás da ponta
  if (behind < -0.04 || behind > uTrail) discard;
  float u = clamp(behind / uTrail, 0.0, 1.0); // 0 na ponta, 1 no fim da cauda
  float headSoft = smoothstep(-0.04, 0.03, behind);
  // crescente: grossa perto da ponta, fina na cauda, deslocada para fora
  float w = uThick * pow(1.0 - u, 0.8) * headSoft + 1e-4;
  float off = (r - uRadius) / w;            // -1..1 dentro da faixa
  if (off < -1.6 || off > 1.6) discard;
  float body = 1.0 - smoothstep(0.0, 1.0, abs(off - 0.1));
  float edge = exp(-pow((off - 0.55) * 4.0, 2.0)) * (1.0 - u);
  float n = snoise(vec3(r * 3.0, behind * 4.0 - uTime * 3.0, uTime)) * 0.5 + 0.5;
  float streak = pow(1.0 - abs(snoise(vec3(r * 9.0, behind * 1.2, uTime * 2.0))), 4.0);
  float a = (body * (0.55 + 0.45 * n) * (1.0 - u * 0.75) + edge * 1.2 + streak * body * 0.35) * uFade;
  vec3 col = mix(uColor, uColor2, clamp(edge * 1.4 + (1.0 - u) * 0.2, 0.0, 1.0));
  gl_FragColor = vec4(col * uIntensity, a * uAlpha);
  ${OUTPUT}
}`;

// centro do arco (ângulo local do plano) que aponta para a frente (+z) do mundo
// Os planos ficam inclinados em direção à frente: de frente ou em 3/4 o
// crescente aparece inteiro, em vez de visto de perfil.
const ORIENT = {
  horizontal: { x: -0.8, z: 0, front: -Math.PI / 2 },
  diagonal: { x: -0.8, z: 0.6, front: -Math.PI / 2 },
  vertical: { x: 0, y: Math.PI / 2 - 0.55, z: 0, front: Math.PI },
};

export class SlashLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.root = new THREE.Group();
    this.root.name = 'slash:' + layer.id;
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() }, uIntensity: { value: 1 }, uAlpha: { value: 1 }, uTime: { value: 0 },
        uScale: { value: 1 }, uRadius: { value: 1 }, uThick: { value: 0.2 },
        uStart: { value: 0 }, uDir: { value: 1 }, uHead: { value: 0 }, uTrail: { value: 1 }, uFade: { value: 1 },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    this.tilt.add(this.mesh);
  }

  render(t) {
    const L = this.layer, p = L.params;
    if (t < L.start || t >= L.end) { this.root.visible = false; return; }
    const local = t - L.start;
    const tau = p.interval > 0 ? local % p.interval : local;
    const life = p.sweepTime + p.fade;
    if (tau >= life) { this.root.visible = false; return; }
    this.root.visible = true;
    const pos = this.updateAnchor();
    this.root.position.set(pos[0], pos[1], pos[2]);

    const o = ORIENT[p.orientation] || ORIENT.diagonal;
    this.tilt.rotation.set(0, o.y || 0, o.z);
    this.mesh.rotation.set(o.x, 0, 0);
    const size = p.radius + p.thickness * 1.6;
    this.mesh.scale.setScalar(size);

    const arc = p.arc * Math.PI / 180;
    const dir = p.reverse ? -1 : 1;
    const center = o.front + p.rotation * Math.PI / 180;
    const sweep = Math.min(1, tau / p.sweepTime);
    const ease = 1 - Math.pow(1 - sweep, 3);
    const fadeK = tau > p.sweepTime ? 1 - (tau - p.sweepTime) / p.fade : 1;

    const u = this.mesh.material.uniforms;
    u.uColor.value.set(p.color); u.uColor2.value.set(p.color2);
    u.uIntensity.value = p.intensity; u.uAlpha.value = p.opacity; u.uTime.value = t;
    u.uScale.value = size; u.uRadius.value = p.radius; u.uThick.value = p.thickness;
    u.uStart.value = center - dir * arc / 2;
    u.uDir.value = dir;
    u.uHead.value = Math.min(arc, TAU - 0.05) * ease;
    // a cauda encolhe enquanto o corte some (fica a ponta brilhando por último)
    u.uTrail.value = Math.max(0.02, arc * p.trail * (0.35 + 0.65 * fadeK));
    u.uFade.value = Math.pow(Math.max(0, fadeK), 1.3) * Math.min(1, sweep * 4);
  }

  dispose() { this.mesh.material.dispose(); }
}
