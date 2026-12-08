// Faixas voltadas para a câmera (billboard no vertex shader) com largura em
// metros. Base reutilizável para raios agora e para trilhas/rajadas depois.

import * as THREE from 'three';

export const RIBBON_VERT = /* glsl */`
attribute vec3 aTangent;
attribute float aSide;
attribute float aWidth;
attribute float aAlpha;
uniform float uWidthScale;
varying float vSide;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 t = (modelViewMatrix * vec4(aTangent, 0.0)).xyz;
  vec3 s = cross(t, normalize(mv.xyz));
  float l = length(s);
  s = l > 1e-6 ? s / l : vec3(1.0, 0.0, 0.0);
  mv.xyz += s * aSide * aWidth * uWidthScale;
  vSide = aSide;
  vAlpha = aAlpha;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
uniform vec3 uColor;
uniform vec3 uCoreColor;
uniform float uIntensity;
uniform float uOpacity;
uniform float uCore;
varying float vSide;
varying float vAlpha;
void main() {
  float d = abs(vSide);
  float a;
  vec3 col;
  if (uCore > 0.5) {
    a = 1.0 - smoothstep(0.35, 1.0, d);
    col = mix(uColor, uCoreColor, 0.85 * (1.0 - d));
  } else {
    a = pow(1.0 - d, 2.2) * 0.55;
    col = uColor;
  }
  gl_FragColor = vec4(col * uIntensity, a * vAlpha * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function makeRibbonMaterial(core) {
  return new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERT,
    fragmentShader: FRAG,
    uniforms: {
      uWidthScale: { value: 1 },
      uColor: { value: new THREE.Color() },
      uCoreColor: { value: new THREE.Color() },
      uIntensity: { value: 1 },
      uOpacity: { value: 1 },
      uCore: { value: core ? 1 : 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export class RibbonGeometry {
  constructor(capacityPoints) {
    this.geometry = new THREE.BufferGeometry();
    this.allocate(capacityPoints);
  }

  allocate(cap) {
    this.capacity = cap;
    const g = this.geometry;
    this.position = new Float32Array(cap * 2 * 3);
    this.tangent = new Float32Array(cap * 2 * 3);
    this.side = new Float32Array(cap * 2);
    this.width = new Float32Array(cap * 2);
    this.alpha = new Float32Array(cap * 2);
    this.index = new Uint32Array(Math.max(1, (cap - 1) * 6));
    for (let i = 0; i < cap; i++) { this.side[i * 2] = -1; this.side[i * 2 + 1] = 1; }
    const dyn = (arr, size) => new THREE.BufferAttribute(arr, size).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(this.position, 3));
    g.setAttribute('aTangent', dyn(this.tangent, 3));
    g.setAttribute('aSide', new THREE.BufferAttribute(this.side, 1));
    g.setAttribute('aWidth', dyn(this.width, 1));
    g.setAttribute('aAlpha', dyn(this.alpha, 1));
    g.setIndex(dyn(this.index, 1));
    g.setDrawRange(0, 0);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); // evita recálculo e culling incorreto
  }

  ensure(cap) {
    if (cap <= this.capacity) return;
    // troca o buffer: os atributos antigos são liberados pelo dispose do geometry
    this.geometry.dispose();
    this.geometry = new THREE.BufferGeometry();
    this.allocate(Math.ceil(cap * 1.25));
    return true;
  }

  begin() { this.points = 0; this.indices = 0; }

  // pts: array plano xyz; w: largura relativa por ponto; alpha: escalar ou um valor por ponto
  addStrip(pts, w, alpha, widthMul = 1) {
    const n = pts.length / 3;
    if (n < 2 || this.points + n > this.capacity) return;
    const base = this.points;
    for (let i = 0; i < n; i++) {
      const prev = Math.max(0, i - 1), next = Math.min(n - 1, i + 1);
      const tx = pts[next * 3] - pts[prev * 3], ty = pts[next * 3 + 1] - pts[prev * 3 + 1], tz = pts[next * 3 + 2] - pts[prev * 3 + 2];
      const v = (base + i) * 2;
      for (let s = 0; s < 2; s++) {
        const k = (v + s) * 3;
        this.position[k] = pts[i * 3]; this.position[k + 1] = pts[i * 3 + 1]; this.position[k + 2] = pts[i * 3 + 2];
        this.tangent[k] = tx; this.tangent[k + 1] = ty; this.tangent[k + 2] = tz;
        this.width[v + s] = w[i] * widthMul;
        this.alpha[v + s] = typeof alpha === 'number' ? alpha : alpha[i];
      }
      if (i < n - 1) {
        const a = v, b = v + 1, c = v + 2, d = v + 3;
        this.index.set([a, b, c, b, d, c], this.indices);
        this.indices += 6;
      }
    }
    this.points += n;
  }

  end() {
    const g = this.geometry;
    for (const name of ['position', 'aTangent', 'aWidth', 'aAlpha']) g.attributes[name].needsUpdate = true;
    g.index.needsUpdate = true;
    g.setDrawRange(0, this.indices);
  }

  dispose() { this.geometry.dispose(); }
}
