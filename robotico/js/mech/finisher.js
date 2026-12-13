// Finalizações cinematográficas (Bíblia de animações, cap. 21; ficha do Vanguard, seção G).
//
// Requisitos (cap. 21): alvo hostil com HP <= 12% e estabilidade crítica, superfície a até 2 m, trajetória livre,
// não invulnerável e não reservado por outro jogador. INTERAGIR mostra FINALIZAR enquanto houver candidato válido e
// a confirmação é manual. Atacante e alvo ficam reservados por ID; o alinhamento é feito por passos visíveis (a
// aproximação usa o próprio ciclo de passadas, sem teleporte). As mãos são conduzidas pelos quadros e, nos
// contatos, presas por IK a pontos reais do alvo (`finisherSocket`): placas, borda da placa danificada e região
// exposta. Dano só por contato real; antes do commit o alvo não é destruído (HP mínimo 1) e um impacto
// incapacitante aborta e libera tudo. Depois do commit (destruição única) o alvo não volta, mesmo se interrompido.
//
// Referenciais iguais aos golpes desarmados (unarmed.js): mãos relativas ao ombro em comprimentos de braço
// (+X esquerda, +Y cima, +Z frente); tornozelo relativo ao quadril em comprimentos de perna.
import { GUARD } from './unarmed.js';

const G = GUARD;
const REST_F = [0.0, -0.95, 0.02];

