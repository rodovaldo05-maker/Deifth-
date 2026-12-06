// Materiais dos personagens + chamas estilizadas (geometria facetada animada no shader).
import * as THREE from 'three';
import { v3, tube, rng, lerp } from './kit.js';

export const PAL = {
  armor: 0x1b1f34, armorMid: 0x272d4a, armorEdge: 0x414a6e, armorSpike: 0x161a2e,
  cyan: 0x27d4ff, red: 0xd0112e,
  skinHuman: 0xa2623b, skinHumanDark: 0x7a4529,
  skinBlue: 0x3d5fd4, skinViolet: 0x4b3cae, skinNavy: 0x232a72,
  hair: 0x141a35, cloth: 0x1c2140, boot: 0x1b1f33, sole: 0x10121c,
  silver: 0xaab4c9, teeth: 0xf2f4ff, mouth: 0x2a0710,
  beastTop: 0x5c9ae6, beastMid: 0x3a6fd2, beastLow: 0x2740a0, beastLeg: 0x171d55, beastSpike: 0x1a1c47,
  flameCore: 0x30e6ff, flameMid: 0x00c4ff, flameTip: 0x1050ff,
};

/** chama: emissão por cor de vértice + tremulação no vertex shader (atributo aFlame = altura, semente, amplitude) */
export function flameMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x303030, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 1.25, roughness: 0.7, metalness: 0, flatShading: true });
  const uniforms = { uTime: { value: 0 } };
  m.userData.uniforms = uniforms;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = 'attribute vec3 aFlame;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        float ft = aFlame.x, fs = aFlame.y * 6.2831, fa = aFlame.z;
        float k = ft * ft;
        vec3 w = vec3(sin(uTime * 6.3 + fs + position.y * 7.0), 0.55 * sin(uTime * 9.7 + fs * 1.7), cos(uTime * 5.1 + fs * 1.3 + position.x * 6.0));
        w += 0.35 * vec3(sin(uTime * 13.0 + fs * 2.3), sin(uTime * 15.0 + fs), cos(uTime * 12.0 + fs * 0.7));
        transformed += w * fa * k;
      }`);
    sh.fragmentShader = 'uniform float uTime;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance *= vColor.rgb * (0.92 + 0.1 * sin(uTime * 17.0 + gl_FragCoord.y * 0.05));`);
  };
  m.customProgramCacheKey = () => 'flame-v1';
  return m;
}

export function makeMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, ...o });
  const glow = (color, emissive, i) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: i, roughness: 0.35, metalness: 0.1, flatShading: true });
  const m = {
    armor: std({ metalness: 0.62, roughness: 0.36, envMapIntensity: 1.1 }),
    metal: std({ metalness: 0.95, roughness: 0.22 }),
    skin: std({ metalness: 0, roughness: 0.66 }),
    cloth: std({ metalness: 0.05, roughness: 0.85 }),
    hair: std({ metalness: 0.15, roughness: 0.5 }),
    bone: std({ metalness: 0.05, roughness: 0.35 }),
    glowC: glow(0x0c3346, 0x1fd2ff, 1.45),
    glowR: glow(0x3a050e, 0xff1435, 1.25),
    eye: glow(0xe8ffff, 0x7ef6ff, 3.2),
    flame: flameMaterial(),
  };
  for (const [k, v] of Object.entries(m)) v.name = k;
  return m;
}

const cCore = new THREE.Color(PAL.flameCore), cMid = new THREE.Color(PAL.flameMid), cTip = new THREE.Color(PAL.flameTip);
const _col = new THREE.Color();
/** cor da chama pela altura (aFlame.x): núcleo claro → ciano → azul nas pontas */
export const flameColor = (p, i, geo) => {
  const t = geo.attributes.aFlame.getX(i);
  return t < 0.4 ? _col.copy(cCore).lerp(cMid, t / 0.4) : _col.copy(cMid).lerp(cTip, Math.min(1, (t - 0.4) / 0.6));
};

/**
 * Labareda facetada: lâmina torcida que afina até a ponta, curvada pelo "vento" (wind), com
 * pontas secundárias. Retorna geometria com atributo aFlame.
 */
export function flameTongue(base, dir, len, width, seed, { wind = v3(0, 0, -1), sub = 2, thick = 0.38, amp = 0.05, n = 4, twist = 0.6 } = {}) {
  const rand = rng(seed);
  const parts = [];
  const make = (b, d, L, W, depth) => {
    const D = d.clone().normalize();
    const segs = 6, path = [], radii = [];
    const side = v3().crossVectors(D, wind).normalize(); if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    const wig = (rand() - 0.5) * 0.5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      path.push(b.clone().addScaledVector(D, L * t).addScaledVector(wind, L * 0.45 * t * t).addScaledVector(side, Math.sin(t * 3.0 + wig * 6) * L * 0.08 * t));
      const r = W * (1 - t) ** 0.85 * (0.75 + 0.5 * Math.sin(t * Math.PI) ** 0.5);
      radii.push([r, r * thick]);
    }
    const res = tube(path, radii, { n, up: side, rot: twist * rand(), cap0: true, cap1: false });
    const g = res.soup.geometry();
    parts.push({ g, b, D, L });
    if (depth > 0) for (let s = 0; s < sub; s++) {
      const t = 0.25 + rand() * 0.4;
      const at = path[Math.round(t * segs)];
      const dd = D.clone().addScaledVector(side, (s % 2 ? 1 : -1) * (0.6 + rand() * 0.6)).addScaledVector(wind, 0.2).normalize();
      make(at, dd, L * (0.35 + rand() * 0.25), W * 0.5, depth - 1);
    }
  };
  make(base, dir, len, width, 1);
  // junta as partes e grava aFlame (altura relativa à labareda principal)
  const P = [], F = [];
  const sd = rand();
  const root = parts[0];
  for (const { g } of parts) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      P.push(x, y, z);
      const t = Math.max(0, Math.min(1, v3(x, y, z).sub(root.b).length() / (root.L * 1.05)));
      F.push(t, sd, amp * lerp(0.6, 1.2, len / 0.4));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('aFlame', new THREE.Float32BufferAttribute(F, 3));
  geo.computeVertexNormals();
  return geo;
}
