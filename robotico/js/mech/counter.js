// Defesa perfeita e contra-ataques manuais (Bíblia de animações, cap. 19 e 19.2; ficha do Vanguard, seção D).
//
// Defesa perfeita: nova pressão de DEFESA até 4 ticks antes do impacto (inclusive), contada em ticks de
// simulação. Manter DEFESA não gera aparo a cada impacto; outra tentativa exige soltar e pressionar, e uma
// pressão que falhou bloqueia novas tentativas por `spam` ticks. No sucesso: D1–D2 o antebraço/arma intercepta,
// D3 contato real e compressão localizada, D4 estabiliza. O token de oportunidade fica preso ao atacante e à
// recuperação REAL dele (o atacante informa quanto falta: `counterWindow(hit)`), e expira no fim dessa
// recuperação, se o alvo sai do alcance, se o jogador cai ou quando é usado. Nunca é executado sozinho.
//
// Quadros dos contra-ataques (60 Hz). As chaves usam os mesmos referenciais dos golpes desarmados
// (unarmed.js: mãos relativas ao ombro em comprimentos de braço, tornozelo relativo ao quadril em
// comprimentos de perna) e das recargas (reload.js: pose da arma rh/bd/bu, mão esquerda lh/lhW/lhP).
import { GUARD } from './unarmed.js';
import { BLADE } from './actions.js';

export const PERFECT = {
  window: 4,        // ticks antes do impacto, inclusive
  assist: 8,        // opção de acessibilidade (modo solo)
  spam: 14,         // pressão que falhou bloqueia nova tentativa por este número de ticks
  cost: 2,          // energia do aparo
  parryTicks: 4,    // D1–D4
};
// tipos de golpe que podem ser aparados; os demais (ondas no chão, raios, explosões radiais) são indefensáveis
export const DEFENSIBLE = new Set(['soco', 'chute', 'lamina', 'lamina_pesada', 'drone', 'fuzil', 'alvo']);
export const parryable = (hit) => !hit.unblockable && (!!hit.parry || DEFENSIBLE.has(hit.kind));
// alcance (superfície do alvo a partir do centro do jogador, m) por variante
export const COUNTER_RANGE = { unarmed: 1.4, free: 1.4, blade: 2.4, rifle: 40, cannon: 40 };

const G = GUARD;
const REST_F = [0.0, -0.95, 0.02];

// ---------------- Vanguard — Reversão Mecânica (18f, 0,30 s; 8 UE) ----------------
// F1–3 desliza o antebraço defensor (E) para fora da linha; F4–7 o quadril gira e o punho cruzado (D) atinge;
// F8–12 transfere o apoio e o chute frontal (D) toca; F13–15 recolhe a perna; F16–18 alinha a guarda.
// Pistões alternam a carga e o núcleo pulsa para o braço e depois para a perna; dano e impulso divididos.
export const REVERSAO = {
  id: 'reversao', name: 'Reversão Mecânica', frames: 18, cost: 8, dmgTotal: 3.6, stabTotal: 5,
  // fases de contato: membro, tipo, janela (quadros) e fração do dano/impulso
  contacts: [
    { limb: 'rh', kind: 'punch', from: 4, to: 7.5, dmg: 0.45, stab: 0.4 },
    { limb: 'rf', kind: 'kick', from: 8.5, to: 12.5, dmg: 0.55, stab: 0.6 },
  ],
  kick: [7, 15],                 // a perna D sai do ciclo de passadas entre estes quadros
  warp: [0.6, 0.55, 7],           // passo de aproximação: superfície ideal (m), avanço máximo (m), até o quadro
  pulses: [[3.5, 'braco'], [7.5, 'perna']],
  lh: [[0, G.lh], [1.5, [-0.12, -0.06, 0.68]], [3, [0.04, -0.01, 0.64]], [6, [0.02, -0.04, 0.6]], [9, [-0.14, -0.1, 0.58]], [12, [-0.22, -0.14, 0.56]], [18, G.lh]],
  rh: [[0, G.rh], [3, [0.12, -0.21, 0.42]], [4.6, [0.36, -0.07, 0.78]], [5.6, [0.48, -0.04, 0.83]], [7, [0.44, -0.07, 0.78]], [9, [0.3, -0.16, 0.58]], [12, [0.2, -0.26, 0.46]], [18, G.rh]],
  rf: [[7, REST_F], [8.5, [-0.02, -0.5, 0.34]], [9.6, [-0.02, -0.4, 0.66]], [10.5, [-0.02, -0.36, 0.86]], [12, [-0.02, -0.4, 0.8]], [13.5, [-0.02, -0.6, 0.42]], [15, [-0.02, -0.8, 0.2]]],
  fyaw: [[0, 0], [18, 0]],
  fpitch: [[7, 0], [8.5, -0.55], [10.5, -1.25], [12, -1.15], [15, -0.25]],
  spine: [[0, [0, 0, 0]], [3, [0.02, -0.16, 0.02]], [5.6, [0.06, 0.42, -0.04]], [7, [0.05, 0.34, -0.03]], [10, [-0.12, 0.08, -0.04]], [12, [-0.12, 0.05, -0.03]], [15, [-0.03, 0, 0]], [18, [0, 0, 0]]],
  pelvis: [[0, [0, 0]], [3, [-0.012, -0.06]], [5.6, [-0.02, 0.2]], [7, [-0.012, 0.16]], [10, [0.025, 0.1]], [12, [0.02, 0.08]], [15, [0.005, 0.02]], [18, [0, 0]]],
  sway: [[0, 0], [4, 0.02], [7, 0.05], [12, 0.05], [15, 0.02], [18, 0]],
};

