// FRUTO PERDIDO | TIGRE BRANCO (Baihu, Celestial do Oeste) — formas HUMANA e HÍBRIDA (esqueleto do
// guerreiro bípede, mesmas animações) e COMPLETA (felino quadrúpede sobre o esqueleto da fera).
// Estilo facetado procedural, sem texturas; listras feitas como traços afinados sobre as superfícies.
//  · Humana: cabelo branco penteado para trás com mechas pretas, olhos dourados, regata branca com
//    listras pretas e frisos prateados nas cavas, braços morenos listrados, cinto dourado com sete
//    estrelas, braçais pretos com faixas brancas, calça branca com faixa lateral preta, botas pretas
//    com frisos dourados.
//  · Híbrida: homem-tigre de pelagem branca listrada, juba e barba loiras, orelhas de felino, olhos
//    dourados, frisos prateados nos ombros, cinto de estrelas, braçais, garras douradas, pés de fera e
//    cauda listrada de ponta preta.
//  · Completa: tigre branco feroz de listras tribais (espirais), sem juba, corpo musculoso, chifres
//    pretos curvos, losango preto na testa, olhos laranja luminosos, boca aberta com presas, garras
//    douradas e cauda longa com losangos pretos e ponta preta.
import * as THREE from 'three';
import { v3, TAU, Rig, Builder, hloft, tube, horn, blob, panel, ribbon, cut, sculpt, rng, gauss, adiff, frames, yGradient, Soup, lerp, smooth, clamp } from './kit.js';
import { PAL_T as P, makeMaterials } from './materials.js';
import { bipedBones, handFrame, FINGERS, HEAD_C, SIDES } from './biped.js';
import { bestaBeastBones } from './besta.js';

const C = (h) => new THREE.Color(h);
const uvLine = (u0, v0, u1, v1, n = 16) => Array.from({ length: n + 1 }, (_, i) => [lerp(u0, u1, i / n), lerp(v0, v1, i / n)]);
/** curva uv de a até b com arqueamento em v (bow) e em u (bowU) */
const arcUV = (a, b, bow = 0, n = 12, bowU = 0) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, k = Math.sin(Math.PI * t); return [lerp(a[0], b[0], t) + bowU * k, lerp(a[1], b[1], t) + bow * k]; });
/** posição v (0..1, por anel) de um valor y/z numa lista monotônica de anéis */
const vAt = (ys, y) => {
  const n = ys.length - 1, asc = ys[n] > ys[0];
  for (let i = 0; i < n; i++) { const a = ys[i], b = ys[i + 1]; if ((y - a) * (y - b) <= 0 && a !== b) return (i + (y - a) / (b - a)) / n; }
  return (asc ? y < ys[0] : y > ys[0]) ? 0 : 1;
};
const _t = v3();

/** cor por distância a um ponto-base: stops = [[t, hex], ...] */
function distGrad(base, L, stops) {
  const cs = stops.map(([t, h]) => [t, C(h)]), out = new THREE.Color(), b = base.clone();
  return (p) => {
    const t = clamp(_t.subVectors(p, b).length() / L, 0, 1);
    for (let i = 0; i < cs.length - 1; i++) if (t <= cs[i + 1][0]) return out.copy(cs[i][1]).lerp(cs[i + 1][1], (t - cs[i][0]) / (cs[i + 1][0] - cs[i][0]));
    return out.copy(cs[cs.length - 1][1]);
  };
}
/** tufo/espeto facetado achatado contra a normal nrm */
function tuft(base, dir, L, w, nrm, { segs = 2, flat = 0.4, droop = 0.18, k = 0, curl } = {}) {
  const d = dir.clone().normalize();
  let up;
  if (nrm) { up = v3().crossVectors(nrm, d); if (up.lengthSq() < 1e-6) up = undefined; else up.normalize(); }
  return horn(base, d, L, w, { n: 4, segs, flat, up, bend: curl || v3(0, -L * droop, 0), jit: 0.0015, k });
}
/** listra afinada sobre uma superfície: ws = [w0, w1] ou [w0, wMeio, w1] */
function stripe(B, surf, uv, ws, skin, { col = P.stripe, mat = 'fur', h = 0.006, lift = -0.0016 } = {}) {
  if (ws.length === 2) { B.add(ribbon(surf, uv, { w: ws[0], w1: ws[1], h, lift }), mat, skin, col, 0.03); return; }
  const m = Math.floor(uv.length / 2);
  B.add(ribbon(surf, uv.slice(0, m + 1), { w: ws[0], w1: ws[1], h, lift }), mat, skin, col, 0.03);
  B.add(ribbon(surf, uv.slice(m), { w: ws[1], w1: ws[2], h, lift }), mat, skin, col, 0.03);
}
/** quaternion de uma base com normal n (Z local) e "cima" aproximado up (Y local) */
function basisQ(n, up) {
  const z = n.clone().normalize();
  const x = v3().crossVectors(up, z).normalize();
  const y = v3().crossVectors(z, x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
const smoothPath = (pts, n) => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5).getPoints(n);
/** estrela de cinco pontas (contorno 2D) */
const star = (r, k = 0.42) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU, rr = i % 2 ? r * k : r; return [Math.sin(a) * rr, Math.cos(a) * rr]; });
const goldGrad = (base, L) => distGrad(base, L, [[0, P.goldDeep], [0.35, P.gold], [1, P.goldLight]]);

