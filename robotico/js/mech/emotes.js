// Emote manual e idle longo automático do Vanguard (Bíblia de animações, cap. 20; ficha 01, seções E e F).
//
// Referenciais iguais aos golpes desarmados: mãos relativas ao ombro em comprimentos de braço (+X esquerda,
// +Y cima, +Z frente). curlL/curlR: fechamento dos dedos (0 aberto, 1,3 punho); `cascade` atrasa cada dedo
// alguns quadros para o movimento articulado em cascata. head: [guinada, inclinação] somados à cabeça.
// footTap: elevação do calcanhar do pé D (o apoio nunca desliza). events: [quadro, nome].
import { GUARD } from './unarmed.js';

const RL = [0.1, -0.85, 0.1], RR = [-0.1, -0.85, 0.1];   // braços relaxados ao lado do corpo

// VANGUARD — Venha enfrentar (300f, 5 s): 1–45 gira ombros e realinha a base; 46–90 fecha punho D, abre mão E;
// 91–155 estende a mão e curva os dedos chamando; 156–215 repete o gesto uma vez e recolhe a mão; 216–260 bate o
// punho na própria palma (som metálico, sem hitbox); 261–300 volta à guarda. Armado: gesto só com a mão livre.
export const EMOTE_VANGUARD = { id: 'venha_enfrentar', name: 'Venha enfrentar', frames: 300, cooldown: 15, threat: 90,
  lh: [[0, RL], [45, [0.12, -0.82, 0.14]], [90, [0.02, -0.55, 0.38]], [118, [-0.06, -0.26, 0.8]], [200, [-0.06, -0.26, 0.8]], [215, [-0.1, -0.42, 0.5]], [232, [-0.4, -0.42, 0.45]], [260, [-0.4, -0.42, 0.45]], [300, GUARD.lh]],
  rh: [[0, RR], [45, [-0.12, -0.82, 0.14]], [90, [0.06, -0.62, 0.3]], [215, [0.06, -0.62, 0.3]], [234, [0.56, -0.14, 0.45]], [242, [0.6, -0.32, 0.45]], [250, [0.58, -0.29, 0.46]], [260, [0.54, -0.26, 0.47]], [300, GUARD.rh]],
  curlL: [[0, 0.35], [46, 0.35], [70, 0.05], [118, 0.05], [126, 1.05], [134, 0.4], [142, 1.05], [155, 0.05], [176, 0.05], [184, 1.05], [192, 0.4], [200, 1.05], [215, 0.1], [232, 0], [260, 0], [285, 1.3], [300, 1.3]],
  curlR: [[0, 0.35], [46, 0.35], [70, 1.3], [300, 1.3]],
  cascade: 2.5,
  spine: [[0, [0, 0, 0]], [15, [0, 0.08, 0.06]], [30, [0, -0.08, -0.06]], [45, [0, 0, 0]], [118, [0.06, 0.1, 0]], [200, [0.06, 0.1, 0]], [232, [0.04, -0.05, 0]], [260, [0.04, -0.05, 0]], [300, [0, 0, 0]]],
  pelvis: [[0, [0, 0]], [20, [-0.015, 0]], [45, [0, 0]], [300, [0, 0]]],
  head: [[0, [0, 0]], [90, [0, -0.05]], [200, [0, -0.05]], [238, [0.08, 0.22]], [262, [0, 0]], [300, [0, 0]]],
  events: [[2, 'servo'], [90, 'ameaca'], [126, 'servo'], [184, 'servo'], [242, 'clank'], [262, 'hydraulic']] };

// VANGUARD — Calibração geral (216f, 3,6 s): 1–30 postura vertical; 31–72 gira a cintura E/D em arco pequeno;
// 73–105 ombros e pistões alinham; 106–140 dedos abrem e fecham em cascata; 141–174 o visor varre e o núcleo
// pulsa; 175–196 o pé toca o chão levemente; 197–216 volta ao idle. O apoio nunca desliza.
export const IDLE_VANGUARD = { id: 'calibracao_geral', name: 'Calibração geral', frames: 216,
  lh: [[0, RL], [73, RL], [88, [0.18, -0.8, 0.06]], [105, RL], [116, [0.04, -0.56, 0.4]], [140, [0.04, -0.56, 0.4]], [152, RL], [216, RL]],
  rh: [[0, RR], [73, RR], [88, [-0.18, -0.8, 0.06]], [105, RR], [116, [-0.04, -0.56, 0.4]], [140, [-0.04, -0.56, 0.4]], [152, RR], [216, RR]],
  curlL: [[0, 0.35], [106, 0.35], [112, 0.05], [122, 1.2], [132, 0.05], [140, 0.35], [216, 0.35]],
  curlR: [[0, 0.35], [106, 0.35], [112, 0.05], [122, 1.2], [132, 0.05], [140, 0.35], [216, 0.35]],
  cascade: 2,
  spine: [[0, [0, 0, 0]], [30, [-0.04, 0, 0]], [42, [-0.03, 0.16, 0]], [57, [-0.03, -0.16, 0]], [72, [-0.03, 0, 0]], [105, [-0.02, 0, 0]], [197, [-0.02, 0, 0]], [216, [0, 0, 0]]],
  pelvis: [[0, [0, 0]], [30, [0.012, 0]], [197, [0.012, 0]], [216, [0, 0]]],
  head: [[0, [0, 0]], [30, [0, -0.04]], [116, [0, 0.28]], [140, [0, 0.28]], [141, [0, 0.05]], [152, [0.55, 0]], [163, [-0.55, 0]], [174, [0, 0]], [216, [0, 0]]],
  footTap: [[0, 0], [175, 0], [180, 0.32], [185, 0], [190, 0.28], [196, 0], [216, 0]],
  events: [[1, 'servo'], [73, 'hydraulic'], [150, 'pulse'], [180, 'tap'], [190, 'tap']] };

export const EMOTES = { vanguard: EMOTE_VANGUARD };
export const IDLES = { vanguard: IDLE_VANGUARD };
export const IDLE_START = [8, 14];   // s sem comando até iniciar
export const IDLE_REPEAT = 14;       // intervalo mínimo entre repetições
