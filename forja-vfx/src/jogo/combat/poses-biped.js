// Coreografias das formas bípedes (humana e híbrida) em ticks de 60 Hz, a partir das poses-chave do
// guia V5.1. Pernas por IK de dois ossos (pés plantados não deslizam; joelhos dobram no sentido certo):
// as chaves usam pseudo-ossos ik_L/ik_R = [Δz, Δy, inclinação do pé] relativos ao pé em repouso.
import { keyed, mix, env, TAU, hand, arm, bipedBase, gait, SIDES } from '../characters/anim.js';
import { smooth, clamp, lerp } from '../characters/kit.js';
import { MOVES } from './moves.js';

const legs = (lz, ly, lp, rz, ry, rp, hy = 0, hz = 0) => ({ ik_L: [lz, ly, lp], ik_R: [rz, ry, rp], '@hips': [0, hy, hz] });
const ease3 = (x) => 1 - (1 - x) ** 3;

/** dimensões da perna a partir da pose de repouso (posições locais dos ossos) */
export function bipedDims(rest) {
  const hips = rest.get('hips'), th = rest.get('thigh_L'), sh = rest.get('shin_L'), ft = rest.get('foot_L');
  const hipY = hips.y + th.y, hipZ = hips.z + th.z;
  return { hipY, hipZ, L1: sh.length(), L2: ft.length(), footZ: hipZ + sh.z + ft.z, ankleY: hipY + sh.y + ft.y };
}
function legIK(dz, dy, L1, L2) {
  const d = clamp(Math.hypot(dz, dy), 0.08, L1 + L2 - 1e-4);
  const base = Math.atan2(-dz, -dy);
  const alpha = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const knee = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
  return [base - alpha, knee];
}
/** converte ik_L/ik_R em rotações de coxa, canela e pé (mantendo giros laterais já somados) */
export function solveBipedLegs(P, D) {
  const hp = P.p.hips || [0, 0, 0], pitch = (P.r.hips || [0, 0, 0])[0];
  for (const [, S] of SIDES) {
    const ik = P.r['ik_' + S]; if (!ik) continue;
    delete P.r['ik_' + S];
    const [th, kn] = legIK(D.footZ + ik[0] - (D.hipZ + hp[2]), D.ankleY + ik[1] - (D.hipY + hp[1]), D.L1, D.L2);
    (P.r['thigh_' + S] ||= [0, 0, 0])[0] = th - pitch;
    (P.r['shin_' + S] ||= [0, 0, 0])[0] = kn;
    (P.r['foot_' + S] ||= [0, 0, 0])[0] = ik[2] - th - kn;
  }
}

/**
 * opts.alt: conjunto de golpes físicos que usam a variante da outra forma (ex.: Besta humana com a rasteira
 * da híbrida); opts.extend(kit): acrescenta/substitui coreografias com as mesmas poses-base da forma.
 */
