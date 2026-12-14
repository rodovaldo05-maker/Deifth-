// Recargas estilizadas (Bíblia de animações, cap. 18.1–18.4; variação do Vanguard em 01.C):
//   Lâmina Vórtex 72 ticks — giro firme junto ao peito e conexão limpa
//   Fuzil Pulso 108 ticks — inclinação de 30 graus e troca direta da célula
//   Canhão Orbital 168 ticks — base estável, mão livre troca as células com movimento organizado
// A recarga é a pausa de ataque e não impede andar, correr, strafe ou pular. Fases: EMPTY → OPEN →
// CELL_REMOVED → CELL_INSERTED → SEALED → READY; as cargas voltam UMA vez, no tick READY.
//
// Pose da arma no referencial do corpo: rh = mão direita relativa ao ombro (comprimentos de braço),
// bd = direção da arma (+Z), bu = dorso (+Y). Mão esquerda: lh no referencial do corpo (relativa ao ombro
// esquerdo) misturada por lhW com um ponto lhP no referencial da própria arma (metros).
// Eventos da célula (posse única do objeto, nunca duplicado): take = célula sai da arma para a mão esquerda;
// stow = guardada no compartimento do quadril; draw = célula nova sai do compartimento; insert = volta à arma.

const HIP = [0.12, -0.9, 0.04];   // compartimento de células no quadril esquerdo
const LH_REST = [0.15, -0.78, 0.15];

