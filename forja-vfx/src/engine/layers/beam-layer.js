// Rajada (beam): feixe cilíndrico que se estende a partir do ponto de
// ligação, com núcleo claro, energia correndo ao longo do eixo, largura
// pulsando e clarões na origem e na ponta. Sem estado: função do tempo.

import * as THREE from 'three';
import { BaseLayer, envelope } from './common.js';
import { SNOISE3, OUTPUT } from '../glsl.js';

const tube = new THREE.CylinderGeometry(1, 1, 1, 28, 24, true).translate(0, 0.5, 0);
const plane = new THREE.PlaneGeometry(2, 2);

const TUBE_VERT = /* glsl */`
uniform float uTime; uniform float uLen; uniform float uWobble; uniform float uPulse; uniform float uRadius;
varying vec3 vN; varying vec3 vV; varying float vAlong; varying float vAng;
void main(){
  vec3 p = position;
  float along = p.y;
  // pulsos de largura que viajam ao longo do feixe + afinamento na ponta
  float s = 1.0 + uPulse * 0.35 * sin(along * uLen * 2.2 - uTime * 18.0) + uWobble * 0.25 * sin(along * uLen * 5.3 + uTime * 31.0);
  s *= mix(1.0, 0.55, smoothstep(0.85, 1.0, along));
  p.xz *= s;
  vAlong = along; vAng = atan(position.z, position.x);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const TUBE_FRAG = /* glsl */`