// ---------------- VANGUARD — Protocolo de Desativação (240f, 4 s) ----------------
// 1–35 aproxima por passo firme; o antebraço E redireciona o braço do alvo; a cabeça confirma o encaixe peitoral.
// 36–75 dois socos alternados contra a placa frontal: o E abre folga, o D amplia o dano; o alvo oscila.
// 76–120 transfere o peso à perna E e aplica chute frontal D; o alvo perde base e a coluna hidráulica cede.
// 121–165 a mão E prende a borda da placa danificada, os dedos fecham em cascata e a tração abre o acesso.
// 166–205 o núcleo pulsa pelo ombro D, o pistão acumula e o golpe hidráulico atinge a região exposta (commit F188);
// os circuitos do alvo apagam progressivamente. 206–240 a mão solta a peça, o punho D retrai, os pistões amortecem,
// passo curto para trás (evita a queda do alvo) e volta à guarda.
export const FINISHER_VANGUARD = {
  id: 'protocolo_desativacao', name: 'Protocolo de Desativação', frames: 240, commit: 188,
  hpFrac: 0.12, range: 2.0, cam: { close: [172, 200], after: 200 },
  ideal: 0.95,                     // distância horizontal ideal (centro do jogador -> base do alvo), m
  approach: 32,                    // quadros de aproximação por passadas
  back: [208, 228, 1.1],           // passo curto para trás: de, até, velocidade (m/s)
  stow: [0, 10], draw: [212, 222], // armado: a arma vai ao encaixe e volta (mão D)
  dmgTotal: 3.0, stabTotal: 4,
  contacts: [
    { limb: 'lh', kind: 'punch', from: 41, to: 47, dmg: 0.3, stab: 0.3, react: 'socoE' },
    { limb: 'rh', kind: 'punch', from: 56, to: 62, dmg: 0.35, stab: 0.4, react: 'socoD' },
    { limb: 'rf', kind: 'kick', from: 96, to: 103, dmg: 0.35, stab: 0.8, react: 'chute' },
    { limb: 'rh', kind: 'punch', from: 185, to: 194, dmg: 0.5, stab: 1, react: 'commit', commit: true },
  ],
  kick: [84, 114],
  // mãos (chaves) e pesos de IK para pontos reais do alvo
  lh: [[0, G.lh], [12, [-0.2, -0.1, 0.64]], [20, [0.02, -0.04, 0.76]], [28, [0.32, -0.06, 0.62]], [35, [-0.2, -0.12, 0.6]],
    [39, [-0.22, -0.16, 0.46]], [43, [-0.08, -0.02, 0.88]], [47, [-0.08, -0.03, 0.86]], [53, [-0.24, -0.14, 0.56]], [75, G.lh],
    [86, [-0.12, -0.04, 0.5]], [100, [-0.02, -0.2, 0.48]], [114, [-0.24, -0.12, 0.6]], [121, [-0.24, -0.1, 0.66]],
    [132, [-0.3, 0.0, 0.8]], [150, [-0.3, 0.0, 0.66]], [165, [-0.2, -0.06, 0.42]], [206, [-0.16, -0.1, 0.42]], [224, G.lh], [240, G.lh]],
  rh: [[0, G.rh], [35, G.rh], [44, [0.28, -0.14, 0.5]], [50, [0.24, -0.2, 0.48]], [53, [0.16, -0.22, 0.38]],
    [58, [0.3, -0.04, 0.9]], [62, [0.3, -0.05, 0.86]], [70, G.rh], [86, [0.22, -0.08, 0.48]], [100, [0.3, -0.24, 0.5]], [120, G.rh],
    [150, G.rh], [166, [0.14, -0.2, 0.3]], [178, [0.04, -0.17, 0.04]], [184, [0.04, -0.16, 0.04]], [188, [0.34, -0.03, 0.96]],
    [196, [0.34, -0.04, 0.92]], [206, [0.28, -0.08, 0.76]], [224, G.rh], [240, G.rh]],
  // IK: [quadro, peso]; o ponto vem do alvo (`finisherSocket`)
  aimL: [[0, 0], [38, 0], [43, 1], [47, 1], [52, 0], [121, 0], [132, 1], [206, 1], [214, 0], [240, 0]],
  aimR: [[0, 0], [53, 0], [58, 1], [62, 1], [68, 0], [184, 0], [188, 1], [197, 1], [208, 0], [240, 0]],
  aimF: [[0, 0], [92, 0], [97, 1], [103, 1], [108, 0], [240, 0]],
  sockL: (f) => (f < 100 ? 'front_l' : 'plate'),
  sockR: (f) => (f < 120 ? 'front_r' : 'core'),
  // perna D (chute frontal com apoio na E)
  rf: [[84, REST_F], [90, [-0.02, -0.56, 0.3]], [94, [-0.02, -0.3, 0.5]], [97, [-0.02, -0.1, 0.74]], [103, [-0.02, -0.1, 0.72]],
    [108, [-0.02, -0.46, 0.46]], [114, [-0.02, -0.82, 0.18]]],
  fyaw: [[0, 0], [240, 0]],
  fpitch: [[84, 0], [90, -0.6], [97, -1.3], [103, -1.2], [114, -0.25]],
  // dedos (0 aberto, 1,3 punho); `cascade` atrasa cada dedo
  curlL: [[0, 1.3], [121, 1.3], [126, 0.05], [132, 0.05], [142, 1.15], [206, 1.15], [211, 0.05], [218, 0.05], [232, 1.3], [240, 1.3]],
  curlR: [[0, 1.3], [240, 1.3]],
  cascade: 2.5,
  spine: [[0, [0, 0, 0]], [20, [0.04, 0.12, 0]], [28, [0.05, 0.2, 0.02]], [35, [0.03, 0, 0]], [39, [0.02, 0.12, 0]], [43, [0.06, -0.3, 0.02]],
    [48, [0.05, -0.22, 0.02]], [53, [0.04, 0.0, 0]], [58, [0.07, 0.36, -0.03]], [63, [0.06, 0.3, -0.02]], [72, [0.03, 0.05, 0]],
    [86, [-0.04, 0.04, -0.04]], [97, [-0.14, 0.08, -0.04]], [104, [-0.12, 0.06, -0.03]], [116, [0.02, 0, 0]],
    [132, [0.08, -0.16, 0.03]], [150, [0.04, -0.24, 0.04]], [165, [0.0, -0.3, 0.03]], [178, [-0.02, -0.4, 0.02]], [184, [-0.02, -0.42, 0.02]],
    [188, [0.1, 0.38, -0.04]], [196, [0.09, 0.32, -0.03]], [210, [0.03, 0.08, 0]], [240, [0, 0, 0]]],
  pelvis: [[0, [0, 0]], [20, [-0.01, 0.06]], [35, [0, 0]], [43, [-0.012, -0.12]], [53, [0, 0]], [58, [-0.018, 0.16]], [70, [0, 0.02]],
    [86, [0.01, 0.06]], [97, [0.025, 0.1]], [104, [0.02, 0.08]], [116, [0, 0]], [150, [-0.01, -0.08]], [178, [-0.02, -0.16]],
    [188, [-0.03, 0.2]], [198, [-0.02, 0.16]], [214, [0.0, 0.04]], [240, [0, 0]]],
  sway: [[0, 0], [76, 0], [86, 0.06], [104, 0.06], [114, 0.02], [120, 0], [240, 0]],
  head: [[0, [0, 0]], [24, [0, -0.06]], [32, [0, 0.16]], [36, [0, 0]], [130, [0.12, 0.08]], [165, [0.06, 0.06]], [188, [0, 0.08]], [210, [0, 0]], [240, [0, 0]]],
  events: [[2, 'servo'], [20, 'servo'], [27, 'clank'], [33, 'servo'], [86, 'hydraulic'], [124, 'servo'], [142, 'grip'], [150, 'tear'],
    [158, 'detach'], [166, 'pulse'], [172, 'charge'], [178, 'pulse'], [206, 'release'], [210, 'hydraulic'], [232, 'servo']],
};

