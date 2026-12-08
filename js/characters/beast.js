// FERA: quadrúpede facetado azul, crina de chamas ciano do topo da cabeça até a garupa, espinhos
// escuros com rachaduras vermelhas no peito, pescoço e quadris, patas escuras com veias ciano
// luminosas e garras, boca aberta com fileiras de dentes. Esqueleto de 35 ossos (coluna, pescoço em
// 3 segmentos, mandíbula, orelhas, crina, cauda, 4 patas de 4 segmentos).
import * as THREE from 'three';
import { v3, TAU, Rig, Builder, tube, horn, blob, ribbon, cracks, rng, gauss, adiff, yGradient, lerp } from './kit.js';
import { PAL, makeMaterials, flameTongue, flameColor } from './materials.js';

const SIDES = [[1, 'L'], [-1, 'R']];

export function beastBones() {
  const d = [
    { name: 'root', p: [0, 0, 0], tail: [0, 0, 0.3] },
    { name: 'hips', parent: 'root', p: [0, 1.15, -0.55] },
    { name: 'spine1', parent: 'hips', p: [0, 1.17, -0.25] },
    { name: 'spine2', parent: 'spine1', p: [0, 1.2, 0.05] },
    { name: 'chest', parent: 'spine2', p: [0, 1.22, 0.32], tail: [0, 1.34, 0.5] },
    { name: 'neck1', parent: 'chest', p: [0, 1.34, 0.5] },
    { name: 'neck2', parent: 'neck1', p: [0, 1.62, 0.6] },
    { name: 'neck3', parent: 'neck2', p: [0, 1.88, 0.66] },
    { name: 'head', parent: 'neck3', p: [0, 2.04, 0.69], tail: [0, 2.0, 1.06] },
    { name: 'jaw', parent: 'head', p: [0, 2.0, 0.73], tail: [0, 1.93, 1.02] },
    { name: 'earL', parent: 'head', p: [0.075, 2.15, 0.72], tail: [0.13, 2.33, 0.62] },
    { name: 'earR', parent: 'head', p: [-0.075, 2.15, 0.72], tail: [-0.13, 2.33, 0.62] },
    { name: 'mane1', parent: 'neck2', p: [0, 1.75, 0.5], tail: [0, 2.1, 0.32] },
    { name: 'mane2', parent: 'neck1', p: [0, 1.5, 0.36], tail: [0, 1.9, 0.12] },
    { name: 'mane3', parent: 'spine2', p: [0, 1.42, -0.05], tail: [0, 1.75, -0.3] },
    { name: 'mane4', parent: 'hips', p: [0, 1.38, -0.5], tail: [0, 1.6, -0.75] },
    { name: 'tail1', parent: 'hips', p: [0, 1.18, -0.86] },
    { name: 'tail2', parent: 'tail1', p: [0, 1.08, -1.04] },
    { name: 'tail3', parent: 'tail2', p: [0, 0.97, -1.18], tail: [0, 0.86, -1.3] },
  ];
  for (const [s, S] of SIDES) {
    d.push(
      { name: 'fUpper_' + S, parent: 'chest', p: [s * 0.25, 1.16, 0.4] },
      { name: 'fLower_' + S, parent: 'fUpper_' + S, p: [s * 0.29, 0.74, 0.3] },
      { name: 'fWrist_' + S, parent: 'fLower_' + S, p: [s * 0.31, 0.33, 0.36] },
      { name: 'fPaw_' + S, parent: 'fWrist_' + S, p: [s * 0.32, 0.1, 0.42], tail: [s * 0.325, 0.03, 0.62] },
      { name: 'hThigh_' + S, parent: 'hips', p: [s * 0.24, 1.1, -0.6] },
      { name: 'hShin_' + S, parent: 'hThigh_' + S, p: [s * 0.29, 0.72, -0.42] },
      { name: 'hHock_' + S, parent: 'hShin_' + S, p: [s * 0.31, 0.4, -0.78] },
      { name: 'hPaw_' + S, parent: 'hHock_' + S, p: [s * 0.32, 0.1, -0.7], tail: [s * 0.325, 0.03, -0.5] },
    );
  }
  return d;
}

