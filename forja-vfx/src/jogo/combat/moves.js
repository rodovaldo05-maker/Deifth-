// FRUTO PERDIDO | CAVALO DEMÔNIO — ficha de golpes V5.1 (seções 03 a 06).
// 36 famílias de golpes físicos (12 por forma, com cadeias neutras A1/A2/A3 e F1/F2/F3), 21 especiais
// (humana e completa preservam nomes/IDs/parâmetros V4; híbrida recebe 7 técnicas próprias), dash,
// transformações, despertar e golpe fatal. Tempos em ticks de 60 Hz, intervalos [início, fim).
// Dano = orçamento por alvo por execução, em D (1% da vida máxima padronizada).
//
// Eventos de contato:
//  sweep: volumes de membro varridos entre ticks { boxes:[{bone, off, r}], from, to }
//  area:  área no piso à frente (x0..x1 m no sentido do olhar, até a altura h) num tick
//  body:  colisão do corpo em avanço (investida) { boxes, from, to }; para o avanço no alvo
//  land:  dispara no pouso confirmado dentro da janela [from, to); área em volta do ponto de pouso
//  react: janela reativa [from, to) com gatilho de alcance; se o alvo entra, executa o golpe (kick)
// Efeitos (fx) e sons (sfx) são pistas visuais/sonoras por tick; dano só vem dos eventos.
import { v4, sec, SPLIT, TRANSITION_TICKS, FATAL } from './rules.js';

const FIST = (S) => ({ bone: `hand_${S}`, off: [0, -0.09, 0.02], r: 0.15 });
const SOLE = (S) => ({ bone: `foot_${S}`, off: [0, -0.06, 0.07], r: 0.17 });
const HEEL = (S) => ({ bone: `foot_${S}`, off: [0, -0.07, -0.04], r: 0.17 });
const KNEE = (S) => ({ bone: `shin_${S}`, off: [0, 0, 0.06], r: 0.17 });
const ELBOW = (S) => ({ bone: `foreArm_${S}`, off: [0, 0, -0.03], r: 0.16 });
const SHOULDER = (S) => ({ bone: `upperArm_${S}`, off: [0, 0.02, 0.04], r: 0.24 });
const TORSO = { bone: 'chest', off: [0, 0, 0.12], r: 0.3 };
// completa
const SNOUT = { bone: 'head', off: [0, -0.06, 0.36], r: 0.2 };
const SKULL = { bone: 'head', off: [0, 0.04, 0.14], r: 0.26 };
const HORN = (S) => ({ bone: `ear${S}`, off: [0, 0.12, 0.03], r: 0.15 });
const FPAW = (S) => ({ bone: `fPaw_${S}`, off: [0, -0.03, 0.06], r: 0.18 });
const HPAW = (S) => ({ bone: `hPaw_${S}`, off: [0, -0.03, -0.04], r: 0.2 });
const CHEST_Q = { bone: 'chest', off: [0, -0.05, 0.3], r: 0.42 };

const sw = (boxes, from, to, o = {}) => ({ type: 'sweep', boxes: [].concat(boxes), from, to, ...o });
const area = (tick, x0, x1, o = {}) => ({ type: 'area', tick, x0, x1, h: 0.7, ...o });

/** golpe físico: fases [prep, ativo, rec]; evento varrido padrão na janela ativa */
function phys(key, nome, ph, dmg, boxes, o = {}) {
  const [p, a] = ph;
  const bx = boxes ? [].concat(boxes) : [];
  const ev = o.events || [sw(boxes, o.from ?? p, o.to ?? p + a, { id: 'e1', dmg, react: o.react || 'leve', level: o.level || 'medio', split: o.split || SPLIT.fisico, push: o.push ?? 0.35, hs: o.hs ?? 5, launch: o.launch, jug: 25 })];
  return { key, nome, ph, total: ph[0] + ph[1] + ph[2], dmg, kind: key[0] === 'A' ? 'ataque' : 'forte', vigor: key[0] === 'A' ? 3 : 6, events: ev, fx: o.fx || [], sfx: o.sfx || [{ t: Math.max(0, p - 3), s: key[0] === 'A' ? 'golpeAr' : 'giro' }], motion: o.motion || [], jump: o.jump, air: !!o.air, chain: o.chain, trail: o.trail ?? bx.map((b) => b.bone), ...o.extra };
}
/** especial: ID, comando e parâmetros da ficha */
function special(id, key, nome, cmd, ph, o) {
  return { id, key, nome, cmd, ph, total: ph[0] + ph[1] + ph[2], kind: 'especial', dmg: o.dmg, cd: sec(o.cd), vigor: o.vigor, events: o.events, fx: o.fx || [], sfx: o.sfx || [], motion: o.motion || [], jump: o.jump, air: !!o.air, investida: !!o.investida, armor: o.armor, hold: !!o.hold, trail: o.trail || [], cam: o.cam, note: o.note, cut: !!o.cut, counter: !!o.counter };
}
const ev = (id, dmg, o) => ({ id, dmg, react: 'pesado', level: 'medio', split: SPLIT.contato, push: 0.8, hs: 8, jug: 40, ...o });