// ---------------- VANGUARD — Protocolo Colossal contra o Titã Invokar (540f, 9 s) ----------------
// Só no evento de vulnerabilidade final do Titã (fase 3, integridade crítica e desestabilizado: núcleo exposto).
// 1–80 aproxima a pata dianteira por rota livre; 81–160 golpeia a junta exposta (soco E, soco D e golpe duplo
// coordenado); 161–240 recua da compressão e acompanha o abaixamento do peito; 241–330 segura a pétala de blindagem
// já destravada com as duas mãos e abre o acesso por alavanca limitada; 331–420 canaliza energia pelo braço D e
// atinge a conexão do núcleo (commit F400); 421–540 solta, recua da queda e assume a guarda. O Titã redistribui o
// peso nas outras três patas e só colapsa depois da perda de potência. Os pontos (junta, pétala, núcleo) e as
// posições de apoio vêm do próprio Titã (`finisherSocket` / `finisherStand`).
const UP_G = { lh: [-0.2, 0.02, 0.5], rh: [0.2, 0.02, 0.5] };   // guarda alta (recuo da compressão)
export const FINISHER_VANGUARD_TITAN = {
  id: 'protocolo_colossal', name: 'Protocolo Colossal', frames: 540, commit: 400,
  hpFrac: 0.12, range: 4.5, cam: { close: [384, 412], after: 420 },
  moves: [[0, 80, 'joint'], [166, 236, 'back1'], [241, 262, 'plate'], [334, 362, 'core'], [426, 476, 'back2']],
  face: (f) => (f < 241 ? 'joint' : f < 334 ? 'plate' : 'core'),
  back: [-1, -1, 0], stow: [0, 10], draw: [500, 512],
  dmgTotal: 3.0, stabTotal: 4,
  contacts: [
    { limb: 'lh', kind: 'punch', from: 95, to: 101, dmg: 0.3, stab: 0.5, react: 'junta' },
    { limb: 'rh', kind: 'punch', from: 109, to: 115, dmg: 0.35, stab: 0.6, react: 'junta' },
    { limb: 'rh', kind: 'punch', from: 137, to: 144, dmg: 0.45, stab: 1.0, react: 'juntaDupla' },
    { limb: 'rh', kind: 'punch', from: 396, to: 408, dmg: 0.6, stab: 1, react: 'commit', commit: true },
  ],
  kick: [-1, -1],
  lh: [[0, G.lh], [84, G.lh], [91, [-0.22, -0.2, 0.42]], [97, [-0.08, -0.06, 0.88]], [101, [-0.08, -0.06, 0.86]], [108, G.lh],
    [130, [-0.2, -0.18, 0.4]], [138, [-0.02, -0.05, 0.86]], [144, [-0.02, -0.05, 0.84]], [156, G.lh], [168, UP_G.lh], [236, UP_G.lh],
    [250, [-0.2, 0.05, 0.62]], [262, [-0.12, 0.2, 0.8]], [325, [-0.12, -0.1, 0.62]], [334, [-0.24, -0.04, 0.56]], [350, [-0.18, 0.12, 0.72]],
    [396, [-0.18, 0.12, 0.72]], [412, [-0.22, 0.0, 0.6]], [430, G.lh], [540, G.lh]],
  rh: [[0, G.rh], [100, G.rh], [105, [0.16, -0.24, 0.4]], [111, [0.3, -0.06, 0.9]], [115, [0.3, -0.06, 0.88]], [122, G.rh],
    [130, [0.2, -0.2, 0.4]], [138, [0.12, -0.05, 0.88]], [144, [0.12, -0.05, 0.86]], [156, G.rh], [168, UP_G.rh], [236, UP_G.rh],
    [250, [0.2, 0.05, 0.62]], [262, [0.12, 0.2, 0.8]], [325, [0.12, -0.1, 0.62]], [334, [0.2, -0.1, 0.5]], [352, [0.1, -0.12, 0.2]],
    [384, [0.04, -0.1, 0.06]], [394, [0.04, -0.09, 0.06]], [400, [0.32, 0.2, 0.95]], [410, [0.32, 0.2, 0.92]], [424, [0.28, -0.08, 0.7]],
    [440, G.rh], [540, G.rh]],
  aimL: [[0, 0], [92, 0], [97, 1], [101, 1], [106, 0], [131, 0], [138, 1], [144, 1], [150, 0], [250, 0], [262, 1], [330, 1], [336, 0],
    [346, 0], [356, 1], [410, 1], [420, 0], [540, 0]],
  aimR: [[0, 0], [106, 0], [111, 1], [115, 1], [120, 0], [131, 0], [138, 1], [144, 1], [150, 0], [250, 0], [262, 1], [330, 1], [336, 0],
    [395, 0], [400, 1], [410, 1], [422, 0], [540, 0]],
  aimF: [[0, 0], [540, 0]],
  sockL: (f) => (f < 160 ? 'joint' : f < 340 ? 'plateL' : 'brace'),
  sockR: (f) => (f < 160 ? 'joint' : f < 340 ? 'plateR' : 'core'),
  rf: [[0, REST_F], [540, REST_F]], fyaw: [[0, 0], [540, 0]], fpitch: [[0, 0], [540, 0]],
  curlL: [[0, 1.3], [250, 1.3], [256, 0.05], [262, 0.05], [272, 1.15], [326, 1.15], [332, 0.05], [346, 0.05], [356, 0.6], [412, 0.6], [430, 1.3], [540, 1.3]],
  curlR: [[0, 1.3], [250, 1.3], [256, 0.05], [262, 0.05], [272, 1.15], [326, 1.15], [334, 1.3], [540, 1.3]],
  cascade: 2.5,
  spine: [[0, [0, 0, 0]], [80, [0, 0, 0]], [91, [0.02, 0.14, 0]], [97, [0.06, -0.3, 0.02]], [104, [0.03, 0, 0]], [111, [0.07, 0.36, -0.03]],
    [118, [0.03, 0.05, 0]], [130, [-0.04, 0, 0]], [138, [0.12, 0.04, 0]], [150, [0.02, 0, 0]], [180, [-0.12, 0, 0]], [236, [-0.12, 0, 0]],
    [262, [-0.1, 0.12, 0]], [290, [0.08, 0.22, 0.02]], [325, [0.14, 0.26, 0.02]], [340, [0, 0.0, 0]], [384, [-0.04, -0.42, 0.02]],
    [394, [-0.04, -0.44, 0.02]], [400, [-0.1, 0.4, -0.04]], [410, [-0.08, 0.34, -0.03]], [430, [0.02, 0.06, 0]], [540, [0, 0, 0]]],
  pelvis: [[0, [0, 0]], [91, [0, 0.06]], [97, [-0.012, -0.12]], [104, [0, 0]], [111, [-0.018, 0.16]], [120, [0, 0]], [138, [-0.03, 0]],
    [150, [0, 0]], [290, [-0.03, 0.1]], [325, [-0.04, 0.12]], [340, [0, 0]], [384, [-0.02, -0.16]], [400, [-0.03, 0.2]], [412, [-0.02, 0.14]],
    [440, [0, 0]], [540, [0, 0]]],
  sway: [[0, 0], [540, 0]],
  head: [[0, [0, 0]], [80, [0, 0.1]], [160, [0, 0.12]], [200, [0, -0.25]], [240, [0, -0.3]], [262, [0, -0.28]], [330, [0, -0.15]],
    [384, [0, -0.25]], [400, [0, -0.22]], [440, [0, -0.1]], [540, [0, 0]]],
  events: [[2, 'servo'], [84, 'servo'], [166, 'hydraulic'], [244, 'servo'], [266, 'grip'], [280, 'tear'], [326, 'tear'], [332, 'release'],
    [344, 'pulse'], [356, 'pulse'], [368, 'charge'], [372, 'pulse'], [384, 'pulse'], [430, 'hydraulic'], [520, 'servo']],
};

export const FINISHERS = { vanguard: FINISHER_VANGUARD };
// variantes por alvo (o alvo informa `finisherKind`): o Titã usa a coreografia própria
export const FINISHERS_SPECIAL = { vanguard: { titan: FINISHER_VANGUARD_TITAN } };
