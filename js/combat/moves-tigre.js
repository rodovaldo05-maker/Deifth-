// FRUTO PERDIDO | FRUTA DO TIGRE BRANCO — CELESTIAL — ficha de golpes V5.1 (seções 03 a 06).
// 36 famílias de golpes físicos (12 por forma, cadeias neutras A1/A2/A3 e F1/F2/F3), 21 especiais FP-11-H/I/C
// (IDs, dano, recarga e vigor da V4; fases e eventos V5.1), dash por forma, transformações, despertar e o
// golpe fatal Julgamento das Sete Constelações (540 ticks). Mesmo formato de MOVES (moves.js).
// Eventos próprios do Tigre:
//  area + blades: lâminas de metal celestial que brotam do piso (janela de crescimento de 4 ticks; anel com r0)
//  wave: frente de onda espiritual que avança de [from, to) até len m com meia-abertura half (graus); cada
//        onda atinge cada alvo uma única vez na passagem (não é feixe contínuo)
//  react + dodge: a janela reativa da Híbrida é uma esquiva (invulnerável só na janela prevista)
// Marcas celestiais (fight.js): +1 por aparada válida ou especial cortante confirmado (cut), máximo 3, 8 s
// cada; o contragolpe (counter) consome as marcas no contato confirmado: +5% de dano por marca.
import { SPLIT, TRANSITION_TICKS } from './rules.js';
import { phys, special, sw, area, ev, finalizeMoves, FIST, SOLE, HEEL, TORSO, FPAW, HPAW, CHEST_Q } from './moves.js';

/** garra (mão aberta, contato um pouco à frente do punho) */
export const CLAW = (S) => ({ bone: `hand_${S}`, off: [0, -0.1, 0.035], r: 0.17 });
/** energia espiritual pura (sem bônus físico) */
export const ENERGIA = [0, 1];
/** corte de garra/pata de um especial: varredura do membro, dano físico, efeito de crescente */
const cut = (boxes, from, to, dmg, o = {}) => sw(boxes, from, to, ev('e1', dmg, { split: SPLIT.fisico, react: 'leve', push: 0.45, hs: 3, claw: true, ...o }));
/** lâminas do piso: área à frente [x0, x1] que cresce por 4 ticks */
const blades = (tick, x0, x1, dmg, o = {}) => ({ ...area(tick, x0, x1, ev('b', dmg, { split: ENERGIA, react: 'leve', level: 'baixo', h: 1.1, push: 0.35, hs: 3, ...o })), until: tick + 4, blades: true });
/** anel de lâminas entre os raios r0 e r (em volta do corpo) */
const bladeRing = (tick, r0, r, dmg, o = {}) => ({ ...blades(tick, -r, r, dmg, o), ring: true, r0 });
/** frente de onda espiritual */
const wave = (from, to, len, half, dmg, o = {}) => ({ type: 'wave', id: 'w', from, to, len, half, ...ev('w', dmg, { split: ENERGIA, react: 'pesado', level: 'medio', push: 0.9, hs: 5, ...o }) });
/** janela reativa (aparada especial ou esquiva) com resposta de garra/pata após delay ticks */
const react = (from, to, range, boxes, delay, dur, dmg, o = {}) => ({ type: 'react', id: 'e1', from, to, range, kick: { boxes: [].concat(boxes), delay, dur }, ...ev('e1', dmg, { split: SPLIT.fisico, react: 'pesado', push: 1.1, hs: 6, claw: true, ...o }) });
const grab = (boxes, from, to) => ({ type: 'grab', id: 'g', boxes: [].concat(boxes), from, to, dmg: 0 });
const land = (from, to, x0, x1, dmg, o = {}) => ({ type: 'land', id: 'e1', from, to, x0, x1, h: 0.9, ...ev('e1', dmg, { split: SPLIT.fisico, level: 'alto', react: 'queda', push: 1.0, hs: 5, shake: 0.35, ...o }) });
const pct = (D, ps) => ps.map((p) => +(D * p).toFixed(3));

