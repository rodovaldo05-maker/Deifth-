// Formas HUMANAS dos cinco frutos do guia V5.1 (Yete, Dragão Oriental, Dragão Ocidental, Fênix, Guardião) e
// a forma HÍBRIDA da Fênix (braços que viram asas, pernas de ave, sem mãos). Mesmo esqueleto e mesmo kit
// facetado das formas bípedes (rosto projetado na malha real, mechas, dedos com três falanges); cada fruto
// tem paleta, roupa, cabelo e adereços próprios:
//  · Yete: casaco azul-marinho com gola de pelo branco em lascas, cabelo branco espetado, barba curta,
//    braçadeiras de gelo bruto ciano.
//  · Dragão Oriental: túnica vermelha transpassada com gola creme e frisos dourados, cabelo vermelho longo
//    com pontas douradas, chifres curtos dourados, faixa dourada.
//  · Dragão Ocidental: armadura preta de placas com frisos dourados, ombreiras com espinhos dourados, cabelo
//    preto com mecha dourada, olhos âmbar.
//  · Fênix: jaqueta azul com frisos dourados e faixa laranja/rosa, cabelo azul com pontas em chama, botas
//    douradas, penas nos ombros.
//  · Guardião: túnica verde com placas de madeira e ouro, braçais de madeira, cabelo castanho com folhas,
//    semente esmeralda no peito.
import * as THREE from 'three';
import { v3, TAU, Rig, Builder, Soup, hring, hloft, tube, horn, blob, panel, ribbon, cut, rng, gauss, adiff, frames, yGradient, lerp, smooth, clamp } from './kit.js';
import { makeMaterials, flameTongue, flameColorOf } from './materials.js';
import { bipedBones, handFrame, FINGERS, HEAD_C, SIDES } from './biped.js';
import { faceKit, lowerLip } from './face.js';

export const C = (h) => new THREE.Color(h);
export const uvLine = (u0, v0, u1, v1, n = 16) => Array.from({ length: n + 1 }, (_, i) => [lerp(u0, u1, i / n), lerp(v0, v1, i / n)]);
export const arcUV = (a, b, bow = 0, n = 12, bowU = 0) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, k = Math.sin(Math.PI * t); return [lerp(a[0], b[0], t) + bowU * k, lerp(a[1], b[1], t) + bow * k]; });
export const vAt = (ys, y) => { const n = ys.length - 1; for (let i = 0; i < n; i++) { const a = ys[i], b = ys[i + 1]; if ((y - a) * (y - b) <= 0 && a !== b) return (i + (y - a) / (b - a)) / n; } return ys[n] > ys[0] ? (y < ys[0] ? 0 : 1) : (y > ys[0] ? 0 : 1); };
const _t = v3();
/** cor por distância a um ponto-base: stops = [[t, hex], ...] */
export function distGrad(base, L, stops) {
  const cs = stops.map(([t, h]) => [t, C(h)]), out = new THREE.Color(), b = base.clone();
  return (p) => {
    const t = clamp(_t.subVectors(p, b).length() / L, 0, 1);
    for (let i = 0; i < cs.length - 1; i++) if (t <= cs[i + 1][0]) return out.copy(cs[i][1]).lerp(cs[i + 1][1], (t - cs[i][0]) / (cs[i + 1][0] - cs[i][0]));
    return out.copy(cs[cs.length - 1][1]);
  };
}
/** tufo/espeto/pena facetado achatado contra a normal nrm */
export function tuft(base, dir, L, w, nrm, { segs = 2, flat = 0.4, droop = 0.18, k = 0, curl } = {}) {
  const d = dir.clone().normalize();
  let up;
  if (nrm) { up = v3().crossVectors(nrm, d); if (up.lengthSq() < 1e-6) up = undefined; else up.normalize(); }
  return horn(base, d, L, w, { n: 4, segs, flat, up, bend: curl || v3(0, -L * droop, 0), jit: 0.0015, k });
}
export function basisQ(n, up) {
  const z = n.clone().normalize(), x = v3().crossVectors(up, z).normalize(), y = v3().crossVectors(z, x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
export const smoothPath = (pts, n) => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5).getPoints(n);
const outAng = (path, i, out, up = v3(0, 0, 1)) => { const F = frames(path, up); return Math.atan2(F.Y[i].dot(out), F.X[i].dot(out)) / TAU; };
/** caminho suavizado com raios interpolados (mais anéis, silhueta mais limpa) */
export function dense(path, radii, n) {
  const P = smoothPath(path, n), m = radii.length - 1;
  const R = P.map((_, i) => {
    const x = (i / n) * m, a = Math.min(m - 1, Math.floor(x)), f = x - a, ra = radii[a], rb = radii[a + 1];
    return Array.isArray(ra) ? [lerp(ra[0], rb[0], f), lerp(ra[1], rb[1], f)] : lerp(ra, rb, f);
  });
  return [P, R];
}
/** intercala anéis médios numa lista de definições de hloft */
export const denseDefs = (defs) => defs.flatMap((d, i) => (i ? [d.map((x, k) => (x + defs[i - 1][k]) / 2), d] : [d]));
/** pano aberto com espessura (abas do casaco, saia do manto, tabardo): anéis horizontais; keep(θ) escolhe os
 *  setores que existem. Devolve a sopa e as bainhas (trechos contínuos da borda de baixo) */
export function drape(defs, n, { keep = () => true, thick = 0.008, jit = 0.002, k = 0 } = {}) {
  const S = new Soup();
  const rings = defs.map(([y, rx, rf, rb, cz = 0, cx = 0], i) => hring(v3(cx, y, cz), rx, rf, rb, n, { jit, k: k + i * 3 }));
  const C = defs.map(([y, , , , cz = 0, cx = 0]) => v3(cx, y, cz));
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    if (!keep((j + 0.5) / n * TAU)) continue;
    const j2 = (j + 1) % n, q = [rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j]], h = C[i].clone().lerp(C[i + 1], 0.5);
    S.quad(...q, h);
    const sh = q.map((p) => p.clone().lerp(h, thick / Math.max(thick * 2, p.distanceTo(h))));
    S.quad(...sh, h, true);
    for (const [a, b, c, d] of [[q[1], q[2], sh[2], sh[1]], [q[0], q[3], sh[3], sh[0]]]) if (!keep(((j + (a === q[1] ? 1.5 : -0.5)) / n) * TAU)) S.quad(a, b, c, d, h.clone().lerp(a.clone().lerp(c, 0.5), 0.5).add(v3(0, 0, 0)));
    if (i === rings.length - 2) S.quad(q[3], q[2], sh[2], sh[3], C[i]);
  }
  const last = rings[rings.length - 1], runs = [];
  let run = null;
  for (let j = 0; j <= n; j++) {
    const on = j < n && keep((j + 0.5) / n * TAU);
    if (on) { (run ||= []).push(last[j]); } else if (run) { run.push(last[j % n]); runs.push(run); run = null; }
  }
  if (runs.length > 1 && keep(0.5 / n * TAU) && keep((n - 0.5) / n * TAU)) { const a = runs.shift(); runs[runs.length - 1].push(...a.slice(1)); }
  return { soup: S, hems: runs };
}
const hex = (r) => Array.from({ length: 6 }, (_, i) => [Math.sin(i / 6 * TAU) * r, Math.cos(i / 6 * TAU) * r]);
const diamond = (w, h) => [[0, h], [w, 0], [0, -h], [-w, 0]];
const leaf = (w, h) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return [Math.sin(a) * w * (0.6 + 0.4 * Math.cos(a)), Math.cos(a) * h]; });

