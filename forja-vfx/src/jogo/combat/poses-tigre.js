// Coreografias das formas bípedes do Tigre Branco (humana e híbrida), em ticks de 60 Hz, a partir das
// poses-chave do guia V5.1 do Tigre. A base (postura, guarda, IK das pernas) é a das formas bípedes; os golpes
// equivalentes são reaproveitados por distorção de tempo em fases e os golpes próprios (garras, cortes de
// metal celestial, os 14 especiais FP-11-H/I e o fatal de 540 ticks sem troca de forma) têm coreografia
// própria. Cortes: o membro vem de fora para dentro com o tronco girando e a outra mão protege o rosto.
import { bipedAnims } from './poses-biped.js';
import { MOVES, DASH } from './moves.js';
import { MOVES_T, DASH_T_FORM } from './moves-tigre.js';
import { retime, segWarp, phaseWarp } from './poses-besta.js';

/** golpes físicos do Tigre: origem nas coreografias equivalentes da mesma forma (null = coreografia própria) */
const PHYS_SRC = {
  humano: { A1: 'A1', A2: 'A2', A3: 'A3', Af: 'Af', Ab: null, Au: 'Au', Ad: 'Ad', Aair: null, F1: 'F1', F2: 'F2', F3: 'Ff', Ff: null, Fb: 'Fb', Fu: 'Fu', Fd: 'Fd', Fair: 'Fair' },
  hibrido: { A1: 'A1', A2: null, A3: null, Af: null, Ab: null, Au: 'Au', Ad: null, Aair: null, F1: 'F1', F2: 'F2', F3: null, Ff: 'Ff', Fb: 'Fb', Fu: 'Fu', Fd: 'Fd', Fair: 'Fair' },
};
/** variantes trocadas: a humana usa a rasteira circular e a voadora de pé dianteiro; a híbrida, o chute frontal e o chute alto */
const ALT = { humano: ['Fd', 'Fair'], hibrido: ['Ff', 'Fu'] };
/** durações de locomoção do guia do Tigre */
const LOCO = {
  humano: { idle: 120, walk: 48, run: 28, sprint: 16, brake: 20, jump: 24, land: 18, crouch: 16, rise: 16 },
  hibrido: { idle: 108, walk: 44, run: 26, sprint: 15, brake: 20, jump: 24, land: 20, crouch: 16, rise: 16 },
};
const FING = ['index', 'middle', 'ring', 'pinky'];
export const FATAL_CUTS = [128, 144, 160, 176, 192, 208, 224];

