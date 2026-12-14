// Combate desarmado (Bíblia de animações, cap. 17 e ficha de cada chassis, seção B).
// Seis golpes por chassis, padrão 6 ticks de ataque + 3 de recuperação do membro, sem parar as pernas.
// Quadros autorais em uma escala fixa de 9 unidades: 0–6 = A1..A6, 6–9 = R1..R3. Em tempo de jogo, a parte
// de ataque é esticada para `atk` ticks e a recuperação para `rec` ticks do chassis (Vanguard 6+3).
// O contato só pode acontecer entre A3 e A5 (quadros 2–5) e por varredura real do punho/pé.
//
// Coordenadas no referencial do corpo (+X esquerda, +Y cima, +Z frente):
//   rh/lh: mão relativa ao ombro, em comprimentos de braço (o alcance máximo usado é 0,96: sem hiperextensão)
//   rf/lf: tornozelo relativo ao quadril, em comprimentos de perna; fyaw/fpitch giram o pé (rad)
//   spine: [inclinação, guinada, rolagem] somados à coluna; pelvis: [dy em pernas, guinada]; sway: deslocamento
//   lateral da pelve em pernas (transferência de peso para o pé de apoio)

// guarda desarmada: punhos fechados à frente do peito, mão esquerda adiantada
export const GUARD = { rh: [0.26, -0.18, 0.56], lh: [-0.24, -0.12, 0.62] };
const G = GUARD;
const REST_F = (s) => [0.0 * s, -0.95, 0.02];