// =============================================================================================
// FORMA HUMANA — precisão marcial: socos, palmas, garras curtas e chutes limpos
const HUMANO = {
  physical: [
    phys('A1', 'Direto', [8, 4, 10], 1.8, FIST('L'), { chain: 'A2', push: 0.25, hs: 3 }),
    phys('A2', 'Cruzado', [9, 4, 11], 2.2, FIST('R'), { chain: 'A3', hs: 3 }),
    phys('A3', 'Garra curta', [11, 5, 15], 2.7, CLAW('L'), { react: 'pesado', push: 0.6, hs: 4, extra: { claw: true } }),
    phys('Af', 'Palma perfurante', [10, 5, 15], 2.8, FIST('R'), { motion: [{ from: 0, to: 10, dx: 0.4 }], react: 'pesado', push: 0.7, hs: 4 }),
    phys('Ab', 'Corte defensivo', [10, 4, 13], 2, CLAW('L'), { motion: [{ from: 0, to: 8, dx: -0.4 }], extra: { claw: true } }),
    phys('Au', 'Gancho ascendente', [10, 5, 15], 2.7, FIST('R'), { react: 'lancar', launch: 5.6, hs: 4 }),
    phys('Ad', 'Garra baixa', [9, 4, 13], 2, CLAW('R'), { level: 'baixo', extra: { claw: true } }),
    phys('Aair', 'Cortes cruzados', [9, 5, 16], 2.5, [CLAW('L'), CLAW('R')], { air: true, level: 'alto', react: 'pesado', extra: { claw: true } }),
    phys('F1', 'Chute frontal', [13, 5, 18], 3, SOLE('L'), { chain: 'F2', push: 0.6, hs: 4 }),
    phys('F2', 'Chute circular', [14, 6, 20], 3.5, SOLE('R'), { chain: 'F3', react: 'pesado', hs: 5 }),
    phys('F3', 'Chute lateral de calcanhar', [16, 6, 23], 4, HEEL('R'), { react: 'pesado', push: 1.0, hs: 5, motion: [{ from: 6, to: 16, dx: 0.25 }] }),
    phys('Ff', 'Chute frontal duplo', [14, 12, 22], 4, null, { motion: [{ from: 0, to: 14, dx: 0.35 }],
      events: [sw(SOLE('R'), 14, 19, { id: 'e1', dmg: 1.6, react: 'leve', level: 'medio', split: SPLIT.fisico, push: 0.3, hs: 3, jug: 25 }), sw(SOLE('R'), 20, 26, { id: 'e2', dmg: 2.4, react: 'pesado', level: 'medio', split: SPLIT.fisico, push: 0.9, hs: 5, jug: 25 })],
      trail: ['foot_R'], note: 'Dois contatos 40/60; o segundo só se o alcance permitir.' }),
    phys('Fb', 'Chute giratório recuado', [15, 6, 22], 3.7, HEEL('R'), { motion: [{ from: 0, to: 9, dx: -0.35 }], react: 'pesado', push: 1.0, hs: 5 }),
    phys('Fu', 'Chute lançador', [14, 6, 21], 3.8, SOLE('R'), { react: 'lancar', launch: 6.0, hs: 5 }),
    phys('Fd', 'Rasteira circular', [13, 6, 20], 3.4, SOLE('L'), { level: 'baixo', react: 'queda', push: 0.4 }),
    phys('Fair', 'Voadora celestial', [12, 7, 22], 4, SOLE('R'), { air: true, level: 'alto', react: 'pesado', push: 1.0, hs: 5 }),
  ],
  specials: [
    special('FP-11-H-01', 'S1', 'Presas do Oeste', 'Especial (toque)', [13, 25, 19], { dmg: 6, cd: 6, vigor: 12, cut: true,
      events: [cut(CLAW('L'), 16, 20, 1.8), cut(CLAW('R'), 24, 28, 1.8), cut([CLAW('L'), CLAW('R')], 32, 36, 2.4, { react: 'pesado', push: 0.8, hs: 5, x: true })],
      note: 'Três cortes cruzados 30/30/40% (ticks globais 17, 25, 33); o alvo pode sair após o primeiro contato.' }),
    special('FP-11-H-02', 'S2', 'Caçada Celestial', '→ + Especial', [17, 30, 27], { dmg: 8, cd: 8, vigor: 16, investida: true, cut: true,
      motion: [{ from: 17, to: 27, dx: 2.2, ease: 'in' }],
      events: [cut(CLAW('R'), 29, 33, 3.6, { stop: true }), cut(CLAW('L'), 39, 43, 4.4, { react: 'pesado', push: 0.9, hs: 5 })],
      note: 'Duas passadas (A0–9), corte de dentro para fora (A13) e de retorno (A23), 45/55%; o avanço não causa dano.' }),
    special('FP-11-H-03', 'S3', 'Guarda de Baihu', '← + Especial', [10, 19, 25], { dmg: 6, cd: 9, vigor: 14, counter: true,
      events: [react(10, 18, 2.2, CLAW('R'), 7, 5, 6)], note: 'Aparada especial A0–7; resposta em k+7 só após gatilho válido. Consome as marcas no acerto (+5% cada).' }),
    special('FP-11-H-04', 'S4', 'Ascensão das Garras', '↑ + Especial', [17, 10, 24], { dmg: 7, cd: 8, vigor: 15, cut: true,
      events: [cut(CLAW('R'), 21, 25, 7, { react: 'lancar', launch: 6.4, push: 0.4, hs: 5 })], note: 'Corte de baixo para cima (A5); não sobe junto automaticamente.' }),
    special('FP-11-H-05', 'S5', 'Ruptura Sagrada', '↓ + Especial', [21, 24, 28], { dmg: 8, cd: 10, vigor: 17, cut: true,
      events: [blades(29, 0.45, 1.4, 2.4), blades(35, 1.3, 2.3, 2.8), blades(41, 2.2, 3.2, 2.8, { react: 'pesado' })],
      note: 'Palma no solo; três fileiras de lâminas (A8/14/20) 30/35/35% de energia, só para quem estiver no volume.' }),
    special('FP-11-H-06', 'S6', 'Rugido do Oeste', 'Especial (segurar)', [36, 27, 33], { dmg: 12, cd: 13, vigor: 25, hold: true,
      events: [wave(40, 60, 7, 22.5, 12)], note: 'Onda semicircular de 7 m e 45°: um contato por alvo; sem feixe contínuo.' }),
    special('FP-11-H-07', 'S7', 'Julgamento Descendente', 'Especial no ar', [13, 27, 29], { dmg: 8, cd: 9, vigor: 16, air: true, cut: true,
      events: [cut([CLAW('L'), CLAW('R')], 21, 37, 8, { react: 'pesado', level: 'alto', push: 0.9, hs: 5 })], note: 'Primeiro contato válido em A8–23: 100% agrupado, sem dano de piso.' }),
  ],
};

