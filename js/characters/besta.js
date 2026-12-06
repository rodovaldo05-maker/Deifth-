// FRUTO PERDIDO | BESTA — formas HUMANA e HÍBRIDA (mesmo esqueleto do guerreiro bípede, logo as
// mesmas animações e coreografias) e COMPLETA (quadrúpede leonino sobre o esqueleto da fera, com cabeça
// e pescoço reposicionados). Estilo facetado procedural, sem texturas.
//  · Humana: armadura branca/preta com frisos vermelhos, ombreiras brancas, braçais pretos com espinhos
//    vermelhos, gema vermelha no peito e na fivela, faixa vermelha na cintura, joelheiras e grevas
//    brancas; cabelo prateado espetado com pontas vermelhas, olhos vermelhos, marcas vermelhas no rosto.
//  · Híbrida: a mesma armadura + chifres vermelhos curvos, juba e barba brancas, presas, braços de pelo
//    branco com garras de marfim, cauda branca com espinhos vermelhos e pés de fera.
//  · Completa: leão branco com chifres vermelhos, máscara vermelha e branca, olhos vermelho-amarelos,
//    mandíbula aberta com presas, juba branca facetada, crista e cauda de energia branca e vermelha,
//    braçadeiras vermelhas e capas vermelhas nas patas com garras de marfim.
// A energia da fúria da Besta é branca e vermelha (nunca fogo): usa a geometria de labareda animada
// com a paleta de energia.
import * as THREE from 'three';
import { v3, TAU, Rig, Builder, hloft, tube, horn, blob, shell, panel, ribbon, cut, sculpt, rng, gauss, adiff, frames, yGradient, Soup, lerp, smooth, clamp } from './kit.js';
import { PAL_B as P, makeMaterials, flameTongue, energyColor } from './materials.js';
import { bipedBones, handFrame, FINGERS, HEAD_C, SIDES } from './biped.js';
import { beastBones } from './beast.js';

const C = (h) => new THREE.Color(h);
const uvLine = (u0, v0, u1, v1, n = 16) => Array.from({ length: n + 1 }, (_, i) => [lerp(u0, u1, i / n), lerp(v0, v1, i / n)]);
const _t = v3();

/** cor por distância a um ponto-base (degradê ao longo de chifres, mechas e tufos): stops = [[t, hex], ...] */
function distGrad(base, L, stops) {
  const cs = stops.map(([t, h]) => [t, C(h)]), out = new THREE.Color(), b = base.clone();
  return (p) => {
    const t = clamp(_t.subVectors(p, b).length() / L, 0, 1);
    for (let i = 0; i < cs.length - 1; i++) if (t <= cs[i + 1][0]) return out.copy(cs[i][1]).lerp(cs[i + 1][1], (t - cs[i][0]) / (cs[i + 1][0] - cs[i][0]));
    return out.copy(cs[cs.length - 1][1]);
  };
}

/** chifre com anéis (sulcos alternados), curvatura quadrática; retorna { geo, base, tip, len } */
function ridgedHorn(base, dir, len, r, { bend = v3(), segs = 9, n = 7, flat = 1, ridge = 0.07, up = v3(0, 1, 0), k = 0, jit = 0.0015 } = {}) {
  const d = dir.clone().normalize(), path = [], radii = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    path.push(base.clone().addScaledVector(d, len * t).addScaledVector(bend, t * t));
    const rr = r * (1 - t) ** 0.8 * (i > 0 && i < segs ? (i % 2 ? 1 - ridge : 1 + ridge) : 1);
    radii.push([rr, rr * flat]);
  }
  const t = tube(path, radii, { n, up, cap0: true, cap1: false, jit, k });
  return { geo: t.soup.geometry(), base: path[0], tip: path[segs], len: path[0].distanceTo(path[segs]) };
}

/** tufo de pelo facetado: lâmina achatada contra a superfície (normal nrm), caída pela gravidade */
function tuft(base, dir, L, w, nrm, { segs = 2, flat = 0.4, droop = 0.18, k = 0, curl } = {}) {
  const d = dir.clone().normalize();
  let up;
  if (nrm) { up = v3().crossVectors(nrm, d); if (up.lengthSq() < 1e-6) up = undefined; else up.normalize(); }
  return horn(base, d, L, w, { n: 4, segs, flat, up, bend: curl || v3(0, -L * droop, 0), jit: 0.0015, k });
}

/** gema vermelha facetada em engaste hexagonal preto */
function gem(B, pos, nrm, r, skin, { mount = true, h = 1.3, rot = 0 } = {}) {
  const n = nrm.clone().normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), rot));
  if (mount) {
    const hex = Array.from({ length: 6 }, (_, i) => [Math.sin(i / 6 * TAU) * r * 1.6, Math.cos(i / 6 * TAU) * r * 1.6 * h]);
    B.add(panel(hex, { thick: r * 0.5, pos: pos.clone().addScaledVector(n, r * 0.12), q, bevel: r * 0.2 }), 'armor', skin, P.black, 0.03);
  }
  B.add(blob(pos.clone().addScaledVector(n, r * 0.55), [r, r * h, r * 0.6], { detail: 0, q }), 'glowR', skin, 0xffffff, 0);
}

