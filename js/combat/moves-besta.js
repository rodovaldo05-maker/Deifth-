// FRUTO PERDIDO | FRUTA DA BESTA — ABISSAL — ficha de golpes V5.1 (seções 02 a 06).
// 36 famílias de golpes físicos (12 por forma, cadeias neutras A1/A2/A3 e F1/F2/F3), 21 especiais com IDs
// FP-16-H/I/C, transformações, despertar e golpe fatal. Mesmo formato de MOVES (moves.js): ticks de 60 Hz,
// fases [preparação, ativo, recuperação], dano em D e eventos de contato por membro (sweep/area/body/land/react).
import { SPLIT, TRANSITION_TICKS } from './rules.js';
import { phys, special, sw, area, ev, finalizeMoves, FIST, SOLE, HEEL, KNEE, ELBOW, SHOULDER, TORSO, SNOUT, SKULL, FPAW, HPAW, CHEST_Q } from './moves.js';

/** rajada concentrada: feixe de len m e largura w a partir do osso, pulsos nos ticks dados */
const beam = (bone, off, from, to, pulses, dmg) => ({ type: 'beam', id: 'e1', bone, off, from, to, len: 8, w: 0.9, pulses, dmg, react: 'pesado', level: 'medio', split: [0, 1], push: 0.5, hs: 4, jug: 30 });
/** captura (agarrão): sem dano, só prende o alvo dentro da janela */
const grab = (boxes, from, to) => ({ type: 'grab', id: 'g', boxes: [].concat(boxes), from, to, dmg: 0 });
/** janela reativa: se o alvo atacar dentro de [from, to), responde com o golpe (kick) após delay ticks */
const react = (from, to, range, boxes, delay, dur, dmg, o = {}) => ({ type: 'react', id: 'e1', from, to, range, kick: { boxes: [].concat(boxes), delay, dur }, ...ev('e1', dmg, { react: 'pesado', push: 1.2, hs: 10, ...o }) });
const land = (from, to, x0, x1, dmg, o = {}) => ({ type: 'land', id: 'e1', from, to, x0, x1, h: 0.9, ...ev('e1', dmg, { split: SPLIT.contato, level: 'alto', react: 'queda', push: 1.2, hs: 10, shake: 0.5, ...o }) });

