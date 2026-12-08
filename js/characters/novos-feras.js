// Formas de criatura dos cinco frutos do guia V5.1, facetadas e com esqueleto próprio:
//  · Fênix híbrida: rosto humano com crista de chama, braços que viram asas (sem mãos), peito de penas,
//    pernas de ave com garras douradas e cauda de penas longas.
//  · Fênix completa: ave bípede gigante (bico cinza, olhos âmbar, crista de chama), asas nos braços com
//    penas em degradê azul → violeta → laranja → ouro e chamas nas pontas, cauda longa.
//  · Yete completo: gigante azul-marinho de pelo em lascas brancas, chifres azuis curvos, garras e
//    rachaduras de gelo ciano luminosas.
//  · Guardião Orgânico: colosso de casca de árvore com placas douradas, cristais verdes, folhagem, galhadas
//    e rachaduras verdes luminosas, cauda de cipó.
//  · Dragão Oriental: dragão serpentino vermelho de quatro patas, placas creme no ventre, crista dourada,
//    juba carmesim em espinhos, chifres dourados ramificados, bigodes, cauda longa que se enrola no chão.
//  · Dragão Ocidental: dragão negro de escamas com divisas douradas no ventre, espinhos e chifres dourados,
//    asas de morcego (ossos próprios) com membrana negra e dourada, cauda que sobe e se enrola.
import * as THREE from 'three';
import { v3, TAU, Rig, Builder, Soup, hloft, tube, horn, blob, panel, ribbon, cracks, rng, gauss, adiff, frames, yGradient, lerp, smooth, clamp } from './kit.js';
import { flameTongue, flameColorOf } from './materials.js';
import { bipedBones, handFrame, FINGERS, HEAD_C, SIDES } from './biped.js';
import { bestaBeastBones } from './besta.js';
import { HUMAN_SPEC, humanHead, humanHair, humanHands, distGrad, tuft, basisQ, smoothPath, dense, denseDefs, drape, uvLine, C } from './novos-humanos.js';

const XN = v3(1, 0, 0);
const leafShape = (w, h) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return [Math.sin(a) * w * (0.6 + 0.4 * Math.cos(a)), Math.cos(a) * h]; });
const hexShape = (r) => Array.from({ length: 6 }, (_, i) => [Math.sin(i / 6 * TAU) * r, Math.cos(i / 6 * TAU) * r]);

/** esqueleto bípede com cauda reta para trás (ave, cipó) no lugar da cauda lateral do híbrido */
function bipedTail(tail) {
  return bipedBones(true).map((d) => {
    const m = d.name.match(/^tail(\d)$/); if (!m) return d;
    const i = +m[1] - 1;
    return { ...d, p: tail[i], tail: i === 5 ? tail[6] : undefined };
  });
}
/** pontos ao longo de uma cadeia de ossos (cabeça → cauda de cada um) */
const chainPts = (rig, names) => [...names.map((n) => rig.head(n)), rig.tail(names[names.length - 1])];

// =============================================================================================
// FÊNIX — corpo de ave (híbrida e completa)
// =============================================================================================
const FEN = { blue: 0x2f8cff, blueD: 0x15339a, violet: 0x8a4cff, orange: 0xff8a2a, gold: 0xffd040, goldD: 0xc8901c, beak: 0x8e949e, beakD: 0x4a4e58, pink: 0xff4a8a };
const featherGrad = (base, L, stops = [[0, FEN.blue], [0.45, FEN.violet], [0.75, FEN.orange], [1, FEN.gold]]) => distGrad(base, L, stops);
const fenixFlame = flameColorOf(0xfff3b0, 0xff9a20, 0xff4a8a);

/** asa no braço: rêmiges secundárias no braço e antebraço, primárias na mão, coberteiras por cima */
function wingArm(B, rig, s, S, { span = 1, full = false, rand }) {
  const sh = rig.head('upperArm_' + S), el = rig.head('foreArm_' + S), wr = rig.head('hand_' + S), tip = rig.tail('hand_' + S);
  const at = (t) => (t < 0.5 ? sh.clone().lerp(el, t * 2) : el.clone().lerp(wr, (t - 0.5) * 2));
  const boneAt = (t) => (t < 0.45 ? [['upperArm_' + S, 1]] : t < 0.55 ? [['upperArm_' + S, 0.5], ['foreArm_' + S, 0.5]] : t < 0.95 ? [['foreArm_' + S, 1]] : [['foreArm_' + S, 0.5], ['hand_' + S, 0.5]]);
  const armD = wr.clone().sub(sh).normalize(), nrmOf = (d) => { const n = v3().crossVectors(armD, d).normalize(); return n.z < 0 ? n.negate() : n; };
  const nrm = v3(s, 0, 0.15).normalize();
  // braço emplumado
  const [aP, aR] = dense([sh.clone().add(v3(-s * 0.03, 0.03, 0)), sh.clone().lerp(el, 0.5), el, el.clone().lerp(wr, 0.5), wr, tip], [0.085, 0.075, 0.06, 0.05, 0.042, 0.03].map((r) => r * (full ? 1.25 : 1)), 12);
  B.add(tube(aP, aR, { n: 10, jit: 0.01, k: 30 + s }), 'fur', { auto: ['clavicle_' + S, 'upperArm_' + S, 'foreArm_' + S, 'hand_' + S], soft: 0.03 }, yGradient([[0.8, FEN.blue], [1.5, FEN.blueD]]), 0.06);
  // secundárias (ao longo do braço), da mais curta (ombro) à mais longa (punho)
  const NS = full ? 16 : 11;
  for (let i = 0; i < NS; i++) {
    const t = 0.08 + 0.9 * i / (NS - 1), base = at(t).add(v3(0, 0, -0.02)), L = lerp(0.32, 0.58, t) * span * (0.92 + 0.12 * rand());
    const dir = v3(s * (0.45 + 0.25 * t), -0.4 - 0.25 * t, -0.75);
    B.add(tuft(base, dir, L, 0.05 * span, nrmOf(dir), { segs: 3, flat: 0.16, droop: 0.04, k: i + s * 40 }), 'fur', boneAt(t), featherGrad(base, L), 0.04);
  }
  // primárias (leque na mão)
  const NP = full ? 9 : 7;
  for (let i = 0; i < NP; i++) {
    const f = i / (NP - 1), base = wr.clone().lerp(tip, 0.2 + 0.7 * f), L = lerp(0.62, 0.82, Math.sin(f * Math.PI * 0.8)) * span * (0.95 + 0.1 * rand());
    const dir = v3(s * lerp(0.75, 0.45, f), lerp(-0.3, -0.7, f), lerp(-0.6, -0.35, f));
    B.add(tuft(base, dir, L, 0.055 * span, nrmOf(dir), { segs: 4, flat: 0.15, droop: 0.05, k: 100 + i + s * 40 }), 'fur', [['hand_' + S, 1]], featherGrad(base, L), 0.04);
    if (full || i % 2 === 0) { // chama na ponta das primárias
      const e = base.clone().addScaledVector(dir.clone().normalize(), L * 0.82);
      B.add(flameTongue(e, dir, 0.2 * span, 0.04 * span, 300 + i + (s > 0 ? 0 : 20), { wind: v3(0, 0.3, -1).normalize(), amp: 0.05 }), 'flame', [['hand_' + S, 1]], fenixFlame, 0);
    }
  }
  // coberteiras (duas fileiras curtas por cima das rêmiges)
  for (const [row, L0, off] of [[0, 0.2, 0.012], [1, 0.13, 0.022]]) for (let i = 0; i < 12; i++) {
    const t = 0.05 + 0.92 * i / 11, base = at(t).addScaledVector(nrm, off).add(v3(0, 0, -0.01)), L = L0 * span * (0.9 + 0.2 * rand());
    B.add(tuft(base, v3(s * 0.5, -0.5, -0.7), L, 0.045 * span, nrmOf(v3(s * 0.5, -0.5, -0.7)), { segs: 2, flat: 0.2, droop: 0.06, k: 200 + i + row * 20 + s * 40 }), 'fur', boneAt(t), featherGrad(base, L * 2.2, [[0, FEN.blueD], [0.5, FEN.blue], [1, FEN.violet]]), 0.05);
  }
}

/** pernas de ave: coxas emplumadas, canelas escamadas douradas, três dedos à frente e um atrás com garras */
function birdLegs(B, rig, { thick = 1, rand }) {
  for (const [s, S] of SIDES) {
    const th = rig.head('thigh_' + S), kn = rig.head('shin_' + S), an = rig.head('foot_' + S), toe = rig.head('toe_' + S);
    const legSkin = { auto: ['hips', 'thigh_' + S, 'shin_' + S], soft: 0.04 };
    const [tP, tR] = dense([th.clone().add(v3(0, 0.06, 0)), th.clone().lerp(kn, 0.5), kn.clone().lerp(an, 0.2)], [0.13, 0.12, 0.075].map((r) => r * thick), 8);
    const thigh = tube(tP, tR, { n: 12, jit: 0.012, k: 40 + s });
    B.add(thigh, 'fur', legSkin, yGradient([[0.55, FEN.orange], [1.0, FEN.blue]]), 0.06);
    for (let i = 0; i < 26; i++) { // penas da coxa caindo sobre o joelho
      const u = (i % 9) / 9, v = 0.2 + 0.7 * Math.floor(i / 9) / 3, sp = thigh.surf(u, v), L = 0.09 + 0.04 * rand();
      B.add(tuft(sp.p.clone().addScaledVector(sp.n, -0.006), sp.n.clone().multiplyScalar(0.35).add(v3(0, -1, 0)), L * thick, 0.04 * thick, sp.n, { flat: 0.25, k: 400 + i + s * 50 }), 'fur', legSkin, featherGrad(sp.p, L * 1.5, [[0, FEN.blueD], [0.6, FEN.blue], [1, FEN.orange]]), 0.05);
    }
    const shin = tube(smoothPath([kn.clone().lerp(an, 0.15), kn.clone().lerp(an, 0.6), an.clone().add(v3(0, 0.02, 0.01))], 8), [0.045 * thick, 0.038 * thick, 0.036 * thick], { n: 8, jit: 0.002, k: 60 + s });
    B.add(shin, 'metal', { auto: ['shin_' + S, 'foot_' + S], soft: 0.03 }, FEN.goldD, 0.06);
    for (let i = 1; i < 8; i++) B.add(ribbon(shin.surf, uvLine(0, i / 8, 1, i / 8, 12), { w: 0.012, h: 0.005 }), 'metal', 'shin_' + S, FEN.gold, 0.04); // escamas em anel
    // dedos e garras
    const toes = [[s * 0.4, 1, 0.13], [0, 1, 0.15], [-s * 0.4, 1, 0.13], [0, -1, 0.08]];
    toes.forEach(([dx, dz, L], k) => {
      const a = (dz > 0 ? toe.clone().lerp(an, 0.6) : an.clone()).setY(0.045 * thick), d = v3(dx, 0, dz).normalize();
      const b = a.clone().addScaledVector(d, L * thick).setY(0.03 * thick);
      B.add(tube([a, a.clone().lerp(b, 0.5).add(v3(0, 0.012, 0)), b], [0.03 * thick, 0.026 * thick, 0.02 * thick], { n: 6, jit: 0.002, k: 70 + k }), 'metal', dz > 0 ? 'toe_' + S : 'foot_' + S, FEN.goldD, 0.06);
      B.add(horn(b, d.clone().add(v3(0, -0.6, 0)), 0.06 * thick, 0.016 * thick, { n: 4, segs: 3, bend: v3(0, -0.02, 0) }), 'bone', dz > 0 ? 'toe_' + S : 'foot_' + S, distGrad(b, 0.06, [[0, 0xffe08a], [1, 0xfff8dc]]), 0.03);
    });
  }
}