// =============================================================================================
// FORMAS BÍPEDES
// =============================================================================================
/** monta a Besta bípede. form: 'humano' | 'hibrido' */
export function buildBestaBiped(form = 'humano', mats = makeMaterials('besta')) {
  const hyb = form === 'hibrido';
  const rig = new Rig(bipedBones(hyb));
  const B = new Builder(rig);
  const rand = rng(hyb ? 515 : 313);
  const bulk = hyb ? 1.15 : 1.07; // a Besta é mais massiva que o Cavalo Demônio
  const front = Math.PI / 2;
  const trimR = (surf, uv, w = 0.011, h = 0.0048) => ribbon(surf, uv, { w, h });

  // ---------------- tronco (macacão preto sob a armadura) e pescoço ----------------
  B.add(hloft([[0.9, 0.16, 0.12, 0.11], [1.0, 0.18, 0.13, 0.12], [1.12, 0.17, 0.12, 0.115], [1.26, 0.18, 0.13, 0.12], [1.4, 0.2, 0.14, 0.13], [1.52, 0.19, 0.13, 0.12], [1.6, 0.1, 0.08, 0.08]].map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk]), 14),
    'cloth', { auto: ['hips', 'spine', 'spine1', 'chest', 'neck'], soft: 0.05 }, P.black);
  const skinC = C(P.skin);
  B.add(tube([v3(0, 1.5, -0.012), v3(0, 1.6, -0.004), v3(0, 1.7, 0.008), v3(0, 1.76, 0.012)], [0.092 * bulk, 0.078 * bulk, 0.068 * bulk, 0.06], { n: 10, jit: 0.02, k: 3 }),
    'skin', { auto: ['chest', 'neck', 'head'], soft: 0.03 }, skinC);
  for (const [s, S] of SIDES) // trapézio largo
    B.add(blob(v3(s * 0.105, 1.588, -0.035), [0.11 * bulk, 0.056, 0.075], { detail: 1, jit: 0.004, k: s }), 'skin', { auto: ['chest', 'neck', 'clavicle_' + S], soft: 0.04 }, skinC);

  // ---------------- cabeça ----------------
  const Hc = HEAD_C;
  const hc = v3(0, Hc.y + 0.05, Hc.z - 0.006), hr = [0.096, 0.119, 0.108], ML = -0.1;
  const headDeform = (p, d) => {
    if (d.y < 0) { const c = Math.sqrt(Math.max(0.05, 1 - d.y * d.y)); const k = lerp(1, 1 / Math.max(0.5, c), 0.84); p.x *= k; p.z *= k; }
    const fr = smooth(0.15, 0.7, d.z);
    if (p.z > 0.072) p.z = 0.072 + (p.z - 0.072) * 0.5;
    p.z += 0.016 * fr * gauss(p.y, -0.012, 0.013) * (1 - 0.5 * gauss(p.x, 0, 0.014)); // arco das sobrancelhas
    p.z -= 0.011 * fr * gauss(p.y, -0.04, 0.012) * (gauss(p.x, 0.04, 0.017) + gauss(p.x, -0.04, 0.017));
    const cb = gauss(p.y, -0.07, 0.016) * (gauss(p.x, 0.064, 0.02) + gauss(p.x, -0.064, 0.02)) * fr; // maçãs do rosto
    p.z += 0.01 * cb; p.x += Math.sign(p.x) * 0.008 * cb;
    p.x *= 1 + 0.08 * gauss(p.y, -0.09, 0.02) * (1 - fr); // mandíbula quadrada
    if (p.z < 0) p.z *= 1.05;
    if (p.y < ML) p.y = ML + (p.y - ML) * 0.1;
  };
  const head = blob(hc, hr, { detail: 3, deform: headDeform, jit: 0.0012, k: 2 });
  const onDir = (d) => { d = d.clone().normalize(); return head.surf(Math.atan2(d.z, d.x) / TAU, Math.asin(clamp(d.y, -1, 1)) / Math.PI + 0.5); };
  const vOf = (y) => Math.asin(clamp((y - 0.05) / hr[1], -0.99, 0.99)) / Math.PI + 0.5;
  const onHead = (t, y) => head.surf(t / TAU, vOf(y));
  B.add(head, 'skin', 'head', skinC, 0.07);
  const jawRings = [[-0.035, 0.09, 0.078, 0.042], [-0.068, 0.092, 0.084, 0.034], [-0.098, 0.074, 0.083, 0.026], [-0.123, 0.05, 0.077, 0.02], [-0.139, 0.03, 0.062, 0.015]];
  const jaw = hloft(jawRings.map(([y, rx, rf, rb]) => [Hc.y + y, rx, rf, rb, Hc.z + 0.002]), 18, { sq: 0.3, jit: 0.0012, k: 9 });
  B.add(jaw, 'skin', 'jaw', skinC, 0.06);
  B.add(blob(v3(0, Hc.y - 0.06, Hc.z + 0.025), [0.058, 0.026, 0.04], { detail: 1 }), 'skin', 'head', P.mouth, 0);
  for (let i = -3; i <= 3; i++) { // dentes; caninos longos (presas) na híbrida
    const t = front + i * 0.16, fang = Math.abs(i) === 2;
    const up = onHead(t, -0.05).p.addScaledVector(v3(Math.cos(t), 0, Math.sin(t)), -0.012);
    B.add(horn(up, v3(0, -1, 0.1), fang ? (hyb ? 0.04 : 0.019) : 0.013, fang ? 0.008 : 0.006, { n: 4, segs: fang ? 2 : 1, bend: v3(0, 0, fang ? 0.004 : 0) }), 'bone', 'head', P.teeth, 0.03);
    const lo = jaw.surf(t / TAU, 0.02).p.addScaledVector(v3(Math.cos(t), 0, Math.sin(t)), -0.012);
    B.add(horn(lo, v3(0, 1, 0.1), Math.abs(i) === 3 && hyb ? 0.03 : 0.011, 0.0055, { n: 4, segs: 1 }), 'bone', 'jaw', P.teeth, 0.03);
  }
  { // nariz (cunha facetada)
    const zf = onHead(front, -0.005).p.z - Hc.z;
    const Q = (x, y, z) => v3(x, Hc.y + y, Hc.z + zf + z - 0.1);
    const T = Q(0, 0.036, 0.098), TL = Q(0.014, 0.018, 0.097), TR = Q(-0.014, 0.018, 0.097), Tip = Q(0, -0.022, 0.13), NL = Q(0.027, -0.03, 0.102), NR = Q(-0.027, -0.03, 0.102), Bb = Q(0, -0.034, 0.11);
    const S = new Soup(), hint = Q(0, 0, 0.08);
    S.tri(T, TL, Tip, hint); S.tri(T, Tip, TR, hint); S.tri(TL, NL, Tip, hint); S.tri(TR, Tip, NR, hint); S.tri(NL, Bb, Tip, hint); S.tri(NR, Tip, Bb, hint);
    B.add(S, 'skin', 'head', P.skin, 0.05);
  }
  for (const [s] of SIDES) {
    // olhos vermelhos luminosos com brilho central quente, inclinados (expressão feroz)
    const e = onHead(front - s * 0.4, 0.013);
    const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), e.n).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), s * 0.24));
    B.add(blob(e.p.clone().addScaledVector(e.n, -0.003), [0.025, 0.013, 0.008], { detail: 0, q }), 'skin', 'head', 0x24100e, 0.02);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.0004), [0.0168, 0.0074, 0.006], { detail: 1, q }), 'glowR', 'head', 0xffffff, 0);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.0032), [0.0052, 0.0046, 0.003], { detail: 0, q }), 'eye', 'head', 0xffffff, 0);
    // sobrancelhas prateadas grossas
    const bp = [[0.11, 0.036], [0.36, 0.047], [0.7, 0.064]].map(([a, y]) => { const r = onHead(front - s * a, y); return r.p.addScaledVector(r.n, 0.003); });
    B.add(tube(bp, [[0.0085, 0.0055], [0.0095, 0.006], [0.004, 0.003]], { n: 4, up: v3(0, 1, 0), cap1: true }), 'hair', 'head', P.hairShade, 0.04);
    // marcas vermelhas: duas listras na maçã do rosto + uma sob o olho
    for (const [o, l] of [[0, 1], [0.12, 0.85]]) {
      const a0 = front - s * (0.62 + o), a1 = front - s * (0.42 + o);
      B.add(ribbon(head.surf, uvLine(a0 / TAU, vOf(-0.012 - o * 0.1), a1 / TAU, vOf(-0.05 - o * 0.12) * l + vOf(-0.012) * (1 - l), 8), { w: 0.0075, w1: 0.0025, h: 0.002, lift: -0.0004 }), 'paint', 'head', P.red, 0.03);
    }
    B.add(ribbon(head.surf, uvLine((front - s * 0.3) / TAU, vOf(-0.002), (front - s * 0.5) / TAU, vOf(-0.006), 6), { w: 0.005, w1: 0.002, h: 0.0018, lift: -0.0004 }), 'paint', 'head', P.red, 0.03);
    // orelhas: humanas / pontudas e peludas na híbrida
    const ea = onHead(s > 0 ? 0 : Math.PI, 0.0);
    if (hyb) B.add(tuft(ea.p.clone().addScaledVector(ea.n, -0.004), v3(s * 0.8, 0.45, -0.4), 0.1, 0.026, v3(0, 0, 1), { segs: 3, flat: 0.35, curl: v3(0, 0.015, -0.01) }), 'fur', 'head', P.fur, 0.05);
    else B.add(blob(ea.p.clone().addScaledVector(ea.n, 0.004), [0.011, 0.031, 0.021], { detail: 1, jit: 0.002 }), 'skin', 'head', P.skinDark, 0.05);
  }

  // ---------------- cabelo prateado espetado com pontas vermelhas ----------------
  {
    const g = head.geo.clone(); const pa = g.attributes.position; const tmp = v3();
    for (let i = 0; i < pa.count; i++) { tmp.fromBufferAttribute(pa, i); const d = tmp.clone().sub(hc).normalize(); tmp.addScaledVector(d, 0.006); pa.setXYZ(i, tmp.x, tmp.y, tmp.z); }
    const capG = cut(g, (c) => { const y = c.y - Hc.y, z = c.z - Hc.z; return (z > 0.03 && y < 0.078) || (y < 0.028 && z > -0.035) || y < -0.03 || (z > 0.066 && y < 0.094); });
    B.add(capG, 'hair', 'head', yGradient([[Hc.y + 0.0, P.hairShade], [Hc.y + 0.12, P.hair]]), 0.05);
    const dirOf = (az, el) => v3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const spikes = [];
    // franja: mechas caindo sobre a testa (para frente e para baixo) e topete erguido atrás delas
    for (let i = 0; i < 6; i++) { const az = (i - 2.5) * 0.24; spikes.push({ az, el: 0.5, dir: v3(Math.sin(az) * 0.9, -0.25, 1), L: 0.075 + 0.02 * (2.5 - Math.abs(i - 2.5)), r: 0.024, bend: v3(Math.sin(az) * 0.012, -0.03, -0.006) }); }
    for (let i = 0; i < 5; i++) { const az = (i - 2) * 0.3; spikes.push({ az, el: 0.78, dir: v3(Math.sin(az) * 0.6, 1, 0.42), L: 0.12 + 0.035 * (2 - Math.abs(i - 2)), r: 0.027, bend: v3(Math.sin(az) * 0.02, 0.0, -0.06) }); }
    // coroa, laterais e nuca: fileiras varridas para trás e para cima
    for (const [el, n, L, up, a0] of [[1.12, 5, 0.2, 0.85, 0.6], [0.8, 8, 0.25, 0.5, 0.75], [0.42, 10, 0.24, 0.12, 1.15], [0.05, 9, 0.19, -0.25, 1.45], [-0.3, 7, 0.15, -0.55, 1.75]]) {
      for (let j = 0; j < n; j++) {
        const az = lerp(a0, TAU - a0, n === 1 ? 0.5 : j / (n - 1)) + (rand() - 0.5) * 0.15;
        const d = dirOf(az, el);
        spikes.push({ az, el, dir: v3(d.x * 1.25, d.y * 0.5 + up, d.z * 0.45 - 0.85), L: L * (0.85 + 0.3 * rand()), r: 0.03 * (0.9 + 0.25 * rand()), bend: v3(d.x * 0.02, 0.025 * up - 0.02, -0.03) });
      }
    }
    spikes.forEach((sp, i) => {
      const L = sp.L * (hyb ? 1.22 : 1);
      const r = onDir(dirOf(sp.az, sp.el));
      const base = r.p.clone().addScaledVector(r.n, -0.008);
      const up = v3().crossVectors(r.n, sp.dir).normalize(); // lâmina larga rente ao couro cabeludo
      const g2 = horn(base, sp.dir, L, sp.r * (hyb ? 1.12 : 1), { n: 4, segs: 3, flat: 0.55, bend: sp.bend.clone().multiplyScalar(hyb ? 1.3 : 1), up, jit: 0.002, k: i });
      const col = distGrad(base, L, [[0, P.hairShade], [0.22, P.hair], [0.6, P.hair], [0.78, P.red], [1, P.redBright]]);
      const back = base.y > Hc.y + 0.08 && base.z < Hc.z - 0.02;
      B.add(g2, 'hair', back ? { auto: ['head', 'hair1', 'hair2'], soft: 0.035 } : 'head', col, 0.05);
    });
  }

  if (hyb) {
    // chifres vermelhos curvos: saem das têmporas para fora, sobem e curvam para frente
    for (const [s] of SIDES) {
      const b = onHead(front - s * 0.66, 0.098);
      const base = b.p.clone().addScaledVector(b.n, -0.01);
      const h = ridgedHorn(base, v3(s * 0.9, 0.42, -0.2), 0.3, 0.044, { bend: v3(s * 0.02, 0.19, 0.17), segs: 10, n: 7, k: s });
      B.add(h.geo, 'paint', 'head', distGrad(base, h.len, [[0, P.hornBase], [0.3, P.horn], [0.85, P.horn], [1, P.hornTip]]), 0.04);
    }
    // barba branca ao longo da mandíbula
    for (let i = 0; i <= 14; i++) {
      const t = front + (i / 14 - 0.5) * 2.7, v = 0.4 + 0.55 * (1 - Math.abs(i / 14 - 0.5) * 2) ** 0.5;
      const r = jaw.surf(t / TAU, Math.min(0.95, v));
      const L = 0.05 + 0.035 * (1 - Math.abs(i / 14 - 0.5) * 2) + 0.015 * rand();
      const base = r.p.clone().addScaledVector(r.n, -0.004);
      B.add(tuft(base, r.n.clone().add(v3(0, -1.5, 0.15)), L, 0.018, r.n, { k: i }), 'fur', 'jaw', distGrad(base, L, [[0, P.furMid], [1, 0xffffff]]), 0.08);
    }
    for (const [s] of SIDES) for (let i = 0; i < 6; i++) { // costeletas
      const r = onHead(front - s * (1.0 + i * 0.13), -0.045 + i * 0.012);
      const base = r.p.clone().addScaledVector(r.n, -0.004);
      B.add(tuft(base, r.n.clone().add(v3(0, -0.9, -0.5)), 0.05, 0.017, r.n, { k: i + 20 }), 'fur', 'head', distGrad(base, 0.05, [[0, P.furMid], [1, 0xffffff]]), 0.08);
    }
    // juba: anéis de tufos em volta do pescoço e sobre os ombros, atrás da cabeça
    const mane = [[1.74, 0.105, 0.8, 0.11, 14, ['head', 'neck']], [1.66, 0.14, 0.62, 0.14, 18, ['head', 'neck', 'chest']], [1.585, 0.185, 0.45, 0.15, 20, ['neck', 'chest']], [1.535, 0.225, 0.3, 0.12, 18, ['chest', 'clavicle_L', 'clavicle_R']]];
    mane.forEach(([y, R, a0, L, n, bones], ri) => {
      for (let j = 0; j < n; j++) {
        const a = lerp(a0, TAU - a0, j / (n - 1)) + (rand() - 0.5) * 0.08; // a = 0 é a frente (garganta livre)
        const rad = v3(Math.sin(a), 0, Math.cos(a));
        const base = v3(rad.x * R * bulk, y, rad.z * R * 0.85 - 0.02);
        const LL = L * (0.85 + 0.3 * rand()) * (1 - 0.25 * Math.abs(Math.cos(a)) * (ri === 3 ? 1 : 0));
        const dir = rad.clone().multiplyScalar(0.9).add(v3(0, -0.75 + ri * 0.08, -0.35));
        B.add(tuft(base, dir, LL, 0.035, rad, { segs: 3, k: ri * 40 + j, droop: 0.25 }), 'fur', { auto: bones, soft: 0.05 }, distGrad(base, LL, [[0, P.furShade], [0.4, P.fur], [1, 0xffffff]]), 0.08);
      }
    });
  }

  // ---------------- braços ----------------
  const armFur = yGradient([[0.9, P.furMid], [1.2, P.fur], [1.5, P.fur]]);
  for (const [s, S] of SIDES) {
    const out = v3(s, 0, 0);
    const path = [v3(s * 0.17, 1.53, -0.01), v3(s * 0.235, 1.505, -0.01), v3(s * 0.272, 1.36, -0.006), v3(s * 0.315, 1.205, -0.005), v3(s * 0.342, 1.075, 0.004), v3(s * 0.367, 0.958, 0.013)];
    const R = [0.082, 0.09, 0.088, 0.068, 0.065, 0.05].map((r) => r * bulk);
    const arm = tube(path, R, { n: 10, jit: 0.02, k: 30 + s, shape: (t, i) => (i === 2 ? 1 + 0.16 * gauss(adiff(t, 0), 0, 0.7) + 0.09 * gauss(adiff(t, Math.PI), 0, 0.8) : 1) });
    const armSkin = { auto: ['clavicle_' + S, 'upperArm_' + S, 'foreArm_' + S, 'hand_' + S], soft: 0.03 };
    B.add(arm, hyb ? 'fur' : 'cloth', armSkin, hyb ? armFur : P.black, 0.06);
    B.add(blob(v3(s * 0.25, 1.46, -0.005), [0.092 * bulk, 0.1, 0.09 * bulk], { detail: 1, jit: 0.004, k: s * 2 }), hyb ? 'fur' : 'cloth', { auto: ['clavicle_' + S, 'upperArm_' + S], soft: 0.04 }, hyb ? P.fur : P.black, 0.06);
    if (hyb) { // tufos de pelo no braço, no cotovelo e saindo do braçal
      for (let i = 0; i < 9; i++) {
        const v = 0.42 + 0.14 * (i / 8), u = (s > 0 ? 0 : 0.5) + (i / 8 - 0.5) * 0.7;
        const sp = arm.surf(u, v);
        const base = sp.p.clone().addScaledVector(sp.n, -0.006);
        B.add(tuft(base, sp.n.clone().add(v3(0, -1.6, -0.25)), 0.06 + 0.02 * rand(), 0.022, sp.n, { k: i + 70 }), 'fur', armSkin, distGrad(base, 0.07, [[0, P.furMid], [1, 0xffffff]]), 0.08);
      }
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU, F = frames([path[4], path[5]]);
        const rd = F.X[1].clone().multiplyScalar(Math.cos(a)).addScaledVector(F.Y[1], Math.sin(a));
        const base = v3(s * 0.364, 0.968, 0.013).addScaledVector(rd, 0.058 * bulk);
        B.add(tuft(base, rd.clone().multiplyScalar(0.5).add(v3(s * 0.05, -1, 0.03)), 0.045, 0.02, rd, { k: i + 90 }), 'fur', [['foreArm_' + S, 0.5], ['hand_' + S, 0.5]], P.fur, 0.08);
      }
    }

    // ombreira branca em três lâminas com frisos vermelhos e aletas
    const th = s > 0 ? [-1.85, 1.85] : [Math.PI - 1.85, Math.PI + 1.85];
    const flare = (sc) => (p, u, v) => { const k = 1 + sc * (1 - v); p.x *= k; p.z *= k; };
    const sc = v3(s * 0.26, 1.505, -0.012);
    const main = shell({ c: sc, r: [0.17 * bulk, 0.135, 0.162 * bulk], th, ph: [-0.45, Math.PI / 2 - 0.02], nu: 10, nv: 5, thick: 0.032, deform: flare(0.12), jit: 0.004, k: 40 + s });
    const l1 = shell({ c: sc.clone().add(v3(s * 0.016, -0.055, 0)), r: [0.185 * bulk, 0.115, 0.172 * bulk], th: [th[0] + 0.08, th[1] - 0.08], ph: [-0.95, -0.25], nu: 10, nv: 2, thick: 0.022, deform: flare(0.08) });
    const l2 = shell({ c: sc.clone().add(v3(s * 0.032, -0.105, 0)), r: [0.19 * bulk, 0.105, 0.178 * bulk], th: [th[0] + 0.22, th[1] - 0.22], ph: [-1.05, -0.45], nu: 9, nv: 2, thick: 0.02, deform: flare(0.06) });
    const pW1 = [['clavicle_' + S, 0.4], ['upperArm_' + S, 0.6]], pW2 = [['clavicle_' + S, 0.2], ['upperArm_' + S, 0.8]];
    const whiteSh = yGradient([[1.3, P.whiteShade], [1.48, P.whiteMid], [1.62, P.white]]);
    B.add(main, 'paint', pW1, whiteSh, 0.035); B.add(l1, 'armor', pW2, P.blackMid); B.add(l2, 'paint', pW2, whiteSh, 0.035);
    for (const [sh, w] of [[main, pW1], [l2, pW2]]) B.add(trimR(sh.surf, uvLine(0.02, 0.035, 0.98, 0.035, 20), 0.014), 'paint', w, P.red, 0.03);
    B.add(trimR(l1.surf, uvLine(0.02, 0.05, 0.98, 0.05, 20), 0.008), 'paint', pW2, P.redDark, 0.03);
    B.add(trimR(main.surf, uvLine(0.035, 0.05, 0.035, 0.9, 10), 0.012), 'paint', pW1, P.red, 0.03);
    B.add(trimR(main.surf, uvLine(0.965, 0.05, 0.965, 0.9, 10), 0.012), 'paint', pW1, P.red, 0.03);
    B.add(trimR(main.surf, uvLine(0.12, 0.42, 0.88, 0.42, 18), 0.007), 'paint', pW1, P.redDark, 0.03);
    [[0.5, 0.72, 0.11], [0.32, 0.6, 0.085], [0.68, 0.6, 0.085]].forEach(([u, v, L], i) => { // aletas brancas de ponta vermelha
      const sp = main.surf(u, v);
      const base = sp.p.clone().addScaledVector(sp.n, -0.012);
      const d = sp.n.clone().add(v3(0, 0.55, 0)).add(out.clone().multiplyScalar(0.35));
      B.add(horn(base, d, L * bulk, 0.034, { n: 4, segs: 2, flat: 0.32, up: v3(0, 0, 1), bend: v3(s * 0.01, 0.01, -0.02), k: i + s * 10 }), 'paint', pW1, distGrad(base, L * bulk, [[0, P.white], [0.6, P.white], [0.8, P.red], [1, P.redBright]]), 0.04);
    });

    // braçal preto com espinhos vermelhos
    const bPath = [v3(s * 0.311, 1.228, -0.006), v3(s * 0.322, 1.16, -0.004), v3(s * 0.342, 1.07, 0.004), v3(s * 0.358, 0.99, 0.01), v3(s * 0.364, 0.962, 0.013)];
    const F = frames(bPath, v3(0, 0, 1));
    const to = Math.atan2(F.Y[2].dot(out), F.X[2].dot(out));
    const brac = tube(bPath, [0.088, 0.084, 0.078, 0.07, 0.068].map((r) => r * bulk), { n: 10, jit: 0.004, k: 60 + s, shape: (t) => 1 + 0.12 * gauss(adiff(t, to), 0, 0.5) + 0.04 * gauss(adiff(t, to + Math.PI), 0, 0.6) });
    B.add(brac, 'armor', 'foreArm_' + S, P.black, 0.04);
    const uo = to / TAU;
    for (const v of [0.05, 0.96]) B.add(trimR(brac.surf, uvLine(0, v, 1, v, 24), 0.014), 'paint', 'foreArm_' + S, P.red, 0.03);
    for (const du of [-0.09, 0.09]) B.add(trimR(brac.surf, uvLine(uo + du, 0.1, uo + du * 0.8, 0.9, 12), 0.007), 'armor', 'foreArm_' + S, P.blackEdge, 0.03);
    [[0.16, 0.1], [0.38, 0.115], [0.6, 0.1], [0.82, 0.075]].forEach(([v, L], i) => {
      const sp = brac.surf(uo, v);
      const base = sp.p.clone().addScaledVector(sp.n, -0.008);
      B.add(horn(base, sp.n.clone().add(v3(0, 0.55, -0.25)), L * bulk, 0.03, { n: 4, segs: 2, jit: 0.002, k: i * 7 + s, bend: v3(0, 0.012, 0) }), 'paint', 'foreArm_' + S, distGrad(base, L * bulk, [[0, P.redDark], [0.4, P.red], [1, P.redBright]]), 0.04);
    });

    // mão: luva preta com protetor branco nos nós / pata de pelo branco com garras de marfim
    const { W, dH, K } = handFrame(s);
    const hPath = [W.clone().addScaledVector(dH, -0.012), W.clone().addScaledVector(dH, 0.03), W.clone().addScaledVector(dH, 0.065), K.clone().addScaledVector(dH, 0.004)];
    const hand = tube(hPath, [[0.056, 0.035], [0.062, 0.037], [0.062, 0.032], [0.056, 0.025]].map(([a, b]) => [a * bulk, b * bulk]), { n: 8, jit: 0.002, k: 80 + s, shape: (t) => 1 + 0.08 * Math.abs(Math.sin(t)) });
    B.add(hand, hyb ? 'fur' : 'cloth', 'hand_' + S, hyb ? P.fur : P.black, 0.05);
    if (!hyb) {
      B.add(trimR(hand.surf, uvLine(0, 0.08, 1, 0.08, 16), 0.009), 'paint', 'hand_' + S, P.red, 0.02);
      for (const z of [-0.024, 0, 0.024]) B.add(blob(K.clone().add(v3(s * 0.014, 0.004, z)), [0.014, 0.012, 0.011], { detail: 0 }), 'paint', 'hand_' + S, P.white, 0.04);
    }
    const fingerCol = hyb ? P.fur : P.blackMid;
    for (const [f, , , , sc2] of [...FINGERS, ['thumb', 0, 0, 0, 1.12]]) {
      for (let k = 1; k <= 3; k++) {
        const e = rig.get(`${f}${k}_${S}`);
        const dir = e.tail.clone().sub(e.head).normalize();
        const r = [0.0158, 0.0146, 0.0132][k - 1] * sc2 * bulk;
        const a = e.head.clone().addScaledVector(dir, -r * 0.6), b = e.tail.clone().addScaledVector(dir, k === 3 ? 0 : r * 0.3);
        B.add(tube([a, a.clone().lerp(b, 0.5), b], [r, r * 1.04, r * 0.92], { n: 6, apex1: k === 3 ? r * 0.8 : 0, jit: 0.001, k: k * 13 }), hyb ? 'fur' : 'cloth', e.name, fingerCol, 0.05);
        if (k === 1 && !hyb && f !== 'thumb') B.add(blob(e.head.clone().addScaledVector(dir, 0.016).add(v3(s * 0.009, 0, 0)), [0.012, 0.018, 0.012], { detail: 0 }), 'paint', e.name, P.white, 0.04);
        if (k === 3 && hyb) { const base = e.tail.clone().addScaledVector(dir, -0.004); B.add(horn(base, dir, 0.042, r * 0.9, { n: 4, segs: 3, bend: v3(-s * 0.006, -0.014, 0) }), 'bone', e.name, distGrad(base, 0.042, [[0, P.ivoryDark], [0.4, P.ivory], [1, 0xffffff]]), 0.03); }
      }
    }
  }

  // ---------------- peitoral branco, gema, colarinho, abdômen ----------------
  const keel = (t, i, lo, hi) => (i >= lo && i <= hi ? 0.06 * gauss(adiff(t, front), 0, 0.16) : 0);
  const chest = hloft([[1.27, 0.195, 0.132, 0.122], [1.33, 0.218, 0.152, 0.132], [1.41, 0.238, 0.166, 0.14], [1.49, 0.244, 0.164, 0.142], [1.545, 0.23, 0.144, 0.134], [1.585, 0.174, 0.108, 0.112], [1.6, 0.112, 0.087, 0.092]].map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk]), 28, {
    f: (t, i) => 1 + keel(t, i, 1, 4) + (i === 2 || i === 3 ? 0.05 * (gauss(adiff(t, front - 0.6), 0, 0.35) + gauss(adiff(t, front + 0.6), 0, 0.35)) : 0),
    dy: (t, i) => (i === 0 ? -0.024 * gauss(adiff(t, front), 0, 0.6) : 0), jit: 0.003, k: 100,
  });
  B.add(chest, 'paint', 'chest', yGradient([[1.27, P.whiteMid], [1.42, P.white], [1.6, P.white]]), 0.035);
  const cv = (y) => (y - 1.27) / (1.6 - 1.27);
  B.add(trimR(chest.surf, uvLine(0, 0.045, 1, 0.045, 48), 0.016), 'paint', 'chest', P.red, 0.03); // barra inferior
  B.add(trimR(chest.surf, uvLine(0, 0.035, 1, 0.035, 48), 0.006), 'armor', 'chest', P.black, 0.02);
  // V preto do esterno até os ombros, com filetes vermelhos, e linha central
  for (const [s] of [[1], [-1]]) {
    const u1 = 0.25 - s * 0.14;
    B.add(trimR(chest.surf, uvLine(0.25 - s * 0.012, cv(1.455), u1, cv(1.575), 12), 0.02), 'armor', 'chest', P.black, 0.03);
    B.add(trimR(chest.surf, uvLine(0.25 - s * 0.03, cv(1.445), u1 + s * 0.035, cv(1.56), 12), 0.006), 'paint', 'chest', P.red, 0.03);
    B.add(trimR(chest.surf, uvLine(0.25 - s * 0.075, cv(1.33), 0.25 - s * 0.18, cv(1.4), 10), 0.007), 'paint', 'chest', P.redDark, 0.03);
  }
  B.add(trimR(chest.surf, uvLine(0.25, cv(1.42), 0.25, cv(1.29), 10), 0.012), 'armor', 'chest', P.black, 0.03);
  B.add(trimR(chest.surf, uvLine(0.75, 0.08, 0.75, 0.9, 14), 0.02), 'armor', 'chest', P.black, 0.03); // dorso
  { const g = chest.surf(0.25, cv(1.465)); gem(B, g.p, g.n, 0.026 * bulk, 'chest'); }
  { // colarinho preto alto, aberto na frente, com friso vermelho
    const col = shell({ c: v3(0, 1.615, -0.008), r: [0.136 * bulk, 0.052, 0.12 * bulk], th: [front + 0.42, front + TAU - 0.42], ph: [-0.9, 0.9], nu: 14, nv: 2, thick: 0.018, deform: (p, u, v) => { const k = 1 - 0.12 * (v - 0.5); p.x *= k; p.z *= k; }, jit: 0.002, k: 7 });
    B.add(col, 'armor', [['chest', 0.6], ['neck', 0.4]], P.blackMid);
    B.add(trimR(col.surf, uvLine(0.01, 0.94, 0.99, 0.94, 24), 0.009), 'paint', [['chest', 0.6], ['neck', 0.4]], P.red, 0.03);
  }
  [[1.275, 1.185, 0.196, 0.189, 0.14, 0.134, 'spine1'], [1.197, 1.107, 0.188, 0.182, 0.134, 0.13, [['spine1', 0.5], ['spine', 0.5]]], [1.118, 1.035, 0.182, 0.18, 0.13, 0.133, 'spine']].forEach(([y0, y1, rx0, rx1, rz0, rz1, w], i) => {
    const ab = hloft([[y0, rx0 * bulk, rz0 * bulk, 0.128 * bulk], [lerp(y0, y1, 0.55), (rx0 + rx1) / 2 * bulk * 1.015, (rz0 + rz1) / 2 * bulk * 1.035, 0.128 * bulk], [y1, rx1 * bulk, rz1 * bulk, 0.125 * bulk]], 24, {
      f: (t) => 1 + 0.05 * gauss(adiff(t, front), 0, 0.15), dy: (t) => -0.024 * gauss(adiff(t, front), 0, 0.55), cap0: false, cap1: false, jit: 0.002, k: 120 + i * 5,
    });
    B.add(ab, 'armor', w, i === 1 ? P.blackMid : P.black);
    B.add(ribbon(ab.surf, uvLine(0.06, 0.9, 0.44, 0.9, 20), { w: 0.01, h: 0.004 }), 'armor', w, P.blackEdge, 0.03);
    B.add(ribbon(ab.surf, uvLine(0.25, 0.15, 0.25, 0.85, 6), { w: 0.006, h: 0.003 }), 'armor', w, P.blackEdge, 0.03);
  });

  // ---------------- faixa vermelha na cintura com nó e pontas, fivela com gema ----------------
  {
    const sash = hloft([[1.078, 0.198 * bulk, 0.149 * bulk, 0.14 * bulk], [1.04, 0.206 * bulk, 0.156 * bulk, 0.146 * bulk], [0.998, 0.204 * bulk, 0.155 * bulk, 0.145 * bulk], [0.955, 0.198 * bulk, 0.15 * bulk, 0.142 * bulk]], 30, { f: (t, i) => 1 + 0.025 * Math.sin(t * 11 + i * 1.7), jit: 0.003, k: 140 });
    B.add(sash, 'cloth', 'hips', yGradient([[0.955, P.redDark], [1.0, P.red], [1.06, P.red], [1.078, P.redDark]]), 0.08);
    const kn = v3(0.172 * bulk, 1.012, 0.095 * bulk);
    B.add(blob(kn, [0.04, 0.034, 0.032], { detail: 1, jit: 0.004, k: 3 }), 'cloth', 'hips', P.red, 0.08);
    const tailSkin = (p) => { const k = smooth(0.98, 0.7, p.y) * 0.65; return [['hips', 1 - k], ['thigh_L', k]]; };
    [[0, 0.62, 0.042], [0.035, 0.7, 0.036]].forEach(([dz, y1, w], i) => {
      const pth = [kn.clone().add(v3(0.005, -0.02, dz)), v3(0.192 * bulk, 0.88, 0.1 * bulk + dz), v3(0.205 * bulk, (0.88 + y1) / 2 + 0.01, 0.098 * bulk + dz * 1.4), v3(0.212 * bulk, y1, 0.09 * bulk + dz * 1.8)];
      const st = tube(pth, [[w * 0.6, 0.01], [w, 0.009], [w * 1.08, 0.008], [w * 1.1, 0.007]], { n: 6, up: v3(0.8, 0, -0.6), jit: 0.002, k: 150 + i });
      B.add(st, 'cloth', tailSkin, i ? P.redDark : P.red, 0.08);
    });
    const hex = (r) => Array.from({ length: 6 }, (_, i) => [Math.sin(i / 6 * TAU) * r, Math.cos(i / 6 * TAU) * r * 1.08]);
    const bz = 0.157 * bulk;
    B.add(panel(hex(0.072), { thick: 0.014, pos: v3(0, 1.016, bz), bevel: 0.006 }), 'paint', 'hips', P.white, 0.03);
    B.add(panel(hex(0.054), { thick: 0.012, pos: v3(0, 1.016, bz + 0.008), bevel: 0.004 }), 'armor', 'hips', P.black, 0.03);
    gem(B, v3(0, 1.016, bz + 0.016), v3(0, 0, 1), 0.02 * bulk, 'hips', { mount: false });
  }
  // faldas brancas com friso vermelho
  const plate = (outline, opts, w, col = P.white, trim = P.red) => {
    const pn = panel(outline, opts);
    B.add(pn, 'paint', w, col, 0.035);
    const N = 48;
    const uv = Array.from({ length: N + 1 }, (_, i) => { const [u, v] = pn.edge(i / N); return [lerp(u, 0.5, 0.085), lerp(v, 0.55, 0.055)]; });
    B.add(ribbon(pn.surf, uv, { w: 0.011, h: 0.0042 }), 'paint', w, trim, 0.02);
    return pn;
  };
  plate([[-0.09, 0], [0.09, 0], [0.074, -0.24], [0, -0.33], [-0.074, -0.24]], { thick: 0.016, bend: 0.25, pos: v3(0, 0.962, 0.158 * bulk), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0)) }, [['hips', 0.7], ['thigh_L', 0.15], ['thigh_R', 0.15]], P.white);
  for (const [s, S] of SIDES) {
    const w = [['hips', 0.45], ['thigh_' + S, 0.55]];
    plate([[-0.08, 0], [0.078, 0], [0.064, -0.25], [-0.068, -0.225]], { thick: 0.014, bend: 0.2, pos: v3(s * 0.158 * bulk, 0.955, 0.09 * bulk), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.16, s * 0.82, 0, 'YXZ')) }, w, P.white);
    plate([[-0.085, 0], [0.085, 0], [0.07, -0.24], [-0.074, -0.21]], { thick: 0.013, bend: 0.2, pos: v3(s * 0.196 * bulk, 0.93, 0.012), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, s * 1.35, 0, 'YXZ')) }, w, P.whiteMid, P.redDark);
  }
  plate([[-0.095, 0], [0.095, 0], [0.065, -0.2], [-0.065, -0.2]], { thick: 0.014, bend: 0.22, pos: v3(0, 0.958, -0.146 * bulk), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, Math.PI, 0, 'YXZ')) }, 'hips', P.whiteMid);

  // ---------------- pernas, joelheiras e grevas brancas, botas / pés de fera ----------------
  for (const [s, S] of SIDES) {
    const out = v3(s, 0, 0);
    const lp = [v3(s * 0.1, 1.03, 0), v3(s * 0.11, 0.95, 0), v3(s * 0.122, 0.75, 0.008), v3(s * 0.135, 0.55, 0.012), v3(s * 0.142, 0.4, 0.002), v3(s * 0.15, 0.22, -0.012), v3(s * 0.155, 0.12, -0.02)];
    B.add(tube(lp, [0.11, 0.115, 0.1, 0.072, 0.078, 0.062, 0.054].map((r) => r * bulk), { n: 10, jit: 0.02, k: 160 + s }), 'cloth', { auto: ['hips', 'thigh_' + S, 'shin_' + S, 'foot_' + S], soft: 0.04 }, P.black, 0.05);
    // joelheira
    const kn = shell({ c: v3(s * 0.137, 0.54, 0.03), r: [0.084 * bulk, 0.092, 0.074 * bulk], th: [0.12, Math.PI - 0.12], ph: [-0.9, 1.0], nu: 7, nv: 4, thick: 0.02, deform: (p, u, v) => { p.z += 0.027 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI); }, jit: 0.003, k: 170 + s });
    B.add(kn, 'paint', 'shin_' + S, P.white, 0.035);
    B.add(trimR(kn.surf, uvLine(0.03, 0.05, 0.97, 0.05, 12), 0.011), 'paint', 'shin_' + S, P.red, 0.03);
    B.add(trimR(kn.surf, uvLine(0.03, 0.95, 0.97, 0.95, 12), 0.011), 'paint', 'shin_' + S, P.red, 0.03);
    { const g = kn.surf(0.5, 0.52); const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), g.n);
      B.add(panel([[0, 0.034], [0.022, 0], [0, -0.034], [-0.022, 0]], { thick: 0.008, pos: g.p.clone().addScaledVector(g.n, 0.004), q, bevel: 0.003 }), 'paint', 'shin_' + S, P.red, 0.03); }
    const ks = kn.surf(0.5, 0.82);
    B.add(horn(ks.p.clone().addScaledVector(ks.n, -0.01), v3(0, 0.6, 1), 0.075 * bulk, 0.03, { n: 5, segs: 2, flat: 0.6, up: v3(1, 0, 0), bend: v3(0, 0.015, 0), k: s }), 'paint', 'shin_' + S, P.white, 0.04);
    // greva
    const gp = [v3(s * 0.138, 0.49, 0.014), v3(s * 0.143, 0.36, 0.006), v3(s * 0.15, 0.24, -0.008), v3(s * 0.155, 0.15, -0.018)];
    const gF = frames(gp, v3(0, 0, 1));
    const go = Math.atan2(gF.Y[1].dot(out), gF.X[1].dot(out));
    const gr = tube(gp, [0.09, 0.092, 0.076, 0.072].map((r) => r * bulk), { n: 10, jit: 0.004, k: 180 + s, shape: (t) => 1 + 0.1 * gauss(adiff(t, 0), 0, 0.45) + 0.06 * gauss(adiff(t, Math.PI), 0, 0.6) });
    B.add(gr, 'paint', 'shin_' + S, yGradient([[0.15, P.whiteShade], [0.3, P.whiteMid], [0.45, P.white]]), 0.035);
    B.add(trimR(gr.surf, uvLine(0, 0.035, 1, 0.035, 22), 0.014), 'paint', 'shin_' + S, P.red, 0.03);
    for (const du of [-0.13, 0.13]) B.add(trimR(gr.surf, uvLine(du, 0.08, du * 0.7, 0.95, 12), 0.008), 'paint', 'shin_' + S, P.red, 0.03);
    B.add(trimR(gr.surf, uvLine(go / TAU, 0.15, go / TAU, 0.85, 8), 0.016), 'armor', 'shin_' + S, P.black, 0.03);
    // tornozeleira preta com friso vermelho
    const cuff = hloft([[0.15, 0.077, 0.081, 0.076, -0.018, s * 0.155], [0.2, 0.079, 0.083, 0.078, -0.016, s * 0.154]].map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk, r[4], r[5]]), 16, { cap0: false, cap1: false, k: 190 });
    B.add(cuff, 'armor', 'foot_' + S, P.blackMid);
    B.add(trimR(cuff.surf, uvLine(0, 0.5, 1, 0.5, 24), 0.01), 'paint', 'foot_' + S, P.red, 0.03);
    if (!hyb) { // bota preta com biqueira branca
      const flat = (p) => { if (p.y < 0.004) p.y = 0.004; };
      const bc = (p) => (p.y < 0.022 ? C(0x0c0c10) : C(P.black));
      B.add(hloft([[0.07, 0.072, 0.077, 0.077, -0.02, s * 0.155], [0.15, 0.069, 0.072, 0.07, -0.018, s * 0.155]], 12, { k: 200 }), 'armor', 'foot_' + S, P.black);
      B.add(tube([v3(s * 0.155, 0.075, -0.1), v3(s * 0.157, 0.08, -0.03), v3(s * 0.16, 0.075, 0.05), v3(s * 0.162, 0.062, 0.11)], [[0.074, 0.066], [0.072, 0.072], [0.062, 0.074], [0.05, 0.07]], { n: 10, up: v3(0, 1, 0), offset: flat, jit: 0.002, k: 210 + s }), 'armor', 'foot_' + S, bc);
      const toe = tube([v3(s * 0.162, 0.06, 0.1), v3(s * 0.165, 0.052, 0.16), v3(s * 0.167, 0.04, 0.215)], [[0.052, 0.069], [0.044, 0.066], [0.029, 0.052]], { n: 10, up: v3(0, 1, 0), offset: flat, apex1: 0.01, k: 220 + s });
      B.add(toe, 'paint', 'toe_' + S, (p) => (p.y < 0.02 ? C(0x0c0c10) : C(P.white)), 0.03);
      B.add(trimR(toe.surf, uvLine(0, 0.08, 1, 0.08, 16), 0.009), 'paint', 'toe_' + S, P.red, 0.02);
    } else { // pé de fera: pelo branco, três dedos e garras de marfim
      const flat = (p) => { if (p.y < 0.006) p.y = 0.006 + (p.y - 0.006) * 0.1; };
      B.add(blob(v3(s * 0.158, 0.07, 0.0), [0.072, 0.064, 0.115], { detail: 2, jit: 0.005, k: s, deform: flat }), 'fur', 'foot_' + S, P.fur, 0.07);
      [-0.044, 0, 0.044].forEach((dx, i) => {
        const b0 = v3(s * 0.158 + dx, 0.047, 0.07), b1 = v3(s * 0.158 + dx * 1.3, 0.036, 0.17);
        B.add(tube([b0, b0.clone().lerp(b1, 0.5).add(v3(0, 0.009, 0)), b1], [0.03, 0.028, 0.022], { n: 7, apex1: 0.01, jit: 0.002, k: i }), 'fur', 'toe_' + S, P.furMid, 0.07);
        const cb = b1.clone().add(v3(0, 0.004, -0.01));
        B.add(horn(cb, v3(dx * 2, -0.35, 1), 0.065, 0.015, { n: 4, segs: 3, bend: v3(0, -0.022, 0) }), 'bone', 'toe_' + S, distGrad(cb, 0.065, [[0, P.ivoryDark], [1, 0xffffff]]), 0.03);
      });
      const dc = v3(s * 0.172, 0.05, -0.09);
      B.add(horn(dc, v3(s * 0.4, -0.3, -1), 0.045, 0.013, { n: 4, segs: 2, bend: v3(0, -0.012, 0) }), 'bone', 'foot_' + S, P.ivory, 0.03);
      for (let i = 0; i < 9; i++) { // pelo caindo sobre o pé
        const a = i / 9 * TAU, rd = v3(Math.cos(a), 0, Math.sin(a));
        const base = v3(s * 0.155, 0.13, -0.018).addScaledVector(rd, 0.07 * bulk);
        B.add(tuft(base, rd.clone().multiplyScalar(0.55).add(v3(0, -1, 0)), 0.05, 0.022, rd, { k: i + 300 }), 'fur', [['shin_' + S, 0.4], ['foot_' + S, 0.6]], P.fur, 0.08);
      }
    }
  }

  // ---------------- cauda branca com espinhos vermelhos (híbrida) ----------------
  if (hyb) {
    const tb = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'];
    const tpath = [...tb.map((n) => rig.head(n)), rig.tail('tail6')];
    const tail = tube(tpath, tpath.map((_, i) => 0.078 * (1 - i / (tpath.length + 1)) + 0.012), { n: 7, apex1: 0.02, jit: 0.006, k: 400 });
    B.add(tail, 'fur', { auto: tb, soft: 0.05 }, yGradient([[0.2, P.furMid], [0.7, P.fur], [1.0, P.fur]]), 0.08);
    for (let i = 0; i < tpath.length - 1; i++) {
      const a = tpath[i], b = tpath[i + 1], d = b.clone().sub(a).normalize();
      const dors = v3(0, 1, 0).addScaledVector(d, -d.y).normalize(); // lado de cima da cauda
      const side = v3().crossVectors(d, dors).normalize();
      const rr = 0.078 * (1 - i / (tpath.length + 1)) + 0.012;
      for (const f of [0.25, 0.75]) { // espinhos vermelhos no dorso
        const base = a.clone().lerp(b, f).addScaledVector(dors, rr * 0.75);
        const L = (0.09 - i * 0.008) * (f > 0.5 ? 0.8 : 1);
        B.add(horn(base, dors.clone().addScaledVector(d, 0.85), L, 0.024 - i * 0.002, { n: 4, segs: 2, flat: 0.5, up: d, bend: d.clone().multiplyScalar(0.015) }), 'paint', { auto: tb, soft: 0.04 }, distGrad(base, L, [[0, P.redDark], [0.45, P.red], [1, P.redBright]]), 0.04);
      }
      for (let k = 0; k < 5; k++) { // tufos de pelo
        const ang = k / 5 * TAU + i;
        const rd = side.clone().multiplyScalar(Math.cos(ang)).addScaledVector(dors, Math.sin(ang) * 0.6 - 0.4).normalize();
        const base = a.clone().lerp(b, 0.5).addScaledVector(rd, rr * 0.8);
        B.add(tuft(base, rd.clone().multiplyScalar(0.6).addScaledVector(d, 1), 0.06, 0.022, rd, { k: k + i * 9 }), 'fur', { auto: tb, soft: 0.05 }, P.fur, 0.08);
      }
    }
    { // tufo da ponta
      const e = tpath[tpath.length - 1], d = e.clone().sub(tpath[tpath.length - 2]).normalize();
      for (let k = 0; k < 9; k++) {
        const ang = k / 9 * TAU, rd = v3(Math.cos(ang), Math.sin(ang), 0).addScaledVector(d, -Math.cos(ang) * d.x - Math.sin(ang) * d.y).normalize();
        const base = e.clone().addScaledVector(d, -0.05).addScaledVector(rd, 0.02);
        const L = 0.12 + 0.04 * rand();
        B.add(tuft(base, d.clone().addScaledVector(rd, 0.55), L, 0.028, rd, { segs: 3, k: k + 500, droop: 0.1 }), 'fur', 'tail6', distGrad(base, L, [[0, P.fur], [0.7, 0xffffff], [0.86, P.red], [1, P.redBright]]), 0.06);
      }
    }
  }

  const built = B.build(mats, hyb ? 'besta_hibrido' : 'besta_humano');
  built.mats = mats;
  built.kind = 'biped';
  return built;
}

