// Guerreiro bípede: FORMA HUMANA e FORMA HÍBRIDA (mesmo esqueleto; a híbrida ganha pele azul,
// chifres, orelhas pontudas, barba, presas, garras, pés de fera, aura e cauda de chamas).
// Armadura escura com frisos ciano luminosos e rachaduras vermelhas, ombreiras/braçais/grevas com
// espinhos, cinto com emblema do cavalo, cabelo com coque. Esqueleto: 56 ossos (63 na híbrida:
// + cauda e aura), incluindo mandíbula, coque e 15 falanges por mão.
import * as THREE from 'three';
import { v3, TAU, Rig, Builder, hloft, tube, horn, blob, shell, panel, ribbon, cracks, cut, rng, gauss, adiff, frames, yGradient, Soup, lerp, smooth } from './kit.js';
import { PAL, makeMaterials, flameTongue, flameColor } from './materials.js';

export const SIDES = [[1, 'L'], [-1, 'R']];
// dedo: [nome, deslocamento em z na base, falanges, abertura]
export const FINGERS = [
  ['index', 0.036, [0.053, 0.033, 0.026], 0.10, 1.0],
  ['middle', 0.012, [0.058, 0.036, 0.028], 0.03, 1.04],
  ['ring', -0.012, [0.054, 0.033, 0.026], -0.05, 0.97],
  ['pinky', -0.035, [0.043, 0.027, 0.022], -0.13, 0.86],
];
export const HEAD_C = v3(0, 1.8, 0.015);

export function handFrame(s) {
  const W = v3(s * 0.37, 0.94, 0.015);
  const dH = v3(s * 0.05, -1, 0.03).normalize();
  return { W, dH, K: W.clone().addScaledVector(dH, 0.104) };
}

export function bipedBones(hyb) {
  const d = [
    { name: 'root', p: [0, 0, 0], tail: [0, 0, 0.25] },
    { name: 'hips', parent: 'root', p: [0, 1.0, 0], tail: [0, 1.1, 0] },
    { name: 'spine', parent: 'hips', p: [0, 1.1, 0] },
    { name: 'spine1', parent: 'spine', p: [0, 1.24, 0.01] },
    { name: 'chest', parent: 'spine1', p: [0, 1.38, 0], tail: [0, 1.58, -0.01] },
    { name: 'neck', parent: 'chest', p: [0, 1.58, -0.01] },
    { name: 'head', parent: 'neck', p: [0, 1.69, 0.0], tail: [0, 1.93, 0.01] },
    { name: 'jaw', parent: 'head', p: [0, 1.735, 0.012], tail: [0, 1.67, 0.1] },
    { name: 'hair1', parent: 'head', p: [0, 1.945, -0.055], tail: [0, 1.985, -0.075] },
    { name: 'hair2', parent: 'hair1', p: [0, 1.985, -0.075], tail: [0, 2.04, -0.095] },
  ];
  for (const [s, S] of SIDES) {
    const { W, dH, K } = handFrame(s);
    d.push(
      { name: 'clavicle_' + S, parent: 'chest', p: [s * 0.04, 1.53, 0.0] },
      { name: 'upperArm_' + S, parent: 'clavicle_' + S, p: [s * 0.235, 1.505, -0.01] },
      { name: 'foreArm_' + S, parent: 'upperArm_' + S, p: [s * 0.315, 1.2, -0.005] },
      { name: 'hand_' + S, parent: 'foreArm_' + S, p: W.toArray(), tail: K.toArray() },
    );
    for (const [f, z, L, spread] of FINGERS) {
      const dir = dH.clone().add(v3(0, 0, spread)).normalize();
      let p = K.clone().add(v3(-s * 0.004, 0, z)).addScaledVector(dH, f === 'pinky' ? -0.01 : f === 'index' ? -0.003 : 0);
      for (let k = 0; k < 3; k++) {
        const t = p.clone().addScaledVector(dir, L[k]);
        d.push({ name: `${f}${k + 1}_${S}`, parent: k ? `${f}${k}_${S}` : 'hand_' + S, p: p.toArray(), tail: t.toArray() });
        p = t;
      }
    }
    { // polegar
      const dir = v3(-s * 0.25, -0.62, 0.74).normalize();
      let p = W.clone().addScaledVector(dH, 0.026).add(v3(-s * 0.014, 0, 0.03));
      const L = [0.044, 0.035, 0.029];
      for (let k = 0; k < 3; k++) {
        const t = p.clone().addScaledVector(dir, L[k]);
        d.push({ name: `thumb${k + 1}_${S}`, parent: k ? `thumb${k}_${S}` : 'hand_' + S, p: p.toArray(), tail: t.toArray() });
        p = t;
      }
    }
    d.push(
      { name: 'thigh_' + S, parent: 'hips', p: [s * 0.11, 0.97, 0] },
      { name: 'shin_' + S, parent: 'thigh_' + S, p: [s * 0.135, 0.535, 0.012] },
      { name: 'foot_' + S, parent: 'shin_' + S, p: [s * 0.155, 0.1, -0.02] },
      { name: 'toe_' + S, parent: 'foot_' + S, p: [s * 0.16, 0.035, 0.115], tail: [s * 0.165, 0.035, 0.2] },
    );
  }
  if (hyb) {
    const tp = [[0, 1.0, -0.15], [-0.07, 0.9, -0.3], [-0.19, 0.76, -0.41], [-0.34, 0.6, -0.47], [-0.5, 0.45, -0.48], [-0.64, 0.31, -0.44]];
    tp.forEach((p, i) => d.push({ name: 'tail' + (i + 1), parent: i ? 'tail' + i : 'hips', p, tail: i === tp.length - 1 ? [-0.76, 0.2, -0.38] : undefined }));
    d.push({ name: 'aura', parent: 'chest', p: [0, 1.55, -0.2], tail: [0, 1.95, -0.3] });
  }
  return d;
}