// =============================================================================================
// FORMA HUMANA
const HUMANO = {
  physical: [
    phys('A1', 'Soco esmagador — direto esquerdo', [8, 4, 11], 2, FIST('L'), { chain: 'A2', push: 0.25, hs: 4 }),
    phys('A2', 'Soco esmagador — cruzado direito', [9, 5, 12], 2.5, FIST('R'), { chain: 'A3', hs: 5 }),
    phys('A3', 'Soco esmagador — gancho curto', [12, 5, 17], 3, FIST('L'), { react: 'pesado', push: 0.6, hs: 7 }),
    phys('Af', 'Cruzado predatório', [11, 6, 17], 3, FIST('R'), { motion: [{ from: 0, to: 11, dx: 0.45 }], react: 'pesado', push: 0.7, hs: 6 }),
    phys('Ab', 'Soco de retaliação', [10, 4, 14], 2, FIST('L'), { motion: [{ from: 0, to: 8, dx: -0.4 }] }),
    phys('Au', 'Gancho carmesim', [12, 5, 17], 3, FIST('R'), { react: 'lancar', launch: 5.6, hs: 6 }),
    phys('Ad', 'Golpe baixo', [10, 5, 14], 2, FIST('R'), { level: 'baixo' }),
    phys('Aair', 'Punho descendente', [9, 5, 15], 2.5, FIST('R'), { air: true, level: 'alto', react: 'pesado' }),
    phys('F1', 'Chute de massa — chute frontal', [12, 5, 16], 3, SOLE('L'), { chain: 'F2', push: 0.6 }),
    phys('F2', 'Chute de massa — chute circular', [14, 6, 18], 3.5, SOLE('R'), { chain: 'F3', react: 'pesado', hs: 6 }),
    phys('F3', 'Chute de massa — pisão final', [17, 6, 23], 4, null, {
      events: [area(17, 0.15, 1.3, { id: 'e1', dmg: 4, react: 'queda', level: 'baixo', split: SPLIT.contato, push: 0.8, hs: 7, jug: 25 })],
      fx: [{ t: 17, k: 'anel', r: 1.0, x: 0.6, ttl: 0.35 }], sfx: [{ t: 17, s: 'pisao' }],
    }),
    phys('Ff', 'Chute frontal brutal', [13, 6, 18], 3.5, SOLE('R'), { motion: [{ from: 0, to: 12, dx: 0.4 }], react: 'pesado', push: 0.9 }),
    phys('Fb', 'Chute recuado brutal', [14, 6, 20], 3.5, HEEL('R'), { motion: [{ from: 0, to: 8, dx: -0.3 }], react: 'pesado', push: 1.0, hs: 8 }),
    phys('Fu', 'Joelhada ascendente', [12, 6, 19], 3.5, KNEE('R'), { react: 'lancar', launch: 5.8, hs: 7 }),
    phys('Fd', 'Rasteira pesada', [14, 6, 21], 3, SOLE('L'), { level: 'baixo', react: 'queda', push: 0.4 }),
    phys('Fair', 'Voadora de fúria', [12, 7, 21], 4, SOLE('R'), { air: true, level: 'alto', react: 'pesado', push: 1.0, hs: 7 }),
  ],
  specials: [
    special('FP-16-H-01', 'S1', 'Punho da Fúria', 'Especial (toque)', [13, 8, 19], { dmg: 6.9, cd: 6, vigor: 12,
      events: [sw(FIST('R'), 16, 20, ev('e1', 6.9, { split: SPLIT.contato, push: 1.1 }))] }),
    special('FP-16-H-02', 'S2', 'Avanço do Predador', '→ + Especial', [17, 33, 27], { dmg: 9.2, cd: 8, vigor: 16, investida: true,
      motion: [{ from: 17, to: 29, dx: 2.6, ease: 'in' }, { from: 44, to: 50, dx: 0.3, ease: 'out' }],
      events: [grab([SHOULDER('R'), TORSO], 17, 30), area(44, 0.4, 1.8, ev('e1', 9.2, { react: 'queda', level: 'medio' }))], note: 'Captura no tick 12 da fase ativa, arremesso no 27; sem captura, freia sem arremesso.' }),
    special('FP-16-H-03', 'S3', 'Retaliação Monstruosa', '← + Especial', [10, 19, 25], { dmg: 6.9, cd: 9, vigor: 14,
      events: [react(10, 21, 2.2, FIST('R'), 6, 5, 6.9)], note: 'Sem gatilho até o tick 10 da fase ativa, não golpeia; reduz 35% do dano físico recebido na janela.' }),
    special('FP-16-H-04', 'S4', 'Ascensão Carmesim', '↑ + Especial', [17, 10, 24], { dmg: 8.05, cd: 8, vigor: 15, jump: { tick: 17, vy: 4.4, vx: 0.2 },
      events: [sw(FIST('R'), 19, 24, ev('e1', 8.05, { split: SPLIT.contato, react: 'lancar', launch: 6.4 }))] }),
    special('FP-16-H-05', 'S5', 'Colapso Continental', '↓ + Especial', [21, 15, 28], { dmg: 9.2, cd: 10, vigor: 17,
      events: [area(28, 0.1, 1.2, ev('e1', 4.6, { level: 'baixo', shake: 0.45 })), { ...area(29, -2.4, 2.4, ev('e2', 4.6, { level: 'baixo', react: 'leve', h: 0.35 })), until: 36, ring: true }] }),
    special('FP-16-H-06', 'S6', 'Aniquilação Bestial', 'Especial (segurar)', [36, 27, 33], { dmg: 12, cd: 13, vigor: 25, hold: true,
      events: [beam('hand_R', [0.12, -0.05, 0.12], 40, 63, [41, 48, 55, 62], 12)] }),
    special('FP-16-H-07', 'S7', 'Queda do Tirano', 'Especial no ar', [13, 18, 29], { dmg: 9.2, cd: 9, vigor: 16, air: true,
      events: [land(13, 31, -1.2, 1.4, 9.2)] }),
  ],
};