// =============================================================================================
// FORMA COMPLETA (quadrúpede leonino)
// =============================================================================================
/** esqueleto da fera com cabeça mais baixa e à frente (leão), mandíbula e cauda longas */
export function bestaBeastBones() {
  const over = {
    neck1: { p: [0, 1.32, 0.5] }, neck2: { p: [0, 1.5, 0.66] }, neck3: { p: [0, 1.66, 0.8] },
    head: { p: [0, 1.78, 0.9], tail: [0, 1.74, 1.26] },
    jaw: { p: [0, 1.735, 0.88], tail: [0, 1.66, 1.2] },
    earL: { p: [0.135, 1.93, 0.86], tail: [0.2, 2.03, 0.82] }, earR: { p: [-0.135, 1.93, 0.86], tail: [-0.2, 2.03, 0.82] },
    mane1: { p: [0, 1.74, 0.66], tail: [0, 2.0, 0.48] }, mane2: { p: [0, 1.54, 0.44], tail: [0, 1.82, 0.2] },
    tail1: { p: [0, 1.17, -0.9] }, tail2: { p: [0, 1.0, -1.18] }, tail3: { p: [0, 0.8, -1.4], tail: [0, 0.76, -1.66] },
  };
  return beastBones().map((d) => (over[d.name] ? { ...d, ...over[d.name] } : d));
}