${SNOISE3}
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uAlpha; uniform float uTime;
uniform float uLen; uniform float uSpeed; uniform float uCore; uniform float uRadius;
varying vec3 vN; varying vec3 vV; varying float vAlong; varying float vAng;
void main(){
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float m = vAlong * uLen;
  float flow = snoise(vec3(m * 1.3 - uTime * uSpeed * 0.6, cos(vAng) * 1.2, sin(vAng) * 1.2 + uTime * 0.5)) * 0.5 + 0.5;
  float streak = pow(1.0 - abs(snoise(vec3(m * 0.35 - uTime * uSpeed * 0.25, vAng * 1.5, 0.0))), 5.0);
  float tipFade = 1.0 - smoothstep(0.93, 1.0, vAlong);
  float a;
  vec3 col;
  if (uCore > 0.5) {
    a = pow(facing, 2.2) * (0.75 + 0.35 * flow);
    col = mix(uColor, uColor2, pow(facing, 3.0));
  } else {
    a = pow(facing, 1.4) * (0.22 + 0.5 * flow * flow + 0.6 * streak);
    col = mix(uColor, uColor2, streak * 0.6);
  }
  gl_FragColor = vec4(col * uIntensity, a * tipFade * uAlpha);
  ${OUTPUT}
}`;

const FLARE_VERT = /* glsl */`uniform float uSize; varying vec2 vP;
void main(){ vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * uSize; vP = position.xy; gl_Position = projectionMatrix * mv; }`;
const FLARE_FRAG = /* glsl */`
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uAlpha; uniform float uTime;
varying vec2 vP;
void main(){
  float d = length(vP), fall = max(0.0, 1.0 - d);
  float ang = atan(vP.y, vP.x);
  float rays = pow(abs(sin(ang * 4.0 + uTime * 2.3)), 24.0) * 0.5 + pow(abs(sin(ang * 7.0 - uTime * 3.1)), 40.0) * 0.4;
  float a = (pow(fall, 2.6) + rays * fall * fall) * uAlpha;
  gl_FragColor = vec4(mix(uColor, uColor2, pow(fall, 3.0)) * uIntensity, a);
  ${OUTPUT}
}`;

const DIRS = { forward: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0), down: new THREE.Vector3(0, -1, 0) };
const Y = new THREE.Vector3(0, 1, 0);

function mat(vert, frag, extra = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag,
    uniforms: { uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() }, uIntensity: { value: 1 }, uAlpha: { value: 1 }, uTime: { value: 0 }, ...extra },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}
const tubeUniforms = core => ({ uLen: { value: 1 }, uSpeed: { value: 1 }, uWobble: { value: 0 }, uPulse: { value: 0 }, uRadius: { value: 1 }, uCore: { value: core ? 1 : 0 } });

export class BeamLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.root = new THREE.Group();
    this.root.name = 'beam:' + layer.id;
    this.pivot = new THREE.Group();
    this.root.add(this.pivot);
    this.core = new THREE.Mesh(tube, mat(TUBE_VERT, TUBE_FRAG, tubeUniforms(true)));
    this.glow = new THREE.Mesh(tube, mat(TUBE_VERT, TUBE_FRAG, tubeUniforms(false)));
    this.pivot.add(this.glow, this.core);
    this.flare = new THREE.Mesh(plane, mat(FLARE_VERT, FLARE_FRAG, { uSize: { value: 1 } }));
    this.tip = new THREE.Mesh(plane, mat(FLARE_VERT, FLARE_FRAG, { uSize: { value: 1 } }));
    this.root.add(this.flare, this.tip);
    for (const m of [this.core, this.glow, this.flare, this.tip]) m.frustumCulled = false;
    this.glow.renderOrder = 10; this.core.renderOrder = 11; this.flare.renderOrder = 12; this.tip.renderOrder = 12;
    this.dir = new THREE.Vector3();
  }

  render(t) {
    const L = this.layer, p = L.params;
    const env = envelope(t, L.start, L.end, 0, p.fadeOut);
    this.root.visible = env > 0.001;
    if (!this.root.visible) return;
    const pos = this.updateAnchor();
    this.root.position.set(pos[0], pos[1], pos[2]);
    const local = t - L.start;
    const grow = p.growTime > 0 ? Math.min(1, local / p.growTime) : 1;
    const ease = 1 - Math.pow(1 - grow, 3);
    const len = Math.max(0.01, p.length * ease);
    // ao sair, o feixe afina em vez de só apagar
    const thin = 0.25 + 0.75 * env;
    const width = p.width * thin;
    this.dir.copy(DIRS[p.direction] || DIRS.forward);
    this.pivot.quaternion.setFromUnitVectors(Y, this.dir);

    const setTube = (m, radius, alpha) => {
      const u = m.material.uniforms;
      m.scale.set(radius, len, radius);
      u.uColor.value.set(p.color); u.uColor2.value.set(p.color2);
      u.uIntensity.value = p.intensity; u.uAlpha.value = alpha * p.opacity * Math.min(1, env * 1.5); u.uTime.value = t;
      u.uLen.value = len; u.uSpeed.value = p.speed; u.uWobble.value = p.wobble; u.uPulse.value = p.pulse; u.uRadius.value = radius;
    };
    setTube(this.core, width * 0.55, 1);
    setTube(this.glow, width * 1.45, 0.7);

    const flicker = 1 + p.wobble * 0.25 * Math.sin(t * 41.0) * Math.sin(t * 17.3);
    const setFlare = (m, size, alpha) => {
      m.visible = size > 0.001;
      const u = m.material.uniforms;
      u.uSize.value = size * flicker;
      u.uColor.value.set(p.color); u.uColor2.value.set(p.color2);
      u.uIntensity.value = p.intensity; u.uAlpha.value = alpha * p.opacity * env; u.uTime.value = t;
    };
    setFlare(this.flare, p.width * 3.2 * p.flare * (0.6 + 0.4 * thin), 1);
    this.tip.position.copy(this.dir).multiplyScalar(len);
    setFlare(this.tip, p.width * 3 * p.tip * (0.5 + 0.5 * ease), grow < 1 ? 0.7 : 1);
  }

  dispose() {
    for (const m of [this.core, this.glow, this.flare, this.tip]) m.material.dispose();
  }
}