// =============================================================================================
// FORMA HUMANA
const HUMANO = {
  physical: [
    phys('A1', 'Direto esquerdo', [8, 4, 11], 2, FIST('L'), { chain: 'A2', push: 0.25, hs: 4 }),
    phys('A2', 'Cruzado direito', [9, 5, 12], 2.5, FIST('R'), { chain: 'A3', hs: 5 }),
    phys('A3', 'Gancho curto', [12, 5, 17], 3.5, FIST('L'), { react: 'pesado', push: 0.6, hs: 7 }),
    phys('Af', 'Ombrada + direto', [11, 6, 17], 3.5, [SHOULDER('R'), FIST('R')], { motion: [{ from: 0, to: 12, dx: 0.5 }], react: 'pesado', push: 0.7, hs: 6 }),
    phys('Ab', 'Recuo e resposta', [10, 4, 14], 2.5, FIST('L'), { motion: [{ from: 0, to: 9, dx: -0.45 }] }),
    phys('Au', 'Gancho ascendente', [12, 5, 17], 3.5, FIST('R'), { react: 'lancar', launch: 5.6, hs: 6 }),
    phys('Ad', 'Soco baixo', [10, 5, 14], 2.5, FIST('R'), { level: 'baixo' }),
    phys('Aair', 'Punho descendente', [9, 5, 15], 3, FIST('R'), { air: true, level: 'alto', react: 'pesado' }),
    phys('F1', 'Chute frontal', [12, 5, 16], 3, SOLE('L'), { chain: 'F2', push: 0.6 }),
    phys('F2', 'Chute circular', [13, 5, 17], 3.5, SOLE('R'), { chain: 'F3', react: 'pesado', hs: 6 }),
    phys('F3', 'Pisão final', [16, 6, 22], 4.5, null, {
      events: [area(16, 0.15, 1.25, { id: 'e1', dmg: 4.5, react: 'queda', level: 'baixo', split: SPLIT.contato, push: 0.8, hs: 7, jug: 25 })],
      fx: [{ t: 16, k: 'erupcao', x0: 0.2, x1: 1.2, h: 0.55, ttl: 0.35 }, { t: 16, k: 'poeira', x: 0.5, n: 10 }], sfx: [{ t: 13, s: 'giro' }, { t: 16, s: 'pisao' }],
    }),
    phys('Ff', 'Chute de sola', [12, 5, 17], 4, SOLE('R'), { motion: [{ from: 0, to: 12, dx: 0.5 }], react: 'pesado', push: 0.9, fx: [{ t: 12, k: 'cone', bone: 'foot_R', until: 17, s: 0.6 }] }),
    phys('Fb', 'Coice giratório', [14, 6, 20], 5, HEEL('R'), { motion: [{ from: 0, to: 8, dx: -0.3 }], react: 'pesado', push: 1.0, hs: 8, fx: [{ t: 13, k: 'rastro', bone: 'foot_R', until: 20, w: 0.2, arc: true }] }),
    phys('Fu', 'Chute ascendente', [14, 6, 20], 4.5, SOLE('R'), { jump: { tick: 12, vy: 4.6, vx: 0.3 }, react: 'lancar', launch: 6.2, hs: 7, fx: [{ t: 13, k: 'rastro', bone: 'foot_R', until: 21, w: 0.18, arc: true }] }),
    phys('Fd', 'Pisão rasteiro', [13, 5, 19], 3.5, null, {
      events: [area(13, 0.2, 1.7, { id: 'e1', dmg: 3.5, react: 'leve', level: 'baixo', h: 0.45, split: SPLIT.contato, push: 0.4, hs: 5, jug: 25 })],
      fx: [{ t: 13, k: 'erupcao', x0: 0.25, x1: 1.6, h: 0.3, ttl: 0.3 }, { t: 13, k: 'pegada', bone: 'foot_R' }], sfx: [{ t: 13, s: 'pisao' }],
    }),
    phys('Fair', 'Voadora dupla', [12, 6, 20], 4, [SOLE('L'), SOLE('R')], { air: true, level: 'alto', react: 'pesado', push: 1.0, hs: 7 }),
  ],
  specials: [
    special('FP-22-H-01', 'S1', 'Pisão Infernal', 'Especial (toque)', v4(0.22, 0.14, 0.32), {
      dmg: 6, cd: 6, vigor: 12,
      events: [area(17, 0.2, 2.2, ev('e1', 6, { split: SPLIT.erupcao, level: 'baixo', react: 'pesado', h: 0.7, shake: 0.35 }))],
      fx: [{ t: 6, k: 'chamaOsso', bone: 'shin_R', until: 17, s: 0.55, grow: true }, { t: 17, k: 'erupcao', x0: 0.25, x1: 2.2, h: 1.1, ttl: 0.45, fan: true }, { t: 17, k: 'fissura', x: 0.9, r: 1.1 }, { t: 17, k: 'pedras', x: 1, n: 10 }, { t: 17, k: 'pegada', bone: 'foot_R' }],
      sfx: [{ t: 7, s: 'sopro' }, { t: 17, s: 'grave' }, { t: 18, s: 'sopro' }],
    }),
    special('FP-22-H-02', 'S2', 'Aríete Demoníaco', '→ + Especial', v4(0.28, 0.32, 0.45), {
      dmg: 8, cd: 8, vigor: 16, investida: true, armor: [17, 36],
      motion: [{ from: 17, to: 36, dx: 3.0, ease: 'inout' }, { from: 36, to: 50, dx: 0.4, ease: 'out' }],
      events: [{ type: 'body', id: 'e1', boxes: [SHOULDER('R'), TORSO], from: 17, to: 36, ...ev('e1', 8, { react: 'queda', push: 1.6, hs: 10, shake: 0.5, wedge: true }) }],
      fx: [{ t: 9, k: 'chamaOsso', bone: 'upperArm_R', until: 36, s: 0.5 }, { t: 12, k: 'chamaOsso', bone: 'foot_L', until: 36, s: 0.3 }, { t: 12, k: 'chamaOsso', bone: 'foot_R', until: 36, s: 0.3 }, { t: 17, k: 'linhas', until: 36 }, { t: 17, k: 'poeira', x: -0.3, n: 14, back: true }, { t: 17, k: 'esteira', bones: ['foot_L', 'foot_R'], until: 40 }],
      sfx: [{ t: 9, s: 'sopro' }, { t: 17, s: 'arrancada' }],
    }),
    special('FP-22-H-03', 'S3', 'Coice Abissal', '← + Especial', v4(0.16, 0.32, 0.42), {
      dmg: 6, cd: 9, vigor: 14,
      motion: [{ from: 0, to: 9, dx: -0.55, ease: 'out' }],
      events: [{ type: 'react', id: 'e1', from: 10, to: 29, range: 2.1, kick: { boxes: [HEEL('R')], delay: 5, dur: 6 }, ...ev('e1', 6, { react: 'pesado', push: 1.2, hs: 9, shake: 0.3 }) }],
      fx: [], sfx: [{ t: 2, s: 'giro' }],
      note: 'Sem gatilho: só o recuo (vulnerável a fintas e agarrões). Meia-lua colada ao calcanhar, não é disparo.',
    }),
    special('FP-22-H-04', 'S4', 'Ascensão Infernal', '↑ + Especial', v4(0.28, 0.16, 0.40), {
      dmg: 7, cd: 8, vigor: 15, jump: { tick: 16, vy: 8.6, vx: 0.6 },
      events: [sw([SOLE('R'), KNEE('R')], 17, 27, ev('e1', 7, { react: 'lancar', launch: 8, push: 0.4, hs: 8 }))],
      fx: [{ t: 16, k: 'jato', bone: 'foot_L' }, { t: 17, k: 'rastro', bone: 'foot_R', until: 27, w: 0.16, arc: true }, { t: 17, k: 'brasas', bone: 'foot_R', until: 30 }],
      sfx: [{ t: 16, s: 'assobio' }],
    }),
    special('FP-22-H-05', 'S5', 'Duplo Esmagamento', '↓ + Especial', v4(0.35, 0.50, 0.46), {
      dmg: 8, cd: 10, vigor: 17,
      events: [
        area(28, -0.2, 1.8, ev('e1', 3, { split: SPLIT.erupcao, level: 'baixo', react: 'leve', push: 0.4, hs: 6, shake: 0.3 })),
        area(43, -0.3, 2.6, ev('e2', 5, { split: SPLIT.erupcao, level: 'baixo', react: 'queda', push: 1.0, hs: 9, shake: 0.45 })),
      ],
      fx: [{ t: 28, k: 'erupcao', x0: 0.1, x1: 1.8, h: 0.6, ttl: 0.4 }, { t: 28, k: 'fissura', x: 0.7, r: 0.9 }, { t: 28, k: 'pegada', bone: 'foot_L' }, { t: 43, k: 'erupcao', x0: 0.1, x1: 2.6, h: 0.75, ttl: 0.5, wide: true }, { t: 43, k: 'fissura', x: 1.1, r: 1.3 }, { t: 43, k: 'pegada', bone: 'foot_R' }, { t: 44, k: 'poeira', x: 0.8, n: 16 }],
      sfx: [{ t: 28, s: 'pisao' }, { t: 43, s: 'pisaoGrave' }],
    }),
    special('FP-22-H-06', 'S6', 'Galope da Calamidade', 'Especial (segurar)', v4(0.45, 1.25, 0.60), {
      dmg: 12, cd: 13, vigor: 25, investida: true, hold: true, armor: [27, 102],
      motion: [{ from: 27, to: 52, dx: 2.4, ease: 'in' }, { from: 52, to: 84, dx: 4.6 }, { from: 84, to: 102, dx: 1.8, ease: 'out' }, { from: 102, to: 138, dx: 0.7, ease: 'out' }],
      events: [
        { type: 'body', id: 'e1', boxes: [TORSO, SHOULDER('R')], from: 27, to: 84, carry: true, ...ev('e1', 4, { react: 'pesado', push: 1.4, hs: 6 }) },
        { type: 'body', id: 'e2', boxes: [SHOULDER('R'), TORSO], from: 84, to: 102, ...ev('e2', 8, { react: 'queda', push: 2.0, hs: 11, shake: 0.6, wedge: true }) },
      ],
      fx: [{ t: 27, k: 'pegadas', until: 102 }, { t: 27, k: 'esteira', bones: ['foot_L', 'foot_R'], until: 110, grow: true }, { t: 40, k: 'linhas', until: 102 }, { t: 84, k: 'chamaOsso', bone: 'upperArm_R', until: 102, s: 0.6 }],
      sfx: [{ t: 0, s: 'sopro' }, { t: 27, s: 'arrancada' }],
      note: '4 D no primeiro contato de corrida e 8 D na investida final, uma vez cada por alvo.',
    }),
    special('FP-22-H-07', 'S7', 'Meteoro Abissal', 'Especial no ar', v4(0.22, 0.30, 0.48), {
      dmg: 8, cd: 9, vigor: 16, air: true,
      events: [{ type: 'land', id: 'e1', from: 13, to: 120, x0: -1.2, x1: 1.2, h: 0.9, ...ev('e1', 8, { split: SPLIT.erupcao, level: 'alto', react: 'queda', push: 1.2, hs: 10, shake: 0.6 }) }],
      fx: [{ t: 13, k: 'cone', bone: 'foot_L', until: 'land', s: 1 }, { t: 'land', k: 'anel', r: 1.2, ttl: 0.5 }, { t: 'land', k: 'poeira', x: 0, n: 22, ring: true }, { t: 'land', k: 'fissura', x: 0, r: 1.0 }],
      sfx: [{ t: 12, s: 'assobio' }, { t: 'land', s: 'pisaoGrave' }],
    }),
  ],
};