/** cauda de penas longas ao longo de tail1..tail6 (penas-fita com chama na ponta) */
function birdTail(B, rig, { L = 1, n = 9, rand, flames = true }) {
  const bones = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'], P = chainPts(rig, bones);
  const tp = smoothPath(P, 18), TF = frames(tp, v3(0, 1, 0));
  const tSkin = { auto: ['hips', ...bones], soft: 0.06 };
  B.add(tube(tp, tp.map((_, i) => { const r = lerp(0.09, 0.03, i / 18); return [r, r * 0.6]; }), { n: 8, up: v3(0, 1, 0), jit: 0.004 }), 'fur', tSkin, distGrad(tp[0], 1.4, [[0, FEN.blue], [0.5, FEN.violet], [1, FEN.orange]]), 0.05);
  for (let i = 2; i < tp.length; i += 1) { // penas laterais do leque
    const t = i / (tp.length - 1);
    for (const sx of [-1, 1]) {
      const base = tp[i].clone().addScaledVector(TF.X[i], sx * 0.04), dir = TF.T[i].clone().addScaledVector(TF.X[i], sx * (0.35 + 0.2 * t)).add(v3(0, -0.15, 0)), LL = (0.25 + 0.3 * t) * L * (0.9 + 0.2 * rand());
      B.add(tuft(base, dir, LL, 0.05, v3(0, 1, 0), { segs: 3, flat: 0.15, droop: 0.06, k: 500 + i * 3 + sx }), 'fur', tSkin, featherGrad(base, LL), 0.04);
    }
  }
  for (let k = 0; k < n; k++) { // penas-fita longas a partir da ponta
    const f = n === 1 ? 0.5 : k / (n - 1), i = tp.length - 4, base = tp[i].clone().addScaledVector(TF.X[i], (f - 0.5) * 0.12);
    const dir = TF.T[i].clone().addScaledVector(TF.X[i], (f - 0.5) * 1.1).add(v3(0, -0.1 - 0.2 * Math.abs(f - 0.5), 0)), LL = (0.75 - 0.35 * Math.abs(f - 0.5)) * L;
    B.add(tuft(base, dir, LL, 0.06, v3(0, 1, 0), { segs: 5, flat: 0.12, droop: 0.12, k: 600 + k }), 'fur', [['tail5', 0.3], ['tail6', 0.7]], featherGrad(base, LL, [[0, FEN.violet], [0.4, FEN.orange], [0.8, FEN.gold], [1, 0xfff3b0]]), 0.04);
    if (flames) B.add(flameTongue(base.clone().addScaledVector(dir.clone().normalize(), LL * 0.85), dir, 0.22 * L, 0.05, 700 + k, { wind: v3(0, 0.4, -1).normalize(), amp: 0.05 }), 'flame', 'tail6', fenixFlame, 0);
  }
}

/** peito de ave: tronco com fileiras de penas em escama */
function birdTorso(B, { bulk = 1, full = false, rand }) {
  const defs = [[0.9, 0.17, 0.14, 0.12], [1.0, 0.18, 0.15, 0.13], [1.12, 0.18, 0.16, 0.13], [1.24, 0.19, 0.18, 0.135], [1.36, 0.21, 0.21, 0.14], [1.46, 0.22, 0.2, 0.145], [1.54, 0.2, 0.16, 0.135], [1.6, 0.13, 0.11, 0.1], [1.66, 0.085, 0.085, 0.08]]
    .map((r) => [r[0], r[1] * bulk, r[2] * bulk, r[3] * bulk]);
  const torso = hloft(denseDefs(defs), 36, { jit: 0.004, k: 100 });
  const skin = { auto: ['hips', 'spine', 'spine1', 'chest', 'neck'], soft: 0.05 };
  B.add(torso, 'fur', skin, (p) => (p.z > 0.06 ? C(FEN.orange).lerp(C(FEN.gold), smooth(1.0, 1.45, p.y)) : C(FEN.blueD).lerp(C(FEN.blue), smooth(1.0, 1.5, p.y))), 0.06);
  const rows = full ? 9 : 6;
  for (let r = 0; r < rows; r++) for (let j = 0; j < 22; j++) { // escamas de pena: frente laranja/ouro, costas azuis
    const u = (j + (r % 2) * 0.5) / 22, v = 0.15 + 0.78 * r / rows, sp = torso.surf(u, v), front = sp.n.z > 0.2;
    const L = (front ? 0.08 : 0.11) * bulk * (0.9 + 0.2 * rand());
    B.add(tuft(sp.p.clone().addScaledVector(sp.n, -0.006), sp.n.clone().multiplyScalar(0.25).add(v3(0, -1, 0)), L, 0.04 * bulk, sp.n, { flat: 0.2, droop: 0.02, k: 800 + r * 30 + j }), 'fur', skin,
      front ? distGrad(sp.p, L, [[0, FEN.orange], [1, FEN.gold]]) : distGrad(sp.p, L, [[0, FEN.blueD], [1, FEN.blue]]), 0.05);
  }
  { // sol dourado no peito
    const sp = torso.surf(0.25, 0.62);
    B.add(panel(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU, r = i % 2 ? 0.035 : 0.06; return [Math.sin(a) * r, Math.cos(a) * r]; }), { thick: 0.01, bend: 0.3, pos: sp.p.clone().addScaledVector(sp.n, 0.012), q: basisQ(sp.n, v3(0, 1, 0)), bevel: 0.003 }), 'metal', 'chest', FEN.gold, 0.03);
    B.add(blob(sp.p.clone().addScaledVector(sp.n, 0.02), [0.02, 0.02, 0.01], { detail: 1 }), 'glowR', 'chest', 0xffffff, 0);
  }
  return torso;
}

export function buildFenixHibrido(mats) {
  const rig = new Rig(bipedTail([[0, 1.0, -0.12], [0, 0.95, -0.3], [0, 0.9, -0.5], [0, 0.85, -0.7], [0, 0.8, -0.9], [0, 0.75, -1.08], [0, 0.7, -1.24]]));
  const B = new Builder(rig), rand = rng(1717), S = HUMAN_SPEC.fenix;
  birdTorso(B, { bulk: 1, rand });
  // pescoço, cabeça humana e cabelo azul com pontas em chama + crista
  B.add(tube([v3(0, 1.5, -0.012), v3(0, 1.6, -0.004), v3(0, 1.7, 0.008), v3(0, 1.76, 0.012)], [0.088, 0.076, 0.066, 0.058], { n: 10, jit: 0.02, k: 3 }), 'skin', { auto: ['chest', 'neck', 'head'], soft: 0.03 }, C(S.skin));
  const H = humanHead(B, S, { faceCol: C(S.skin) });
  humanHair(B, S, H, rand, { crest: true });
  for (const [s] of SIDES) { // marcas douradas sob os olhos
    const a = H.onHead(Math.PI / 2 - s * 0.55, 1.79);
    B.add(panel([[0, 0.012], [0.03, 0], [0, -0.006]].map(([x, y]) => [x * s, y]), { thick: 0.003, pos: a.p.clone().addScaledVector(a.n, 0.002), q: basisQ(a.n, v3(0, 1, 0)), bevel: 0.001 }), 'metal', 'head', FEN.gold, 0.02);
  }
  for (let i = 0; i < 20; i++) { // gola de penas
    const a = i / 20 * TAU, rd = v3(Math.cos(a), 0, Math.sin(a)), base = v3(0, 1.56, -0.01).addScaledVector(rd, 0.13);
    B.add(tuft(base, rd.clone().multiplyScalar(0.8).add(v3(0, 0.15, 0)), 0.09, 0.035, v3(0, 1, 0), { flat: 0.2, k: 900 + i }), 'fur', { auto: ['chest', 'neck'], soft: 0.04 }, featherGrad(base, 0.1, [[0, FEN.blue], [0.6, FEN.violet], [1, FEN.orange]]), 0.05);
  }
  for (const [s, S2] of SIDES) wingArm(B, rig, s, S2, { span: 0.85, rand });
  // cinto e saia de penas sobre os quadris
  const belt = hloft([[1.06, 0.195, 0.155, 0.14], [1.03, 0.2, 0.16, 0.145], [0.99, 0.198, 0.158, 0.143], [0.96, 0.194, 0.152, 0.14]], 32, { jit: 0.0015, k: 140 });
  B.add(belt, 'metal', 'hips', FEN.gold, 0.04);
  const D = drape([[0.97, 0.198, 0.156, 0.146], [0.85, 0.22, 0.17, 0.165], [0.72, 0.24, 0.18, 0.18]], 40, { keep: (th) => Math.abs(adiff(th, Math.PI / 2)) > 0.2, thick: 0.008, k: 30 });
  B.add(D.soup, 'cloth', (p) => { const w = 0.8 * smooth(0.97, 0.75, p.y); return [['hips', 1 - w], ['thigh_' + (p.x >= 0 ? 'L' : 'R'), w]]; }, yGradient([[0.72, FEN.blueD], [0.97, FEN.blue]]), 0.05);
  for (const run of D.hems) run.forEach((p, i) => { if (i % 2) return; const rd = v3(p.x, 0, p.z).normalize(); B.add(tuft(p, rd.clone().multiplyScalar(0.3).add(v3(0, -1, 0)), 0.1, 0.035, rd, { flat: 0.2, k: 950 + i }), 'fur', [['hips', 0.4], ['thigh_' + (p.x >= 0 ? 'L' : 'R'), 0.6]], featherGrad(p, 0.1, [[0, FEN.violet], [0.5, FEN.orange], [1, FEN.gold]]), 0.05); });
  birdLegs(B, rig, { thick: 0.95, rand });
  birdTail(B, rig, { L: 0.8, n: 5, rand });
  const built = B.build(mats, 'fenix_hibrido');
  built.mats = mats; built.kind = 'biped';
  return built;
}

