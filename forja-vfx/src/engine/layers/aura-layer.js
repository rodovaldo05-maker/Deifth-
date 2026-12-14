// Aura Engine: cascas de chama estilizada em volta do corpo + anel no chão.
// Sem estado: tudo é função do tempo (uniform uTime), então scrub é exato.

import * as THREE from 'three';
import { BaseLayer, envelope } from './common.js';
import { SNOISE3, OUTPUT } from '../glsl.js';
import { GroundRing } from '../ground-ring.js';
import { hashSeed } from '../rng.js';

let shellGeometry = null;
function getShellGeometry() {
  if (!shellGeometry) {
    shellGeometry = new THREE.CylinderGeometry(1, 1, 1, 56, 28, true);
    shellGeometry.translate(0, 0.5, 0);
  }
  return shellGeometry; // compartilhada entre todas as auras
}

const VERT = /* glsl */`
${SNOISE3}
uniform float uRadius; uniform float uHeight; uniform float uTime; uniform float uSpeed; uniform float uSeed; uniform float uScale;
varying float vH; varying vec2 vDir; varying vec3 vN; varying vec3 vV;
void main(){
  float h = position.y;
  vec2 dir = normalize(position.xz);
  float taper = mix(1.0, 0.42, pow(h, 1.25)) * uScale;
  float n = snoise(vec3(dir * 1.4, h * 2.2 - uTime * uSpeed * 0.9 + uSeed));
  float r = uRadius * taper * (1.0 + n * 0.16 * h);
  vec3 p = vec3(dir.x * r, h * uHeight, dir.y * r);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vH = h; vDir = dir;
  vN = normalize(normalMatrix * vec3(dir.x, 0.35, dir.y));
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
${SNOISE3}
uniform vec3 uColor; uniform vec3 uCore;
uniform float uIntensity; uniform float uOpacity; uniform float uTime; uniform float uSpeed;
uniform float uSeed; uniform float uTurb; uniform float uTongues; uniform float uHeight;
varying float vH; varying vec2 vDir; varying vec3 vN; varying vec3 vV;
void main(){
  float y = vH * uHeight;
  float n = fbm3(vec3(vDir * uTurb * 0.45, y * uTurb * 0.55 - uTime * uSpeed * 1.6) + uSeed);
  float f = n * 0.5 + 0.5;
  float edge = f + 0.62 - vH * 1.15;
  float mask = smoothstep(0.0, mix(0.7, 0.1, uTongues), edge);
  float streak = pow(abs(snoise(vec3(vDir * 5.0, y * 0.5 - uTime * uSpeed * 2.4 + uSeed * 2.0))), 6.0);
  float fres = pow(1.0 - abs(dot(vN, vV)), 1.5);
  float body = mix(0.18, 1.0, fres);
  float bottom = smoothstep(0.0, 0.07, vH);
  float a = (mask * body + streak * 0.6 * (1.0 - vH)) * bottom;
  float core = smoothstep(0.35, 0.95, edge);
  vec3 col = mix(uColor, uCore, core * 0.75);
  gl_FragColor = vec4(col * uIntensity, a * uOpacity);
  ${OUTPUT}
}`;

export class AuraLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.root = new THREE.Group();
    this.root.name = 'aura:' + layer.id;
    this.shells = [];
    for (let i = 0; i < 3; i++) {
      const material = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          uColor: { value: new THREE.Color() }, uCore: { value: new THREE.Color() },
          uIntensity: { value: 1 }, uOpacity: { value: 1 }, uTime: { value: 0 }, uSpeed: { value: 1 },
          uSeed: { value: 0 }, uTurb: { value: 2.6 }, uTongues: { value: 0.5 },
          uRadius: { value: 0.7 }, uHeight: { value: 2 }, uScale: { value: 1 },
        },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(getShellGeometry(), material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2 + i;
      this.root.add(mesh);
      this.shells.push(mesh);
    }
    this.ring = new GroundRing();
    this.root.add(this.ring.mesh);
  }

  render(t) {
    const L = this.layer, p = L.params;
    const env = envelope(t, L.start, L.end, p.fadeIn, p.fadeOut);
    this.root.visible = env > 0.001;
    if (!this.root.visible) return;
    const pos = this.updateAnchor();
    this.root.position.set(pos[0], pos[1], pos[2]);
    const seedBase = (hashSeed(this.ctx.seed(), L.id) % 997) * 0.173;
    const pulse = 1 + p.pulse * Math.sin(t * Math.PI * 2 * 1.4) * 0.6 + p.pulse * 0.25 * Math.sin(t * 17.3);
    const shells = Math.round(p.shells);
    this.shells.forEach((mesh, i) => {
      mesh.visible = i < shells;
      if (!mesh.visible) return;
      const u = mesh.material.uniforms;
      u.uColor.value.set(p.color);
      u.uCore.value.set(p.color2);
      u.uIntensity.value = p.intensity * pulse * (i === 0 ? 1 : 1.25);
      u.uOpacity.value = p.opacity * env * (i === 0 ? 0.85 : 0.7 - i * 0.12);
      u.uTime.value = t;
      u.uSpeed.value = p.speed * (1 + i * 0.4);
      u.uSeed.value = seedBase + i * 7.31;
      u.uTurb.value = p.turbulence * (1 + i * 0.35);
      u.uTongues.value = p.tongues;
      u.uRadius.value = p.size;
      u.uHeight.value = p.height * (1 - i * 0.12);
      u.uScale.value = 1 - i * 0.2;
    });
    this.ring.mesh.visible = !!p.ring;
    if (p.ring) this.ring.set(p.ringSize, p.color, p.color2, p.intensity * pulse, p.opacity * env, t, seedBase);
  }

  dispose() {
    for (const m of this.shells) m.material.dispose();
    this.ring.dispose();
  }
}