export const RELOAD = {
  lamina: { frames: 72,
    phases: [['OPEN', 11], ['CELL_REMOVED', 22], ['CELL_INSERTED', 48], ['SEALED', 60], ['READY', 72]],
    rh: [[0, [-0.12, -0.72, 0.38]], [10, [0.44, -0.46, 0.56]], [60, [0.44, -0.46, 0.56]], [65, [0.2, -0.55, 0.55]], [72, [-0.12, -0.72, 0.38]]],
    bd: [[0, [0.15, -0.45, 1]], [10, [0.22, 0.95, 0.18]], [60, [0.22, 0.95, 0.18]], [64, [-0.55, 0.45, 0.7]], [68, [0.45, -0.2, 0.9]], [72, [0.15, -0.45, 1]]],
    bu: [[0, [0, 1, 0.3]], [10, [0, -0.2, 1]], [60, [0, -0.2, 1]], [72, [0, 1, 0.3]]],
    lh: [[0, LH_REST], [72, LH_REST]],
    lhW: [[0, 0], [5, 0], [10, 1], [58, 1], [63, 0], [72, 0]],
    lhP: [[0, [0.075, 0.0, 0.12]], [72, [0.075, 0.0, 0.12]]],
    ext: [[0, 1], [11, 1], [22, 0.06], [48, 0.06], [60, 1], [72, 1]],          // lâmina recolhe da ponta à base e volta
    glow: [[0, 1], [11, 0.3], [23, 0.15], [30, 0.6], [48, 1.9], [60, 1.3], [72, 1]],
    spine: [[0, [0, 0, 0]], [10, [0.1, -0.16, 0]], [60, [0.1, -0.16, 0]], [72, [0, 0, 0]]],
    head: [[0, 0], [10, 0.3], [60, 0.3], [72, 0]],
    events: [[11, 'unlock'], [23, 'energize'], [49, 'lock'], [61, 'ignite']] },
  fuzil: { frames: 108,
    phases: [['OPEN', 13], ['CELL_REMOVED', 30], ['CELL_INSERTED', 72], ['SEALED', 96], ['READY', 108]],
    rh: [[0, [0.22, -0.44, 0.41]], [12, [0.28, -0.38, 0.44]], [96, [0.28, -0.38, 0.44]], [108, [0.22, -0.44, 0.41]]],
    bd: [[0, [0.35, -0.55, 1]], [12, [0.5, -0.18, 1]], [96, [0.5, -0.18, 1]], [108, [0.35, -0.55, 1]]],
    bu: [[0, [0, 1, 0]], [12, [-0.5, 0.87, 0]], [96, [-0.5, 0.87, 0]], [108, [0, 1, 0]]],   // inclinação de 30°
    lh: [[0, LH_REST], [24, [0.05, -0.6, 0.35]], [34, HIP], [40, HIP], [52, [0.05, -0.55, 0.38]], [72, LH_REST], [108, LH_REST]],
    lhW: [[0, 1], [18, 1], [30, 0], [42, 0], [56, 1], [96, 1], [108, 1]],
    lhP: [[0, [0, 0, 0.46]], [8, [0, 0, 0.46]], [15, [0.0, -0.11, 0.16]], [20, [0.0, -0.13, 0.16]], [56, [0.0, -0.22, 0.16]], [66, [0.0, -0.11, 0.16]], [74, [0.0, -0.11, 0.16]], [86, [0, 0, 0.46]], [108, [0, 0, 0.46]]],
    spine: [[0, [0, 0, 0]], [12, [0.12, -0.14, 0]], [34, [0.18, -0.05, 0.05]], [96, [0.12, -0.14, 0]], [108, [0, 0, 0]]],
    head: [[0, 0], [12, 0.3], [34, 0.45], [56, 0.3], [96, 0.25], [108, 0]],
    open: [[0, 0], [13, 1], [96, 1], [104, 0]],
    events: [[13, 'unlock'], [18, 'take'], [34, 'stow'], [40, 'draw'], [66, 'insert'], [96, 'lock'], [104, 'ready']] },
  canhao: { frames: 168,
    phases: [['OPEN', 21], ['CELL_REMOVED', 52], ['CELL_INSERTED', 108], ['SEALED', 144], ['READY', 168]],
    rh: [[0, [0.22, -0.44, 0.41]], [20, [0.3, -0.52, 0.42]], [150, [0.3, -0.52, 0.42]], [168, [0.22, -0.44, 0.41]]],
    bd: [[0, [0.35, -0.55, 1]], [20, [0.22, -0.12, 1]], [150, [0.22, -0.12, 1]], [168, [0.35, -0.55, 1]]],
    bu: [[0, [0, 1, 0]], [168, [0, 1, 0]]],
    lh: [[0, LH_REST], [60, [0.05, -0.62, 0.36]], [70, HIP], [80, HIP], [92, [0.05, -0.6, 0.4]], [168, LH_REST]],
    lhW: [[0, 1], [52, 1], [68, 0], [82, 0], [98, 1], [168, 1]],
    lhP: [[0, [0, 0, 0.5]], [10, [0, 0, 0.5]], [20, [0, -0.13, 0.2]], [52, [0, -0.14, 0.2]], [98, [0, -0.25, 0.2]], [106, [0, -0.13, 0.2]], [148, [0, -0.13, 0.2]], [162, [0, 0, 0.5]], [168, [0, 0, 0.5]]],
    spine: [[0, [0, 0, 0]], [20, [0.12, -0.1, 0]], [70, [0.16, -0.02, 0.05]], [150, [0.12, -0.1, 0]], [168, [0, 0, 0]]],
    head: [[0, 0], [20, 0.35], [70, 0.4], [150, 0.3], [168, 0]],
    open: [[0, 0], [21, 0], [48, 1], [109, 1], [144, 0], [168, 0]],
    brace: true,
    events: [[21, 'unlock'], [30, 'vent'], [52, 'take'], [72, 'stow'], [80, 'draw'], [106, 'insert'], [144, 'lock'], [160, 'ready']] },
};
export const RELOAD_PHASES = ['EMPTY', 'OPEN', 'CELL_REMOVED', 'CELL_INSERTED', 'SEALED', 'READY'];
// início (tick) da fase em que o quadro f está: retomada após interrupção começa do início da fase válida
export function phaseAt(R, f) { let ph = 'EMPTY', start = 0; for (const [name, t] of R.phases) { if (f >= t) { ph = name; start = t; } } return { phase: ph, start }; }