// =============================================================================================
// FORMA HÍBRIDA
const HIBRIDO = {
  physical: [
    phys('A1', 'Trinca bestial — soco curto', [9, 5, 13], 2.5, FIST('L'), { chain: 'A2', hs: 4 }),
    phys('A2', 'Trinca bestial — garra cruzada', [10, 5, 14], 3, FIST('R'), { chain: 'A3' }),
    phys('A3', 'Trinca bestial — cotovelada final', [13, 6, 19], 3.5, ELBOW('R'), { react: 'pesado', push: 0.8, hs: 7, motion: [{ from: 6, to: 14, dx: 0.3 }] }),
    phys('Af', 'Garra de avanço', [12, 6, 18], 3.5, FIST('R'), { motion: [{ from: 0, to: 12, dx: 0.55 }], react: 'pesado', push: 0.7 }),
    phys('Ab', 'Garra de recuo', [11, 5, 16], 2.5, FIST('L'), { motion: [{ from: 0, to: 9, dx: -0.4 }] }),
    phys('Au', 'Gancho de garra', [13, 6, 18], 3.5, FIST('R'), { react: 'lancar', launch: 5.8, hs: 6 }),
    phys('Ad', 'Garra baixa', [11, 5, 16], 2.5, FIST('R'), { level: 'baixo' }),
    phys('Aair', 'Garras descendentes', [10, 6, 17], 3, [FIST('L'), FIST('R')], { air: true, level: 'alto', react: 'pesado' }),
    phys('F1', 'Pressão bestial — chute frontal', [13, 6, 18], 3.5, SOLE('L'), { chain: 'F2', push: 0.6 }),
    phys('F2', 'Pressão bestial — joelhada circular', [15, 6, 20], 4, [KNEE('R'), SOLE('R')], { chain: 'F3', react: 'pesado' }),
    phys('F3', 'Pressão bestial — pisão', [18, 7, 24], 4.5, null, {
      events: [area(18, 0.1, 1.5, { id: 'e1', dmg: 4.5, react: 'queda', level: 'baixo', split: SPLIT.contato, push: 0.9, hs: 8, jug: 25 })],
      fx: [{ t: 18, k: 'anel', r: 1.2, x: 0.6, ttl: 0.4 }], sfx: [{ t: 18, s: 'pisao' }],
    }),
    phys('Ff', 'Chute predatório', [14, 6, 20], 4, SOLE('R'), { motion: [{ from: 0, to: 14, dx: 0.6 }], react: 'pesado', push: 0.9 }),
    phys('Fb', 'Coice giratório', [15, 6, 21], 4, HEEL('R'), { motion: [{ from: 0, to: 8, dx: -0.3 }], react: 'pesado', push: 1.0, hs: 8 }),
    phys('Fu', 'Joelhada da pressão', [13, 6, 20], 4, KNEE('R'), { react: 'lancar', launch: 6, hs: 7 }),
    phys('Fd', 'Rasteira bestial', [15, 6, 22], 3.5, SOLE('L'), { level: 'baixo', react: 'queda', push: 0.4 }),
    phys('Fair', 'Voadora dupla', [13, 7, 23], 4.5, [SOLE('L'), SOLE('R')], { air: true, level: 'alto', react: 'pesado', push: 1.1, hs: 8 }),
  ],
  specials: [
    special('FP-16-I-01', 'S1', 'Massacre Predatório', 'Especial (toque)', [18, 41, 33], { dmg: 7.45, cd: 6, vigor: 12,
      motion: [{ from: 18, to: 58, dx: 0.6 }],
      events: [sw(FIST('L'), 23, 26, ev('e1', 1.49)), sw(FIST('R'), 32, 36, ev('e2', 1.86)), sw(ELBOW('L'), 42, 46, ev('e3', 1.86)), sw(SKULL, 54, 58, ev('e4', 2.24, { bone: 'head' }))] }),
    special('FP-16-I-02', 'S2', 'Caçada Implacável', '→ + Especial', [17, 33, 27], { dmg: 9.94, cd: 8, vigor: 16, investida: true,
      motion: [{ from: 17, to: 28, dx: 2.4, ease: 'in' }],
      events: [grab([FIST('L'), FIST('R'), TORSO], 17, 29), area(43, 0.3, 1.4, ev('e1', 9.94, { react: 'queda', level: 'baixo', shake: 0.5 }))] }),
    special('FP-16-I-03', 'S3', 'Dominação Absoluta', '← + Especial', [10, 19, 25], { dmg: 7.45, cd: 9, vigor: 14,
      events: [react(10, 20, 2.0, [FIST('L'), FIST('R')], 4, 8, 7.45, { react: 'queda' })], note: 'Só aparada física frontal; sem gatilho, sem dano.' }),
    special('FP-16-I-04', 'S4', 'Ruptura dos Céus', '↑ + Especial', [17, 10, 24], { dmg: 8.69, cd: 8, vigor: 15, jump: { tick: 17, vy: 5.0, vx: 0.2 },
      events: [sw(FIST('R'), 19, 25, ev('e1', 8.69, { split: SPLIT.contato, react: 'lancar', launch: 6.8 }))] }),
    special('FP-16-I-05', 'S5', 'Sepultamento do Tirano', '↓ + Especial', [24, 54, 39], { dmg: 9.94, cd: 10, vigor: 17,
      events: [grab([FIST('L'), FIST('R')], 24, 32), area(42, 0.3, 1.3, ev('e1', 2.98, { level: 'baixo' })), area(58, 0.3, 1.3, ev('e2', 2.98, { level: 'baixo' })), area(74, 0.2, 1.6, ev('e3', 3.98, { level: 'baixo', react: 'queda', shake: 0.55 }))] }),
    special('FP-16-I-06', 'S6', 'Canhão da Fúria', 'Especial (segurar)', [36, 27, 33], { dmg: 12.96, cd: 13, vigor: 25, hold: true,
      events: [beam('chest', [0, 0.05, 0.55], 40, 63, [41, 48, 55, 62], 12.96)] }),
    special('FP-16-I-07', 'S7', 'Esmagamento Celestial', 'Especial no ar', [13, 48, 29], { dmg: 9.94, cd: 9, vigor: 16, air: true,
      events: [grab([FIST('L'), FIST('R')], 13, 20), land(20, 61, -0.6, 1.5, 9.94)], note: 'Dano apenas no primeiro pouso válido com o alvo preso.' }),
  ],
};

