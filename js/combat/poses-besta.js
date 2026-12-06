// Coreografias das formas bípedes da Besta (humana e híbrida), em ticks de 60 Hz, a partir das poses-chave
// do guia V5.1 da Besta. A base (postura, guarda, mãos, IK das pernas) é a mesma das formas bípedes do
// Cavalo; os golpes equivalentes são reaproveitados e reajustados às fases da Besta por distorção de tempo
// em trechos (preparação → ativo → recuperação), e os golpes próprios (garras, joelhadas e os 14
// especiais FP-16-H/I) têm coreografia própria.
import { bipedAnims } from './poses-biped.js';
import { MOVES, DASH } from './moves.js';
import { MOVES_B, DASH_B } from './moves-besta.js';

/** reamostra uma animação para outra duração (escala uniforme do tempo) */
export function retime(a, ticks, name = a.name) {
  return { name, ticks, loop: a.loop, fn: (t, P, c) => a.fn((t * a.ticks) / ticks, P, c) };
}
/** distorção de tempo linear por trechos: pontos de origem S → pontos de destino D (mesma quantidade) */
export function segWarp(a, S, D, name = a.name, ticks = D[D.length - 1]) {
  const map = (t, X, Y) => {
    if (t <= X[0]) return Y[0] + (t - X[0]);
    for (let i = 0; i < X.length - 1; i++) if (t <= X[i + 1] || i === X.length - 2) {
      const u = X[i + 1] > X[i] ? (t - X[i]) / (X[i + 1] - X[i]) : 0;
      return Y[i] + u * (Y[i + 1] - Y[i]);
    }
    return t;
  };
  return {
    name, ticks, loop: a.loop,
    fn: (t, P, c) => {
      const cc = c.land != null || c.trig != null ? { ...c, land: c.land != null ? map(c.land, D, S) : c.land, trig: c.trig != null ? map(c.trig, D, S) : c.trig } : c;
      a.fn(map(t, D, S), P, cc);
    },
  };
}
/** distorção por fases [p, a, r] de origem → destino */
export const phaseWarp = (a, src, dst, name) => segWarp(a, [0, src[0], src[0] + src[1], src[0] + src[1] + src[2]], [0, dst[0], dst[0] + dst[1], dst[0] + dst[1] + dst[2]], name);

/** golpes físicos da Besta: origem nas coreografias do Cavalo da mesma forma (ou coreografia própria: null) */
const PHYS_SRC = {
  humano: { A1: 'A1', A2: 'A2', A3: 'A3', Af: 'Af', Ab: 'Ab', Au: 'Au', Ad: 'Ad', Aair: 'Aair', F1: 'F1', F2: 'F2', F3: 'F3', Ff: 'Ff', Fb: 'Fb', Fu: null, Fd: 'Fd', Fair: 'Fair' },
  hibrido: { A1: 'A1', A2: null, A3: 'Af', Af: null, Ab: null, Au: 'Au', Ad: null, Aair: null, F1: 'F1', F2: null, F3: 'F3', Ff: 'Ff', Fb: 'Fb', Fu: null, Fd: 'Fd', Fair: 'Fair' },
};
/** variantes trocadas entre formas: a humana usa a rasteira da híbrida; a híbrida, o pisão simples da humana */
const ALT = { humano: ['Fd'], hibrido: ['F3'] };
/** durações de locomoção do guia da Besta */
const LOCO = {
  humano: { idle: 120, walk: 48, run: 32, sprint: 18, brake: 24, jump: 24, land: 20, crouch: 18, rise: 18 },
  hibrido: { idle: 108, walk: 44, run: 30, sprint: 18, brake: 26, jump: 26, land: 24, crouch: 20, rise: 20 },
};
const FING = ['index', 'middle', 'ring', 'pinky'];

