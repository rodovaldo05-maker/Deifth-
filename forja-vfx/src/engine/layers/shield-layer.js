// Escudo: esfera ou cúpula de hexágonos com borda brilhante (fresnel),
// cintilação por célula, ondas de impacto vindas de direções sorteadas
// pela semente e dissolução célula a célula no fim. Sem estado.

import * as THREE from 'three';
import { BaseLayer } from './common.js';
import { OUTPUT } from '../glsl.js';
import { createRng, hashSeed } from '../rng.js';

const sphereGeo = new THREE.SphereGeometry(1, 64, 40);
const domeGeo = new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2);
const MAX_HITS = 4;

const VERT = /* glsl */`
varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){
  vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uAlpha; uniform float uTime;
uniform float uCells; uniform float uFresnel; uniform float uShimmer; uniform float uDissolve;
uniform vec4 uHits[${MAX_HITS}]; uniform float uHitAge[${MAX_HITS}];
varying vec3 vP; varying vec3 vN; varying vec3 vV;

float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// distância à borda do hexágono e id da célula
vec3 hexCell(vec2 uv){
  const vec2 r = vec2(1.0, 1.7320508);
  vec2 h = r * 0.5;
  vec2 a = mod(uv, r) - h;
  vec2 b = mod(uv - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  vec2 q = abs(gv);
  float d = max(dot(q, normalize(r)), q.x);
  return vec3(d, hash12(floor((uv - gv) * 10.0 + 0.5)), 0.0);
}
void main(){
  vec3 n = normalize(vP);
  // projeção triplanar: hexágonos sem costura forte em qualquer direção
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z);
  vec3 hx = hexCell(vP.yz * uCells), hy = hexCell(vP.xz * uCells), hz = hexCell(vP.xy * uCells);
  float d = hx.x * w.x + hy.x * w.y + hz.x * w.z;
  float id = w.x > w.y && w.x > w.z ? hx.y : (w.y > w.z ? hy.y : hz.y);
  float line = smoothstep(0.38, 0.5, d);

  float facing = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - facing, 2.5) * uFresnel;
  float twinkle = uShimmer * pow(0.5 + 0.5 * sin(uTime * (2.0 + id * 5.0) + id * 40.0), 6.0);

  // ondas de impacto: distância angular até o ponto atingido
  float wave = 0.0, flash = 0.0;
  for (int i = 0; i < ${MAX_HITS}; i++) {
    float age = uHitAge[i];
    if (age < 0.0 || age > 1.2) continue;
    float ang = acos(clamp(dot(n, uHits[i].xyz), -1.0, 1.0));
    float front = age * 2.4;
    float fade = 1.0 - age / 1.2;
    wave += exp(-pow((ang - front) * 7.0, 2.0)) * fade * fade;
    flash += exp(-ang * ang * 30.0) * max(0.0, 1.0 - age * 4.0);
  }

  // dissolução por células: cada hexágono some num instante diferente
  float keep = smoothstep(id - 0.08, id + 0.08, uDissolve * 1.16 - 0.08);
  float a = (0.05 + line * 0.55 + rim + twinkle * (0.15 + line * 0.4) + wave * (0.25 + line) + flash) * keep;
  a *= gl_FrontFacing ? 1.0 : 0.45;
  vec3 col = mix(uColor, uColor2, clamp(wave * 0.8 + flash + rim * 0.4, 0.0, 1.0));
  gl_FragColor = vec4(col * uIntensity, a * uAlpha);
  ${OUTPUT}
}`;

export class ShieldLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.root = new THREE.Group();
    this.root.name = 'shield:' + layer.id;
    this.hits = Array.from({ length: MAX_HITS }, () => new THREE.Vector4());
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() }, uIntensity: { value: 1 }, uAlpha: { value: 1 }, uTime: { value: 0 },
        uCells: { value: 9 }, uFresnel: { value: 0.7 }, uShimmer: { value: 0.4 }, uDissolve: { value: 1 },
        uHits: { value: this.hits }, uHitAge: { value: new Float32Array(MAX_HITS).fill(-1) },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(sphereGeo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 13;
    this.root.add(this.mesh);
  }

  render(t) {
    const L = this.layer, p = L.params;
    if (t < L.start || t >= L.end) { this.root.visible = false; return; }
    this.root.visible = true;
    const pos = this.updateAnchor();
    this.root.position.set(pos[0], pos[1], pos[2]);
    this.mesh.geometry = p.shape === 'dome' ? domeGeo : sphereGeo;

    const local = t - L.start;
    const g = p.growTime > 0 ? Math.min(1, local / p.growTime) : 1;
    // easeOutBack: passa um pouco do tamanho e assenta
    const c = 1.6, back = 1 + (c + 1) * Math.pow(g - 1, 3) + c * Math.pow(g - 1, 2);
    this.mesh.scale.setScalar(p.radius * Math.max(0.001, back));
    const out = p.fadeOut > 0 ? Math.min(1, (L.end - t) / p.fadeOut) : 1;

    const u = this.material.uniforms;
    u.uColor.value.set(p.color); u.uColor2.value.set(p.color2);
    u.uIntensity.value = p.intensity; u.uAlpha.value = p.opacity * Math.min(1, g * 2) * (1 + (1 - g) * 0.8);
    u.uTime.value = t; u.uCells.value = p.cells; u.uFresnel.value = p.fresnel; u.uShimmer.value = p.shimmer;
    u.uDissolve.value = out;

    // impactos: cada um repete no intervalo, defasado; direção nova a cada ciclo
    const ages = u.uHitAge.value;
    for (let i = 0; i < MAX_HITS; i++) {
      ages[i] = -1;
      if (i >= p.hits) continue;
      const offset = (i / Math.max(1, p.hits)) * p.hitInterval + p.growTime;
      const lt = local - offset;
      if (lt < 0) continue;
      const cycle = Math.floor(lt / p.hitInterval);
      ages[i] = lt - cycle * p.hitInterval;
      const rng = createRng(hashSeed(this.ctx.seed(), L.id, 'impacto', i, cycle));
      // de frente/lados, mais para cima na cúpula
      const az = rng() * Math.PI * 2, el = p.shape === 'dome' ? 0.15 + rng() * 1.1 : rng.signed() * 0.9;
      this.hits[i].set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az), 0);
    }
  }

  dispose() { this.material.dispose(); }
}