// =============================================================================================
// FORMA HÍBRIDA (proposta de combate bípede — adaptar ao rig aprovado)
const HIBRIDO = {
  physical: [
    phys('A1', 'Direto com passo', [8, 4, 12], 2, FIST('L'), { chain: 'A2', motion: [{ from: 0, to: 8, dx: 0.25 }], hs: 4 }),
    phys('A2', 'Cruzado direito', [10, 5, 14], 2.5, FIST('R'), { chain: 'A3' }),
    phys('A3', 'Ombrada curta', [13, 6, 19], 3.5, [SHOULDER('L'), TORSO], { react: 'pesado', push: 0.8, hs: 7, motion: [{ from: 8, to: 16, dx: 0.35 }], fx: [{ t: 11, k: 'chamaOsso', bone: 'upperArm_L', until: 19, s: 0.4 }] }),
    phys('Af', 'Cotovelada explosiva', [11, 6, 18], 3.5, ELBOW('R'), { motion: [{ from: 0, to: 12, dx: 0.7, ease: 'out' }], react: 'pesado', push: 0.8, fx: [{ t: 10, k: 'chamaOsso', bone: 'foreArm_R', until: 18, s: 0.35, back: true }] }),
    phys('Ab', 'Recuo e direto', [10, 5, 15], 2.5, FIST('L'), { motion: [{ from: 0, to: 9, dx: -0.35 }] }),
    phys('Au', 'Gancho ascendente', [12, 5, 18], 3.5, FIST('R'), { react: 'lancar', launch: 5.8, hs: 6 }),
    phys('Ad', 'Soco rente', [10, 5, 15], 2.5, FIST('R'), { level: 'baixo' }),
    phys('Aair', 'Cotovelada descendente', [10, 5, 17], 3, ELBOW('R'), { air: true, level: 'alto', react: 'pesado' }),
    phys('F1', 'Chute frontal esquerdo', [11, 5, 16], 3, SOLE('L'), { chain: 'F2', push: 0.6 }),
    phys('F2', 'Chute circular direito', [13, 6, 18], 3.5, SOLE('R'), { chain: 'F3', react: 'pesado' }),
    phys('F3', 'Pisão duplo', [17, 7, 22], 4.5, null, {
      jump: { tick: 6, vy: 3.2, vx: 0.2 },
      events: [{ type: 'land', id: 'e1', from: 10, to: 30, x0: -0.4, x1: 1.4, h: 0.6, dmg: 4.5, react: 'queda', level: 'baixo', split: SPLIT.contato, push: 0.8, hs: 7, jug: 25 }],
      fx: [{ t: 'land', k: 'anel', r: 1.3, ttl: 0.35 }, { t: 'land', k: 'erupcao', x0: 0.1, x1: 1.3, h: 0.4, ttl: 0.3 }], sfx: [{ t: 5, s: 'giro' }, { t: 'land', s: 'pisao' }],
    }),
    phys('Ff', 'Chute de calcanhar em avanço', [12, 6, 18], 4, HEEL('L'), { motion: [{ from: 0, to: 14, dx: 0.7 }], react: 'pesado', push: 0.9, fx: [{ t: 12, k: 'cone', bone: 'foot_L', until: 18, s: 0.5 }] }),
    phys('Fb', 'Coice de calcanhar giratório', [14, 6, 20], 5, HEEL('R'), { motion: [{ from: 0, to: 8, dx: -0.3 }], react: 'pesado', push: 1.0, hs: 8, fx: [{ t: 13, k: 'rastro', bone: 'foot_R', until: 20, w: 0.22, arc: true, double: true }] }),
    phys('Fu', 'Joelhada e extensão', [14, 6, 21], 4.5, [KNEE('R'), SOLE('R')], { jump: { tick: 13, vy: 4.2, vx: 0.3 }, react: 'lancar', launch: 6.2, hs: 7, fx: [{ t: 13, k: 'rastro', bone: 'foot_R', until: 21, w: 0.18, arc: true }] }),
    phys('Fd', 'Rasteira circular', [12, 6, 20], 3.5, SOLE('L'), { level: 'baixo', react: 'queda', push: 0.4, fx: [{ t: 12, k: 'rastro', bone: 'foot_L', until: 18, w: 0.16, low: true }] }),
    phys('Fair', 'Voadora de calcanhar', [13, 6, 21], 4, HEEL('R'), { air: true, level: 'alto', react: 'pesado', push: 1.0, hs: 7, fx: [{ t: 12, k: 'rastro', bone: 'foot_R', until: 21, w: 0.18 }] }),
  ],
  specials: [
    special('FP-22-B-01', 'S1', 'Pisada da Calamidade', 'Especial (toque)', [18, 18, 24], {
      dmg: 7.2, cd: 6, vigor: 13,
      events: [area(27, -0.9, 2.6, ev('e1', 7.2, { split: SPLIT.erupcao, level: 'baixo', react: 'pesado', h: 0.6, push: 1.0, hs: 9, shake: 0.4 }))],
      fx: [{ t: 2, k: 'chamaOsso', bone: 'foot_R', until: 27, s: 0.45, grow: true }, { t: 27, k: 'anel', r: 1.0, ttl: 0.45 }, { t: 27, k: 'erupcao', x0: 0.3, x1: 2.6, h: 1.15, ttl: 0.45, fan: true }, { t: 27, k: 'fissura', x: 0.4, r: 1.3, ttl: 0.7 }, { t: 28, k: 'pegada', bone: 'foot_R' }],
      sfx: [{ t: 9, s: 'sopro' }, { t: 27, s: 'grave' }, { t: 28, s: 'sopro' }],
    }),
    special('FP-22-B-02', 'S2', 'Aríete da Ruína', '→ + Especial', [20, 30, 30], {
      dmg: 9, cd: 8, vigor: 17, investida: true, armor: [20, 50],
      motion: [{ from: 20, to: 38, dx: 3.0, ease: 'in' }, { from: 38, to: 50, dx: 0.8, ease: 'out' }, { from: 50, to: 66, dx: 0.3, ease: 'out' }],
      events: [{ type: 'body', id: 'e1', boxes: [SHOULDER('L'), TORSO], from: 22, to: 50, ...ev('e1', 9, { react: 'queda', push: 1.8, hs: 11, shake: 0.55, wedge: true, fan: true }) }],
      fx: [{ t: 14, k: 'chamaOsso', bone: 'foot_L', until: 38, s: 0.3 }, { t: 14, k: 'chamaOsso', bone: 'foot_R', until: 38, s: 0.3 }, { t: 30, k: 'chamaOsso', bone: 'upperArm_L', until: 50, s: 0.6 }, { t: 20, k: 'esteira', bones: ['foot_L', 'foot_R'], until: 52, grow: true }, { t: 24, k: 'linhas', until: 50 }],
      sfx: [{ t: 14, s: 'sopro' }, { t: 20, s: 'arrancada' }],
    }),
    special('FP-22-B-03', 'S3', 'Coice da Ruptura', '← + Especial', [12, 24, 26], {
      dmg: 7.4, cd: 9, vigor: 15,
      motion: [{ from: 0, to: 11, dx: -0.5, ease: 'out' }],
      events: [{ type: 'react', id: 'e1', from: 12, to: 36, range: 2.2, kick: { boxes: [HEEL('R')], delay: 5, dur: 6, last: 35 }, ...ev('e1', 7.4, { react: 'pesado', push: 1.3, hs: 9, shake: 0.3, pulse: true }) }],
      sfx: [{ t: 2, s: 'giro' }],
      note: 'Duas fitas de chama acompanham o arco do calcanhar; sem gatilho, somente recuo.',
    }),
    special('FP-22-B-04', 'S4', 'Ascensão do Corcel', '↑ + Especial', [20, 32, 30], {
      dmg: 8.5, cd: 8, vigor: 16, jump: { tick: 20, vy: 8.4, vx: 0.5 },
      events: [
        sw([KNEE('R')], 22, 31, ev('e1', 3.5, { react: 'lancar', launch: 6.5, push: 0.2, hs: 6 })),
        sw([SOLE('R')], 35, 44, ev('e2', 5, { react: 'lancar', launch: 7.5, push: 0.5, hs: 8 })),
      ],
      fx: [{ t: 20, k: 'jato', bone: 'foot_L' }, { t: 22, k: 'rastro', bone: 'shin_R', until: 31, w: 0.15, arc: true }, { t: 34, k: 'rastro', bone: 'foot_R', until: 45, w: 0.18, arc: true }, { t: 30, k: 'brasas', bone: 'foot_R', until: 52 }],
      sfx: [{ t: 20, s: 'assobio' }],
      note: '3,5 + 5 D; o segundo contato não é garantido (limite aéreo).',
    }),
    special('FP-22-B-05', 'S5', 'Tríplice Abalo Infernal', '↓ + Especial', [24, 54, 36], {
      dmg: 10, cd: 10, vigor: 19, jump: { tick: 61, vy: 3.4, vx: 0 },
      events: [
        area(34, -1.8, 1.8, ev('e1', 2.5, { split: SPLIT.erupcao, level: 'baixo', react: 'leve', push: 0.3, hs: 5, shake: 0.25 })),
        area(52, -2.3, 2.3, ev('e2', 3, { split: SPLIT.erupcao, level: 'baixo', react: 'leve', push: 0.4, hs: 6, shake: 0.35 })),
        { type: 'land', id: 'e3', from: 62, to: 90, x0: -3, x1: 3, h: 0.7, ...ev('e3', 4.5, { split: SPLIT.erupcao, level: 'baixo', react: 'queda', push: 1.2, hs: 10, shake: 0.55 }) },
      ],
      fx: [{ t: 34, k: 'anel', r: 1.8, ttl: 0.4 }, { t: 34, k: 'fissura', x: 0.2, r: 0.9 }, { t: 34, k: 'pegada', bone: 'foot_L' }, { t: 52, k: 'anel', r: 2.3, ttl: 0.45 }, { t: 52, k: 'fissura', x: -0.2, r: 1.1 }, { t: 52, k: 'pegada', bone: 'foot_R' }, { t: 'land', k: 'anel', r: 3, ttl: 0.55, wide: true }, { t: 'land', k: 'erupcao', x0: -1.6, x1: 1.6, h: 0.9, ttl: 0.45, ring: true }, { t: 'land', k: 'fissura', x: 0, r: 1.6 }, { t: 'land', k: 'poeira', x: 0, n: 22, ring: true }],
      sfx: [{ t: 34, s: 'pisao' }, { t: 52, s: 'pisao2' }, { t: 'land', s: 'pisaoGrave' }],
      note: '2,5 + 3 + 4,5 D = 10 D em três eventos independentes.',
    }),
    special('FP-22-B-06', 'S6', 'Marcha do Corcel Abissal', 'Especial (segurar)', [30, 96, 39], {
      dmg: 13, cd: 13, vigor: 25, investida: true, hold: true, armor: [30, 126],
      motion: [{ from: 30, to: 60, dx: 2.4, ease: 'in' }, { from: 60, to: 102, dx: 6.0 }, { from: 102, to: 126, dx: 1.8, ease: 'out' }, { from: 126, to: 165, dx: 0.7, ease: 'out' }],
      events: [
        { type: 'body', id: 'e1', boxes: [TORSO, SHOULDER('L')], from: 30, to: 102, carry: true, ...ev('e1', 5, { react: 'pesado', push: 1.4, hs: 6 }) },
        { type: 'body', id: 'e2', boxes: [SHOULDER('L'), TORSO], from: 102, to: 126, ...ev('e2', 8, { react: 'queda', push: 2.1, hs: 12, shake: 0.6, wedge: true, fan: true }) },
      ],
      fx: [{ t: 30, k: 'pegadas', until: 126, ttl: 0.6 }, { t: 30, k: 'esteira', bones: ['foot_L', 'foot_R'], until: 130, grow: true }, { t: 50, k: 'linhas', until: 126 }, { t: 100, k: 'chamaOsso', bone: 'upperArm_L', until: 126, s: 0.6 }],
      sfx: [{ t: 0, s: 'sopro' }, { t: 30, s: 'arrancada' }],
      note: '5 D na corrida + 8 D no encerramento, uma vez por alvo; sem dano por passada.',
    }),
    special('FP-22-B-07', 'S7', 'Queda do Corcel Espectral', 'Especial no ar', [15, 30, 33], {
      dmg: 9.5, cd: 9, vigor: 17, air: true,
      events: [{ type: 'land', id: 'e1', from: 15, to: 150, x0: -1.5, x1: 1.5, h: 0.9, ...ev('e1', 9.5, { split: SPLIT.erupcao, level: 'alto', react: 'queda', push: 1.3, hs: 11, shake: 0.65 }) }],
      fx: [{ t: 15, k: 'cone', bone: 'foot_L', until: 'land', s: 1.1 }, { t: 'land', k: 'anel', r: 1.5, ttl: 0.55 }, { t: 'land', k: 'coluna', h: 2.4, r: 0.5, ttl: 0.45 }, { t: 'land', k: 'poeira', x: 0, n: 22, ring: true }],
      sfx: [{ t: 14, s: 'assobio' }, { t: 'land', s: 'pisaoGrave' }],
    }),
  ],
};