/** cabeça de ave: crânio, bico em gancho cinza, olhos âmbar, crista de penas e chama */
function birdHead(B, rand) {
  const hc = v3(0, 1.82, 0.04);
  const skull = blob(hc, [0.105, 0.11, 0.13], { detail: 2, jit: 0.004, k: 5, deform: (p) => { if (p.z > 0.04) p.y -= 0.03 * (p.z - 0.04) / 0.09; } });
  B.add(skull, 'fur', 'head', (p) => (p.y < 1.79 && p.z > 0.05 ? C(FEN.orange) : C(FEN.blue).lerp(C(FEN.violet), smooth(1.85, 1.95, p.y))), 0.06);
  // bico: superior em gancho (cabeça), inferior (mandíbula)
  const ub = v3(0, 1.815, 0.14);
  B.add(horn(ub, v3(0, -0.15, 1), 0.2, 0.05, { n: 6, segs: 6, flat: 0.75, bend: v3(0, -0.085, -0.01), up: v3(1, 0, 0) }), 'bone', 'head', distGrad(ub, 0.22, [[0, FEN.beak], [0.7, 0xb7bcc4], [1, FEN.beakD]]), 0.03);
  const lb = v3(0, 1.77, 0.13);
  B.add(horn(lb, v3(0, -0.3, 1), 0.13, 0.035, { n: 6, segs: 4, flat: 0.7, bend: v3(0, 0.01, 0), up: v3(1, 0, 0) }), 'bone', 'jaw', distGrad(lb, 0.14, [[0, FEN.beakD], [1, FEN.beak]]), 0.03);
  B.add(blob(v3(0, 1.79, 0.12), [0.04, 0.02, 0.05], { detail: 1 }), 'skin', 'jaw', 0x4a1418, 0);
  for (const [s] of SIDES) {
    const e = skull.surf(s > 0 ? 0.13 : 0.37, 0.58), q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), e.n);
    B.add(blob(e.p.clone().addScaledVector(e.n, -0.004), [0.034, 0.026, 0.012], { detail: 1, q }), 'metal', 'head', FEN.gold, 0.02); // aro dourado
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.002), [0.024, 0.018, 0.01], { detail: 1, q }), 'eye', 'head', 0xffffff, 0);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.008), [0.009, 0.012, 0.005], { detail: 1, q }), 'skin', 'head', 0x140a06, 0);
    // marca dourada que corre do olho para trás
    B.add(horn(e.p.clone().add(v3(s * 0.004, 0.01, -0.02)), v3(s * 0.25, 0.25, -1), 0.13, 0.016, { n: 4, segs: 3, flat: 0.3, up: v3(s, 0, 0), bend: v3(0, 0.03, 0) }), 'metal', 'head', FEN.gold, 0.03);
  }
  for (let i = 0; i < 7; i++) { // crista de penas e chama sobre a cabeça
    const f = (i - 3) / 3, base = hc.clone().add(v3(f * 0.04, 0.09 - Math.abs(f) * 0.02, 0.02 - i * 0.012)), L = (0.32 - Math.abs(f) * 0.08) * (0.9 + 0.2 * rand());
    B.add(tuft(base, v3(f * 0.4, 1, -0.9), L, 0.045, v3(1, 0, 0), { segs: 4, flat: 0.18, droop: -0.06, k: 1000 + i }), 'fur', 'head', featherGrad(base, L, [[0, FEN.blue], [0.4, FEN.violet], [0.75, FEN.orange], [1, FEN.gold]]), 0.04);
    B.add(flameTongue(base.clone().add(v3(0, 0.02, 0)), v3(f * 0.5, 1, -0.7), L * 0.9, 0.04, 1100 + i, { wind: v3(0, 0.3, -1).normalize(), amp: 0.05 }), 'flame', 'head', fenixFlame, 0);
  }
  for (let i = 0; i < 18; i++) { // penas da face e da nuca
    const a = i / 18 * TAU, rd = v3(Math.cos(a), 0, Math.sin(a) * 0.8 - 0.3).normalize(), base = hc.clone().add(v3(0, -0.06, -0.03)).addScaledVector(rd, 0.1);
    if (rd.z > 0.5) continue;
    B.add(tuft(base, rd.clone().multiplyScalar(0.5).add(v3(0, -0.6, -0.5)), 0.12, 0.04, rd, { flat: 0.2, k: 1200 + i }), 'fur', { auto: ['head', 'neck'], soft: 0.04 }, featherGrad(base, 0.14, [[0, FEN.blue], [1, FEN.violet]]), 0.05);
  }
  return skull;
}

export function buildFenixFera(mats) {
  const rig = new Rig(bipedTail([[0, 1.0, -0.12], [0, 0.97, -0.34], [0, 0.94, -0.58], [0, 0.91, -0.84], [0, 0.88, -1.1], [0, 0.85, -1.34], [0, 0.82, -1.54]]));
  const B = new Builder(rig), rand = rng(1718);
  birdTorso(B, { bulk: 1.15, full: true, rand });
  // pescoço emplumado
  const neck = tube(smoothPath([v3(0, 1.5, -0.01), v3(0, 1.6, 0.0), v3(0, 1.7, 0.02), v3(0, 1.78, 0.03)], 6), [0.12, 0.1, 0.085, 0.075], { n: 12, jit: 0.006, k: 3 });
  B.add(neck, 'fur', { auto: ['chest', 'neck', 'head'], soft: 0.03 }, (p) => (p.z > 0.05 ? C(FEN.orange) : C(FEN.blue)), 0.06);
  for (let r = 0; r < 4; r++) for (let j = 0; j < 16; j++) {
    const sp = neck.surf((j + r * 0.5) / 16, 0.1 + r * 0.24), L = 0.1 + 0.03 * rand();
    B.add(tuft(sp.p.clone().addScaledVector(sp.n, -0.005), sp.n.clone().multiplyScalar(0.3).add(v3(0, -1, 0)), L, 0.04, sp.n, { flat: 0.2, k: 1300 + r * 20 + j }), 'fur', { auto: ['chest', 'neck', 'head'], soft: 0.03 }, sp.n.z > 0.2 ? featherGrad(sp.p, L, [[0, FEN.orange], [1, FEN.gold]]) : featherGrad(sp.p, L, [[0, FEN.blueD], [1, FEN.blue]]), 0.05);
  }
  birdHead(B, rand);
  for (const [s, S2] of SIDES) wingArm(B, rig, s, S2, { span: 1.35, full: true, rand });
  birdLegs(B, rig, { thick: 1.2, rand });
  birdTail(B, rig, { L: 1.25, n: 9, rand });
  const built = B.build(mats, 'fenix_fera');
  built.mats = mats; built.kind = 'biped';
  return built;
}

// =============================================================================================
// Peças comuns dos gigantes bípedes (Yete e Guardião)
// =============================================================================================
/** braço grosso (ombro → punho) com mão grande de quatro dedos + polegar e garras */
function giantArm(B, rig, s, S, { r = [0.15, 0.14, 0.12, 0.1, 0.095], mat, col, handCol, claw, clawMat, fingerR = 0.03, k = 0 }) {
  const sh = rig.head('upperArm_' + S), el = rig.head('foreArm_' + S), wr = rig.head('hand_' + S);
  const [aP, aR] = dense([v3(s * 0.15, 1.55, -0.02), sh, sh.clone().lerp(el, 0.5), el, el.clone().lerp(wr, 0.5), wr.clone().add(v3(0, 0.02, 0))], [r[0], r[0], r[1], r[2], r[3], r[4]], 14);
  const arm = tube(aP, aR, { n: 14, jit: 0.014, k: 30 + s + k, shape: (t, i, L) => 1 + 0.14 * gauss(i / (L - 1), 0.3, 0.12) * gauss(adiff(t, 0), 0, 0.9) + 0.1 * gauss(i / (L - 1), 0.72, 0.12) * gauss(adiff(t, Math.PI / 2), 0, 1) });
  const skin = { auto: ['clavicle_' + S, 'upperArm_' + S, 'foreArm_' + S, 'hand_' + S], soft: 0.035 };
  B.add(arm, mat, skin, col, 0.06);
  // mão: palma grossa e dedos de três falanges com garra
  const { W, dH } = handFrame(s);
  B.add(tube([W.clone().addScaledVector(dH, -0.01), W.clone().addScaledVector(dH, 0.05), W.clone().addScaledVector(dH, 0.1)], [[0.08, 0.05], [0.085, 0.05], [0.075, 0.04]], { n: 10, jit: 0.003, k: 80 + s }), mat, 'hand_' + S, handCol, 0.05);
  for (const [f, , , , sc] of [...FINGERS, ['thumb', 0, 0, 0, 1.2]]) for (let kk = 1; kk <= 3; kk++) {
    const e = rig.get(`${f}${kk}_${S}`), dir = e.tail.clone().sub(e.head).normalize(), rr = fingerR * sc * [1, 0.92, 0.84][kk - 1];
    const a = e.head.clone().addScaledVector(dir, -rr * 0.5), b = e.tail.clone().addScaledVector(dir, kk === 3 ? 0 : rr * 0.3);
    B.add(tube([a, a.clone().lerp(b, 0.5), b], [rr, rr * 1.05, rr * 0.9], { n: 6, apex1: kk === 3 ? rr * 0.7 : 0, jit: 0.002, k: kk * 13 }), mat, e.name, handCol, 0.05);
    if (kk === 3) B.add(horn(e.tail.clone().addScaledVector(dir, -0.006), dir, 0.07, rr * 0.9, { n: 5, segs: 3, bend: v3(0, -0.025, 0) }), clawMat, e.name, claw, 0.03);
  }
  return { arm, aP };
}

/** perna grossa (coxa → tornozelo) e pé largo com dedos e garras */
function giantLeg(B, rig, s, S, { r = [0.17, 0.16, 0.13, 0.12, 0.11], mat, col, footCol, claw, clawMat, toes = 4, k = 0 }) {
  const th = rig.head('thigh_' + S), kn = rig.head('shin_' + S), an = rig.head('foot_' + S), toe = rig.head('toe_' + S);
  const [lP, lR] = dense([th.clone().add(v3(0, 0.08, 0)), th.clone().lerp(kn, 0.5), kn, kn.clone().lerp(an, 0.5), an.clone().add(v3(0, 0.03, 0))], r, 12);
  const leg = tube(lP, lR, { n: 14, jit: 0.014, k: 60 + s + k, shape: (t, i, L) => 1 + 0.12 * gauss(i / (L - 1), 0.25, 0.12) * gauss(adiff(t, Math.PI / 2), 0, 1) + 0.1 * gauss(i / (L - 1), 0.66, 0.1) * gauss(adiff(t, -Math.PI / 2), 0, 0.8) });
  B.add(leg, mat, { auto: ['hips', 'thigh_' + S, 'shin_' + S, 'foot_' + S], soft: 0.04 }, col, 0.06);
  const fc = an.clone().lerp(toe, 0.4).setY(0.06);
  B.add(blob(fc, [0.12, 0.07, 0.17], { detail: 2, jit: 0.006, k: 90 + s, deform: (p) => { if (p.y < -0.055) p.y = -0.055; } }), mat, { auto: ['foot_' + S, 'toe_' + S], soft: 0.05 }, footCol, 0.05);
  for (let i = 0; i < toes; i++) {
    const f = toes === 1 ? 0 : i / (toes - 1) - 0.5, a = toe.clone().add(v3(s * f * 0.16, 0.0, 0.02)).setY(0.05), d = v3(s * f * 0.5, -0.1, 1).normalize();
    const b = a.clone().addScaledVector(d, 0.09);
    B.add(tube([a, b], [0.035, 0.03], { n: 6, apex1: 0.01, jit: 0.002, k: 95 + i }), mat, 'toe_' + S, footCol, 0.05);
    B.add(horn(b.clone().add(v3(0, 0.008, -0.01)), d.clone().add(v3(0, -0.5, 0)), 0.065, 0.024, { n: 5, segs: 3, bend: v3(0, -0.02, 0) }), clawMat, 'toe_' + S, claw, 0.03);
  }
  return { leg, lP };
}