// =============================================================================================
// FORMA HÍBRIDA — garras, cauda de contrapeso e cadências curtas
const HIBRIDO = {
  physical: [
    phys('A1', 'Garra esquerda', [8, 4, 10], 2, CLAW('L'), { chain: 'A2', hs: 3, extra: { claw: true } }),
    phys('A2', 'Garra direita', [8, 5, 11], 2.4, CLAW('R'), { chain: 'A3', hs: 3, extra: { claw: true } }),
    phys('A3', 'Garra cruzada', [10, 5, 15], 2.9, [CLAW('L'), CLAW('R')], { react: 'pesado', push: 0.6, hs: 4, extra: { claw: true } }),
    phys('Af', 'Garra de avanço', [10, 5, 15], 3, CLAW('R'), { motion: [{ from: 0, to: 10, dx: 0.5 }], react: 'pesado', push: 0.7, extra: { claw: true } }),
    phys('Ab', 'Garra de retorno', [9, 4, 14], 2.2, CLAW('L'), { motion: [{ from: 0, to: 8, dx: -0.35 }], extra: { claw: true } }),
    phys('Au', 'Garra ascendente', [10, 5, 16], 2.9, CLAW('R'), { react: 'lancar', launch: 5.8, hs: 4, extra: { claw: true } }),
    phys('Ad', 'Corte de caça baixo', [9, 5, 13], 2.2, CLAW('R'), { level: 'baixo', extra: { claw: true } }),
    phys('Aair', 'Tesoura de garras', [10, 6, 16], 2.8, [CLAW('L'), CLAW('R')], { air: true, level: 'alto', react: 'pesado', extra: { claw: true } }),
    phys('F1', 'Chute de garra', [12, 5, 18], 3.2, SOLE('L'), { chain: 'F2', push: 0.6 }),
    phys('F2', 'Chute circular', [13, 6, 20], 3.6, SOLE('R'), { chain: 'F3', react: 'pesado', hs: 5 }),
    phys('F3', 'Calcanhar descendente', [15, 6, 22], 4.1, HEEL('R'), { react: 'pesado', level: 'alto', push: 0.8, hs: 5 }),
    phys('Ff', 'Chute de bote', [13, 7, 20], 4.2, SOLE('R'), { jump: { tick: 9, vy: 2.4, vx: 2.2 }, react: 'pesado', push: 0.9, hs: 5 }),
    phys('Fb', 'Coice giratório felino', [14, 6, 21], 3.8, HEEL('R'), { motion: [{ from: 0, to: 8, dx: -0.3 }], react: 'pesado', push: 1.0, hs: 5 }),
    phys('Fu', 'Chute ascendente de caça', [13, 6, 20], 4, SOLE('R'), { react: 'lancar', launch: 6.0, hs: 5 }),
    phys('Fd', 'Rasteira predatória', [12, 6, 20], 3.6, SOLE('L'), { level: 'baixo', react: 'queda', push: 0.4 }),
    phys('Fair', 'Voadora de garras', [12, 7, 22], 4.3, SOLE('R'), { air: true, level: 'alto', react: 'pesado', push: 1.0, hs: 5 }),
  ],
  specials: [
    (() => {
      const ticks = [21, 28, 36, 44, 52, 60, 67], dm = pct(6.48, [0.12, 0.12, 0.12, 0.14, 0.14, 0.16, 0.2]);
      const hands = [CLAW('L'), CLAW('R'), CLAW('L'), CLAW('R'), CLAW('L'), CLAW('R'), [CLAW('L'), CLAW('R')]];
      return special('FP-11-I-01', 'S1', 'Dança das Sete Garras', 'Especial (toque)', [17, 54, 28], { dmg: 6.48, cd: 6, vigor: 12, cut: true,
        motion: [{ from: 17, to: 70, dx: 0.7, ease: 'lin' }],
        events: ticks.map((t, i) => cut(hands[i], t - 1, t + 3, dm[i], i === 6 ? { react: 'pesado', push: 0.8, hs: 5, x: true } : {})),
        note: 'Sete cortes (A4/11/19/27/35/43/50): 12/12/12/14/14/16/20%; um evento por corte.' });
    })(),
    special('FP-11-I-02', 'S2', 'Predador Celestial', '→ + Especial', [17, 39, 27], { dmg: 8.64, cd: 8, vigor: 16, investida: true,
      motion: [{ from: 17, to: 27, dx: 1.7, ease: 'in' }],
      events: [grab([CLAW('L'), CLAW('R'), TORSO], 28, 32), area(47, 0.2, 1.6, ev('e1', 8.64, { split: SPLIT.fisico, react: 'queda', level: 'medio', push: 1.2, hs: 6 }))],
      note: 'Captura no primeiro overlap legal (A11–14, sem dano); arremesso lateral no A30. Sem captura, nenhum dano.' }),
    special('FP-11-I-03', 'S3', 'Reflexo Divino', '← + Especial', [10, 19, 25], { dmg: 6.48, cd: 9, vigor: 14, counter: true,
      events: [react(10, 17, 2.0, CLAW('R'), 8, 5, 6.48, { dodge: true })], note: 'Esquiva lateral limitada A0–6; com contato interceptado, corte de retorno em k+8. Não gera marca pela esquiva.' }),
    special('FP-11-I-04', 'S4', 'Presas Ascendentes', '↑ + Especial', [17, 24, 24], { dmg: 7.56, cd: 8, vigor: 15, cut: true, jump: { tick: 17, vy: 4.8, vx: 0.3 },
      events: [cut(CLAW('L'), 20, 24, 3.4, { react: 'lancar', launch: 6.2, hs: 4 }), cut(CLAW('R'), 31, 35, 4.16, { react: 'pesado', push: 0.8, hs: 5 })],
      note: 'Cortes A4/A15 45/55%; no máximo um lançamento por execução.' }),
    special('FP-11-I-05', 'S5', 'Prisão das Lâminas', '↓ + Especial', [21, 27, 28], { dmg: 8.64, cd: 10, vigor: 17, cut: true,
      events: [blades(26, 0.9, 2.5, 2.59, { sector: 0 }), blades(34, 0.9, 2.5, 2.59, { sector: 1 }), blades(42, 1.1, 2.3, 3.46, { react: 'pesado', sector: 2 })],
      note: 'Quatro marcas em volta do ponto; setores A5/A13, fechamento no centro A21 (30/30/40% energia). Prisão não é atordoamento contínuo.' }),
    special('FP-11-I-06', 'S6', 'Rugido do General Celestial', 'Especial (segurar)', [36, 27, 33], { dmg: 12.96, cd: 13, vigor: 25, hold: true,
      events: [wave(41, 61, 8, 25, 12.96)], note: 'Uma onda de 8 m e 50°: um contato por alvo; pressão sem dano contínuo.' }),
    special('FP-11-I-07', 'S7', 'Caçada dos Céus', 'Especial no ar', [13, 30, 29], { dmg: 8.64, cd: 9, vigor: 16, air: true, cut: true,
      motion: [{ from: 13, to: 23, dx: 1.0 }],
      events: [cut([CLAW('L'), CLAW('R')], 31, 40, 8.64, { react: 'pesado', level: 'alto', push: 0.9, hs: 5 })], note: 'Avanço aéreo curto (A0–10) e janela de corte descendente A18–26.' }),
  ],
};