// =============================================================================================
// FORMA COMPLETA (quadrúpede): Ataque = mordidas/cabeçadas, Forte = patadas/coices
const FERA = {
  physical: [
    phys('A1', 'Mordida curta', [9, 5, 13], 2, SNOUT, { chain: 'A2', hs: 4 }),
    phys('A2', 'Cabeçada lateral', [11, 5, 15], 2.5, SKULL, { chain: 'A3' }),
    phys('A3', 'Cabeçada frontal', [13, 6, 18], 3.5, SKULL, { react: 'pesado', push: 0.9, hs: 7 }),
    phys('Af', 'Chifrada frontal', [12, 6, 18], 4, [HORN('L'), HORN('R'), SKULL], { motion: [{ from: 0, to: 12, dx: 0.55 }], react: 'pesado', push: 0.9, fx: [{ t: 10, k: 'chamaOsso', bone: 'earL', until: 18, s: 0.25 }, { t: 10, k: 'chamaOsso', bone: 'earR', until: 18, s: 0.25 }] }),
    phys('Ab', 'Recuo e mordida', [12, 5, 18], 2.5, SNOUT, { motion: [{ from: 0, to: 10, dx: -0.45 }] }),
    phys('Au', 'Chifrada ascendente', [13, 5, 19], 3.5, [HORN('L'), HORN('R')], { react: 'lancar', launch: 6, hs: 6 }),
    phys('Ad', 'Mordida baixa', [10, 5, 15], 2.5, SNOUT, { level: 'baixo' }),
    phys('Aair', 'Cabeçada descendente', [10, 5, 19], 3, SKULL, { air: true, level: 'alto', react: 'pesado' }),
    phys('F1', 'Patada esquerda', [12, 5, 17], 3, FPAW('L'), { chain: 'F2', push: 0.6 }),
    phys('F2', 'Patada direita', [12, 5, 17], 3.5, FPAW('R'), { chain: 'F3', react: 'pesado' }),
    phys('F3', 'Pisão duplo curto', [16, 6, 22], 4.5, null, {
      events: [area(17, 0.5, 1.9, { id: 'e1', dmg: 4.5, react: 'queda', level: 'baixo', split: SPLIT.contato, push: 0.8, hs: 7, jug: 25 })],
      fx: [{ t: 17, k: 'erupcao', x0: 0.6, x1: 1.6, h: 0.45, ttl: 0.3 }, { t: 17, k: 'pegada', bone: 'fPaw_L' }, { t: 17, k: 'pegada', bone: 'fPaw_R' }], sfx: [{ t: 17, s: 'pisao' }],
    }),
    phys('Ff', 'Colisão de peito', [14, 6, 20], 4.5, CHEST_Q, { motion: [{ from: 0, to: 16, dx: 0.8, ease: 'in' }], react: 'pesado', push: 1.1, hs: 8, fx: [{ t: 14, k: 'poeira', x: 1.2, n: 12 }] }),
    phys('Fb', 'Coice traseiro', [15, 6, 21], 5, [HPAW('L'), HPAW('R')], { react: 'pesado', push: 1.2, hs: 8, fx: [{ t: 14, k: 'rastro', bone: 'hPaw_L', until: 21, w: 0.2, arc: true }, { t: 14, k: 'rastro', bone: 'hPaw_R', until: 21, w: 0.2, arc: true }] }),
    phys('Fu', 'Empinada e pisão duplo', [16, 6, 23], 5, null, {
      events: [area(19, 0.4, 2.0, { id: 'e1', dmg: 5, react: 'queda', level: 'alto', h: 2.2, split: SPLIT.contato, push: 0.9, hs: 8, jug: 25 })],
      fx: [{ t: 19, k: 'erupcao', x0: 0.7, x1: 1.1, h: 0.7, ttl: 0.35 }, { t: 19, k: 'erupcao', x0: 1.3, x1: 1.7, h: 0.7, ttl: 0.35 }], sfx: [{ t: 8, s: 'relinchoCurto' }, { t: 19, s: 'pisao' }],
    }),
    phys('Fd', 'Pisão concentrado', [13, 5, 19], 3.5, null, {
      events: [area(14, 0.6, 2.3, { id: 'e1', dmg: 3.5, react: 'leve', level: 'baixo', h: 0.45, split: SPLIT.contato, push: 0.5, hs: 5, jug: 25 })],
      fx: [{ t: 14, k: 'erupcao', x0: 0.7, x1: 2.2, h: 0.3, ttl: 0.3 }, { t: 14, k: 'pegada', bone: 'fPaw_R' }], sfx: [{ t: 14, s: 'pisao' }],
    }),
    phys('Fair', 'Pouso de quatro patas', [14, 6, 23], 4, null, {
      air: true,
      events: [{ type: 'land', id: 'e1', from: 6, to: 90, x0: -1.3, x1: 1.6, h: 0.7, dmg: 4, react: 'pesado', level: 'alto', split: SPLIT.contato, push: 0.9, hs: 7, jug: 25 }],
      fx: [{ t: 'land', k: 'anel', r: 1.3, ttl: 0.35 }], sfx: [{ t: 'land', s: 'pisao' }],
    }),
  ],
  specials: [
    special('FP-22-C-01', 'S1', 'Martelo do Submundo', 'Especial (toque)', v4(0.22, 0.14, 0.32), {
      dmg: 6.9, cd: 6, vigor: 12,
      events: [area(17, -0.8, 2.2, ev('e1', 6.9, { split: SPLIT.erupcao, level: 'baixo', react: 'pesado', h: 0.8, push: 1.1, hs: 9, shake: 0.5 }))],
      fx: [{ t: 7, k: 'chamaOsso', bone: 'fPaw_L', until: 17, s: 0.4 }, { t: 7, k: 'chamaOsso', bone: 'fPaw_R', until: 17, s: 0.4 }, { t: 17, k: 'erupcao', x0: 0.8, x1: 1.2, h: 1.0, ttl: 0.35 }, { t: 17, k: 'erupcao', x0: 1.2, x1: 1.6, h: 1.0, ttl: 0.35 }, { t: 18, k: 'anel', r: 1.5, x: 0.7, ttl: 0.5 }, { t: 17, k: 'fissura', x: 1.0, r: 1.4 }],
      sfx: [{ t: 7, s: 'relinchoCurto' }, { t: 16, s: 'pisao' }, { t: 17, s: 'pisaoGrave' }],
      note: 'Som duplo visual, um único evento de dano; traseiras ficam apoiadas.',
    }),
    special('FP-22-C-02', 'S2', 'Investida da Extinção', '→ + Especial', v4(0.28, 0.32, 0.45), {
      dmg: 9.2, cd: 8, vigor: 16, investida: true, armor: [17, 36],
      motion: [{ from: 17, to: 36, dx: 4.5, ease: 'inout' }, { from: 36, to: 54, dx: 0.6, ease: 'out' }],
      events: [{ type: 'body', id: 'e1', boxes: [HORN('L'), HORN('R'), SKULL, CHEST_Q], from: 17, to: 36, ...ev('e1', 9.2, { react: 'queda', push: 2.0, hs: 12, shake: 0.65, wedge: true, fan: true }) }],
      fx: [{ t: 8, k: 'chamaOsso', bone: 'earL', until: 40, s: 0.3 }, { t: 8, k: 'chamaOsso', bone: 'earR', until: 40, s: 0.3 }, { t: 17, k: 'pegadas', until: 36 }, { t: 17, k: 'linhas', until: 36 }, { t: 17, k: 'esteira', bones: ['fPaw_L', 'fPaw_R', 'hPaw_L', 'hPaw_R'], until: 40 }],
      sfx: [{ t: 10, s: 'rugidoCurto' }, { t: 17, s: 'arrancada' }],
    }),
    special('FP-22-C-03', 'S3', 'Coice do Abismo', '← + Especial', v4(0.16, 0.32, 0.42), {
      dmg: 6.9, cd: 9, vigor: 14,
      events: [{ type: 'react', id: 'e1', from: 10, to: 29, range: 2.8, kick: { boxes: [HPAW('L'), HPAW('R')], delay: 7, dur: 6 }, ...ev('e1', 6.9, { react: 'pesado', push: 1.4, hs: 10, shake: 0.35 }) }],
      sfx: [{ t: 3, s: 'giro' }],
      note: 'Gira a garupa conforme o alvo; sem gatilho não gera dano.',
    }),
    special('FP-22-C-04', 'S4', 'Galope Celeste Profanado', '↑ + Especial', v4(0.28, 0.16, 0.40), {
      dmg: 8.05, cd: 8, vigor: 15, jump: { tick: 16, vy: 7.2, vx: 1.6 }, // altura extra ≤ 1,5 m
      events: [sw([FPAW('L'), FPAW('R'), SKULL, CHEST_Q], 17, 27, ev('e1', 8.05, { react: 'lancar', launch: 7, push: 0.6, hs: 9 }))],
      fx: [{ t: 16, k: 'jato', bone: 'hPaw_L' }, { t: 16, k: 'jato', bone: 'hPaw_R' }, { t: 22, k: 'jato', bone: 'hPaw_L' }, { t: 22, k: 'jato', bone: 'hPaw_R' }, { t: 17, k: 'esteira', bones: ['hPaw_L', 'hPaw_R'], until: 34 }],
      sfx: [{ t: 16, s: 'jato' }, { t: 22, s: 'jato' }],
    }),
    special('FP-22-C-05', 'S5', 'Terremoto Infernal', '↓ + Especial', v4(0.45, 1.00, 0.65), {
      dmg: 9.2, cd: 10, vigor: 17,
      events: [
        area(34, -0.4, 1.6, ev('e1', 1.6, { split: SPLIT.erupcao, level: 'baixo', react: 'leve', push: 0.25, hs: 4, shake: 0.25 })),
        area(49, -0.6, 1.8, ev('e2', 1.8, { split: SPLIT.erupcao, level: 'baixo', react: 'leve', push: 0.3, hs: 5, shake: 0.3 })),
        area(64, -0.8, 2.0, ev('e3', 2.2, { split: SPLIT.erupcao, level: 'baixo', react: 'leve', push: 0.35, hs: 5, shake: 0.35 })),
        area(79, -1.15, 2.35, ev('e4', 3.6, { split: SPLIT.erupcao, level: 'baixo', react: 'queda', push: 1.1, hs: 10, shake: 0.55 })),
      ],
      fx: [34, 49, 64].map((t, i) => [{ t, k: 'erupcao', x0: 0.4, x1: 1.0 + i * 0.2, h: 0.55 + i * 0.1, ttl: 0.35 }, { t, k: 'fissura', x: 0.6, r: 0.8 + i * 0.2 }, { t, k: 'pegada', bone: i % 2 ? 'fPaw_R' : 'fPaw_L' }]).flat()
        .concat([{ t: 79, k: 'anel', r: 1.75, x: 0.6, ttl: 0.5 }, { t: 79, k: 'erupcao', x0: 0.3, x1: 2.3, h: 1.0, ttl: 0.45 }, { t: 79, k: 'fissura', x: 0.6, r: 1.7 }, { t: 80, k: 'poeira', x: 0.6, n: 20, ring: true }]),
      sfx: [{ t: 34, s: 'pisao' }, { t: 49, s: 'pisao2' }, { t: 64, s: 'pisao3' }, { t: 79, s: 'pisaoGrave' }],
      note: '1,6 + 1,8 + 2,2 + 3,6 = 9,2 D em quatro eventos; fissuras não repetem dano.',
    }),
    special('FP-22-C-06', 'S6', 'Galope das Mil Calamidades', 'Especial (segurar)', v4(0.50, 2.00, 0.75), {
      dmg: 13.8, cd: 13, vigor: 25, investida: true, hold: true, armor: [30, 150],
      motion: [{ from: 30, to: 60, dx: 3.0, ease: 'in' }, { from: 60, to: 120, dx: 7.2 }, { from: 120, to: 150, dx: 2.0, ease: 'out' }, { from: 150, to: 195, dx: 0.9, ease: 'out' }],
      events: [
        { type: 'body', id: 'e1', boxes: [CHEST_Q, SKULL], from: 30, to: 120, carry: true, ...ev('e1', 5.5, { react: 'pesado', push: 1.6, hs: 7 }) },
        { type: 'body', id: 'e2', boxes: [HORN('L'), HORN('R'), SKULL, CHEST_Q], from: 120, to: 150, ...ev('e2', 8.3, { react: 'queda', push: 2.4, hs: 13, shake: 0.7, wedge: true, fan: true }) },
      ],
      fx: [{ t: 30, k: 'pegadas', until: 150 }, { t: 30, k: 'esteira', bones: ['fPaw_L', 'fPaw_R', 'hPaw_L', 'hPaw_R'], until: 155, grow: true }, { t: 45, k: 'linhas', until: 150 }, { t: 112, k: 'chamaOsso', bone: 'earL', until: 150, s: 0.35 }, { t: 112, k: 'chamaOsso', bone: 'earR', until: 150, s: 0.35 }],
      sfx: [{ t: 4, s: 'relinchoCurto' }, { t: 30, s: 'arrancada' }],
      note: '5,5 D de contato de corrida + 8,3 D finais, uma vez cada por alvo.',
    }),
    special('FP-22-C-07', 'S7', 'Queda do Corcel Infernal', 'Especial no ar', v4(0.22, 0.30, 0.48), {
      dmg: 9.2, cd: 9, vigor: 16, air: true,
      events: [{ type: 'land', id: 'e1', from: 13, to: 150, x0: -1.75, x1: 1.75, h: 1.0, ...ev('e1', 9.2, { split: SPLIT.erupcao, level: 'alto', react: 'queda', push: 1.4, hs: 12, shake: 0.7 }) }],
      fx: [{ t: 2, k: 'chamaOsso', bone: 'fPaw_L', until: 'land', s: 0.35 }, { t: 2, k: 'chamaOsso', bone: 'fPaw_R', until: 'land', s: 0.35 }, { t: 2, k: 'chamaOsso', bone: 'hPaw_L', until: 'land', s: 0.35 }, { t: 2, k: 'chamaOsso', bone: 'hPaw_R', until: 'land', s: 0.35 }, { t: 'land', k: 'anel', r: 1.75, ttl: 0.6, wide: true }, { t: 'land', k: 'poeira', x: 0, n: 26, ring: true, up: true }, { t: 'land', k: 'fissura', x: 0, r: 1.5 }],
      sfx: [{ t: 12, s: 'assobio' }, { t: 'land', s: 'pisaoGrave' }],
    }),
  ],
};

