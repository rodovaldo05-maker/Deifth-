// Quadros-chave autorais (60 FPS) — referências temporais, interpoladas por Catmull-Rom e adaptadas
// ao ambiente a cada tick (IK, colisão, apoio). Coordenadas de corpo: +Z frente, +X esquerda, +Y cima.
// Mãos: deslocamento relativo ao ombro em unidades de comprimento do braço. bd = direção da lâmina,
// bu = normal da face da lâmina. spine = [inclinação, guinada, rolagem] (rad). pelvis = [dy (perna), guinada].

const READY = { rh: [-0.12, -0.72, 0.38], bd: [0.15, -0.45, 1], bu: [0, 1, 0.3] };
export const BLADE_READY = READY;

export const BLADE = {
  light1: { frames: 25, hit: [12, 17], cancel: 18, step: [[0, 0], [6, 0], [16, 0.28], [25, 0.3]],
    rh: [[0, READY.rh], [5, [-0.6, -0.22, -0.12]], [9, [-0.35, -0.24, 0.55]], [14, [0.22, -0.3, 0.78]], [17, [0.62, -0.34, 0.48]], [25, READY.rh]],
    bd: [[0, READY.bd], [5, [-0.85, 0.1, -0.5]], [9, [-0.65, 0, 0.75]], [14, [0.35, -0.05, 1]], [17, [0.95, -0.1, 0.2]], [25, READY.bd]],
    bu: [[0, READY.bu], [5, [-1, 0.1, 0]], [17, [-1, 0.1, 0]], [25, READY.bu]],
    lh: [[0, [0.15, -0.78, 0.15]], [5, [0.35, -0.6, 0.35]], [14, [0.25, -0.75, -0.2]], [25, [0.15, -0.78, 0.15]]],
    spine: [[0, [0, 0, 0]], [5, [0.05, -0.45, 0.05]], [12, [0.12, 0.1, 0]], [16, [0.1, 0.48, -0.05]], [25, [0, 0, 0]]],
    pelvis: [[0, [0, 0]], [5, [-0.02, -0.2]], [14, [-0.04, 0.15]], [25, [0, 0]]] },
  light2: { frames: 25, hit: [11, 17], cancel: 18, step: [[0, 0], [6, 0], [16, 0.25], [25, 0.26]],
    rh: [[0, [0.55, -0.42, 0.42]], [5, [0.68, -0.55, 0.18]], [11, [0.15, -0.35, 0.76]], [16, [-0.48, -0.08, 0.6]], [25, READY.rh]],
    bd: [[0, [0.9, -0.3, 0.3]], [5, [0.85, -0.45, -0.25]], [11, [0.12, 0.1, 1]], [16, [-0.85, 0.35, 0.4]], [25, READY.bd]],
    bu: [[0, [1, -0.2, 0]], [16, [1, -0.3, 0]], [25, READY.bu]],
    lh: [[0, [0.25, -0.75, -0.2]], [8, [0.3, -0.55, 0.3]], [25, [0.15, -0.78, 0.15]]],
    spine: [[0, [0.05, 0.35, 0]], [5, [0.08, 0.5, 0.05]], [11, [0.12, 0, 0]], [16, [0.02, -0.5, -0.06]], [25, [0, 0, 0]]],
    pelvis: [[0, [-0.02, 0.15]], [11, [-0.04, 0]], [16, [-0.03, -0.2]], [25, [0, 0]]] },
  light3: { frames: 28, hit: [13, 18], cancel: 20, step: [[0, 0], [7, 0.05], [17, 0.48], [28, 0.5]],
    rh: [[0, READY.rh], [7, [-0.15, 0.38, -0.05]], [13, [-0.08, 0.12, 0.68]], [17, [-0.04, -0.55, 0.82]], [28, READY.rh]],
    bd: [[0, READY.bd], [7, [0, 0.6, -0.8]], [13, [0, 0.65, 0.8]], [17, [0, -0.72, 0.7]], [28, READY.bd]],
    bu: [[0, READY.bu], [6, [0, 0, -1]], [18, [0, 0, -1]], [28, READY.bu]],
    lh: [[0, [0.15, -0.78, 0.15]], [7, [0.3, 0.1, 0.25]], [16, [0.2, -0.7, -0.1]], [28, [0.15, -0.78, 0.15]]],
    spine: [[0, [0, 0, 0]], [7, [-0.18, -0.1, 0]], [13, [0.15, 0, 0]], [17, [0.34, 0.05, 0]], [28, [0, 0, 0]]],
    pelvis: [[0, [0, 0]], [7, [0.01, -0.05]], [17, [-0.07, 0.05]], [28, [0, 0]]] },
  // pesado: 0–15 preparação/pressão; 16–28 descarga; 29–34 contato; 35–55 recuperação
  heavy: { frames: 55, hit: [27, 35], cancel: 44, step: [[0, 0], [15, -0.05], [28, 0.55], [34, 0.75], [55, 0.78]],
    rh: [[0, READY.rh], [15, [-0.7, -0.38, -0.38]], [24, [-0.52, -0.3, 0.45]], [31, [0.3, -0.3, 0.82]], [35, [0.76, -0.3, 0.3]], [45, [0.5, -0.55, 0.3]], [55, READY.rh]],
    bd: [[0, READY.bd], [15, [-0.6, -0.15, -0.8]], [24, [-0.7, 0, 0.7]], [31, [0.4, 0, 1]], [35, [1, 0, 0]], [45, [0.6, -0.4, 0.5]], [55, READY.bd]],
    bu: [[0, READY.bu], [12, [-1, 0, 0]], [40, [-1, 0, 0]], [55, READY.bu]],
    lh: [[0, [0.15, -0.78, 0.15]], [15, [0.45, -0.5, 0.45]], [31, [0.3, -0.6, -0.35]], [55, [0.15, -0.78, 0.15]]],
    spine: [[0, [0, 0, 0]], [15, [0.18, -0.85, 0.08]], [24, [0.16, -0.2, 0]], [31, [0.14, 0.5, -0.04]], [35, [0.1, 0.9, -0.08]], [55, [0, 0, 0]]],
    pelvis: [[0, [0, 0]], [15, [-0.09, -0.45]], [28, [-0.06, 0.1]], [34, [-0.05, 0.45]], [55, [0, 0]]] },
};