// espelho esquerda/direita (variante com a arma segura na mão D: o braço E e a perna E executam o contra)
export function mirrorStrike(d) {
  const mx = (keys) => keys && keys.map(([f, v]) => [f, [-v[0], v[1], v[2]]]);
  const neg = (keys) => keys && keys.map(([f, v]) => [f, -v]);
  const sp = (keys) => keys && keys.map(([f, v]) => [f, [v[0], -v[1], -v[2]]]);
  const pv = (keys) => keys && keys.map(([f, v]) => [f, [v[0], -v[1]]]);
  const sw = { lh: 'rh', rh: 'lh', lf: 'rf', rf: 'lf' };
  return { ...d, id: d.id + '_esp', mirrored: true,
    lh: mx(d.rh), rh: mx(d.lh), lf: mx(d.rf), rf: mx(d.lf), fyaw: neg(d.fyaw), spine: sp(d.spine), pelvis: pv(d.pelvis), sway: neg(d.sway),
    contacts: d.contacts.map((c) => ({ ...c, limb: sw[c.limb] })) };
}
export const REVERSAO_ESP = mirrorStrike(REVERSAO);

// ---------------- contras armados (cap. 19.2; Vanguard: desvio central / giro mínimo de ombro / apoio simétrico) ----------------
// Lâmina Vórtex: F1–4 desvio, F5–10 corte cruzado único, F11–15 alinhamento. Uma carga no commit.
// (pose no formato das chaves da lâmina em actions.js; ver BLADE.counter)
const BR = { rh: [-0.12, -0.72, 0.38], bd: [0.15, -0.45, 1] };
export const BLADE_COUNTER = { frames: 15, hit: [4.5, 9.5], cancel: 15, counter: true, dmg: 2.4, stab: 2.5, step: [[0, 0], [15, 0.02]],
  rh: [[0, BR.rh], [2.5, [-0.1, -0.16, 0.62]], [4.2, [-0.42, 0.04, 0.34]], [6.5, [0.0, -0.22, 0.72]], [8.5, [0.38, -0.5, 0.56]], [10, [0.4, -0.52, 0.5]], [15, BR.rh]],
  bd: [[0, BR.bd], [2.5, [0.1, 0.9, 0.4]], [4.2, [-0.65, 0.6, 0.15]], [6.5, [0.05, 0.05, 1]], [8.5, [0.7, -0.45, 0.4]], [10, [0.62, -0.5, 0.4]], [15, BR.bd]],
  bu: [[0, [0, 1, 0.3]], [2.5, [0, -0.4, 0.9]], [4.2, [0.62, 0.74, -0.26]], [10, [0.62, 0.74, -0.26]], [15, [0, 1, 0.3]]],
  lh: [[0, [0.18, -0.74, 0.18]], [3, [0.3, -0.4, 0.4]], [8, [0.34, -0.56, 0.3]], [15, [0.2, -0.72, 0.2]]],
  spine: [[0, [0, 0, 0]], [3, [0.02, -0.1, 0]], [4.5, [0.04, -0.3, 0.02]], [8, [0.08, 0.3, -0.02]], [10, [0.06, 0.26, 0]], [15, [0, 0, 0]]],
  pelvis: [[0, [0, 0]], [4, [-0.015, -0.12]], [8, [-0.025, 0.12]], [15, [0, 0]]] };