/** paletas e escolhas de cada fruto (forma humana) */
export const HUMAN_SPEC = {
  yete: {
    seed: 606, bulk: 1.14, skin: 0xd9b8a0, skinDark: 0xb08f78, hair: [0xffffff, 0xe6f0fb, 0xb9cde6], hairStyle: 'spiky', beard: 0xeef4fb,
    top: [0x1c2a66, 0x26367c, 0x34479a], topMat: 'cloth', trim: 0xeef4fb, trimMat: 'fur', sleeve: true, pants: [0x1a2558, 0x24306a], boot: 0x141a3a, sole: 0x0b0d1c, bootTrim: 0x7fe8ff,
    bracer: [0x9fe6ff, 'glowC'], belt: 0x2a3566, buckle: [0x9fe6ff, 'glowC', 'hex'], eye: [0x5ad8ff, 'round'], brow: 0xeef4fb, collar: 'fur',
    skirt: { to: 0.64, flare: 0.07, gapF: 0.32, gapB: 0.07, col: 0x1c2a66, hem: 'fur' },
  },
  oriental: {
    seed: 1818, bulk: 1.0, skin: 0xe2b38c, skinDark: 0xbf8c66, hair: [0xd8203a, 0xb0182a, 0x7a0d1e], hairStyle: 'long', tips: 0xffc840,
    top: [0x8e1020, 0xa8162a, 0xc22234], topMat: 'cloth', trim: 0xe8b230, trimMat: 'metal', wrap: 0xf1e2c4, sleeve: true, pants: [0xe8d8b4, 0xf1e2c4], boot: 0x1a1614, sole: 0x0c0a08, bootTrim: 0xe8b230,
    bracer: [0xe8b230, 'metal'], belt: 0xe8b230, buckle: [0xffd860, 'metal', 'circle'], eye: [0xffb020, 'slit'], brow: 0xb0182a, horns: 0xe8b230,
    skirt: { to: 0.5, flare: 0.09, gapF: 0.12, gapB: 0.06, side: 0.06, col: 0xa8162a, hem: 0xe8b230, hem2: 0xf1e2c4 },
  },
  ocidental: {
    seed: 1919, bulk: 1.08, skin: 0xc79772, skinDark: 0x9e7252, hair: [0x24222c, 0x16141c, 0x0c0b10], hairStyle: 'swept', streak: 0xf2b21c,
    top: [0x121116, 0x1a1820, 0x24222c], topMat: 'armor', trim: 0xf2b21c, trimMat: 'metal', sleeve: false, pants: [0x141318, 0x1c1a22], boot: 0x121116, sole: 0x08080a, bootTrim: 0xf2b21c,
    bracer: [0x1a1820, 'armor'], belt: 0x1a1820, buckle: [0xf2b21c, 'metal', 'diamond'], eye: [0xffa020, 'slit'], brow: 0x16141c, pauldron: true,
    skirt: { to: 0.74, flare: 0.04, keep: (d) => (d > 0.16 && d < 1.15) || d > 2.2, col: 0x1a1820, mat: 'armor', hem: 0xf2b21c, thick: 0.014 },
  },
  fenix: {
    seed: 1717, bulk: 0.98, skin: 0xebc39e, skinDark: 0xc69a76, hair: [0x3a7cff, 0x1d58d8, 0x15339a], hairStyle: 'flame', tips: 0xff9a20,
    top: [0x16307e, 0x1e47b8, 0x2c5fd6], topMat: 'cloth', trim: 0xf2c04a, trimMat: 'metal', sash: [0xff7a28, 0xff4a8a], sleeve: true, pants: [0x14275e, 0x1b3378], boot: 0xd9a632, sole: 0x5a3a10, bootTrim: 0xffe08a,
    bracer: [0xf2c04a, 'metal'], belt: 0xf2c04a, buckle: [0xff9a20, 'glowR', 'diamond'], eye: [0xffa030, 'round'], brow: 0x1d58d8, feathers: [0x2f8cff, 0x8a4cff, 0xff8a2a, 0xffd040],
    skirt: { to: 0.6, flare: 0.08, keep: (d) => d > 1.25 && d < Math.PI - 0.06, col: 0x1e47b8, hem: 0xf2c04a, hem2: 0xff7a28 },
  },
  guardiao: {
    seed: 303, bulk: 1.04, skin: 0xb98a5e, skinDark: 0x96693f, hair: [0x6a4622, 0x5a3a1c, 0x3a2410], hairStyle: 'swept', leaves: [0x3fae32, 0x7fdc3a],
    top: [0x24622a, 0x2f7a2a, 0x3c9434], topMat: 'cloth', trim: 0xd9a632, trimMat: 'metal', sleeve: false, pants: [0x3a2818, 0x4a3420], boot: 0x2a1a0e, sole: 0x140c06, bootTrim: 0xd9a632,
    bracer: [0x7a4a22, 'bone'], belt: 0x5a3a1c, buckle: [0x3cff6a, 'glowC', 'leaf'], eye: [0x3cff6a, 'round'], brow: 0x5a3a1c, gem: true,
    skirt: { to: 0.6, flare: 0.05, keep: (d) => d < 0.42 || d > Math.PI - 0.42, col: 0x2f7a2a, hem: 0xd9a632, leafHem: true },
  },
};