/** espalha tufos/lascas sobre uma surf numa faixa (u0..u1, v0..v1) */
function scatter(B, surf, rand, n, { u = [0, 1], v = [0, 1], L = [0.08, 0.14], w = 0.04, dir = (sp) => sp.n.clone().multiplyScalar(0.4).add(v3(0, -1, 0)), skin, col, mat = 'fur', k = 0, flat = 0.4, droop = 0.12, pick }) {
  for (let i = 0; i < n; i++) {
    const uu = lerp(u[0], u[1], rand()), vv = lerp(v[0], v[1], rand());
    if (pick && !pick(uu, vv)) continue;
    const sp = surf(uu, vv), LL = lerp(L[0], L[1], rand()), base = sp.p.clone().addScaledVector(sp.n, -0.008);
    B.add(tuft(base, dir(sp), LL, w, sp.n, { k: k + i, flat, droop }), mat, typeof skin === 'function' ? skin(sp.p) : skin, typeof col === 'function' ? col(base, LL) : col, 0.06);
  }
}

// =============================================================================================
// YETE — gigante azul-marinho
// =============================================================================================
const YT = { deep: 0x111843, navy: 0x1c2766, mid: 0x2a3a8a, light: 0x3a50a8, white: 0xf2f7ff, shade: 0xbfd0e8, horn: 0x2a5adf, hornL: 0x9cd0ff, hornD: 0x142a7a, ice: 0xbff4ff, skin: 0x2a3470 };
export function buildYeteFera(mats) {
  const rig = new Rig(bipedBones(true));
  const B = new Builder(rig), rand = rng(606);
  const navy = yGradient([[0.2, YT.deep], [0.9, YT.navy], [1.5, YT.mid], [1.9, YT.light]]);
  const whiteTip = (base, L) => distGrad(base, L, [[0, YT.shade], [0.5, 0xe2ecf8], [1, YT.white]]);
  // tronco maciço com corcova de músculos nas costas
  const tDefs = [[0.9, 0.24, 0.19, 0.19], [1.0, 0.26, 0.21, 0.2], [1.12, 0.27, 0.23, 0.21], [1.24, 0.29, 0.25, 0.23], [1.36, 0.32, 0.26, 0.26], [1.46, 0.34, 0.25, 0.28], [1.55, 0.32, 0.22, 0.27], [1.62, 0.24, 0.16, 0.22], [1.67, 0.15, 0.12, 0.16]];
  const torso = hloft(denseDefs(tDefs), 40, { jit: 0.006, k: 100, f: (t, i, d) => 1 + 0.07 * gauss(d[0], 1.4, 0.08) * (gauss(adiff(t, Math.PI / 2 - 0.5), 0, 0.35) + gauss(adiff(t, Math.PI / 2 + 0.5), 0, 0.35)) + 0.05 * gauss(d[0], 1.12, 0.1) * gauss(adiff(t, Math.PI / 2), 0, 0.8) });
  const tSkin = { auto: ['hips', 'spine', 'spine1', 'chest', 'neck'], soft: 0.06 };
  B.add(torso, 'fur', tSkin, navy, 0.07);
  for (const [s, S] of SIDES) B.add(blob(v3(s * 0.3, 1.52, -0.02), [0.17, 0.14, 0.17], { detail: 2, jit: 0.01, k: s }), 'fur', { auto: ['chest', 'clavicle_' + S, 'upperArm_' + S], soft: 0.06 }, navy, 0.07);
  // rachaduras de gelo luminosas no peito e no abdome
  B.add(cracks(torso.surf, rand, [[0.25 - 0.04, 0.62, -1.9, 0.32, 2], [0.25 + 0.04, 0.6, -1.2, 0.3, 2], [0.25, 0.35, -1.6, 0.22, 1], [0.1, 0.7, -1.4, 0.25, 1], [0.4, 0.7, -1.7, 0.25, 1]], { w: 0.014, h: 0.006, su: 1.6, sv: 0.8 }), 'glowC', tSkin, 0xffffff, 0);
  // lascas de pelo branco: juba do peito, ombros e costas
  scatter(B, torso.surf, rand, 70, { u: [0.1, 0.4], v: [0.55, 0.98], L: [0.1, 0.2], w: 0.05, skin: tSkin, col: whiteTip, k: 1000, dir: (sp) => sp.n.clone().multiplyScalar(0.45).add(v3(0, -1, 0)) });
  scatter(B, torso.surf, rand, 90, { u: [0.5, 1.0], v: [0.35, 1.0], L: [0.12, 0.22], w: 0.055, skin: tSkin, col: whiteTip, k: 1100, dir: (sp) => sp.n.clone().multiplyScalar(0.6).add(v3(0, -0.6, -0.4)) });
  scatter(B, torso.surf, rand, 50, { u: [0, 1], v: [0.0, 0.3], L: [0.08, 0.14], w: 0.045, skin: tSkin, col: (b, L) => distGrad(b, L, [[0, YT.navy], [1, YT.mid]]), k: 1200 });
  for (const [s, S] of SIDES) for (let i = 0; i < 14; i++) { // dragonas de pelo branco nos ombros
    const a = i / 14 * Math.PI * 1.2 - 0.2, rd = v3(s * Math.cos(a) * 0.9, Math.sin(a) * 0.9 + 0.2, (rand() - 0.5) * 0.8).normalize(), base = v3(s * 0.3, 1.56, -0.02).addScaledVector(rd, 0.14);
    B.add(tuft(base, rd.clone().add(v3(s * 0.3, -0.6, 0)), 0.16 + 0.06 * rand(), 0.06, rd, { k: 1300 + i + s * 30, droop: 0.15 }), 'fur', { auto: ['chest', 'clavicle_' + S, 'upperArm_' + S], soft: 0.06 }, whiteTip(base, 0.2), 0.06);
  }
  // cristais de gelo nas costas
  for (let i = 0; i < 7; i++) { const sp = torso.surf(0.75 + (i - 3) * 0.035, 0.7 + 0.05 * Math.sin(i * 2.1)), base = sp.p.clone().addScaledVector(sp.n, -0.03); B.add(horn(base, sp.n.clone().add(v3(0, 0.6, -0.3)), 0.16 + 0.06 * rand(), 0.035, { n: 5, segs: 2, jit: 0.004, k: i }), 'glowC', tSkin, YT.ice, 0.03); }
  // pescoço curto e cabeça de fera (testa pesada, focinho, presas, olhos ciano, chifres curvos)
  B.add(tube([v3(0, 1.55, -0.02), v3(0, 1.66, 0.0), v3(0, 1.76, 0.03)], [0.16, 0.14, 0.12], { n: 12, jit: 0.01, k: 3 }), 'fur', { auto: ['chest', 'neck', 'head'], soft: 0.04 }, navy, 0.07);
  const hc = v3(0, 1.82, 0.03);
  const skull = blob(hc, [0.12, 0.125, 0.13], { detail: 2, jit: 0.005, k: 7, deform: (p, d) => { if (d.y < -0.3) p.y = -0.125 * 0.3 + (p.y + 0.125 * 0.3) * 0.6; } });
  B.add(skull, 'fur', 'head', yGradient([[1.72, YT.navy], [1.95, YT.light]]), 0.06);
  B.add(blob(v3(0, 1.86, 0.12), [0.11, 0.035, 0.05], { detail: 1, jit: 0.004 }), 'fur', 'head', YT.mid, 0.05); // arcada
  B.add(blob(v3(0, 1.775, 0.13), [0.075, 0.05, 0.065], { detail: 2, jit: 0.003 }), 'skin', 'head', YT.skin, 0.05); // focinho
  B.add(blob(v3(0, 1.79, 0.19), [0.03, 0.018, 0.018], { detail: 1 }), 'skin', 'head', 0x0c1030, 0.03); // nariz
  B.add(blob(v3(0, 1.73, 0.1), [0.07, 0.03, 0.07], { detail: 1, jit: 0.003 }), 'skin', 'jaw', YT.skin, 0.05); // queixo
  B.add(blob(v3(0, 1.75, 0.12), [0.055, 0.015, 0.05], { detail: 1 }), 'skin', [['head', 0.5], ['jaw', 0.5]], 0x24051a, 0);
  for (const [s] of SIDES) {
    for (const [dx, up, L] of [[0.045, true, 0.055], [0.02, true, 0.025], [0.045, false, 0.045]]) { const b = v3(s * dx, up ? 1.765 : 1.735, 0.165); B.add(horn(b, v3(0, up ? -1 : 1, 0.15), L, 0.012, { n: 4, segs: 2 }), 'bone', up ? 'head' : 'jaw', 0xeef4fb, 0.03); }
    const e = v3(s * 0.05, 1.835, 0.145);
    B.add(blob(e, [0.026, 0.013, 0.012], { detail: 1 }), 'skin', 'head', 0x070a1c, 0);
    B.add(blob(e.clone().add(v3(0, 0, 0.006)), [0.018, 0.008, 0.008], { detail: 1 }), 'eye', 'head', 0xffffff, 0);
    // chifre curvo: sai da têmpora para trás, desce e volta a ponta para frente
    const b0 = v3(s * 0.1, 1.89, 0.02);
    const hp = smoothPath([b0, b0.clone().add(v3(s * 0.08, 0.06, -0.06)), b0.clone().add(v3(s * 0.16, 0.04, -0.16)), b0.clone().add(v3(s * 0.2, -0.08, -0.14)), b0.clone().add(v3(s * 0.2, -0.14, -0.02)), b0.clone().add(v3(s * 0.17, -0.1, 0.08))], 16);
    B.add(tube(hp, hp.map((_, i) => { const t = i / 16, r = lerp(0.055, 0.008, t ** 0.85) * (i % 2 ? 0.94 : 1.04); return [r, r * 0.85]; }), { n: 7, up: v3(0, 1, 0), apex1: 0.01, jit: 0.0015 }), 'metal', 'head', distGrad(b0, 0.42, [[0, YT.hornD], [0.35, YT.horn], [1, YT.hornL]]), 0.04);
  }
  // juba branca em lascas em volta do rosto e barba
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * TAU, rd = v3(Math.cos(a), Math.sin(a) * 0.9, -0.25).normalize(), base = hc.clone().add(v3(0, -0.02, 0.02)).addScaledVector(rd, 0.115);
    const below = Math.max(0, -rd.y), L = (0.11 + 0.1 * below) * (0.85 + 0.3 * rand());
    B.add(tuft(base, rd.clone().multiplyScalar(0.7).add(v3(0, -0.45 - below, -0.3)), L, 0.045, rd, { k: 1400 + i, droop: 0.1 }), 'fur', { auto: ['head', 'jaw', 'neck'], soft: 0.04 }, whiteTip(base, L), 0.06);
  }
  // braços e mãos de garras de gelo
  for (const [s, S] of SIDES) {
    const { arm } = giantArm(B, rig, s, S, { r: [0.16, 0.15, 0.13, 0.115, 0.1], mat: 'fur', col: navy, handCol: YT.skin, claw: YT.ice, clawMat: 'glowC', fingerR: 0.032, k: 0 });
    const aSkin = { auto: ['upperArm_' + S, 'foreArm_' + S, 'hand_' + S], soft: 0.04 };
    scatter(B, arm.surf, rand, 46, { u: [0, 1], v: [0.55, 0.92], L: [0.1, 0.17], w: 0.045, skin: aSkin, col: whiteTip, k: 1500 + s * 100, dir: (sp) => sp.n.clone().multiplyScalar(0.5).add(v3(0, -1, 0)) });
    scatter(B, arm.surf, rand, 26, { u: [0, 1], v: [0.05, 0.5], L: [0.08, 0.13], w: 0.045, skin: aSkin, col: (b, L) => distGrad(b, L, [[0, YT.navy], [1, YT.light]]), k: 1600 + s * 100 });
    B.add(cracks(arm.surf, rand, [[0.5, 0.75, 1.5, 0.25, 1], [0.0, 0.6, 1.7, 0.2, 1]], { w: 0.01, h: 0.005, su: 0.8, sv: 1.2 }), 'glowC', aSkin, 0xffffff, 0);
    const { leg } = giantLeg(B, rig, s, S, { r: [0.18, 0.17, 0.14, 0.13, 0.12], mat: 'fur', col: navy, footCol: YT.skin, claw: YT.ice, clawMat: 'glowC', toes: 4 });
    const lSkin = { auto: ['thigh_' + S, 'shin_' + S, 'foot_' + S], soft: 0.04 };
    scatter(B, leg.surf, rand, 34, { u: [0, 1], v: [0.0, 0.45], L: [0.1, 0.16], w: 0.05, skin: lSkin, col: (b, L) => distGrad(b, L, [[0, YT.navy], [1, YT.mid]]), k: 1700 + s * 100 });
    scatter(B, leg.surf, rand, 30, { u: [0, 1], v: [0.75, 0.98], L: [0.08, 0.13], w: 0.045, skin: lSkin, col: whiteTip, k: 1800 + s * 100 });
  }
  const built = B.build(mats, 'yete_fera');
  built.mats = mats; built.kind = 'biped';
  return built;
}