export function tigreBipedAnims(rest, form) {
  const hyb = form === 'hibrido';
  let K = null;
  const src = bipedAnims(rest, form, { alt: new Set(ALT[form]), extend: (k) => { K = k; } });
  const MS = MOVES[form].byKey, MT = MOVES_T[form].byKey;
  const { G, GA, ST, CR, CG, AIR, CLUTCH, ERUPT, fists, open, life, legs, arm, mix, keyed, env, smooth, ease3, heelUp, kickBack, xfade, gait, runO, overlayUpper, TAU } = K;
  const B = {};
  const def = (name, ticks, fn, loop = false) => { B[name] = { name, ticks, loop, fn }; };
  const act = (key) => { const m = MT[key]; return { m, p: m.ph[0], a: m.ph[0] + m.ph[1], T: m.total }; };
  /** mãos em garra: dedos abertos e curvos (híbrida: garras douradas à mostra) */
  const claws = (P, k = 0.3) => { for (const n of Object.keys(P.r)) if (FING.some((f) => n.startsWith(f))) delete P.r[n]; open(P, k); };
  const tailSw = (P, y, x = 0) => { if (!hyb) return; P.rot('tail1', x, y, 0); P.rot('tail2', x * 0.7, y * 0.8, 0); P.rot('tail3', x * 0.5, y * 0.6, 0); };
  const hands = (P, on, k) => (on ? claws(P, k ?? (hyb ? 0.3 : 0.18)) : fists(P));
  const WIDE = { thigh_L: [0, 0, 0.12], thigh_R: [0, 0, -0.12] };
  /** guarda da outra mão (protege o rosto) */
  const guardOf = (S) => (S === 'L' ? arm('R', -1, -0.55, -0.32, -2.15) : arm('L', 1, -0.7, -0.32, -2.05));
  /**
   * corte de garra: [preparação, contato] para a mão S. kind: d (diagonal descendente), h (horizontal),
   * u (ascendente), r (reverso, costas da mão para fora), l (baixo, rente ao piso), a (alto, por cima)
   */
  const slash = (S, kind, base = ST, k = 1) => {
    const s = S === 'L' ? 1 : -1, tw = S === 'R' ? 1 : -1;
    const A = {
      d: [arm(S, s, -2.45, 0.55, -0.85), arm(S, s, -0.95, -0.55, -0.18)],
      h: [arm(S, s, -0.85, 1.15, -0.55), arm(S, s, -1.45, -0.6, -0.25)],
      u: [arm(S, s, -0.25, 0.35, -0.5), arm(S, s, -2.35, -0.25, -0.35)],
      r: [arm(S, s, -1.35, -0.75, -1.4), arm(S, s, -1.5, 0.22, -0.06)], // revés: contato à frente, no meio do arco
      l: [arm(S, s, -0.35, 0.9, -0.4), arm(S, s, -0.6, -0.7, -0.12)],
      a: [arm(S, s, -2.7, 0.1, -1.3), arm(S, s, -1.5, -0.2, -0.1)],
    }[kind];
    const sg = kind === 'r' ? -1 : 1, low = kind === 'l', hk = kind === 'r' ? 0.3 : 1; // hk: o revés acerta antes de o tronco completar o giro
    const bw = low ? mix(base, CR) : base;
    const W = mix(bw, A[0], guardOf(S), { chest: [0.04, -0.42 * tw * sg * k, 0], spine: [low ? 0.3 : 0, -0.14 * tw * sg * k, 0], head: [low ? -0.15 : 0, 0.32 * tw * sg * k, 0] });
    const H = mix(heelUp(bw, S === 'R' ? 'R' : 'L', kind === 'h' || kind === 'd' ? 0.45 : 0.2), A[1], guardOf(S), { hips: [0, 0.32 * tw * sg * k * hk, 0], chest: [kind === 'u' ? -0.18 : 0.06, 0.58 * tw * sg * k * hk, 0], spine: [low ? 0.42 : kind === 'u' ? -0.12 : 0.05, 0.2 * tw * sg * k * hk, 0], head: [low ? -0.22 : 0, -0.55 * tw * sg * k * hk, 0] });
    return [W, H];
  };
  /** corte cruzado com as duas mãos: cruza acima da cabeça e abre em X para baixo */
  const XW = (base = ST) => mix(base, arm('L', 1, -2.45, -0.6, -1.1), arm('R', -1, -2.45, -0.6, -1.1), { spine: [-0.14, 0, 0], chest: [-0.1, 0, 0], head: [0.08, 0, 0] });
  const XH = (base = ST) => mix(base, arm('L', 1, -0.75, 0.95, -0.15), arm('R', -1, -0.75, 0.95, -0.15), { spine: [0.32, 0, 0], chest: [0.1, 0, 0], head: [-0.25, 0, 0] });

  // ---------------------------------------------------------------- 02 locomoção, defesa, reações e dash
  for (const n of ['back', 'fall', 'crouchIdle', 'guardHigh', 'guardLow', 'blockHit', 'launched', 'swim', 'T_out', 'T_in', 'fatalEntry']) B[n] = src[n];
  for (const [n, tk] of Object.entries(LOCO[form])) B[n] = retime(src[n], tk);
  B.hitLight = retime(src.hitLight, 14); B.hitHeavy = retime(src.hitHeavy, 26); B.guardBreak = retime(src.guardBreak, 24);
  // aparada: 0 contato, 2 clarão, 4 desvio mínimo do membro, 8 retorno
  def('parry', 8, (t, P, c) => {
    life(P, c, 0.2);
    const DEF = mix(ST, arm('L', 1, -1.35, -0.6, -1.5), arm('R', -1, -0.6, -0.35, -2.1), { chest: [0, -0.2, 0], head: [0.05, 0.15, 0] });
    keyed(P, t, [[0, mix(ST, GA)], [2, DEF], [4, mix(DEF, arm('L', 1, -1.25, 0.15, -1.1), { chest: [0, 0.2, 0] })], [8, mix(ST, GA)]], ease3);
    hands(P, true, 0.15);
  });
  B.knockdown = segWarp(src.knockdown, [0, 30], [0, 22]); // derrubada: 22 ticks até o piso (permanência pela lógica)
  B.getUp = segWarp(src.knockdown, [30, 72], [0, 30], 'getUp'); // levantar 30 ticks: mãos empurram o piso
  B.ko = segWarp(src.ko, [0, 20, 62, 120], [0, 15, 45, 75]); // 45 ticks de perda progressiva de apoio
  for (const d of ['n', 'f', 'b', 'u', 'd']) B['dash_' + d] = phaseWarp(src['dash_' + d], DASH[d].ticks, DASH_T_FORM[form][d].ticks);
  def('victory', 120, (t, P, c) => { // postura marcial firme: garra direita à frente, esquerda no quadril; rugido curto (híbrida)
    life(P, c, 0.4);
    const POSE = mix(legs(0.32, 0, 0, -0.3, 0, 0.25, -0.2, 0.02), arm('R', -1, -1.35, -0.25, -0.55), arm('L', 1, 0.2, 0.55, -1.9), { hips: [0, -0.35, 0], chest: [0.02, 0.3, 0], head: [-0.05, -0.2, 0] });
    const ROAR = mix(POSE, { spine: [-0.12, 0, 0], chest: [-0.15, 0.2, 0], head: [-0.32, -0.1, 0], jaw: [hyb ? 0.45 : 0.15, 0, 0] });
    keyed(P, t, [[0, G], [16, mix(CR, GA)], [30, POSE], [48, hyb ? ROAR : POSE], [78, hyb ? ROAR : mix(POSE, { head: [0.05, -0.25, 0] })], [100, POSE], [119, POSE]], ease3);
    hands(P, true, 0.2); tailSw(P, 0.3 * Math.sin(t / 19), 0.15);
  });
  def('awaken', 39, (t, P, c) => { // 0–10 firmar e abrir mãos; 11–24 sete símbolos acendem; 25–38 linhas convergem nas garras, pulso dourado
    life(P, c, 0.4);
    const OPEN = mix(legs(0.28, 0, 0, -0.28, 0, 0.25, -0.18, 0), WIDE, arm('L', 1, -0.6, 0.85, -0.5), arm('R', -1, -0.6, 0.85, -0.5), { chest: [-0.1, 0, 0], head: [-0.1, 0, 0] });
    const FOCUS = mix(legs(0.28, 0, 0, -0.28, 0, 0.25, -0.24, 0), WIDE, arm('L', 1, -1.25, -0.2, -1.2), arm('R', -1, -1.25, -0.2, -1.2), { spine: [0.12, 0, 0] });
    keyed(P, t, [[0, G], [10, OPEN], [24, mix(OPEN, { chest: [-0.16, 0, 0], head: [-0.18, 0, 0] })], [30, FOCUS], [38, G]], ease3);
    hands(P, true, t > 26 ? 0.4 : 0.15); tailSw(P, 0, 0.3 * env(t, 10, 30, 6));
  });

  // ---------------------------------------------------------------- 03 golpes físicos
  for (const [key, from] of Object.entries(PHYS_SRC[form])) if (from) B[key] = phaseWarp(src[from], MS[from].ph, MT[key].ph, key);
  /** acrescenta garras (e cauda de contrapeso) a uma coreografia reaproveitada */
  const withClaws = (key, k, tail = 0) => { const b = B[key]; if (!b) return; const T = b.ticks; B[key] = { ...b, fn: (t, P, c) => { b.fn(t, P, c); claws(P, k); tailSw(P, tail * env(t, 0, T, 6)); } }; };
  const withOpen = (key, k) => { const b = B[key]; B[key] = { ...b, fn: (t, P, c) => { b.fn(t, P, c); open(P, k); } }; };
  /** golpe de garra genérico: preparação → contato → retorno, com cauda compensando */
  const clawMove = (key, S, kind, { base = ST, step = null, pre = 4 } = {}) => {
    const { p, a, T } = act(key), [W, H] = slash(S, kind, step || base);
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      keyed(P, t, [[0, kind === 'l' && c.crouched ? CG : G], [p - pre, W], [p + 2, H], [a, H], [T, kind === 'l' ? CG : G]], ease3);
      claws(P); tailSw(P, (S === 'R' ? -0.4 : 0.4) * env(t, p - pre, a + 4, 5), kind === 'l' ? 0.25 * env(t, 0, T, 5) : 0);
    });
  };
  if (!hyb) {
    withClaws('A3', 0.25); withOpen('Af', 0.05); withClaws('Ad', 0.25);
    clawMove('Ab', 'L', 'h', { step: legs(0.04, 0, 0, -0.36, 0, 0.22, -0.12, -0.08) }); // recua o pé traseiro e corta na horizontal
    { const { p, a, T } = act('Aair'); def('Aair', T, (t, P, c) => { // cruza os antebraços e abre em X
      life(P, c, 0.3);
      keyed(P, t, [[0, AIR], [p - 3, XW(AIR)], [p + 2, mix(XH(AIR), legs(-0.05, 0.3, 0.3, -0.2, 0.25, 0.4, 0, 0))], [a, XH(AIR)], [T, AIR]], ease3); claws(P);
    }); }
    { const { p, a, T } = act('Ff'); def('Ff', T, (t, P, c) => { // chute frontal duplo: recolhe o joelho e repete sem plantar o pé
      life(P, c, 0.3);
      const CH = mix(GA, legs(0.3, 0, 0, 0.3, 0.62, -0.2, -0.06, 0.04), kickBack), EX = mix(GA, legs(0.3, 0, 0, 0.82, 0.66, -0.95, -0.04, 0.08), kickBack, { spine: [-0.14, 0, 0] });
      keyed(P, t, [[0, G], [p - 5, CH], [p + 1, EX], [p + 4, EX], [p + 7, CH], [p + 9, mix(EX, legs(0, 0.06, 0, 0.06, 0.06, 0, 0, 0.02))], [a, EX], [a + 7, CH], [T, G]], ease3); fists(P);
    }); }
  } else {
    withClaws('A1', 0.3, 0.2); withClaws('Au', 0.35, -0.2);
    clawMove('A2', 'R', 'h');
    { const { p, a, T } = act('A3'); def('A3', T, (t, P, c) => { // garra cruzada em diagonal (final da trinca)
      life(P, c, 0.3);
      keyed(P, t, [[0, G], [p - 4, XW()], [p + 2, XH(mix(ST, legs(0.1, 0, 0, 0, 0, 0, -0.06, 0.04)))], [a, XH()], [T, G]], ease3); claws(P); tailSw(P, 0, -0.3 * env(t, p - 4, a + 4, 5));
    }); }
    clawMove('Af', 'R', 'h', { step: legs(0.42, 0, 0, -0.16, 0, 0.5, -0.18, 0.12), pre: 5 });
    clawMove('Ab', 'L', 'r', { step: legs(0.06, 0, 0, -0.34, 0, 0.22, -0.12, -0.08) });
    clawMove('Ad', 'R', 'l');
    { const { p, a, T } = act('Aair'); def('Aair', T, (t, P, c) => { // tesoura de garras: cruza e abre no sentido da queda
      life(P, c, 0.3);
      keyed(P, t, [[0, AIR], [p - 3, XW(AIR)], [p + 2, mix(XH(AIR), legs(-0.05, 0.3, 0.3, -0.2, 0.25, 0.4, 0, 0))], [a, XH(AIR)], [T, AIR]], ease3); claws(P); tailSw(P, 0, 0.3 * env(t, p, a + 4, 4));
    }); }
    { const { p, a, T } = act('F3'); def('F3', T, (t, P, c) => { // calcanhar descendente: perna sobe estendida e desce sobre o alvo
      life(P, c, 0.3);
      const UP = mix(GA, legs(0.1, 0, 0.1, 0.45, 1.35, -0.3, -0.04, -0.04), { spine: [-0.28, 0, 0], chest: [-0.08, 0, 0], head: [0.2, 0, 0] });
      const DN = mix(GA, legs(0.1, 0, 0.1, 0.72, 0.5, -0.2, -0.12, 0.06), { spine: [0.15, 0, 0], head: [-0.1, 0, 0] });
      keyed(P, t, [[0, G], [p - 6, mix(GA, legs(0.12, 0, 0.1, 0.2, 0.55, 0.3, -0.06, 0))], [p - 1, UP], [p + 3, DN], [a, mix(DN, legs(0, 0, 0, 0, -0.1, 0, -0.02, 0))], [a + 6, mix(GA, legs(0.12, 0, 0, 0.35, 0.05, 0.1, -0.1, 0.04))], [T, G]], ease3);
      fists(P); tailSw(P, 0, -0.4 * env(t, p - 6, a, 4) + 0.3 * env(t, p, a + 8, 4));
    }); }
    for (const k of ['F1', 'F2', 'Ff', 'Fb', 'Fu', 'Fd', 'Fair']) { const b = B[k], T = b.ticks; B[k] = { ...b, fn: (t, P, c) => { b.fn(t, P, c); tailSw(P, -0.35 * env(t, 0, T, 7), -0.15); } }; }
  }

  // ---------------------------------------------------------------- 04 especiais
  const S = (k) => MT[k];
  const LOWB = mix(legs(0.3, 0, 0, -0.3, 0, 0.28, -0.18, 0.02), WIDE);
  /** sequência de cortes [tick, mão, tipo] com preparação 3 ticks antes e contato 1 tick depois */
  const cutKeys = (list, base) => list.flatMap(([tc, Sd, kind]) => {
    if (Sd === 'X') return [[tc - 4, XW(base)], [tc + 1, XH(base)], [tc + 3, XH(base)]];
    const [W, H] = slash(Sd, kind, base);
    return [[tc - 3, W], [tc + 1, H], [tc + 2, H]];
  });
  /** contra-ataque reativo: guarda de aparada/esquiva; com gatilho, desvia, gira o quadril e responde */
  const counter = (m, answer, hold, { dodge = false } = {}) => (t, P, c) => {
    const p = m.ph[0], T = m.total, e = m.events[0], tr = c.trig;
    life(P, c, 0.3);
    const lat = dodge ? { '@hips': [-0.22, -0.08, -0.04], spine: [0.08, 0, -0.2], head: [0, 0, 0.15] } : {};
    const keys = [[0, G], [Math.round(p / 2), mix(ST, hold)], [p - 1, mix(ST, legs(0, 0, 0, 0, 0, 0, -0.06, 0), hold, { spine: [0.08, 0, 0] })]];
    if (tr != null) {
      const k0 = e.from + 4 + e.kick.delay, end = k0 + e.kick.dur;
      keys.push([tr, mix(ST, hold, lat)], [tr + 1, mix(ST, hold, lat, arm('L', 1, -1.2, 0.2, -1.0))], [tr + 3, mix(ST, hold, { hips: [0, -0.3, 0], chest: [0, -0.35, 0] })], [k0 - 1, answer[0]], [k0 + 1, answer[1]], [end, answer[1]], [Math.min(T - 8, end + 10), mix(G, { spine: [0.05, 0, 0] })], [T, G]);
    } else keys.push([dodge ? e.from + 3 : e.to, mix(ST, hold, lat)], [e.to + 2, mix(ST, hold)], [T, G]);
    keyed(P, t, keys, ease3);
  };
  const HOLD = mix(arm('L', 1, -1.3, -0.65, -1.5), arm('R', -1, -0.55, -0.35, -2.1), { chest: [0, -0.15, 0], head: [0.12, 0.1, 0] }); // mão dianteira aberta, antebraço fecha a linha
  /** rugido: firma os pés, inspira, abre os braços, projeta o tórax e emite a onda */
  const roar = (m) => (t, P, c) => {
    const p = m.ph[0], a = p + m.ph[1], T = m.total;
    life(P, c, 0.3);
    const BASE = mix(legs(0.3, 0, 0, -0.3, 0, 0.3, -0.16, 0), WIDE);
    const INH = mix(BASE, arm('L', 1, -0.5, 0.25, -1.2), arm('R', -1, -0.5, 0.25, -1.2), { spine: [-0.1, 0, 0], chest: [-0.18, 0, 0], head: [-0.12, 0, 0] });
    const OPEN = mix(BASE, arm('L', 1, -0.45, 1.05, -0.45), arm('R', -1, -0.45, 1.05, -0.45), { spine: [-0.12, 0, 0], chest: [-0.24, 0, 0], head: [-0.15, 0, 0], clavicle_L: [0, 0, 0.15], clavicle_R: [0, 0, -0.15] });
    const PRESS = mix(BASE, arm('L', 1, -1.05, 0.3, -1.25), arm('R', -1, -1.05, 0.3, -1.25), { spine: [0.08, 0, 0], chest: [0.06, 0, 0], head: [0.08, 0, 0] });
    const EMIT = mix(BASE, legs(0, 0, 0, 0, 0, 0, -0.04, 0.04), arm('L', 1, -0.35, 1.2, -0.35), arm('R', -1, -0.35, 1.2, -0.35), { spine: [0.18, 0, 0], chest: [0.12, 0, 0], neck: [0.1, 0, 0], head: [-0.25, 0, 0], jaw: [hyb ? 0.55 : 0.3, 0, 0], clavicle_L: [0, 0, 0.2], clavicle_R: [0, 0, -0.2] });
    keyed(P, t, [[0, G], [p * 0.33, INH], [p * 0.66, OPEN], [p - 1, PRESS], [p + 3, EMIT], [a - 2, EMIT], [a + 12, mix(BASE, GA, { spine: [0.08, 0, 0] })], [T, G]], ease3);
    const sh = env(t, p + 3, a - 2, 3) * 0.018 * Math.sin(t * 2.6); P.rot('chest', sh, sh, 0); P.rot('head', sh, 0, sh);
    hands(P, t > 6 && t < a + 6, 0.12); tailSw(P, 0, -0.45 * env(t, p * 0.66, a, 6));
  };

  if (!hyb) {
    { const m = S('S1'); def('S1', m.total, (t, P, c) => { // Presas do Oeste: diagonal esquerda, direita oposta, cruzado final
      life(P, c, 0.3);
      keyed(P, t, [[0, G], [4, mix(LOWB, GA, arm('L', 1, -0.9, -0.2, -1.4))], [8, mix(LOWB, GA, { hips: [0, 0.35, 0], chest: [0, 0.3, 0], head: [0, -0.3, 0] })], [12, mix(LOWB, GA, legs(0, 0, 0, 0, 0, 0, -0.04, 0))],
        ...cutKeys([[17, 'L', 'd'], [25, 'R', 'd']], LOWB), [28, mix(LOWB, GA)], ...cutKeys([[33, 'X']], LOWB), [38, mix(LOWB, GA)], [45, mix(G, legs(0.05, 0, 0, -0.05, 0, 0.05, -0.04, 0))], [56, G]], ease3);
      hands(P, t >= 4 && t < 44);
    }); }
    { const m = S('S2'); def('S2', m.total, (t, P, c) => { // Caçada Celestial: duas passadas, corte de dentro para fora e de retorno
      life(P, c, 0.3);
      const SH = mix(arm('R', -1, -0.6, 0.8, -0.9), arm('L', 1, -0.8, -0.3, -1.8), { spine: [0.3, 0.1, 0], chest: [0.1, -0.3, 0], head: [-0.2, 0.3, 0] });
      const STEP = mix(legs(0.42, 0, 0, -0.22, 0, 0.45, -0.18, 0.1), WIDE);
      const [W1, H1] = slash('R', 'h', STEP), [W2, H2] = slash('L', 'h', STEP);
      xfade(P, c, smooth(15, 19, t) * (1 - smooth(25, 28, t)),
        (Q) => keyed(Q, t, [[0, G], [5, mix(CR, GA)], [12, mix(legs(0.2, 0, 0, -0.35, 0.05, 0.7, -0.22, 0.04), SH)], [16, mix(legs(0.3, 0.05, 0, -0.42, 0, 0.75, -0.2, 0.06), SH)], [27, W1], [31, H1], [33, H1], [37, mix(STEP, { hips: [0, -0.2, 0], chest: [0, -0.4, 0] }, W2)], [41, H2], [43, H2], [47, mix(STEP, GA)], [57, mix(G, legs(0.1, 0, 0, -0.1, 0, 0.1, -0.06, 0))], [73, G]], ease3),
        (Q) => { gait(Q, (Math.max(0, t - 15) / 9) * TAU, { ...runO, armA: 0, lean: 0.42 }); const O = new Q.constructor(); keyed(O, 0, [[0, SH]]); overlayUpper(Q, O, 1); Q.pos('hips', 0, -0.05, 0.05); });
      hands(P, t >= 6 && t < 60);
    }); }
    { const m = S('S3'); const [W, H] = slash('R', 'h', mix(ST, legs(0.1, 0, 0, 0, 0, 0, -0.06, 0.04))); def('S3', m.total, (t, P, c) => { counter(m, [W, H], HOLD)(t, P, c); hands(P, true, 0.15); }); }
    { const m = S('S4'); def('S4', m.total, (t, P, c) => { // Ascensão das Garras: agacha, mão baixa, estende os joelhos e corta para cima
      life(P, c, 0.3);
      const LOAD = mix(legs(0.18, 0, 0, -0.22, 0, 0.25, -0.34, 0), arm('R', -1, 0.25, 0.35, -0.6), arm('L', 1, -0.75, -0.2, -1.9), { spine: [0.32, 0, 0], chest: [0.1, -0.4, 0], head: [-0.25, 0.3, 0] });
      const RISE = mix(heelUp(legs(0.15, 0, 0, -0.15, 0, 0.1, 0.02, 0.04), 'R', 0.6), arm('R', -1, -2.6, -0.15, -0.3), arm('L', 1, -0.6, -0.3, -2.0), { spine: [-0.25, 0, 0], chest: [-0.12, 0.45, 0], head: [0.15, -0.3, 0] });
      keyed(P, t, [[0, G], [6, mix(CR, GA, arm('R', -1, -0.2, 0.2, -1.0))], [12, LOAD], [16, mix(LOAD, legs(0, 0, 0, 0, 0, 0, -0.04, 0))], [20, mix(RISE, arm('R', -1, -1.3, 0, -0.4))], [22, RISE], [26, RISE], [36, mix(ST, GA, legs(0, 0, 0, 0, 0, 0, -0.08, 0))], [50, G]], ease3);
      hands(P, t >= 8 && t < 34);
    }); }
    { const m = S('S5'); def('S5', m.total, (t, P, c) => { // Ruptura Sagrada: palma no solo, três fileiras de lâminas emergem
      life(P, c, 0.3);
      const LOW = mix(legs(0.35, 0, 0, -0.32, 0, 0.35, -0.5, 0.02), WIDE, { spine: [0.6, 0, 0], chest: [0.18, 0, 0], head: [-0.42, 0, 0] });
      const PALM = mix(LOW, arm('R', -1, -0.95, 0.1, -0.08), arm('L', 1, -0.4, 0.6, -1.3));
      keyed(P, t, [[0, G], [7, mix(legs(0.3, 0, 0, -0.3, 0, 0.3, -0.22, 0), WIDE, GA, arm('R', -1, -0.6, 0.3, -1.2))], [14, mix(PALM, { spine: [0.4, 0, 0] }, arm('R', -1, -0.8, 0.2, -0.5))], [21, PALM], [44, mix(PALM, legs(0, 0, 0, 0, 0, 0, 0.02, 0))], [53, mix(LOWB, GA, { spine: [0.25, 0, 0] })], [63, mix(G, legs(0.05, 0, 0, -0.05, 0, 0.05, -0.06, 0))], [72, G]], ease3);
      const pul = env(t, 27, 45, 2) * 0.03 * Math.sin(t * 1.1); P.rot('chest', pul, 0, 0);
      hands(P, t >= 6 && t < 52, 0.05);
    }); }
    { const m = S('S6'); def('S6', m.total, roar(m)); }
    { const m = S('S7'); def('S7', m.total, (t, P, c) => { // Julgamento Descendente: braços cruzam acima da cabeça, mergulho com as garras abertas
      life(P, c, 0.3);
      const lt = c.land ?? 44;
      const TUCK = mix(legs(0.16, 0.55, 0.3, 0.08, 0.5, 0.3, 0.05, 0), arm('L', 1, -2.5, -0.6, -1.1), arm('R', -1, -2.5, -0.6, -1.1), { spine: [-0.1, 0, 0], head: [0.05, 0, 0] });
      const DIVE = mix(legs(0.1, 0.3, 0.35, -0.1, 0.25, 0.45, 0.05, 0), arm('L', 1, -1.15, 0.75, -0.15), arm('R', -1, -1.15, 0.75, -0.15), { root: [0.4, 0, 0], spine: [0.2, 0, 0], head: [-0.35, 0, 0] });
      const CLOSE = mix(DIVE, arm('L', 1, -0.7, -0.45, -0.2), arm('R', -1, -0.7, -0.45, -0.2));
      const IMPACT = mix(legs(0.25, 0, 0, -0.25, 0, 0.3, -0.42, 0.02), WIDE, arm('L', 1, -0.55, -0.3, -0.3), arm('R', -1, -0.55, -0.3, -0.3), { spine: [0.5, 0, 0], head: [-0.32, 0, 0] });
      keyed(P, t, [[0, AIR], [4, TUCK], [10, mix(TUCK, { spine: [0.1, 0, 0] })], [16, DIVE], [Math.max(22, Math.min(lt - 4, 34)), CLOSE], [Math.max(26, lt), IMPACT], [Math.max(30, lt + 10), mix(IMPACT, legs(0, 0, 0, 0, 0, 0, 0.1, 0))], [Math.max(36, lt + 20), mix(LOWB, GA)], [68, G]], ease3);
      hands(P, t >= 8 && t < lt + 18);
    }); }
  } else {
    { const m = S('S1'); def('S1', m.total, (t, P, c) => { // Dança das Sete Garras: diagonais, horizontais, retorno ascendente, giro curto e corte cruzado
      life(P, c, 0.3);
      const seq = [[21, 'L', 'd'], [28, 'R', 'd'], [36, 'L', 'h'], [44, 'R', 'h'], [52, 'L', 'u'], [60, 'R', 'r'], [67, 'X']];
      keyed(P, t, [[0, G], [6, mix(LOWB, GA, arm('L', 1, -0.8, 0.3, -1.2), arm('R', -1, -0.8, 0.3, -1.2))], [11, mix(LOWB, GA, { hips: [0, 0.4, 0], chest: [0, 0.3, 0] })], [16, mix(LOWB, GA)], ...cutKeys(seq, LOWB), [72, mix(LOWB, GA)], [80, mix(LOWB, GA, { spine: [0.1, 0, 0] })], [88, mix(G, legs(0.05, 0, 0, -0.05, 0, 0.05, -0.05, 0))], [98, G]], ease3);
      const spin = env(t, 56, 64, 3); P.rot('root', 0, -0.9 * spin, 0);
      claws(P); tailSw(P, 0.45 * Math.sin((t - 17) / 4.2) * env(t, 17, 75, 4), -0.1);
    }); }
    { const m = S('S2'); def('S2', m.total, (t, P, c) => { // Predador Celestial: bote curto, captura, gira o quadril e arremessa de lado
      life(P, c, 0.3);
      const SH = mix(arm('L', 1, -1.25, 0.6, -0.5), arm('R', -1, -1.25, 0.6, -0.5), { spine: [0.45, 0, 0], chest: [0.12, 0, 0], head: [-0.35, 0, 0] });
      const GRAB = mix(legs(0.45, 0, 0, -0.3, 0, 0.55, -0.24, 0.1), arm('L', 1, -1.35, -0.15, -0.45), arm('R', -1, -1.35, -0.15, -0.45), { spine: [0.35, 0, 0], head: [-0.25, 0, 0] });
      const SPIN = (y) => mix(legs(0.3, 0, 0, -0.3, 0, 0.3, -0.24, 0), arm('L', 1, -1.6, -0.3, -0.9), arm('R', -1, -1.6, -0.3, -0.9), { hips: [0, y, 0], chest: [-0.05, y * 0.5, 0], spine: [0, 0, 0] });
      const THROW = mix(legs(0.35, 0, 0, -0.32, 0, 0.4, -0.18, 0.06), arm('L', 1, -0.9, 0.95, -0.25), arm('R', -1, -1.4, 0.35, -0.3), { hips: [0, 0.55, 0], chest: [0.1, 0.65, 0], spine: [0.2, 0.2, 0], head: [-0.1, -0.5, 0] });
      xfade(P, c, smooth(15, 18, t) * (1 - smooth(24, 28, t)),
        (Q) => keyed(Q, t, [[0, G], [6, mix(CR, GA, { spine: [0.3, 0, 0] })], [12, mix(CR, SH)], [16, mix(legs(0.3, 0.05, 0, -0.45, 0, 0.8, -0.24, 0.06), SH)], [28, GRAB], [31, GRAB], [38, SPIN(-0.8)], [43, SPIN(-1.5)], [46, THROW], [49, THROW], [55, mix(legs(0.4, 0, 0, -0.3, 0, 0.3, -0.18, -0.02), GA)], [66, mix(G, legs(0.1, 0, 0, -0.1, 0, 0.1, -0.06, 0))], [82, G]], ease3),
        (Q) => { gait(Q, (Math.max(0, t - 15) / 8) * TAU, { ...runO, armA: 0, lean: 0.5 }); const O = new Q.constructor(); keyed(O, 0, [[0, SH]]); overlayUpper(Q, O, 1); Q.pos('hips', 0, -0.06, 0.05); });
      claws(P, t >= 28 && t < 47 ? 0.55 : 0.3); tailSw(P, 0.5 * env(t, 32, 50, 5) - 0.4 * env(t, 56, 70, 4), -0.2 * env(t, 12, 28, 4));
    }); }
    { const m = S('S3'); const [W, H] = slash('R', 'r', mix(ST, legs(0.2, 0, 0, -0.08, 0, 0.08, -0.09, 0.15), { spine: [0.14, 0, 0] })); def('S3', m.total, (t, P, c) => { counter(m, [W, H], mix(HOLD, { spine: [0.12, 0, 0] }), { dodge: true })(t, P, c); claws(P); tailSw(P, c.trig != null ? 0.45 * env(t, c.trig + 2, c.trig + 18, 4) : 0, -0.15); }); }
    { const m = S('S4'); def('S4', m.total, (t, P, c) => { // Presas Ascendentes: salta, corte ascendente esquerdo, gira no ar, corte vertical direito
      life(P, c, 0.3);
      const lt = c.land ?? 41;
      const LOAD = mix(legs(0.16, 0, 0, -0.2, 0, 0.25, -0.32, 0), arm('L', 1, 0.2, 0.3, -0.7), arm('R', -1, -0.7, -0.2, -1.8), { spine: [0.3, 0, 0], chest: [0.1, 0.3, 0], head: [-0.2, -0.2, 0] });
      const UPL = mix(legs(0.05, 0.12, 0.55, -0.08, 0.06, 0.6, 0.06, 0), arm('L', 1, -2.5, -0.2, -0.3), arm('R', -1, -0.8, 0.2, -1.6), { spine: [-0.28, 0, 0], chest: [-0.1, -0.4, 0], head: [0.15, 0.3, 0] });
      const VR = mix(AIR, arm('R', -1, -0.85, -0.2, -0.1), arm('L', 1, -0.6, 0.3, -1.6), { spine: [0.35, 0, 0], chest: [0.05, 0.45, 0], head: [-0.25, -0.3, 0] });
      keyed(P, t, [[0, G], [6, mix(CR, GA)], [12, mix(LOAD, arm('R', -1, -0.6, 0.5, -1.0))], [16, LOAD], [21, UPL], [24, UPL], [28, mix(AIR, arm('R', -1, -2.7, 0.2, -1.0), { chest: [0, -0.3, 0] })], [32, VR], [35, VR], [Math.max(37, lt - 3), AIR], [lt + 3, mix(legs(0.16, 0, 0, -0.18, 0, 0.2, -0.3, 0), GA, { spine: [0.28, 0, 0] })], [Math.max(lt + 6, 64), G]], ease3);
      claws(P); tailSw(P, 0.4 * env(t, 26, 36, 3), -0.4 * env(t, 6, 18, 4) + 0.35 * env(t, 18, lt, 5));
    }); }
    { const m = S('S5'); def('S5', m.total, (t, P, c) => { // Prisão das Lâminas: agacha, fixa as garras no solo e fecha as lâminas no centro
      life(P, c, 0.3);
      const LOW = mix(legs(0.36, 0, 0, -0.32, 0, 0.35, -0.52, 0.02), WIDE, { spine: [0.62, 0, 0], chest: [0.2, 0, 0], head: [-0.45, 0, 0] });
      const PIN = mix(LOW, arm('L', 1, -1.0, 0.35, -0.1), arm('R', -1, -1.0, 0.35, -0.1));
      keyed(P, t, [[0, G], [7, mix(CR, GA)], [13, mix(LOW, arm('L', 1, -0.9, 0.6, -0.6), arm('R', -1, -0.9, 0.6, -0.6), { spine: [0.45, 0, 0] })], [21, PIN], [26, mix(PIN, { chest: [0.24, 0.1, 0] })], [34, mix(PIN, { chest: [0.24, -0.1, 0] })], [42, mix(PIN, arm('L', 1, -1.05, 0.1, -0.1), arm('R', -1, -1.05, 0.1, -0.1))], [48, PIN], [58, mix(LOWB, GA, { spine: [0.25, 0, 0] })], [75, G]], ease3);
      claws(P, 0.45); tailSw(P, 0.3 * Math.sin(t / 6) * env(t, 21, 48, 4), 0.25 * env(t, 7, 58, 6));
    }); }
    { const m = S('S6'); def('S6', m.total, roar(m)); }
    { const m = S('S7'); def('S7', m.total, (t, P, c) => { // Caçada dos Céus: avanço aéreo curto, abre as garras e corta descendo
      life(P, c, 0.3);
      const lt = c.land ?? 46;
      const XG = mix(legs(0.2, 0.55, 0.3, 0.1, 0.5, 0.3, 0.05, 0), arm('L', 1, -1.5, -0.7, -1.4), arm('R', -1, -1.5, -0.7, -1.4), { spine: [0.15, 0, 0], head: [-0.1, 0, 0] });
      const OPENA = mix(AIR, arm('L', 1, -1.7, 0.95, -0.4), arm('R', -1, -1.7, 0.95, -0.4), { spine: [-0.08, 0, 0] });
      const CUT = mix(legs(0.25, 0.4, 0.3, 0.1, 0.35, 0.35, 0.05, 0), arm('L', 1, -0.7, -0.45, -0.15), arm('R', -1, -0.7, -0.45, -0.15), { root: [0.3, 0, 0], spine: [0.4, 0, 0], head: [-0.3, 0, 0] });
      const IMPACT = mix(legs(0.3, 0, 0, -0.3, 0, 0.3, -0.45, 0.04), WIDE, arm('L', 1, -0.5, 0.25, -0.2), arm('R', -1, -0.5, 0.25, -0.2), { spine: [0.55, 0, 0], head: [-0.35, 0, 0] });
      keyed(P, t, [[0, AIR], [5, mix(AIR, legs(0.2, 0.55, 0.3, 0.1, 0.5, 0.3, 0.05, 0))], [12, XG], [23, XG], [29, OPENA], [33, CUT], [Math.max(38, Math.min(lt - 2, 42)), CUT], [Math.max(42, lt + 1), IMPACT], [Math.max(52, lt + 10), mix(LOWB, GA, { spine: [0.25, 0, 0] })], [71, G]], ease3);
      claws(P); tailSw(P, 0, 0.4 * env(t, 9, 30, 4) - 0.3 * env(t, lt, lt + 14, 3));
    }); }
  }

  // ---------------------------------------------------------------- 06 golpe fatal (540 ticks, sem troca de forma)
  def('fatal', 540, (t, P, c) => {
    if (t < 30) { src.fatalEntry.fn(t, P, c); return; }
    life(P, c, 0.3);
    const BASE = LOWB;
    // 30–120 convocação: humana cruza as garras diante do peito; híbrida baixa o centro
    const SUMMON = hyb ? mix(legs(0.32, 0, 0, -0.32, 0, 0.3, -0.34, 0.02), WIDE, arm('L', 1, -0.75, 0.55, -0.9), arm('R', -1, -0.75, 0.55, -0.9), { spine: [0.3, 0, 0], head: [-0.2, 0, 0] })
      : mix(BASE, arm('L', 1, -1.15, -0.75, -1.65), arm('R', -1, -1.1, -0.72, -1.7), { spine: [0.05, 0, 0], head: [0.08, 0, 0] });
    const seq = [[128, 'L', 'd'], [144, 'R', 'h'], [160, 'L', 'u'], [176, 'R', 'r'], [192, 'L', 'l'], [208, 'R', 'a'], [224, 'X']];
    // 240–360 manifestação: base firme, braços abertos apresentam o tigre espiritual
    const PRESENT = mix(BASE, arm('L', 1, -0.7, 1.0, -0.4), arm('R', -1, -0.7, 1.0, -0.4), { spine: [-0.06, 0, 0], chest: [-0.15, 0, 0], head: [-0.12, 0, 0], jaw: [hyb ? 0.4 : 0.1, 0, 0] });
    // 360–480 julgamento: firma a base e executa o corte em X (cruzamento visual no 420)
    const XHIGH = mix(BASE, arm('L', 1, -2.6, -0.65, -1.0), arm('R', -1, -2.6, -0.65, -1.0), legs(0, 0, 0, 0, 0, 0, 0.04, 0), { spine: [-0.18, 0, 0], chest: [-0.12, 0, 0], head: [0.05, 0, 0] });
    const XLOW = mix(legs(0.36, 0, 0, -0.32, 0, 0.32, -0.36, 0.04), WIDE, arm('L', 1, -0.55, 1.0, -0.1), arm('R', -1, -0.55, 1.0, -0.1), { spine: [0.45, 0, 0], chest: [0.12, 0, 0], head: [-0.3, 0, 0] });
    // 480–540 vitória: postura marcial firme
    const WIN = mix(legs(0.32, 0, 0, -0.3, 0, 0.25, -0.2, 0.02), arm('R', -1, -1.35, -0.25, -0.55), arm('L', 1, 0.2, 0.55, -1.9), { hips: [0, -0.35, 0], chest: [0.02, 0.3, 0], head: [-0.05, -0.2, 0] });
    keyed(P, t, [[30, mix(G, { spine: [0.04, 0, 0] })], [52, SUMMON], [118, SUMMON], [122, mix(BASE, GA)],
      ...cutKeys(seq, BASE), [234, mix(BASE, GA)], [262, PRESENT], [330, PRESENT], [352, mix(BASE, GA)],
      [372, mix(BASE, GA, legs(0, 0, 0, 0, 0, 0, -0.06, 0))], [404, XHIGH], [412, XHIGH], [420, XLOW], [448, XLOW], [470, mix(BASE, GA)],
      [494, WIN], [528, WIN], [539, mix(WIN, { head: [0, -0.15, 0] })]], ease3);
    const sh = env(t, 262, 330, 6) * 0.012 * Math.sin(t * 2.2); P.rot('chest', sh, sh, 0);
    hands(P, t >= 40 && t < 480, 0.25);
    tailSw(P, 0.35 * Math.sin(t / 9) * env(t, 120, 240, 6), -0.3 * env(t, 240, 360, 8) + 0.2 * env(t, 400, 440, 5));
  });
  return B;
}