export function bipedAnims(rest, form, opts = {}) {
  const hyb = form === 'hibrido';
  const hv = (k) => (opts.alt && opts.alt.has(k) ? !hyb : hyb);
  const MV = MOVES[form].byKey;
  // ---------------------------------------------------------------- base: postura, guarda, mãos
  const ST = hyb
    ? mix(legs(0.22, 0, 0, -0.27, 0, 0.18, -0.12, -0.03), { hips: [0.05, -0.22, 0], spine: [0.1, 0.06, 0], chest: [0.06, 0.05, 0], neck: [-0.04, 0.04, 0], head: [-0.1, 0.08, 0], thigh_L: [0, 0, 0.09], thigh_R: [0, 0, -0.1] })
    : mix(legs(0.16, 0, 0, -0.2, 0, 0.14, -0.06, 0), { hips: [0.02, -0.28, 0], spine: [0.03, 0.08, 0], chest: [0.02, 0.06, 0], neck: [0, 0.05, 0], head: [0.02, 0.1, 0], thigh_L: [0, 0, 0.05], thigh_R: [0, 0, -0.06] });
  const GA = hyb ? mix(arm('L', 1, -0.5, -0.32, -2.15), arm('R', -1, -0.38, -0.3, -2.3)) : mix(arm('L', 1, -0.75, -0.15, -1.85), arm('R', -1, -0.5, -0.12, -2.1));
  const G = mix(ST, GA);
  const CR = mix(legs(0.18, 0, 0, -0.18, 0, 0.3, hyb ? -0.42 : -0.38, -0.04), { hips: [0.1, -0.2, 0], spine: [0.22, 0.05, 0], chest: [0.1, 0, 0], head: [-0.25, 0.08, 0], thigh_L: [0, 0, 0.12], thigh_R: [0, 0, -0.12] });
  const CG = mix(CR, GA);
  const fists = (P, k = 1) => { for (const [s, S] of SIDES) hyb ? hand(P, S, s, 0.55 * k, 1) : hand(P, S, s, k, 0); };
  const open = (P, k = 0.25) => { for (const [s, S] of SIDES) hand(P, S, s, k, hyb ? 1.1 : 0); };
  const life = (P, c, amt = 0.5) => bipedBase(P, c.time, hyb, amt);
  const A = {};
  /** registra animação: ticks, laço e função (t em ticks, P pose, c contexto) */
  const def = (name, ticks, fn, loop = false) => { A[name] = { name, ticks, loop, fn }; };
  const act = (key) => { const m = MV[key]; return { m, p: m.ph[0], a: m.ph[0] + m.ph[1], T: m.total }; };

  // ---------------------------------------------------------------- locomoção
  def('idle', hyb ? 96 : 120, (t, P, c) => {
    const n = hyb ? 96 : 120, ph = (t / n) * TAU, br = Math.sin(ph);
    life(P, c, 0.6);
    keyed(P, 0, [[0, G]]);
    P.rot('chest', -0.035 * br, 0, 0); P.rot('spine', 0.015 * br, 0, 0); // inspiração (30) eleva tórax, expiração (90)
    for (const [s, S] of SIDES) { P.rot(`clavicle_${S}`, 0, 0, s * 0.04 * br); P.rot(`upperArm_${S}`, 0.03 * br, 0, 0); }
    P.pos('hips', 0.012 * Math.sin(ph * 2 + 1), -0.006 * br, (hyb ? 0.012 : 0.008) * Math.sin(ph)); // peso migra (60)
    P.rot('head', 0.02 * Math.sin(ph + 1), 0.05 * Math.sin(ph), 0);
    if (hyb) P.rot('jaw', 0.05 + 0.04 * Math.max(0, Math.sin(ph * 2)), 0, 0);
    fists(P);
  }, true);
  const walkO = hyb
    ? { A: 0.4, bias: 0.04, knee: 0.95, kneeBase: 0.22, kneeLand: 0.12, drop: 0.25, push: 0.6, out: 0.05, armA: 0.22, armF: 0.35, armOut: 0.06, elbow: 1.9, elbowSwing: 0.2, sway: 0.9, bob: 0.016, bobBase: -0.1, lean: 0.12, twist: 0.6 }
    : { A: 0.42, bias: 0.02, knee: 0.95, kneeBase: 0.1, kneeLand: 0.12, drop: 0.25, push: 0.6, out: 0.02, armA: 0.36, armF: 0.1, armOut: 0.1, elbow: 0.45, elbowSwing: 0.5, sway: 1, bob: 0.018, bobBase: -0.03, lean: 0.05, twist: 1 };
  def('walk', hyb ? 42 : 48, (t, P, c) => { life(P, c, 0.4); gait(P, (t / (hyb ? 42 : 48)) * TAU, walkO); fists(P); }, true);
  def('back', 32, (t, P, c) => { // recuar: peso à frente, pé traseiro recua, guarda erguida
    life(P, c, 0.4); gait(P, -(t / 32) * TAU, { ...walkO, A: 0.3, lean: -0.02, armA: 0.05, armF: 0.55, elbow: 1.9, twist: 0.4 }); fists(P);
  }, true);
  const runO = { A: 0.78, bias: 0.18, knee: 1.75, kneeBase: 0.3, kneeLand: 0.25, drop: 0.35, push: 1, out: 0.03, armA: 0.62, armF: 0.2, armOut: 0.14, elbow: 1.35, elbowSwing: 0.2, sway: 0.6, bob: -0.038, bobBase: -0.06, lean: hyb ? 0.45 : 0.36, twist: 1.25 };
  def('run', hyb ? 26 : 30, (t, P, c) => { life(P, c, 0.3); gait(P, (t / (hyb ? 26 : 30)) * TAU, runO); fists(P); }, true);
  def('sprint', hyb ? 16 : 18, (t, P, c) => { // arrancada: centro baixo, tronco 20–30°, pé traseiro impulsiona
    const n = hyb ? 16 : 18;
    const PUSH = mix(legs(0.42, 0.22, -0.3, -0.42, 0.05, 0.9, -0.08, 0.1), { spine: [0.45, 0, 0], chest: [0.1, 0, 0], head: [-0.4, 0, 0] }, arm('L', 1, -1.0, 0.1, -1.5), arm('R', -1, 0.5, 0.1, -1.3));
    xfade(P, c, smooth(n * 0.45, n * 0.85, t),
      (Q) => keyed(Q, t, [[0, G], [n * 0.28, mix(legs(0.2, 0, 0, -0.3, 0, 0.4, -0.2, 0.04), { spine: [0.42, 0, 0], chest: [0.12, 0, 0], head: [-0.38, 0, 0] }, arm('L', 1, 0.35, 0.1, -1.4), arm('R', -1, -1.1, 0.1, -1.6))], [n * 0.55, PUSH]]),
      (Q) => gait(Q, Math.max(0, (t / n - 0.55) / 0.45) * Math.PI, runO));
    life(P, c, 0.3); fists(P);
  });
  def('brake', 24, (t, P, c) => { // freada/giro: pé anterior apoia, joelhos amortecem, quadril recua, guarda
    life(P, c, 0.3);
    keyed(P, t, [[0, mix(legs(0.45, 0.04, -0.3, -0.35, 0.1, 0.6, -0.08, 0.02), { spine: [0.25, 0, 0], head: [-0.2, 0, 0] }, arm('L', 1, -0.6, 0.2, -1.2), arm('R', -1, 0.2, 0.2, -1.2))],
      [6, mix(legs(0.42, 0, 0, -0.3, 0, 0.3, -0.24, -0.1), { spine: [-0.12, 0, 0], chest: [-0.06, 0, 0], head: [0.05, 0, 0] }, arm('L', 1, -0.9, 0.35, -1.0), arm('R', -1, -0.4, 0.35, -1.1))],
      [12, mix(legs(0.25, 0, 0, -0.22, 0, 0.2, -0.12, -0.02), { hips: [0, -0.25, 0] }, GA)], [23, G]], ease3);
    fists(P);
  });
  // salto: 0 agacha, 5 estende, decolagem (8 / 7), recolhe joelhos, postura aérea
  const TO = hyb ? 7 : 8, JT = hyb ? 26 : 24;
  const AIR = mix(legs(0.18, 0.42, 0.25, -0.05, 0.3, 0.35, 0.02, 0), { spine: [0.08, 0, 0], head: [-0.06, 0, 0] }, arm('L', 1, -0.9, 0.35, -1.5), arm('R', -1, -0.6, 0.35, -1.7));
  def('jump', JT, (t, P, c) => {
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [TO - 3, mix(CR, arm('L', 1, 0.4, 0.15, -0.6), arm('R', -1, 0.4, 0.15, -0.6))], [TO, mix(legs(0.05, 0.02, 0.6, -0.05, 0.02, 0.6, 0.06, 0), { spine: [-0.06, 0, 0], head: [-0.1, 0, 0] }, arm('L', 1, -2.2, 0.3, -0.4), arm('R', -1, -2.0, 0.3, -0.4))],
      [TO + 8, mix(legs(0.22, 0.55, 0.2, 0.05, 0.5, 0.3, 0.04, 0), { spine: [0.12, 0, 0] }, arm('L', 1, -1.2, 0.4, -1.3), arm('R', -1, -1.0, 0.4, -1.4))], [JT - 1, AIR]]);
    fists(P);
  });
  def('fall', 40, (t, P, c) => { life(P, c, 0.3); keyed(P, 0, [[0, AIR]]); const w = Math.sin((t / 40) * TAU); P.rot('upperArm_L', 0.06 * w, 0, 0.05 * w); P.rot('upperArm_R', -0.06 * w, 0, -0.05 * w); fists(P); }, true);
  def('land', hyb ? 20 : 18, (t, P, c) => { // 0 prepara pernas, 5 contato, 9 compressão, guarda
    const n = hyb ? 20 : 18; life(P, c, 0.3);
    keyed(P, t, [[0, mix(legs(0.12, 0.12, 0.2, -0.12, 0.1, 0.2, 0.04, 0), arm('L', 1, -1.0, 0.4, -1.2), arm('R', -1, -0.8, 0.4, -1.3))], [5, mix(legs(0.15, 0, 0, -0.15, 0, 0.1, -0.02, 0), arm('L', 1, -0.9, 0.4, -1.2), arm('R', -1, -0.7, 0.4, -1.3))], [9, mix(legs(0.16, 0, 0, -0.18, 0, 0.2, -0.3, -0.03), { spine: [0.25, 0, 0], head: [-0.2, 0, 0] }, arm('L', 1, -0.7, 0.3, -1.4), arm('R', -1, -0.5, 0.3, -1.5))], [n - 1, G]], ease3);
    fists(P);
  });
  def('crouch', hyb ? 18 : 16, (t, P, c) => { life(P, c, 0.3); keyed(P, t, [[0, G], [hyb ? 9 : 10, mix(CR, GA, { spine: [0.06, 0, 0] })], [hyb ? 17 : 15, CG]], ease3); fists(P); });
  def('crouchIdle', 90, (t, P, c) => { life(P, c, 0.4); keyed(P, 0, [[0, CG]]); P.rot('chest', -0.025 * Math.sin((t / 90) * TAU), 0, 0); fists(P); }, true);
  def('rise', hyb ? 18 : 16, (t, P, c) => { life(P, c, 0.3); keyed(P, t, [[0, CG], [hyb ? 17 : 15, G]], ease3); fists(P); });
  // ---------------------------------------------------------------- defesa e reações
  const GH = mix(ST, legs(0, 0, 0, 0, 0, 0, -0.04, -0.02), arm('L', 1, -1.25, -0.55, -1.65), arm('R', -1, -1.1, -0.5, -1.75), { spine: [0.1, 0, 0], head: [0.12, 0, 0] });
  const GL = mix(CR, arm('L', 1, -0.85, -0.5, -1.6), arm('R', -1, -0.7, -0.45, -1.7), { spine: [0.12, 0, 0] });
  def('guardHigh', 60, (t, P, c) => { life(P, c, 0.3); keyed(P, 0, [[0, GH]]); P.rot('chest', 0.012 * Math.sin(t * 0.2), 0, 0); fists(P); }, true);
  def('guardLow', 60, (t, P, c) => { life(P, c, 0.3); keyed(P, 0, [[0, GL]]); fists(P); }, true);
  def('blockHit', 12, (t, P, c) => { life(P, c, 0.2); const k = env(t, 0, 12, 4); keyed(P, 0, [[0, c.low ? GL : GH]]); P.pos('hips', 0, -0.02 * k, -0.06 * k); P.rot('chest', -0.12 * k, 0, 0); P.rot('head', -0.1 * k, 0, 0); fists(P); });
  def('parry', 14, (t, P, c) => { // aparada: antebraço desvia para fora no instante do contato
    life(P, c, 0.2);
    keyed(P, t, [[0, GH], [3, mix(ST, arm('L', 1, -1.6, 0.55, -1.2, -0.4), arm('R', -1, -0.6, -0.1, -2.0), { chest: [0, 0.25, 0] })], [13, G]], ease3);
    fists(P);
  });
  def('guardBreak', 50, (t, P, c) => {
    life(P, c, 0.3);
    keyed(P, t, [[0, GH], [6, mix(legs(0.1, 0, 0, -0.35, 0, 0.3, -0.05, -0.1), arm('L', 1, -0.3, 1.1, -0.4), arm('R', -1, -0.4, 1.0, -0.5), { spine: [-0.3, 0, 0], chest: [-0.2, 0, 0], head: [-0.35, 0, 0] })], [30, mix(CR, { spine: [0.4, 0, 0], head: [0.2, 0, 0] }, arm('L', 1, 0.1, 0.2, -0.3), arm('R', -1, 0.1, 0.2, -0.3))], [49, G]]);
    open(P, 0.4);
  });
  def('hitLight', 16, (t, P, c) => { // 0 contato, 3 região atingida recua, 8 compensa base, 15 guarda
    life(P, c, 0.3);
    const up = c.high !== false;
    keyed(P, t, [[0, G], [3, mix(G, legs(0, 0, 0, -0.05, 0, 0, -0.03, -0.05), up ? { neck: [-0.15, 0, 0], head: [-0.28, 0.2, 0.1], chest: [-0.12, 0.1, 0] } : { spine: [0.25, 0, 0], chest: [0.1, 0, 0], head: [0.1, 0, 0] })], [8, mix(G, legs(0, 0, 0, 0, 0, 0, -0.05, -0.02))], [15, G]], ease3);
    fists(P); if (hyb) P.rot('jaw', 0.25 * env(t, 0, 10, 3), 0, 0);
  });
  def('hitHeavy', 30, (t, P, c) => { // 0 contato, 5 tronco desvia, 12 passos de compensação, 22 recupera eixo, 29 guarda
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [5, mix(legs(0.2, 0, 0, -0.3, 0, 0.3, -0.06, -0.1), arm('L', 1, 0.2, 0.5, -0.8), arm('R', -1, 0.1, 0.5, -0.9), { spine: [-0.28, 0.15, 0.06], chest: [-0.25, 0.15, 0.05], neck: [-0.15, 0, 0], head: [-0.4, 0.3, 0.1], jaw: [0.3, 0, 0] })],
      [12, mix(legs(0.1, 0.1, 0, -0.35, 0, 0.2, -0.12, -0.08), GA, { spine: [0.12, 0, 0] })], [17, mix(legs(0.12, 0, 0, -0.32, 0, 0.2, -0.1, -0.05), GA)], [22, mix(G, { spine: [0.05, 0, 0] })], [29, G]], ease3);
    t < 10 ? open(P, 0.5) : fists(P);
  });
  const LIE = { root: [-1.42, 0, 0], '@root': [0, 0.16, 0.05], spine: [0.05, 0, 0], ...legs(0.35, 0.18, 0.4, 0.2, 0.05, 0.6, -0.05, 0), head: [0.25, 0.3, 0] };
  def('knockdown', 72, (t, P, c) => { // 0 desequilíbrio, 12 piso, 30 repouso, 42 apoio de mão/joelho, 58 ergue tronco, 71 guarda
    life(P, c, 0.2);
    keyed(P, t, [[0, mix(G, { spine: [-0.3, 0, 0], head: [-0.4, 0, 0] })],
      [6, mix(legs(0.3, 0.2, 0, -0.1, 0, 0.2, -0.3, -0.12), arm('L', 1, -1.4, 0.7, -0.4), arm('R', -1, -1.2, 0.8, -0.4), { root: [-0.5, 0, 0], '@root': [0, 0.03, 0], spine: [-0.15, 0, 0], head: [0.2, 0, 0] })],
      [12, mix(LIE, arm('L', 1, -0.5, 0.9, -0.3), arm('R', -1, -0.4, 1.0, -0.3), { root: [0.08, 0, 0] })], [30, mix(LIE, arm('L', 1, -0.3, 0.8, -0.3), arm('R', -1, -0.3, 0.9, -0.3))],
      [42, mix(legs(0.3, 0, 0, -0.55, 0.0, 1.0, -0.62, -0.12), { root: [-0.15, 0, 0], spine: [0.75, 0, 0], chest: [0.2, 0, 0], head: [-0.3, 0, 0] }, arm('L', 1, -0.3, 0.3, -0.4), arm('R', -1, -0.9, 0.2, -0.3))],
      [58, mix(legs(0.24, 0, 0, -0.32, 0, 0.5, -0.32, -0.06), { spine: [0.35, 0, 0], head: [-0.2, 0, 0] }, GA)], [71, G]]);
    t > 40 ? fists(P) : open(P, 0.3);
  });
  def('launched', 24, (t, P, c) => {
    life(P, c, 0.3);
    keyed(P, 0, [[0, mix(legs(0.3, 0.3, 0.3, 0.1, 0.25, 0.4, 0.05, 0), arm('L', 1, -1.6, 0.9, -0.5), arm('R', -1, -1.3, 1.0, -0.4), { root: [-0.45, 0, 0], spine: [-0.25, 0, 0], head: [-0.35, 0, 0], jaw: [0.25, 0, 0] })]]);
    const w = Math.sin((t / 24) * TAU); P.rot('upperArm_L', 0.15 * w, 0, 0); P.rot('upperArm_R', -0.15 * w, 0, 0);
    open(P, 0.4);
  }, true);
  def('ko', 120, (t, P, c) => { // perda de apoio e queda controlada
    life(P, c, 1 - smooth(0, 40, t));
    const KN = mix(legs(0.18, 0.0, 0, -0.42, 0.0, 1.1, -0.5, -0.05), { spine: [0.35, 0, 0], head: [0.45, 0, 0] }, arm('L', 1, -0.2, 0.2, -0.3), arm('R', -1, -0.2, 0.2, -0.3));
    keyed(P, t, [[0, mix(G, { spine: [-0.3, 0, 0], head: [-0.5, 0, 0], jaw: [0.4, 0, 0] })], [20, KN], [38, KN],
      [62, mix(arm('L', 1, -2.3, 0.7, -0.3), arm('R', -1, -2.2, 0.8, -0.3), { root: [1.42, 0, 0], '@root': [0, 0.15, 0.4], ...legs(-0.05, 0.12, 0.5, -0.25, 0.1, 0.6, -0.04, 0), head: [-0.2, 0.9, 0] })], [119, mix(arm('L', 1, -2.3, 0.7, -0.3), arm('R', -1, -2.2, 0.8, -0.3), { root: [1.42, 0, 0], '@root': [0, 0.15, 0.4], ...legs(-0.05, 0.12, 0.5, -0.25, 0.1, 0.6, -0.04, 0), head: [-0.2, 0.95, 0] })]]);
    open(P, lerp(1, 0.3, smooth(10, 60, t)));
  });
  def('victory', 120, (t, P, c) => { // punhos relaxados e pisão simbólico
    life(P, c, 0.6);
    const R = mix(legs(0.12, 0, 0, -0.12, 0, 0, -0.02, 0), arm('L', 1, 0, 0.1, -0.25), arm('R', -1, 0, 0.1, -0.25), { hips: [0, -0.1, 0], chest: [-0.06, 0, 0], head: [-0.1, 0.15, 0] });
    keyed(P, t, [[0, G], [22, R], [40, mix(R, legs(0, 0, 0, 0.18, 0.42, 0.3, 0, 0), { spine: [0.1, 0, 0] })], [52, mix(R, legs(0, 0, 0, 0.3, 0, 0, -0.08, 0), { spine: [0.18, 0, 0] })], [70, R],
      [90, mix(R, hyb ? arm('R', -1, -2.6, 0.4, -0.3) : arm('R', -1, -2.4, 0.2, -0.6), { head: [-0.25, 0, 0], jaw: [hyb ? 0.5 : 0.1, 0, 0] })], [119, mix(R, hyb ? arm('R', -1, -2.6, 0.4, -0.3) : arm('R', -1, -2.4, 0.2, -0.6), { head: [-0.2, 0, 0] })]]);
    for (const [s, S] of SIDES) hand(P, S, s, t < 80 ? 0.35 : (S === 'R' ? 1 : 0.35), hyb ? 1 : 0);
  });
  def('swim', 48, (t, P, c) => { // braçadas e pernadas alternadas, cabeça fora d'água
    const ph = (t / 48) * TAU;
    keyed(P, 0, [[0, { root: [1.15, 0, 0], '@root': [0, 0.55, -0.8], head: [-0.95, 0, 0], neck: [-0.35, 0, 0], spine: [-0.1, 0, 0] }]]);
    for (const [s, S] of SIDES) {
      const p = ph + (s > 0 ? 0 : Math.PI);
      P.rot(`upperArm_${S}`, -1.6 - 1.4 * Math.sin(p), 0, s * (0.5 + 0.4 * Math.cos(p)));
      P.rot(`foreArm_${S}`, -0.5 - 0.6 * Math.max(0, Math.cos(p)), 0, 0);
      P.rot(`thigh_${S}`, 0.25 * Math.sin(p * 2), 0, s * 0.08); P.rot(`shin_${S}`, 0.35 + 0.3 * Math.max(0, Math.sin(p * 2 + 1)), 0, 0); P.rot(`foot_${S}`, 0.6, 0, 0);
    }
    P.rot('spine', 0, 0.12 * Math.sin(ph), 0.05 * Math.sin(ph));
    open(P, 0.15);
  }, true);
  // dash: início, deslocamento e freada; tronco inclina e a sola impulsiona
  const dashPose = (lean, hy, L, R, arms2) => mix(legs(...L, ...R, hy, 0), { spine: [lean, 0, 0], chest: [lean * 0.3, 0, 0], head: [-lean * 0.8, 0, 0] }, arms2);
  const DA = mix(arm('L', 1, -0.6, 0.2, -1.7), arm('R', -1, 0.3, 0.2, -1.4));
  def('dash_f', 20, (t, P, c) => { life(P, c, 0.2); keyed(P, t, [[0, G], [3, dashPose(0.45, -0.14, [0.1, 0, 0], [-0.4, 0.05, 0.8], DA)], [8, dashPose(0.5, -0.1, [0.35, 0.18, -0.2], [-0.45, 0.25, 0.9], DA)], [14, dashPose(0.25, -0.18, [0.4, 0, 0], [-0.3, 0, 0.4], GA)], [19, G]], ease3); fists(P); });
  A.dash_n = { ...A.dash_f, name: 'dash_n' };
  def('dash_b', 20, (t, P, c) => { life(P, c, 0.2); keyed(P, t, [[0, G], [3, dashPose(-0.15, -0.12, [0.25, 0.1, -0.1], [-0.15, 0, 0.3], GA)], [9, dashPose(-0.25, 0.02, [0.3, 0.25, -0.2], [-0.1, 0.15, 0.2], GA)], [15, dashPose(0.05, -0.16, [0.25, 0, 0], [-0.32, 0, 0.3], GA)], [19, G]], ease3); fists(P); });
  def('dash_u', 19, (t, P, c) => { life(P, c, 0.2); keyed(P, t, [[0, G], [3, dashPose(0.2, -0.2, [0.1, 0, 0.2], [-0.1, 0, 0.4], GA)], [8, mix(AIR, { spine: [0.3, 0, 0] })], [18, AIR]], ease3); fists(P); });
  def('dash_d', 19, (t, P, c) => {
    life(P, c, 0.2);
    if (c.air) keyed(P, t, [[0, AIR], [4, mix(legs(0.1, 0.1, 0.4, 0.05, 0.05, 0.4, 0, 0), { spine: [0.35, 0, 0], head: [-0.3, 0, 0] }, arm('L', 1, -2.4, 0.4, -0.3), arm('R', -1, -2.3, 0.4, -0.3))], [18, legs(0.1, 0.05, 0.3, -0.1, 0.05, 0.3, 0, 0)]], ease3);
    else keyed(P, t, [[0, G], [3, mix(CR, { spine: [0.35, 0, 0] }, DA)], [10, mix(legs(0.5, 0, -0.3, -0.35, 0, 0.6, -0.42, 0.05), { spine: [0.4, 0, 0], head: [-0.35, 0, 0] }, DA)], [18, CG]], ease3);
    fists(P);
  });

  // ---------------------------------------------------------------- golpes físicos
  const lean = (x, y = 0) => ({ spine: [x * 0.6, y * 0.5, 0], chest: [x * 0.4, y * 0.5, 0] });
  const jab = mix(arm('L', 1, -1.52, -0.18, -0.1), arm('R', -1, -0.5, -0.12, -2.1), { chest: [0.02, -0.28, 0], spine: [0, -0.1, 0], head: [0, 0.3, 0] });
  const cross = mix(arm('R', -1, -1.55, -0.2, -0.08), arm('L', 1, -0.7, -0.15, -2.0), { hips: [0, 0.32, 0], chest: [0.04, 0.42, 0], spine: [0.04, 0.16, 0], head: [0, -0.55, 0] });
  const hookL = mix(arm('L', 1, 0, 1.35, -1.6, -0.75), arm('R', -1, -0.55, -0.12, -2.1), { chest: [0.05, 0.42, 0], spine: [0.04, 0.18, 0], hips: [0, 0.15, 0], head: [0, -0.4, 0] });
  const hookPrep = mix(arm('L', 1, -0.2, 1.15, -1.7, 0.2), arm('R', -1, -0.55, -0.12, -2.1), { chest: [0, -0.35, 0], spine: [0, -0.12, 0], head: [0, 0.35, 0] });
  const upper = (S, s) => mix(arm(S, s, -1.25, -0.05, -1.95), { chest: [-0.15, s > 0 ? -0.3 : 0.3, 0], spine: [-0.08, s > 0 ? -0.12 : 0.12, 0], head: [-0.12, 0, 0] });
  const upperPrep = (S, s) => mix(arm(S, s, -0.3, 0.1, -1.6), { chest: [0.2, s > 0 ? 0.2 : -0.25, 0], spine: [0.15, 0, 0] });
  const heelUp = (pose, S, k = 0.4) => mix(pose, { [`ik_${S}`]: [0, 0.03, k] });
  // ataque neutro A1/A2/A3
  { const { p, a, T } = act('A1'); def('A1', T, (t, P, c) => { life(P, c, 0.3); keyed(P, t, [[0, G], [p - 3, mix(ST, GA, { chest: [0, -0.1, 0] })], [p + 1, mix(ST, legs(0.06, 0, 0, 0, 0, 0, 0, 0.04), jab)], [a, mix(ST, legs(0.06, 0, 0, 0, 0, 0, 0, 0.04), jab)], [T, G]], ease3); fists(P); }); }
  { const { p, a, T } = act('A2'); def('A2', T, (t, P, c) => { life(P, c, 0.3); keyed(P, t, [[0, G], [p - 3, mix(ST, GA, { chest: [0, -0.18, 0] })], [p + 1, mix(heelUp(ST, 'R', 0.55), legs(0, 0, 0, 0, 0, 0, 0, 0.06), cross)], [a, mix(heelUp(ST, 'R', 0.55), legs(0, 0, 0, 0, 0, 0, 0, 0.06), cross)], [T, G]], ease3); fists(P); }); }
  if (!hv('A3')) { const { p, a, T } = act('A3'); def('A3', T, (t, P, c) => { life(P, c, 0.3); keyed(P, t, [[0, G], [p - 4, mix(ST, hookPrep)], [p + 2, mix(ST, legs(0, 0, -0.1, 0, 0, 0, -0.04, 0.03), hookL)], [a, mix(ST, legs(0, 0, -0.1, 0, 0, 0, -0.04, 0.03), hookL)], [T, G]], ease3); fists(P); }); }
  else { const { p, a, T } = act('A3'); def('A3', T, (t, P, c) => { // ombrada curta final
    life(P, c, 0.3);
    const B = mix(legs(0.42, 0, 0, -0.1, 0, 0.5, -0.16, 0.12), { hips: [0, -0.6, 0], chest: [0.15, -0.55, 0], spine: [0.2, -0.1, 0], head: [-0.15, 0.9, 0] }, arm('L', 1, -0.35, -0.4, -2.2), arm('R', -1, -0.4, -0.3, -2.2));
    keyed(P, t, [[0, G], [p - 4, mix(G, legs(0, 0, 0, -0.05, 0, 0.2, -0.06, -0.05), { chest: [0.05, 0.25, 0] })], [p + 2, B], [a, B], [T, G]], ease3); fists(P);
  }); }
  // direcionais
  if (!hv('Af')) { const { p, a, T } = act('Af'); def('Af', T, (t, P, c) => { // passo, ombrada, direto curto
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [6, mix(legs(0.3, 0.12, 0, -0.18, 0, 0.3, -0.08, 0.06), { hips: [0, 0.35, 0], chest: [0.15, 0.5, 0], spine: [0.15, 0.1, 0], head: [-0.1, -0.6, 0] }, arm('R', -1, -0.4, -0.25, -2.2), arm('L', 1, -0.6, -0.2, -2.0))],
      [p + 1, mix(legs(0.38, 0, 0, -0.12, 0, 0.5, -0.12, 0.14), { hips: [0, 0.45, 0], chest: [0.2, 0.55, 0], spine: [0.15, 0.1, 0], head: [-0.1, -0.7, 0] }, arm('R', -1, -0.5, -0.2, -2.0), arm('L', 1, -0.6, -0.2, -2.0))],
      [p + 4, mix(legs(0.4, 0, 0, -0.1, 0, 0.6, -0.1, 0.16), cross)], [a, mix(legs(0.4, 0, 0, -0.1, 0, 0.6, -0.1, 0.16), cross)], [T, G]], ease3); fists(P);
  }); }
  else { const { p, a, T } = act('Af'); def('Af', T, (t, P, c) => { // passo explosivo e cotovelada frontal, pé dianteiro trava
    life(P, c, 0.3);
    const E = mix(legs(0.45, 0, 0, -0.18, 0, 0.6, -0.2, 0.15), { hips: [0, 0.4, 0], chest: [0.25, 0.55, 0], spine: [0.2, 0.15, 0], head: [-0.2, -0.75, 0] }, arm('R', -1, -1.45, -0.6, -2.45, 0.4), arm('L', 1, -0.5, -0.3, -2.2));
    keyed(P, t, [[0, G], [p - 4, mix(legs(0.3, 0.15, 0, -0.25, 0, 0.4, -0.14, 0.05), { chest: [0.1, -0.3, 0] }, arm('R', -1, -0.4, 0.3, -2.4), arm('L', 1, -0.6, -0.3, -2.1))], [p + 1, E], [a, E], [T, G]], ease3); fists(P);
  }); }
  { const { p, a, T } = act('Ab'); def('Ab', T, (t, P, c) => { // recuo + resposta (híbrida: antebraço protege)
    life(P, c, 0.3);
    const B = mix(legs(0.05, 0, 0, -0.32, 0, 0.2, -0.1, -0.08), hyb ? arm('R', -1, -1.2, -0.5, -1.6) : GA);
    keyed(P, t, [[0, G], [p - 2, mix(B, { spine: [-0.06, 0, 0] })], [p + 1, mix(legs(0.12, 0, 0, -0.3, 0, 0.2, -0.08, 0), jab, hyb ? arm('R', -1, -0.7, -0.3, -0.4) : {})], [a, mix(legs(0.12, 0, 0, -0.3, 0, 0.2, -0.08, 0), jab, hyb ? arm('R', -1, -0.7, -0.3, -0.4) : {})], [T, G]], ease3); fists(P);
  }); }
  { const { p, a, T } = act('Au'); def('Au', T, (t, P, c) => { // flexão, gancho ascendente, mão volta à guarda
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [p - 3, mix(legs(0.18, 0, 0, -0.2, 0, 0.2, -0.22, 0), upperPrep('R', -1), arm('L', 1, -0.75, -0.15, -1.85))], [p + 2, mix(heelUp(legs(0.16, 0, 0, -0.18, 0, 0, 0.0, 0.04), 'R', 0.6), upper('R', -1), arm('L', 1, -0.7, -0.2, -2.0))], [a, mix(heelUp(legs(0.16, 0, 0, -0.18, 0, 0, 0.0, 0.04), 'R', 0.6), upper('R', -1), arm('L', 1, -0.7, -0.2, -2.0))], [T, G]], ease3); fists(P);
  }); }
  { const { p, a, T } = act('Ad'); def('Ad', T, (t, P, c) => { // agachar, soco baixo descendente, quadril estável
    life(P, c, 0.3);
    const L = mix(CR, { spine: [0.2, 0.3, 0], chest: [0.1, 0.3, 0], head: [-0.1, -0.3, 0] }, arm('R', -1, -1.15, -0.25, -0.12), arm('L', 1, -0.8, -0.15, -1.9));
    keyed(P, t, [[0, c.crouched ? CG : G], [p - 3, mix(CG, { chest: [0, -0.2, 0] })], [p + 1, L], [a, L], [T, CG]], ease3); fists(P);
  }); }
  { const { p, a, T } = act('Aair'); def('Aair', T, (t, P, c) => { // punho/cotovelo descendente; pernas equilibram
    life(P, c, 0.3);
    const up = hv('Aair') ? arm('R', -1, -2.6, -0.3, -2.3) : arm('R', -1, -2.7, 0.1, -0.5);
    const dn = hv('Aair') ? arm('R', -1, -1.1, -0.3, -2.4) : arm('R', -1, -0.9, -0.1, -0.1);
    keyed(P, t, [[0, AIR], [p - 2, mix(AIR, up, { spine: [-0.2, 0, 0] })], [p + 2, mix(AIR, dn, { spine: [0.35, 0, 0], head: [-0.25, 0, 0] }, legs(-0.05, 0.3, 0.3, -0.2, 0.25, 0.4, 0, 0))], [a, mix(AIR, dn, { spine: [0.35, 0, 0] })], [T, AIR]], ease3); fists(P);
  }); }
  // fortes F1/F2/F3 (recolher a perna antes de cada troca de apoio)
  const kickBack = { spine: [-0.18, 0, 0], chest: [-0.06, 0, 0], head: [0.12, 0, 0] };
  { const { p, a, T } = act('F1'); def('F1', T, (t, P, c) => { // chute frontal (esquerda)
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [p - 5, mix(GA, legs(0.3, 0.5, -0.2, -0.18, 0, 0.1, -0.06, -0.02), kickBack)], [p + 1, mix(GA, legs(0.78, 0.72, -0.85, -0.2, 0, 0.15, -0.04, -0.04), kickBack, { spine: [-0.12, 0, 0] })], [a, mix(GA, legs(0.78, 0.72, -0.85, -0.2, 0, 0.15, -0.04, -0.04), kickBack)], [a + 5, mix(GA, legs(0.3, 0.45, -0.2, -0.18, 0, 0.1, -0.06, 0))], [T, G]], ease3); fists(P);
  }); }
  { const { p, a, T } = act('F2'); def('F2', T, (t, P, c) => { // chute circular (direita)
    life(P, c, 0.3);
    const K = mix(GA, legs(0.12, 0, 0.1, 0.62, 0.86, -0.25, -0.06, 0), { hips: [0, 1.0, 0], spine: [-0.1, -0.25, -0.25], chest: [0, -0.3, -0.1], head: [0, -0.7, 0.15], thigh_R: [0, 0, -0.6] });
    keyed(P, t, [[0, G], [p - 6, mix(GA, legs(0.14, 0, 0.1, 0.1, 0.45, 0.2, -0.08, 0), { hips: [0, 0.5, 0], chest: [0, -0.2, 0], head: [0, -0.4, 0], thigh_R: [0, 0, -0.35] })], [p + 1, K], [a, K], [a + 6, mix(GA, legs(0.12, 0, 0, 0.15, 0.4, 0.1, -0.08, 0), { hips: [0, 0.4, 0] })], [T, G]], ease3); fists(P);
  }); }
  if (!hv('F3')) { const { p, T } = act('F3'); def('F3', T, (t, P, c) => { // pisão final: joelho alto e planta a sola
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [p - 6, mix(GA, legs(0.12, 0, 0, 0.25, 0.62, 0.35, -0.04, 0), { spine: [-0.08, 0, 0] })], [p, mix(GA, legs(0.12, 0, 0, 0.5, 0, 0, -0.16, 0.08), { spine: [0.2, 0, 0], head: [-0.15, 0, 0] })], [p + 4, mix(GA, legs(0.12, 0, 0, 0.5, 0, 0, -0.2, 0.08), { spine: [0.22, 0, 0] })], [T, G]], ease3); fists(P);
  }); }
  else { const { p, T } = act('F3'); def('F3', T, (t, P, c) => { // pisão duplo final: pequeno salto, os dois pés descem
    life(P, c, 0.3);
    const lt = c.land ?? p; // pouso real
    keyed(P, t, [[0, G], [5, mix(CR, GA)], [9, mix(legs(0.2, 0.45, 0.2, 0.05, 0.4, 0.3, 0.05, 0), arm('L', 1, -2.0, 0.4, -0.6), arm('R', -1, -2.0, 0.4, -0.6))], [Math.max(10, lt - 1), mix(legs(0.3, 0.05, 0, 0.12, 0.05, 0, 0.0, 0.04), arm('L', 1, -1.2, 0.4, -0.5), arm('R', -1, -1.2, 0.4, -0.5))], [lt + 3, mix(legs(0.3, 0, 0, 0.1, 0, 0, -0.32, 0.04), { spine: [0.35, 0, 0], head: [-0.3, 0, 0] }, arm('L', 1, -0.3, 0.3, -1.0), arm('R', -1, -0.3, 0.3, -1.0))], [T, G]]); fists(P);
  }); }
  if (!hv('Ff')) { const { p, a, T } = act('Ff'); def('Ff', T, (t, P, c) => { // passo e chute frontal com a sola à frente
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [p - 5, mix(GA, legs(0.3, 0, 0, 0.05, 0.5, -0.1, -0.06, 0.08), kickBack)], [p + 1, mix(GA, legs(0.32, 0, 0, 0.82, 0.62, -1.0, -0.04, 0.1), kickBack, { spine: [-0.15, 0, 0] })], [a, mix(GA, legs(0.32, 0, 0, 0.82, 0.62, -1.0, -0.04, 0.1), kickBack)], [T, G]], ease3); fists(P);
  }); }
  else { const { p, a, T } = act('Ff'); def('Ff', T, (t, P, c) => { // chute de avanço de calcanhar (esquerda), recolhe antes de frear
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [p - 5, mix(GA, legs(0.3, 0.55, -0.4, -0.1, 0, 0.2, -0.08, 0.06), kickBack)], [p + 1, mix(GA, legs(0.86, 0.6, -1.1, -0.15, 0, 0.3, -0.06, 0.12), kickBack, { spine: [-0.2, 0, 0], hips: [-0.1, 0, 0] })], [a, mix(GA, legs(0.86, 0.6, -1.1, -0.15, 0, 0.3, -0.06, 0.12), kickBack)], [a + 5, mix(GA, legs(0.3, 0.4, -0.2, -0.12, 0, 0.2, -0.08, 0.04))], [T, G]], ease3); fists(P);
  }); }
  { const { p, a, T } = act('Fb'); def('Fb', T, (t, P, c) => { // recuo, giro do quadril, coice giratório (calcanhar)
    life(P, c, 0.3);
    const spun = { hips: [0, -2.9, 0], chest: [0, 0.55, 0], spine: [0, 0.3, 0], neck: [0, 0.45, 0], head: [0, 0.9, 0] };
    const K = mix(spun, legs(0.08, 0, 0.1, -0.85, 0.66, 0.5, -0.1, 0), { spine: [0.25, 0.3, 0], head: [-0.2, 0.9, 0] }, arm('L', 1, -0.5, 0.3, -1.6), arm('R', -1, -0.3, 0.4, -1.5));
    keyed(P, t, [[0, G], [p - 6, mix(GA, legs(0.15, 0, 0.1, -0.15, 0, 0.3, -0.1, -0.04), { hips: [0, -1.4, 0], chest: [0, 0.3, 0], head: [0, 1.0, 0] })], [p - 1, mix(spun, legs(0.08, 0, 0.1, -0.15, 0.45, 0.3, -0.1, 0), GA)], [p + 2, K], [a, K], [a + 7, mix(spun, legs(0.1, 0, 0.1, -0.2, 0.3, 0.2, -0.1, 0), GA)], [T, G]], ease3); fists(P);
  }); }
  if (!hv('Fu')) { const { p, a, T } = act('Fu'); def('Fu', T, (t, P, c) => { // chute ascendente com elevação e pouso
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [p - 4, mix(CR, GA)], [p + 1, mix(GA, legs(-0.05, 0.05, 0.5, 0.38, 1.18, -0.6, 0.05, 0), { spine: [-0.32, 0, 0], chest: [-0.1, 0, 0], head: [0.2, 0, 0] })], [a, mix(GA, legs(-0.05, 0.05, 0.5, 0.3, 1.2, -0.5, 0.05, 0), { spine: [-0.32, 0, 0] })], [a + 8, mix(AIR)], [T, G]], ease3); fists(P);
  }); }
  else { const { p, a, T } = act('Fu'); def('Fu', T, (t, P, c) => { // joelhada seguida de extensão ascendente da mesma perna
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [p - 4, mix(CR, GA)], [p, mix(GA, legs(-0.05, 0.05, 0.4, 0.3, 0.78, 0.5, 0.05, 0), { spine: [0.1, 0, 0] })], [p + 4, mix(GA, legs(-0.05, 0.05, 0.4, 0.35, 1.15, -0.7, 0.05, 0), { spine: [-0.3, 0, 0], head: [0.2, 0, 0] })], [a, mix(GA, legs(-0.05, 0.05, 0.4, 0.3, 1.18, -0.6, 0.05, 0), { spine: [-0.3, 0, 0] })], [a + 8, AIR], [T, G]], ease3); fists(P);
  }); }
  if (!hv('Fd')) { const { p, T } = act('Fd'); def('Fd', T, (t, P, c) => { // pisão com joelho elevado, onda baixa
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [p - 6, mix(GA, legs(0.1, 0, 0, 0.22, 0.6, 0.3, -0.05, 0), { spine: [-0.05, 0, 0] })], [p, mix(GA, legs(0.1, 0, 0, 0.42, 0, 0, -0.22, 0.06), { spine: [0.28, 0, 0], head: [-0.2, 0, 0] })], [p + 5, mix(GA, legs(0.1, 0, 0, 0.42, 0, 0, -0.24, 0.06), { spine: [0.3, 0, 0] })], [T, G]], ease3); fists(P);
  }); }
  else { const { p, a, T } = act('Fd'); def('Fd', T, (t, P, c) => { // rasteira circular, apoio oposto firme, quadril baixo
    life(P, c, 0.3);
    const lowB = mix(legs(0.1, 0, 0, -0.1, 0, 0.3, -0.5, -0.02), { spine: [0.45, 0, 0], head: [-0.4, 0, 0] }, arm('L', 1, -0.5, 0.6, -0.4), arm('R', -1, -0.6, -0.2, -1.6));
    keyed(P, t, [[0, G], [p - 4, mix(lowB, { hips: [0, 0.8, 0], thigh_L: [0, 0, 0.7] })], [p + 3, mix(lowB, legs(0.62, 0.02, -0.2, 0, 0, 0, 0, 0), { hips: [0, -0.4, 0], thigh_L: [0, 0, 0.45] })], [a, mix(lowB, legs(0.5, 0.02, -0.2, 0, 0, 0, 0, 0), { hips: [0, -1.0, 0], thigh_L: [0, 0, 0.6] })], [T, G]], ease3); fists(P);
  }); }
  { const { p, a, T } = act('Fair'); def('Fair', T, (t, P, c) => { // voadora dupla / voadora de calcanhar
    life(P, c, 0.3);
    const K = hv('Fair')
      ? mix(legs(0.0, 0.4, 0.3, 0.75, 0.55, -1.1, 0.05, 0), { spine: [-0.25, 0, 0], head: [0.15, 0, 0] }, arm('L', 1, -0.8, 0.6, -1.2), arm('R', -1, -0.4, 0.6, -1.2))
      : mix(legs(0.66, 0.4, -0.5, 0.6, 0.3, -0.5, 0.05, 0), { spine: [-0.3, 0, 0], head: [0.2, 0, 0] }, arm('L', 1, -0.5, 0.6, -1.2), arm('R', -1, -0.4, 0.6, -1.2));
    keyed(P, t, [[0, AIR], [p - 3, mix(legs(0.2, 0.55, 0.2, 0.15, 0.55, 0.2, 0.05, 0), { spine: [0.15, 0, 0] }, GA)], [p + 1, K], [a, K], [a + 6, AIR], [T, AIR]], ease3); fists(P);
  }); }

  // ---------------------------------------------------------------- especiais
  const knee = (S, h = 0.62, z = 0.2) => ({ [`ik_${S}`]: [z, h, 0.3] });
  const reactPose = (P, t, c, m, spinKick) => { // ← + Especial: recuo, giro; com gatilho, calcanhar para trás
    const [p] = m.ph, T = m.total, e = m.events[0];
    const ready = mix(legs(0.12, 0, 0.1, -0.2, 0, 0.3, -0.14, -0.05), { hips: [0, -1.1, 0], chest: [0.05, 0.4, 0], neck: [0, 0.3, 0], head: [0, 0.65, 0] }, GA);
    const spun = { hips: [0, -2.9, 0], chest: [0, 0.55, 0], spine: [0, 0.3, 0], neck: [0, 0.45, 0], head: [0, 0.9, 0] };
    const keys = [[0, G], [p - 1, ready]];
    if (c.trig != null) {
      const tr = c.trig, d = e.kick.delay, end = Math.min(tr + d + e.kick.dur, e.kick.last ?? e.to);
      keys.push([tr, ready], [tr + d - 1, mix(spun, legs(0.08, 0, 0.1, -0.18, 0.5, 0.3, -0.1, 0), GA)], [tr + d + 1, mix(spun, spinKick, GA)], [end, mix(spun, spinKick, GA)], [end + 8, mix(spun, legs(0.1, 0, 0.1, -0.2, 0.3, 0.2, -0.1, 0), GA)], [T, G]);
    } else keys.push([e.to, ready], [T, G]);
    keyed(P, t, keys, ease3);
  };
  if (!hyb) {
    { const m = MV.S1; def('S1', m.total, (t, P, c) => { // Pisão Infernal
      life(P, c, 0.3);
      const up = mix(legs(0.12, 0, 0, 0.18, 0.66, 0.35, -0.02, -0.02), { spine: [-0.08, 0, 0], head: [-0.05, 0, 0] }, arm('L', 1, -0.5, -0.4, -2.2), arm('R', -1, -0.4, -0.4, -2.3));
      const hit = mix(legs(0.12, 0, 0, 0.52, 0, 0, -0.16, 0.08), { spine: [0.22, 0, 0], chest: [0.1, 0, 0], head: [-0.2, 0, 0] }, arm('L', 1, 0.1, 0.35, -1.2), arm('R', -1, 0.2, 0.35, -1.2));
      keyed(P, t, [[0, G], [5, mix(G, legs(0, 0, 0, 0, 0, 0, -0.03, 0.02))], [12, up], [16, mix(legs(0.12, 0, 0, 0.48, 0.12, 0.05, -0.1, 0.06), { spine: [0.12, 0, 0] }, arm('L', 1, 0, 0.3, -1.4), arm('R', -1, 0.1, 0.3, -1.4))], [17, hit], [20, mix(hit, { '@hips': [0, -0.06, 0] })], [39, G]], ease3);
      fists(P);
    }); }
    { const m = MV.S2; def('S2', m.total, (t, P, c) => { // Aríete Demoníaco: ombro direito à frente, avanço de 3 m, freada em dois passos
      const SH = { hips: [0, 0.55, 0], chest: [0.15, 0.55, 0], spine: [0.38, 0.1, 0], neck: [-0.1, -0.5, 0], head: [-0.3, -0.6, 0] };
      const tuck = mix(arm('R', -1, -0.3, -0.35, -2.3), arm('L', 1, -0.7, -0.2, -2.1));
      xfade(P, c, smooth(14, 19, t) * (1 - smooth(33, 39, t)),
        (Q) => keyed(Q, t, [[0, G], [8, mix(legs(0.2, 0, 0, -0.22, 0, 0.3, -0.16, 0), SH, tuck)], [16, mix(legs(0.32, 0.05, 0, -0.45, 0, 0.8, -0.18, 0.06), SH, tuck)], [36, mix(legs(0.32, 0.05, 0, -0.45, 0, 0.8, -0.18, 0.06), SH, tuck)],
          [38, mix(legs(0.45, 0, -0.1, -0.3, 0, 0.4, -0.2, -0.04), SH, tuck, { spine: [-0.15, 0, 0] })], [47, mix(legs(0.3, 0, 0, -0.32, 0, 0.3, -0.16, -0.05), GA, { hips: [0, -0.2, 0] })], [55, mix(legs(0.22, 0, 0, -0.2, 0, 0.2, -0.1, 0), GA)], [62, G]], ease3),
        (Q) => { gait(Q, (Math.max(0, t - 15) / 9.5) * TAU, { ...runO, armA: 0, lean: 0.4 }); const U = new P.constructor(); keyed(U, 0, [[0, mix(SH, tuck)]]); overlayUpper(Q, U, 1); Q.pos('hips', 0, -0.04, 0.06); });
      life(P, c, 0.3); fists(P);
    }); }
    { const m = MV.S3; const spinKick = legs(0.08, 0, 0.1, -0.88, 0.62, 0.55, -0.12, 0); def('S3', m.total, (t, P, c) => { life(P, c, 0.3); reactPose(P, t, c, m, mix(spinKick, { spine: [0.28, 0.3, 0], head: [-0.2, 0.9, 0] })); fists(P); }); }
    { const m = MV.S4; def('S4', m.total, (t, P, c) => { // Ascensão Infernal: agacha, impulsiona, chute ascendente (22), recolhe e pousa
      life(P, c, 0.3);
      const kick = mix(legs(-0.05, 0.1, 0.5, 0.36, 1.22, -0.7, 0.06, 0), { spine: [-0.35, 0, 0], chest: [-0.12, 0, 0], head: [0.25, 0, 0] }, arm('L', 1, -0.4, 0.7, -0.8), arm('R', -1, 0.1, 0.7, -0.6));
      keyed(P, t, [[0, G], [8, mix(legs(0.15, 0, 0, -0.18, 0, 0.3, -0.32, -0.02), { spine: [0.35, 0, 0], head: [-0.3, 0, 0] }, arm('L', 1, 0.4, 0.2, -0.8), arm('R', -1, 0.5, 0.2, -0.8))], [16, mix(legs(0.05, 0.02, 0.6, -0.05, 0.05, 0.6, 0.06, 0), arm('L', 1, -2.0, 0.4, -0.5), arm('R', -1, -1.6, 0.4, -0.5))], [22, kick], [26, kick], [34, mix(AIR, { spine: [0.15, 0, 0] })], [44, mix(legs(0.12, 0.08, 0.2, -0.12, 0.08, 0.2, 0, 0), GA)], [47, mix(legs(0.15, 0, 0, -0.17, 0, 0.2, -0.26, -0.03), GA, { spine: [0.2, 0, 0] })], [50, G]], ease3);
      fists(P);
    }); }
    { const m = MV.S5; def('S5', m.total, (t, P, c) => { // Duplo Esmagamento: base aberta, pisão esquerdo (28), pisão direito (43)
      life(P, c, 0.3);
      const WIDE = { thigh_L: [0, 0, 0.12], thigh_R: [0, 0, -0.12] };
      const lowA = mix(arm('L', 1, 0.1, 0.45, -1.3), arm('R', -1, 0.1, 0.45, -1.3));
      keyed(P, t, [[0, G], [10, mix(legs(0.15, 0, 0, -0.25, 0, 0, -0.1, -0.02), WIDE, lowA)], [20, mix(legs(0.2, 0.62, 0.35, -0.25, 0, 0, -0.06, -0.04), WIDE, lowA, { spine: [-0.08, 0, 0] })], [28, mix(legs(0.38, 0, 0, -0.25, 0, 0, -0.2, 0.02), WIDE, lowA, { spine: [0.25, 0, 0], head: [-0.2, 0, 0] })], [33, mix(legs(0.38, 0, 0, -0.25, 0, 0, -0.18, 0.04), WIDE, lowA)],
        [38, mix(legs(0.38, 0, 0, 0.05, 0.62, 0.35, -0.08, 0.06), WIDE, lowA, { spine: [-0.08, 0, 0] })], [43, mix(legs(0.38, 0, 0, 0.5, 0, 0, -0.26, 0.1), WIDE, lowA, { spine: [0.3, 0, 0], head: [-0.25, 0, 0] })], [50, mix(legs(0.35, 0, 0, 0.45, 0, 0, -0.24, 0.1), WIDE, lowA, { spine: [0.25, 0, 0] })], [64, mix(legs(0.3, 0, 0, 0.0, 0, 0, -0.12, 0.05), GA)], [78, G]], ease3);
      fists(P);
    }); }
    { const m = MV.S6; def('S6', m.total, (t, P, c) => { // Galope da Calamidade: preparação, aceleração, corrida, ombrada (84–101), desaceleração
      const SH = { hips: [0, 0.55, 0], chest: [0.15, 0.55, 0], spine: [0.35, 0.1, 0], neck: [-0.1, -0.5, 0], head: [-0.3, -0.6, 0] };
      const PREP = mix(legs(0.25, 0, 0, -0.38, 0, 0.7, -0.24, 0), { spine: [0.42, 0, 0], head: [-0.38, 0, 0] }, arm('L', 1, 0.5, 0.2, -1.2), arm('R', -1, 0.4, 0.2, -1.2));
      xfade(P, c, smooth(22, 30, t) * (1 - smooth(128, 137, t)),
        (Q) => keyed(Q, t, [[0, G], [26, PREP], [128, PREP], [137, G]], ease3),
        (Q) => runCharge(Q, t, 27, 102, 138, 12, SH, mix(arm('R', -1, -0.3, -0.35, -2.3), arm('L', 1, -0.7, -0.2, -2.1)), 84, runO, walkO));
      life(P, c, 0.3); fists(P);
    }); }
    { const m = MV.S7; def('S7', m.total, (t, P, c) => { // Meteoro Abissal: recolhe pernas, desce com as solas estendidas, amortece
      life(P, c, 0.3);
      const tuck = mix(legs(0.14, 0.62, 0.3, 0.08, 0.6, 0.3, 0.05, 0), { spine: [0.35, 0, 0], head: [-0.25, 0, 0] }, arm('L', 1, -1.0, 0.5, -1.6), arm('R', -1, -0.9, 0.5, -1.7));
      const drop = mix(legs(0.06, 0.02, 0.05, -0.06, 0.02, 0.05, 0.1, 0), { spine: [0.1, 0, 0], head: [0.1, 0, 0] }, arm('L', 1, -2.6, 0.5, -0.3), arm('R', -1, -2.5, 0.5, -0.3));
      keyed(P, t, [[0, AIR], [10, tuck], [20, drop], [30, drop], [33, mix(legs(0.18, 0, 0, -0.18, 0, 0.2, -0.38, 0), { spine: [0.42, 0, 0], head: [-0.35, 0, 0] }, arm('L', 1, 0.2, 0.6, -0.6), arm('R', -1, 0.2, 0.6, -0.6))], [44, mix(legs(0.18, 0, 0, -0.2, 0, 0.2, -0.3, 0), { spine: [0.3, 0, 0] }, GA)], [59, G]], ease3);
      fists(P);
    }); }
  } else {
    { const m = MV.S1; def('S1', m.total, (t, P, c) => { // Pisada da Calamidade: firma, joelho alto, carrega quadril, calcanhar desce (27)
      life(P, c, 0.3);
      const up = mix(legs(0.18, 0, 0, 0.2, 0.7, 0.4, -0.06, -0.02), { spine: [-0.1, 0, 0], chest: [-0.05, 0, 0] }, arm('L', 1, -0.3, -0.45, -2.3), arm('R', -1, -0.2, -0.45, -2.3));
      const hit = mix(legs(0.18, 0, 0, 0.5, 0, 0.05, -0.24, 0.08), { spine: [0.3, 0, 0], chest: [0.12, 0, 0], head: [-0.3, 0, 0] }, arm('L', 1, 0.25, 0.5, -1.1), arm('R', -1, 0.3, 0.5, -1.1));
      keyed(P, t, [[0, G], [8, up], [17, mix(up, { hips: [0, 0.25, 0], spine: [-0.06, 0, 0], ik_R: [-0.02, 0.06, 0] })], [24, mix(legs(0.18, 0, 0, 0.46, 0.15, 0.1, -0.15, 0.06), { spine: [0.15, 0, 0] }, GA)], [27, hit], [35, mix(hit, { '@hips': [0, -0.08, 0] })], [59, G]], ease3);
      fists(P);
    }); }
    { const m = MV.S2; def('S2', m.total, (t, P, c) => { // Aríete da Ruína: centro baixo, gira quadril, três apoios, ombro e peito à frente, freia
      const SH = { hips: [0, -0.6, 0], chest: [0.18, -0.6, 0], spine: [0.42, -0.1, 0], neck: [-0.1, 0.5, 0], head: [-0.35, 0.65, 0] };
      const tuck = mix(arm('L', 1, -0.3, -0.35, -2.3), arm('R', -1, -0.7, -0.2, -2.1));
      xfade(P, c, smooth(17, 22, t) * (1 - smooth(36, 41, t)),
        (Q) => keyed(Q, t, [[0, G], [9, mix(CR, GA)], [19, mix(legs(0.3, 0, 0, -0.4, 0, 0.7, -0.24, 0.04), SH, tuck)], [37, mix(legs(0.3, 0, 0, -0.4, 0, 0.7, -0.24, 0.04), SH, tuck)], [40, mix(legs(0.5, 0, 0, -0.35, 0, 0.6, -0.2, 0.12), SH, tuck, { spine: [0.1, 0, 0] })], [49, mix(legs(0.55, 0, -0.1, -0.3, 0, 0.5, -0.2, 0.14), SH, tuck)], [62, mix(legs(0.35, 0, 0, -0.3, 0, 0.3, -0.18, -0.03), GA)], [79, G]], ease3),
        (Q) => { gait(Q, (Math.max(0, t - 18) / 12) * TAU, { ...runO, armA: 0, lean: 0.45 }); const U = new P.constructor(); keyed(U, 0, [[0, mix(SH, tuck)]]); overlayUpper(Q, U, 1); Q.pos('hips', 0, -0.06, 0.05); });
      life(P, c, 0.3); fists(P);
    }); }
    { const m = MV.S3; const spinKick = legs(0.06, 0, 0.1, -0.9, 0.55, 0.6, -0.16, 0); def('S3', m.total, (t, P, c) => { life(P, c, 0.3); reactPose(P, t, c, m, mix(spinKick, { spine: [0.32, 0.3, 0], head: [-0.25, 0.9, 0] })); fists(P); }); }
    { const m = MV.S4; def('S4', m.total, (t, P, c) => { // Ascensão do Corcel: compressão, carrega, joelhada (28), extensão (40), pousa
      life(P, c, 0.3);
      const kneeUp = mix(legs(-0.05, 0.1, 0.5, 0.28, 0.85, 0.5, 0.06, 0), { spine: [0.05, 0, 0] }, arm('L', 1, -1.6, 0.5, -0.6), arm('R', -1, -0.3, 0.5, -1.4));
      const ext = mix(legs(-0.05, 0.1, 0.5, 0.36, 1.2, -0.75, 0.06, 0), { spine: [-0.32, 0, 0], head: [0.2, 0, 0] }, arm('L', 1, -0.5, 0.7, -0.8), arm('R', -1, 0.0, 0.7, -0.7));
      keyed(P, t, [[0, G], [9, mix(CR, GA)], [19, mix(legs(0.12, 0, 0, -0.2, 0, 0.3, -0.34, -0.02), { spine: [0.38, 0, 0] }, arm('L', 1, 0.5, 0.2, -0.8), arm('R', -1, 0.5, 0.2, -0.8))], [24, kneeUp], [29, kneeUp], [36, mix(legs(-0.05, 0.1, 0.4, 0.2, 0.7, 0.3, 0.06, 0), GA)], [40, ext], [46, ext], [56, AIR], [72, mix(legs(0.12, 0.06, 0.2, -0.12, 0.06, 0.2, 0, 0), GA)], [76, mix(CR, GA)], [81, G]], ease3);
      fists(P);
    }); }
    { const m = MV.S5; def('S5', m.total, (t, P, c) => { // Tríplice Abalo: pisão esquerdo (34), direito (52), salto e pisão duplo (pouso)
      life(P, c, 0.3);
      const WIDE = { thigh_L: [0, 0, 0.14], thigh_R: [0, 0, -0.14] };
      const lowA = mix(arm('L', 1, 0.15, 0.5, -1.2), arm('R', -1, 0.15, 0.5, -1.2));
      const lt = c.land ?? 70;
      keyed(P, t, [[0, G], [12, mix(legs(0.18, 0, 0, -0.28, 0, 0, -0.14, -0.02), WIDE, lowA)], [24, mix(legs(0.22, 0.66, 0.35, -0.28, 0, 0, -0.08, -0.04), WIDE, lowA)], [34, mix(legs(0.4, 0, 0, -0.28, 0, 0, -0.24, 0.02), WIDE, lowA, { spine: [0.3, 0, 0] })], [40, mix(legs(0.4, 0, 0, -0.28, 0, 0, -0.2, 0.04), WIDE, lowA)],
        [46, mix(legs(0.4, 0, 0, 0.05, 0.66, 0.35, -0.1, 0.06), WIDE, lowA)], [52, mix(legs(0.4, 0, 0, 0.5, 0, 0, -0.28, 0.1), WIDE, lowA, { spine: [0.32, 0, 0] })], [58, mix(CR, WIDE, lowA)], [62, mix(legs(0.25, 0.45, 0.3, 0.15, 0.45, 0.3, 0.05, 0.04), WIDE, arm('L', 1, -2.4, 0.4, -0.5), arm('R', -1, -2.4, 0.4, -0.5))],
        [Math.max(63, lt - 1), mix(legs(0.3, 0.05, 0, 0.15, 0.05, 0, 0, 0.04), WIDE, arm('L', 1, -1.6, 0.4, -0.5), arm('R', -1, -1.6, 0.4, -0.5))], [lt + 4, mix(legs(0.3, 0, 0, 0.15, 0, 0, -0.4, 0.04), WIDE, { spine: [0.45, 0, 0], head: [-0.4, 0, 0] }, arm('L', 1, -0.1, 0.4, -0.8), arm('R', -1, -0.1, 0.4, -0.8))], [lt + 18, mix(CR, GA)], [m.total, G]]);
      fists(P);
    }); }
    { const m = MV.S6; def('S6', m.total, (t, P, c) => { // Marcha do Corcel Abissal
      const SH = { hips: [0, -0.6, 0], chest: [0.18, -0.6, 0], spine: [0.4, -0.1, 0], neck: [-0.1, 0.5, 0], head: [-0.35, 0.65, 0] };
      const PREP = mix(legs(0.28, 0, 0, -0.4, 0, 0.7, -0.3, 0), { spine: [0.48, 0, 0], head: [-0.42, 0, 0] }, arm('L', 1, 0.5, 0.2, -1.4), arm('R', -1, 0.4, 0.2, -1.4));
      xfade(P, c, smooth(25, 33, t) * (1 - smooth(155, 164, t)),
        (Q) => keyed(Q, t, [[0, G], [29, PREP], [155, PREP], [164, G]], ease3),
        (Q) => runCharge(Q, t, 30, 126, 165, 10.5, SH, mix(arm('L', 1, -0.3, -0.35, -2.3), arm('R', -1, -0.7, -0.2, -2.1)), 102, { ...runO, lean: 0.52 }, walkO));
      life(P, c, 0.3); fists(P);
    }); }
    { const m = MV.S7; def('S7', m.total, (t, P, c) => { // Queda do Corcel Espectral
      life(P, c, 0.3);
      const tuck = mix(legs(0.14, 0.65, 0.3, 0.1, 0.62, 0.3, 0.05, 0), { spine: [0.3, 0, 0], head: [-0.2, 0, 0] }, arm('L', 1, -1.1, 0.5, -1.6), arm('R', -1, -1.0, 0.5, -1.7));
      const drop = mix(legs(0.06, 0.02, 0.5, -0.06, 0.02, 0.5, 0.1, 0), { spine: [0.05, 0, 0] }, arm('L', 1, -2.7, 0.6, -0.3), arm('R', -1, -2.6, 0.6, -0.3));
      keyed(P, t, [[0, AIR], [14, tuck], [26, drop], [45, drop], [48, mix(legs(0.2, 0, 0, -0.2, 0, 0.2, -0.42, 0), { spine: [0.45, 0, 0], head: [-0.4, 0, 0] }, arm('L', 1, 0.2, 0.7, -0.6), arm('R', -1, 0.2, 0.7, -0.6))], [62, mix(CR, GA)], [77, G]], ease3);
      fists(P);
    }); }
  }

  // ---------------------------------------------------------------- transformação, despertar, fatal
  const CLUTCH = mix(legs(0.18, 0, 0, -0.2, 0, 0.2, -0.34, 0), arm('L', 1, -0.65, -0.25, -2.1), arm('R', -1, -0.6, -0.25, -2.1), { spine: [0.42, 0, 0], chest: [0.28, 0, 0], neck: [0.15, 0, 0], head: [0.2, 0, 0] });
  const ERUPT = mix(legs(0.2, 0, 0, -0.22, 0, 0.1, -0.1, 0), arm('L', 1, -0.2, 1.15, -0.5, -0.2), arm('R', -1, -0.2, 1.15, -0.5, -0.2), { clavicle_L: [0, 0, 0.18], clavicle_R: [0, 0, -0.18], spine: [-0.22, 0, 0], chest: [-0.32, 0, 0], neck: [-0.18, 0, 0], head: [-0.45, 0, 0], jaw: [0.5, 0, 0] });
  def('T_out', 19, (t, P, c) => { // 0–8 firmar pés e flexionar joelhos; 9–18 concentrar energia (tremor)
    life(P, c, 0.2);
    keyed(P, t, [[0, G], [8, mix(G, legs(0.04, 0, 0, -0.04, 0, 0, -0.12, 0))], [18, CLUTCH]], ease3);
    const sh = smooth(6, 18, t) * 0.03 * Math.sin(t * 2.1); P.rot('spine', sh, sh, 0); P.rot('head', sh * 1.5, 0, sh);
    fists(P);
  });
  def('T_in', 20, (t, P, c) => { // 19–28 transferir para as poses da nova forma; 29–38 expandir chama em anel, recuperar guarda
    life(P, c, 0.3);
    keyed(P, t, [[0, CLUTCH], [9, mix(CR, GA)], [14, ERUPT], [19, G]], ease3);
    t > 9 && t < 17 ? open(P, 0.2) : fists(P);
  });
  def('awaken', 39, (t, P, c) => { // 0–10 postura baixa e compressão; 11–24 chama converge às articulações; 25–38 pulso, guarda
    life(P, c, 0.4);
    keyed(P, t, [[0, G], [10, mix(CR, arm('L', 1, 0.1, 0.3, -1.4), arm('R', -1, 0.1, 0.3, -1.4), { spine: [0.15, 0, 0] })], [24, mix(CR, arm('L', 1, -0.3, 0.5, -1.9), arm('R', -1, -0.3, 0.5, -1.9), { spine: [0.08, 0, 0], head: [0.1, 0, 0] })], [29, ERUPT], [38, G]], ease3);
    const sh = env(t, 11, 25, 3) * 0.022 * Math.sin(t * 2.6); P.rot('chest', sh, sh, 0);
    t > 26 && t < 34 ? open(P, 0.2) : fists(P);
  });
  def('fatalEntry', 33, (t, P, c) => { // golpe inicial curto, pé pressiona o solo
    life(P, c, 0.3);
    keyed(P, t, [[0, G], [9, mix(ST, GA, { chest: [0, -0.25, 0] }, legs(0.05, 0, 0, -0.05, 0, 0.2, -0.1, 0))], [13, mix(heelUp(legs(0.35, 0, 0, -0.18, 0, 0, -0.14, 0.12), 'R', 0.5), cross)], [17, mix(heelUp(legs(0.35, 0, 0, -0.18, 0, 0, -0.16, 0.12), 'R', 0.5), cross)], [32, G]], ease3);
    fists(P);
  });
  def('fatalPre', 120, (t, P, c) => { // 0–120 do fatal na forma bípede: golpe de entrada, pé pressiona o solo, energia comprime
    if (t < 30) { A.fatalEntry.fn(t, P, c); return; }
    life(P, c, 0.3);
    const PRESS = mix(legs(0.3, 0, 0, -0.25, 0, 0.1, -0.2, 0.04), { spine: [0.2, 0, 0], chest: [0.12, 0, 0], head: [-0.05, 0, 0] }, arm('L', 1, -0.55, -0.3, -2.2), arm('R', -1, -0.5, -0.3, -2.25));
    const SLAM = mix(PRESS, legs(0, 0, 0, 0.12, 0.5, 0.3, 0, 0));
    keyed(P, t, [[30, mix(G, { spine: [0.05, 0, 0] })], [52, PRESS], [70, SLAM], [76, mix(PRESS, legs(0, 0, 0, 0.12, 0, 0, -0.04, 0))], [104, mix(PRESS, legs(0, 0, 0, 0.12, 0, 0, -0.06, 0), CLUTCH)], [119, CLUTCH]], ease3);
    const sh = smooth(76, 119, t) * 0.025 * Math.sin(t * 2.3); P.rot('spine', sh, sh, 0);
    fists(P);
  });
  if (opts.extend) opts.extend({ A, def, act, hyb, MV, ST, GA, G, CR, CG, AIR, GH, GL, CLUTCH, ERUPT, fists, open, life, legs, arm, hand, mix, keyed, env, smooth, lerp, TAU, SIDES, ease3, jab, cross, hookL, hookPrep, upper, upperPrep, heelUp, kickBack, knee, reactPose, xfade, runCharge, overlayUpper, gait, runO, walkO });
  return A;
}