// =============================================================================================
// GUARDIÃO ORGÂNICO — colosso de casca, ouro, cristais e folhagem
// =============================================================================================
const GD = { barkD: 0x3a2412, bark: 0x5c3a1e, barkL: 0x8a5a30, moss: 0x3f7a2a, leaf: 0x3fae32, leafL: 0x7fdc3a, leafD: 0x24661c, gold: 0xd9a632, goldL: 0xffd860, crystal: 0x7dff9a };
export function buildGuardiaoFera(mats) {
  const rig = new Rig(bipedTail([[0, 1.0, -0.14], [0, 0.88, -0.32], [0, 0.72, -0.48], [0, 0.54, -0.62], [0, 0.36, -0.76], [0, 0.2, -0.9], [0, 0.08, -1.04]]));
  const B = new Builder(rig), rand = rng(303);
  const bark = (p) => C(GD.barkD).lerp(C(GD.bark), 0.5 + 0.5 * Math.sin(p.x * 40 + Math.sin(p.y * 9) * 2)).lerp(C(GD.barkL), smooth(1.2, 1.7, p.y) * 0.4);
  const leafCol = (b) => (rand() < 0.5 ? GD.leaf : rand() < 0.5 ? GD.leafL : GD.leafD);
  const addLeaves = (c, n, R, skin, k, up = v3(0, 1, 0)) => {
    for (let i = 0; i < n; i++) {
      const a = rand() * TAU, e = rand() * 1.2, rd = v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).add(up.clone().multiplyScalar(0.5)).normalize();
      const pos = c.clone().addScaledVector(rd, R * (0.6 + 0.4 * rand()));
      B.add(panel(leafShape(0.03 + 0.015 * rand(), 0.06 + 0.02 * rand()), { thick: 0.005, bend: 0.25, pos, q: basisQ(rd, v3(rand() - 0.5, 1, rand() - 0.5).normalize()), bevel: 0.002 }), 'fur', skin, leafCol(), 0.08);
    }
  };
  // tronco de casca com sulcos verticais
  const tDefs = [[0.9, 0.23, 0.18, 0.18], [1.0, 0.25, 0.2, 0.19], [1.12, 0.26, 0.21, 0.2], [1.24, 0.28, 0.23, 0.22], [1.36, 0.31, 0.25, 0.24], [1.46, 0.33, 0.25, 0.25], [1.55, 0.31, 0.22, 0.24], [1.62, 0.22, 0.16, 0.18], [1.67, 0.14, 0.12, 0.13]];
  const torso = hloft(denseDefs(tDefs), 40, { jit: 0.012, k: 100, f: (t) => 1 + 0.04 * Math.sin(t * 9) });
  const tSkin = { auto: ['hips', 'spine', 'spine1', 'chest', 'neck'], soft: 0.06 };
  B.add(torso, 'bone', tSkin, bark, 0.08);
  for (let i = 0; i < 26; i++) { const u = i / 26 + 0.01 * rand(); B.add(ribbon(torso.surf, Array.from({ length: 13 }, (_, j) => [u + 0.008 * Math.sin(j * 1.3 + i), 0.04 + 0.9 * j / 12]), { w: 0.018, w1: 0.01, h: 0.012 }), 'bone', tSkin, GD.barkD, 0.06); }
  B.add(cracks(torso.surf, rand, [[0.25, 0.5, 1.6, 0.35, 2], [0.18, 0.3, 1.2, 0.2, 1], [0.32, 0.3, 1.9, 0.2, 1], [0.75, 0.5, 1.5, 0.3, 2]], { w: 0.016, h: 0.008, su: 1.6, sv: 0.8 }), 'glowC', tSkin, 0xffffff, 0);
  { // couraça dourada no peito com semente esmeralda
    const sp = torso.surf(0.25, 0.68);
    const pn = panel([[-0.16, 0.1], [0.16, 0.1], [0.19, -0.02], [0, -0.17], [-0.19, -0.02]], { thick: 0.02, bend: 0.32, pos: sp.p.clone().addScaledVector(sp.n, 0.01), q: basisQ(sp.n, v3(0, 1, 0)), bevel: 0.006 });
    B.add(pn, 'metal', tSkin, GD.gold, 0.04);
    B.add(blob(pn.surf(0.5, 0.55).p.clone().addScaledVector(sp.n, 0.018), [0.035, 0.05, 0.022], { detail: 0 }), 'glowC', 'chest', GD.crystal, 0.02);
    for (const sx of [-1, 1]) B.add(ribbon(pn.surf, Array.from({ length: 9 }, (_, i) => [0.5 + sx * (0.08 + 0.3 * i / 8), 0.6 - 0.25 * Math.sin(i / 8 * 2)]), { w: 0.01, h: 0.006 }), 'bone', tSkin, GD.barkD, 0.04);
  }
  for (const [s, S] of SIDES) { // ombros: placa dourada, cristais verdes, folhagem
    const sk = { auto: ['chest', 'clavicle_' + S, 'upperArm_' + S], soft: 0.06 };
    const c = v3(s * 0.32, 1.56, -0.02);
    B.add(blob(c, [0.17, 0.14, 0.17], { detail: 2, jit: 0.012, k: s }), 'bone', sk, bark, 0.08);
    B.add(panel(hexShape(0.12), { thick: 0.02, bend: 0.35, pos: c.clone().add(v3(s * 0.06, 0.09, 0)), q: basisQ(v3(s * 0.6, 1, 0).normalize(), v3(0, 0, 1)), bevel: 0.006 }), 'metal', sk, GD.gold, 0.04);
    for (let i = 0; i < 5; i++) { const base = c.clone().add(v3(s * (0.02 + 0.03 * i), 0.12, -0.08 + 0.04 * i)); B.add(horn(base, v3(s * (0.2 + 0.15 * i), 1, -0.2 + 0.1 * i), 0.13 + 0.07 * rand(), 0.03, { n: 5, segs: 2, jit: 0.003, k: i }), 'glowC', sk, GD.crystal, 0.03); }
    addLeaves(c.clone().add(v3(-s * 0.06, 0.08, -0.08)), 22, 0.13, sk, 0);
  }
  addLeaves(v3(0, 1.5, -0.2), 30, 0.18, tSkin, 0, v3(0, 0.6, -1)); // folhagem nas costas
  // pescoço e cabeça: máscara de madeira, olhos verdes, boca luminosa, galhada e coroa de folhas
  B.add(tube([v3(0, 1.55, -0.02), v3(0, 1.66, 0.0), v3(0, 1.76, 0.02)], [0.15, 0.13, 0.115], { n: 12, jit: 0.012, k: 3 }), 'bone', { auto: ['chest', 'neck', 'head'], soft: 0.04 }, bark, 0.07);
  const hc = v3(0, 1.83, 0.03);
  const skull = blob(hc, [0.115, 0.13, 0.12], { detail: 2, jit: 0.006, k: 7 });
  B.add(skull, 'bone', 'head', bark, 0.07);
  B.add(blob(v3(0, 1.87, 0.115), [0.1, 0.03, 0.04], { detail: 1, jit: 0.005 }), 'bone', 'head', GD.barkL, 0.05);
  B.add(blob(v3(0, 1.75, 0.08), [0.085, 0.05, 0.075], { detail: 1, jit: 0.005 }), 'bone', 'jaw', GD.bark, 0.06);
  B.add(blob(v3(0, 1.775, 0.13), [0.05, 0.008, 0.03], { detail: 1 }), 'glowC', [['head', 0.5], ['jaw', 0.5]], GD.crystal, 0);
  for (const [s] of SIDES) {
    const e = v3(s * 0.045, 1.84, 0.135);
    B.add(blob(e, [0.026, 0.014, 0.012], { detail: 1 }), 'skin', 'head', 0x0a1406, 0);
    B.add(blob(e.clone().add(v3(0, 0, 0.007)), [0.019, 0.009, 0.008], { detail: 1 }), 'eye', 'head', 0xffffff, 0);
    // galhada: tronco principal com três galhos
    const b0 = v3(s * 0.08, 1.93, 0.0), d0 = v3(s * 0.45, 1, -0.25);
    B.add(horn(b0, d0, 0.36, 0.03, { n: 6, segs: 5, bend: v3(s * 0.04, 0.02, -0.06), jit: 0.002 }), 'bone', 'head', distGrad(b0, 0.4, [[0, GD.bark], [1, GD.barkL]]), 0.05);
    for (const [t, dd, L] of [[0.3, v3(s * 0.9, 0.5, 0.2), 0.14], [0.55, v3(s * 0.2, 1, 0.4), 0.15], [0.75, v3(s * 1, 0.4, -0.5), 0.12]]) {
      const bb = b0.clone().addScaledVector(d0.clone().normalize(), 0.36 * t).add(v3(s * 0.04, 0.02, -0.06).multiplyScalar(t * t));
      B.add(horn(bb, dd, L, 0.016, { n: 5, segs: 3, bend: v3(0, 0.02, 0), jit: 0.002 }), 'bone', 'head', GD.barkL, 0.05);
      addLeaves(bb.clone().addScaledVector(dd.clone().normalize(), L * 0.9), 4, 0.03, 'head', 0);
    }
  }
  addLeaves(v3(0, 1.93, -0.02), 26, 0.1, 'head', 0, v3(0, 1, -0.3)); // coroa de folhas
  for (let i = 0; i < 16; i++) { // barba de musgo e raízes finas
    const f = (i - 7.5) / 7.5, base = v3(f * 0.07, 1.71, 0.09 - Math.abs(f) * 0.04), L = 0.1 + 0.08 * (1 - Math.abs(f)) * rand();
    B.add(tuft(base, v3(f * 0.2, -1, 0.15), L, 0.025, v3(0, 0, 1), { k: 1900 + i, flat: 0.6, droop: 0.05 }), 'fur', 'jaw', distGrad(base, L, [[0, GD.moss], [1, GD.leafD]]), 0.06);
  }
  // braços e pernas de tronco com veias douradas e mãos de raiz
  for (const [s, S] of SIDES) {
    const { arm } = giantArm(B, rig, s, S, { r: [0.15, 0.14, 0.12, 0.11, 0.1], mat: 'bone', col: bark, handCol: GD.bark, claw: GD.barkD, clawMat: 'bone', fingerR: 0.03 });
    const aSkin = { auto: ['upperArm_' + S, 'foreArm_' + S, 'hand_' + S], soft: 0.04 };
    for (let i = 0; i < 10; i++) { const u = i / 10; B.add(ribbon(arm.surf, Array.from({ length: 11 }, (_, j) => [u + 0.01 * Math.sin(j + i), 0.03 + 0.92 * j / 10]), { w: 0.016, w1: 0.008, h: 0.01 }), 'bone', aSkin, GD.barkD, 0.05); }
    B.add(cracks(arm.surf, rand, [[0.5, 0.7, 1.5, 0.3, 1], [0.0, 0.35, 1.6, 0.25, 1]], { w: 0.012, h: 0.006, su: 0.8, sv: 1.2 }), 'glowC', aSkin, 0xffffff, 0);
    { // braçadeira dourada
      const wr = rig.head('hand_' + S), el = rig.head('foreArm_' + S);
      B.add(tube([el.clone().lerp(wr, 0.55), el.clone().lerp(wr, 0.8)], [0.125, 0.115], { n: 12, jit: 0.002 }), 'metal', 'foreArm_' + S, GD.gold, 0.04);
    }
    addLeaves(rig.head('foreArm_' + S).add(v3(s * 0.05, 0.02, -0.05)), 8, 0.08, aSkin, 0);
    const { leg } = giantLeg(B, rig, s, S, { r: [0.18, 0.17, 0.15, 0.14, 0.14], mat: 'bone', col: bark, footCol: GD.bark, claw: GD.barkD, clawMat: 'bone', toes: 3 });
    const lSkin = { auto: ['thigh_' + S, 'shin_' + S, 'foot_' + S], soft: 0.04 };
    for (let i = 0; i < 10; i++) { const u = i / 10; B.add(ribbon(leg.surf, Array.from({ length: 11 }, (_, j) => [u + 0.01 * Math.sin(j * 1.7 + i), 0.03 + 0.92 * j / 10]), { w: 0.016, w1: 0.01, h: 0.01 }), 'bone', lSkin, GD.barkD, 0.05); }
    const kn = rig.head('shin_' + S); // joelheira dourada
    B.add(panel(hexShape(0.075), { thick: 0.018, bend: 0.2, pos: kn.clone().add(v3(0, 0.02, 0.13)), q: basisQ(v3(0, 0.1, 1).normalize(), v3(0, 1, 0)), bevel: 0.005 }), 'metal', 'shin_' + S, GD.gold, 0.04);
    for (let i = 0; i < 4; i++) { // raízes saindo do tornozelo
      const a = (i / 4) * TAU + 0.4, rd = v3(Math.cos(a), 0, Math.sin(a)), an = rig.head('foot_' + S).setY(0.08);
      B.add(horn(an.clone().addScaledVector(rd, 0.1), rd.clone().add(v3(0, -0.5, 0)), 0.13, 0.03, { n: 5, segs: 3, bend: v3(0, -0.02, 0), jit: 0.003, k: i }), 'bone', 'foot_' + S, GD.barkD, 0.05);
    }
  }
  // cauda de cipó com folhas
  const tb = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'], tp = smoothPath(chainPts(rig, tb), 20);
  const tSk = { auto: ['hips', ...tb], soft: 0.05 };
  B.add(tube(tp, tp.map((_, i) => lerp(0.07, 0.02, i / 20)), { n: 7, up: v3(0, 1, 0), jit: 0.004, apex1: 0.02 }), 'bone', tSk, distGrad(tp[0], 1.2, [[0, GD.bark], [1, GD.moss]]), 0.06);
  tp.forEach((p, i) => { if (i % 2 || i < 2) return; addLeaves(p, 2, 0.04, tSk, 0); });
  const built = B.build(mats, 'guardiao_fera');
  built.mats = mats; built.kind = 'biped';
  return built;
}