const LH_REST = [0.15, -0.78, 0.15];
// Fuzil Pulso: F1–5 afasta o cano da linha do corpo (a parte reforçada da arma recebe o golpe), F6–9 realinha o
// sensor (mira no alvo reservado), F10 emissão, F11–16 compensação. Uma carga.
export const RIFLE_COUNTER = { frames: 16, fire: 10, dmg: 1.8, stab: 2.2,
  rh: [[0, [0.22, -0.44, 0.41]], [3, [0.1, -0.3, 0.5]], [5, [0.12, -0.2, 0.44]], [9, [0.12, -0.13, 0.44]], [11, [0.12, -0.1, 0.38]], [16, [0.22, -0.44, 0.41]]],
  bd: [[0, [0.35, -0.55, 1]], [3, [-0.6, 0.2, 0.8]], [5, [-0.4, 0.05, 1]], [9, [0, 0, 1]], [16, [0.35, -0.55, 1]]],
  bu: [[0, [0, 1, 0]], [3, [-0.3, 0.95, 0]], [6, [0, 1, 0]], [16, [0, 1, 0]]],
  aim: [[0, 0], [5, 0], [9, 1], [12, 1], [16, 0]],
  lh: [[0, LH_REST], [16, LH_REST]], lhW: [[0, 1], [16, 1]], lhP: [[0, [0, 0, 0.46]], [16, [0, 0, 0.46]]],
  spine: [[0, [0, 0, 0]], [3, [0.02, -0.2, 0.03]], [9, [0.04, 0.04, 0]], [11, [-0.03, 0.04, 0]], [16, [0, 0, 0]]],
  pelvis: [[0, [0, 0]], [3, [-0.01, -0.08]], [9, [-0.01, 0]], [16, [0, 0]]],
  head: [[0, 0], [16, 0]] };
// Canhão Orbital: F1–6 o suporte absorve e a base amplia, F7–15 alinha, F16–20 confirma a carga (câmara já
// pronta), F21 emissão, F22–30 recuo amortecido. Uma carga. Em cadência ou sem carga: contra desarmado.
export const CANNON_COUNTER = { frames: 30, fire: 21, dmg: 1.25, stab: 1.6, brace: true,
  rh: [[0, [0.22, -0.44, 0.41]], [4, [0.18, -0.5, 0.3]], [6, [0.18, -0.48, 0.32]], [15, [0.14, -0.16, 0.4]], [21, [0.14, -0.15, 0.4]], [24, [0.16, -0.12, 0.3]], [30, [0.22, -0.44, 0.41]]],
  bd: [[0, [0.35, -0.55, 1]], [4, [0.2, -0.3, 1]], [6, [0.2, -0.28, 1]], [15, [0, 0, 1]], [30, [0.35, -0.55, 1]]],
  bu: [[0, [0, 1, 0]], [30, [0, 1, 0]]],
  aim: [[0, 0], [6, 0], [15, 1], [24, 1], [30, 0]],
  charge: [[0, 0], [15, 0], [20, 1], [21, 1], [21.01, 0], [30, 0]],
  lh: [[0, LH_REST], [30, LH_REST]], lhW: [[0, 1], [30, 1]], lhP: [[0, [0, 0, 0.5]], [30, [0, 0, 0.5]]],
  spine: [[0, [0, 0, 0]], [4, [-0.06, 0, 0]], [6, [-0.05, 0, 0]], [15, [0.06, 0, 0]], [21, [0.06, 0, 0]], [24, [-0.04, 0, 0]], [30, [0, 0, 0]]],
  pelvis: [[0, [0, 0]], [4, [-0.035, 0]], [15, [-0.03, 0]], [24, [-0.035, 0]], [30, [0, 0]]],
  head: [[0, 0], [30, 0]] };

BLADE.counter = BLADE_COUNTER;   // a lâmina reaproveita o ramo de pose e a varredura dos cortes