export const MOVES = { humano: HUMANO, hibrido: HIBRIDO, fera: FERA };
finalizeMoves(MOVES, 'FP-22');
/** completa form, ID, comando e índice por tecla de uma tabela de golpes { forma: { physical, specials } } */
export function finalizeMoves(table, prefix) {
  for (const [form, set] of Object.entries(table)) {
    for (const m of set.physical) { m.form = form; m.id = `${prefix}-${form[0].toUpperCase()}-${m.key}`; m.cmd = cmdOf(m.key); }
    for (const m of set.specials) m.form = form;
    set.byKey = Object.fromEntries([...set.physical, ...set.specials].map((m) => [m.key, m]));
  }
  return table;
}
export { phys, special, sw, area, ev, FIST, SOLE, HEEL, KNEE, ELBOW, SHOULDER, TORSO, SNOUT, SKULL, HORN, FPAW, HPAW, CHEST_Q };
function cmdOf(key) {
  const b = key[0] === 'A' ? 'Ataque' : 'Forte';
  const d = key.slice(1);
  return { 1: `${b} 1`, 2: `${b} 2`, 3: `${b} 3`, f: `→ + ${b}`, b: `← + ${b}`, u: `↑ + ${b}`, d: `↓ + ${b}`, air: `${b} no ar` }[d];
}