// =============================================================================================
// FORMA COMPLETA — patadas com três apoios, bote, coice e ondas das sete constelações
const FERA = {
  physical: [
    phys('A1', 'Patada esquerda', [9, 5, 12], 2.1, FPAW('L'), { chain: 'A2', hs: 3, extra: { claw: true } }),
    phys('A2', 'Patada direita', [9, 5, 13], 2.5, FPAW('R'), { chain: 'A3', hs: 3, extra: { claw: true } }),
    phys('A3', 'Patada cruzada', [12, 6, 18], 3.1, FPAW('L'), { react: 'pesado', push: 0.7, hs: 4, extra: { claw: true } }),
    phys('Af', 'Bote curto', [11, 6, 18], 3.2, FPAW('R'), { motion: [{ from: 0, to: 12, dx: 0.5 }], react: 'pesado', push: 0.7, extra: { claw: true } }),
    phys('Ab', 'Patada de retorno', [11, 5, 16], 2.3, FPAW('L'), { motion: [{ from: 0, to: 10, dx: -0.45 }], extra: { claw: true } }),
    phys('Au', 'Patada ascendente', [12, 6, 18], 3, FPAW('R'), { react: 'lancar', launch: 6, hs: 4, extra: { claw: true } }),
    phys('Ad', 'Corte baixo', [10, 5, 16], 2.3, FPAW('R'), { level: 'baixo', extra: { claw: true } }),
    phys('Aair', 'Patada aérea', [10, 6, 19], 2.9, FPAW('R'), { air: true, level: 'alto', react: 'pesado', extra: { claw: true } }),
    phys('F1', 'Pata pesada', [14, 6, 21], 3.3, FPAW('L'), { chain: 'F2', react: 'pesado', push: 0.6, hs: 4 }),
    phys('F2', 'Dupla alternada', [15, 10, 23], 3.8, null, { chain: 'F3',
      events: [sw(FPAW('L'), 15, 20, { id: 'e1', dmg: 1.9, react: 'leve', level: 'medio', split: SPLIT.fisico, push: 0.3, hs: 3, jug: 25 }), sw(FPAW('R'), 20, 25, { id: 'e2', dmg: 1.9, react: 'pesado', level: 'medio', split: SPLIT.fisico, push: 0.7, hs: 4, jug: 25 })],
      trail: ['fPaw_L', 'fPaw_R'], note: 'Duas patadas dividem o dano.' }),
    phys('F3', 'Pisada', [17, 6, 25], 4.4, null, {
      events: [area(17, 0.5, 1.8, { id: 'e1', dmg: 4.4, react: 'queda', level: 'baixo', split: SPLIT.contato, push: 0.8, hs: 5, jug: 25 })], note: 'Duas patas no piso: um único evento agrupado.' }),
    phys('Ff', 'Passo e patada frontal', [14, 7, 22], 4.3, FPAW('R'), { motion: [{ from: 0, to: 14, dx: 0.55 }], react: 'pesado', push: 0.9, hs: 5 }),
    phys('Fb', 'Coice traseiro', [15, 6, 24], 4, [HPAW('L'), HPAW('R')], { react: 'pesado', push: 1.1, hs: 5, note: 'Giro limitado, traseira em direção ao alvo; sem dano frontal fictício.' }),
    phys('Fu', 'Salto e patada', [15, 12, 24], 4.1, [FPAW('L'), FPAW('R')], { jump: { tick: 10, vy: 3.8, vx: 0.6 }, react: 'queda', hs: 5 }),
    phys('Fd', 'Varredura felina', [14, 7, 23], 3.8, FPAW('R'), { level: 'baixo', react: 'queda', push: 0.4 }),
    phys('Fair', 'Queda de duas patas', [12, 8, 25], 4.5, null, { air: true,
      events: [{ type: 'land', id: 'e1', from: 10, to: 24, x0: -1.2, x1: 1.6, h: 0.7, dmg: 4.5, react: 'pesado', level: 'alto', split: SPLIT.contato, push: 1.0, hs: 5, jug: 25 }] }),
  ],
  specials: [
    special('FP-11-C-01', 'S1', 'Massacre das Garras Celestiais', 'Especial (toque)', [17, 29, 24], { dmg: 6.9, cd: 6, vigor: 12, cut: true,
      events: [cut(FPAW('L'), 21, 25, 2.07), cut(FPAW('R'), 29, 33, 2.07), cut(FPAW('L'), 40, 44, 2.76, { react: 'pesado', push: 0.8, hs: 5, x: true })],
      note: 'Patadas A5/13/24 (30/30/40%), cada uma exige a pata no volume; pata de apoio fixa.' }),
    special('FP-11-C-02', 'S2', 'Caçada do Horizonte', '→ + Especial', [17, 39, 27], { dmg: 9.2, cd: 8, vigor: 16, investida: true, cut: true, jump: { tick: 32, vy: 2.8, vx: 3.2 },
      motion: [{ from: 17, to: 31, dx: 2.3, ease: 'in' }],
      events: [{ type: 'body', id: 'e1', boxes: [FPAW('L'), FPAW('R'), CHEST_Q], from: 40, to: 46, ...ev('e1', 9.2, { split: SPLIT.fisico, react: 'queda', push: 1.0, hs: 6, claw: true }) }],
      note: 'Galope curto (A0–14), lança o corpo (A15–22) e bote em A23–28; parede ou alvo fora da linha impedem o bote.' }),
    special('FP-11-C-03', 'S3', 'Guardião do Oeste', '← + Especial', [10, 19, 25], { dmg: 6.9, cd: 9, vigor: 14, counter: true,
      events: [react(10, 18, 2.8, FPAW('R'), 7, 5, 6.9)], note: 'Aparada frontal A0–7; patada de retorno em k+7; consome as marcas só se conectar.' }),
    special('FP-11-C-04', 'S4', 'Salto das Constelações', '↑ + Especial', [17, 39, 24], { dmg: 8.05, cd: 8, vigor: 15, cut: true, jump: { tick: 17, vy: 6.0, vx: 1.5 },
      events: [land(41, 52, -1.4, 1.8, 8.05)], note: 'Sete pontos no arco do salto; primeiro contato válido em A24–34, agrupado das patas.' }),
    special('FP-11-C-05', 'S5', 'Domínio Metálico', '↓ + Especial', [21, 33, 28], { dmg: 9.2, cd: 10, vigor: 17, cut: true,
      events: [bladeRing(27, 0, 1.2, 2.76), bladeRing(36, 1.2, 2.4, 3.22), bladeRing(46, 2.4, 3.6, 3.22, { react: 'pesado' })],
      note: 'Três anéis de lâminas (raios 1,2/2,4/3,6 m) em A6/15/25: um contato por anel e alvo.' }),
    (() => {
      const ticks = [42, 52, 62, 72, 82, 92, 102], dm = pct(13.8, [0.1, 0.12, 0.12, 0.14, 0.14, 0.16, 0.22]);
      return special('FP-11-C-06', 'S6', 'Rugido das Sete Constelações', 'Especial (segurar)', [36, 72, 36], { dmg: 13.8, cd: 13, vigor: 25, hold: true,
        events: ticks.map((t, i) => wave(t, t + 18, 9, 27.5, dm[i], { react: i === 6 ? 'pesado' : 'leve', push: i === 6 ? 1.0 : 0.3, hs: i === 6 ? 5 : 2, seal: i })),
        note: 'Sete ondas separadas (A6…A66): 10/12/12/14/14/16/22% de 13,8 D; interrupção cancela só as futuras.' });
    })(),
    special('FP-11-C-07', 'S7', 'Queda do General Divino', 'Especial no ar', [13, 30, 29], { dmg: 9.2, cd: 9, vigor: 16, air: true, cut: true,
      events: [land(24, 39, -1.3, 1.7, 9.2, { split: [0.8, 0.2] })], note: 'Primeiro impacto válido A11–25: 80% físico das patas + 20% espiritual no mesmo contato.' }),
  ],
};