/** cabeça humana facetada + rosto (olhos, nariz, boca, sobrancelhas, orelhas); devolve as superfícies */
export function humanHead(B, S, { hyb = false, faceCol, browCol, eyeO } = {}) {
  const Hc = HEAD_C, front = Math.PI / 2;
  const hc = v3(0, Hc.y + 0.05, Hc.z - 0.006), hr = [0.094, 0.118, 0.106], ML = -0.1;
  const headDeform = (p, d) => {
    if (d.y < 0) { const c = Math.sqrt(Math.max(0.05, 1 - d.y * d.y)); const k = lerp(1, 1 / Math.max(0.5, c), 0.84); p.x *= k; p.z *= k; }
    const fr = smooth(0.15, 0.7, d.z);
    if (p.z > 0.072) p.z = 0.072 + (p.z - 0.072) * 0.5;
    p.z += 0.016 * fr * gauss(p.y, -0.012, 0.013) * (1 - 0.5 * gauss(p.x, 0, 0.014));
    p.z -= 0.011 * fr * gauss(p.y, -0.04, 0.012) * (gauss(p.x, 0.04, 0.017) + gauss(p.x, -0.04, 0.017));
    const cb = gauss(p.y, -0.07, 0.016) * (gauss(p.x, 0.064, 0.02) + gauss(p.x, -0.064, 0.02)) * fr;
    p.z += 0.01 * cb; p.x += Math.sign(p.x) * 0.008 * cb;
    p.x *= 1 + 0.08 * gauss(p.y, -0.09, 0.02) * (1 - fr);
    if (p.z < 0) p.z *= 1.05;
    if (p.y < ML) p.y = ML + (p.y - ML) * 0.1;
  };
  const head = blob(hc, hr, { detail: 3, deform: headDeform, jit: 0.0012, k: 2 });
  const onDir = (d) => { d = d.clone().normalize(); return head.surf(Math.atan2(d.z, d.x) / TAU, Math.asin(clamp(d.y, -1, 1)) / Math.PI + 0.5); };
  const vOf = (y) => Math.asin(clamp((y - 0.05) / hr[1], -0.99, 0.99)) / Math.PI + 0.5;
  const onHead = (t, y) => head.surf(t / TAU, vOf(y));
  B.add(head, 'skin', 'head', faceCol, 0.07);
  const jaw = hloft([[-0.035, 0.09, 0.078, 0.042], [-0.068, 0.092, 0.084, 0.034], [-0.098, 0.074, 0.083, 0.026], [-0.123, 0.05, 0.077, 0.02], [-0.139, 0.03, 0.062, 0.015]].map(([y, rx, rf, rb]) => [Hc.y + y, rx, rf, rb, Hc.z + 0.002]), 18, { sq: 0.3, jit: 0.0012, k: 9 });
  B.add(jaw, 'skin', 'jaw', faceCol, 0.06);
  B.add(blob(v3(0, Hc.y - 0.06, Hc.z + 0.012), [0.048, 0.022, 0.036], { detail: 1 }), 'skin', 'head', 0x4a1418, 0);
  const fk = faceKit(B, head, onHead, { front, rH: 0.09 });
  fk.nose({ k: 1, col: S.skin, dark: 0x2a1410 });
  fk.mouth({ y: -0.045, W: 0.025, frown: 0.009, col: 0x3a1a14 });
  lowerLip(B, jaw.geo, { c: v3(0, Hc.y - 0.057, Hc.z + 0.04), W: 0.016, H: 0.006, bulge: 0.002, col: S.skinDark });
  const [irisCol, pupil] = S.eye;
  for (const [s] of SIDES) {
    fk.eye(s, { a: 0.4, y: 0.011, W: 0.0166, H: 0.0084, tilt: pupil === 'slit' ? 0.2 : 0.12, sclera: ['skin', 0xf6f2ea], iris: ['iris', irisCol, 0.0062, 0.0008, 0.0005], pupil: [0x140a06, pupil, pupil === 'slit' ? 0.0028 : 0.0025], shine: true, lid: [0x1a120e, 0.0036], lower: S.skinDark, ...eyeO });
    fk.brow(s, [[0.012, 0.023], [0.026, 0.028], [0.042, 0.033], [0.06, 0.036]], { w: 0.013, w1: 0.006, h: 0.0075, col: browCol ?? S.brow });
    const ea = onHead(s > 0 ? 0 : Math.PI, 0.0);
    B.add(blob(ea.p.clone().addScaledVector(ea.n, 0.004), [0.011, 0.031, 0.021], { detail: 1, jit: 0.002 }), 'skin', 'head', S.skinDark, 0.05);
  }
  return { head, jaw, onDir, onHead, hc, hr, fk };
}