// =============================================================================================
// DRAGÕES — esqueleto do leão (mesmas coreografias quadrúpedes) com cauda de oito segmentos e, no
// Ocidental, asas com três ossos por lado
// =============================================================================================
/** ossos dos dragões: cauda longa (tail1..tail8) e asas opcionais */
export function dragonBones(tail, wings = false) {
  const d = bestaBeastBones().filter((b) => !/^tail\d$/.test(b.name));
  tail.slice(0, 8).forEach((p, i) => d.push({ name: 'tail' + (i + 1), parent: i ? 'tail' + i : 'hips', p, tail: i === 7 ? tail[8] : undefined }));
  if (wings) for (const [s, S] of SIDES) d.push(
    { name: 'wing1_' + S, parent: 'chest', p: [s * 0.2, 1.42, 0.28] },
    { name: 'wing2_' + S, parent: 'wing1_' + S, p: [s * 0.68, 1.92, 0.08] },
    { name: 'wing3_' + S, parent: 'wing2_' + S, p: [s * 1.05, 1.8, -0.3], tail: [s * 1.3, 1.55, -0.6] },
  );
  return d;
}

/** corpo, pescoço, cabeça, patas e cauda de dragão (paleta e proporções por cfg) */
function dragonBody(B, rig, cfg, rand) {
  const K = cfg.k || 1, P = cfg.pal;
  const scaleCol = (lo, hi) => (p) => C(lo).lerp(C(hi), 0.5 + 0.5 * Math.sin(p.x * 31 + p.z * 23 + p.y * 17));
  // ---------------- corpo ----------------
  const bp = [v3(0, 1.12, -0.95), v3(0, 1.14, -0.75), v3(0, 1.15, -0.5), v3(0, 1.16, -0.25), v3(0, 1.19, 0.05), v3(0, 1.22, 0.3), v3(0, 1.26, 0.5), v3(0, 1.31, 0.62)];
  const [bP, bR] = dense(bp, [[0.12, 0.12], [0.22, 0.22], [0.26, 0.24], [0.25, 0.23], [0.27, 0.25], [0.3, 0.27], [0.28, 0.25], [0.2, 0.19]].map(([a, b]) => [a * K, b * K]), 20);
  const body = tube(bP, bR, { n: 18, up: v3(0, 1, 0), jit: 0.008, k: 3, apex0: 0.02 });
  const bodySkin = { auto: ['tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1'], soft: 0.08 };
  B.add(body, 'armor', bodySkin, (p) => (p.y < 1.05 ? C(P.belly) : scaleCol(P.dark, P.main)(p)), 0.06);
  for (const [s, S] of SIDES) { // ombros e coxas
    B.add(blob(v3(s * 0.26 * K, 1.08, 0.4), [0.16 * K, 0.27, 0.2], { detail: 2, jit: 0.01, k: 10 + s }), 'armor', { auto: ['chest', 'fUpper_' + S], soft: 0.08 }, scaleCol(P.dark, P.main), 0.06);
    B.add(blob(v3(s * 0.25 * K, 1.04, -0.6), [0.17 * K, 0.27, 0.24], { detail: 2, jit: 0.01, k: 20 + s }), 'armor', { auto: ['hips', 'hThigh_' + S], soft: 0.08 }, scaleCol(P.dark, P.main), 0.06);
  }
  // ---------------- pescoço ----------------
  const [nP, nR] = dense([v3(0, 1.25, 0.45), v3(0, 1.4, 0.6), v3(0, 1.55, 0.72), v3(0, 1.68, 0.82), v3(0, 1.79, 0.88)], [0.25, 0.21, 0.18, 0.16, 0.15].map((r) => r * (cfg.neckK || 1)), 10);
  const neck = tube(nP, nR, { n: 14, up: v3(0, 0, 1), jit: 0.008, k: 40 });
  const neckSkin = { auto: ['chest', 'neck1', 'neck2', 'neck3', 'head'], soft: 0.06 };
  B.add(neck, 'armor', neckSkin, scaleCol(P.dark, P.main), 0.06);
  // placas do ventre e da garganta
  for (let i = 0; i < 16; i++) { const v = 0.12 + 0.82 * i / 15; B.add(ribbon(body.surf, cfg.chevron ? [[0.42, v - 0.02], [0.5, v + 0.012], [0.58, v - 0.02]] : uvLine(0.4, v, 0.6, v, 8), { w: 0.045, h: 0.012 }), cfg.chevron ? 'metal' : 'paint', bodySkin, P.plate, 0.04); }
  for (let i = 0; i < 8; i++) { const v = 0.05 + 0.85 * i / 7; B.add(ribbon(neck.surf, uvLine(-0.08, v, 0.08, v, 8), { w: 0.04, h: 0.01 }), cfg.chevron ? 'metal' : 'paint', neckSkin, P.plate, 0.04); }
  // escamas facetadas nos flancos e no dorso
  for (let i = 0; i < (cfg.scales ?? 160); i++) {
    const u = rand(), v = 0.08 + 0.86 * rand(); if (Math.abs(u - 0.5) < 0.12) continue;
    const sp = body.surf(u, v), L = 0.07 + 0.03 * rand();
    B.add(tuft(sp.p.clone().addScaledVector(sp.n, -0.004), sp.n.clone().multiplyScalar(0.2).add(v3(0, -0.15, -1)), L, 0.045, sp.n, { flat: 0.18, droop: 0.02, k: 2000 + i }), 'armor', bodySkin, rand() < 0.5 ? P.main : P.mid, 0.08);
  }
  // ---------------- cabeça de dragão: focinho longo, mandíbula entreaberta, dentes ----------------
  const hp = [v3(0, 1.85, 0.76), v3(0, 1.87, 0.9), v3(0, 1.83, 1.04), v3(0, 1.78, 1.18), v3(0, 1.75, 1.3), v3(0, 1.74, 1.37)];
  const skull = tube(hp, [[0.13, 0.14], [0.14, 0.16], [0.11, 0.13], [0.085, 0.105], [0.07, 0.09], [0.04, 0.055]], { n: 14, up: v3(0, 1, 0), jit: 0.004, k: 50, apex1: 0.01,
    offset: (p, t, i) => { const cy = hp[i].y - 0.035; if (p.y < cy && i >= 2) p.y = cy + (p.y - cy) * 0.3; },
    shape: (t, i) => 1 + (i === 1 ? 0.12 * (gauss(adiff(t, 0.9), 0, 0.35) + gauss(adiff(t, -0.9), 0, 0.35)) : 0) });
  B.add(skull, 'armor', 'head', yGradient([[1.7, P.dark], [1.86, P.main], [1.98, P.mid]]), 0.05);
  const piv = rig.head('jaw'), OPEN = 0.22, openJ = (p) => p.sub(piv).applyAxisAngle(v3(1, 0, 0), OPEN).add(piv);
  const jp = [v3(0, 1.71, 0.86), v3(0, 1.7, 1.0), v3(0, 1.69, 1.12), v3(0, 1.685, 1.24), v3(0, 1.69, 1.32)];
  const jaw = tube(jp, [[0.06, 0.1], [0.05, 0.09], [0.045, 0.075], [0.035, 0.06], [0.015, 0.03]], { n: 12, up: v3(0, 1, 0), jit: 0.003, k: 60, apex1: 0.006 });
  const jg = jaw.soup.geometry(), jpos = jg.attributes.position, tmp = v3();
  for (let i = 0; i < jpos.count; i++) { tmp.fromBufferAttribute(jpos, i); openJ(tmp); jpos.setXYZ(i, tmp.x, tmp.y, tmp.z); }
  jg.computeVertexNormals();
  B.add(jg, 'armor', 'jaw', (p) => (p.y < 1.66 ? C(P.plate) : C(P.dark)), 0.05);
  B.add(blob(v3(0, 1.7, 1.06), [0.075, 0.04, 0.2], { detail: 1 }), cfg.mouthGlow ? 'glowR' : 'skin', [['head', 0.5], ['jaw', 0.5]], cfg.mouthGlow ? 0xffffff : 0x3a0610, 0);
  for (const [s] of SIDES) for (let i = 0; i < 8; i++) { // dentes
    const z = lerp(0.98, 1.32, i / 7), fang = i === 6, ub = v3(s * lerp(0.085, 0.04, i / 7), 1.725, z);
    B.add(horn(ub, v3(s * 0.05, -1, 0.05), fang ? 0.07 : 0.03, fang ? 0.016 : 0.01, { n: 4, segs: fang ? 3 : 1 }), 'bone', 'head', P.tooth, 0.03);
    const lb = openJ(v3(s * lerp(0.075, 0.035, i / 7), 1.715, z - 0.02));
    B.add(horn(lb, v3(s * 0.05, 1, 0.1).applyAxisAngle(XN, OPEN), fang ? 0.055 : 0.025, fang ? 0.014 : 0.009, { n: 4, segs: fang ? 3 : 1 }), 'bone', 'jaw', P.tooth, 0.03);
  }
  for (const [s] of SIDES) { // olhos, narinas e arcadas
    const uS = (a) => (s > 0 ? 1 - a : a), e = skull.surf(uS(0.15), 0.3);
    const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), e.n).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), -s * 0.35));
    B.add(blob(e.p.clone().addScaledVector(e.n, -0.004), [0.042, 0.02, 0.012], { detail: 1, q }), 'skin', 'head', 0x140806, 0);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.002), [0.03, 0.013, 0.009], { detail: 1, q }), 'eye', 'head', 0xffffff, 0);
    B.add(blob(e.p.clone().addScaledVector(e.n, 0.009), [0.005, 0.011, 0.004], { detail: 1, q }), 'skin', 'head', 0x140806, 0);
    B.add(horn(e.p.clone().add(v3(s * 0.01, 0.035, -0.03)), v3(s * 0.4, 0.5, -1), 0.1, 0.03, { n: 4, segs: 2, flat: 0.5, up: v3(0, 1, 0) }), 'armor', 'head', P.main, 0.04);
    B.add(blob(v3(s * 0.03, 1.77, 1.35), [0.014, 0.01, 0.012], { detail: 1 }), 'skin', 'head', 0x0c0606, 0);
  }
  // ---------------- patas: parte de cima escamada, canela escura, quatro dedos com garras ----------------
  for (const [s, S] of SIDES) for (const fr of [true, false]) {
    const N = fr ? ['fUpper_', 'fLower_', 'fWrist_', 'fPaw_'] : ['hThigh_', 'hShin_', 'hHock_', 'hPaw_'];
    const Pj = N.map((n) => rig.head(n + S)), top = fr ? v3(s * 0.25, 1.26, 0.42) : v3(s * 0.24, 1.22, -0.62);
    const [lP, lR] = dense([top, Pj[0], Pj[1], Pj[2], Pj[3].clone().add(v3(0, 0.03, 0))], (fr ? [0.2, 0.19, 0.12, 0.09, 0.085] : [0.23, 0.22, 0.13, 0.095, 0.09]).map((r) => r * K), 14);
    const leg = tube(lP, lR, { n: 10, up: v3(0, 0, 1), jit: 0.006, k: 70 + s + (fr ? 0 : 5) });
    const skin = { auto: [fr ? 'chest' : 'hips', ...N.map((n) => n + S)], soft: 0.05 };
    B.add(leg, 'armor', skin, (p) => (p.y < 0.62 ? C(P.leg) : scaleCol(P.dark, P.main)(p)), 0.06);
    for (let i = 1; i < 6; i++) B.add(ribbon(leg.surf, uvLine(fr ? 0.5 : 0, 0.55 + i * 0.07, (fr ? 0.5 : 0) + 0.18, 0.55 + i * 0.07, 6), { w: 0.03, h: 0.01 }), 'armor', skin, P.leg, 0.05); // escudos da canela
    const pc = rig.head(N[3] + S).add(v3(0, -0.02, fr ? 0.06 : 0.07));
    B.add(blob(pc, [0.11 * K, 0.07, 0.14], { detail: 2, jit: 0.005, k: s * 3 + (fr ? 1 : 2), deform: (p) => { if (p.y < -0.05) p.y = -0.05 + (p.y + 0.05) * 0.2; } }), 'armor', N[3] + S, P.leg, 0.05);
    [-1.5, -0.5, 0.5, 1.5].forEach((o, i) => {
      const b0 = pc.clone().add(v3(o * 0.05, -0.01, 0.09 - Math.abs(o) * 0.02)), b1 = b0.clone().add(v3(o * 0.025, -0.02, 0.08));
      B.add(tube([b0, b1], [0.034, 0.028], { n: 6, apex1: 0.01, jit: 0.002, k: i }), 'armor', N[3] + S, P.leg, 0.05);
      B.add(horn(b1.clone().add(v3(0, 0.006, -0.012)), v3(o * 0.12, -0.5, 1), 0.1 - Math.abs(o) * 0.012, 0.024, { n: 5, segs: 3, bend: v3(0, -0.035, 0) }), 'bone', N[3] + S, P.claw, 0.03);
    });
    cfg.legExtra?.(s, S, fr, Pj, leg, skin);
  }
  // ---------------- cauda longa ----------------
  const tb = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6', 'tail7', 'tail8'];
  const tp = smoothPath([v3(0, 1.13, -0.82), ...chainPts(rig, tb)], 40);
  const tR = tp.map((_, i) => { const r = lerp(0.15 * K, 0.025, (i / 40) ** 0.8); return [r, r * 0.95]; });
  const tailT = tube(tp, tR, { n: 10, up: v3(0, 1, 0), jit: 0.005, k: 90, apex1: 0.02 });
  const tSkin = { auto: ['hips', ...tb], soft: 0.06 };
  B.add(tailT, 'armor', tSkin, (p) => scaleCol(P.dark, P.main)(p), 0.06);
  for (let i = 1; i < 40; i += 2) B.add(ribbon(tailT.surf, uvLine(0.42, i / 40, 0.58, i / 40, 6), { w: 0.03, h: 0.008 }), cfg.chevron ? 'metal' : 'paint', tSkin, P.plate, 0.04);
  // ---------------- crista dorsal: do alto da cabeça até a ponta da cauda ----------------
  const crest = [];
  for (let i = 0; i <= 6; i++) { const sp = neck.surf(0.5, 1 - i / 6); crest.push([sp.p, sp.n, neckSkin, lerp(0.1, 0.16, i / 6)]); }
  for (let i = 0; i <= 12; i++) { const sp = body.surf(0, 1 - i / 12); crest.push([sp.p, sp.n, bodySkin, 0.17 - 0.03 * Math.abs(i - 6) / 6]); }
  for (let i = 2; i < 40; i += 2) { const sp = tailT.surf(0, i / 40); crest.push([sp.p, sp.n, tSkin, lerp(0.14, 0.05, i / 40)]); }
  crest.forEach(([p, n, skin, L], i) => {
    const base = p.clone().addScaledVector(n, -0.015);
    B.add(tuft(base, n.clone().add(v3(0, 0.2, -0.9)), L * (cfg.crestK || 1), 0.05, XN, { segs: 3, flat: 0.3, droop: 0.02, k: 2600 + i }), 'metal', skin, distGrad(base, L, [[0, P.crest0], [1, P.crest1]]), 0.04);
  });
  return { body, neck, skull, tailT, tp, bodySkin, neckSkin, tSkin };
}