// =============================================================================================
// FORMA COMPLETA
const FERA = {
  physical: [
    phys('A1', 'Patada esquerda', [12, 6, 16], 3, FPAW('L'), { chain: 'A2', hs: 5 }),
    phys('A2', 'Patada direita', [13, 6, 18], 3.5, FPAW('R'), { chain: 'A3' }),
    phys('A3', 'Mordida frontal', [15, 7, 22], 4, SNOUT, { react: 'pesado', push: 0.8, hs: 7 }),
    phys('Af', 'Cabeçada', [14, 7, 21], 4, SKULL, { motion: [{ from: 0, to: 14, dx: 0.35 }], react: 'pesado', push: 0.9 }),
    phys('Ab', 'Patada de recuo', [12, 6, 18], 3, FPAW('L'), { motion: [{ from: 0, to: 10, dx: -0.45 }] }),
    phys('Au', 'Patada ascendente', [14, 7, 21], 4, FPAW('R'), { react: 'lancar', launch: 6, hs: 6 }),
    phys('Ad', 'Mordida baixa', [12, 6, 19], 3, SNOUT, { level: 'baixo' }),
    phys('Aair', 'Garra descendente', [12, 7, 21], 3.5, FPAW('R'), { air: true, level: 'alto', react: 'pesado' }),
    phys('F1', 'Esmagamento — pisão esquerdo', [16, 7, 22], 4, null, { chain: 'F2',
      events: [area(16, 0.5, 1.5, { id: 'e1', dmg: 4, react: 'leve', level: 'baixo', split: SPLIT.contato, push: 0.5, hs: 6, jug: 25 })] }),
    phys('F2', 'Esmagamento — pisão direito', [17, 7, 24], 4.5, null, { chain: 'F3',
      events: [area(17, 0.5, 1.5, { id: 'e1', dmg: 4.5, react: 'pesado', level: 'baixo', split: SPLIT.contato, push: 0.6, hs: 7, jug: 25 })] }),
    phys('F3', 'Esmagamento — pisão duplo', [20, 8, 28], 5, null, {
      events: [area(20, 0.5, 1.9, { id: 'e1', dmg: 5, react: 'queda', level: 'baixo', split: SPLIT.contato, push: 0.9, hs: 8, jug: 25 })], note: 'Duplo agrupado: um único evento de dano.' }),
    phys('Ff', 'Ombro colossal', [16, 8, 25], 4.5, CHEST_Q, { motion: [{ from: 0, to: 16, dx: 0.6, ease: 'in' }], react: 'pesado', push: 1.2, hs: 8 }),
    phys('Fb', 'Coice colossal', [18, 7, 25], 4.5, [HPAW('L'), HPAW('R')], { react: 'pesado', push: 1.3, hs: 8, note: 'Arco duplo visual, um dano.' }),
    phys('Fu', 'Salto de massa', [17, 8, 25], 4.5, [FPAW('L'), FPAW('R')], { jump: { tick: 8, vy: 4.0, vx: 0.4 }, react: 'queda' }),
    phys('Fd', 'Pisão baixo', [15, 7, 24], 4, null, {
      events: [area(15, 0.5, 1.8, { id: 'e1', dmg: 4, react: 'leve', level: 'baixo', h: 0.45, split: SPLIT.contato, push: 0.5, hs: 6, jug: 25 })] }),
    phys('Fair', 'Queda de peso', [17, 8, 28], 5, null, { air: true,
      events: [{ type: 'land', id: 'e1', from: 10, to: 25, x0: -1.4, x1: 1.6, h: 0.7, dmg: 5, react: 'pesado', level: 'alto', split: SPLIT.contato, push: 1.0, hs: 8, jug: 25 }] }),
  ],
  specials: [
    special('FP-16-C-01', 'S1', 'Devorador de Titãs', 'Especial (toque)', [21, 47, 39], { dmg: 7.93, cd: 6, vigor: 12,
      events: [sw(FPAW('L'), 27, 31, ev('e1', 1.19)), sw(FPAW('R'), 37, 41, ev('e2', 1.19)), sw(SNOUT, 47, 51, ev('e3', 1.59)), sw(SKULL, 55, 59, ev('e4', 1.59)), area(65, 0.5, 1.8, ev('e5', 2.38, { level: 'baixo', react: 'queda' }))] }),
    special('FP-16-C-02', 'S2', 'Supremacia Predatória', '→ + Especial', [17, 36, 27], { dmg: 10.58, cd: 8, vigor: 16, investida: true, jump: { tick: 17, vy: 3.2, vx: 4.5 },
      motion: [{ from: 31, to: 50, dx: 1.4, ease: 'out' }],
      events: [{ type: 'body', id: 'e1', boxes: [FPAW('L'), FPAW('R'), CHEST_Q], from: 26, to: 31, ...ev('e1', 5.29, { react: 'queda', grab: true }) }, area(50, 0.4, 1.6, ev('e2', 5.29, { react: 'queda', level: 'baixo' }))] }),
    special('FP-16-C-03', 'S3', 'Rejeição do Soberano', '← + Especial', [10, 19, 25], { dmg: 7.93, cd: 9, vigor: 14,
      events: [react(10, 21, 2.8, CHEST_Q, 4, 7, 7.93)] }),
    special('FP-16-C-04', 'S4', 'Salto do Colosso', '↑ + Especial', [17, 36, 24], { dmg: 9.26, cd: 8, vigor: 15, jump: { tick: 17, vy: 6.8, vx: 1.6 },
      events: [land(37, 53, -1.5, 2.0, 9.26)] }),
    special('FP-16-C-05', 'S5', 'Ruína Continental', '↓ + Especial', [21, 15, 28], { dmg: 10.58, cd: 10, vigor: 17,
      events: [area(29, 0.5, 1.6, ev('e1', 6.35, { level: 'baixo', shake: 0.5 })), { ...area(30, -2.6, 2.6, ev('e2', 4.23, { level: 'baixo', react: 'leve', h: 0.35 })), until: 36, ring: true }] }),
    special('FP-16-C-06', 'S6', 'Rugido da Extinção', 'Especial (segurar)', [36, 27, 33], { dmg: 13.8, cd: 13, vigor: 25, hold: true,
      events: [beam('head', [0, -0.04, 0.42], 40, 63, [41, 48, 55, 62], 13.8)] }),
    special('FP-16-C-07', 'S7', 'Queda da Calamidade', 'Especial no ar', [13, 18, 29], { dmg: 10.58, cd: 9, vigor: 16, air: true,
      events: [land(13, 31, -1.8, 1.8, 10.58)] }),
  ],
};