// =============================================================================================
// FORMAS BÍPEDES
// =============================================================================================
/** monta o Tigre bípede. form: 'humano' | 'hibrido' */
export function buildTigreBiped(form = 'humano', mats = makeMaterials('tigre')) {
  const hyb = form === 'hibrido';
  const rig = new Rig(bipedBones(hyb));
  const B = new Builder(rig);
  const rand = rng(hyb ? 1111 : 777);
  const bulk = hyb ? 1.12 : 1.04;
  const front = Math.PI / 2;
  const skinC = C(P.skin), faceC = C(hyb ? P.face : P.skin);
  const furC = yGradient([[0.1, P.whiteShade], [0.7, P.whiteMid], [1.3, P.white]]);
  const SM = hyb ? 'fur' : 'skin'; // material da pele exposta (braços, pescoço)
  const outAng = (path, i, out, up = v3(0, 0, 1)) => { const F = frames(path, up); return Math.atan2(F.Y[i].dot(out), F.X[i].dot(out)) / TAU; };

  // ---------------- tronco: regata branca (humana) / tronco de pelo (híbrida) ----------------
  const tDefs = [[0.9, 0.165, 0.122, 0.115], [0.98, 0.172, 0.128, 0.122], [1.07, 0.168, 0.125, 0.12], [1.16, 0.166, 0.124, 0.118], [1.25, 0.18, 0.134, 0.122], [1.33, 0.198, 0.15, 0.13], [1.41, 0.21, 0.162, 0.138], [1.49, 0.214, 0.16, 0.14], [1.545, 0.198, 0.142, 0.132], [1.585, 0.15, 0.104, 0.108], [1.605, 0.098, 0.08, 0.085]]
    .map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk]);
  const tys = tDefs.map((d) => d[0]);
  const tv = (y) => vAt(tys, y), tu = (th) => th / TAU;
  const torso = hloft(tDefs, hyb ? 30 : 40, {
    f: (t, i) => 1 + (i >= 5 && i <= 7 ? 0.06 * (gauss(adiff(t, front - 0.55), 0, 0.38) + gauss(adiff(t, front + 0.55), 0, 0.38)) - 0.025 * gauss(adiff(t, front), 0, 0.12) : 0)
      + (i >= 2 && i <= 4 ? 0.03 * gauss(adiff(t, front), 0, 0.5) : 0) + (i >= 6 && i <= 7 ? 0.04 * gauss(adiff(t, -front), 0, 0.7) : 0),
    dy: (t, i) => (i === 4 ? -0.02 * gauss(adiff(t, front), 0, 0.6) : 0), jit: 0.003, k: 100,
  });
  const torsoSkin = { auto: ['hips', 'spine', 'spine1', 'chest', 'neck'], soft: 0.05 };
  B.add(torso, hyb ? 'fur' : 'cloth', torsoSkin, hyb ? furC : yGradient([[0.95, P.whiteShade], [1.2, P.whiteMid], [1.45, P.white]]), 0.05);
  const tMat = hyb ? 'fur' : 'cloth';
  for (const s of [1, -1]) {
    // frente: chevrons do flanco para o esterno
    [[1.2, 1.56, 0.32, 1.47, 0.04], [1.24, 1.47, 0.38, 1.39, 0.045], [1.3, 1.38, 0.52, 1.315, 0.04], [1.36, 1.28, 0.7, 1.235, 0.034], [1.45, 1.17, 0.98, 1.12, 0.03]].forEach(([a0, y0, a1, y1, w]) =>
      stripe(B, torso.surf, arcUV([tu(front - s * a0), tv(y0)], [tu(front - s * a1), tv(y1)], 0.025, 12), [w * 0.7, w, 0.003], torsoSkin, { mat: tMat }));
    // costas: do flanco para a coluna
    [[1.28, 1.53, 0.2, 1.46, 0.042], [1.32, 1.42, 0.26, 1.35, 0.045], [1.38, 1.3, 0.36, 1.24, 0.04], [1.42, 1.18, 0.5, 1.13, 0.034]].forEach(([b0, y0, b1, y1, w]) =>
      stripe(B, torso.surf, arcUV([tu(-front + s * b0), tv(y0)], [tu(-front + s * b1), tv(y1)], 0.025, 12), [w * 0.7, w, 0.003], torsoSkin, { mat: tMat }));
    // friso prateado da cava (sobre o ombro, da frente às costas)
    const trim = Array.from({ length: 25 }, (_, i) => { const t = i / 24, a = lerp(1.12, Math.PI - 1.12, t); return [tu(front - s * a), tv(1.36 + 0.22 * Math.sin(Math.PI * t) ** 0.5)]; });
    B.add(ribbon(torso.surf, trim, { w: 0.034, h: 0.012, lift: -0.002 }), 'metal', torsoSkin, P.silver, 0.03);
    B.add(ribbon(torso.surf, trim, { w: 0.012, h: 0.016, lift: -0.002 }), 'metal', torsoSkin, 0xe8eef8, 0.02);
  }
  if (!hyb) B.add(ribbon(torso.surf, uvLine(0.25, tv(1.605), 0.25, tv(1.5), 8), { w: 0.07, w1: 0.004, h: 0.004, lift: -0.001 }), 'skin', torsoSkin, skinC, 0.04); // decote em V
  // pescoço e trapézio
  B.add(tube([v3(0, 1.5, -0.012), v3(0, 1.6, -0.004), v3(0, 1.7, 0.008), v3(0, 1.76, 0.012)], [0.088 * bulk, 0.076 * bulk, 0.066 * bulk, 0.058], { n: 10, jit: 0.02, k: 3 }),
    SM, { auto: ['chest', 'neck', 'head'], soft: 0.03 }, hyb ? P.white : skinC);
  for (const [s, S] of SIDES) B.add(blob(v3(s * 0.1, 1.584, -0.035), [0.1 * bulk, 0.05, 0.07], { detail: 1, jit: 0.004, k: s }), hyb ? 'fur' : 'cloth', { auto: ['chest', 'neck', 'clavicle_' + S], soft: 0.04 }, P.white);

  // ---------------- cabeça ----------------
  const Hc = HEAD_C;
  const hc = v3(0, Hc.y + 0.05, Hc.z - 0.006), hr = hyb ? [0.1, 0.12, 0.112] : [0.094, 0.118, 0.106], ML = -0.1;
  const headDeform = (p, d) => {
    if (d.y < 0) { const c = Math.sqrt(Math.max(0.05, 1 - d.y * d.y)); const k = lerp(1, 1 / Math.max(0.5, c), 0.84); p.x *= k; p.z *= k; }
    const fr = smooth(0.15, 0.7, d.z);
    if (p.z > 0.072) p.z = 0.072 + (p.z - 0.072) * 0.5;
    p.z += 0.016 * fr * gauss(p.y, -0.012, 0.013) * (1 - 0.5 * gauss(p.x, 0, 0.014));
    p.z -= 0.011 * fr * gauss(p.y, -0.04, 0.012) * (gauss(p.x, 0.04, 0.017) + gauss(p.x, -0.04, 0.017));
    const cb = gauss(p.y, -0.07, 0.016) * (gauss(p.x, 0.064, 0.02) + gauss(p.x, -0.064, 0.02)) * fr;
    p.z += 0.01 * cb; p.x += Math.sign(p.x) * (hyb ? 0.014 : 0.008) * cb;
    if (hyb) p.z += 0.014 * fr * gauss(p.y, -0.065, 0.025) * gauss(p.x, 0, 0.035); // focinho curto
    p.x *= 1 + 0.08 * gauss(p.y, -0.09, 0.02) * (1 - fr);
    if (p.z < 0) p.z *= 1.05;
    if (p.y < ML) p.y = ML + (p.y - ML) * 0.1;
  };
  const head = blob(hc, hr, { detail: 3, deform: headDeform, jit: 0.0012, k: 2 });
  const onDir = (d) => { d = d.clone().normalize(); return head.surf(Math.atan2(d.z, d.x) / TAU, Math.asin(clamp(d.y, -1, 1)) / Math.PI + 0.5); };
  const vOf = (y) => Math.asin(clamp((y - 0.05) / hr[1], -0.99, 0.99)) / Math.PI + 0.5;
  const onHead = (t, y) => head.surf(t / TAU, vOf(y));
  B.add(head, 'skin', 'head', faceC, 0.07);
  const jawRings = [[-0.035, 0.09, 0.078, 0.042], [-0.068, 0.092, 0.084, 0.034], [-0.098, 0.074, 0.083, 0.026], [-0.123, 0.05, 0.077, 0.02], [-0.139, 0.03, 0.062, 0.015]];
  const jaw = hloft(jawRings.map(([y, rx, rf, rb]) => [Hc.y + y, rx * (hyb ? 1.06 : 1), rf, rb, Hc.z + 0.002]), 18, { sq: 0.3, jit: 0.0012, k: 9 });
  B.add(jaw, 'skin', 'jaw', faceC, 0.06);
  B.add(blob(v3(0, Hc.y - 0.06, Hc.z + 0.025), [0.05, 0.022, 0.04], { detail: 1 }), 'skin', 'head', P.mouth, 0);
  if (hyb) for (const s of [1, -1]) { // presas curtas
    const up = onHead(front - s * 0.3, -0.05).p.addScaledVector(v3(Math.cos(front - s * 0.3), 0, Math.sin(front - s * 0.3)), -0.01);
    B.add(horn(up, v3(0, -1, 0.15), 0.03, 0.007, { n: 4, segs: 2, bend: v3(0, 0, 0.004) }), 'bone', 'head', P.teeth, 0.03);
  }
  { // nariz (cunha facetada; rosado e largo na híbrida)
    const zf = onHead(front, -0.005).p.z - Hc.z, wN = hyb ? 1.35 : 1;
    const Q = (x, y, z) => v3(x * wN, Hc.y + y, Hc.z + zf + z - 0.1);
    const T = Q(0, 0.036, 0.098), TL = Q(0.014, 0.018, 0.097), TR = Q(-0.014, 0.018, 0.097), Tip = Q(0, -0.022, 0.13), NL = Q(0.027, -0.03, 0.102), NR = Q(-0.027, -0.03, 0.102), Bb = Q(0, -0.034, 0.11);
    const S = new Soup(), hint = Q(0, 0, 0.08);
    S.tri(T, TL, Tip, hint); S.tri(T, Tip, TR, hint); S.tri(TL, NL, Tip, hint); S.tri(TR, Tip, NR, hint); S.tri(NL, Bb, Tip, hint); S.tri(NR, Tip, Bb, hint);
    B.add(S, 'skin', 'head', hyb ? P.faceDark : P.skin, 0.05);
    if (hyb) B.add(blob(Q(0, -0.024, 0.128), [0.02, 0.011, 0.01], { detail: 1 }), 'skin', 'head', P.nose, 0.03);
  }
  for (const [s] of SIDES) {
    // olhos dourados luminosos
    const e = onHead(front - s * 0.4, 0.013);
    const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), e.n).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), s * (hyb ? 0.28 : 0.16)));
    B.add(blob(e.p.clone().addScaledVector(e.n, -0.003), [0.025, 0.013, 0.008], { detail: 0, q }), 'skin', 'head', 0x2a1a10, 0.02);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.0004), [0.0168, 0.0076, 0.006], { detail: 1, q }), 'glowC', 'head', 0xffffff, 0);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.0032), [hyb ? 0.0028 : 0.0048, 0.0046, 0.003], { detail: 0, q }), 'glowR', 'head', 0xffffff, 0);
    // sobrancelhas brancas / creme grossas
    const bp = [[0.11, 0.036], [0.36, 0.047], [0.7, 0.064]].map(([a, y]) => { const r = onHead(front - s * a, y); return r.p.addScaledVector(r.n, 0.003); });
    B.add(tube(bp, [[0.0085, 0.0055], [0.0095, 0.006], [0.004, 0.003]], { n: 4, up: v3(0, 1, 0), cap1: true }), 'hair', 'head', hyb ? P.cream : P.hairShade, 0.04);
    const ea = onHead(s > 0 ? 0 : Math.PI, 0.0);
    if (hyb) {
      // listras do rosto: testa e maçãs
      for (const [a0, y0, a1, y1, w] of [[0.62, -0.01, 0.95, -0.03, 0.011], [0.66, -0.045, 1.0, -0.06, 0.01], [0.6, -0.075, 0.92, -0.085, 0.008], [0.12, 0.075, 0.3, 0.105, 0.008], [0.3, 0.07, 0.58, 0.1, 0.009], [0.5, 0.045, 0.8, 0.075, 0.009]])
        stripe(B, head.surf, arcUV([(front - s * a0) / TAU, vOf(y0)], [(front - s * a1) / TAU, vOf(y1)], 0, 8), [w, 0.002], 'head', { mat: 'skin', h: 0.003, lift: -0.0006 });
      // orelhas de felino: brancas com miolo rosado, no alto da cabeça
      const er = onHead(front - s * 1.25, 0.095);
      const eb = er.p.clone().addScaledVector(er.n, -0.008);
      B.add(tuft(eb, v3(s * 0.55, 1, -0.15), 0.085, 0.045, v3(0, 0, 1), { segs: 2, flat: 0.32, droop: 0.02 }), 'fur', 'head', P.white, 0.04);
      B.add(tuft(eb.clone().add(v3(-s * 0.004, 0.006, 0.012)), v3(s * 0.55, 1, -0.1), 0.06, 0.028, v3(0, 0, 1), { segs: 2, flat: 0.25, droop: 0.02 }), 'skin', 'head', P.earIn, 0.04);
    } else B.add(blob(ea.p.clone().addScaledVector(ea.n, 0.004), [0.011, 0.031, 0.021], { detail: 1, jit: 0.002 }), 'skin', 'head', P.skinDark, 0.05);
  }

  // ---------------- cabelo branco penteado para trás com mechas pretas / juba loira ----------------
  {
    const g = head.geo.clone(); const pa = g.attributes.position; const tmp = v3();
    for (let i = 0; i < pa.count; i++) { tmp.fromBufferAttribute(pa, i); const d = tmp.clone().sub(hc).normalize(); tmp.addScaledVector(d, 0.006); pa.setXYZ(i, tmp.x, tmp.y, tmp.z); }
    const capG = cut(g, (c) => { const y = c.y - Hc.y, z = c.z - Hc.z; return (z > 0.03 && y < 0.082) || (y < 0.028 && z > -0.035) || y < -0.03 || (z > 0.07 && y < 0.098); });
    B.add(capG, 'hair', 'head', yGradient([[Hc.y + 0.0, hyb ? P.creamDeep : P.hairShade], [Hc.y + 0.12, hyb ? P.cream : P.hair]]), 0.05);
    const dirOf = (az, el) => v3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const spikes = [];
    // topete: mechas da testa erguidas e varridas para trás
    for (let i = 0; i < 5; i++) { const az = (i - 2) * 0.26; spikes.push({ az, el: 0.66, dir: v3(Math.sin(az) * 0.4, hyb ? 0.6 : 0.42, -0.85), L: 0.12 + 0.03 * (2 - Math.abs(i - 2)), r: 0.03, bend: v3(0, -0.025, -0.05) }); }
    for (const [el, n, L, up, a0] of [[1.12, 5, hyb ? 0.19 : 0.15, 0.25, 0.6], [0.8, 8, hyb ? 0.2 : 0.16, 0.08, 0.85], [0.42, 10, hyb ? 0.2 : 0.13, -0.05, 1.2], [0.05, 9, hyb ? 0.2 : 0.11, -0.3, 1.5], [-0.3, 7, hyb ? 0.18 : 0.09, -0.55, 1.8]]) {
      for (let j = 0; j < n; j++) {
        const az = lerp(a0, TAU - a0, n === 1 ? 0.5 : j / (n - 1)) + (rand() - 0.5) * 0.12;
        const d = dirOf(az, el);
        spikes.push({ az, el, dir: v3(d.x * (hyb ? 0.85 : 0.55), d.y * 0.3 + up - (hyb ? 0.15 : 0.05), d.z * 0.3 - 1.0), L: L * (0.85 + 0.3 * rand()), r: 0.03 * (0.9 + 0.25 * rand()), bend: v3(d.x * 0.01, -0.012, -0.03) });
      }
    }
    spikes.forEach((sp, i) => {
      const L = sp.L * (hyb ? 1.2 : 0.95);
      const r = onDir(dirOf(sp.az, sp.el));
      const base = r.p.clone().addScaledVector(r.n, -0.008);
      const up = v3().crossVectors(r.n, sp.dir).normalize();
      const g2 = horn(base, sp.dir, L, sp.r * (hyb ? 1.12 : 1), { n: 4, segs: 3, flat: 0.5, bend: sp.bend, up, jit: 0.002, k: i });
      // mechas pretas nas laterais do topo (humana) / pontas creme e douradas (híbrida)
      const streak = !hyb && sp.el > 0.3 && sp.el < 1.0 && Math.abs(Math.sin(sp.az)) > 0.55 && (i % 3 !== 1);
      const col = hyb ? distGrad(base, L, [[0, P.creamDeep], [0.3, P.cream], [0.75, 0xfaf6e8], [1, rand() < 0.4 ? P.goldLight : 0xffffff]])
        : streak ? distGrad(base, L, [[0, P.stripe], [0.7, P.stripeMid], [1, P.stripe]]) : distGrad(base, L, [[0, P.hairShade], [0.25, P.hair], [1, 0xffffff]]);
      const back = base.y > Hc.y + 0.08 && base.z < Hc.z - 0.02;
      B.add(g2, 'hair', back ? { auto: ['head', 'hair1', 'hair2'], soft: 0.035 } : 'head', col, 0.05);
    });
  }
  if (hyb) {
    // barba loira pontuda e costeletas
    for (let i = 0; i <= 14; i++) {
      const c = 1 - Math.abs(i / 14 - 0.5) * 2;
      const t = front + (i / 14 - 0.5) * 2.7, v = 0.4 + 0.55 * c ** 0.5;
      const r = jaw.surf(t / TAU, Math.min(0.95, v));
      const L = 0.035 + 0.07 * c ** 2 + 0.01 * rand();
      const base = r.p.clone().addScaledVector(r.n, -0.004);
      B.add(tuft(base, r.n.clone().multiplyScalar(0.5).add(v3(0, -1.6, 0.2)), L, 0.016, r.n, { k: i, droop: 0.05 }), 'hair', 'jaw', distGrad(base, L, [[0, P.creamDeep], [0.5, P.cream], [1, P.goldLight]]), 0.06);
    }
    for (const [s] of SIDES) for (let i = 0; i < 7; i++) {
      const r = onHead(front - s * (0.95 + i * 0.13), -0.05 + i * 0.014);
      const base = r.p.clone().addScaledVector(r.n, -0.004);
      B.add(tuft(base, r.n.clone().add(v3(0, -0.5, -0.9)), 0.06, 0.02, r.n, { k: i + 20 }), 'hair', 'head', distGrad(base, 0.06, [[0, P.cream], [1, 0xffffff]]), 0.06);
    }
  }

  // ---------------- braços, friso, braçais e mãos ----------------
  for (const [s, S] of SIDES) {
    const out = v3(s, 0, 0);
    const path = [v3(s * 0.17, 1.53, -0.01), v3(s * 0.235, 1.505, -0.01), v3(s * 0.272, 1.36, -0.006), v3(s * 0.315, 1.205, -0.005), v3(s * 0.342, 1.075, 0.004), v3(s * 0.367, 0.958, 0.013)];
    const R = [0.08, 0.088, 0.088, 0.068, 0.065, 0.05].map((r) => r * bulk);
    const arm = tube(path, R, { n: hyb ? 10 : 14, jit: 0.02, k: 30 + s, shape: (t, i) => (i === 2 ? 1 + 0.16 * gauss(adiff(t, 0), 0, 0.7) + 0.1 * gauss(adiff(t, Math.PI), 0, 0.8) : 1) });
    const armSkin = { auto: ['clavicle_' + S, 'upperArm_' + S, 'foreArm_' + S, 'hand_' + S], soft: 0.03 };
    B.add(arm, SM, armSkin, hyb ? furC : skinC, 0.06);
    B.add(blob(v3(s * 0.25, 1.46, -0.005), [0.094 * bulk, 0.1, 0.09 * bulk], { detail: 1, jit: 0.004, k: s * 2 }), SM, { auto: ['clavicle_' + S, 'upperArm_' + S], soft: 0.04 }, hyb ? P.white : skinC, 0.06);
    const uo = outAng(path, 2, out);
    [[0.14, 0.17], [0.25, 0.2], [0.36, 0.22], [0.46, 0.2], [0.55, 0.15]].forEach(([v, a], i) => { // listras diagonais no lado de fora
      if (!hyb && i === 0) return;
      stripe(B, arm.surf, arcUV([uo - a, v + 0.035], [uo + a * 0.8, v - 0.03], 0, 10), [0.004, 0.03 * bulk, 0.003], armSkin, { mat: SM, h: 0.005 });
    });
    if (hyb) { // espetos de pelo no ombro e no cotovelo
      for (let i = 0; i < 6; i++) {
        const sp = arm.surf(uo + (i - 2.5) * 0.06, 0.42 + (i % 2) * 0.05);
        const base = sp.p.clone().addScaledVector(sp.n, -0.006);
        B.add(tuft(base, sp.n.clone().add(v3(0, -0.8, -0.8)), 0.06 + 0.02 * rand(), 0.022, sp.n, { k: i + 70 }), 'fur', armSkin, distGrad(base, 0.07, [[0, P.whiteMid], [1, P.cream]]), 0.06);
      }
      for (let i = 0; i < 5; i++) {
        const base = v3(s * (0.3 + i * 0.012), 1.53 - i * 0.015, -0.06 + i * 0.03);
        B.add(tuft(base, v3(s * 0.8, 0.6, -0.2), 0.06, 0.022, v3(0, 0, 1), { k: i + 80, droop: 0.05 }), 'fur', { auto: ['clavicle_' + S, 'upperArm_' + S], soft: 0.04 }, distGrad(base, 0.06, [[0, P.white], [1, P.cream]]), 0.06);
      }
    }
    // braçal preto com faixas brancas largas
    const bPath = [v3(s * 0.311, 1.228, -0.006), v3(s * 0.322, 1.16, -0.004), v3(s * 0.342, 1.07, 0.004), v3(s * 0.358, 0.99, 0.01), v3(s * 0.364, 0.962, 0.013)];
    const to = outAng(bPath, 2, out) * TAU;
    const brac = tube(bPath, [0.084, 0.081, 0.076, 0.069, 0.067].map((r) => r * bulk), { n: hyb ? 10 : 16, jit: 0.003, k: 60 + s, shape: (t) => 1 + 0.07 * gauss(adiff(t, to), 0, 0.55) });
    B.add(brac, 'armor', 'foreArm_' + S, P.stripe, 0.04);
    for (const v of [0.06, 0.94]) B.add(ribbon(brac.surf, uvLine(0, v, 1, v, 24), { w: 0.036, h: 0.011, lift: -0.002 }), 'paint', 'foreArm_' + S, P.white, 0.03);
    B.add(ribbon(brac.surf, uvLine(to / TAU + 0.03, 0.12, to / TAU + 0.03, 0.88, 10), { w: 0.014, h: 0.008 }), 'metal', 'foreArm_' + S, P.silver, 0.03);

    // mão: pele morena / pelo branco com garras douradas
    const { W, dH, K } = handFrame(s);
    const hPath = [W.clone().addScaledVector(dH, -0.012), W.clone().addScaledVector(dH, 0.03), W.clone().addScaledVector(dH, 0.065), K.clone().addScaledVector(dH, 0.004)];
    const hand = tube(hPath, [[0.054, 0.034], [0.06, 0.036], [0.06, 0.031], [0.055, 0.025]].map(([a, b]) => [a * bulk, b * bulk]), { n: 8, jit: 0.002, k: 80 + s, shape: (t) => 1 + 0.08 * Math.abs(Math.sin(t)) });
    B.add(hand, SM, 'hand_' + S, hyb ? P.white : skinC, 0.05);
    if (!hyb) B.add(ribbon(hand.surf, uvLine(0, 0.12, 1, 0.12, 16), { w: 0.03, h: 0.008 }), 'armor', 'hand_' + S, P.stripe, 0.03); // boca do braçal sobre a mão
    for (const [f, , , , sc2] of [...FINGERS, ['thumb', 0, 0, 0, 1.12]]) {
      for (let k = 1; k <= 3; k++) {
        const e = rig.get(`${f}${k}_${S}`);
        const dir = e.tail.clone().sub(e.head).normalize();
        const r = [0.0156, 0.0144, 0.013][k - 1] * sc2 * bulk;
        const a = e.head.clone().addScaledVector(dir, -r * 0.6), b = e.tail.clone().addScaledVector(dir, k === 3 ? 0 : r * 0.3);
        B.add(tube([a, a.clone().lerp(b, 0.5), b], [r, r * 1.04, r * 0.92], { n: hyb ? 6 : 8, apex1: k === 3 ? r * 0.8 : 0, jit: 0.001, k: k * 13 }), SM, e.name, hyb ? P.whiteMid : skinC, 0.05);
        if (k === 3 && hyb) { const base = e.tail.clone().addScaledVector(dir, -0.004); B.add(horn(base, dir, 0.045, r * 0.9, { n: 4, segs: 3, bend: v3(-s * 0.006, -0.016, 0) }), 'metal', e.name, goldGrad(base, 0.045), 0.03); }
      }
    }
  }

  // ---------------- cinto dourado com sete estrelas ----------------
  {
    const bDefs = [[1.078, 0.2, 0.152, 0.142], [1.045, 0.207, 0.159, 0.148], [1.0, 0.206, 0.158, 0.147], [0.958, 0.2, 0.152, 0.143]].map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk]);
    const belt = hloft(bDefs, 32, { jit: 0.0015, k: 140 });
    B.add(belt, 'metal', 'hips', yGradient([[0.958, P.goldDeep], [0.972, P.gold], [1.064, P.gold], [1.078, P.goldDeep]]), 0.04);
    for (let k = -3; k <= 3; k++) {
      const g = belt.surf((front + k * 0.27) / TAU, 0.5);
      const r = k === 0 ? 0.03 : 0.022;
      B.add(panel(star(r), { thick: 0.008, pos: g.p.clone().addScaledVector(g.n, 0.004), q: basisQ(g.n, v3(0, 1, 0)), bevel: 0.0025 }), 'metal', 'hips', P.goldLight, 0.03);
    }
  }

  // ---------------- pernas: calça branca e botas pretas (humana) / pernas de pelo e pés de fera (híbrida) ----------------
  for (const [s, S] of SIDES) {
    const out = v3(s, 0, 0);
    const legSkin = { auto: ['hips', 'thigh_' + S, 'shin_' + S, 'foot_' + S], soft: 0.04 };
    if (!hyb) {
      const lp = [v3(s * 0.1, 1.03, 0), v3(s * 0.112, 0.95, 0), v3(s * 0.124, 0.75, 0.008), v3(s * 0.135, 0.55, 0.014), v3(s * 0.142, 0.42, 0.004), v3(s * 0.148, 0.31, -0.008)];
      const pants = tube(lp, [0.115, 0.124, 0.112, 0.09, 0.094, 0.088].map((r) => r * bulk), { n: 18, jit: 0.018, k: 160 + s });
      B.add(pants, 'cloth', legSkin, yGradient([[0.3, P.whiteShade], [0.7, P.whiteMid], [1.0, P.white]]), 0.06);
      const uo = outAng(lp, 2, out);
      B.add(ribbon(pants.surf, uvLine(uo, 0.03, uo, 0.97, 20), { w: 0.026, h: 0.006, lift: -0.002 }), 'cloth', legSkin, P.stripe, 0.03); // faixa lateral preta
      // bota preta de cano médio com dobra e frisos dourados
      const bx = s * 0.152;
      const shaft = hloft([[0.07, 0.074, 0.079, 0.079, -0.02, bx], [0.2, 0.074, 0.078, 0.076, -0.016, bx], [0.31, 0.079, 0.083, 0.079, -0.01, bx], [0.335, 0.088, 0.093, 0.088, -0.008, bx], [0.375, 0.09, 0.095, 0.09, -0.006, bx], [0.38, 0.06, 0.06, 0.06, -0.006, bx]].map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk, r[4], r[5]]), 20, { k: 200 + s });
      B.add(shaft, 'armor', { auto: ['shin_' + S, 'foot_' + S], soft: 0.05 }, yGradient([[0.07, P.boot], [0.33, P.boot], [0.34, P.stripeMid]]), 0.04);
      const flat = (p) => { if (p.y < 0.004) p.y = 0.004; };
      const bc = (p) => (p.y < 0.022 ? C(P.sole) : C(P.boot));
      const foot = tube([v3(s * 0.155, 0.075, -0.1), v3(s * 0.157, 0.08, -0.03), v3(s * 0.16, 0.075, 0.05), v3(s * 0.162, 0.062, 0.11)], [[0.076, 0.068], [0.074, 0.074], [0.064, 0.076], [0.052, 0.072]], { n: 10, up: v3(0, 1, 0), offset: flat, jit: 0.002, k: 210 + s });
      B.add(foot, 'armor', 'foot_' + S, bc);
      const toe = tube([v3(s * 0.162, 0.06, 0.1), v3(s * 0.165, 0.052, 0.16), v3(s * 0.167, 0.04, 0.215)], [[0.054, 0.07], [0.046, 0.066], [0.03, 0.052]], { n: 10, up: v3(0, 1, 0), offset: flat, apex1: 0.01, k: 220 + s });
      B.add(toe, 'armor', 'toe_' + S, bc, 0.03);
      B.add(ribbon(toe.surf, uvLine(0, 0.1, 1, 0.1, 16), { w: 0.008, h: 0.004 }), 'metal', 'toe_' + S, P.gold, 0.02);
      B.add(ribbon(foot.surf, uvLine(0.1, 0.62, 0.4, 0.62, 10), { w: 0.008, h: 0.004 }), 'metal', 'foot_' + S, P.gold, 0.02);
      B.add(ribbon(foot.surf, uvLine(0.6, 0.62, 0.9, 0.62, 10), { w: 0.008, h: 0.004 }), 'metal', 'foot_' + S, P.gold, 0.02);
      B.add(ribbon(shaft.surf, uvLine(0, 0.12, 1, 0.12, 20), { w: 0.008, h: 0.004 }), 'metal', 'foot_' + S, P.gold, 0.02);
    } else {
      const lp = [v3(s * 0.1, 1.03, 0), v3(s * 0.11, 0.95, 0), v3(s * 0.122, 0.75, 0.008), v3(s * 0.135, 0.55, 0.012), v3(s * 0.142, 0.4, 0.002), v3(s * 0.15, 0.22, -0.012), v3(s * 0.155, 0.12, -0.02)];
      const leg = tube(lp, [0.11, 0.116, 0.102, 0.074, 0.08, 0.064, 0.056].map((r) => r * bulk), { n: 12, jit: 0.018, k: 160 + s, shape: (t, i) => (i === 2 ? 1 + 0.08 * gauss(adiff(t, 0), 0, 0.8) : i === 4 ? 1 + 0.1 * gauss(adiff(t, Math.PI), 0, 0.8) : 1) });
      B.add(leg, 'fur', legSkin, furC, 0.06);
      const uo = outAng(lp, 2, out);
      [[0.1, 0.2], [0.2, 0.22], [0.3, 0.2], [0.58, 0.18], [0.68, 0.17], [0.78, 0.14]].forEach(([v, a], i) =>
        stripe(B, leg.surf, arcUV([uo - a, v + 0.04], [uo + a * 0.85, v - 0.03], 0, 10), [0.004, 0.034 * bulk, 0.003], legSkin, { h: 0.006 }));
      [[0.18, 0.15], [0.62, 0.13]].forEach(([v, a]) => stripe(B, leg.surf, arcUV([uo + 0.5 - a, v], [uo + 0.5 + a, v + 0.04], 0, 8), [0.004, 0.026, 0.003], legSkin, { h: 0.006 }));
      for (let i = 0; i < 7; i++) { // espetos de pelo no joelho e no tornozelo
        const a = (i / 7) * TAU, rd = v3(Math.cos(a), 0, Math.sin(a));
        for (const [y, L] of [[0.56, 0.05], [0.2, 0.055]]) {
          const base = v3(s * 0.14, y, 0.005).addScaledVector(rd, 0.07 * bulk);
          B.add(tuft(base, rd.clone().multiplyScalar(0.7).add(v3(0, -0.5, 0)), L, 0.022, rd, { k: i + y * 100 }), 'fur', y > 0.4 ? 'shin_' + S : [['shin_' + S, 0.5], ['foot_' + S, 0.5]], P.whiteMid, 0.06);
        }
      }
      const flat = (p) => { if (p.y < 0.006) p.y = 0.006 + (p.y - 0.006) * 0.1; };
      B.add(blob(v3(s * 0.158, 0.07, 0.0), [0.074, 0.064, 0.118], { detail: 2, jit: 0.005, k: s, deform: flat }), 'fur', 'foot_' + S, P.white, 0.07);
      [-0.05, -0.017, 0.017, 0.05].forEach((dx, i) => {
        const b0 = v3(s * 0.158 + dx, 0.045, 0.07), b1 = v3(s * 0.158 + dx * 1.25, 0.034, 0.165);
        B.add(tube([b0, b0.clone().lerp(b1, 0.5).add(v3(0, 0.008, 0)), b1], [0.026, 0.025, 0.02], { n: 7, apex1: 0.01, jit: 0.002, k: i }), 'fur', 'toe_' + S, P.whiteMid, 0.07);
        const cb = b1.clone().add(v3(0, 0.004, -0.01));
        B.add(horn(cb, v3(dx * 2, -0.35, 1), 0.06, 0.014, { n: 4, segs: 3, bend: v3(0, -0.022, 0) }), 'metal', 'toe_' + S, goldGrad(cb, 0.06), 0.03);
      });
    }
  }

  // ---------------- cauda listrada de ponta preta (híbrida) ----------------
  if (hyb) {
    const tb = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'];
    const tpath = smoothPath([...tb.map((n) => rig.head(n)), rig.tail('tail6')], 18);
    const tip = tpath[tpath.length - 1];
    const tail = tube(tpath, tpath.map((_, i) => 0.062 * (1 - i / (tpath.length + 4)) + 0.014), { n: 8, apex1: 0.03, jit: 0.005, k: 400, up: v3(0, 1, 0) });
    B.add(tail, 'fur', { auto: tb, soft: 0.05 }, (p) => (p.distanceTo(tip) < 0.16 ? C(P.stripe) : C(P.white)), 0.06);
    for (let i = 0; i < 9; i++) {
      const v = 0.12 + i * 0.085;
      stripe(B, tail.surf, arcUV([0.0, v], [0.5, v + 0.02], 0, 8), [0.004, 0.05, 0.004], { auto: tb, soft: 0.05 }, { h: 0.006 });
      stripe(B, tail.surf, arcUV([0.5, v + 0.02], [1.0, v], 0, 8), [0.004, 0.05, 0.004], { auto: tb, soft: 0.05 }, { h: 0.006 });
    }
  }

  const built = B.build(mats, hyb ? 'tigre_hibrido' : 'tigre_humano');
  built.mats = mats;
  built.kind = 'biped';
  return built;
}