const ORI = { main: 0xc8142a, mid: 0xe0283a, dark: 0x8a0c1c, belly: 0xe8d6a8, plate: 0xf1e2c4, leg: 0x2a1612, claw: 0xf1e2c4, tooth: 0xf6f2e6, crest0: 0xb8861c, crest1: 0xffe08a, mane: 0xa00a2a, maneL: 0xff3a3a, gold: 0xe8b230, goldL: 0xffe08a };
export function buildOrientalFera(mats) {
  const rig = new Rig(dragonBones([[0, 1.12, -0.9], [0, 1.0, -1.22], [0, 0.82, -1.52], [0, 0.6, -1.8], [0.08, 0.38, -2.06], [0.3, 0.2, -2.26], [0.6, 0.12, -2.32], [0.88, 0.1, -2.18], [1.05, 0.12, -1.94]]));
  const B = new Builder(rig), rand = rng(1818);
  const D = dragonBody(B, rig, { k: 0.92, neckK: 0.88, pal: ORI, scales: 150 }, rand);
  // juba carmesim em espinhos atrás da cabeça e ao longo do pescoço
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU, rd = v3(Math.cos(a), Math.sin(a), 0), base = v3(0, 1.82, 0.78).addScaledVector(rd, 0.13);
    if (rd.y < -0.6) continue;
    const L = (0.22 + 0.08 * rand()) * (rd.y > 0 ? 1.15 : 0.85);
    B.add(tuft(base, rd.clone().multiplyScalar(0.8).add(v3(0, 0.1, -0.9)), L, 0.05, rd, { segs: 3, flat: 0.25, droop: 0.04, k: 3000 + i }), 'fur', { auto: ['head', 'neck3'], soft: 0.05 }, distGrad(base, L, [[0, ORI.mane], [0.6, ORI.main], [1, ORI.maneL]]), 0.05);
  }
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) { const sp = D.neck.surf(0.5 + s * 0.12, 1 - i / 10), L = 0.18 - i * 0.008; B.add(tuft(sp.p.clone().addScaledVector(sp.n, -0.01), sp.n.clone().add(v3(0, 0.1, -0.8)), L, 0.045, sp.n, { segs: 3, flat: 0.25, k: 3100 + i * 2 + s }), 'fur', D.neckSkin, distGrad(sp.p, L, [[0, ORI.mane], [1, ORI.maneL]]), 0.05); }
  // chifres dourados ramificados
  for (const [s] of SIDES) {
    const b0 = v3(s * 0.08, 1.95, 0.84), d0 = v3(s * 0.35, 0.7, -1);
    B.add(horn(b0, d0, 0.42, 0.03, { n: 6, segs: 6, bend: v3(0, 0.12, 0), jit: 0.0015 }), 'metal', 'head', distGrad(b0, 0.45, [[0, 0xb8861c], [1, ORI.goldL]]), 0.03);
    for (const [t, dd, L] of [[0.35, v3(s * 0.3, 1, 0.1), 0.13], [0.65, v3(s * 0.4, 1, -0.3), 0.11]]) {
      const bb = b0.clone().addScaledVector(d0.clone().normalize(), 0.42 * t).add(v3(0, 0.12 * t * t, 0));
      B.add(horn(bb, dd, L, 0.016, { n: 5, segs: 3, bend: v3(0, 0.01, -0.02) }), 'metal', 'head', ORI.gold, 0.03);
    }
    // bigodes longos que saem do focinho e ondulam para trás
    const w0 = v3(s * 0.05, 1.75, 1.3);
    const wp = smoothPath([w0, w0.clone().add(v3(s * 0.12, 0.0, -0.05)), w0.clone().add(v3(s * 0.28, -0.06, -0.2)), w0.clone().add(v3(s * 0.36, -0.02, -0.42)), w0.clone().add(v3(s * 0.42, -0.12, -0.62))], 14);
    B.add(tube(wp, wp.map((_, i) => 0.012 * (1 - i / 15)), { n: 4, up: v3(0, 1, 0), apex1: 0.004 }), 'metal', 'head', distGrad(w0, 0.8, [[0, ORI.gold], [1, ORI.goldL]]), 0.03);
  }
  for (let i = 0; i < 12; i++) { // barba
    const f = (i - 5.5) / 5.5, base = v3(f * 0.05, 1.64, 1.02 + 0.1 * (1 - Math.abs(f))), L = 0.12 + 0.06 * (1 - Math.abs(f));
    B.add(tuft(base, v3(f * 0.2, -1, -0.3), L, 0.03, v3(0, 0, 1), { k: 3200 + i, flat: 0.4 }), 'fur', 'jaw', distGrad(base, L, [[0, ORI.mane], [1, ORI.maneL]]), 0.05);
  }
  for (const [s, S] of SIDES) for (const n of ['fLower_', 'hHock_']) { // chamas carmesim nas articulações
    const c = rig.head(n + S);
    for (let k = 0; k < 4; k++) B.add(tuft(c.clone().add(v3(s * 0.04, 0.05 - k * 0.04, n[0] === 'f' ? -0.1 : 0.06)), v3(s * 0.3, -0.2, n[0] === 'f' ? -1 : 1), 0.14 - k * 0.02, 0.04, v3(s, 0, 0), { k: 3300 + k, flat: 0.3, droop: -0.05 }), 'fur', n + S, distGrad(c, 0.18, [[0, ORI.mane], [1, ORI.maneL]]), 0.05);
  }
  { // tufo na ponta da cauda
    const e = D.tp[D.tp.length - 1], d = e.clone().sub(D.tp[D.tp.length - 3]).normalize();
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, rd = v3(Math.cos(a) * 0.5, Math.sin(a) * 0.5 + 0.3, 0); B.add(tuft(e.clone(), d.clone().add(rd), 0.22, 0.045, rd.clone().normalize(), { k: 3400 + k, flat: 0.3, droop: 0.05 }), 'fur', 'tail8', distGrad(e, 0.25, [[0, ORI.mane], [1, ORI.maneL]]), 0.05); }
  }
  const built = B.build(mats, 'oriental_fera');
  built.mats = mats; built.kind = 'quad';
  return built;
}