export const MOVES_B = finalizeMoves({ humano: HUMANO, hibrido: HIBRIDO, fera: FERA }, 'FP-16');

/** transformações, reversão e despertar (39 ticks) */
export const SYSTEM_B = {
  hibrido: { key: 'T_hibrido', nome: 'Humana → Híbrida', total: TRANSITION_TICKS, swap: 19 },
  fera: { key: 'T_fera', nome: '→ Completa', total: TRANSITION_TICKS, swap: 19 },
  reverter: { key: 'T_reverter', nome: 'Reversão à humana', total: TRANSITION_TICKS, swap: 19 },
  despertar: { key: 'despertar', nome: 'Despertar — Predador Absoluto', total: TRANSITION_TICKS },
};

/** dash (ticks [início, deslocamento, freada]); deslocamento em m, vy = impulso vertical (m/s) */
export const DASH_B = {
  n: { dx: 1.8, dy: 0, ticks: [4, 10, 12] },
  f: { dx: 2.2, dy: 0, ticks: [4, 10, 12] },
  b: { dx: -1.9, dy: 0, ticks: [4, 9, 13] },
  u: { dx: 1.0, vy: 6.2, ticks: [5, 10, 14] },
  d: { dx: 1.3, vy: -8.5, ticks: [5, 10, 14] },
};

/** golpe fatal: Extinção dos Soberanos (840 ticks após a entrada confirmada) */
export const FATAL_B = {
  id: 'FP-16-FATAL', nome: 'Extinção dos Soberanos', cmd: '↓ + Transformar',
  entry: { humano: { range: 2.0, ph: [12, 5, 16], box: FIST('R') }, hibrido: { range: 2.2, ph: [12, 5, 16], box: FIST('R') }, fera: { range: 3.0, ph: [14, 6, 18], box: SNOUT } },
  ticks: 840,
  beats: [[0, 'Pressão: energia comprimida, anéis rubros'], [120, 'Manifestação: forma completa e rugido'], [240, 'Caçada: bote e derrubada'], [360, 'Supremacia: salto e esmagamento'], [480, 'Concentração: mandíbula abre, núcleo branco'], [660, 'Extinção: rajada cinematográfica'], [780, 'Soberania: rugido final']],
};