/** monta o guerreiro. form: 'humano' | 'hibrido' */
export function buildBiped(form = 'humano', mats = makeMaterials()) {
  const hyb = form === 'hibrido';
  const rig = new Rig(bipedBones(hyb));
  const B = new Builder(rig);
  const rand = rng(hyb ? 77 : 41);
  const bulk = hyb ? 1.1 : 1.0;
  const C = (h) => new THREE.Color(h);
  const armorEdgeC = C(PAL.armorEdge);
  const armorCol = (p) => armorEdgeC; void armorCol;
  const skinArm = hyb ? yGradient([[0.85, PAL.skinViolet], [1.2, PAL.skinBlue], [1.55, 0x3657cc]]) : C(PAL.skinHuman);
  const skinHand = hyb ? C(PAL.skinViolet) : C(PAL.skinHuman);
  const trim = (surf, uv, w = 0.009) => ribbon(surf, uv, { w: w * 0.85, h: 0.0045 });
  const uvLine = (u0, v0, u1, v1, n = 16) => Array.from({ length: n + 1 }, (_, i) => [lerp(u0, u1, i / n), lerp(v0, v1, i / n)]);

  // ---------------- tronco (base sob a armadura) e pescoço ----------------
  B.add(hloft([[0.9, 0.16, 0.12, 0.11], [1.0, 0.18, 0.13, 0.12], [1.12, 0.17, 0.12, 0.115], [1.26, 0.18, 0.13, 0.12], [1.4, 0.2, 0.14, 0.13], [1.52, 0.19, 0.13, 0.12], [1.6, 0.1, 0.08, 0.08]], 14),
    'cloth', { auto: ['hips', 'spine', 'spine1', 'chest', 'neck'], soft: 0.05 }, PAL.cloth);
  const neckCol = hyb ? C(0x3a56c8) : C(PAL.skinHuman);
  B.add(tube([v3(0, 1.5, -0.012), v3(0, 1.6, -0.004), v3(0, 1.7, 0.008), v3(0, 1.76, 0.012)], [0.085 * bulk, 0.072 * bulk, 0.064 * bulk, 0.058], { n: 10, jit: 0.02, k: 3 }),
    'skin', { auto: ['chest', 'neck', 'head'], soft: 0.03 }, neckCol);
  for (const [s, S] of SIDES) // trapézio
    B.add(blob(v3(s * 0.1, 1.585, -0.035), [0.1 * bulk, 0.05, 0.07], { detail: 1, jit: 0.004, k: s }), 'skin', { auto: ['chest', 'neck', 'clavicle_' + S], soft: 0.04 }, neckCol);

  // ---------------- cabeça ----------------
  const Hc = HEAD_C;
  const front = Math.PI / 2;
  // crânio: icosfera esculpida (facetas triangulares como na arte), base plana na linha da boca
  const hc = v3(0, Hc.y + 0.05, Hc.z - 0.006), hr = [0.094, 0.119, 0.108], ML = -0.1;
  const headDeform = (p, d) => {
    if (d.y < 0) { const c = Math.sqrt(Math.max(0.05, 1 - d.y * d.y)); const k = lerp(1, 1 / Math.max(0.5, c), 0.82); p.x *= k; p.z *= k; }
    const fr = smooth(0.15, 0.7, d.z);
    if (p.z > 0.072) p.z = 0.072 + (p.z - 0.072) * 0.5;
    p.z += 0.014 * fr * gauss(p.y, -0.012, 0.013) * (1 - 0.5 * gauss(p.x, 0, 0.014));
    p.z -= 0.011 * fr * gauss(p.y, -0.04, 0.012) * (gauss(p.x, 0.04, 0.017) + gauss(p.x, -0.04, 0.017));
    const cb = gauss(p.y, -0.072, 0.016) * (gauss(p.x, 0.062, 0.02) + gauss(p.x, -0.062, 0.02)) * fr;
    p.z += 0.009 * cb; p.x += Math.sign(p.x) * 0.007 * cb;
    p.x *= 1 + 0.05 * gauss(p.y, -0.09, 0.02) * (1 - fr); // mandíbula larga atrás
    if (p.z < 0) p.z *= 1.05;
    if (p.y < ML) p.y = ML + (p.y - ML) * 0.1;
  };
  const head = blob(hc, hr, { detail: 3, deform: headDeform, jit: 0.0012, k: 2 });
  const onDir = (d) => { d = d.clone().normalize(); return head.surf(Math.atan2(d.z, d.x) / TAU, Math.asin(Math.max(-1, Math.min(1, d.y))) / Math.PI + 0.5); };
  const vOf = (y) => Math.asin(Math.max(-0.99, Math.min(0.99, (y - 0.05) / hr[1]))) / Math.PI + 0.5;
  const onHead = (t, y) => head.surf(t / TAU, vOf(y));
  const faceCol = hyb ? yGradient([[Hc.y - 0.05, 0x5a5fb8], [Hc.y + 0.0, 0x9a6a58], [Hc.y + 0.05, 0xb07448]]) : C(PAL.skinHuman);
  B.add(head, 'skin', 'head', faceCol, 0.07);
  // mandíbula (peça separada: a boca abre de verdade)
  const jawRings = [[-0.035, 0.086, 0.076, 0.04], [-0.068, 0.088, 0.082, 0.032], [-0.098, 0.07, 0.08, 0.025], [-0.123, 0.047, 0.074, 0.02], [-0.138, 0.028, 0.06, 0.015]];
  const jaw = hloft(jawRings.map(([y, rx, rf, rb]) => [Hc.y + y, rx, rf, rb, Hc.z + 0.002]), 18, { sq: 0.25, jit: 0.0012, k: 9 });
  B.add(jaw, 'skin', 'jaw', hyb ? C(0x3d4fc0) : C(PAL.skinHuman), 0.06);
  B.add(blob(v3(0, Hc.y - 0.06, Hc.z + 0.025), [0.056, 0.026, 0.04], { detail: 1 }), 'skin', 'head', PAL.mouth, 0);
  // dentes
  for (let i = -3; i <= 3; i++) {
    const t = front + i * 0.16;
    const up = onHead(t, -0.05).p.addScaledVector(v3(Math.cos(t), 0, Math.sin(t)), -0.012);
    B.add(horn(up, v3(0, -1, 0.1), Math.abs(i) === 2 && hyb ? 0.03 : 0.013, 0.006, { n: 4, segs: 1 }), 'bone', 'head', PAL.teeth, 0.03);
    const lo = jaw.surf(t / TAU, 0.02).p.addScaledVector(v3(Math.cos(t), 0, Math.sin(t)), -0.012);
    B.add(horn(lo, v3(0, 1, 0.1), 0.011, 0.0055, { n: 4, segs: 1 }), 'bone', 'jaw', PAL.teeth, 0.03);
  }
  if (hyb) for (const [s] of SIDES) { // presas inferiores salientes
    const b = jaw.surf((front - s * 0.42) / TAU, 0.08).p;
    B.add(horn(b, v3(s * 0.08, 1, 0.3), 0.04, 0.008, { n: 4, segs: 2, bend: v3(0, 0, 0.004) }), 'bone', 'jaw', PAL.teeth, 0.03);
  }
  // nariz (cunha facetada)
  {
    const zf = onHead(front, -0.005).p.z - Hc.z;
    const P = (x, y, z) => v3(x, Hc.y + y, Hc.z + zf + z - 0.1);
    const T = P(0, 0.036, 0.098), TL = P(0.013, 0.018, 0.097), TR = P(-0.013, 0.018, 0.097), Tip = P(0, -0.022, 0.132), NL = P(0.025, -0.03, 0.103), NR = P(-0.025, -0.03, 0.103), Bb = P(0, -0.034, 0.112);
    const S = new Soup(), hint = P(0, 0, 0.08);
    S.tri(T, TL, Tip, hint); S.tri(T, Tip, TR, hint); S.tri(TL, NL, Tip, hint); S.tri(TR, Tip, NR, hint); S.tri(NL, Bb, Tip, hint); S.tri(NR, Tip, Bb, hint);
    B.add(S, 'skin', 'head', hyb ? 0x9a6650 : PAL.skinHuman, 0.05);
  }
  for (const [s] of SIDES) {
    // olhos luminosos, levemente inclinados (expressão furiosa)
    const e = onHead(front - s * 0.4, 0.013);
    const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), e.n).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), s * 0.2));
    B.add(blob(e.p.clone().addScaledVector(e.n, -0.003), [0.024, 0.013, 0.008], { detail: 0, q }), 'skin', 'head', 0x2a1410, 0.02);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.0005), [0.0165, 0.0072, 0.006], { detail: 1, q }), 'eye', 'head', 0xffffff, 0);
    // sobrancelhas grossas e anguladas
    const bp = [[0.12, 0.03], [0.36, 0.04], [0.68, 0.055]].map(([a, y]) => { const r = onHead(front - s * a, y); return r.p.addScaledVector(r.n, 0.004); });
    B.add(tube(bp, [[0.011, 0.007], [0.012, 0.008], [0.005, 0.004]], { n: 4, up: v3(0, 1, 0), cap1: true }), 'hair', 'head', PAL.hair, 0.04);
    // orelhas
    const ea = onHead(s > 0 ? 0 : Math.PI, 0.0);
    if (hyb) B.add(horn(ea.p.clone().addScaledVector(ea.n, -0.004), v3(s * 0.75, 0.5, -0.45), 0.12, 0.022, { n: 4, segs: 3, flat: 0.35, bend: v3(0, 0.02, -0.01) }), 'skin', 'head', 0x3c55c4, 0.05);
    else B.add(blob(ea.p.clone().addScaledVector(ea.n, 0.004), [0.011, 0.031, 0.021], { detail: 1, jit: 0.002 }), 'skin', 'head', PAL.skinHumanDark, 0.05);
  }
  // cicatriz sobre o olho direito
  for (const o of [0, 0.03]) B.add(ribbon(head.surf, uvLine((front + 0.62 + o) / TAU, vOf(0.075), (front + 0.25 + o) / TAU, vOf(-0.03), 10), { w: 0.006, w1: 0.003, h: 0.0022, lift: -0.0005 }), 'skin', 'head', 0x5e2a22, 0.03);

  // ---------------- cabelo: laterais raspadas, mechas penteadas para trás, coque ----------------
  {
    const g = head.geo.clone(); const pa = g.attributes.position; const tmp = v3();
    for (let i = 0; i < pa.count; i++) { tmp.fromBufferAttribute(pa, i); const d = tmp.clone().sub(hc).normalize(); tmp.addScaledVector(d, 0.0045); pa.setXYZ(i, tmp.x, tmp.y, tmp.z); }
    const capG = cut(g, (c) => { const y = c.y - Hc.y, z = c.z - Hc.z; return (z > 0.03 && y < 0.105) || (y < 0.035 && z > -0.05) || (y < -0.03) || (z > 0.06 && y < 0.118); });
    const sideC = C(0x232b50), topC = C(PAL.hair);
    B.add(capG, 'hair', 'head', (p) => (Math.abs(p.x) > 0.065 && p.y < Hc.y + 0.1 ? sideC : topC), 0.05);
    const E = (x0, b) => { const r = onDir(v3(x0 / 0.094, Math.cos(b), Math.sin(b))); return r.p.addScaledVector(r.n, 0.009); };
    [-0.062, -0.042, -0.021, 0, 0.021, 0.042, 0.062].forEach((x0, i) => {
      const path = [], rad = [];
      for (let j = 0; j <= 8; j++) { const t = j / 8, b = lerp(0.98, -0.62, t); path.push(E(x0 * (1 - 0.5 * t ** 1.5), b)); rad.push([0.015 * (1 - 0.35 * t) * (j === 0 ? 0.5 : 1), 0.0075]); }
      const cyan = Math.abs(x0) > 0.03 && Math.abs(x0) < 0.05;
      if (cyan) rad.forEach((r) => { r[0] *= 0.6; r[1] *= 0.8; });
      B.add(tube(path, rad, { n: 4, up: v3(0, 1, 0.3), rot: Math.PI / 4 }), cyan ? 'glowC' : 'hair', { auto: ['head', 'hair1'], soft: 0.03 }, PAL.hair, 0.05);
    });
    for (const [s] of SIDES) // risca ciano na lateral raspada
      B.add(ribbon(head.surf, uvLine((s > 0 ? 0.35 : Math.PI - 0.35) / TAU, vOf(0.06), (s > 0 ? -0.6 : Math.PI + 0.6) / TAU, vOf(0.1), 10), { w: 0.007, w1: 0.003, lift: 0.004, h: 0.004 }), 'glowC', 'head', 0xffffff, 0);
    // coque com mechas espetadas e amarração vermelha
    const bunC = v3(0, Hc.y + 0.178, Hc.z - 0.082);
    B.add(blob(bunC, [0.043, 0.036, 0.042], { detail: 1, jit: 0.005, k: 5 }), 'hair', 'hair1', PAL.hair, 0.06);
    B.add(hloft([[bunC.y - 0.032, 0.028, 0.028, 0.028, bunC.z + 0.012], [bunC.y - 0.02, 0.031, 0.031, 0.031, bunC.z + 0.008]], 10, { k: 4 }), 'cloth', 'hair1', 0x8e1022, 0.04);
    const tufts = [[0, 1, -0.4, 0.075], [0.4, 0.9, -0.5, 0.06], [-0.4, 0.9, -0.5, 0.06], [0, 0.7, -0.9, 0.065], [0.2, 0.95, 0.1, 0.05]];
    tufts.forEach(([x, y, z, L], i) => B.add(horn(bunC.clone().add(v3(x * 0.02, 0.025, z * 0.02)), v3(x, y, z), L, 0.017, { n: 4, segs: 3, bend: v3(0, -0.008, -0.015), flat: 0.6 }), i === 4 ? 'glowC' : 'hair', 'hair2', PAL.hair, 0.05));
  }
  if (hyb) {
    for (const [s] of SIDES) { // chifres curvados para trás
      const b = onHead(front - s * 0.55, 0.11);
      B.add(horn(b.p.clone().addScaledVector(b.n, -0.006), v3(s * 0.35, 0.85, -0.2), 0.21, 0.027, { n: 6, segs: 6, bend: v3(s * 0.03, -0.03, -0.13), jit: 0.002, k: s }), 'armor', 'head', 0x23284a, 0.05);
    }
    // barba / pelagem azul ao longo da mandíbula
    for (let i = 0; i <= 12; i++) {
      const t = front + (i / 12 - 0.5) * 2.5, v = 0.45 + 0.5 * (1 - Math.abs(i / 12 - 0.5) * 2) ** 0.5;
      const r = jaw.surf(t / TAU, Math.min(0.95, v));
      B.add(horn(r.p.clone().addScaledVector(r.n, -0.004), r.n.clone().add(v3(0, -1.3, 0)), 0.035 + 0.02 * rand(), 0.016, { n: 4, segs: 2, flat: 0.5, bend: v3(0, 0, 0.004) }), 'skin', 'jaw', 0x3046b8, 0.08);
    }
    for (const [s] of SIDES) for (let i = 0; i < 4; i++) { // costeletas
      const r = onHead(front - s * (1.05 + i * 0.16), -0.035 + i * 0.012);
      B.add(horn(r.p.clone().addScaledVector(r.n, -0.004), r.n.clone().add(v3(0, -1, -0.3)), 0.035, 0.015, { n: 4, segs: 2, flat: 0.5 }), 'skin', 'head', 0x3046b8, 0.08);
    }
  }

  // ---------------- braços ----------------
  for (const [s, S] of SIDES) {
    const out = v3(s, 0, 0);
    const path = [v3(s * 0.17, 1.53, -0.01), v3(s * 0.235, 1.505, -0.01), v3(s * 0.272, 1.36, -0.006), v3(s * 0.315, 1.205, -0.005), v3(s * 0.342, 1.075, 0.004), v3(s * 0.367, 0.958, 0.013)];
    const R = [0.078, 0.084, 0.082, 0.064, 0.062, 0.048].map((r) => r * bulk);
    const arm = tube(path, R, { n: 10, jit: 0.02, k: 30 + s, shape: (t, i) => (i === 2 ? 1 + 0.15 * gauss(adiff(t, 0), 0, 0.7) + 0.08 * gauss(adiff(t, Math.PI), 0, 0.8) : 1) });
    B.add(arm, 'skin', { auto: ['clavicle_' + S, 'upperArm_' + S, 'foreArm_' + S, 'hand_' + S], soft: 0.03 }, skinArm, 0.06);
    B.add(blob(v3(s * 0.25, 1.46, -0.005), [0.086 * bulk, 0.095, 0.086 * bulk], { detail: 1, jit: 0.004, k: s * 2 }), 'skin', { auto: ['clavicle_' + S, 'upperArm_' + S], soft: 0.04 }, skinArm, 0.06);
    if (hyb) B.add(cracks(arm.surf, rand, [[0.3, 0.5, -1.6, 0.16, 1], [0.6, 0.48, -1.5, 0.14, 1]], { w: 0.006, su: 0.45, sv: 0.62 }), 'glowC', { auto: ['upperArm_' + S, 'foreArm_' + S], soft: 0.03 }, 0xffffff, 0);

    // ombreira: domo + duas lâminas, frisos ciano, rachaduras, espinhos
    const th = s > 0 ? [-1.85, 1.85] : [Math.PI - 1.85, Math.PI + 1.85];
    const flare = (sc) => (p, u, v) => { const k = 1 + sc * (1 - v); p.x *= k; p.z *= k; };
    const sc = v3(s * 0.255, 1.5, -0.012);
    const main = shell({ c: sc, r: [0.16 * bulk, 0.13, 0.155 * bulk], th, ph: [-0.42, Math.PI / 2 - 0.02], nu: 9, nv: 5, thick: 0.03, deform: flare(0.1), jit: 0.005, k: 40 + s });
    const l1 = shell({ c: sc.clone().add(v3(s * 0.015, -0.05, 0)), r: [0.175 * bulk, 0.11, 0.165 * bulk], th: [th[0] + 0.1, th[1] - 0.1], ph: [-0.95, -0.25], nu: 9, nv: 2, thick: 0.022, deform: flare(0.08) });
    const l2 = shell({ c: sc.clone().add(v3(s * 0.03, -0.1, 0)), r: [0.18 * bulk, 0.1, 0.17 * bulk], th: [th[0] + 0.25, th[1] - 0.25], ph: [-1.05, -0.45], nu: 8, nv: 2, thick: 0.02, deform: flare(0.06) });
    const pW1 = [['clavicle_' + S, 0.4], ['upperArm_' + S, 0.6]], pW2 = [['clavicle_' + S, 0.2], ['upperArm_' + S, 0.8]];
    B.add(main, 'armor', pW1, PAL.armor); B.add(l1, 'armor', pW2, PAL.armorMid); B.add(l2, 'armor', pW2, PAL.armor);
    for (const [sh, w] of [[main, pW1], [l1, pW2], [l2, pW2]]) B.add(trim(sh.surf, uvLine(0.02, 0.03, 0.98, 0.03, 18)), 'glowC', w, 0xffffff, 0);
    B.add(trim(main.surf, uvLine(0.03, 0.04, 0.03, 0.9, 10)), 'glowC', pW1, 0xffffff, 0);
    B.add(trim(main.surf, uvLine(0.97, 0.04, 0.97, 0.9, 10)), 'glowC', pW1, 0xffffff, 0);
    B.add(cracks(main.surf, rand, [[0.35, 0.3, 0.9, 0.12, 2], [0.62, 0.25, 2.2, 0.1, 1], [0.5, 0.6, -1.2, 0.09, 1]], { w: 0.008, su: 0.9, sv: 0.3 }), 'glowR', pW1, 0xffffff, 0);
    [[0.5, 0.6, 0.17, 0.045, 0.9], [0.24, 0.45, 0.13, 0.038, 0.5], [0.76, 0.45, 0.13, 0.038, 0.5], [0.5, 0.15, 0.1, 0.032, 0.1]].forEach(([u, v, L, r, upw], i) => {
      const sp = main.surf(u, v);
      B.add(horn(sp.p.clone().addScaledVector(sp.n, -0.01), sp.n.clone().add(v3(0, upw, 0)).add(out.clone().multiplyScalar(0.25)), L * bulk, r, { n: 5, segs: 2, jit: 0.003, k: i + s * 10, bend: v3(0, 0.015, 0) }), 'armor', pW1, PAL.armorSpike, 0.06);
    });

    // braçal com espinhos
    const bPath = [v3(s * 0.311, 1.225, -0.006), v3(s * 0.322, 1.16, -0.004), v3(s * 0.342, 1.07, 0.004), v3(s * 0.358, 0.99, 0.01), v3(s * 0.364, 0.962, 0.013)];
    const F = frames(bPath, v3(0, 0, 1));
    const mid = 2, to = Math.atan2(F.Y[mid].dot(out), F.X[mid].dot(out));
    const brac = tube(bPath, [0.084, 0.08, 0.074, 0.066, 0.064].map((r) => r * bulk), { n: 10, jit: 0.004, k: 60 + s, shape: (t) => 1 + 0.13 * gauss(adiff(t, to), 0, 0.5) + 0.04 * gauss(adiff(t, to + Math.PI), 0, 0.6) });
    B.add(brac, 'armor', 'foreArm_' + S, PAL.armor);
    const uo = to / TAU;
    for (const v of [0.04, 0.97]) B.add(trim(brac.surf, uvLine(0, v, 1, v, 24), 0.013), 'glowC', 'foreArm_' + S, 0xffffff, 0);
    for (const du of [-0.075, 0.075]) B.add(trim(brac.surf, uvLine(uo + du, 0.08, uo + du * 0.8, 0.92, 12), 0.008), 'glowC', 'foreArm_' + S, 0xffffff, 0);
    B.add(cracks(brac.surf, rand, [[uo + 0.25, 0.3, 1.2, 0.1, 2], [uo - 0.2, 0.6, -1.4, 0.08, 1], [uo + 0.5, 0.5, 0.4, 0.09, 1]], { w: 0.007, su: 0.48, sv: 0.27 }), 'glowR', 'foreArm_' + S, 0xffffff, 0);
    [[0.14, 0.11], [0.36, 0.12], [0.58, 0.1], [0.8, 0.08]].forEach(([v, L], i) => {
      const sp = brac.surf(uo, v);
      B.add(horn(sp.p.clone().addScaledVector(sp.n, -0.008), sp.n.clone().add(v3(0, 0.55, -0.25)), L * bulk, 0.03, { n: 4, segs: 2, jit: 0.002, k: i * 7 + s, bend: v3(0, 0.012, 0) }), 'armor', 'foreArm_' + S, PAL.armorSpike, 0.06);
    });

    // mão: manopla nas costas da mão + dedos articulados
    const { W, dH, K } = handFrame(s);
    const hPath = [W.clone().addScaledVector(dH, -0.012), W.clone().addScaledVector(dH, 0.03), W.clone().addScaledVector(dH, 0.065), K.clone().addScaledVector(dH, 0.004)];
    const hand = tube(hPath, [[0.054, 0.034], [0.06, 0.036], [0.06, 0.031], [0.054, 0.024]].map(([a, b]) => [a * bulk, b * bulk]), { n: 8, jit: 0.002, k: 80 + s, shape: (t) => 1 + 0.08 * Math.abs(Math.sin(t)) });
    B.add(hand, hyb ? 'skin' : 'armor', 'hand_' + S, hyb ? PAL.skinViolet : PAL.armorMid, 0.05);
    if (hyb) B.add(cracks(hand.surf, rand, [[0.25, 0.1, 1.5, 0.07, 1], [0.75, 0.1, 1.6, 0.07, 1]], { w: 0.005, su: 0.25, sv: 0.11 }), 'glowC', 'hand_' + S, 0xffffff, 0);
    else {
      B.add(trim(hand.surf, uvLine(0, 0.06, 1, 0.06, 16), 0.01), 'glowC', 'hand_' + S, 0xffffff, 0);
      for (const z of [-0.022, 0, 0.022]) B.add(horn(K.clone().add(v3(s * 0.012, 0.012, z)), v3(s * 1, -0.6, 0), 0.026, 0.009, { n: 4, segs: 1 }), 'armor', 'hand_' + S, PAL.armorSpike, 0.05);
    }
    const fingerCol = hyb ? PAL.skinViolet : PAL.skinHuman;
    for (const [f, , , , sc2] of [...FINGERS, ['thumb', 0, 0, 0, 1.12]]) {
      for (let k = 1; k <= 3; k++) {
        const e = rig.get(`${f}${k}_${S}`);
        const dir = e.tail.clone().sub(e.head).normalize();
        const r = [0.0152, 0.014, 0.0126][k - 1] * sc2 * bulk;
        const a = e.head.clone().addScaledVector(dir, -r * 0.6), b = e.tail.clone().addScaledVector(dir, k === 3 ? 0 : r * 0.3);
        B.add(tube([a, a.clone().lerp(b, 0.5), b], [r, r * 1.04, r * 0.92], { n: 6, apex1: k === 3 ? r * 0.8 : 0, jit: 0.001, k: k * 13 }), 'skin', e.name, fingerCol, 0.05);
        if (k === 1 && !hyb && f !== 'thumb') B.add(blob(e.head.clone().addScaledVector(dir, 0.016).add(v3(s * 0.008, 0, 0)), [0.012, 0.018, 0.012], { detail: 0 }), 'armor', e.name, PAL.armorMid, 0.05);
        if (k === 3 && hyb) B.add(horn(e.tail.clone().addScaledVector(dir, -0.004), dir, 0.036, r * 0.85, { n: 4, segs: 3, bend: v3(-s * 0.012, 0, 0) }), 'glowC', e.name, 0xffffff, 0);
      }
    }
  }

  // ---------------- peitoral, colarinho, abdômen ----------------
  const keel = (t, i, lo, hi) => (i >= lo && i <= hi ? 0.065 * gauss(adiff(t, front), 0, 0.16) : 0);
  const chest = hloft([[1.27, 0.19, 0.13, 0.12], [1.33, 0.212, 0.148, 0.13], [1.41, 0.232, 0.162, 0.138], [1.49, 0.238, 0.16, 0.14], [1.545, 0.225, 0.14, 0.132], [1.585, 0.17, 0.105, 0.11], [1.6, 0.11, 0.085, 0.09]].map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk]), 28, {
    f: (t, i) => 1 + keel(t, i, 1, 4) + (i === 2 || i === 3 ? 0.045 * (gauss(adiff(t, front - 0.6), 0, 0.35) + gauss(adiff(t, front + 0.6), 0, 0.35)) : 0),
    dy: (t, i) => (i === 0 ? -0.022 * gauss(adiff(t, front), 0, 0.6) : 0), jit: 0.003, k: 100,
  });
  B.add(chest, 'armor', 'chest', PAL.armor);
  const cv = (y) => (y - 1.27) / (1.6 - 1.27);
  B.add(cracks(chest.surf, rand, [
    [0.235, cv(1.47), Math.PI - 0.5, 0.2, 2], [0.265, cv(1.47), 0.5, 0.2, 2], [0.22, cv(1.42), Math.PI + 0.6, 0.16, 1], [0.28, cv(1.42), -0.6, 0.16, 1],
    [0.12, cv(1.4), Math.PI - 0.2, 0.1, 1], [0.38, cv(1.4), 0.2, 0.1, 1], [0.75, cv(1.45), 0.3, 0.14, 2],
  ], { w: 0.0085, su: 1.35, sv: 0.33 }), 'glowR', 'chest', 0xffffff, 0);
  {
    const g = chest.surf(0.25, cv(1.47));
    const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), g.n);
    B.add(blob(g.p.clone().addScaledVector(g.n, 0.004), [0.045, 0.062, 0.016], { detail: 0, q }), 'armor', 'chest', PAL.armorEdge, 0.04);
    B.add(blob(g.p.clone().addScaledVector(g.n, 0.012), [0.027, 0.043, 0.017], { detail: 0, q }), 'eye', 'chest', 0xffffff, 0);
  }
  { // colarinho alto, aberto na frente
    const col = shell({ c: v3(0, 1.615, -0.008), r: [0.132 * bulk, 0.05, 0.118 * bulk], th: [front + 0.42, front + TAU - 0.42], ph: [-0.9, 0.9], nu: 14, nv: 2, thick: 0.018, deform: (p, u, v) => { const k = 1 - 0.12 * (v - 0.5); p.x *= k; p.z *= k; }, jit: 0.002, k: 7 });
    B.add(col, 'armor', [['chest', 0.6], ['neck', 0.4]], PAL.armorMid);
    B.add(trim(col.surf, uvLine(0.01, 0.95, 0.99, 0.95, 24), 0.008), 'glowC', [['chest', 0.6], ['neck', 0.4]], 0xffffff, 0);
  }
  [[1.275, 1.185, 0.192, 0.185, 0.137, 0.131, 'spine1'], [1.197, 1.107, 0.184, 0.178, 0.131, 0.127, [['spine1', 0.5], ['spine', 0.5]]], [1.118, 1.035, 0.178, 0.176, 0.127, 0.13, 'spine']].forEach(([y0, y1, rx0, rx1, rz0, rz1, w], i) => {
    const ab = hloft([[y0, rx0 * bulk, rz0 * bulk, 0.125 * bulk], [lerp(y0, y1, 0.55), (rx0 + rx1) / 2 * bulk * 1.015, (rz0 + rz1) / 2 * bulk * 1.03, 0.125 * bulk], [y1, rx1 * bulk, rz1 * bulk, 0.122 * bulk]], 24, {
      f: (t) => 1 + 0.05 * gauss(adiff(t, front), 0, 0.15), dy: (t) => -0.024 * gauss(adiff(t, front), 0, 0.55), cap0: false, cap1: false, jit: 0.002, k: 120 + i * 5,
    });
    B.add(ab, 'armor', w, i === 1 ? PAL.armorMid : PAL.armor);
    B.add(ribbon(ab.surf, uvLine(0.06, 0.9, 0.44, 0.9, 20), { w: 0.01, h: 0.004 }), 'armor', w, PAL.armorEdge, 0.04);
    B.add(cracks(ab.surf, rand, [[0.2 + rand() * 0.1, 0.4, rand() * TAU, 0.08, 1]], { w: 0.007, su: 1.1, sv: 0.09 }), 'glowR', w, 0xffffff, 0);
  });

  // ---------------- cinto, fivela com emblema, faldas ----------------
  B.add(hloft([[1.068, 0.194 * bulk, 0.145 * bulk, 0.136 * bulk], [1.03, 0.2 * bulk, 0.15 * bulk, 0.14 * bulk], [0.958, 0.194 * bulk, 0.147 * bulk, 0.138 * bulk]], 24, { jit: 0.002, k: 140 }), 'armor', 'hips', PAL.armorMid);
  {
    const hex = (r) => Array.from({ length: 6 }, (_, i) => [Math.sin(i / 6 * TAU) * r, Math.cos(i / 6 * TAU) * r * 1.08]);
    const bz = 0.152 * bulk;
    B.add(panel(hex(0.07), { thick: 0.01, pos: v3(0, 1.006, bz - 0.002) }), 'glowC', 'hips', 0xffffff, 0);
    B.add(panel(hex(0.061), { thick: 0.014, pos: v3(0, 1.006, bz + 0.004), bevel: 0.006 }), 'metal', 'hips', 0x4a5470, 0.03);
    const horse = [[0.012, 0.04], [0.004, 0.024], [-0.012, 0.012], [-0.03, -0.012], [-0.034, -0.026], [-0.022, -0.032], [-0.01, -0.016], [0.004, -0.03], [0.022, -0.036], [0.03, -0.018], [0.026, 0.004], [0.032, 0.02], [0.022, 0.026], [0.018, 0.044]];
    B.add(panel(horse, { thick: 0.008, pos: v3(0, 1.006, bz + 0.016), bevel: 0.003 }), 'metal', 'hips', PAL.silver, 0.03);
    B.add(blob(v3(-0.008, 1.016, bz + 0.022), [0.004, 0.003, 0.002], { detail: 0 }), 'eye', 'hips', 0xffffff, 0);
  }
  const plate = (outline, opts, w, col = PAL.armor, crackN = 2) => {
    const pn = panel(outline, opts);
    B.add(pn, 'armor', w, col);
    const N = 48;
    const uv = Array.from({ length: N + 1 }, (_, i) => { const [u, v] = pn.edge(i / N); return [lerp(u, 0.5, 0.09), lerp(v, 0.55, 0.06)]; });
    B.add(ribbon(pn.surf, uv, { w: 0.009, h: 0.004 }), 'glowC', w, 0xffffff, 0);
    const cr = []; for (let i = 0; i < crackN; i++) cr.push([0.3 + rand() * 0.4, 0.75 - i * 0.3, -Math.PI / 2 + (rand() - 0.5), 0.1, 1]);
    B.add(cracks(pn.surf, rand, cr, { w: 0.007, su: 0.17, sv: 0.3 }), 'glowR', w, 0xffffff, 0);
  };
  plate([[-0.088, 0], [0.088, 0], [0.072, -0.25], [0, -0.37], [-0.072, -0.25]], { thick: 0.016, bend: 0.25, pos: v3(0, 0.972, 0.152 * bulk), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0)) }, [['hips', 0.7], ['thigh_L', 0.15], ['thigh_R', 0.15]], PAL.armor, 3);
  for (const [s, S] of SIDES) {
    const w = [['hips', 0.45], ['thigh_' + S, 0.55]];
    plate([[-0.08, 0], [0.078, 0], [0.064, -0.26], [-0.068, -0.235]], { thick: 0.014, bend: 0.2, pos: v3(s * 0.152 * bulk, 0.965, 0.088 * bulk), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.16, s * 0.82, 0, 'YXZ')) }, w, PAL.armor);
    plate([[-0.085, 0], [0.085, 0], [0.07, -0.25], [-0.074, -0.22]], { thick: 0.013, bend: 0.2, pos: v3(s * 0.19 * bulk, 0.94, 0.012), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, s * 1.35, 0, 'YXZ')) }, w, PAL.armorMid, 1);
  }
  plate([[-0.095, 0], [0.095, 0], [0.065, -0.2], [-0.065, -0.2]], { thick: 0.014, bend: 0.22, pos: v3(0, 0.968, -0.142 * bulk), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, Math.PI, 0, 'YXZ')) }, 'hips', PAL.armorMid, 1);

  // ---------------- pernas, joelheiras, grevas, botas / pés de fera ----------------
  for (const [s, S] of SIDES) {
    const out = v3(s, 0, 0);
    const lp = [v3(s * 0.1, 1.03, 0), v3(s * 0.11, 0.95, 0), v3(s * 0.122, 0.75, 0.008), v3(s * 0.135, 0.55, 0.012), v3(s * 0.142, 0.4, 0.002), v3(s * 0.15, 0.22, -0.012), v3(s * 0.155, 0.12, -0.02)];
    B.add(tube(lp, [0.105, 0.11, 0.097, 0.07, 0.075, 0.06, 0.052].map((r) => r * bulk), { n: 10, jit: 0.02, k: 160 + s }), hyb ? 'skin' : 'cloth', { auto: ['hips', 'thigh_' + S, 'shin_' + S, 'foot_' + S], soft: 0.04 }, hyb ? 0x3446b0 : PAL.cloth, 0.05);
    // joelheira
    const kn = shell({ c: v3(s * 0.137, 0.54, 0.03), r: [0.08 * bulk, 0.088, 0.07 * bulk], th: [0.12, Math.PI - 0.12], ph: [-0.9, 1.0], nu: 7, nv: 4, thick: 0.02, deform: (p, u, v) => { p.z += 0.025 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI); }, jit: 0.003, k: 170 + s });
    B.add(kn, 'armor', 'shin_' + S, PAL.armorMid);
    B.add(trim(kn.surf, uvLine(0.03, 0.04, 0.97, 0.04, 12), 0.009), 'glowC', 'shin_' + S, 0xffffff, 0);
    B.add(trim(kn.surf, uvLine(0.03, 0.96, 0.97, 0.96, 12), 0.009), 'glowC', 'shin_' + S, 0xffffff, 0);
    const ks = kn.surf(0.5, 0.6);
    B.add(horn(ks.p.clone().addScaledVector(ks.n, -0.01), v3(0, 0.55, 1), 0.11 * bulk, 0.036, { n: 5, segs: 2, bend: v3(0, 0.02, 0), jit: 0.002, k: s }), 'armor', 'shin_' + S, PAL.armorSpike, 0.06);
    const ko = kn.surf(s > 0 ? 0.12 : 0.88, 0.55);
    B.add(horn(ko.p.clone().addScaledVector(ko.n, -0.01), ko.n.clone().add(v3(0, 0.6, 0)), 0.08, 0.028, { n: 4, segs: 2 }), 'armor', 'shin_' + S, PAL.armorSpike, 0.06);
    // greva
    const gp = [v3(s * 0.138, 0.49, 0.014), v3(s * 0.143, 0.36, 0.006), v3(s * 0.15, 0.24, -0.008), v3(s * 0.155, 0.15, -0.018)];
    const gF = frames(gp, v3(0, 0, 1));
    const go = Math.atan2(gF.Y[1].dot(out), gF.X[1].dot(out));
    const gr = tube(gp, [0.086, 0.088, 0.072, 0.068].map((r) => r * bulk), { n: 10, jit: 0.004, k: 180 + s, shape: (t) => 1 + 0.1 * gauss(adiff(t, 0), 0, 0.45) + 0.06 * gauss(adiff(t, Math.PI), 0, 0.6) });
    B.add(gr, 'armor', 'shin_' + S, PAL.armor);
    B.add(trim(gr.surf, uvLine(0, 0.03, 1, 0.03, 22), 0.011), 'glowC', 'shin_' + S, 0xffffff, 0);
    for (const du of [-0.14, 0.14]) B.add(trim(gr.surf, uvLine(du, 0.06, du * 0.7, 0.95, 12), 0.008), 'glowC', 'shin_' + S, 0xffffff, 0);
    B.add(cracks(gr.surf, rand, [[0.02, 0.25, Math.PI / 2 + 0.3, 0.16, 2], [go / TAU, 0.5, 1.3, 0.1, 1], [go / TAU + 0.5, 0.4, 1.8, 0.1, 1]], { w: 0.008, su: 0.5, sv: 0.34 }), 'glowR', 'shin_' + S, 0xffffff, 0);
    [[0.3, 0.1], [0.62, 0.075]].forEach(([v, L], i) => {
      const sp = gr.surf(go / TAU, v);
      B.add(horn(sp.p.clone().addScaledVector(sp.n, -0.008), sp.n.clone().add(v3(0, 0.3, -0.7)), L * bulk, 0.03, { n: 4, segs: 2, k: i + s }), 'armor', 'shin_' + S, PAL.armorSpike, 0.06);
      const si = gr.surf(go / TAU + 0.5, v + 0.1);
      B.add(horn(si.p.clone().addScaledVector(si.n, -0.008), si.n.clone().add(v3(0, 0.3, -0.7)), L * 0.6, 0.022, { n: 4, segs: 2, k: i + s + 5 }), 'armor', 'shin_' + S, PAL.armorSpike, 0.06);
    });
    // tornozeleira com frisos
    const cuff = hloft([[0.15, 0.074, 0.078, 0.073, -0.018, s * 0.155], [0.2, 0.076, 0.08, 0.075, -0.016, s * 0.154]].map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk, r[4], r[5]]), 16, { cap0: false, cap1: false, k: 190 });
    B.add(cuff, 'armor', 'foot_' + S, PAL.armorMid);
    for (const v of [0.12, 0.88]) B.add(trim(cuff.surf, uvLine(0, v, 1, v, 24), 0.012), 'glowC', 'foot_' + S, 0xffffff, 0);
    if (!hyb) {
      const flat = (p) => { if (p.y < 0.004) p.y = 0.004; };
      const solC = C(PAL.sole), bootC = C(PAL.boot);
      const bc = (p) => (p.y < 0.022 ? solC : bootC);
      B.add(hloft([[0.07, 0.07, 0.075, 0.075, -0.02, s * 0.155], [0.15, 0.067, 0.07, 0.068, -0.018, s * 0.155]], 12, { k: 200 }), 'armor', 'foot_' + S, PAL.boot);
      B.add(tube([v3(s * 0.155, 0.075, -0.1), v3(s * 0.157, 0.08, -0.03), v3(s * 0.16, 0.075, 0.05), v3(s * 0.162, 0.062, 0.11)], [[0.072, 0.064], [0.07, 0.07], [0.06, 0.072], [0.048, 0.068]], { n: 10, up: v3(0, 1, 0), offset: flat, jit: 0.002, k: 210 + s }), 'armor', 'foot_' + S, bc);
      const toe = tube([v3(s * 0.162, 0.06, 0.1), v3(s * 0.165, 0.052, 0.16), v3(s * 0.167, 0.04, 0.215)], [[0.05, 0.067], [0.042, 0.064], [0.028, 0.05]], { n: 10, up: v3(0, 1, 0), offset: flat, apex1: 0.01, k: 220 + s });
      B.add(toe, 'armor', 'toe_' + S, bc);
      B.add(trim(toe.surf, uvLine(0.9, 0.15, 0.6, 0.15, 10), 0.008), 'glowC', 'toe_' + S, 0xffffff, 0);
    } else {
      const flat = (p) => { if (p.y < 0.006) p.y = 0.006 + (p.y - 0.006) * 0.1; };
      const paw = blob(v3(s * 0.158, 0.068, 0.0), [0.068, 0.06, 0.11], { detail: 2, jit: 0.004, k: s, deform: flat });
      B.add(paw, 'skin', 'foot_' + S, PAL.skinViolet, 0.06);
      B.add(cracks(paw.surf, rand, [[0.25, 0.75, Math.PI, 0.1, 2], [0.2, 0.8, 0.5, 0.08, 1]], { w: 0.006, su: 0.55, sv: 0.3 }), 'glowC', 'foot_' + S, 0xffffff, 0);
      [-0.042, 0, 0.042].forEach((dx, i) => {
        const b0 = v3(s * 0.158 + dx, 0.045, 0.07), b1 = v3(s * 0.158 + dx * 1.3, 0.035, 0.165);
        B.add(tube([b0, b0.clone().lerp(b1, 0.5).add(v3(0, 0.008, 0)), b1], [0.028, 0.026, 0.021], { n: 7, apex1: 0.01, jit: 0.002, k: i }), 'skin', 'toe_' + S, PAL.skinViolet, 0.06);
        B.add(horn(b1.clone().add(v3(0, 0.004, -0.01)), v3(dx * 2, -0.35, 1), 0.06, 0.014, { n: 4, segs: 3, bend: v3(0, -0.02, 0) }), 'glowC', 'toe_' + S, 0xffffff, 0);
      });
      B.add(horn(v3(s * 0.17, 0.05, -0.09), v3(s * 0.4, -0.3, -1), 0.045, 0.013, { n: 4, segs: 2, bend: v3(0, -0.012, 0) }), 'glowC', 'foot_' + S, 0xffffff, 0);
    }
  }

  // ---------------- chamas (forma híbrida) ----------------
  if (hyb) {
    let seed = 900;
    for (let i = 0; i <= 12; i++) {
      const a = lerp(-1.45, 1.45, i / 12), right = a < 0 ? 1.25 : 1;
      const base = v3(Math.sin(a) * 0.2, 1.47 + Math.cos(a) * 0.1, -0.13 - Math.cos(a) * 0.03);
      const dir = v3(Math.sin(a) * 0.75, 1, -0.45);
      B.add(flameTongue(base, dir, (0.26 + 0.2 * Math.cos(a) ** 2 + 0.06 * rand()) * right, 0.075, seed++, { wind: v3(Math.sin(a) * 0.3, 0.1, -1).normalize(), amp: 0.05 }), 'flame', [['chest', 0.15], ['aura', 0.85]], flameColor, 0);
    }
    for (const [s] of SIDES) for (let i = 0; i < 3; i++) { // labaredas junto à cabeça
      const base = v3(s * (0.1 + i * 0.03), 1.62 + i * 0.05, -0.1 - i * 0.02);
      B.add(flameTongue(base, v3(s * 0.45, 1, -0.5), (s < 0 ? 0.3 : 0.22) + i * 0.04, 0.05, seed++, { wind: v3(s * 0.3, 0, -1).normalize(), amp: 0.04 }), 'flame', [['chest', 0.3], ['aura', 0.4], ['neck', 0.3]], flameColor, 0);
    }
    // cauda: núcleo + labaredas ao longo da cadeia de ossos
    const tb = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'];
    const tpath = [...tb.map((n) => rig.head(n)), rig.tail('tail6')];
    B.add(tube(tpath, tpath.map((_, i) => 0.085 * (1 - i / tpath.length) + 0.01), { n: 6, apex1: 0.03 }), 'flame', { auto: tb, soft: 0.05 }, (p) => flameColor(p, 0, { attributes: { aFlame: { getX: () => 0.35 } } }), 0);
    { const e = tpath[tpath.length - 1], d = e.clone().sub(tpath[tpath.length - 2]).normalize();
      for (let k = 0; k < 3; k++) B.add(flameTongue(e.clone(), d.clone().add(v3(0, 0.3 + k * 0.2, (k - 1) * 0.4)), 0.3 - k * 0.05, 0.06, seed++, { wind: d, amp: 0.05 }), 'flame', 'tail6', flameColor, 0); }
    for (let i = 0; i < tpath.length - 1; i++) {
      const a = tpath[i], b = tpath[i + 1], d = b.clone().sub(a).normalize();
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * TAU + i * 0.7;
        const side = v3(Math.cos(ang), Math.sin(ang) * 0.6 + 0.4, Math.sin(ang) * 0.5 - 0.6).normalize();
        const L = 0.42 * (1 - i / tpath.length) + 0.12;
        B.add(flameTongue(a.clone().lerp(b, k / 4), side.clone().addScaledVector(d, 0.9), L, 0.075 * (1 - i / 9), seed++, { wind: d.clone().add(v3(0, 0.25, -0.2)).normalize(), amp: 0.05 }), 'flame', { auto: tb, soft: 0.05 }, flameColor, 0);
      }
    }
  }

  const built = B.build(mats, hyb ? 'hibrido' : 'humano');
  built.mats = mats;
  built.kind = 'biped';
  return built;
}
