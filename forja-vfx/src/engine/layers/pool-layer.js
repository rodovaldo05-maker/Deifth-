// Poça de magma: disco com relevo que borbulha, placas de crosta escura
// (Voronoi) sobre líquido incandescente, borda irregular. Espalha no início
// e esfria (crosta cobre tudo) no fim. Sem chamas. Sem estado.

import * as THREE from 'three';
import { BaseLayer } from './common.js';
import { SNOISE3, OUTPUT } from '../glsl.js';
import { hashSeed } from '../rng.js';

let discGeometry = null;
function getDisc() {
  if (!discGeometry) {
    discGeometry = new THREE.RingGeometry(0.001, 1, 96, 30);
    discGeometry.rotateX(-Math.PI / 2);
  }
  return discGeometry; // compartilhada
}

const VERT = /* glsl */`
${SNOISE3}
uniform float uRadius; uniform float uSpread; uniform float uHeight; uniform float uBubbles;
uniform float uTime; uniform float uSpeed; uniform float uSeed;
varying vec2 vQ; varying float vR; varying vec3 vV; varying float vBump;
void main(){
  vec2 q = position.xz;
  float r = length(q);
  float th = atan(q.y, q.x);
  float blob = 1.0 + 0.13 * snoise(vec3(cos(th) * 1.4, sin(th) * 1.4, uSeed)) + 0.04 * snoise(vec3(cos(th) * 4.0, sin(th) * 4.0, uSeed + uTime * 0.15));
  vec2 xz = q * uRadius * blob * uSpread;
  float dome = 1.0 - r * r;
  float base = fbm3(vec3(q * 2.5, uTime * 0.2 * uSpeed + uSeed)) * 0.5 + 0.5;
  float bub = pow(max(0.0, snoise(vec3(q * 4.5, uTime * 0.55 * uSpeed + uSeed * 2.0))), 3.0);
  float y = uHeight * uSpread * dome * (0.35 + 0.45 * base + bub * uBubbles * 2.2) + 0.01;
  vec4 mv = modelViewMatrix * vec4(xz.x, y, xz.y, 1.0);
  vQ = q; vR = r; vV = mv.xyz; vBump = bub;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
${SNOISE3}
uniform vec3 uHot; uniform vec3 uHotter; uniform vec3 uCrust;
uniform float uIntensity; uniform float uCrustAmt; uniform float uCells; uniform float uCool;
uniform float uTime; uniform float uSpeed; uniform float uSeed; uniform float uBubbles;
varying vec2 vQ; varying float vR; varying vec3 vV; varying float vBump;
vec2 hash2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
// Voronoi: x = distância à borda da célula, y = valor aleatório da célula
vec2 voronoi(vec2 x, float t){
  vec2 n = floor(x), f = fract(x);
  float md = 8.0, md2 = 8.0; vec2 cellId = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = hash2(n + g);
    o = 0.5 + 0.38 * sin(t + 6.2831 * o);
    vec2 r = g + o - f;
    float d = dot(r, r);
    if (d < md) { md2 = md; md = d; cellId = n + g; } else if (d < md2) { md2 = d; }
  }
  return vec2(sqrt(md2) - sqrt(md), hash2(cellId).x);
}
void main(){
  vec2 q = vQ * uCells;
  q += vec2(snoise(vec3(vQ * 1.5, uTime * 0.1 * uSpeed + uSeed)), snoise(vec3(vQ * 1.5 + 5.0, uTime * 0.1 * uSpeed))) * 0.6;
  q += vec2(uTime * uSpeed * 0.12, -uTime * uSpeed * 0.07);
  vec2 v = voronoi(q, uTime * uSpeed * 0.6 + uSeed);
  float edge = v.x;
  float crust = 1.0 - uCrustAmt;
  float plate = smoothstep(crust - 0.12, crust + 0.12, v.y * 0.75 + 0.25 * (snoise(vec3(q * 0.7, uSeed)) * 0.5 + 0.5));
  plate *= smoothstep(0.04, 0.2, edge);
  plate = max(plate, smoothstep(0.78, 1.0, vR) * smoothstep(0.04, 0.12, edge) * 0.9); // borda mais fria
  plate *= 1.0 - vBump * uBubbles * 1.5;                                            // bolhas rompem a crosta
  plate = mix(plate, 1.0, uCool);
  float heat = 1.0 - smoothstep(0.0, 0.22, edge);
  heat = max(heat, 0.25 + 0.3 * snoise(vec3(q * 1.3, uTime * 0.7 * uSpeed)));
  vec3 hot = mix(uHot, uHotter, clamp(heat, 0.0, 1.0)) * uIntensity * (0.45 + 0.55 * heat) * (1.0 - uCool * 0.85);
  vec3 N = normalize(cross(dFdx(vV), dFdy(vV)));
  vec3 V = normalize(-vV);
  float diff = 0.35 + 0.65 * max(0.0, dot(N, normalize(vec3(0.3, 0.9, 0.4))));
  float spec = pow(max(0.0, dot(reflect(-V, N), normalize(vec3(0.2, 0.95, 0.3)))), 30.0) * 0.35;
  vec3 crustCol = uCrust * diff + spec + uHot * 0.18 * (1.0 - smoothstep(0.0, 0.35, edge)) * (1.0 - uCool);
  vec3 col = mix(hot, crustCol, plate);
  float a = 1.0 - smoothstep(0.93, 1.0, vR);
  gl_FragColor = vec4(col, a);
  ${OUTPUT}
}`;

export class PoolLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        uRadius: { value: 1 }, uSpread: { value: 1 }, uHeight: { value: 0.1 }, uBubbles: { value: 0.5 },
        uTime: { value: 0 }, uSpeed: { value: 0.3 }, uSeed: { value: 0 },
        uHot: { value: new THREE.Color() }, uHotter: { value: new THREE.Color() }, uCrust: { value: new THREE.Color() },
        uIntensity: { value: 1 }, uCrustAmt: { value: 0.5 }, uCells: { value: 3 }, uCool: { value: 0 },
      },
      transparent: true, depthWrite: true,
    });
    this.root = new THREE.Mesh(getDisc(), this.material);
    this.root.name = 'pool:' + layer.id;
    this.root.renderOrder = 1;
    this.root.frustumCulled = false;
  }

  render(t) {
    const L = this.layer, p = L.params;
    const active = t >= L.start && t < L.end;
    this.root.visible = active;
    if (!active) return;
    const pos = this.updateAnchor();
    this.root.position.set(pos[0], pos[1], pos[2]);
    const tau = t - L.start;
    const spreadK = p.fadeIn > 0 ? Math.min(1, tau / p.fadeIn) : 1;
    const cool = p.fadeOut > 0 ? 1 - Math.min(1, (L.end - t) / p.fadeOut) : 0;
    const u = this.material.uniforms;
    u.uRadius.value = p.size; u.uSpread.value = 0.15 + 0.85 * (1 - Math.pow(1 - spreadK, 3));
    u.uHeight.value = p.height; u.uBubbles.value = p.bubbles;
    u.uTime.value = t; u.uSpeed.value = p.speed; u.uSeed.value = (hashSeed(this.ctx.seed(), L.id) % 1000) * 0.0137;
    u.uHot.value.set(p.color); u.uHotter.value.set(p.color2); u.uCrust.value.set(p.crustColor);
    u.uIntensity.value = p.intensity; u.uCrustAmt.value = p.crust; u.uCells.value = p.cells; u.uCool.value = cool;
  }

  dispose() { this.material.dispose(); }
}
