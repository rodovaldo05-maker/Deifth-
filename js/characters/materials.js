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
  // paleta de chama do guia V5.1 do Cavalo Demônio: núcleo #B4F7FF, corpo #38E5FF, borda #2473BF
  flameCore: 0xb4f7ff, flameMid: 0x38e5ff, flameTip: 0x2473bf,
};

/** Besta: armadura branca/preta/vermelha, pelagem branca, chifres vermelhos, energia branca e vermelha */
export const PAL_B = {
  white: 0xeceef3, whiteMid: 0xd5d9e1, whiteShade: 0xb9bfcb,
  black: 0x16171c, blackMid: 0x24262e, blackEdge: 0x3a3d48,
  red: 0xc3112b, redDark: 0x7d0a1b, redBright: 0xe8283f,
  skin: 0xcf9572, skinDark: 0xa86e4e,
  hair: 0xe9ebf1, hairShade: 0xc3c8d3,
  fur: 0xf3f3f0, furMid: 0xdfe1e6, furShade: 0xc4c8d1, furDeep: 0xa9aebb,
  ivory: 0xf1e8d2, ivoryDark: 0xcfc2a2, mouth: 0x3a0610, teeth: 0xf6f2e6,
  hornBase: 0x5a0714, horn: 0xb2122a, hornTip: 0xe6505f,
  energyCore: 0xffffff, energyMid: 0xff2c46, energyTip: 0x96001a,
};

/** Tigre Branco (Baihu): pelagem branca com listras pretas, juba dourada/creme, ouro e prata celestiais */
export const PAL_T = {
  white: 0xf4f3ee, whiteMid: 0xe2e1dc, whiteShade: 0xc9c9c6, whiteDeep: 0xadaeb0,
  stripe: 0x1b1c24, stripeMid: 0x2a2c36,
  gold: 0xd7b650, goldDeep: 0x9c7a26, goldLight: 0xf2dc8c, cream: 0xf1e6c4, creamDeep: 0xd9c690,
  silver: 0xc6d0df, silverDeep: 0x8d97a8,
  skin: 0xc98a5e, skinDark: 0xa36a45, face: 0xe2b48f, faceDark: 0xc49270,
  hair: 0xeeeeec, hairShade: 0xc8cad0,
  mouth: 0x4a1418, tongue: 0xa8454a, teeth: 0xf6f2e6, nose: 0xc98a86, earIn: 0xb98478,
  boot: 0x1d1e25, sole: 0x0e0f13,
  energyCore: 0xfff8d6, energyMid: 0xf5f5f0, energyTip: 0xd7b650,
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

/**
 * Materiais por tema. 'cavalo': frisos ciano e chamas azuis. 'besta': brilho branco, gemas e olhos
 * vermelhos, energia branca e vermelha (não é fogo: usa a mesma geometria de labareda com outra paleta).
 */
export function makeMaterials(theme = 'cavalo') {
  if (theme === 'tigre') return tigreMaterials();
  if (NOVOS_GLOW[theme]) return novosMaterials(theme);
  const B = theme === 'besta';
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, ...o });
  const glow = (color, emissive, i) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: i, roughness: 0.35, metalness: 0.1, flatShading: true });
  const m = {
    armor: std(B ? { metalness: 0.5, roughness: 0.38, envMapIntensity: 1.1 } : { metalness: 0.62, roughness: 0.36, envMapIntensity: 1.1 }),
    paint: std({ metalness: 0.18, roughness: 0.3, envMapIntensity: 1.0 }), // esmalte (placas brancas e vermelhas)
    metal: std({ metalness: 0.95, roughness: 0.22 }),
    skin: std({ metalness: 0, roughness: 0.66 }),
    fur: std({ metalness: 0, roughness: 0.8 }),
    cloth: std({ metalness: 0.05, roughness: 0.85 }),
    hair: std({ metalness: 0.15, roughness: 0.5 }),
    bone: std({ metalness: 0.05, roughness: 0.35 }),
    glowC: B ? glow(0x3b3033, 0xfff0f2, 1.05) : glow(0x0c3346, 0x1fd2ff, 1.45),
    glowR: B ? glow(0x45050e, 0xff102e, 1.55) : glow(0x3a050e, 0xff1435, 1.25),
    eye: B ? glow(0xfff1c4, 0xff5a14, 3.4) : glow(0xe8ffff, 0x7ef6ff, 3.2),
    iris: B ? glow(0x5a0812, 0xff1c34, 0.95) : glow(0x0c3a4e, 0x2ad8ff, 1.0), // íris (olho de esclera branca)
    flame: flameMaterial(),
  };
  Object.defineProperty(m, 'theme', { value: theme, enumerable: false });
  for (const [k, v] of Object.entries(m)) v.name = k;
  return m;
}