const OCI = { main: 0x1b1917, mid: 0x29251f, dark: 0x0e0d0c, belly: 0x2a2018, plate: 0xf2b21c, leg: 0x121116, claw: 0xf2c860, tooth: 0xf6f2e6, crest0: 0x9a6a10, crest1: 0xffe08a, gold: 0xf2b21c, goldL: 0xffe08a, memb: 0x2a1c12, membL: 0x8a5a14 };
export function buildOcidentalFera(mats) {
  const rig = new Rig(dragonBones([[0, 1.14, -0.9], [0, 1.08, -1.22], [0, 1.0, -1.52], [0, 0.98, -1.8], [0, 1.04, -2.06], [0, 1.18, -2.28], [0, 1.4, -2.38], [0, 1.6, -2.3], [0, 1.72, -2.12]], true));
  const B = new Builder(rig), rand = rng(1919);
  const D = dragonBody(B, rig, { k: 1.08, neckK: 1, pal: OCI, chevron: true, mouthGlow: true, crestK: 1.25, scales: 170 }, rand);
  // chifres dourados que varrem para trás + chifres menores nas bochechas
  for (const [s] of SIDES) {
    const b0 = v3(s * 0.09, 1.94, 0.82);
    const hp = smoothPath([b0, b0.clone().add(v3(s * 0.08, 0.08, -0.12)), b0.clone().add(v3(s * 0.12, 0.12, -0.3)), b0.clone().add(v3(s * 0.12, 0.08, -0.48)), b0.clone().add(v3(s * 0.1, 0.14, -0.6))], 16);
    B.add(tube(hp, hp.map((_, i) => { const r = lerp(0.045, 0.006, (i / 16) ** 0.8); return [r, r]; }), { n: 7, up: v3(0, 1, 0), apex1: 0.008, jit: 0.0015 }), 'metal', 'head', distGrad(b0, 0.62, [[0, OCI.crest0], [0.3, OCI.gold], [1, OCI.goldL]]), 0.03);
    for (let k = 0; k < 3; k++) { const b = v3(s * (0.1 + k * 0.012), 1.8 - k * 0.03, 0.9 - k * 0.07); B.add(horn(b, v3(s * 0.6, 0.1, -1), 0.12 - k * 0.025, 0.02, { n: 5, segs: 3, bend: v3(0, 0.02, 0) }), 'metal', 'head', OCI.gold, 0.03); }
  }
  // asas de morcego: braço, três dedos e membrana negra com veios dourados (os dois lados)
  for (const [s, S] of SIDES) {
    const w1 = rig.head('wing1_' + S), w2 = rig.head('wing2_' + S), w3 = rig.head('wing3_' + S);
    const tips = [v3(s * 1.6, 1.3, -0.8), v3(s * 1.36, 1.0, -0.98), v3(s * 0.98, 0.98, -1.0)];
    const flank = [v3(s * 0.25, 1.32, -0.62), v3(s * 0.27, 1.36, -0.1)];
    const wSkin = { auto: ['chest', 'spine2', 'wing1_' + S, 'wing2_' + S, 'wing3_' + S], soft: 0.08 };
    const arm = smoothPath([w1, w1.clone().lerp(w2, 0.5).add(v3(0, 0.03, 0)), w2, w2.clone().lerp(w3, 0.5).add(v3(0, 0.02, 0)), w3], 12);
    B.add(tube(arm, arm.map((_, i) => lerp(0.075, 0.035, i / 12)), { n: 8, jit: 0.004, k: 4000 + s }), 'armor', { auto: ['chest', 'wing1_' + S, 'wing2_' + S, 'wing3_' + S], soft: 0.04 }, OCI.main, 0.05);
    B.add(horn(w2.clone(), v3(s * 0.2, 1, 0.3), 0.14, 0.03, { n: 5, segs: 3, bend: v3(0, 0, 0.03) }), 'metal', 'wing2_' + S, OCI.gold, 0.03); // garra do cotovelo
    B.add(horn(w3.clone(), v3(s * 0.3, 0.6, 0.6), 0.1, 0.022, { n: 5, segs: 3 }), 'metal', 'wing3_' + S, OCI.gold, 0.03); // polegar
    tips.forEach((tp, i) => { const fp = smoothPath([w3, w3.clone().lerp(tp, 0.5).add(v3(0, 0.04, 0)), tp], 8); B.add(tube(fp, fp.map((_, j) => lerp(0.03, 0.01, j / 8)), { n: 6, apex1: 0.01, jit: 0.002 }), 'armor', 'wing3_' + S, OCI.main, 0.05); });
    // membrana: leques entre dedos com borda de fuga recortada (duas faces)
    const S2 = new Soup();
    const ctr = w3.clone().lerp(flank[0], 0.35);
    const fan = (a, b, bow) => { // tri-fan entre dois pontos de borda, bordo recortado para dentro
      const N = 6, pts = Array.from({ length: N + 1 }, (_, j) => { const t = j / N; return a.clone().lerp(b, t).lerp(ctr, bow * Math.sin(Math.PI * t)); });
      for (let j = 0; j < N; j++) { S2.tri(w3, pts[j], pts[j + 1], w3.clone().add(v3(0, -1, 0))); S2.tri(w3, pts[j + 1], pts[j], w3.clone().add(v3(0, 1, 0))); }
      return pts;
    };
    fan(tips[0], tips[1], 0.18); fan(tips[1], tips[2], 0.2); fan(tips[2], flank[0], 0.12);
    { // trecho do braço ao flanco (frente da asa)
      const quads = [[w1, w2, w3, flank[1]], [w3, flank[1], flank[0], flank[0]]];
      for (const [a, b, c, d] of quads) { S2.quad(a, b, c, d, a.clone().add(v3(0, -1, 0))); S2.quad(a, b, c, d, a.clone().add(v3(0, 1, 0))); }
      S2.tri(w2, w3, tips[0], w2.clone().add(v3(0, -1, 0))); S2.tri(w2, w3, tips[0], w2.clone().add(v3(0, 1, 0)));
    }
    B.add(S2.geometry(), 'paint', wSkin, (p) => C(OCI.memb).lerp(C(OCI.membL), smooth(0.2, 1.4, Math.abs(p.x)) * 0.8), 0.04);
    tips.forEach((tp, i) => { const fp = [w3.clone().lerp(tp, 0.05), w3.clone().lerp(tp, 0.95)]; for (const off of [0.012, -0.012]) { const vp = smoothPath([fp[0], fp[0].clone().lerp(fp[1], 0.5).add(v3(0, off, 0)), fp[1]], 6); B.add(tube(vp, [0.008], { n: 4 }), 'metal', 'wing3_' + S, OCI.gold, 0.03); } });
  }
  { // ferrão em pá dourado na ponta da cauda
    const e = D.tp[D.tp.length - 1], d = e.clone().sub(D.tp[D.tp.length - 3]).normalize();
    B.add(panel([[0, 0.2], [0.09, 0.05], [0.04, -0.04], [0, 0.0], [-0.04, -0.04], [-0.09, 0.05]], { thick: 0.02, pos: e.clone().addScaledVector(d, 0.02), q: basisQ(v3(1, 0, 0), d), bevel: 0.005 }), 'metal', 'tail8', OCI.gold, 0.03);
  }
  const built = B.build(mats, 'ocidental_fera');
  built.mats = mats; built.kind = 'quad';
  return built;
}