export function buildBestaBeast(mats = makeMaterials('besta')) {
  const rig = new Rig(bestaBeastBones());
  const B = new Builder(rig);
  const rand = rng(4321);
  const bodyCol = yGradient([[0.74, P.furShade], [0.95, P.furMid], [1.2, P.fur], [1.45, 0xffffff]]);
  const legCol = yGradient([[0.1, P.furShade], [0.45, P.furMid], [0.8, P.fur], [1.3, 0xffffff]]);
  const furTip = (base, L) => distGrad(base, L, [[0, P.furShade], [0.45, P.fur], [1, 0xffffff]]);
  const SX = [[1, 'L'], [-1, 'R']];

  // ---------------- corpo: peito largo, cintura recolhida ----------------
  const bodyRings = [[-0.98, 1.15, 0.11, 0.11], [-0.88, 1.14, 0.22, 0.21], [-0.72, 1.1, 0.29, 0.27], [-0.52, 1.07, 0.3, 0.28], [-0.3, 1.06, 0.265, 0.25], [-0.05, 1.08, 0.31, 0.29], [0.18, 1.1, 0.37, 0.33], [0.38, 1.1, 0.4, 0.34], [0.55, 1.08, 0.36, 0.29], [0.68, 1.05, 0.25, 0.21], [0.74, 1.03, 0.1, 0.1]];
  const bpath = bodyRings.map(([z, y]) => v3(0, y, z));
  const body = tube(bpath, bodyRings.map((r) => [r[2] * 1.1, r[3] * 1.12]), {
    n: 16, up: v3(0, 1, 0), jit: 0.012, k: 3,
    shape: (t, i) => 1 - (i >= 3 && i <= 5 ? 0.12 * gauss(adiff(t, Math.PI), 0, 0.7) : 0) + (i >= 6 && i <= 8 ? 0.06 * gauss(adiff(t, Math.PI), 0, 0.9) : 0),
  });
  const bodySkin = { auto: ['tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1'], soft: 0.08 };
  B.add(body, 'fur', bodySkin, bodyCol, 0.07);
  const bv = (z) => { for (let i = 0; i < bodyRings.length - 1; i++) if (z <= bodyRings[i + 1][0]) return (i + (z - bodyRings[i][0]) / (bodyRings[i + 1][0] - bodyRings[i][0])) / (bodyRings.length - 1); return 1; };
  for (const [s, S] of SX) { // ombros e coxas musculosos
    B.add(blob(v3(s * 0.21, 1.03, 0.4), [0.17, 0.31, 0.21], { detail: 2, jit: 0.012, k: 10 + s }), 'fur', { auto: ['chest', 'fUpper_' + S], soft: 0.08 }, bodyCol, 0.07);
    B.add(blob(v3(s * 0.2, 1.02, -0.6), [0.17, 0.29, 0.25], { detail: 2, jit: 0.012, k: 20 + s }), 'fur', { auto: ['hips', 'hThigh_' + S], soft: 0.08 }, bodyCol, 0.07);
  }
  for (let i = 0; i < 16; i++) { // franja de pelo sob a barriga
    const z = lerp(-0.4, 0.5, i / 15), u = 0.5 + (i % 2 ? 0.05 : -0.05);
    const sp = body.surf(u, bv(z));
    const base = sp.p.clone().addScaledVector(sp.n, -0.01), L = 0.08 + 0.04 * rand();
    B.add(tuft(base, v3(0, -1, -0.35), L, 0.04, sp.n, { k: i + 600 }), 'fur', bodySkin, furTip(base, L), 0.08);
  }

  // ---------------- pescoço curto e grosso ----------------
  const npath = [v3(0, 1.2, 0.36), v3(0, 1.38, 0.52), v3(0, 1.54, 0.66), v3(0, 1.68, 0.78), v3(0, 1.79, 0.85)];
  const neck = tube(npath, [[0.37, 0.32], [0.32, 0.29], [0.27, 0.25], [0.22, 0.2], [0.18, 0.17]], { n: 14, up: v3(0, 0, 1), jit: 0.01, k: 40 });
  const neckSkin = { auto: ['chest', 'neck1', 'neck2', 'neck3', 'head'], soft: 0.06 };
  B.add(neck, 'fur', neckSkin, bodyCol, 0.07);

  // ---------------- cabeça leonina, mandíbula aberta ----------------
  const hpath = [v3(0, 1.84, 0.74), v3(0, 1.88, 0.86), v3(0, 1.85, 1.0), v3(0, 1.79, 1.12), v3(0, 1.75, 1.21), v3(0, 1.735, 1.255)];
  const skull = tube(hpath, [[0.15, 0.15], [0.17, 0.19], [0.14, 0.165], [0.105, 0.13], [0.08, 0.1], [0.045, 0.052]], {
    n: 14, up: v3(0, 1, 0), jit: 0.005, k: 50, apex1: 0.012,
    offset: (p, t, i) => { const c = hpath[i]; const cy = c.y - 0.04; if (p.y < cy && i >= 2) p.y = cy + (p.y - cy) * 0.25; },
    shape: (t, i) => 1 + (i === 2 ? 0.1 * (gauss(adiff(t, 0.95), 0, 0.35) + gauss(adiff(t, -0.95), 0, 0.35)) : 0) + (i === 1 ? 0.05 * gauss(adiff(t, 0), 0, 0.5) : 0),
  });
  B.add(skull, 'fur', 'head', yGradient([[1.7, P.furMid], [1.85, P.fur], [2.0, 0xffffff]]), 0.07);
  const piv = rig.head('jaw'), OPEN = 0.26;
  const openJ = (p) => p.sub(piv).applyAxisAngle(v3(1, 0, 0), OPEN).add(piv);
  const jpath = [v3(0, 1.7, 0.9), v3(0, 1.7, 1.02), v3(0, 1.68, 1.12), v3(0, 1.675, 1.19), v3(0, 1.68, 1.23)];
  const jawT = tube(jpath, [[0.075, 0.12], [0.06, 0.11], [0.05, 0.085], [0.035, 0.06], [0.015, 0.025]], { n: 12, up: v3(0, 1, 0), jit: 0.004, k: 60, apex1: 0.008 });
  B.add(sculpt(jawT.soup.geometry(), openJ), 'fur', 'jaw', yGradient([[1.55, P.furShade], [1.7, P.furMid]]), 0.07);
  B.add(blob(v3(0, 1.69, 1.0), [0.09, 0.05, 0.17], { detail: 1 }), 'skin', [['head', 0.5], ['jaw', 0.5]], P.mouth, 0);
  B.add(sculpt(blob(v3(0, 1.695, 1.06), [0.062, 0.018, 0.12], { detail: 1 }).geo, openJ), 'skin', 'jaw', 0x9c1a33, 0.04); // língua
  { // presas e dentes: superiores na borda achatada do crânio, inferiores na borda da mandíbula aberta
    const tab = [[0.96, 1.795, 0.15], [1.04, 1.77, 0.142], [1.12, 1.738, 0.118], [1.18, 1.716, 0.098], [1.24, 1.7, 0.06]];
    const at = (z, k) => { for (let i = 0; i < tab.length - 1; i++) if (z <= tab[i + 1][0]) { const f = (z - tab[i][0]) / (tab[i + 1][0] - tab[i][0]); return lerp(tab[i][k], tab[i + 1][k], f); } return tab[tab.length - 1][k]; };
    const jr = [[0.075, 0.12], [0.06, 0.11], [0.05, 0.085], [0.035, 0.06], [0.015, 0.025]];
    const jAt = (z) => { for (let i = 0; i < jpath.length - 1; i++) if (z <= jpath[i + 1].z) { const f = (z - jpath[i].z) / (jpath[i + 1].z - jpath[i].z); return [lerp(jpath[i].y, jpath[i + 1].y, f), lerp(jr[i][0], jr[i + 1][0], f), lerp(jr[i][1], jr[i + 1][1], f)]; } return [jpath[4].y, jr[4][0], jr[4][1]]; };
    const ld = v3(0, 1, 0.08).applyAxisAngle(v3(1, 0, 0), OPEN);
    for (const [s] of SX) for (let i = 0; i < 7; i++) {
      const z = lerp(0.97, 1.22, i / 6), fang = i === 5;
      const ub = v3(s * (at(z, 2) - 0.024), at(z, 1) + 0.006, z);
      const L = fang ? 0.09 : 0.026 + 0.01 * rand();
      B.add(horn(ub, v3(s * 0.06, -1, fang ? 0.12 : 0.05), L, fang ? 0.02 : 0.011, { n: 4, segs: fang ? 3 : 1, bend: v3(0, 0, fang ? -0.012 : 0) }), 'bone', 'head', distGrad(ub, L, [[0, P.ivoryDark], [0.4, P.teeth], [1, 0xffffff]]), 0.03);
      const [yc, vr, hw] = jAt(z - 0.01);
      const lb = openJ(v3(s * hw * 0.7, yc + vr * 0.6, z - 0.01));
      const lf = i === 4, LL = lf ? 0.07 : 0.022 + 0.008 * rand();
      B.add(horn(lb, ld.clone().add(v3(s * 0.06, 0, 0)), LL, lf ? 0.017 : 0.01, { n: 4, segs: lf ? 3 : 1, bend: v3(0, 0, -0.008) }), 'bone', 'jaw', distGrad(lb, LL, [[0, P.ivoryDark], [0.4, P.teeth], [1, 0xffffff]]), 0.03);
    }
  }
  B.add(blob(v3(0, 1.775, 1.25), [0.05, 0.028, 0.034], { detail: 1, jit: 0.002 }), 'skin', 'head', 0x2a1c20, 0.03); // focinho

  // máscara vermelha e branca
  const sk = (u, v, w, w1, col, h = 0.009) => B.add(ribbon(skull.surf, typeof u === 'number' ? uvLine(u, v[0], u, v[1], 14) : u, { w, w1: w1 ?? w, h, lift: -0.002 }), 'paint', 'head', col, 0.035);
  sk(0, [0.3, 0.93], 0.11, 0.05, P.red, 0.012); // placa do focinho
  for (const s of [1, -1]) {
    const uS = (a) => (s > 0 ? 1 - a : a); // +X fica em u≈0,75; o topo é u=0
    sk(uS(0.075), [0.32, 0.9], 0.016, 0.01, P.white, 0.013);
    sk(uvLine(uS(0), 0.29, uS(0.17), 0.36, 10), null, 0.05, 0.03, P.red, 0.012); // sobrancelha em V
    sk(uvLine(uS(0.155), 0.44, uS(0.22), 0.74, 12), null, 0.06, 0.04, P.white, 0.011); // placa da bochecha
    for (const o of [0, 0.05]) sk(uvLine(uS(0.15 + o * 0.4), 0.5 + o, uS(0.2 + o * 0.4), 0.66 + o, 8), null, 0.008, 0.004, P.red, 0.014); // marcas
    // olhos vermelho-amarelos luminosos
    const e = skull.surf(uS(0.13), 0.39);
    const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), e.n).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), -s * 0.4));
    B.add(blob(e.p.clone().addScaledVector(e.n, -0.004), [0.05, 0.022, 0.014], { detail: 0, q }), 'skin', 'head', 0x1c0a0c, 0.02);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.002), [0.036, 0.015, 0.01], { detail: 1, q }), 'glowR', 'head', 0xffffff, 0);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.008), [0.016, 0.009, 0.006], { detail: 1, q }), 'eye', 'head', 0xffffff, 0);
    // chifres vermelhos grandes: sobem do alto da cabeça, abrem para trás e curvam para frente
    const hb = skull.surf(uS(0.075), 0.26);
    const base = hb.p.clone().addScaledVector(hb.n, -0.015);
    const h = ridgedHorn(base, v3(s * 0.62, 0.72, -0.3), 0.5, 0.064, { bend: v3(s * 0.06, 0.1, 0.36), segs: 12, n: 8, k: s * 3 });
    B.add(h.geo, 'paint', 'head', distGrad(base, h.len, [[0, P.hornBase], [0.25, P.horn], [0.85, P.horn], [1, P.hornTip]]), 0.04);
    // orelhas arredondadas, quase escondidas pela juba
    const S = s > 0 ? 'L' : 'R', ep = rig.head('ear' + S);
    B.add(tuft(ep.clone(), v3(s * 0.5, 1, -0.1), 0.1, 0.05, v3(0, 0, 1), { segs: 2, flat: 0.45, curl: v3(0, 0, -0.01) }), 'fur', 'ear' + S, P.fur, 0.06);
  }

  // ---------------- juba branca facetada (anéis de tufos em volta da face e do pescoço) ----------------
  {
    const axis = v3(0, 0.25, 0.2).normalize(), e1 = v3(1, 0, 0), e2 = v3().crossVectors(axis, e1).normalize();
    const rings = [
      [v3(0, 1.8, 0.83), 0.19, 0.2, 20, { auto: ['head', 'neck3'], soft: 0.05 }, 0.55],
      [v3(0, 1.7, 0.73), 0.23, 0.27, 24, { auto: ['head', 'neck3', 'neck2'], soft: 0.06 }, 0.75],
      [v3(0, 1.58, 0.63), 0.27, 0.3, 26, { auto: ['neck3', 'neck2', 'neck1'], soft: 0.06 }, 0.9],
      [v3(0, 1.45, 0.53), 0.3, 0.27, 26, { auto: ['neck2', 'neck1', 'chest'], soft: 0.07 }, 1.05],
      [v3(0, 1.3, 0.47), 0.31, 0.2, 22, { auto: ['neck1', 'chest'], soft: 0.08 }, 1.2],
    ];
    rings.forEach(([c, R, L, n, skin, back], ri) => {
      for (const layer of [0, 1]) for (let j = 0; j < n; j++) {
        const a = (j + layer * 0.5) / n * TAU + (rand() - 0.5) * 0.1;
        const rd = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
        const below = Math.max(0, -rd.y); // embaixo: tufos mais longos (barba e peito)
        const base = c.clone().addScaledVector(rd, R * (layer ? 0.88 : 1)).addScaledVector(axis, layer ? -0.03 : 0);
        const LL = L * (layer ? 0.75 : 1) * (0.85 + 0.3 * rand()) * (1 + 0.35 * below * (ri < 3 ? 1 : 0.4));
        const dir = rd.clone().addScaledVector(axis, -back).add(v3(0, -0.25 - 0.3 * below, 0));
        B.add(tuft(base, dir, LL, 0.05 + 0.01 * ri, rd, { segs: 3, k: ri * 100 + j + layer * 50, droop: 0.22 }), 'fur', skin, furTip(base, LL), 0.08);
      }
    });
    // coleira vermelha na base do pescoço com gema na garganta
    const collar = (v) => B.add(ribbon(neck.surf, uvLine(0, v, 1, v, 40), { w: 0.07, h: 0.016, lift: -0.003 }), 'paint', neckSkin, P.red, 0.04);
    collar(0.12);
    for (const v of [0.07, 0.17]) B.add(ribbon(neck.surf, uvLine(0, v, 1, v, 40), { w: 0.014, h: 0.02, lift: -0.003 }), 'paint', neckSkin, P.white, 0.03);
    const g = neck.surf(0, 0.12); gem(B, g.p.clone().addScaledVector(g.n, 0.012), g.n, 0.04, neckSkin);
  }

  // ---------------- patas: braçadeiras vermelhas, capas vermelhas e garras de marfim ----------------
  for (const [s, S] of SX) {
    for (const fr of [true, false]) {
      const N = fr ? ['fUpper_', 'fLower_', 'fWrist_', 'fPaw_'] : ['hThigh_', 'hShin_', 'hHock_', 'hPaw_'];
      const Pj = N.map((n) => rig.head(n + S));
      const top = fr ? v3(s * 0.22, 1.28, 0.42) : v3(s * 0.21, 1.25, -0.62);
      const path = [top, Pj[0], Pj[0].clone().lerp(Pj[1], 0.5), Pj[1], Pj[1].clone().lerp(Pj[2], 0.5), Pj[2], Pj[2].clone().lerp(Pj[3], 0.5), Pj[3].clone().add(v3(0, 0.02, 0))];
      const R = (fr ? [[0.15, 0.13], [0.155, 0.13], [0.125, 0.105], [0.1, 0.09], [0.085, 0.077], [0.078, 0.07], [0.072, 0.066], [0.078, 0.072]]
        : [[0.18, 0.15], [0.19, 0.155], [0.15, 0.125], [0.1, 0.09], [0.087, 0.077], [0.072, 0.066], [0.07, 0.064], [0.078, 0.072]]).map(([a, b]) => [a * 1.3, b * 1.3]);
      const leg = tube(path, R, { n: 10, jit: 0.008, k: 70 + s + (fr ? 0 : 5), up: v3(0, 0, 1) });
      const skin = { auto: [fr ? 'chest' : 'hips', ...N.map((n) => n + S)], soft: 0.05 };
      B.add(leg, 'fur', skin, legCol, 0.08);
      // braçadeira vermelha com frisos brancos (antebraço / canela)
      const band = (i0, f0, f1, wBone) => {
        const a = path[i0].clone().lerp(path[i0 + 1], f0), b = path[i0].clone().lerp(path[i0 + 1], f1);
        const r0 = lerp(R[i0][0], R[i0 + 1][0], f0) * 1.1, r1 = lerp(R[i0][0], R[i0 + 1][0], f1) * 1.1;
        const t = tube([a, b], [r0, r1], { n: 12, up: v3(0, 0, 1), jit: 0.002, k: 7 + i0 });
        B.add(t, 'paint', wBone, P.red, 0.04);
        for (const v of [0.1, 0.9]) B.add(ribbon(t.surf, uvLine(0, v, 1, v, 28), { w: 0.014, h: 0.006 }), 'paint', wBone, P.white, 0.03);
      };
      band(3, 0.1, 0.75, N[1] + S);
      band(5, 0.05, 0.6, N[2] + S);
      // tufos no cotovelo / na coxa traseira
      const ej = Pj[1];
      for (let i = 0; i < 5; i++) {
        const base = ej.clone().add(v3(s * (0.02 + 0.03 * (i % 2)), 0.06 - i * 0.04, fr ? -0.09 : 0.08));
        const L = 0.1 - i * 0.01;
        B.add(tuft(base, v3(s * 0.2, -0.6, fr ? -1 : 1), L, 0.035, v3(s, 0, 0), { k: i + (fr ? 700 : 720) + s * 5 }), 'fur', N[1] + S, furTip(base, L), 0.08);
      }
      // pata branca com capa vermelha e quatro garras de marfim
      const pw = rig.get(N[3] + S);
      const pc = pw.head.clone().add(v3(0, -0.035, fr ? 0.06 : 0.07));
      B.add(blob(pc, [0.12, 0.072, 0.145], { detail: 2, jit: 0.006, k: s * 3 + (fr ? 1 : 2), deform: (p) => { if (p.y < -0.055) p.y = -0.055 + (p.y + 0.055) * 0.2; } }), 'fur', N[3] + S, P.furMid, 0.08);
      const cap = shell({ c: pc.clone().add(v3(0, 0.0, -0.01)), r: [0.132, 0.085, 0.15], ph: [0.15, Math.PI / 2], nu: 14, nv: 3, thick: 0.018, closedU: true, jit: 0.003, k: 9 + s });
      B.add(cap, 'paint', N[3] + S, P.red, 0.04);
      B.add(ribbon(cap.surf, uvLine(0, 0.06, 1, 0.06, 28), { w: 0.014, h: 0.006 }), 'paint', N[3] + S, P.white, 0.03);
      [-1.5, -0.5, 0.5, 1.5].forEach((o, i) => {
        const b0 = pc.clone().add(v3(o * 0.056, -0.01, 0.09 - Math.abs(o) * 0.022)), b1 = b0.clone().add(v3(o * 0.025, -0.022, 0.095 - Math.abs(o) * 0.015));
        B.add(tube([b0, b1], [0.042, 0.035], { n: 7, apex1: 0.012, jit: 0.002, k: i }), 'fur', N[3] + S, P.furMid, 0.08);
        const cb = b1.clone().add(v3(0, 0.005, -0.012)), L = 0.1 - Math.abs(o) * 0.012;
        B.add(horn(cb, v3(o * 0.15, -0.55, 1), L, 0.024, { n: 4, segs: 3, bend: v3(0, -0.035, 0) }), 'bone', N[3] + S, distGrad(cb, L, [[0, P.ivoryDark], [0.4, P.ivory], [1, 0xffffff]]), 0.03);
      });
    }
  }

  // ---------------- cauda longa com espinhos vermelhos ----------------
  const tpath = ['tail1', 'tail2', 'tail3'].map((n) => rig.head(n)).concat([rig.tail('tail3')]);
  tpath.unshift(v3(0, 1.17, -0.8));
  const tSkin = { auto: ['hips', 'tail1', 'tail2', 'tail3'], soft: 0.05 };
  B.add(tube(tpath, [0.09, 0.08, 0.065, 0.05, 0.035], { n: 8, jit: 0.006, k: 90, apex1: 0.02 }), 'fur', tSkin, bodyCol, 0.07);
  for (let i = 1; i < tpath.length - 1; i++) {
    const a = tpath[i], b = tpath[i + 1], d = b.clone().sub(a).normalize();
    const dors = v3(0, 1, 0).addScaledVector(d, -d.y).normalize();
    const base = a.clone().lerp(b, 0.5).addScaledVector(dors, 0.05 - i * 0.008), L = 0.11 - i * 0.015;
    B.add(horn(base, dors.clone().addScaledVector(d, 0.9), L, 0.028, { n: 4, segs: 2, flat: 0.5, up: d, bend: d.clone().multiplyScalar(0.02) }), 'paint', tSkin, distGrad(base, L, [[0, P.redDark], [0.45, P.red], [1, P.redBright]]), 0.04);
  }

  // ---------------- crista e cauda de energia branca e vermelha ----------------
  let seed = 7000;
  const crest = [];
  for (let i = 0; i <= 9; i++) { // nuca, por cima da juba
    const t = i / 9, c = neck.surf(0.5, 1 - t * 0.9);
    crest.push({ p: c.p.clone().addScaledVector(c.n, 0.12 * (1 - t) + 0.06), n: c.n, L: lerp(0.3, 0.46, t), w: lerp(0.07, 0.1, t), skin: { auto: ['head', 'neck3', 'neck2', 'neck1', 'mane1', 'mane2'], soft: 0.06 } });
  }
  for (let i = 0; i <= 9; i++) { // dorso
    const t = i / 9, z = lerp(0.3, -0.75, t), c = body.surf(0.0, bv(z));
    crest.push({ p: c.p, n: c.n, L: lerp(0.4, 0.16, t ** 0.9), w: lerp(0.09, 0.055, t), skin: { auto: ['chest', 'spine2', 'spine1', 'hips', 'mane3', 'mane4'], soft: 0.07 } });
  }
  crest.forEach((c) => {
    for (let k = 0; k < 3; k++) {
      const off = (k - 1) * 0.045;
      const base = c.p.clone().addScaledVector(c.n, -0.03).add(v3(off, 0, (rand() - 0.5) * 0.04));
      const dir = c.n.clone().add(v3(off * 4, 0.5, -0.65));
      B.add(flameTongue(base, dir, c.L * (k === 1 ? 1 : 0.7) * (0.85 + 0.3 * rand()), c.w * (k === 1 ? 1 : 0.8), seed++, { wind: v3(off * 3, 0.15, -1).normalize(), amp: 0.055, sub: 2 }), 'flame', c.skin, energyColor, 0);
    }
  });
  for (let k = 0; k < 6; k++) { // tufo de energia na ponta da cauda
    const at = tpath[3].clone().lerp(tpath[4], k / 6);
    B.add(flameTongue(at, v3(Math.sin(k * 2.1) * 0.6, 0.5, -0.9), 0.26 - k * 0.025, 0.055, seed++, { wind: v3(0, 0.15, -1).normalize(), amp: 0.05 }), 'flame', { auto: ['tail2', 'tail3'], soft: 0.05 }, energyColor, 0);
  }

  const built = B.build(mats, 'besta_fera');
  built.mats = mats;
  built.kind = 'quad';
  return built;
}
