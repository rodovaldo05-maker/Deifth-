// Cristais de gelo: instâncias facetadas que crescem do chão com atraso
// escalonado e derretem no fim da camada. Sem estado: função do tempo.

import * as THREE from 'three';
import { BaseLayer } from './common.js';
import { GroundRing } from '../ground-ring.js';
import { OUTPUT } from '../glsl.js';
import { createRng, hashSeed } from '../rng.js';

let crystalGeometry = null;
function getCrystalGeometry() {
  if (!crystalGeometry) {
    const prof = [[0, 0], [0.42, 0.03], [0.5, 0.16], [0.42, 0.76], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y));
    crystalGeometry = new THREE.LatheGeometry(prof, 6);
  }
  return crystalGeometry; // compartilhada
}

const VERT = /* glsl */`
varying vec3 vV; varying float vH;
void main(){
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  #endif
  vec4 mv = modelViewMatrix * p;
  vV = mv.xyz; vH = position.y;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
uniform vec3 uColor; uniform vec3 uEdge; uniform float uIntensity; uniform float uOpacity;
varying vec3 vV; varying float vH;
void main(){
  vec3 N = normalize(cross(dFdx(vV), dFdy(vV)));
  vec3 V = normalize(-vV);
  float fres = pow(1.0 - abs(dot(N, V)), 2.2);
  float facet = 0.5 + 0.5 * dot(N, normalize(vec3(0.35, 0.8, 0.45)));
  float spec = pow(max(0.0, dot(reflect(-V, N), normalize(vec3(0.3, 0.9, 0.3)))), 24.0);
  vec3 col = mix(uColor * 0.28, uColor, facet);
  col += uEdge * (fres * 1.1 + spec * 1.5);
  col += uColor * 0.35 * (1.0 - vH);           // brilho interno perto da base
  float a = uOpacity * (0.5 + 0.5 * fres + spec);
  gl_FragColor = vec4(col * uIntensity, clamp(a, 0.0, 1.0));
  ${OUTPUT}
}`;

const easeOutBack = x => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

export class CrystalsLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.root = new THREE.Group();
    this.root.name = 'crystals:' + layer.id;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uColor: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }, uIntensity: { value: 1 }, uOpacity: { value: 1 } },
      transparent: true, depthWrite: true,
    });
    this.mesh = null;
    this.ring = new GroundRing();
    this.root.add(this.ring.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
    this.yq = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0); this.pv = new THREE.Vector3();
    this.key = '';
    this.setLayer(layer);
  }

  setLayer(layer) {
    super.setLayer(layer);
    const p = layer.params;
    const key = [p.mode, p.count, p.radius, p.tilt, this.ctx.seed(), layer.id].join('|');
    if (key !== this.key) { this.key = key; this.rebuild(); }
  }

  rebuild() {
    const L = this.layer, p = L.params, n = Math.round(p.count);
    if (this.mesh) { this.root.remove(this.mesh); this.mesh.dispose(); }
    this.mesh = new THREE.InstancedMesh(getCrystalGeometry(), this.material, n);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.root.add(this.mesh);
    const rng = createRng(hashSeed(this.ctx.seed(), L.id, 'cristais'));
    this.items = [];
    for (let i = 0; i < n; i++) {
      let x, z, ang;
      if (p.mode === 'cluster') {
        ang = rng() * Math.PI * 2;
        const r = p.radius * Math.sqrt(rng());
        x = Math.cos(ang) * r; z = Math.sin(ang) * r;
      } else {
        ang = (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2);
        const r = p.mode === 'burst' ? p.radius * rng.range(0, 0.25) : p.radius * rng.range(0.85, 1.12);
        x = Math.cos(ang) * r; z = Math.sin(ang) * r;
      }
      const outward = p.mode === 'burst' ? p.tilt * 1.6 + rng.range(0.2, 0.5) : p.tilt * rng.range(0.4, 1.2);
      this.items.push({
        x, z,
        yaw: rng() * Math.PI,
        // inclina para fora (no anel) ou em direção aleatória (aglomerado)
        dir: p.mode === 'cluster' ? rng() * Math.PI * 2 : ang,
        tilt: Math.min(1.45, outward),
        h: rng.range(0.45, 1),
        w: rng.range(0.75, 1.25),
        delay: rng(),
      });
    }
    // mais altos primeiro no aglomerado (centro), menores na borda
    if (p.mode === 'cluster') this.items.forEach(it => { it.h *= 1 - 0.5 * Math.hypot(it.x, it.z) / Math.max(1e-3, p.radius); });
  }

  render(t) {
    const L = this.layer, p = L.params;
    const active = t >= L.start && t < L.end;
    this.root.visible = active;
    if (!active) return;
    const pos = this.updateAnchor();
    this.root.position.set(pos[0], pos[1], pos[2]);
    const tau = t - L.start;
    const melt = p.fadeOut > 0 ? Math.min(1, Math.max(0, (L.end - t) / p.fadeOut)) : 1;
    let grown = 0;
    this.items.forEach((it, i) => {
      const k = Math.min(1, Math.max(0, (tau - it.delay * p.stagger) / p.growTime));
      const s = k <= 0 ? 0 : easeOutBack(k);
      grown += k;
      const H = p.height * it.h * s * (0.25 + 0.75 * melt);
      const W = p.height * it.h * p.thickness * it.w * Math.max(0.001, s) * (0.6 + 0.4 * melt);
      // inclinação na direção dir: gira em torno do eixo perpendicular
      const ax = this.v.set(Math.sin(it.dir), 0, -Math.cos(it.dir));
      this.q.setFromAxisAngle(ax, it.tilt);
      this.q.multiply(this.yq.setFromAxisAngle(this.up, it.yaw));
      this.s.set(Math.max(1e-4, W), Math.max(1e-4, H), Math.max(1e-4, W));
      this.m.compose(this.pv.set(it.x, -0.03 - (1 - melt) * 0.1, it.z), this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    const u = this.material.uniforms;
    u.uColor.value.set(p.color); u.uEdge.value.set(p.color2);
    u.uIntensity.value = p.intensity; u.uOpacity.value = p.opacity * (0.3 + 0.7 * melt);
    this.ring.mesh.visible = !!p.ring;
    if (p.ring) {
      const k = grown / Math.max(1, this.items.length);
      this.ring.set(Math.max(0.3, p.radius * 1.25) * (0.3 + 0.7 * k), p.color, p.color2, p.intensity * 0.7, p.opacity * melt * Math.min(1, k * 2), t * 0.3, 7);
      this.ring.material.uniforms.uCrackle.value = 0;
    }
  }

  dispose() {
    if (this.mesh) this.mesh.dispose();
    this.material.dispose();
    this.ring.dispose();
  }
}