/** cabelo: calota + mechas por estilo (espetado, longo, penteado para trás, chama) */
export function humanHair(B, S, H, rand, { crest = false } = {}) {
  const { head, onDir, hc, hr } = H, Hc = HEAD_C;
  const [c0, c1, c2] = S.hair;
  const g = head.geo.clone(); const pa = g.attributes.position; const tmp = v3();
  for (let i = 0; i < pa.count; i++) { tmp.fromBufferAttribute(pa, i); const d = tmp.clone().sub(hc).normalize(); tmp.addScaledVector(d, 0.006); pa.setXYZ(i, tmp.x, tmp.y, tmp.z); }
  const capG = cut(g, (c) => { const y = c.y - Hc.y, z = c.z - Hc.z; return (z > 0.03 && y < 0.088) || (y < 0.028 && z > -0.035) || y < -0.03 || (z > 0.07 && y < 0.098); });
  B.add(capG, 'hair', 'head', yGradient([[Hc.y, c2], [Hc.y + 0.12, c1]]), 0.05);
  const hairSkin = { auto: ['head', 'hair1', 'hair2'], soft: 0.035 };
  const dirOf = (az, el) => v3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  const tipGrad = (base, L) => distGrad(base, L, S.tips ? [[0, c1], [0.55, c0], [1, S.tips]] : [[0, c2], [0.4, c1], [1, c0]]);
  if (S.hairStyle === 'spiky' || S.hairStyle === 'flame') {
    // espetos facetados em fileiras: franja para cima, laterais e nuca varridas para trás
    const rows = S.hairStyle === 'flame'
      ? [[1.1, 5, 0.2, 1.0, 0.5], [0.75, 8, 0.22, 0.7, 0.75], [0.4, 10, 0.17, 0.35, 1.15], [0.05, 9, 0.13, 0.0, 1.45], [-0.3, 7, 0.1, -0.4, 1.75]]
      : [[1.12, 5, 0.15, 1.0, 0.6], [0.8, 8, 0.16, 0.75, 0.75], [0.42, 10, 0.13, 0.4, 1.15], [0.05, 9, 0.1, 0.0, 1.45], [-0.3, 7, 0.08, -0.4, 1.75]];
    for (const [el, n, L, up, a0] of rows) for (let j = 0; j < n; j++) {
      const az = lerp(-a0, a0, n === 1 ? 0.5 : j / (n - 1)) + Math.PI + (rand() - 0.5) * 0.12;
      const d = dirOf(az + Math.PI, el); const r = onDir(d), base = r.p.clone().addScaledVector(r.n, -0.008), LL = L * (0.8 + 0.35 * rand());
      const dir = v3(d.x * 0.7, d.y * 0.5 + up, d.z * 0.4 - 0.7);
      B.add(horn(base, dir, LL, 0.03, { n: 4, segs: 3, flat: 0.5, up: v3().crossVectors(r.n, dir).normalize(), bend: v3(0, -0.01, -0.025), jit: 0.002, k: j + n * 7 }), 'hair', hairSkin, tipGrad(base, LL), 0.05);
    }
    if (S.hairStyle === 'flame') for (let i = 0; i < 5; i++) { // pontas em chama sobre a franja
      const d = dirOf((i - 2) * 0.28, 0.9 - Math.abs(i - 2) * 0.12), r = onDir(d);
      B.add(flameTongue(r.p.clone().addScaledVector(r.n, 0.01), v3(d.x * 0.4, 1, -0.6), 0.12 + 0.03 * (2 - Math.abs(i - 2)), 0.026, 40 + i, { wind: v3(0, 0.2, -1), amp: 0.03 }), 'flame', 'head', flameColorOf(0xfff3b0, S.tips, 0xff4a8a));
    }
  } else {
    // mechas que seguem o crânio (penteado para trás); 'long' desce pelas costas
    const long = S.hairStyle === 'long';
    const E = (x0, b, off) => { const r = onDir(v3(x0 / hr[0], Math.cos(b), Math.sin(b))); return r.p.addScaledVector(r.n, off); };
    const xs = [-0.078, -0.06, -0.042, -0.022, 0, 0.022, 0.042, 0.06, 0.078];
    xs.forEach((x0, i) => {
      const path = [], rad = [], N = 10;
      for (let j = 0; j <= N; j++) {
        const t = j / N, b = lerp(1.12, -1.0, t);
        const lift = 0.006 + 0.022 * Math.exp(-(((t - 0.16) / 0.17) ** 2)) * (1 - Math.abs(x0) / 0.12) + 0.006 * t;
        path.push(E(x0 * (1 - 0.2 * t), b, lift));
        rad.push([0.017 * (1 - 0.35 * t) * (j === 0 ? 0.45 : 1), 0.0075 * (j === 0 ? 0.5 : 1)]);
      }
      if (long) { const last = path[path.length - 1]; for (let j = 1; j <= 5; j++) { path.push(last.clone().add(v3(x0 * 0.4 * j / 5, -0.07 * j, -0.035 - 0.012 * j))); rad.push([0.016 * (1 - j / 6), 0.007]); } }
      const streak = S.streak && Math.abs(x0 - 0.042) < 0.005;
      const col = streak ? distGrad(path[0], 0.25, [[0, S.streak], [1, 0xffe08a]]) : S.tips ? distGrad(path[0], long ? 0.55 : 0.3, [[0, c0], [0.7, c1], [1, S.tips]]) : distGrad(path[0], 0.25, [[0, c0], [0.6, c1], [1, c2]]);
      B.add(tube(path, rad, { n: 4, up: v3(0, 1, 0.3), rot: Math.PI / 4, apex1: 0.02, jit: 0.001, k: i }), 'hair', { auto: ['head', 'hair1', 'hair2', 'neck'], soft: 0.03 }, col, 0.05);
    });
    if (S.leaves) for (let i = 0; i < 9; i++) { // folhas presas ao cabelo
      const d = dirOf(Math.PI + (i - 4) * 0.42, 0.35 + 0.35 * Math.sin(i * 1.7)), r = onDir(d), base = r.p.clone().addScaledVector(r.n, 0.012);
      B.add(panel(leaf(0.016, 0.03), { thick: 0.004, bend: 0.4, pos: base, q: basisQ(r.n, v3(0, 1, 0).add(v3(d.x, 0, d.z).multiplyScalar(-0.5)).normalize()), bevel: 0.002 }), 'fur', 'head', S.leaves[i % 2], 0.06);
    }
  }
  if (S.beard) for (let i = 0; i <= 12; i++) { // barba curta branca rente à mandíbula
    const c = 1 - Math.abs(i / 12 - 0.5) * 2, t = Math.PI / 2 + (i / 12 - 0.5) * 2.6, r = H.jaw.surf(t / TAU, Math.min(0.95, 0.35 + 0.55 * c ** 0.5));
    const base = r.p.clone().addScaledVector(r.n, -0.004), L = 0.025 + 0.03 * c ** 2;
    B.add(tuft(base, r.n.clone().multiplyScalar(0.6).add(v3(0, -1.2, 0.2)), L, 0.014, r.n, { k: i, droop: 0.05 }), 'hair', 'jaw', distGrad(base, L, [[0, S.hair[1]], [1, S.beard]]), 0.05);
  }
  if (S.horns) for (const [s] of SIDES) { // chifres curtos dourados (Dragão Oriental)
    const r = onDir(v3(s * 0.45, 0.85, 0.25)), base = r.p.clone().addScaledVector(r.n, -0.004);
    B.add(horn(base, v3(s * 0.3, 1, -0.55), 0.085, 0.014, { n: 6, segs: 4, bend: v3(s * 0.01, 0.01, -0.03) }), 'metal', 'head', distGrad(base, 0.085, [[0, 0xb8861c], [1, 0xffe08a]]), 0.03);
    B.add(horn(base.clone().add(v3(0, 0.03, -0.02)), v3(s * 0.8, 0.6, -0.2), 0.035, 0.007, { n: 4, segs: 2, bend: v3(0, 0.008, 0) }), 'metal', 'head', 0xf2c860, 0.03);
  }
  if (crest) for (let i = 0; i < 3; i++) { // crista de chama (Fênix híbrida)
    const r = onDir(v3((i - 1) * 0.35, 0.95, -0.1));
    B.add(flameTongue(r.p.clone(), v3((i - 1) * 0.35, 1, -0.4), 0.2 - Math.abs(i - 1) * 0.04, 0.035, 60 + i, { wind: v3(0, 0.2, -1), amp: 0.04 }), 'flame', 'head', flameColorOf(0xfff3b0, 0xff9a20, 0xff4a8a));
  }
}