// =============================================================================================
// FORMA COMPLETA (tigre branco quadrúpede, ágil e elegante)
// =============================================================================================
/** esqueleto da fera ajustado ao felino: patas um pouco mais juntas, cauda longa que sobe e enrola */
export function tigreBeastBones() {
  const over = { // cabeça mais baixa e projetada: postura de predador, pescoço grosso e curto
    neck1: { p: [0, 1.24, 0.52] }, neck2: { p: [0, 1.36, 0.66] }, neck3: { p: [0, 1.48, 0.79] },
    head: { p: [0, 1.6, 0.9], tail: [0, 1.58, 1.28] },
    jaw: { p: [0, 1.535, 0.86], tail: [0, 1.46, 1.2] },
    earL: { p: [0.18, 1.876, 0.93], tail: [0.26, 1.98, 0.89] }, earR: { p: [-0.18, 1.876, 0.93], tail: [-0.26, 1.98, 0.89] },
    tail1: { p: [0, 1.14, -0.86] }, tail2: { p: [0, 1.12, -1.32] }, tail3: { p: [0, 1.62, -1.72], tail: [0, 2.24, -1.3] },
  };
  for (const [s, S] of SIDES) {
    Object.assign(over, {
      ['fUpper_' + S]: { p: [s * 0.29, 1.14, 0.4] }, ['fLower_' + S]: { p: [s * 0.32, 0.72, 0.33] }, ['fWrist_' + S]: { p: [s * 0.33, 0.32, 0.38] }, ['fPaw_' + S]: { p: [s * 0.34, 0.1, 0.44], tail: [s * 0.345, 0.03, 0.66] },
      ['hThigh_' + S]: { p: [s * 0.27, 1.08, -0.6] }, ['hShin_' + S]: { p: [s * 0.31, 0.7, -0.42] }, ['hHock_' + S]: { p: [s * 0.32, 0.4, -0.76] }, ['hPaw_' + S]: { p: [s * 0.33, 0.1, -0.68], tail: [s * 0.335, 0.03, -0.48] },
    });
  }
  return bestaBeastBones().map((d) => (over[d.name] ? { ...d, ...over[d.name] } : d));
}