// Vanguard — equilíbrio, alternância de lados e transferência limpa de peso
const VANGUARD = [
  { id: 'soco_e', name: 'Soco esquerdo', limb: 'lh', kind: 'punch', dmg: 1, stab: 1, cost: 1,
    // A1–2 ombro E avança e punho fecha; A3–4 estende direto ao peito; A5–6 trava o cotovelo; R1–3 retrai
    lh: [[0, G.lh], [2, [-0.22, -0.11, 0.72]], [3.4, [-0.34, -0.08, 0.88]], [6, [-0.35, -0.09, 0.86]], [7.5, [-0.28, -0.11, 0.72]], [9, G.lh]],
    rh: [[0, G.rh], [6, G.rh], [9, [0.24, -0.2, 0.5]]],           // braço D prepara durante a recuperação
    spine: [[0, [0, 0, 0]], [2, [0.03, -0.12, 0]], [3.5, [0.05, -0.26, 0.02]], [6, [0.04, -0.22, 0.02]], [9, [0, 0, 0]]],
    pelvis: [[0, [0, 0]], [3.5, [-0.01, -0.06]], [9, [0, 0]]],
    sway: [[0, 0], [3, -0.02], [9, 0]] },                           // pé D mantém o apoio
  { id: 'soco_d', name: 'Soco direito', limb: 'rh', kind: 'punch', dmg: 1, stab: 1, cost: 1,
    // A1–2 pelve gira à E; A3–4 punho D na linha frontal; A5–6 ombro D absorve o retorno; R1–3 volta à guarda
    rh: [[0, G.rh], [2, [0.24, -0.15, 0.68]], [3.4, [0.35, -0.08, 0.88]], [6, [0.33, -0.1, 0.84]], [7.5, [0.28, -0.14, 0.7]], [9, G.rh]],
    lh: [[0, G.lh], [3, [-0.22, -0.14, 0.52]], [9, G.lh]],
    spine: [[0, [0, 0, 0]], [2, [0.03, 0.14, 0]], [3.5, [0.05, 0.3, -0.02]], [6, [0.04, 0.24, -0.02]], [9, [0, 0, 0]]],
    pelvis: [[0, [0, 0]], [2, [-0.01, 0.12]], [4, [-0.015, 0.16]], [9, [0, 0]]],
    sway: [[0, 0], [3, 0.03], [9, 0.01]] },                         // pé E assume a carga
  { id: 'chute_lat', name: 'Chute lateral', limb: 'lf', kind: 'kick', dmg: 1.4, stab: 1.6, cost: 2,
    // A1–2 peso no pé D e joelho E sobe; A3–4 calcanhar E em arco lateral curto; A5–6 tornozelo alinha;
    // R1–3 recolhe a perna e procura novo apoio; braços contrabalançam
    lf: [[0, REST_F(1)], [2, [0.12, -0.5, 0.22]], [3, [0.42, -0.45, 0.42]], [4, [0.32, -0.38, 0.72]], [6, [0.27, -0.4, 0.7]], [9, [0.08, -0.78, 0.12]]],
    fyaw: [[0, 0], [2, -0.3], [4, -0.85], [6, -0.8], [9, -0.1]],
    fpitch: [[0, 0], [2, -0.35], [4, -0.55], [6, -0.5], [9, -0.1]],
    lh: [[0, G.lh], [3, [-0.06, -0.5, 0.3]], [6, [-0.04, -0.52, 0.28]], [9, G.lh]],
    rh: [[0, G.rh], [3, [0.18, -0.08, 0.5]], [9, G.rh]],
    spine: [[0, [0, 0, 0]], [2, [-0.03, 0.05, 0.1]], [4, [-0.08, 0.16, 0.22]], [6, [-0.07, 0.14, 0.2]], [9, [0, 0, 0.02]]],
    pelvis: [[0, [0, 0]], [2, [0.01, -0.18]], [4, [0.02, -0.34]], [6, [0.015, -0.3]], [9, [0, -0.04]]],
    sway: [[0, 0], [1.5, -0.05], [6, -0.055], [9, -0.02]] },
  { id: 'cruzado', name: 'Soco cruzado', limb: 'rh', kind: 'punch', dmg: 1.15, stab: 1.2, cost: 1,
    // A1–2 ombro D recua e cintura tensiona; A3–4 atravessa a diagonal do tórax; A5–6 dissipa torque
    rh: [[0, G.rh], [2, [0.06, -0.22, 0.36]], [3.3, [0.34, -0.06, 0.78]], [4.4, [0.5, -0.03, 0.82]], [6, [0.46, -0.06, 0.78]], [9, G.rh]],
    lh: [[0, G.lh], [2, [-0.26, -0.1, 0.66]], [4, [-0.14, -0.2, 0.46]], [9, G.lh]],
    spine: [[0, [0, 0, 0]], [2, [0.02, -0.18, 0]], [4.4, [0.06, 0.46, -0.04]], [6, [0.05, 0.38, -0.03]], [9, [0, 0, 0]]],
    pelvis: [[0, [0, 0]], [2, [-0.01, -0.06]], [4.4, [-0.02, 0.2]], [9, [0, 0]]],
    sway: [[0, 0], [4, 0.02], [9, 0]] },                            // sem deslocar os pés
  { id: 'chute_fr', name: 'Chute frontal', limb: 'rf', kind: 'kick', dmg: 1.5, stab: 2.0, cost: 2,
    // A1–2 joelho D sobe; A3–4 sola empurra o alvo; A5–6 limita a extensão; R1–3 recolhe e encaixa a passada.
    // Tronco inclina pouco para trás.
    rf: [[0, REST_F(-1)], [2, [-0.02, -0.5, 0.34]], [3.2, [-0.02, -0.4, 0.66]], [4, [-0.02, -0.36, 0.86]], [6, [-0.02, -0.4, 0.8]], [9, [-0.02, -0.74, 0.26]]],
    fyaw: [[0, 0], [9, 0]],
    fpitch: [[0, 0], [2, -0.55], [4, -1.25], [6, -1.15], [9, -0.3]],
    lh: [[0, G.lh], [4, [-0.2, -0.2, 0.5]], [9, G.lh]],
    rh: [[0, G.rh], [4, [0.12, -0.36, 0.38]], [9, G.rh]],
    spine: [[0, [0, 0, 0]], [2, [-0.06, 0, 0]], [4, [-0.14, 0.04, -0.04]], [6, [-0.12, 0.03, -0.03]], [9, [-0.02, 0, 0]]],
    pelvis: [[0, [0, 0]], [2, [0.015, 0.06]], [4, [0.025, 0.1]], [9, [0, 0]]],
    sway: [[0, 0], [1.5, 0.05], [6, 0.05], [9, 0.015]] },
  { id: 'hidraulico', name: 'Soco hidráulico', limb: 'lh', kind: 'punch', dmg: 2.2, stab: 3.0, cost: 5, hydraulic: true,
    // A1–2 pistão E comprime e os circuitos pulsam; A3–4 extensão de ombro e cotovelo; A5–6 a válvula libera a
    // pressão residual; R1–3 retorna o punho. Remove mais estabilidade, custo superior.
    lh: [[0, G.lh], [2, [-0.06, -0.3, 0.32]], [3.2, [-0.24, -0.12, 0.74]], [4, [-0.32, -0.05, 0.9]], [6, [-0.31, -0.06, 0.88]], [7.5, [-0.26, -0.1, 0.72]], [9, G.lh]],
    rh: [[0, G.rh], [2, [0.3, -0.12, 0.62]], [4, [0.2, -0.26, 0.44]], [9, G.rh]],
    spine: [[0, [0, 0, 0]], [2, [0.06, 0.22, 0]], [4, [0.1, -0.42, 0.03]], [6, [0.08, -0.36, 0.03]], [9, [0, 0, 0]]],
    pelvis: [[0, [0, 0]], [2, [-0.04, 0.1]], [4, [-0.035, -0.16]], [6, [-0.025, -0.12]], [9, [0, 0]]],
    sway: [[0, 0], [2, 0.01], [4, -0.03], [9, 0]] },
];

export const UNARMED_COMBOS = { vanguard: VANGUARD };
export function comboFor(chId) { return UNARMED_COMBOS[chId] || VANGUARD; }

// quadro autoral (0–9) a partir do tick do golpe: ataque esticado para atk ticks, recuperação para rec ticks
export function authFrame(f, atk, rec) { return f < atk ? (f / atk) * 6 : Math.min(9, 6 + ((f - atk) / rec) * 3); }
// janela de contato (A3–A5) em quadros autorais
export const CONTACT = [2, 5];
// tempos propostos por chassis (cap. 17); só o Vanguard foi validado até aqui, os demais usam a proposta
export const UNARMED_TIMING = { vanguard: [6, 3], razor: [5, 2], bastion: [7, 4], ravager: [7, 3], specter: [6, 2], glacier: [6, 3], aerion: [5, 3], atlas: [6, 3] };
export const COMBO_RESET = 0.65;   // pausa (s) que reinicia no golpe 1
export const BUFFER_TICKS = 9;     // buffer de ataque