/** mão humana com dedos de três falanges (garras opcionais) */
export function humanHands(B, rig, S, { bulk = 1, mat = 'skin', col, claws = null } = {}) {
  for (const [s, S2] of SIDES) {
    const { W, dH, K } = handFrame(s);
    const hPath = [W.clone().addScaledVector(dH, -0.012), W.clone().addScaledVector(dH, 0.03), W.clone().addScaledVector(dH, 0.065), K.clone().addScaledVector(dH, 0.004)];
    B.add(tube(hPath, [[0.054, 0.034], [0.06, 0.036], [0.06, 0.031], [0.055, 0.025]].map(([a, b]) => [a * bulk, b * bulk]), { n: 8, jit: 0.002, k: 80 + s, shape: (t) => 1 + 0.08 * Math.abs(Math.sin(t)) }), mat, 'hand_' + S2, col, 0.05);
    for (const [f, , , , sc2] of [...FINGERS, ['thumb', 0, 0, 0, 1.12]]) for (let k = 1; k <= 3; k++) {
      const e = rig.get(`${f}${k}_${S2}`), dir = e.tail.clone().sub(e.head).normalize(), r = [0.0156, 0.0144, 0.013][k - 1] * sc2 * bulk;
      const a = e.head.clone().addScaledVector(dir, -r * 0.6), b = e.tail.clone().addScaledVector(dir, k === 3 ? 0 : r * 0.3);
      B.add(tube([a, a.clone().lerp(b, 0.5), b], [r, r * 1.04, r * 0.92], { n: 8, apex1: k === 3 ? r * 0.8 : 0, jit: 0.001, k: k * 13 }), mat, e.name, col, 0.05);
      if (k === 3 && claws) { const base = e.tail.clone().addScaledVector(dir, -0.004); B.add(horn(base, dir, 0.04, r * 0.85, { n: 4, segs: 3, bend: v3(-s * 0.005, -0.014, 0) }), claws[1], e.name, claws[0], 0.03); }
    }
  }
}