export function bestaBipedAnims(rest, form) {
  const hyb = form === 'hibrido';
  let K = null;
  const src = bipedAnims(rest, form, { alt: new Set(ALT[form]), extend: (k) => { K = k; } });
  const MS = MOVES[form].byKey, MB = MOVES_B[form].byKey;
  const { G, GA, ST, CR, CG, AIR, CLUTCH, fists, open, life, legs, arm, mix, keyed, env, smooth, TAU, ease3, jab, cross, upper, upperPrep, heelUp, kickBack, xfade, gait, runO, walkO, overlayUpper } = K;
  const B = {};
  const def = (name, ticks, fn, loop = false) => { B[name] = { name, ticks, loop, fn }; };
  const act = (key) => { const m = MB[key]; return { m, p: m.ph[0], a: m.ph[0] + m.ph[1], T: m.total }; };
  /** mãos em garra (troca o punho fechado pela mão aberta com garras curvas) */
  const claws = (P, k = 0.3) => { for (const n of Object.keys(P.r)) if (FING.some((f) => n.startsWith(f))) delete P.r[n]; open(P, k); };
  const tailSw = (P, y, x = 0) => { P.rot('tail1', x, y, 0); P.rot('tail2', x * 0.7, y * 0.8, 0); P.rot('tail3', x * 0.5, y * 0.6, 0); };

  // ---------------------------------------------------------------- 02 locomoção, defesa, reações e dash
  for (const n of ['back', 'fall', 'crouchIdle', 'guardHigh', 'guardLow', 'blockHit', 'launched', 'victory', 'swim', 'T_out', 'T_in', 'awaken', 'fatalEntry', 'fatalPre']) B[n] = src[n];
  for (const [n, tk] of Object.entries(LOCO[form])) B[n] = retime(src[n], tk);
  B.idle = retime(src.idle, LOCO[form].idle);
  B.hitLight = retime(src.hitLight, 14); B.hitHeavy = retime(src.hitHeavy, 24); B.guardBreak = retime(src.guardBreak, 36); B.parry = retime(src.parry, 6);
  B.knockdown = segWarp(src.knockdown, [0, 30], [0, 30]); // derrubada 30 ticks (permanência pela lógica)
  B.getUp = segWarp(src.knockdown, [30, 72], [0, 36], 'getUp'); // levantar 36 ticks: mão/joelho no chão
  B.ko = segWarp(src.ko, [0, 20, 62, 120], [0, 16, 48, 90]); // perda de apoio em 48 ticks
  for (const d of ['n', 'f', 'b', 'u', 'd']) B['dash_' + d] = phaseWarp(src['dash_' + d], DASH[d].ticks, DASH_B[d].ticks);

  // ---------------------------------------------------------------- 03 golpes físicos
  for (const [key, from] of Object.entries(PHYS_SRC[form])) if (from) B[key] = phaseWarp(src[from], MS[from].ph, MB[key].ph, key);
  if (hyb) { const au = B.Au; B.Au = { ...au, fn: (t, P, c) => { au.fn(t, P, c); claws(P, 0.35); } }; } // gancho de garra
  // joelhada (humana Fu: apoio firme, braços equilibram; híbrida Fu: impulsiona o quadril)
  { const { p, a, T } = act('Fu'); def('Fu', T, (t, P, c) => {
    life(P, c, 0.3);
    const pull = mix(arm('L', 1, -1.2, -0.32, -0.75), arm('R', -1, -1.15, -0.32, -0.8)); // braços à frente puxam o alvo contra o joelho
    const KN = mix(heelUp(legs(0.04, 0, 0, 0.3, hyb ? 0.78 : 0.7, 0.7, hyb ? 0.06 : 0.03, 0.06), 'L', 0.45), pull, { spine: [-0.14, 0, 0], chest: [-0.05, 0, 0], head: [0.1, 0, 0], hips: [-0.12, 0, 0] });
    keyed(P, t, [[0, G], [p - 5, mix(G, legs(0.04, 0, 0, -0.12, 0, 0.2, -0.1, 0), { spine: [0.12, 0, 0] }, pull)], [p + 1, KN], [a, KN], [a + 6, mix(GA, legs(0.04, 0, 0, 0.1, 0.25, 0.3, -0.04, 0))], [T, G]], ease3);
    fists(P); if (hyb) tailSw(P, 0, -0.25 * env(t, p - 5, a + 6, 5));
  }); }
  if (hyb) {
    const swingR = (pre, hit, base) => [mix(base, arm('R', -1, -0.85, 1.15, -0.55), arm('L', 1, -0.6, -0.3, -2.1), { chest: [0, -0.45 * pre, 0], spine: [0, -0.15 * pre, 0], head: [0, 0.35 * pre, 0] }),
      mix(heelUp(base, 'R', 0.5), arm('R', -1, -1.45, -0.6, -0.25), arm('L', 1, -0.6, -0.3, -2.1), { hips: [0, 0.35 * hit, 0], chest: [0.05, 0.6 * hit, 0], spine: [0.04, 0.2 * hit, 0], head: [0, -0.6 * hit, 0] })];
    const swingL = (pre, hit, base) => [mix(base, arm('L', 1, -0.85, 1.15, -0.55), arm('R', -1, -0.5, -0.3, -2.25), { chest: [0, 0.4 * pre, 0], spine: [0, 0.12 * pre, 0], head: [0, -0.3 * pre, 0] }),
      mix(base, arm('L', 1, -1.45, -0.6, -0.25), arm('R', -1, -0.5, -0.3, -2.25), { hips: [0, -0.3 * hit, 0], chest: [0.05, -0.55 * hit, 0], spine: [0.04, -0.18 * hit, 0], head: [0, 0.55 * hit, 0] })];
    { const { p, a, T } = act('A2'); const [W, H] = swingR(1, 1, ST); def('A2', T, (t, P, c) => { // garra cruzada (direita)
      life(P, c, 0.3); keyed(P, t, [[0, G], [p - 3, W], [p + 2, H], [a, H], [T, G]], ease3); claws(P); tailSw(P, -0.35 * env(t, p - 3, a + 4, 5));
    }); }
    { const { p, a, T } = act('Af'); const step = legs(0.42, 0, 0, -0.16, 0, 0.5, -0.18, 0.12); const [W, H] = swingR(1.2, 1.25, step); def('Af', T, (t, P, c) => { // passo predatório e garra horizontal
      life(P, c, 0.3); keyed(P, t, [[0, G], [p - 6, mix(legs(0.3, 0.12, 0, -0.2, 0, 0.3, -0.14, 0.05), GA, { spine: [0.2, 0, 0] })], [p - 2, W], [p + 2, H], [a, H], [a + 6, mix(step, GA)], [T, G]], ease3); claws(P); tailSw(P, -0.4 * env(t, p - 4, a + 6, 5), -0.15 * env(t, 0, p, 4));
    }); }
    { const { p, a, T } = act('Ab'); const back = legs(0.06, 0, 0, -0.34, 0, 0.22, -0.12, -0.08); const [W, H] = swingL(1, 1, back); def('Ab', T, (t, P, c) => { // recua com base firme e corta de volta
      life(P, c, 0.3); keyed(P, t, [[0, G], [p - 4, W], [p + 2, H], [a, H], [T, G]], ease3); claws(P); tailSw(P, 0.35 * env(t, p - 4, a + 4, 5));
    }); }
    { const { p, a, T } = act('Ad'); def('Ad', T, (t, P, c) => { // agacha e varre as garras junto ao piso
      life(P, c, 0.3);
      const W = mix(CR, arm('R', -1, -0.25, 0.95, -0.4), arm('L', 1, -0.8, -0.15, -1.9), { spine: [0.3, -0.3, 0], chest: [0.1, -0.35, 0], head: [-0.15, 0.3, 0] });
      const H = mix(CR, arm('R', -1, -0.55, -0.7, -0.15), arm('L', 1, -0.8, -0.15, -1.9), { spine: [0.42, 0.3, 0], chest: [0.12, 0.45, 0], head: [-0.25, -0.35, 0] });
      keyed(P, t, [[0, G], [p - 3, W], [p + 2, H], [a, H], [T, CG]], ease3); claws(P); tailSw(P, -0.3 * env(t, p - 3, a + 3, 4), 0.2 * env(t, 0, T, 5));
    }); }
    { const { p, a, T } = act('Aair'); def('Aair', T, (t, P, c) => { // cruza os braços e abre um corte descendente único
      life(P, c, 0.3);
      const X = mix(AIR, arm('L', 1, -2.35, -0.55, -1.1), arm('R', -1, -2.35, -0.55, -1.1), { spine: [-0.2, 0, 0], head: [0.1, 0, 0] });
      const O = mix(AIR, arm('L', 1, -0.55, 0.85, -0.2), arm('R', -1, -0.55, 0.85, -0.2), { spine: [0.38, 0, 0], head: [-0.28, 0, 0] }, legs(-0.05, 0.3, 0.3, -0.2, 0.25, 0.4, 0, 0));
      keyed(P, t, [[0, AIR], [p - 2, X], [p + 3, O], [a, O], [T, AIR]], ease3); claws(P); tailSw(P, 0, 0.3 * env(t, p, a + 4, 4));
    }); }
    { const { p, a, T } = act('F2'); def('F2', T, (t, P, c) => { // joelhada circular (direita): quadril gira, cauda estabiliza
      life(P, c, 0.3);
      const KN = mix(GA, legs(0.12, 0, 0.1, 0.32, 0.64, 0.65, -0.04, 0), { hips: [0, 0.85, 0], spine: [-0.06, -0.25, -0.15], chest: [0, -0.3, 0], head: [0, -0.6, 0.1], thigh_R: [0, 0, -0.55] });
      keyed(P, t, [[0, G], [p - 6, mix(GA, legs(0.14, 0, 0.1, 0.1, 0.42, 0.2, -0.08, 0), { hips: [0, 0.45, 0], chest: [0, -0.2, 0], head: [0, -0.4, 0], thigh_R: [0, 0, -0.3] })], [p + 1, KN], [a, KN], [a + 6, mix(GA, legs(0.12, 0, 0, 0.15, 0.35, 0.2, -0.08, 0), { hips: [0, 0.35, 0] })], [T, G]], ease3);
      fists(P); tailSw(P, -0.5 * env(t, p - 6, a + 6, 6));
    }); }
  }

  // ---------------------------------------------------------------- 04 especiais
  const S = (k) => MB[k];
  /** golpe longo da mão direita (cruzado com quadril) */
  const longCross = (k = 1) => mix(arm('R', -1, -1.58, -0.18, -0.04), arm('L', 1, -0.7, -0.2, -2.0), { hips: [0, 0.4 * k, 0], chest: [0.05, 0.52 * k, 0], spine: [0.06, 0.2 * k, 0], head: [0, -0.62 * k, 0] });
  /** postura de feixe: braços à frente (both = as duas mãos) */
  const beamArms = (both) => both ? mix(arm('L', 1, -1.5, -0.32, -0.12), arm('R', -1, -1.5, -0.32, -0.12)) : mix(arm('R', -1, -1.52, -0.1, -0.08), arm('L', 1, -1.35, -0.45, -0.35));
  const WIDE = { thigh_L: [0, 0, 0.12], thigh_R: [0, 0, -0.12] };
  /** gancho ascendente com salto (Ascensão Carmesim / Ruptura dos Céus) */
  const risingHook = (m) => (t, P, c) => {
    const p = m.ph[0], a = p + m.ph[1], T = m.total, lt = c.land ?? p + 25;
    life(P, c, 0.3);
    const LOAD = mix(legs(0.16, 0, 0, -0.2, 0, 0.25, -0.3, 0), upperPrep('R', -1), arm('L', 1, -0.75, -0.15, -1.85), { spine: [0.28, 0, 0], chest: [0.12, -0.35, 0], head: [-0.2, 0.2, 0] });
    const HOOK = mix(legs(0.05, 0.12, 0.55, -0.08, 0.06, 0.6, 0.06, 0), upper('R', -1), arm('L', 1, -0.5, 0.4, -1.4), { spine: [-0.3, 0, 0], head: [0.15, 0, 0] });
    keyed(P, t, [[0, G], [7, mix(CR, GA)], [13, LOAD], [p, mix(LOAD, legs(0, 0, 0, 0, 0, 0, 0.06, 0))], [p + 4, HOOK], [a, mix(HOOK, arm('R', -1, -0.3, 0, 0))], [Math.max(a + 2, lt - 2), mix(AIR, arm('R', -1, -1.6, 0.3, -0.6))],
      [lt + 3, mix(legs(0.16, 0, 0, -0.18, 0, 0.2, -0.3, 0), { spine: [0.3, 0, 0], head: [-0.2, 0, 0] }, GA)], [Math.max(lt + 4, T - 1), G]], ease3);
    if (hyb) { claws(P, 0.35); tailSw(P, 0, -0.35 * env(t, 8, p + 2, 5) + 0.3 * env(t, p, lt, 4)); } else fists(P);
  };
  /** rajada concentrada (Aniquilação Bestial: mão direita guia; Canhão da Fúria: duas mãos e peito) */
  const beamPose = (m, both) => (t, P, c) => {
    const p = m.ph[0], a = p + m.ph[1], T = m.total;
    life(P, c, 0.3);
    const BASE = mix(legs(0.28, 0, 0, -0.32, 0, 0.3, -0.18, 0), WIDE);
    const CUP = mix(BASE, arm('L', 1, -0.55, -0.55, -1.55), arm('R', -1, -0.4, -0.6, -1.6), { hips: [0, -0.35, 0], chest: [0.08, -0.45, 0], spine: [0.1, -0.15, 0], head: [-0.05, 0.4, 0] });
    const OPEN = mix(BASE, arm('L', 1, -0.5, 0.9, -0.6), arm('R', -1, -0.5, 0.9, -0.6), { chest: [-0.15, 0, 0], head: [-0.1, 0, 0] });
    const COMP = both ? mix(BASE, arm('L', 1, -0.75, -0.5, -1.9), arm('R', -1, -0.75, -0.5, -1.9), { spine: [0.2, 0, 0], chest: [0.12, 0, 0] }) : mix(CUP, { spine: [0.08, 0, 0] }, arm('L', 1, -0.1, -0.1, -0.25), arm('R', -1, -0.1, -0.1, -0.25));
    const AIM = mix(BASE, { spine: [0.12, 0, 0], chest: [0.06, both ? 0 : 0.25, 0], head: [-0.06, both ? 0 : -0.25, 0] }, both ? arm('L', 1, -1.15, -0.4, -0.8) : mix(arm('R', -1, -1.1, -0.2, -0.75), arm('L', 1, -1.05, -0.4, -0.95)));
    const FIRE = mix(BASE, beamArms(both), { spine: [0.05, 0, 0], chest: [0, both ? 0 : 0.3, 0], head: [-0.05, both ? 0 : -0.3, 0] });
    keyed(P, t, [[0, G], [12, both ? OPEN : CUP], [24, COMP], [p - 1, AIM], [p + 4, FIRE], [a - 1, mix(FIRE, { '@hips': [0, 0, -0.03] })], [a + 12, mix(BASE, GA, { spine: [0.1, 0, 0] })], [T, G]], ease3);
    const rec = env(t, p + 4, a, 2) * Math.sin(t * 1.9) * 0.012; P.pos('hips', 0, 0, -rec); P.rot('chest', -rec * 2, 0, 0);
    t > 6 && t < a + 8 ? (hyb ? claws(P, 0.15) : open(P, 0.12)) : (hyb ? claws(P) : fists(P));
    if (hyb) tailSw(P, 0, -0.3 * env(t, p, a, 4));
  };
  /** contra-ataque reativo: guarda cruzada; com gatilho, cede os ombros, gira e responde */
  const counter = (m, answer, hold) => (t, P, c) => {
    const p = m.ph[0], T = m.total, e = m.events[0], tr = c.trig;
    life(P, c, 0.3);
    const keys = [[0, G], [Math.round(p / 2), mix(ST, hold, { spine: [0.06, 0, 0] })], [p - 1, mix(ST, legs(0, 0, 0, 0, 0, 0, -0.06, 0), hold, { spine: [0.1, 0, 0] })]];
    if (tr != null) {
      const d = e.kick.delay, end = tr + d + e.kick.dur;
      keys.push([tr, mix(ST, hold, legs(0, 0, 0, 0, 0, 0, -0.06, 0), { spine: [0.1, 0, 0] })], [tr + 2, mix(ST, hold, legs(0, 0, 0, -0.05, 0, 0, -0.1, -0.06), { spine: [-0.1, 0, 0], chest: [-0.12, -0.3, 0] })], [tr + d, answer], [end, answer], [Math.min(T - 8, end + 10), mix(G, { spine: [0.05, 0, 0] })], [T, G]);
    } else keys.push([e.to, mix(ST, hold, { spine: [0.1, 0, 0] })], [T, G]);
    keyed(P, t, keys, ease3);
  };
  const XARMS = mix(arm('L', 1, -1.4, -0.75, -1.75), arm('R', -1, -1.3, -0.7, -1.85), { head: [0.12, 0, 0] });
  /** corrida de investida com pose de tronco (ombro/braços) sobreposta, de t0 a t1 */
  const dashRun = (Q, t, t0, rate, U, lean = 0.42) => {
    gait(Q, (Math.max(0, t - t0) / rate) * TAU, { ...runO, armA: 0, lean });
    const O = new Q.constructor(); keyed(O, 0, [[0, U]]); overlayUpper(Q, O, 1); Q.pos('hips', 0, -0.05, 0.05);
  };

  if (!hyb) {
    { const m = S('S1'); def('S1', m.total, (t, P, c) => { // Punho da Fúria
      life(P, c, 0.3);
      const BASE = mix(legs(0.3, 0, 0, -0.3, 0, 0.25, -0.14, 0.02), WIDE);
      const HIT = mix(heelUp(legs(0.42, 0, 0, -0.3, 0, 0.2, -0.18, 0.12), 'R', 0.55), WIDE, longCross(1.15));
      keyed(P, t, [[0, G], [4, mix(BASE, GA, arm('R', -1, 0.35, 0.25, -2.2), { chest: [0, -0.3, 0], head: [0, 0.3, 0] })], [9, mix(BASE, GA, arm('R', -1, 0.45, 0.3, -2.3), { hips: [0, -0.35, 0], chest: [0.05, -0.5, 0], head: [0, 0.45, 0] })],
        [13, mix(BASE, arm('R', -1, -0.6, 0.1, -1.6), arm('L', 1, -0.7, -0.15, -2.0), { hips: [0, 0.1, 0], chest: [0.04, 0.15, 0] })], [17, HIT], [19, HIT], [21, mix(HIT, arm('R', -1, 0.2, 0, -0.6))], [29, mix(BASE, GA, { chest: [0, 0.15, 0] })], [39, G]], ease3);
      fists(P);
    }); }
    { const m = S('S2'); def('S2', m.total, (t, P, c) => { // Avanço do Predador: investida, captura, giro com o alvo e arremesso
      life(P, c, 0.3);
      const SH = mix(arm('R', -1, -0.3, -0.35, -2.3), arm('L', 1, -0.7, -0.2, -2.1), { hips: [0, 0.5, 0], chest: [0.15, 0.5, 0], spine: [0.35, 0.1, 0], head: [-0.3, -0.55, 0] });
      const GRAB = mix(legs(0.42, 0, 0, -0.3, 0, 0.5, -0.2, 0.1), arm('L', 1, -1.3, -0.3, -0.5), arm('R', -1, -1.3, -0.3, -0.5), { spine: [0.3, 0, 0], head: [-0.2, 0, 0] });
      const HOLD = (y) => mix(legs(0.3, 0, 0, -0.3, 0, 0.3, -0.22, 0), arm('L', 1, -1.75, -0.2, -0.9), arm('R', -1, -1.75, -0.2, -0.9), { hips: [0, y, 0], chest: [-0.1, y * 0.5, 0], spine: [-0.08, 0, 0] });
      const THROW = mix(legs(0.35, 0, 0, -0.32, 0, 0.4, -0.16, 0.06), arm('L', 1, -1.2, 0.6, -0.2), arm('R', -1, -1.3, 0.5, -0.2), { hips: [0, 0.5, 0], chest: [0.1, 0.6, 0], spine: [0.2, 0.2, 0], head: [-0.1, -0.5, 0] });
      xfade(P, c, smooth(15, 19, t) * (1 - smooth(27, 30, t)),
        (Q) => keyed(Q, t, [[0, G], [6, mix(CR, GA, { chest: [0, -0.3, 0] })], [12, mix(legs(0.2, 0, 0, -0.35, 0.05, 0.8, -0.2, 0.06), SH)], [17, mix(legs(0.3, 0.05, 0, -0.45, 0, 0.8, -0.18, 0.06), SH)], [28, GRAB], [29, GRAB], [36, HOLD(-0.9)], [43, HOLD(-1.7)], [45, THROW], [48, THROW], [50, mix(legs(0.42, 0, 0, -0.3, 0, 0.3, -0.18, -0.02), GA)], [62, mix(G, legs(0.1, 0, 0, -0.1, 0, 0.1, -0.06, 0))], [76, G]], ease3),
        (Q) => dashRun(Q, t, 15, 9.5, SH));
      t >= 27 && t < 46 ? open(P, 0.55) : fists(P);
    }); }
    { const m = S('S3'); def('S3', m.total, counter(m, mix(heelUp(legs(0.38, 0, 0, -0.28, 0, 0.2, -0.16, 0.1), 'R', 0.55), longCross(1.2)), XARMS)); B.S3.fn = ((f) => (t, P, c) => { f(t, P, c); fists(P); })(B.S3.fn); }
    { const m = S('S4'); def('S4', m.total, risingHook(m)); }
    { const m = S('S5'); def('S5', m.total, (t, P, c) => { // Colapso Continental: ergue os dois punhos e esmaga o solo
      life(P, c, 0.3);
      const UP = mix(legs(0.3, 0, 0, -0.3, 0, 0.2, -0.04, 0), WIDE, arm('L', 1, -2.85, 0.25, -0.9), arm('R', -1, -2.85, 0.25, -0.9), { spine: [-0.18, 0, 0], chest: [-0.12, 0, 0], head: [-0.1, 0, 0] });
      const SMASH = mix(legs(0.32, 0, 0, -0.32, 0, 0.3, -0.5, 0.02), WIDE, arm('L', 1, -0.75, 0.15, -0.15), arm('R', -1, -0.75, 0.15, -0.15), { spine: [0.75, 0, 0], chest: [0.25, 0, 0], head: [-0.4, 0, 0] });
      keyed(P, t, [[0, G], [7, mix(legs(0.3, 0, 0, -0.3, 0, 0.2, -0.1, 0), WIDE, GA)], [16, UP], [21, mix(UP, { spine: [-0.1, 0, 0] })], [26, mix(SMASH, { spine: [-0.2, 0, 0] }, arm('L', 1, -0.6, 0, 0), arm('R', -1, -0.6, 0, 0))], [28, SMASH], [36, mix(SMASH, { '@hips': [0, -0.02, 0] })], [50, mix(legs(0.3, 0, 0, -0.3, 0, 0.2, -0.22, 0), WIDE, GA, { spine: [0.2, 0, 0] })], [63, G]], ease3);
      fists(P);
    }); }
    { const m = S('S6'); def('S6', m.total, beamPose(m, false)); }
    { const m = S('S7'); def('S7', m.total, (t, P, c) => { // Queda do Tirano: mergulho corporal com os punhos à frente
      life(P, c, 0.3);
      const lt = c.land ?? 28;
      const TUCK = mix(legs(0.16, 0.6, 0.3, 0.08, 0.58, 0.3, 0.05, 0), arm('L', 1, -0.9, -0.3, -1.9), arm('R', -1, -0.9, -0.3, -1.9), { spine: [0.3, 0, 0], head: [-0.2, 0, 0] });
      const DIVE = mix(legs(0.1, 0.25, 0.4, -0.1, 0.2, 0.5, 0.05, 0), arm('L', 1, -1.25, 0.15, -0.35), arm('R', -1, -1.25, 0.15, -0.35), { root: [0.55, 0, 0], spine: [0.15, 0, 0], head: [-0.45, 0, 0] });
      const IMPACT = mix(legs(0.25, 0, 0, -0.25, 0, 0.3, -0.48, 0.02), WIDE, arm('L', 1, -0.65, 0.3, -0.25), arm('R', -1, -0.65, 0.3, -0.25), { spine: [0.6, 0, 0], head: [-0.35, 0, 0] });
      keyed(P, t, [[0, AIR], [6, TUCK], [12, mix(TUCK, { spine: [0.15, 0, 0] })], [Math.max(15, lt - 3), DIVE], [lt + 2, IMPACT], [Math.min(lt + 16, 50), mix(legs(0.25, 0, 0, -0.25, 0, 0.3, -0.3, 0), WIDE, GA, { spine: [0.3, 0, 0] })], [59, G]], ease3);
      fists(P);
    }); }
  } else {
    { const m = S('S1'); def('S1', m.total, (t, P, c) => { // Massacre Predatório: soco, garra cruzada, cotovelada, cabeçada
      life(P, c, 0.3);
      const LOW = mix(legs(0.28, 0, 0, -0.3, 0, 0.3, -0.22, 0.02), { spine: [0.18, 0, 0] });
      const PUNCH = mix(legs(0.36, 0, 0, -0.3, 0, 0.3, -0.18, 0.06), jab);
      const CLAWW = mix(LOW, arm('R', -1, -0.85, 1.15, -0.55), arm('L', 1, -0.6, -0.3, -2.1), { chest: [0, -0.45, 0], head: [0, 0.35, 0] });
      const CLAWH = mix(heelUp(legs(0.4, 0, 0, -0.3, 0, 0.3, -0.16, 0.08), 'R', 0.5), arm('R', -1, -1.45, -0.6, -0.25), arm('L', 1, -0.6, -0.3, -2.1), { hips: [0, 0.35, 0], chest: [0.05, 0.6, 0], head: [0, -0.6, 0] });
      const ELBW = mix(legs(0.42, 0, 0, -0.2, 0, 0.5, -0.2, 0.1), arm('L', 1, -1.5, -0.6, -2.45, -0.4), arm('R', -1, -0.5, -0.3, -2.2), { hips: [0, -0.4, 0], chest: [0.2, -0.55, 0], spine: [0.15, -0.15, 0], head: [-0.15, 0.7, 0] });
      const HEADP = mix(legs(0.3, 0, 0, -0.3, 0, 0.3, -0.12, -0.06), GA, { spine: [-0.2, 0, 0], chest: [-0.12, 0, 0], neck: [-0.15, 0, 0], head: [-0.3, 0, 0] });
      const HEADB = mix(legs(0.48, 0, 0, -0.25, 0, 0.6, -0.2, 0.14), GA, arm('L', 1, -1.1, -0.2, -1.2), arm('R', -1, -1.1, -0.2, -1.2), { spine: [0.42, 0, 0], chest: [0.15, 0, 0], neck: [0.12, 0, 0], head: [0.15, 0, 0] });
      keyed(P, t, [[0, G], [7, mix(LOW, arm('L', 1, -0.6, 0.6, -1.0), arm('R', -1, -0.6, 0.6, -1.0))], [14, mix(LOW, GA, { chest: [0, -0.25, 0] })],
        [22, PUNCH], [25, PUNCH], [29, CLAWW], [33, CLAWH], [36, CLAWH], [39, mix(LOW, GA, arm('L', 1, -0.3, 0.3, -2.3), { chest: [0.05, 0.4, 0] })], [43, ELBW], [46, ELBW],
        [50, HEADP], [55, HEADB], [58, HEADB], [64, mix(LOW, GA)], [74, mix(G, legs(0.1, 0, 0, -0.08, 0, 0.1, -0.06, 0))], [91, G]], ease3);
      t >= 27 && t < 38 ? claws(P) : fists(P, 0.6);
      tailSw(P, 0.3 * env(t, 20, 27, 3) - 0.4 * env(t, 29, 38, 3) + 0.35 * env(t, 40, 48, 3), -0.3 * env(t, 50, 60, 3));
    }); }
    { const m = S('S2'); def('S2', m.total, (t, P, c) => { // Caçada Implacável: bote, captura, baixa o peso e esmaga
      life(P, c, 0.3);
      const SH = mix(arm('L', 1, -0.9, -0.2, -1.3), arm('R', -1, -0.9, -0.2, -1.3), { spine: [0.5, 0, 0], chest: [0.15, 0, 0], head: [-0.45, 0, 0] });
      const GRAB = mix(legs(0.45, 0, 0, -0.3, 0, 0.6, -0.28, 0.1), arm('L', 1, -1.25, 0.15, -0.4), arm('R', -1, -1.25, 0.15, -0.4), { spine: [0.42, 0, 0], head: [-0.3, 0, 0] });
      const PRESS = mix(legs(0.4, 0, 0, -0.35, 0, 0.6, -0.42, 0.08), arm('L', 1, -0.95, 0.1, -0.6), arm('R', -1, -0.95, 0.1, -0.6), { spine: [0.55, 0, 0], head: [-0.35, 0, 0] });
      const CRUSH = mix(legs(0.42, 0, 0, -0.35, 0, 0.7, -0.62, 0.1), arm('L', 1, -0.5, 0.2, -0.2), arm('R', -1, -0.5, 0.2, -0.2), { spine: [0.85, 0, 0], chest: [0.2, 0, 0], head: [-0.5, 0, 0] });
      xfade(P, c, smooth(15, 19, t) * (1 - smooth(26, 29, t)),
        (Q) => keyed(Q, t, [[0, G], [6, mix(CR, arm('L', 1, -0.3, -0.3, -2.3), arm('R', -1, -0.3, -0.3, -2.3), { spine: [0.35, 0, 0] })], [13, mix(legs(0.2, 0, 0, -0.35, 0.05, 0.8, -0.32, 0.04), SH)], [17, mix(legs(0.3, 0.05, 0, -0.45, 0, 0.8, -0.24, 0.06), SH)], [28, GRAB], [30, GRAB], [40, PRESS], [43, CRUSH], [48, CRUSH], [50, mix(CRUSH, arm('L', 1, -0.2, 0.4, 0), arm('R', -1, -0.2, 0.4, 0))], [63, mix(legs(0.3, 0, 0, -0.3, 0, 0.3, -0.2, 0), GA, { spine: [0.2, 0, 0] })], [76, G]], ease3),
        (Q) => dashRun(Q, t, 15, 10, SH, 0.5));
      t >= 26 && t < 52 ? claws(P, 0.25) : claws(P, 0.7);
      tailSw(P, 0, 0.3 * env(t, 15, 30, 4) - 0.3 * env(t, 40, 50, 3));
    }); }
    { const m = S('S3'); def('S3', m.total, (t, P, c) => { // Dominação Absoluta: antebraços unidos; com gatilho, prende, gira o quadril e projeta
      const HOLD = mix(arm('L', 1, -1.5, -0.85, -1.9), arm('R', -1, -1.45, -0.85, -1.95), { head: [0.15, 0, 0] });
      const THROW = mix(legs(0.3, 0, 0, -0.35, 0, 0.4, -0.2, 0.02), arm('L', 1, -0.9, 0.9, -0.3), arm('R', -1, -1.6, 0.4, -0.4), { hips: [0, -1.1, 0], chest: [0.15, -0.8, 0], spine: [0.25, -0.3, 0], head: [-0.1, 0.9, 0] });
      counter(m, THROW, HOLD)(t, P, c);
      c.trig != null && t >= c.trig && t < c.trig + 14 ? claws(P, 0.3) : claws(P, 0.75);
      tailSw(P, c.trig != null ? 0.5 * env(t, c.trig + 2, c.trig + 20, 4) : 0, -0.2 * env(t, 0, 30, 6));
    }); }
    { const m = S('S4'); def('S4', m.total, risingHook(m)); }
    { const m = S('S5'); def('S5', m.total, (t, P, c) => { // Sepultamento do Tirano: captura, ergue e bate o alvo no solo três vezes
      life(P, c, 0.3);
      const BASE = mix(legs(0.32, 0, 0, -0.32, 0, 0.3, -0.2, 0), WIDE);
      const OPENA = mix(BASE, arm('L', 1, -0.9, 0.9, -0.5), arm('R', -1, -0.9, 0.9, -0.5), { spine: [0.25, 0, 0] });
      const GRAB = mix(BASE, arm('L', 1, -1.3, -0.1, -0.5), arm('R', -1, -1.3, -0.1, -0.5), { spine: [0.3, 0, 0], head: [-0.2, 0, 0] });
      const LIFT = (y = 0) => mix(BASE, legs(0, 0, 0, 0, 0, 0, 0.06, 0), arm('L', 1, -2.75, 0.15, -0.55), arm('R', -1, -2.75, 0.15, -0.55), { hips: [0, y, 0], spine: [-0.25, y * 0.3, 0], chest: [-0.15, 0, 0], head: [0.1, 0, 0] });
      const SLAM = (k = 1) => mix(BASE, legs(0, 0, 0, 0, 0, 0, -0.3 * k, 0.02), arm('L', 1, -0.75, 0.1, -0.15), arm('R', -1, -0.75, 0.1, -0.15), { spine: [0.75 * k, 0, 0], chest: [0.2, 0, 0], head: [-0.4, 0, 0] });
      keyed(P, t, [[0, G], [10, mix(OPENA, legs(0, 0, 0, 0, 0, 0, -0.1, 0))], [20, mix(OPENA, { spine: [0.1, 0, 0] })], [28, GRAB], [31, GRAB], [38, LIFT()], [41, LIFT(0.1)], [42, SLAM()], [46, SLAM()], [53, LIFT(-0.5)], [57, LIFT(-0.6)], [58, SLAM()], [62, SLAM()],
        [70, LIFT(0.2)], [73, LIFT(0.25)], [74, SLAM(1.25)], [77, SLAM(1.25)], [80, mix(SLAM(1), arm('L', 1, -0.2, 0.5, 0), arm('R', -1, -0.2, 0.5, 0))], [96, mix(BASE, GA, { spine: [0.15, 0, 0] })], [116, G]], ease3);
      t >= 8 && t < 82 ? claws(P, 0.3) : fists(P, 0.7);
      tailSw(P, 0.3 * env(t, 43, 58, 4) - 0.3 * env(t, 59, 74, 4), -0.35 * (env(t, 40, 46, 2) + env(t, 56, 62, 2) + env(t, 72, 80, 2)));
    }); }
    { const m = S('S6'); def('S6', m.total, beamPose(m, true)); }
    { const m = S('S7'); def('S7', m.total, (t, P, c) => { // Esmagamento Celestial: captura aérea e queda vertical com o alvo preso
      life(P, c, 0.3);
      const lt = c.land ?? 44;
      const OPENA = mix(AIR, arm('L', 1, -1.6, 0.9, -0.5), arm('R', -1, -1.6, 0.9, -0.5), { spine: [-0.1, 0, 0] });
      const GRAB = mix(legs(0.2, 0.6, 0.3, 0.1, 0.55, 0.3, 0.05, 0), arm('L', 1, -1.45, -0.15, -0.5), arm('R', -1, -1.45, -0.15, -0.5), { spine: [0.25, 0, 0], head: [-0.15, 0, 0] });
      const FALL = mix(legs(0.25, 0.5, 0.3, 0.15, 0.45, 0.3, 0.05, 0), arm('L', 1, -0.75, -0.1, -0.35), arm('R', -1, -0.75, -0.1, -0.35), { spine: [0.45, 0, 0], head: [-0.3, 0, 0] });
      const IMPACT = mix(legs(0.3, 0, 0, -0.3, 0, 0.3, -0.55, 0.04), WIDE, arm('L', 1, -0.55, 0.15, -0.1), arm('R', -1, -0.55, 0.15, -0.1), { spine: [0.8, 0, 0], head: [-0.45, 0, 0] });
      keyed(P, t, [[0, AIR], [6, OPENA], [12, mix(OPENA, legs(0.2, 0.6, 0.3, 0.1, 0.55, 0.3, 0.05, 0))], [16, GRAB], [20, GRAB], [Math.max(24, lt - 4), FALL], [lt + 1, IMPACT], [Math.max(lt + 6, 61), mix(IMPACT, arm('L', 1, -0.1, 0.5, 0), arm('R', -1, -0.1, 0.5, 0))], [75, mix(CR, GA)], [89, G]], ease3);
      t >= 4 && t < 66 ? claws(P, 0.3) : fists(P, 0.7);
      tailSw(P, 0, 0.4 * env(t, 14, lt, 4) - 0.3 * env(t, lt, lt + 14, 3));
    }); }
  }
  return B;
}