// Cadência armada da Lâmina Vórtex (cap. 18): um corte a cada 9 ticks, sem recuperação corporal; cada corte
// começa onde o anterior terminou (inverte a trajetória sem parar as pernas): horizontal D→E, horizontal E→D,
// diagonal descendente, ascendente e estocada curta. bu = normal do plano do corte (fio à frente).
const CP = {
  T: { rh: [-0.08, -0.3, 0.86], bd: [0.05, -0.08, 1], sy: 0.02 },
  R: { rh: [-0.56, -0.3, 0.24], bd: [-0.95, 0.02, -0.22], sy: -0.48 },
  L: { rh: [0.5, -0.32, 0.5], bd: [0.95, -0.05, 0.28], sy: 0.42 },
  L2: { rh: [0.56, -0.28, 0.36], bd: [0.92, 0.02, -0.2], sy: 0.5 },
  HR: { rh: [-0.42, 0.08, 0.3], bd: [-0.45, 0.85, -0.12], sy: -0.4 },
  LL: { rh: [0.36, -0.6, 0.5], bd: [0.55, -0.66, 0.5], sy: 0.34 },
  LL2: { rh: [0.32, -0.66, 0.42], bd: [0.5, -0.75, 0.3], sy: 0.36 },
  UR: { rh: [-0.22, 0.14, 0.62], bd: [-0.25, 0.92, 0.35], sy: -0.18 },
  CH: { rh: [-0.3, -0.56, 0.16], bd: [0.08, -0.12, 1], sy: -0.22 },
};
const nrm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function cut(from, wind, to, windF = 2) {
  const A = CP[from], W = CP[wind], B = CP[to];
  let n = cross(nrm(W.bd), nrm(B.bd)); if (Math.hypot(...n) < 0.2) n = [0, 1, 0.2];
  if (n[1] < 0) n = n.map((x) => -x);
  const bu = nrm(n);
  return { frames: 9, hit: [2.5, 6.5], cancel: 9, step: [[0, 0], [9, 0.025]], chain: true,
    rh: [[0, A.rh], [windF, W.rh], [6, B.rh], [9, B.rh]],
    bd: [[0, A.bd], [windF, W.bd], [6, B.bd], [9, B.bd]],
    bu: [[0, bu], [9, bu]],
    lh: [[0, [0.18, -0.74, 0.18]], [4, [0.32, -0.56, 0.3]], [9, [0.2, -0.72, 0.2]]],
    spine: [[0, [0.02, A.sy * 0.6, 0]], [windF, [0.04, W.sy * 0.7, 0.02]], [6, [0.08, B.sy * 0.7, -0.02]], [9, [0.05, B.sy * 0.6, 0]]],
    pelvis: [[0, [-0.01, A.sy * 0.3]], [6, [-0.02, B.sy * 0.3]], [9, [-0.015, B.sy * 0.25]]] };
}
Object.assign(BLADE, { cut1: cut('T', 'R', 'L'), cut2: cut('L', 'L2', 'R', 1.5), cut3: cut('R', 'HR', 'LL'), cut4: cut('LL', 'LL2', 'UR', 1.5), cut5: cut('UR', 'CH', 'T', 3) });
export const BLADE_CHAIN = ['cut1', 'cut2', 'cut3', 'cut4', 'cut5'];