/** monta a forma humana de um dos cinco frutos */
export function buildHumano(ch, mats) {
  const S = HUMAN_SPEC[ch];
  const rig = new Rig(bipedBones(false));
  const B = new Builder(rig);
  const rand = rng(S.seed), bulk = S.bulk, front = Math.PI / 2;
  const skinC = C(S.skin);
  const topGrad = yGradient([[0.95, S.top[0]], [1.2, S.top[1]], [1.5, S.top[2]]]);

  // ---------------- tronco: casaco/túnica/armadura ----------------
  const tDefs = [[0.9, 0.165, 0.122, 0.115], [0.98, 0.172, 0.128, 0.122], [1.07, 0.168, 0.125, 0.12], [1.16, 0.166, 0.124, 0.118], [1.25, 0.18, 0.134, 0.122], [1.33, 0.198, 0.15, 0.13], [1.41, 0.21, 0.162, 0.138], [1.49, 0.214, 0.16, 0.14], [1.545, 0.198, 0.142, 0.132], [1.585, 0.15, 0.104, 0.108], [1.605, 0.098, 0.08, 0.085]]
    .map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk]);
  const tys = denseDefs(tDefs).map((d) => d[0]), tv = (y) => vAt(tys, y), tu = (th) => th / TAU;
  const torso = hloft(denseDefs(tDefs), 48, {
    f: (t, i, d) => 1 + 0.06 * smooth(1.3, 1.36, d[0]) * (1 - smooth(1.46, 1.52, d[0])) * (gauss(adiff(t, front - 0.55), 0, 0.38) + gauss(adiff(t, front + 0.55), 0, 0.38)) - 0.025 * gauss(d[0], 1.41, 0.07) * gauss(adiff(t, front), 0, 0.12) + 0.03 * gauss(d[0], 1.16, 0.09) * gauss(adiff(t, front), 0, 0.5),
    jit: 0.003, k: 100,
  });
  const torsoSkin = { auto: ['hips', 'spine', 'spine1', 'chest', 'neck'], soft: 0.05 };
  B.add(torso, S.topMat, torsoSkin, topGrad, 0.05);
  // frente: transpasse (oriental), abertura com friso (demais)
  if (S.wrap) {
    B.add(ribbon(torso.surf, arcUV([tu(front + 0.5), tv(1.6)], [tu(front - 0.35), tv(1.08)], 0.0, 18), { w: 0.07, h: 0.01, lift: -0.002 }), 'cloth', torsoSkin, S.wrap, 0.03);
    B.add(ribbon(torso.surf, arcUV([tu(front + 0.47), tv(1.6)], [tu(front - 0.38), tv(1.08)], 0.0, 18), { w: 0.016, h: 0.014, lift: -0.002 }), S.trimMat, torsoSkin, S.trim, 0.03);
  } else {
    B.add(ribbon(torso.surf, uvLine(0.25, tv(1.6), 0.25, tv(0.92), 20), { w: 0.03, h: 0.009, lift: -0.002 }), S.trimMat, torsoSkin, S.trim, 0.03);
    if (S.topMat === 'armor') for (const y of [1.18, 1.3, 1.42]) for (const s of [1, -1]) { // placas peitorais com friso dourado
      const g = torso.surf(tu(front - s * 0.42), tv(y));
      const pn = panel([[-0.06, 0.035], [0.06, 0.035], [0.065, -0.03], [-0.055, -0.035]], { thick: 0.012, bend: 0.3, pos: g.p.clone().addScaledVector(g.n, 0.004), q: basisQ(g.n, v3(0, 1, 0)), bevel: 0.004 });
      B.add(pn, 'armor', torsoSkin, S.top[2], 0.04);
      B.add(ribbon(pn.surf, uvLine(0.05, 0.92, 0.95, 0.92, 10), { w: 0.008, h: 0.005 }), 'metal', torsoSkin, S.trim, 0.03);
    }
  }
  for (const s of [1, -1]) { // friso das cavas
    const trim = Array.from({ length: 25 }, (_, i) => { const t = i / 24, a = lerp(1.12, Math.PI - 1.12, t); return [tu(front - s * a), tv(1.36 + 0.22 * Math.sin(Math.PI * t) ** 0.5)]; });
    B.add(ribbon(torso.surf, trim, { w: 0.026, h: 0.01, lift: -0.002 }), S.trimMat, torsoSkin, S.trim, 0.03);
  }
  if (S.sash) B.add(ribbon(torso.surf, arcUV([tu(front + 0.9), tv(1.5)], [tu(front - 0.9), tv(1.05)], 0, 20), { w: 0.05, h: 0.01, lift: -0.002 }), 'cloth', torsoSkin, (p) => C(S.sash[0]).lerp(C(S.sash[1]), clamp((1.5 - p.y) / 0.45, 0, 1)), 0.03);
  if (S.gem) { // semente esmeralda no peito
    const g = torso.surf(0.25, tv(1.38));
    B.add(blob(g.p.clone().addScaledVector(g.n, 0.012), [0.022, 0.032, 0.014], { detail: 0 }), 'glowC', 'chest', 0x3cff6a, 0.02);
    B.add(ribbon(torso.surf, arcUV([0.25 - 0.05, tv(1.43)], [0.25 + 0.05, tv(1.43)], 0.02, 12), { w: 0.012, h: 0.008 }), 'metal', torsoSkin, S.trim, 0.03);
  }
  // pescoço e trapézio
  B.add(tube([v3(0, 1.5, -0.012), v3(0, 1.6, -0.004), v3(0, 1.7, 0.008), v3(0, 1.76, 0.012)], [0.088 * bulk, 0.076 * bulk, 0.066 * bulk, 0.058], { n: 10, jit: 0.02, k: 3 }), 'skin', { auto: ['chest', 'neck', 'head'], soft: 0.03 }, skinC);
  for (const [s, S2] of SIDES) B.add(blob(v3(s * 0.1, 1.584, -0.035), [0.1 * bulk, 0.05, 0.07], { detail: 1, jit: 0.004, k: s }), S.topMat, { auto: ['chest', 'neck', 'clavicle_' + S2], soft: 0.04 }, S.top[2]);
  // gola: pelo branco em lascas (Yete) / gola alta creme (Oriental)
  if (S.collar === 'fur') for (let i = 0; i < 22; i++) {
    const a = i / 22 * TAU, rd = v3(Math.cos(a), 0, Math.sin(a)), base = v3(0, 1.56, -0.01).addScaledVector(rd, 0.15 * bulk);
    B.add(tuft(base, rd.clone().multiplyScalar(0.7).add(v3(0, 0.5 + 0.3 * rand(), 0)), 0.07 + 0.03 * rand(), 0.03, rd, { k: i, droop: 0.15 }), 'fur', { auto: ['chest', 'neck'], soft: 0.04 }, distGrad(base, 0.09, [[0, 0xc8d6ea], [1, 0xffffff]]), 0.06);
  }
  if (S.wrap) B.add(tube([v3(0, 1.57, -0.01), v3(0, 1.65, 0.0)], [[0.1, 0.09], [0.085, 0.075]], { n: 14, cap0: false, cap1: false, jit: 0.001 }), 'cloth', { auto: ['chest', 'neck'], soft: 0.04 }, S.wrap);

  // ---------------- cabeça e cabelo ----------------
  const H = humanHead(B, S, { faceCol: skinC });
  humanHair(B, S, H, rand);

  // ---------------- ombros: ombreiras (Ocidental), penas (Fênix), placas de madeira e folhas (Guardião) ----------------
  for (const [s, S2] of SIDES) {
    const sk = { auto: ['clavicle_' + S2, 'upperArm_' + S2], soft: 0.05 };
    if (S.pauldron) {
      const c = v3(s * 0.25, 1.53, -0.005);
      const pd = blob(c, [0.11 * bulk, 0.07, 0.1 * bulk], { detail: 2, jit: 0.002, k: s, deform: (p) => { if (p.y < -0.01) p.y = -0.01 + (p.y + 0.01) * 0.3; } });
      B.add(pd, 'armor', sk, S.top[1], 0.04);
      for (let i = 0; i < 3; i++) { const base = c.clone().add(v3(s * (0.03 + i * 0.03), 0.05 - i * 0.012, -0.03 + i * 0.02)); B.add(horn(base, v3(s * 0.6, 1, -0.3), 0.09 - i * 0.02, 0.018, { n: 4, segs: 3, bend: v3(s * 0.01, 0, -0.02) }), 'metal', sk, distGrad(base, 0.09, [[0, 0x9a6a10], [1, 0xffe08a]]), 0.03); }
      B.add(ribbon(pd.surf, uvLine(0, 0.42, 1, 0.42, 30), { w: 0.012, h: 0.006 }), 'metal', sk, S.trim, 0.03);
    }
    if (S.feathers) for (let i = 0; i < 7; i++) {
      const base = v3(s * (0.2 + i * 0.016), 1.55 - i * 0.012, -0.05 + i * 0.016), L = 0.1 + 0.02 * (i % 3);
      B.add(tuft(base, v3(s * 0.9, -0.2, -0.3), L, 0.028, v3(0, 1, 0), { flat: 0.25, droop: 0.12, k: i + s * 9 }), 'fur', sk, distGrad(base, L, [[0, S.feathers[0]], [0.5, S.feathers[1]], [0.8, S.feathers[2]], [1, S.feathers[3]]]), 0.04);
    }
    if (S.leaves) {
      const c = v3(s * 0.25, 1.52, -0.005);
      B.add(panel(hex(0.07), { thick: 0.016, bend: 0.5, pos: c.clone().add(v3(s * 0.02, 0.04, 0)), q: basisQ(v3(s * 0.6, 1, 0).normalize(), v3(0, 0, 1)), bevel: 0.005 }), 'bone', sk, S.bracer[0], 0.04);
      for (let i = 0; i < 5; i++) { const base = c.clone().add(v3(s * 0.05, 0.03, -0.06 + i * 0.03)); B.add(panel(leaf(0.025, 0.05), { thick: 0.005, bend: 0.5, pos: base.clone().add(v3(s * 0.03, 0.02, 0)), q: basisQ(v3(s * 0.7, 1, 0).normalize(), v3(s, -0.3, (i - 2) * 0.2).normalize()), bevel: 0.002 }), 'fur', sk, S.leaves[i % 2], 0.06); }
    }
  }

  // ---------------- braços: mangas ou pele, braçadeiras temáticas, mãos ----------------
  for (const [s, S2] of SIDES) {
    const out = v3(s, 0, 0);
    const path = [v3(s * 0.17, 1.53, -0.01), v3(s * 0.235, 1.505, -0.01), v3(s * 0.272, 1.36, -0.006), v3(s * 0.315, 1.205, -0.005), v3(s * 0.342, 1.075, 0.004), v3(s * 0.367, 0.958, 0.013)];
    const armSkin = { auto: ['clavicle_' + S2, 'upperArm_' + S2, 'foreArm_' + S2, 'hand_' + S2], soft: 0.03 };
    const [aP, aR] = dense(path, [0.08, 0.088, 0.088, 0.068, 0.065, 0.05].map((r) => r * bulk * (S.sleeve ? 1.12 : 1)), 14);
    const arm = tube(aP, aR, { n: 16, jit: 0.02, k: 30 + s, shape: (t, i, L) => 1 + gauss(i / (L - 1), 0.36, 0.13) * (0.16 * gauss(adiff(t, 0), 0, 0.7) + 0.1 * gauss(adiff(t, Math.PI), 0, 0.8)) });
    B.add(arm, S.sleeve ? 'cloth' : 'skin', armSkin, S.sleeve ? topGrad : skinC, 0.06);
    B.add(blob(v3(s * 0.25, 1.46, -0.005), [0.094 * bulk, 0.1, 0.09 * bulk], { detail: 1, jit: 0.004, k: s * 2 }), S.sleeve ? 'cloth' : 'skin', { auto: ['clavicle_' + S2, 'upperArm_' + S2], soft: 0.04 }, S.sleeve ? S.top[1] : skinC, 0.06);
    if (S.sleeve) { const uo = outAng(aP, 5, out); B.add(ribbon(arm.surf, uvLine(uo, 0.05, uo, 0.66, 14), { w: 0.014, h: 0.006, lift: -0.002 }), S.trimMat, armSkin, S.trim, 0.03); }
    // braçadeira
    const bPath = [v3(s * 0.311, 1.228, -0.006), v3(s * 0.322, 1.16, -0.004), v3(s * 0.342, 1.07, 0.004), v3(s * 0.358, 0.99, 0.01), v3(s * 0.364, 0.962, 0.013)];
    const brac = tube(bPath, [0.084, 0.081, 0.076, 0.069, 0.067].map((r) => r * bulk * (S.sleeve ? 1.08 : 1)), { n: 14, jit: 0.003, k: 60 + s });
    const [bc, bm] = S.bracer;
    B.add(brac, bm === 'glowC' ? 'armor' : bm, 'foreArm_' + S2, bm === 'glowC' ? 0xd8f4ff : bc, 0.04);
    for (const v of [0.08, 0.92]) B.add(ribbon(brac.surf, uvLine(0, v, 1, v, 24), { w: 0.02, h: 0.01, lift: -0.002 }), bm === 'glowC' ? 'glowC' : S.trimMat, 'foreArm_' + S2, bm === 'glowC' ? bc : S.trim, 0.03);
    if (bm === 'glowC') for (let i = 0; i < 5; i++) { // gelo bruto
      const sp = brac.surf(i / 5 + 0.05, 0.5), base = sp.p.clone().addScaledVector(sp.n, -0.004);
      B.add(horn(base, sp.n.clone().add(v3(0, 0.3, 0)), 0.04 + 0.015 * rand(), 0.016, { n: 4, segs: 1 }), 'glowC', 'foreArm_' + S2, 0xbff4ff, 0.04);
    }
    if (ch === 'guardiao') for (let i = 0; i < 3; i++) B.add(ribbon(brac.surf, uvLine(i / 3 + 0.1, 0.15, i / 3 + 0.1, 0.85, 10), { w: 0.006, h: 0.004 }), 'bone', 'foreArm_' + S2, 0x4a2a10, 0.04); // veios da madeira
  }
  humanHands(B, rig, S, { bulk, col: skinC });

  // ---------------- cinto com fivela temática ----------------
  {
    const bDefs = [[1.078, 0.2, 0.152, 0.142], [1.045, 0.207, 0.159, 0.148], [1.0, 0.206, 0.158, 0.147], [0.958, 0.2, 0.152, 0.143]].map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk]);
    const belt = hloft(bDefs, 32, { jit: 0.0015, k: 140 });
    B.add(belt, S.belt === S.trim ? 'metal' : 'cloth', 'hips', S.belt, 0.04);
    const g = belt.surf(0.25, 0.5), [bc, bm, shape] = S.buckle;
    const out = shape === 'hex' ? hex(0.03) : shape === 'diamond' ? diamond(0.026, 0.036) : shape === 'leaf' ? leaf(0.022, 0.036) : Array.from({ length: 12 }, (_, i) => [Math.sin(i / 12 * TAU) * 0.03, Math.cos(i / 12 * TAU) * 0.03]);
    B.add(panel(out, { thick: 0.01, pos: g.p.clone().addScaledVector(g.n, 0.004), q: basisQ(g.n, v3(0, 1, 0)), bevel: 0.003 }), bm, 'hips', bc, 0.03);
    if (S.wrap || S.sash) for (const s of [1, -1]) { // pontas da faixa
      const base = belt.surf(0.25 + s * 0.06, 0.6).p;
      B.add(tube([base, base.clone().add(v3(s * 0.02, -0.12, 0.03)), base.clone().add(v3(s * 0.03, -0.24, 0.02))], [[0.024, 0.006], [0.022, 0.005], [0.018, 0.004]], { n: 4, jit: 0.001 }), 'cloth', { auto: ['hips', 'thigh_' + (s > 0 ? 'L' : 'R')], soft: 0.06 }, S.sash ? S.sash[1] : S.trim, 0.03);
    }
  }

  // ---------------- abas do casaco / saia do manto / tabardo / faldas da armadura ----------------
  if (S.skirt) {
    const K = S.skirt, b = bulk, d = (th) => Math.abs(adiff(th, front)); // d: 0 = frente, π = costas
    const keep = K.keep ? (th) => K.keep(d(th)) : ((th) => d(th) > K.gapF && d(th) < Math.PI - K.gapB && (!K.side || Math.abs(d(th) - Math.PI / 2) > K.side));
    const defs = [[0.985, 0.203, 0.156, 0.146], [0.93, 0.212, 0.164, 0.154], [lerp(0.93, K.to, 0.35), 0.212 + K.flare * 0.4, 0.168 + K.flare * 0.4, 0.158 + K.flare * 0.4], [lerp(0.93, K.to, 0.7), 0.212 + K.flare * 0.75, 0.17 + K.flare * 0.75, 0.16 + K.flare * 0.75], [K.to, 0.212 + K.flare, 0.172 + K.flare, 0.162 + K.flare]].map((r) => [r[0], r[1] * b, r[2] * b, r[3] * b]);
    const sk = (p) => { const w = 0.85 * smooth(0.97, 0.78, p.y), sd = p.x >= 0 ? 'L' : 'R', c = Math.abs(p.x) < 0.03 ? 0.5 : 1; return [['hips', 1 - w * c], ['thigh_' + sd, w * c]]; };
    const D = drape(defs, 48, { keep, thick: K.thick || 0.008, k: 400 });
    B.add(D.soup, K.mat || 'cloth', sk, yGradient([[K.to, K.col], [0.99, S.top[1]]]), 0.05);
    for (const run of D.hems) {
      if (run.length < 2) continue;
      const hp = run.map((p) => p.clone().add(v3(0, 0.006, 0)));
      if (K.hem === 'fur') hp.forEach((p, i) => { if (i % 1 === 0) { const rd = v3(p.x, 0, p.z).normalize(); B.add(tuft(p.clone().addScaledVector(rd, -0.004), rd.clone().multiplyScalar(0.5).add(v3(0, -1, 0)), 0.06 + 0.03 * rand(), 0.03, rd, { k: 500 + i, droop: 0.04 }), 'fur', sk, distGrad(p, 0.08, [[0, 0xc8d6ea], [1, 0xffffff]]), 0.06); } });
      else {
        B.add(tube(hp, [0.011], { n: 5, up: v3(0, 1, 0), jit: 0.001 }), 'metal', sk, K.hem, 0.03);
        if (K.hem2) B.add(tube(hp.map((p) => p.clone().add(v3(0, 0.03, 0)).addScaledVector(v3(p.x, 0, p.z).normalize(), 0.003)), [0.008], { n: 4, up: v3(0, 1, 0) }), 'cloth', sk, K.hem2, 0.03);
        if (K.leafHem) hp.forEach((p, i) => { if (i % 2) return; const rd = v3(p.x, 0, p.z).normalize(); B.add(panel(leaf(0.018, 0.034), { thick: 0.004, bend: 0.3, pos: p.clone().add(v3(0, -0.022, 0)).addScaledVector(rd, 0.006), q: basisQ(rd, v3(0, 1, 0)), bevel: 0.002 }), 'fur', sk, S.leaves[i % 4 ? 0 : 1], 0.06); });
      }
    }
  }

  // ---------------- pernas: calça e botas ----------------
  for (const [s, S2] of SIDES) {
    const out = v3(s, 0, 0), legSkin = { auto: ['hips', 'thigh_' + S2, 'shin_' + S2, 'foot_' + S2], soft: 0.04 };
    const lp = [v3(s * 0.1, 1.03, 0), v3(s * 0.112, 0.95, 0), v3(s * 0.124, 0.75, 0.008), v3(s * 0.135, 0.55, 0.014), v3(s * 0.142, 0.42, 0.004), v3(s * 0.148, 0.31, -0.008)];
    const [pP, pR] = dense(lp, [0.115, 0.124, 0.112, 0.09, 0.094, 0.088].map((r) => r * bulk), 15);
    const pants = tube(pP, pR, { n: 20, jit: 0.018, k: 160 + s, shape: (t, i, L) => 1 + 0.05 * gauss(i / (L - 1), 0.62, 0.08) * gauss(adiff(t, Math.PI / 2), 0, 0.8) });
    B.add(pants, 'cloth', legSkin, yGradient([[0.3, S.pants[0]], [1.0, S.pants[1]]]), 0.06);
    const uo = outAng(pP, 6, out);
    B.add(ribbon(pants.surf, uvLine(uo, 0.03, uo, 0.97, 20), { w: 0.014, h: 0.005, lift: -0.002 }), S.trimMat, legSkin, S.trim, 0.03);
    if (S.topMat === 'armor') { const k = pants.surf(uo - 0.25, 0.5); B.add(panel(diamond(0.05, 0.065), { thick: 0.014, bend: 0.4, pos: k.p.clone().addScaledVector(k.n, 0.006), q: basisQ(k.n, v3(0, 1, 0)), bevel: 0.004 }), 'armor', 'shin_' + S2, S.top[2], 0.04); }
    const bx = s * 0.152;
    const shaft = hloft([[0.07, 0.074, 0.079, 0.079, -0.02, bx], [0.2, 0.074, 0.078, 0.076, -0.016, bx], [0.31, 0.079, 0.083, 0.079, -0.01, bx], [0.335, 0.088, 0.093, 0.088, -0.008, bx], [0.375, 0.09, 0.095, 0.09, -0.006, bx], [0.38, 0.06, 0.06, 0.06, -0.006, bx]].map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk, r[4], r[5]]), 20, { k: 200 + s });
    B.add(shaft, 'armor', { auto: ['shin_' + S2, 'foot_' + S2], soft: 0.05 }, S.boot, 0.04);
    const flat = (p) => { if (p.y < 0.004) p.y = 0.004; };
    const bc = (p) => (p.y < 0.022 ? C(S.sole) : C(S.boot));
    const foot = tube([v3(s * 0.155, 0.075, -0.1), v3(s * 0.157, 0.08, -0.03), v3(s * 0.16, 0.075, 0.05), v3(s * 0.162, 0.062, 0.11)], [[0.076, 0.068], [0.074, 0.074], [0.064, 0.076], [0.052, 0.072]], { n: 10, up: v3(0, 1, 0), offset: flat, jit: 0.002, k: 210 + s });
    B.add(foot, 'armor', 'foot_' + S2, bc);
    const toe = tube([v3(s * 0.162, 0.06, 0.1), v3(s * 0.165, 0.052, 0.16), v3(s * 0.167, 0.04, 0.215)], [[0.054, 0.07], [0.046, 0.066], [0.03, 0.052]], { n: 10, up: v3(0, 1, 0), offset: flat, apex1: 0.01, k: 220 + s });
    B.add(toe, 'armor', 'toe_' + S2, bc, 0.03);
    B.add(ribbon(shaft.surf, uvLine(0, 0.88, 1, 0.88, 20), { w: 0.012, h: 0.005 }), S.bootTrim === 0x7fe8ff ? 'glowC' : 'metal', 'shin_' + S2, S.bootTrim, 0.02);
    B.add(ribbon(toe.surf, uvLine(0, 0.1, 1, 0.1, 16), { w: 0.008, h: 0.004 }), 'metal', 'toe_' + S2, S.bootTrim === 0x7fe8ff ? 0xc8d6ea : S.bootTrim, 0.02);
    if (S.collar === 'fur') for (let i = 0; i < 9; i++) { // punho de pelo na bota
      const a = i / 9 * TAU, rd = v3(Math.cos(a), 0, Math.sin(a)), base = v3(bx, 0.37, -0.006).addScaledVector(rd, 0.085 * bulk);
      B.add(tuft(base, rd.clone().multiplyScalar(0.6).add(v3(0, -0.6, 0)), 0.05, 0.026, rd, { k: i + 300, droop: 0.05 }), 'fur', 'shin_' + S2, 0xeef4fb, 0.06);
    }
  }

  const built = B.build(mats, ch + '_humano');
  built.mats = mats; built.kind = 'biped';
  return built;
}