/** Tigre Branco: brilho dourado (selos), olhos laranja-dourados, metal dourado/prateado polido */
function tigreMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, ...o });
  const glow = (color, emissive, i) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: i, roughness: 0.35, metalness: 0.1, flatShading: true });
  const m = {
    armor: std({ metalness: 0.35, roughness: 0.45, envMapIntensity: 1.0 }),
    paint: std({ metalness: 0.08, roughness: 0.42, envMapIntensity: 0.9 }),
    metal: std({ metalness: 0.6, roughness: 0.3, envMapIntensity: 1.5 }),
    skin: std({ metalness: 0, roughness: 0.66 }),
    fur: std({ metalness: 0, roughness: 0.78 }),
    cloth: std({ metalness: 0.03, roughness: 0.82 }),
    hair: std({ metalness: 0.1, roughness: 0.55 }),
    bone: std({ metalness: 0.05, roughness: 0.35 }),
    glowC: glow(0x3a3220, 0xffe7a0, 1.2),
    glowR: glow(0x4a2a08, 0xffa424, 1.5),
    eye: glow(0xfff1c4, 0xffc040, 3.2),
    iris: glow(0x6a4a0c, 0xf2aa14, 0.55), // íris âmbar-dourada
    flame: flameMaterial(),
  };
  Object.defineProperty(m, 'theme', { value: 'tigre', enumerable: false });
  for (const [k, v] of Object.entries(m)) v.name = k;
  return m;
}

/** brilhos dos cinco frutos do guia V5.1: [cor, emissão, intensidade] de frisos/veias (glowC), núcleo
 *  quente (glowR), olhos e íris; metal: polimento dos adornos (ouro dos dragões, gelo do Yete, ouro e
 *  madeira do Guardião) */
const NOVOS_GLOW = {
  yete: { glowC: [0x0c3346, 0x7fe8ff, 1.4], glowR: [0x0a1a40, 0x2a7bff, 1.2], eye: [0xe8ffff, 0x7ef6ff, 3.0], iris: [0x0c3a4e, 0x5ad8ff, 0.9], metal: [0.55, 0.3], armor: [0.2, 0.55] },
  oriental: { glowC: [0x3a2a08, 0xffc840, 1.3], glowR: [0x45050e, 0xff3a20, 1.4], eye: [0xfff1c4, 0xffb020, 3.2], iris: [0x6a3a08, 0xffa018, 0.7], metal: [0.85, 0.26], armor: [0.3, 0.45] },
  ocidental: { glowC: [0x3a2a08, 0xffb020, 1.4], glowR: [0x401004, 0xff6a10, 1.5], eye: [0xfff1c4, 0xffa020, 3.4], iris: [0x6a3a08, 0xff9a18, 0.7], metal: [0.85, 0.28], armor: [0.3, 0.42] },
  fenix: { glowC: [0x0c2a52, 0x48b8ff, 1.4], glowR: [0x4a2008, 0xff9a20, 1.5], eye: [0xfff1c4, 0xffa030, 3.2], iris: [0x6a3a08, 0xffb030, 0.7], metal: [0.8, 0.28], armor: [0.3, 0.45] },
  guardiao: { glowC: [0x0a3a10, 0x3cff5a, 1.4], glowR: [0x4a3a08, 0xffd040, 1.0], eye: [0xeaffe0, 0x50ff70, 3.2], iris: [0x0c4a14, 0x3cff6a, 0.8], metal: [0.75, 0.3], armor: [0.1, 0.6] },
};
function novosMaterials(theme) {
  const G = NOVOS_GLOW[theme];
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, ...o });
  const glow = ([color, emissive, i]) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: i, roughness: 0.35, metalness: 0.1, flatShading: true });
  const m = {
    armor: std({ metalness: G.armor[0], roughness: G.armor[1], envMapIntensity: 1.0 }),
    paint: std({ metalness: 0.1, roughness: 0.4, envMapIntensity: 0.9 }),
    metal: std({ metalness: G.metal[0], roughness: G.metal[1], envMapIntensity: 1.4 }),
    skin: std({ metalness: 0, roughness: 0.66 }),
    fur: std({ metalness: 0, roughness: 0.8 }),
    cloth: std({ metalness: 0.04, roughness: 0.84 }),
    hair: std({ metalness: 0.12, roughness: 0.52 }),
    bone: std({ metalness: 0.05, roughness: 0.4 }),
    glowC: glow(G.glowC), glowR: glow(G.glowR), eye: glow(G.eye), iris: glow(G.iris),
    flame: flameMaterial(),
  };
  Object.defineProperty(m, 'theme', { value: theme, enumerable: false });
  for (const [k, v] of Object.entries(m)) v.name = k;
  return m;
}

/** cor da chama pela altura (aFlame.x): núcleo claro → corpo → borda nas pontas */
export function flameColorOf(core, mid, tip) {
  const cCore = new THREE.Color(core), cMid = new THREE.Color(mid), cTip = new THREE.Color(tip), col = new THREE.Color();
  const fn = (p, i, geo) => {
    const t = geo.attributes.aFlame.getX(i);
    return t < 0.4 ? col.copy(cCore).lerp(cMid, t / 0.4) : col.copy(cMid).lerp(cTip, Math.min(1, (t - 0.4) / 0.6));
  };
  fn.at = (t) => fn(null, 0, { attributes: { aFlame: { getX: () => t } } });
  return fn;
}
export const flameColor = flameColorOf(PAL.flameCore, PAL.flameMid, PAL.flameTip);
export const energyColor = flameColorOf(PAL_B.energyCore, PAL_B.energyMid, PAL_B.energyTip);
export const energyColorT = flameColorOf(PAL_T.energyCore, PAL_T.energyMid, PAL_T.energyTip);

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