export function buildTigreBeast(mats = makeMaterials('tigre')) {
  const rig = new Rig(tigreBeastBones());
  const B = new Builder(rig);
  const rand = rng(9091);
  const bodyCol = yGradient([[0.7, P.whiteShade], [0.95, P.whiteMid], [1.25, P.white], [1.5, 0xffffff]]);
  const legCol = yGradient([[0.05, P.whiteShade], [0.4, P.whiteMid], [0.9, P.white]]);
  const SX = [[1, 'L'], [-1, 'R']];
  const uS = (s, a) => (s > 0 ? 1 - a : a); // a = 0 no dorso, 0,25 no meio do flanco, 0,5 na barriga
  const HC = v3(0, 1.53, 0.86), HSC = 1.2, HSHIFT = v3(0, 0.01, 0.07); // ampliação da cabeça
  const furTip = (base, L) => distGrad(base, L, [[0, P.whiteMid], [0.5, P.white], [1, 0xffffff]]);

  // ---------------- corpo de tigre: peito fundo e largo, ombros altos, cintura recolhida, garupa pesada ----------------
  const bodyRings = [[-1.0, 1.12, 0.06, 0.06], [-0.95, 1.12, 0.17, 0.17], [-0.86, 1.11, 0.26, 0.26], [-0.72, 1.09, 0.31, 0.3], [-0.54, 1.06, 0.3, 0.29], [-0.32, 1.05, 0.255, 0.235], [-0.08, 1.07, 0.29, 0.285], [0.16, 1.1, 0.345, 0.335], [0.36, 1.12, 0.38, 0.35], [0.53, 1.1, 0.35, 0.31], [0.66, 1.06, 0.27, 0.22], [0.74, 1.03, 0.12, 0.11]];
  const bz = bodyRings.map((r) => r[0]);
  const bv = (z) => vAt(bz, z);
  const bpath = bodyRings.map(([z, y]) => v3(0, y, z));
  const body = tube(bpath, bodyRings.map((r) => [r[2] * 1.05, r[3] * lerp(1.1, 1.34, smooth(-0.6, 0.2, r[0]))]), {
    n: 20, up: v3(0, 1, 0), jit: 0.008, k: 3, apex0: 0.025,
    shape: (t, i) => 1 - (i >= 4 && i <= 6 ? 0.17 * gauss(adiff(t, Math.PI), 0, 0.7) : 0) + (i >= 7 && i <= 9 ? 0.06 * gauss(adiff(t, Math.PI), 0, 0.9) : 0)
      + (i >= 7 && i <= 9 ? 0.07 * (gauss(adiff(t, 0.55), 0, 0.32) + gauss(adiff(t, -0.55), 0, 0.32)) : 0) // escápulas salientes
      + (i >= 2 && i <= 4 ? 0.05 * (gauss(adiff(t, 0.7), 0, 0.4) + gauss(adiff(t, -0.7), 0, 0.4)) : 0), // garupa musculosa
  });
  const bodySkin = { auto: ['tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1'], soft: 0.08 };
  B.add(body, 'fur', bodySkin, bodyCol, 0.06);
  // peitoral entre as patas dianteiras e barriga solta de felino
  B.add(blob(v3(0, 0.99, 0.5), [0.22, 0.17, 0.15], { detail: 2, jit: 0.01, k: 31 }), 'fur', { auto: ['chest', 'neck1'], soft: 0.08 }, legCol, 0.06);
  B.add(blob(v3(0, 0.84, -0.3), [0.2, 0.1, 0.26], { detail: 1, jit: 0.008, k: 32 }), 'fur', { auto: ['hips', 'spine1'], soft: 0.08 }, legCol, 0.06);
  const blobSwirl = (bl, s, skin, v0, R, turns, w0, flip) => { // espiral tribal sobre o ombro/coxa (u gira em volta de y)
    const u0 = s > 0 ? 0 : 0.5, N = 26, pts = [];
    for (let i = 0; i <= N; i++) { const t = i / N, th = t * turns * TAU, r = R * (1 - 0.8 * t); pts.push([u0 + flip * s * Math.cos(th) * r * 0.62, v0 + Math.sin(th) * r]); }
    stripe(B, bl.surf, pts, [w0, w0 * 0.75, 0.006], skin, { h: 0.009, lift: -0.003 });
    stripe(B, bl.surf, arcUV(pts[0], [pts[0][0] + flip * s * 0.05, v0 - 0.32], 0, 8, flip * s * 0.03), [w0 * 0.95, w0 * 0.6, 0.004], skin, { h: 0.009, lift: -0.003 });
  };
  for (const [s, S] of SX) {
    const sh = blob(v3(s * 0.3, 1.05, 0.4), [0.2, 0.36, 0.26], { detail: 2, jit: 0.012, k: 10 + s }), shSkin = { auto: ['chest', 'fUpper_' + S], soft: 0.08 };
    const th = blob(v3(s * 0.28, 1.0, -0.6), [0.21, 0.34, 0.31], { detail: 2, jit: 0.012, k: 20 + s }), thSkin = { auto: ['hips', 'hThigh_' + S], soft: 0.08 };
    B.add(sh, 'fur', shSkin, bodyCol, 0.06); B.add(th, 'fur', thSkin, bodyCol, 0.06);
    // tríceps atrás do braço e coxa traseira: massa muscular de predador
    B.add(blob(v3(s * 0.3, 0.93, 0.31), [0.11, 0.17, 0.12], { detail: 2, jit: 0.01, k: 40 + s }), 'fur', { auto: ['fUpper_' + S, 'fLower_' + S], soft: 0.06 }, legCol, 0.06);
    B.add(blob(v3(s * 0.29, 0.86, -0.74), [0.15, 0.24, 0.16], { detail: 2, jit: 0.01, k: 44 + s }), 'fur', { auto: ['hThigh_' + S, 'hShin_' + S], soft: 0.06 }, legCol, 0.06);
    blobSwirl(sh, s, shSkin, 0.58, 0.16, 1.2, 0.05, 1);
    blobSwirl(th, s, thSkin, 0.6, 0.17, 1.25, 0.055, -1);
  }
  // listras tribais: traços do dorso para o flanco e espirais no ombro e no quadril
  const circ = 2.1; // perímetro aproximado (m) para converter metros → fração da volta
  const bodyStroke = (s, pts, ws) => stripe(B, body.surf, pts.map(([a, z]) => [uS(s, a), bv(z)]), ws, bodySkin, { h: 0.009, lift: -0.003 });
  const swirl = (s, a0, z0, R, turns, w0, dirZ = 1, phase = 0) => {
    const N = 26, pts = [];
    for (let i = 0; i <= N; i++) { const t = i / N, th = phase + t * turns * TAU, r = R * (1 - 0.8 * t); pts.push([a0 + (Math.sin(th) * r) / circ, z0 + dirZ * Math.cos(th) * r]); }
    bodyStroke(s, pts, [w0, w0 * 0.7, 0.006]);
    return pts[0];
  };
  for (const [s] of SX) {
    // costelas: traços em cunha descendo do dorso
    [[0.26, 0.03, 0.29, 0.06], [0.12, 0.02, 0.33, 0.065], [-0.02, 0.025, 0.3, 0.06], [-0.16, 0.03, 0.26, 0.055], [-0.3, 0.035, 0.22, 0.05], [-0.44, 0.03, 0.2, 0.045]].forEach(([z, a0, a1, w], i) =>
      bodyStroke(s, arcUV([a0, z], [a1, z - 0.07], 0, 12, 0.025).map(([a, zz]) => [a, zz + 0.03 * Math.sin((a - a0) * 18 + i)]), [w, w * 0.9, 0.005]));
    // espiral do ombro com cauda que desce para a pata
    const st = swirl(s, 0.19, 0.47, 0.13, 1.25, 0.05, 1, 0.3);
    bodyStroke(s, arcUV([st[0], st[1]], [0.33, 0.62], 0, 8, -0.02), [0.046, 0.03, 0.004]);
    // espiral do quadril e traços da garupa
    const sh = swirl(s, 0.2, -0.62, 0.14, 1.25, 0.052, -1, 0.5);
    bodyStroke(s, arcUV([sh[0], sh[1]], [0.04, -0.4], 0, 8, 0.02), [0.044, 0.03, 0.004]);
    [[-0.82, 0.05, 0.25, 0.045], [-0.93, 0.08, 0.22, 0.036], [0.6, 0.06, 0.2, 0.04]].forEach(([z, a0, a1, w]) => bodyStroke(s, arcUV([a0, z], [a1, z + 0.05], 0, 10), [w, w * 0.8, 0.004]));
    // ganchos tribais curtos entre as listras
    [[0.36, 0.1], [0.05, 0.16], [-0.24, 0.12], [-0.38, 0.27]].forEach(([z, a]) => bodyStroke(s, arcUV([a, z], [a + 0.06, z - 0.06], 0, 8, 0.03), [0.036, 0.028, 0.004]));
  }

  // ---------------- pescoço grosso e curto ----------------
  const npath = [v3(0, 1.16, 0.38), v3(0, 1.28, 0.52), v3(0, 1.4, 0.65), v3(0, 1.5, 0.76), v3(0, 1.58, 0.84)];
  const neck = tube(npath, [[0.4, 0.4], [0.37, 0.36], [0.32, 0.31], [0.26, 0.26], [0.21, 0.22]], { n: 16, up: v3(0, 0, 1), jit: 0.01, k: 40 });
  const neckSkin = { auto: ['chest', 'neck1', 'neck2', 'neck3', 'head'], soft: 0.06 };
  B.add(neck, 'fur', neckSkin, bodyCol, 0.06);
  for (const [v, w] of [[0.22, 0.05], [0.42, 0.048], [0.62, 0.042], [0.8, 0.034]]) for (const sd of [1, -1]) // listras da nuca descendo pelos lados
    stripe(B, neck.surf, arcUV([0.5 - sd * 0.03, v], [0.5 - sd * 0.27, v - 0.06], 0, 10, 0), [w, w * 0.8, 0.004], neckSkin, { h: 0.009, lift: -0.003 });

  // ---------------- cabeça de tigre: crânio largo, focinho curto e quadrado, maçãs largas, cenho franzido ----------------
  // fatias horizontais [y, meia-largura, frente, trás, z do centro] da linha da boca até o alto da cabeça
  const nHead = B.parts.length; // tudo da cabeça é ampliado no fim (HSC) em torno de HC
  const HD = [[1.53, 0.125, 0.27, 0.13, 0.97], [1.56, 0.15, 0.29, 0.15, 0.97], [1.6, 0.17, 0.285, 0.165, 0.97], [1.64, 0.2, 0.23, 0.17, 0.97],
    [1.68, 0.205, 0.18, 0.175, 0.95], [1.72, 0.19, 0.14, 0.175, 0.93], [1.765, 0.16, 0.1, 0.16, 0.91], [1.8, 0.115, 0.065, 0.12, 0.9], [1.825, 0.05, 0.03, 0.055, 0.89]];
  const PI2 = Math.PI / 2;
  const skull = hloft(HD, 22, {
    jit: 0.003, k: 50, cap0: true, apex1: 0.004,
    f: (t, i) => {
      const fr = Math.max(0, Math.sin(t)); // 1 na frente
      let f = 1;
      if (i <= 2) f *= 1 + 0.16 * (1 - Math.abs(Math.cos(t))) * fr * 0.0 + 0.07 * (gauss(adiff(t, PI2 - 0.62), 0, 0.3) + gauss(adiff(t, PI2 + 0.62), 0, 0.3)) - 0.06 * gauss(adiff(t, PI2), 0, 0.25); // almofadas dos bigodes e sulco central
      if (i <= 2) f *= 1 + 0.12 * (Math.abs(Math.cos(t)) ** 3) * fr; // focinho quadrado
      if (i === 3) f *= 1 + 0.1 * (gauss(adiff(t, 0.25), 0, 0.35) + gauss(adiff(t, Math.PI - 0.25), 0, 0.35)) - 0.04 * gauss(adiff(t, PI2), 0, 0.3); // maçãs do rosto largas
      if (i === 4) f *= 1 - 0.07 * (gauss(adiff(t, PI2 - 0.78), 0, 0.22) + gauss(adiff(t, PI2 + 0.78), 0, 0.22)); // órbitas
      if (i === 5) f *= 1 + 0.08 * (gauss(adiff(t, PI2 - 0.6), 0, 0.3) + gauss(adiff(t, PI2 + 0.6), 0, 0.3)) - 0.05 * gauss(adiff(t, PI2), 0, 0.22); // cenho
      return f;
    },
  });
  B.add(skull, 'fur', 'head', yGradient([[1.52, P.whiteMid], [1.66, P.white], [1.85, 0xffffff]]), 0.06);
  const hs = (s, a, v) => skull.surf(((PI2 - s * a) / TAU + 1) % 1, v); // a = ângulo a partir da frente, v = 0 boca → 1 topo
  const piv = rig.head('jaw').clone().sub(HSHIFT).sub(HC).multiplyScalar(1 / HSC).add(HC), OPEN = 0.4; // pivô no espaço da cabeça antes da ampliação
  const openJ = (p) => p.sub(piv).applyAxisAngle(v3(1, 0, 0), OPEN).add(piv);
  // mandíbula com queixo forte, aberta em rugido
  const JD = [[1.425, 0.06, 0.15, 0.08, 0.95], [1.455, 0.095, 0.22, 0.1, 0.96], [1.49, 0.115, 0.255, 0.115, 0.97], [1.525, 0.12, 0.262, 0.125, 0.97]];
  const jawL = hloft(JD, 16, { jit: 0.003, k: 60, cap0: true, cap1: false, f: (t, i) => (i >= 2 ? 1 + 0.06 * (Math.abs(Math.cos(t)) ** 3) * Math.max(0, Math.sin(t)) : 1) });
  B.add(sculpt(jawL.geo, openJ), 'fur', 'jaw', yGradient([[1.42, P.whiteShade], [1.52, P.whiteMid]]), 0.06);
  B.add(blob(v3(0, 1.515, 1.03), [0.1, 0.05, 0.19], { detail: 1 }), 'skin', [['head', 0.5], ['jaw', 0.5]], P.mouth, 0); // interior da boca
  B.add(sculpt(blob(v3(0, 1.512, 1.0), [0.105, 0.02, 0.235], { detail: 1 }).geo, openJ), 'skin', 'jaw', P.mouth, 0); // assoalho da boca
  B.add(sculpt(blob(v3(0, 1.522, 1.04), [0.07, 0.02, 0.15], { detail: 1 }).geo, openJ), 'skin', 'jaw', P.tongue, 0.04);
  { // lábios pretos, dentes e presas longas
    const lip = (surf, v, a0, a1, skin, fx = (p) => p) => {
      const pts = Array.from({ length: 19 }, (_, k) => { const a = lerp(a0, a1, k / 18); return [((PI2 - a) / TAU + 1) % 1, v]; });
      const r = ribbon(surf, pts, { w: 0.012, h: 0.006, lift: -0.002 });
      B.add(sculpt(r.geometry(), fx), 'paint', skin, P.stripe, 0.03);
    };
    lip(skull.surf, 0.015, -1.35, 1.35, 'head');
    lip(jawL.surf, 0.97, -1.3, 1.3, 'jaw', openJ);
    const ring0 = (a) => { const d = HD[0]; return v3(Math.cos(PI2 - a) * d[1] * 0.9, d[0] + 0.004, d[4] + Math.sin(PI2 - a) * (d[2] - 0.022)); };
    const ringJ = (a) => { const d = JD[3]; return v3(Math.cos(PI2 - a) * d[1] * 0.88, d[0] - 0.004, d[4] + Math.sin(PI2 - a) * (d[2] - 0.024)); };
    const dn = v3(0, -1, 0.06), up = v3(0, 1, 0.06).applyAxisAngle(v3(1, 0, 0), OPEN);
    for (const s of [1, -1]) {
      for (const [a, L, r, fang] of [[0.06, 0.03, 0.011], [0.18, 0.032, 0.012], [0.32, 0.035, 0.012], [0.5, 0.15, 0.026, 1], [0.78, 0.03, 0.013], [0.98, 0.028, 0.013]]) {
        const ub = ring0(s * a);
        B.add(horn(ub, dn.clone().add(v3(s * 0.05, 0, fang ? -0.06 : 0)), L, r, { n: 5, segs: fang ? 4 : 1, bend: v3(0, 0, fang ? -0.018 : 0) }), 'bone', 'head', distGrad(ub, L, [[0, P.cream], [0.4, P.teeth], [1, 0xffffff]]), 0.03);
      }
      for (const [a, L, r, fang] of [[0.1, 0.025, 0.01], [0.26, 0.026, 0.01], [0.44, 0.1, 0.022, 1], [0.72, 0.026, 0.011], [0.95, 0.024, 0.011]]) {
        const lb = openJ(ringJ(s * a));
        B.add(horn(lb, up.clone().add(v3(s * 0.05, 0, fang ? -0.04 : 0)), L, r, { n: 5, segs: fang ? 3 : 1, bend: v3(0, 0, fang ? -0.012 : 0) }), 'bone', 'jaw', distGrad(lb, L, [[0, P.cream], [0.4, P.teeth], [1, 0xffffff]]), 0.03);
      }
    }
  }
  // nariz rosado largo em T, ponte do nariz e almofadas dos bigodes com bigodes finos
  const nz = hs(1, 0, 0.27);
  B.add(blob(nz.p.clone().add(v3(0, 0.012, -0.012)), [0.052, 0.027, 0.03], { detail: 1, jit: 0.002, deform: (p) => { if (p.y < 0) p.x *= 1 + p.y * 9; } }), 'skin', 'head', P.nose, 0.03);
  B.add(blob(nz.p.clone().add(v3(0, -0.035, -0.018)), [0.008, 0.03, 0.008], { detail: 0 }), 'paint', 'head', P.stripe, 0.02);
  for (const s of [1, -1]) {
    const wp = hs(s, 0.62, 0.13);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const d = hs(s, 0.5 + j * 0.13, 0.08 + k * 0.07); B.add(blob(d.p.clone().addScaledVector(d.n, 0.002), [0.006, 0.006, 0.004], { detail: 0 }), 'paint', 'head', P.stripe, 0.02); }
    for (let k = 0; k < 4; k++) {
      const b0 = wp.p.clone().addScaledVector(wp.n, -0.004).add(v3(0, (k - 1.5) * 0.018, -0.02));
      B.add(horn(b0, v3(s * 1, 0.05 - k * 0.12, -0.35), 0.2 - k * 0.015, 0.0035, { n: 3, segs: 3, bend: v3(0, -0.03, -0.02) }), 'bone', 'head', P.teeth, 0.02);
    }
  }
  const sk = (uv, w, w1, col = P.stripe, h = 0.01) => B.add(ribbon(skull.surf, uv, { w, w1: w1 ?? w, h, lift: -0.002 }), 'paint', 'head', col, 0.03);
  const U = (s, a) => ((PI2 - s * a) / TAU + 1) % 1;
  // losango preto na testa com miolo branco e arabescos, listras sobre os olhos e nas bochechas
  const DT = 0.6, DM = 0.75, DB = 0.9, DU = 0.16;
  for (const s of [1, -1]) {
    sk(uvLine(U(s, 0), DT, U(s, DU), DM, 8), 0.016, 0.02);
    sk(uvLine(U(s, DU), DM, U(s, 0), DB, 8), 0.02, 0.014);
    sk(arcUV([U(s, DU + 0.06), DM - 0.02], [U(s, 0.62), DM - 0.1], 0.05, 10), 0.02, 0.004); // arabesco para as orelhas
    sk(arcUV([U(s, DU + 0.04), DM + 0.06], [U(s, 0.5), DM + 0.1], 0.04, 10), 0.016, 0.004);
    sk(arcUV([U(s, 0.3), 0.58], [U(s, 0.95), 0.64], 0.03, 10), 0.03, 0.006); // sobre o olho
    sk(arcUV([U(s, 0.45), 0.5], [U(s, 1.3), 0.56], 0.02, 10), 0.034, 0.006); // atrás do olho
    sk(arcUV([U(s, 1.05), 0.7], [U(s, 1.45), 0.62], 0.02, 8), 0.03, 0.005); // têmpora
    for (const [a0, v0, a1, v1, w] of [[0.95, 0.42, 1.55, 0.34, 0.036], [0.9, 0.3, 1.5, 0.22, 0.032], [0.95, 0.18, 1.45, 0.12, 0.024]]) sk(arcUV([U(s, a1), v1], [U(s, a0), v0], 0.03, 10), w, 0.004); // bochechas
    // olho amendoado inclinado, contorno preto e brilho âmbar
    const e = hs(s, 0.74, 0.47);
    const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), e.n).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), -s * 0.42));
    B.add(blob(e.p.clone().addScaledVector(e.n, -0.006), [0.062, 0.029, 0.014], { detail: 1, q }), 'skin', 'head', 0x14100a, 0.02);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.0), [0.046, 0.019, 0.012], { detail: 1, q }), 'glowR', 'head', 0xffffff, 0);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.007), [0.006, 0.014, 0.005], { detail: 1, q }), 'skin', 'head', 0x0a0604, 0); // pupila em fenda
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.009).add(v3(s * 0.01, 0.006, 0)), [0.006, 0.005, 0.004], { detail: 0, q }), 'eye', 'head', 0xffffff, 0);
    sk(arcUV([U(s, 0.5), 0.5], [U(s, 0.98), 0.43], 0.02, 8), 0.012, 0.005); // delineado
    // sobrancelha pesada inclinada para dentro (cara de fúria)
    const bp = hs(s, 0.62, 0.58);
    const bq = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), bp.n).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), s * 0.5));
    B.add(blob(bp.p.clone().addScaledVector(bp.n, -0.012), [0.075, 0.026, 0.03], { detail: 1, q: bq }), 'fur', 'head', P.white, 0.05);
    // tufos curtos das bochechas (costeletas do tigre), sem juba
    for (let i = 0; i < 9; i++) {
      const a = 1.25 + (i % 3) * 0.22, v = 0.12 + Math.floor(i / 3) * 0.14, c = hs(s, a, v);
      const L = 0.1 + 0.05 * rand() + (Math.floor(i / 3) === 0 ? 0.03 : 0);
      B.add(tuft(c.p.clone().addScaledVector(c.n, -0.012), v3(s * 0.75, -0.35 - 0.1 * (2 - Math.floor(i / 3)), -0.55), L, 0.05, c.n, { segs: 2, flat: 0.3, droop: 0.05, k: 900 + i + (s > 0 ? 0 : 30) }), 'fur', 'head', furTip(c.p, L), 0.05);
    }
    // chifres pretos curvos de base branca: sobem para trás e voltam a ponta para a frente
    const hb = hs(s, 0.42, 0.86);
    const b0 = hb.p.clone().addScaledVector(hb.n, -0.02);
    const hp = smoothPath([b0, b0.clone().add(v3(s * 0.04, 0.09, -0.08)), b0.clone().add(v3(s * 0.07, 0.21, -0.13)), b0.clone().add(v3(s * 0.08, 0.32, -0.09)), b0.clone().add(v3(s * 0.06, 0.39, 0.0)), b0.clone().add(v3(s * 0.035, 0.42, 0.07))], 16);
    const hr = hp.map((_, i) => { const t = i / (hp.length - 1); const r = lerp(0.042, 0.005, t ** 0.85); return [r, r * 0.62]; });
    B.add(tube(hp, hr, { n: 6, up: v3(1, 0, 0), cap0: true, apex1: 0.01, jit: 0.001, k: s * 3 }), 'paint', 'head', distGrad(b0, 0.45, [[0, P.white], [0.18, P.whiteMid], [0.26, P.stripe], [1, P.stripeMid]]), 0.04);
    // orelhas arredondadas: dorso branco com borda preta, miolo rosado
    const S = s > 0 ? 'L' : 'R', ep = rig.head('ear' + S).clone().sub(HSHIFT).sub(HC).multiplyScalar(1 / HSC).add(HC);
    B.add(tuft(ep.clone(), v3(s * 0.6, 1, -0.1), 0.12, 0.105, v3(0, 0.2, 1), { segs: 2, flat: 0.45, curl: v3(0, 0, -0.01) }), 'fur', 'ear' + S, P.white, 0.05);
    B.add(tuft(ep.clone().add(v3(-s * 0.004, 0.012, 0.022)), v3(s * 0.6, 1, -0.06), 0.085, 0.066, v3(0, 0.2, 1), { segs: 2, flat: 0.3, curl: v3(0, 0, -0.008) }), 'skin', 'ear' + S, P.earIn, 0.04);
    B.add(tuft(ep.clone().add(v3(s * 0.004, 0.02, -0.018)), v3(s * 0.6, 1, -0.14), 0.12, 0.11, v3(0, 0.2, -1), { segs: 2, flat: 0.3, curl: v3(0, 0, -0.01) }), 'paint', 'ear' + S, P.stripe, 0.04);
  }

  for (let i = nHead; i < B.parts.length; i++) sculpt(B.parts[i].geo, (p) => p.sub(HC).multiplyScalar(HSC).add(HC).add(HSHIFT));

  // ---------------- patas grossas de tigre: antebraço pesado, listras, garras douradas ----------------
  for (const [s, S] of SX) {
    for (const fr of [true, false]) {
      const N = fr ? ['fUpper_', 'fLower_', 'fWrist_', 'fPaw_'] : ['hThigh_', 'hShin_', 'hHock_', 'hPaw_'];
      const Pj = N.map((n) => rig.head(n + S));
      const top = fr ? v3(s * 0.27, 1.28, 0.42) : v3(s * 0.25, 1.25, -0.62);
      const path = [top, Pj[0], Pj[0].clone().lerp(Pj[1], 0.5), Pj[1], Pj[1].clone().lerp(Pj[2], 0.5), Pj[2], Pj[2].clone().lerp(Pj[3], 0.5), Pj[3].clone().add(v3(0, 0.02, 0))];
      const R = fr ? [[0.23, 0.2], [0.245, 0.2], [0.195, 0.165], [0.155, 0.14], [0.14, 0.125], [0.122, 0.11], [0.112, 0.102], [0.12, 0.11]]
        : [[0.27, 0.23], [0.285, 0.235], [0.215, 0.18], [0.145, 0.13], [0.122, 0.11], [0.104, 0.096], [0.098, 0.09], [0.115, 0.105]];
      const leg = tube(path, R, { n: 12, jit: 0.008, k: 70 + s + (fr ? 0 : 5), up: v3(0, 0, 1) });
      const skin = { auto: [fr ? 'chest' : 'hips', ...N.map((n) => n + S)], soft: 0.05 };
      B.add(leg, 'fur', skin, legCol, 0.06);
      const F = frames(path, v3(0, 0, 1));
      const uo = Math.atan2(F.Y[2].dot(v3(s, 0, 0)), F.X[2].dot(v3(s, 0, 0))) / TAU;
      (fr ? [[0.16, 0.16], [0.26, 0.15], [0.36, 0.13], [0.5, 0.11], [0.62, 0.09]] : [[0.1, 0.2], [0.2, 0.19], [0.3, 0.16], [0.44, 0.12], [0.58, 0.1]]).forEach(([v, a], i) =>
        stripe(B, leg.surf, arcUV([uo - a, v + 0.03], [uo + a * 0.9, v - 0.02], 0, 10), [0.004, 0.045, 0.004], skin, { h: 0.008, lift: -0.002 }));
      // pata larga com quatro dedos, almofada e garras douradas
      const pw = rig.get(N[3] + S);
      const pc = pw.head.clone().add(v3(0, -0.025, fr ? 0.07 : 0.08));
      B.add(blob(pc, [0.155, 0.09, 0.18], { detail: 2, jit: 0.006, k: s * 3 + (fr ? 1 : 2), deform: (p) => { if (p.y < -0.06) p.y = -0.06 + (p.y + 0.06) * 0.2; } }), 'fur', N[3] + S, P.whiteMid, 0.06);
      [-1.5, -0.5, 0.5, 1.5].forEach((o, i) => {
        const b0 = pc.clone().add(v3(o * 0.072, -0.012, 0.11 - Math.abs(o) * 0.026)), b1 = b0.clone().add(v3(o * 0.028, -0.024, 0.1 - Math.abs(o) * 0.016));
        B.add(tube([b0, b1], [0.054, 0.046], { n: 7, apex1: 0.014, jit: 0.002, k: i }), 'fur', N[3] + S, P.white, 0.06);
        const cb = b1.clone().add(v3(0, 0.006, -0.012)), L = 0.13 - Math.abs(o) * 0.014;
        B.add(horn(cb, v3(o * 0.15, -0.5, 1), L, 0.03, { n: 5, segs: 3, bend: v3(0, -0.045, 0) }), 'metal', N[3] + S, goldGrad(cb, L), 0.03);
      });
    }
  }

  // ---------------- cauda longa: sobe, enrola; losangos pretos e ponta preta ----------------
  const tSkin = { auto: ['hips', 'tail1', 'tail2', 'tail3'], soft: 0.06 };
  const tp = smoothPath([v3(0, 1.14, -0.84), v3(0, 1.1, -1.04), v3(0, 1.12, -1.3), v3(0, 1.26, -1.56), v3(0, 1.52, -1.72), v3(0, 1.82, -1.74), v3(0, 2.08, -1.62), v3(0, 2.24, -1.44), v3(0, 2.28, -1.26), v3(0, 2.2, -1.14)], 30);
  const tR = tp.map((_, i) => { const t = i / (tp.length - 1); const r = lerp(0.085, 0.05, t); return [r, r]; });
  const tailT = tube(tp, tR, { n: 9, jit: 0.005, k: 90, up: v3(1, 0, 0), apex1: 0.04 });
  const tipP = tp[tp.length - 1];
  B.add(tailT, 'fur', tSkin, (p) => (p.distanceTo(tipP) < 0.2 ? C(P.stripe) : C(P.white)), 0.06);
  for (let i = 0; i < 10; i++) {
    const v = 0.1 + i * 0.075;
    if (i % 2 === 0) { // faixa em zigue-zague
      const pts = Array.from({ length: 25 }, (_, k) => [k / 24, v + 0.012 * Math.sin(k / 24 * TAU * 3)]);
      B.add(ribbon(tailT.surf, pts, { w: 0.03 - i * 0.001, h: 0.008, lift: -0.002 }), 'fur', tSkin, P.stripe, 0.03);
    } else for (const u of [0.25, 0.75]) stripe(B, tailT.surf, uvLine(u, v - 0.028, u, v + 0.028, 6), [0.004, 0.06, 0.004], tSkin, { h: 0.008, lift: -0.002 }); // losangos
  }

  const built = B.build(mats, 'tigre_fera');
  built.mats = mats;
  built.kind = 'quad';
  return built;
}