export function buildBeast(mats = makeMaterials()) {
  const rig = new Rig(beastBones());
  const B = new Builder(rig);
  const rand = rng(1234);
  const bodyCol = yGradient([[0.72, PAL.beastLow], [1.0, PAL.beastMid], [1.3, 0x4c88de], [1.55, PAL.beastTop]]);
  const legCol = yGradient([[0.12, PAL.beastLeg], [0.5, 0x1a2262], [0.8, PAL.beastLow], [1.05, PAL.beastMid], [1.3, 0x4c88de]]);
  const neckCol = yGradient([[1.1, PAL.beastMid], [1.5, 0x4c88de], [1.9, PAL.beastTop], [2.2, 0x66a6ec]]);
  const spikeC = PAL.beastSpike;
  const spike = (sf, u, v, L, r, tilt, skin, k) => {
    const s = sf(u, v);
    const d = s.n.clone().add(tilt);
    B.add(horn(s.p.clone().addScaledVector(s.n, -r * 0.4), d, L, r, { n: 5, segs: 2, jit: 0.004, k, bend: v3(0, 0.01, -0.02) }), 'armor', skin, spikeC, 0.08);
    return s;
  };
  // rachaduras vermelhas irradiando da base do espinho
  const spikeCracks = (sf, u, v, skin, su, sv, n = 3, L = 0.1) => {
    const list = []; for (let i = 0; i < n; i++) list.push([u, v, (i / n) * TAU + rand(), L * (0.7 + 0.6 * rand()), 1, 0.35]);
    B.add(cracks(sf, rand, list, { w: 0.016, h: 0.006, su, sv }), 'glowR', skin, 0xffffff, 0);
  };

  // ---------------- corpo (garupa → peito) ----------------
  const bodyRings = [[-0.98, 1.15, 0.11, 0.11], [-0.88, 1.14, 0.22, 0.21], [-0.72, 1.1, 0.3, 0.27], [-0.52, 1.08, 0.32, 0.29], [-0.3, 1.07, 0.29, 0.265], [-0.05, 1.08, 0.33, 0.285], [0.18, 1.1, 0.38, 0.31], [0.38, 1.1, 0.4, 0.31], [0.55, 1.08, 0.35, 0.27], [0.68, 1.05, 0.24, 0.2], [0.74, 1.03, 0.1, 0.1]];
  const bpath = bodyRings.map(([z, y]) => v3(0, y, z));
  const body = tube(bpath, bodyRings.map((r) => [r[2] * 1.1, r[3] * 1.1]), {
    n: 16, up: v3(0, 1, 0), jit: 0.012, k: 3,
    shape: (t, i) => 1 - (i >= 3 && i <= 5 ? 0.12 * gauss(adiff(t, Math.PI), 0, 0.7) : 0) + (i >= 6 && i <= 8 ? 0.06 * gauss(adiff(t, Math.PI), 0, 0.9) : 0),
  });
  B.add(body, 'skin', { auto: ['tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1'], soft: 0.08 }, bodyCol, 0.07);
  const bu = (side, a) => (side > 0 ? 0.75 : 0.25) + (a || 0); // u no lado (+X = 3π/2, −X = π/2)
  const bv = (z) => { for (let i = 0; i < bodyRings.length - 1; i++) if (z <= bodyRings[i + 1][0]) return (i + (z - bodyRings[i][0]) / (bodyRings[i + 1][0] - bodyRings[i][0])) / (bodyRings.length - 1); return 1; };
  // massas musculares de ombro e coxa
  for (const [s, S] of SIDES) {
    B.add(blob(v3(s * 0.2, 1.02, 0.4), [0.16, 0.3, 0.2], { detail: 2, jit: 0.012, k: 10 + s }), 'skin', { auto: ['chest', 'fUpper_' + S], soft: 0.08 }, bodyCol, 0.07);
    B.add(blob(v3(s * 0.2, 1.02, -0.6), [0.17, 0.28, 0.24], { detail: 2, jit: 0.012, k: 20 + s }), 'skin', { auto: ['hips', 'hThigh_' + S], soft: 0.08 }, bodyCol, 0.07);
  }

  // ---------------- pescoço ----------------
  const npath = [v3(0, 1.2, 0.36), v3(0, 1.42, 0.52), v3(0, 1.66, 0.61), v3(0, 1.88, 0.66), v3(0, 2.02, 0.68)];
  const neck = tube(npath, [[0.36, 0.31], [0.31, 0.27], [0.25, 0.215], [0.2, 0.175], [0.165, 0.15]], {
    n: 14, up: v3(0, 0, 1), jit: 0.01, k: 40, shape: (t, i) => 1 + (i <= 2 ? 0.1 * gauss(adiff(t, 0), 0, 0.6) : 0),
  });
  const neckSkin = { auto: ['chest', 'neck1', 'neck2', 'neck3', 'head'], soft: 0.06 };
  B.add(neck, 'skin', neckSkin, neckCol, 0.07);

  // ---------------- cabeça e mandíbula ----------------
  const hpath = [v3(0, 2.08, 0.58), v3(0, 2.12, 0.7), v3(0, 2.1, 0.84), v3(0, 2.05, 0.98), v3(0, 2.01, 1.09), v3(0, 1.995, 1.13)];
  const skull = tube(hpath, [[0.13, 0.13], [0.16, 0.148], [0.138, 0.124], [0.105, 0.094], [0.078, 0.068], [0.04, 0.038]], {
    n: 12, up: v3(0, 1, 0), jit: 0.005, k: 50, apex1: 0.01,
    // focinho achatado embaixo (linha da boca) e arco das sobrancelhas
    offset: (p, t, i) => { const c = hpath[i]; if (p.y < c.y - 0.035 && i >= 2) p.y = c.y - 0.035 - (p.y - (c.y - 0.035)) * 0.25; },
    shape: (t, i) => 1 + (i === 2 ? 0.12 * (gauss(adiff(t, 0.9), 0, 0.35) + gauss(adiff(t, -0.9), 0, 0.35)) : 0),
  });
  B.add(skull, 'skin', 'head', yGradient([[1.97, 0x3466c6], [2.1, 0x5c9ae6], [2.25, 0x70aeee]]), 0.07);
  const jpath = [v3(0, 1.975, 0.7), v3(0, 1.95, 0.84), v3(0, 1.94, 0.97), v3(0, 1.945, 1.06), v3(0, 1.95, 1.09)];
  const jaw = tube(jpath, [[0.075, 0.105], [0.068, 0.095], [0.056, 0.075], [0.042, 0.052], [0.018, 0.024]], { n: 10, up: v3(0, 1, 0), jit: 0.004, k: 60, apex1: 0.008 });
  B.add(jaw, 'skin', 'jaw', 0x2f55b8, 0.07);
  B.add(blob(v3(0, 1.98, 0.88), [0.075, 0.032, 0.18], { detail: 1 }), 'skin', [['head', 0.5], ['jaw', 0.5]], PAL.mouth, 0);
  // dentes (fileiras superiores e inferiores)
  for (const [s] of SIDES) for (let i = 0; i < 7; i++) {
    const z = lerp(0.8, 1.09, i / 6), w = lerp(0.1, 0.04, i / 6);
    B.add(horn(v3(s * w * 0.92, 1.995 - 0.008 * (i / 6), z), v3(s * 0.12, -1, 0.15), i === 2 ? 0.055 : 0.032 + 0.012 * rand(), 0.013, { n: 4, segs: 1 }), 'bone', 'head', PAL.teeth, 0.03);
    B.add(horn(v3(s * w * 0.82, 1.965, z - 0.01), v3(s * 0.12, 1, 0.1), i === 3 ? 0.045 : 0.026 + 0.01 * rand(), 0.012, { n: 4, segs: 1 }), 'bone', 'jaw', PAL.teeth, 0.03);
  }
  for (const [s, S] of SIDES) {
    // olhos ciano inclinados sob a sobrancelha
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, s * 0.55, -s * 0.35));
    B.add(blob(v3(s * 0.1, 2.135, 0.86), [0.037, 0.016, 0.024], { detail: 1, q }), 'eye', 'head', 0xffffff, 0);
    B.add(blob(v3(s * 0.095, 2.165, 0.855), [0.055, 0.022, 0.05], { detail: 0, q }), 'skin', 'head', 0x2c50b0, 0.05);
    // orelhas/chifres escuros
    B.add(horn(v3(s * 0.09, 2.2, 0.72), v3(s * 0.32, 1, -0.55), 0.26, 0.055, { n: 4, segs: 3, flat: 0.55, bend: v3(0, -0.02, -0.04), jit: 0.003, k: s }), 'armor', 'ear' + S, spikeC, 0.06);
    B.add(horn(v3(s * 0.075, 2.17, 0.64), v3(s * 0.2, 0.9, -0.9), 0.16, 0.036, { n: 4, segs: 2 }), 'armor', 'head', spikeC, 0.06);
    // espinhos da bochecha e mandíbula
    [[0.115, 2.08, 0.76, 0.09], [0.1, 2.03, 0.68, 0.08]].forEach(([x, y, z, L], i) => B.add(horn(v3(s * x, y, z), v3(s * 1, -0.1, -0.6), L, 0.026, { n: 4, segs: 1, k: i }), 'armor', 'head', spikeC, 0.06));
    B.add(horn(v3(s * 0.08, 1.955, 0.74), v3(s * 0.9, -0.4, -0.6), 0.08, 0.024, { n: 4, segs: 1 }), 'armor', 'jaw', spikeC, 0.06);
    // rachaduras vermelhas no rosto
    B.add(cracks(skull.surf, rand, [[s > 0 ? 0.78 : 0.22, 0.42, s > 0 ? 0.5 : Math.PI - 0.5, 0.08, 1]], { w: 0.007, su: 0.7, sv: 0.5 }), 'glowR', 'head', 0xffffff, 0);
  }

  // ---------------- espinhos do peito, pescoço e quadril com rachaduras ----------------
  // coluna de espinhos descendo pela frente/lado esquerdo do peito
  const chestSpikes = [[0.69, 0.74, 0.22], [0.73, 0.76, 0.26], [0.78, 0.77, 0.24], [0.83, 0.765, 0.2], [0.88, 0.75, 0.15], [0.66, 0.7, 0.14]];
  chestSpikes.forEach(([u, v, L], i) => {
    spike(body.surf, u, v, L * 1.45, 0.08, v3(0.25, 0.15, 0.5), { auto: ['chest', 'neck1'], soft: 0.08 }, i);
    spikeCracks(body.surf, u, v, { auto: ['chest', 'neck1'], soft: 0.08 }, 1.9, 1.7, 3, 0.2);
  });
  [[0.3, 0.74, 0.16], [0.24, 0.72, 0.12]].forEach(([u, v, L], i) => { spike(body.surf, u, v, L * 1.4, 0.065, v3(-0.2, 0.1, 0.4), 'chest', 30 + i); spikeCracks(body.surf, u, v, 'chest', 1.9, 1.7, 3, 0.16); });
  // pescoço (lado e frente)
  [[0.82, 0.2, 0.13], [0.86, 0.42, 0.11], [0.9, 0.6, 0.09], [0.12, 0.25, 0.12], [0.16, 0.48, 0.1], [0.05, 0.62, 0.08], [0.72, 0.1, 0.12]].forEach(([u, v, L], i) => {
    spike(neck.surf, u, v, L * 1.5, 0.05, v3(0, 0.3, 0.3), neckSkin, 40 + i);
    spikeCracks(neck.surf, u, v, neckSkin, 1.2, 0.9, 3, 0.13);
  });
  // quadris
  for (const [s] of SIDES) [[0.17, 0.22], [0.27, 0.17], [0.38, 0.13]].forEach(([dy, L], i) => {
    const u = bu(s, s > 0 ? -dy * 0.25 : dy * 0.25), v = bv(-0.62 + i * 0.07);
    spike(body.surf, u, v, L * 1.45, 0.07, v3(0, 0.2, -0.35), { auto: ['hips', 'spine1'], soft: 0.08 }, 50 + i + s * 5);
    spikeCracks(body.surf, u, v, 'hips', 1.9, 1.7, 3, 0.18);
  });
  // flancos: rachaduras soltas
  B.add(cracks(body.surf, rand, [[0.72, 0.45, 0.3, 0.18, 2], [0.28, 0.5, 2.8, 0.16, 2], [0.8, 0.25, 1.5, 0.12, 1], [0.2, 0.3, 1.7, 0.12, 1]], { w: 0.01, h: 0.005, su: 1.9, sv: 1.7 }), 'glowR', { auto: ['hips', 'spine1', 'spine2', 'chest'], soft: 0.08 }, 0xffffff, 0);

  // ---------------- patas ----------------
  for (const [s, S] of SIDES) {
    for (const fr of [true, false]) {
      const N = fr ? ['fUpper_', 'fLower_', 'fWrist_', 'fPaw_'] : ['hThigh_', 'hShin_', 'hHock_', 'hPaw_'];
      const P = N.map((n) => rig.head(n + S));
      const top = fr ? v3(s * 0.22, 1.28, 0.42) : v3(s * 0.21, 1.25, -0.62);
      const path = [top, P[0], P[0].clone().lerp(P[1], 0.5), P[1], P[1].clone().lerp(P[2], 0.5), P[2], P[2].clone().lerp(P[3], 0.5), P[3].clone().add(v3(0, 0.02, 0))];
      const R = (fr ? [[0.15, 0.13], [0.15, 0.125], [0.12, 0.1], [0.095, 0.085], [0.08, 0.072], [0.075, 0.068], [0.07, 0.064], [0.075, 0.07]]
        : [[0.18, 0.15], [0.19, 0.155], [0.15, 0.125], [0.1, 0.09], [0.085, 0.075], [0.07, 0.064], [0.068, 0.062], [0.075, 0.07]]).map(([a, b]) => [a * 1.3, b * 1.3]);
      const leg = tube(path, R, { n: 10, jit: 0.008, k: 70 + s + (fr ? 0 : 5), up: v3(0, 0, 1) });
      const skin = { auto: [fr ? 'chest' : 'hips', ...N.map((n) => n + S)], soft: 0.05 };
      B.add(leg, 'skin', skin, legCol, 0.08);
      // veias ciano subindo das patas
      B.add(cracks(leg.surf, rand, [[0.0, 0.97, -Math.PI / 2, 0.42, 1, 0.3], [0.3, 0.97, -Math.PI / 2 - 0.2, 0.38, 1, 0.3], [0.55, 0.96, -Math.PI / 2, 0.4, 1, 0.3], [0.8, 0.97, -Math.PI / 2 + 0.2, 0.36, 1, 0.3]], { w: 0.01, h: 0.004, su: 0.55, sv: 1.25 }), 'glowC', skin, 0xffffff, 0);
      // pata: base + 4 dedos com garras
      const pw = rig.get(N[3] + S);
      const pc = pw.head.clone().add(v3(0, -0.035, fr ? 0.06 : 0.07));
      const paw = blob(pc, [0.115, 0.07, 0.14], { detail: 2, jit: 0.006, k: s * 3 + (fr ? 1 : 2), deform: (p) => { if (p.y < -0.055) p.y = -0.055 + (p.y + 0.055) * 0.2; } });
      B.add(paw, 'skin', N[3] + S, PAL.beastLeg, 0.08);
      B.add(cracks(paw.surf, rand, [[0.25, 0.8, Math.PI, 0.1, 1], [0.75, 0.8, 0, 0.1, 1]], { w: 0.008, su: 0.65, sv: 0.3 }), 'glowC', N[3] + S, 0xffffff, 0);
      [-1.5, -0.5, 0.5, 1.5].forEach((o, i) => {
        const b0 = pc.clone().add(v3(o * 0.055, -0.01, 0.085 - Math.abs(o) * 0.022)), b1 = b0.clone().add(v3(o * 0.025, -0.022, 0.095 - Math.abs(o) * 0.015));
        B.add(tube([b0, b1], [0.04, 0.033], { n: 7, apex1: 0.012, jit: 0.002, k: i }), 'skin', N[3] + S, PAL.beastLeg, 0.08);
        B.add(horn(b1.clone().add(v3(0, 0.005, -0.012)), v3(o * 0.15, -0.55, 1), 0.09 - Math.abs(o) * 0.01, 0.023, { n: 4, segs: 3, bend: v3(0, -0.03, 0) }), 'armor', N[3] + S, spikeC, 0.06);
        B.add(ribbon(tube([b0, b1], [0.041, 0.034], { n: 7 }).surf, [[0.0, 0.85], [0.5, 0.85], [1.0, 0.85]], { w: 0.008 }), 'glowC', N[3] + S, 0xffffff, 0);
      });
      if (!fr) B.add(horn(pw.head.clone().add(v3(0, 0.1, -0.05)), v3(0, -0.2, -1), 0.07, 0.022, { n: 4, segs: 2, bend: v3(0, -0.02, 0) }), 'armor', 'hHock_' + S, spikeC, 0.06);
      // espinho no cotovelo / jarrete
      const ej = rig.head(N[1] + S);
      B.add(horn(ej.clone().add(v3(s * 0.03, 0.02, fr ? -0.07 : 0.06)), v3(s * 0.4, 0.3, fr ? -1 : 1), 0.08, 0.028, { n: 4, segs: 2 }), 'armor', N[1] + S, spikeC, 0.06);
    }
  }

  // ---------------- cauda curta ----------------
  const tpath = ['tail1', 'tail2', 'tail3'].map((n) => rig.head(n)).concat([rig.tail('tail3')]);
  tpath.unshift(v3(0, 1.17, -0.8));
  B.add(tube(tpath, [0.09, 0.085, 0.07, 0.05, 0.02], { n: 8, jit: 0.006, k: 90, apex1: 0.02 }), 'skin', { auto: ['hips', 'tail1', 'tail2', 'tail3'], soft: 0.05 }, bodyCol, 0.07);

  // ---------------- crina de chamas ----------------
  let seed = 3000;
  const crest = [];
  // da cabeça descendo a nuca
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const c = neck.surf(0.5, 1 - t * 0.95);
    crest.push({ p: c.p, n: c.n, L: lerp(0.26, 0.52, t), w: lerp(0.07, 0.11, t), skin: { auto: ['head', 'neck3', 'neck2', 'neck1', 'mane1', 'mane2'], soft: 0.06 } });
  }
  // dorso até a garupa
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, z = lerp(0.3, -0.85, t);
    const c = body.surf(0.0, bv(z));
    crest.push({ p: c.p, n: c.n, L: lerp(0.46, 0.18, t ** 0.9), w: lerp(0.1, 0.06, t), skin: { auto: ['chest', 'spine2', 'spine1', 'hips', 'mane3', 'mane4'], soft: 0.07 } });
  }
  crest.forEach((c, i) => {
    for (let k = 0; k < 3; k++) {
      const off = (k - 1) * 0.045;
      const base = c.p.clone().addScaledVector(c.n, -0.03).add(v3(off, 0, (rand() - 0.5) * 0.04));
      const dir = c.n.clone().add(v3(off * 4, 0.55, -0.6));
      B.add(flameTongue(base, dir, c.L * (k === 1 ? 1 : 0.72) * (0.85 + 0.3 * rand()), c.w * (k === 1 ? 1 : 0.8), seed++, { wind: v3(off * 3, 0.15, -1).normalize(), amp: 0.06, sub: 2 }), 'flame', c.skin, flameColor, 0);
    }
    void i;
  });
  // chamas da testa (topete)
  for (let k = 0; k < 4; k++) B.add(flameTongue(v3((k - 1.5) * 0.03, 2.15, 0.78 - k * 0.03), v3((k - 1.5) * 0.2, 1, -0.5), 0.2 + 0.05 * k, 0.05, seed++, { wind: v3(0, 0.2, -1).normalize(), amp: 0.04 }), 'flame', 'head', flameColor, 0);
  // ponta da cauda em chamas
  for (let k = 0; k < 4; k++) B.add(flameTongue(tpath[3].clone().lerp(tpath[4], k / 4), v3(Math.sin(k * 2) * 0.6, 0.7, -0.8), 0.22 - k * 0.03, 0.05, seed++, { wind: v3(0, 0.1, -1).normalize(), amp: 0.05 }), 'flame', { auto: ['tail2', 'tail3'], soft: 0.05 }, flameColor, 0);

  const built = B.build(mats, 'fera');
  built.mats = mats;
  built.kind = 'quad';
  return built;
}