/** ações de sistema (39 ticks): transição de forma, reversão e despertar */
export const SYSTEM = {
  hibrido: { key: 'T_hibrido', nome: 'Humana → Híbrida', total: TRANSITION_TICKS, swap: 19 },
  fera: { key: 'T_fera', nome: '→ Completa', total: TRANSITION_TICKS, swap: 19 },
  reverter: { key: 'T_reverter', nome: 'Reversão à humana', total: TRANSITION_TICKS, swap: 19 },
  despertar: { key: 'despertar', nome: 'Despertar — Imperador das Calamidades', total: TRANSITION_TICKS },
};

/** dash: cinco comandos; esquiva nos 7 ticks iniciais quando elegível; início/deslocamento/freada */
export const DASH = {
  n: { dx: 1.9, dy: 0, ticks: [4, 10, 6] },
  f: { dx: 2.4, dy: 0, ticks: [3, 11, 6] },
  b: { dx: -2.0, dy: 0, ticks: [3, 10, 7] },
  u: { dx: 1.2, vy: 6.6, ticks: [3, 10, 6] },
  d: { dx: 1.5, vy: -9, ticks: [3, 9, 7] },
};

/** golpe fatal: Cavalgada do Fim dos Mundos (↓ + Transformar) */
export const FATAL_MOVE = {
  id: 'FP-22-FATAL', nome: 'Cavalgada do Fim dos Mundos', cmd: '↓ + Transformar',
  entry: { humano: { range: 2.0, ph: [12, 5, 16], box: FIST('R') }, hibrido: { range: 2.2, ph: [12, 5, 16], box: FIST('R') }, fera: { range: 3.0, ph: [14, 6, 18], box: SKULL } },
  ticks: FATAL.ticks,
  beats: [[0, 'Golpe confirmado, fissuras em círculo'], [120, 'Manifestação do corcel e relincho'], [240, 'Galope com suspensão'], [360, 'Silhuetas espirituais'], [480, 'Colisão e lançamento'], [600, 'Queda sobre o alvo — coluna ciano'], [720, 'Dissipação e vitória']],
};

/** soma dos orçamentos de dano dos eventos de um golpe */
export const eventBudget = (m) => m.events.reduce((s, e) => s + (e.dmg || 0), 0);