// Habilidade de núcleo: pose de ativação genérica (placas abrem, braços projetam)
export const ABILITY = { frames: 40, event: 18,
  rh: [[0, [-0.12, -0.72, 0.3]], [14, [-0.45, -0.3, 0.35]], [20, [-0.7, -0.15, 0.25]], [40, [-0.12, -0.72, 0.3]]],
  lh: [[0, [0.12, -0.72, 0.3]], [14, [0.45, -0.3, 0.35]], [20, [0.7, -0.15, 0.25]], [40, [0.12, -0.72, 0.3]]],
  spine: [[0, [0, 0, 0]], [14, [0.2, 0, 0]], [20, [-0.15, 0, 0]], [40, [0, 0, 0]]],
  pelvis: [[0, [0, 0]], [14, [-0.08, 0]], [20, [-0.02, 0]], [40, [0, 0]]] };

// Recuperação contextual. a = elevação da coluna (0 deitado de bruços, 90 em pé), b = rolagem em torno da
// coluna (0 bruços, ±90 lado, 180 costas), py = altura da pelve (comprimento de perna), pz = avanço da pelve.
// Mãos/pés: [x, y, z] no referencial do corpo (perna); y = 'g' projeta no chão real por raycast.
export const RECOVER = {
  // de bruços / costas — mão e joelho (guia 05): 0–12 orienta; 13–28 gira tronco/pelve; 29–45 palma e joelho;
  // 46–70 transfere peso (palma D sai do chão e empurra o joelho da frente); 71–84 estende pernas; 85–95 estabiliza.
  handKnee: { frames: 95,
    a: [[0, 0], [12, 2], [28, 22], [45, 38], [70, 62], [84, 84], [95, 90]],
    py: [[0, 0.2], [12, 0.21], [28, 0.34], [45, 0.48], [70, 0.7], [84, 0.9], [95, 0.95]],
    pz: [[0, 0], [28, 0.02], [45, 0.06], [70, 0.16], [95, 0.18]],
    rh: [[0, [-0.32, 'g', 0.62]], [28, [-0.3, 'g', 0.55]], [45, [-0.32, 'g', 0.45]], [54, [-0.3, 0.45, 0.32]], [72, [-0.4, 0.55, 0.3]], [95, [-0.35, 0.9, 0.05]]],
    lh: [[0, [0.32, 'g', 0.62]], [28, [0.3, 'g', 0.55]], [40, [0.32, 'g', 0.45]], [50, [0.4, 0.4, 0.35]], [95, [0.35, 0.9, 0.05]]],
    rf: [[0, [-0.18, 'g', -0.92]], [28, [-0.18, 'g', -0.85]], [45, [-0.2, 'g', -0.75]], [58, [-0.2, 'g', -0.3]], [70, [-0.2, 'g', 0.22]], [84, [-0.18, 'g', 0.12]], [95, [-0.17, 'g', 0.1]]],
    lf: [[0, [0.18, 'g', -0.92]], [28, [0.18, 'g', -0.85]], [38, [0.19, 'g', -0.55]], [45, [0.19, 'g', -0.35]], [70, [0.18, 'g', -0.2]], [84, [0.18, 'g', 0.05]], [95, [0.17, 'g', 0.08]]],
    curl: [[0, 0], [28, 0.12], [45, 0.25], [70, 0.2], [95, 0]],
    head: [[0, 0.5], [12, 0.6], [45, 0.4], [95, 0]] },
};
// ajustes de estilo por chassis: escala de tempo, mãos simultâneas, impulso etc.
export const RECOVER_STYLE = {
  handKnee: { time: 1.0 },
  roll: { time: 0.5, roll: true },
  twoArms: { time: 1.55, twoArms: true },
  armsPush: { time: 0.92, twoArms: true, push: 1.3 },
  shieldSensors: { time: 1.05, shield: true },
  gradual: { time: 1.2, pause: true },
  thrust: { time: 0.6, thrust: true },
  grasp: { time: 0.85, grasp: true },
};