// ---------------------------------------------------------------- utilitários de pose
/**
 * Mistura duas poses calculadas (cada uma com IK resolvido) por peso w: a(1−w) + b·w. Evita saltos ao
 * passar de pose-chave com IK para um ciclo de corrida procedural dentro do mesmo golpe.
 */
function xfade(P, c, w, fa, fb) {
  const Pose = P.constructor, A = new Pose(), B = new Pose();
  if (w < 1) { fa(A); solveBipedLegs(A, c.dims); }
  if (w > 0) { fb(B); solveBipedLegs(B, c.dims); }
  for (const n of new Set([...Object.keys(A.r), ...Object.keys(B.r)])) { const a = A.r[n] || [0, 0, 0], b = B.r[n] || [0, 0, 0]; P.rot(n, lerp(a[0], b[0], w), lerp(a[1], b[1], w), lerp(a[2], b[2], w)); }
  for (const n of new Set([...Object.keys(A.p), ...Object.keys(B.p)])) { const a = A.p[n] || [0, 0, 0], b = B.p[n] || [0, 0, 0]; P.pos(n, lerp(a[0], b[0], w), lerp(a[1], b[1], w), lerp(a[2], b[2], w)); }
}
/** corrida carregada: acelera de t0, mantém, investida de ombro a partir de tSh, desacelera de t1 a tEnd */
function runCharge(Q, t, t0, t1, tEnd, rate, SH, tuck, tSh, runO, walkO) {
  const u = Math.max(0, t - t0), acc = 25;
  if (t < t1) {
    const ph = u < acc ? (u * u) / (2 * acc) / rate : (acc / 2 + (u - acc)) / rate;
    gait(Q, ph * TAU, { ...runO, lean: runO.lean + 0.1 });
    if (t >= tSh) { const S = new Q.constructor(); keyed(S, 0, [[0, mix(SH, tuck)]]); overlayUpper(Q, S, smooth(tSh, tSh + 6, t)); }
  } else {
    const k = (t - t1) / (tEnd - t1), ph0 = (acc / 2 + (t1 - t0 - acc)) / rate;
    gait(Q, (ph0 + k * 1.5) * TAU, { ...walkO, A: 0.55 * (1 - k), knee: 0.95 * (1 - k * 0.7), lean: 0.25 * (1 - k), armA: 0.2 * (1 - k) });
  }
}
/** soma Q·w + base·(1−w) em P (para mesclar ciclo procedural com pose-chave) */
function blendInto(P, Q, w, base) {
  const names = new Set([...Object.keys(Q.r), ...Object.keys(base).filter((k) => k[0] !== '@')]);
  for (const n of names) { const a = Q.r[n] || [0, 0, 0], b = base[n] || [0, 0, 0]; P.rot(n, lerp(b[0], a[0], w), lerp(b[1], a[1], w), lerp(b[2], a[2], w)); }
  const pn = new Set([...Object.keys(Q.p), ...Object.keys(base).filter((k) => k[0] === '@').map((k) => k.slice(1))]);
  for (const n of pn) { const a = Q.p[n] || [0, 0, 0], b = base['@' + n] || [0, 0, 0]; P.pos(n, lerp(b[0], a[0], w), lerp(b[1], a[1], w), lerp(b[2], a[2], w)); }
}
const LEG_BONES = ['thigh_L', 'shin_L', 'foot_L', 'toe_L', 'thigh_R', 'shin_R', 'foot_R', 'toe_R'];
function copyLegs(P, Q) { for (const b of LEG_BONES) if (Q.r[b]) P.rot(b, ...Q.r[b]); if (Q.p.hips) P.pos('hips', ...Q.p.hips); }
const UPPER = ['spine', 'chest', 'neck', 'head', 'hips', 'clavicle_L', 'clavicle_R', 'upperArm_L', 'upperArm_R', 'foreArm_L', 'foreArm_R'];
/** substitui gradualmente (w) o tronco/braços de P pelos de S */
function overlayUpper(P, S, w) {
  for (const b of UPPER) {
    const a = P.r[b] || [0, 0, 0], s = S.r[b] || [0, 0, 0];
    P.r[b] = [lerp(a[0], s[0], w), lerp(a[1], s[1], w), lerp(a[2], s[2], w)];
  }
}