export const MOVES_T = finalizeMoves({ humano: HUMANO, hibrido: HIBRIDO, fera: FERA }, 'FP-11');

/** transformações, reversão e despertar (39 ticks) */
export const SYSTEM_T = {
  hibrido: { key: 'T_hibrido', nome: 'Humana → Híbrida', total: TRANSITION_TICKS, swap: 19 },
  fera: { key: 'T_fera', nome: '→ Completa', total: TRANSITION_TICKS, swap: 19 },
  reverter: { key: 'T_reverter', nome: 'Reversão à humana', total: TRANSITION_TICKS, swap: 19 },
  despertar: { key: 'despertar', nome: 'Despertar — Soberano Celestial do Oeste', total: TRANSITION_TICKS },
};

/** dash por forma (humana 18, híbrida 16, completa 24 ticks); 7 ticks iniciais de esquiva quando elegível */
const dashSet = (t, k) => ({
  n: { dx: 1.8 * k, dy: 0, ticks: t }, f: { dx: 2.3 * k, dy: 0, ticks: t }, b: { dx: -1.9 * k, dy: 0, ticks: t },
  u: { dx: 1.0 * k, vy: 6.2, ticks: t }, d: { dx: 1.3 * k, vy: -8.5, ticks: t },
});
export const DASH_T_FORM = { humano: dashSet([4, 7, 7], 1), hibrido: dashSet([3, 7, 6], 1.05), fera: dashSet([6, 10, 8], 1.1) };
export const DASH_T = DASH_T_FORM.humano;

/** golpe fatal: Julgamento das Sete Constelações (540 ticks após a entrada confirmada, sem troca de forma) */
export const FATAL_T = {
  id: 'FP-11-FATAL', nome: 'Julgamento das Sete Constelações', cmd: '↓ + Transformar',
  entry: { humano: { range: 2.0, ph: [12, 5, 16], box: FIST('R') }, hibrido: { range: 2.2, ph: [12, 5, 16], box: CLAW('R') }, fera: { range: 2.8, ph: [14, 6, 18], box: FPAW('R') } },
  ticks: 540,
  cuts: [128, 144, 160, 176, 192, 208, 224],
  beats: [[0, 'Convocação: sete pontos dourados no céu'], [120, 'Sete cortes'], [240, 'Manifestação de Baihu'], [360, 'Julgamento: corte em X'], [480, 'Vitória: constelações se apagam']],
};
