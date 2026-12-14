// Animações do manequim por poses-chave. A pose é função do tempo do efeito,
// então a simulação continua determinística (scrub e loop previsíveis).
// O ciclo é ajustado para caber um número inteiro de vezes na duração do
// efeito: a animação repete sem emenda quando o efeito volta ao início.
// Puro: sem Three.js (o manequim aplica a pose).

// Ângulos em radianos: [x, y, z]. Frente do corpo = +z.
// Braço: x negativo leva para frente; z positivo abre o braço direito.
// Perna: x negativo levanta para frente; joelho: x positivo dobra para trás.
// tor: tronco (gira na cintura); hd: pescoço e cabeça (x positivo abaixa o queixo).
// body inclina o corpo inteiro a partir dos pés; bob sobe/desce (m); spin gira no eixo vertical.
export const BASE_POSE = {
  aL: [0.05, 0, -0.2], aR: [0.05, 0, 0.2],
  fL: [-0.35, 0, 0.05], fR: [-0.35, 0, -0.05],
  lL: [0, 0, -0.06], lR: [0, 0, 0.06],
  kL: [0, 0, 0.06], kR: [0, 0, -0.06],
  tor: [0, 0, 0], hd: [0, 0, 0],
  body: [0, 0, 0], bob: 0, spin: 0,
};

const pose = (...parts) => Object.assign({}, BASE_POSE, ...parts);

const GUARD = {
  aL: [-0.9, 0, -0.15], fL: [-1.7, 0, 0.1], aR: [-0.8, 0, 0.15], fR: [-1.8, 0, -0.1],
  lL: [-0.25, 0, -0.1], kL: [0.3, 0, 0.06], lR: [0.15, 0, 0.1], kR: [0.15, 0, -0.06],
};

// Agachamento com os pés no chão: coxa à frente a, joelho 2a, quadril desce o quanto as pernas
// encurtam (coxa + canela do manequim ≈ 0,67 m). w: pernas mais abertas.
const LEG = 0.672;
const crouch = (a, w = 0) => ({
  lL: [-a, 0, -0.06 - w], kL: [2 * a, 0, 0.06], lR: [-a, 0, 0.06 + w], kR: [2 * a, 0, -0.06],
  bob: -LEG * (1 - Math.cos(a)),
});
// base de luta: perna esquerda à frente, a direita atrás, um pouco agachado
const STANCE = { lL: [-0.45, 0, -0.1], kL: [0.55, 0, 0.06], lR: [0.2, 0, 0.1], kR: [0.35, 0, -0.06], bob: -0.04, tor: [0, -0.25, 0] };
const GUARD2 = { ...STANCE, aL: [-1.0, 0, -0.1], fL: [-1.75, 0, 0.1], aR: [-0.75, 0, 0.2], fR: [-1.95, 0, -0.1], hd: [0.1, 0.25, 0] };

const CLIPS = {
  parado: {
    label: 'Parado (respirando)', period: 3,
    keys: [[0, pose()], [0.5, pose({ bob: -0.012, aL: [0.08, 0, -0.24], aR: [0.08, 0, 0.24] })], [1, pose()]],
  },
  soco: {
    label: 'Soco', period: 1,
    keys: [
      [0, pose(GUARD)],
      [0.12, pose(GUARD, { aR: [-0.5, 0, 0.25], fR: [-2.0, 0, -0.1], body: [0, 0.15, 0] })],
      [0.22, pose(GUARD, { aR: [-1.55, 0, -0.08], fR: [-0.05, 0, 0], body: [0.05, -0.35, 0] })],
      [0.4, pose(GUARD, { aR: [-1.5, 0, -0.06], fR: [-0.1, 0, 0], body: [0.05, -0.3, 0] })],
      [0.65, pose(GUARD)],
      [1, pose(GUARD)],
    ],
  },
  lancar: {
    label: 'Lançar magia (duas mãos)', period: 2,
    keys: [
      [0, pose()],
      [0.15, pose({ aL: [0.35, 0, -0.35], aR: [0.35, 0, 0.35], fL: [-1.9, 0, 0.3], fR: [-1.9, 0, -0.3], body: [-0.05, 0, 0], bob: -0.04, lL: [-0.2, 0, -0.12], kL: [0.35, 0, 0.06], lR: [0.25, 0, 0.12], kR: [0.2, 0, -0.06] })],
      [0.3, pose({ aL: [0.3, 0, -0.32], aR: [0.3, 0, 0.32], fL: [-2.0, 0, 0.3], fR: [-2.0, 0, -0.3], body: [-0.07, 0, 0], bob: -0.05, lL: [-0.2, 0, -0.12], kL: [0.38, 0, 0.06], lR: [0.25, 0, 0.12], kR: [0.22, 0, -0.06] })],
      [0.38, pose({ aL: [-1.5, 0, 0.22], aR: [-1.5, 0, -0.22], fL: [-0.1, 0, 0], fR: [-0.1, 0, 0], body: [0.08, 0, 0], bob: -0.06, lL: [-0.45, 0, -0.12], kL: [0.5, 0, 0.06], lR: [0.35, 0, 0.12], kR: [0.1, 0, -0.06] })],
      [0.85, pose({ aL: [-1.48, 0, 0.2], aR: [-1.48, 0, -0.2], fL: [-0.12, 0, 0], fR: [-0.12, 0, 0], body: [0.07, 0, 0], bob: -0.06, lL: [-0.45, 0, -0.12], kL: [0.5, 0, 0.06], lR: [0.35, 0, 0.12], kR: [0.1, 0, -0.06] })],
      [1, pose()],
    ],
  },
  golpe: {
    label: 'Golpe diagonal', period: 1.2,
    keys: [
      [0, pose()],
      [0.25, pose({ aR: [-2.7, 0, 0.5], fR: [-0.6, 0, 0], body: [0, 0.35, 0], aL: [-0.5, 0, -0.3], fL: [-1.2, 0, 0], lL: [-0.2, 0, -0.1], kL: [0.25, 0, 0.06] })],
      [0.38, pose({ aR: [-0.5, 0, -0.7], fR: [-0.2, 0, 0], body: [0.08, -0.45, 0], aL: [-0.2, 0, -0.5], fL: [-0.8, 0, 0], lL: [-0.35, 0, -0.1], kL: [0.4, 0, 0.06], bob: -0.03 })],
      [0.55, pose({ aR: [-0.45, 0, -0.75], fR: [-0.2, 0, 0], body: [0.08, -0.45, 0], aL: [-0.2, 0, -0.5], fL: [-0.8, 0, 0], lL: [-0.35, 0, -0.1], kL: [0.4, 0, 0.06], bob: -0.03 })],
      [0.85, pose()],
      [1, pose()],
    ],
  },
  chute: {
    label: 'Chute', period: 1.4,
    keys: [
      [0, pose()],
      [0.2, pose({ lR: [-1.4, 0, 0.1], kR: [1.6, 0, 0], body: [-0.08, 0, 0], aL: [-0.6, 0, -0.5], aR: [-0.3, 0, 0.6], fL: [-1.4, 0, 0], fR: [-1.2, 0, 0], kL: [0.15, 0, 0.06] })],
      [0.32, pose({ lR: [-1.45, 0, 0.1], kR: [0.05, 0, 0], body: [-0.18, 0, 0], aL: [-0.4, 0, -0.7], aR: [0.2, 0, 0.8], fL: [-1.2, 0, 0], fR: [-0.8, 0, 0], kL: [0.2, 0, 0.06] })],
      [0.5, pose({ lR: [-1.4, 0, 0.1], kR: [0.1, 0, 0], body: [-0.17, 0, 0], aL: [-0.4, 0, -0.7], aR: [0.2, 0, 0.8], fL: [-1.2, 0, 0], fR: [-0.8, 0, 0], kL: [0.2, 0, 0.06] })],
      [0.72, pose()],
      [1, pose()],
    ],
  },
  erguer: {
    label: 'Despertar de poder', period: 2,
    tremble: 0.012,
    keys: [
      [0, pose()],
      [0.25, pose({ aL: [-0.25, 0, -0.9], aR: [-0.25, 0, 0.9], fL: [-1.5, 0, 0], fR: [-1.5, 0, 0], bob: -0.07, lL: [-0.15, 0, -0.18], kL: [0.3, 0, 0.06], lR: [-0.15, 0, 0.18], kR: [0.3, 0, -0.06], body: [0.1, 0, 0] })],
      [0.75, pose({ aL: [-0.2, 0, -1.05], aR: [-0.2, 0, 1.05], fL: [-1.6, 0, 0], fR: [-1.6, 0, 0], bob: -0.05, lL: [-0.15, 0, -0.2], kL: [0.25, 0, 0.06], lR: [-0.15, 0, 0.2], kR: [0.25, 0, -0.06], body: [-0.06, 0, 0] })],
      [1, pose()],
    ],
  },
  andar: {
    label: 'Andar (no lugar)', period: 1,
    keys: (() => {
      const a = { lL: [-0.5, 0, -0.04], kL: [0.15, 0, 0], lR: [0.45, 0, 0.04], kR: [0.6, 0, 0], aL: [0.4, 0, -0.15], aR: [-0.4, 0, 0.15], fL: [-0.3, 0, 0], fR: [-0.6, 0, 0], bob: -0.01 };
      const b = { lL: [-0.1, 0, -0.04], kL: [0.1, 0, 0], lR: [0, 0, 0.04], kR: [0.9, 0, 0], aL: [0.05, 0, -0.15], aR: [-0.05, 0, 0.15], fL: [-0.4, 0, 0], fR: [-0.45, 0, 0], bob: 0.025 };
      const m = p => ({ ...p, lL: [p.lR[0], 0, -0.04], lR: [p.lL[0], 0, 0.04], kL: p.kR, kR: p.kL, aL: [p.aR[0], 0, -0.15], aR: [p.aL[0], 0, 0.15], fL: p.fR, fR: p.fL });
      return [[0, pose(a)], [0.25, pose(b)], [0.5, pose(m(a))], [0.75, pose(m(b))], [1, pose(a)]];
    })(),
  },
  combo: {
    label: 'Combo de socos', period: 1.4,
    keys: [
      [0, pose(GUARD2)],
      [0.1, pose(GUARD2, { aL: [-1.55, 0, 0.05], fL: [-0.05, 0, 0], tor: [0.05, -0.55, 0] })],
      [0.2, pose(GUARD2)],
      [0.32, pose(GUARD2, { aR: [-1.55, 0, -0.08], fR: [-0.05, 0, 0], tor: [0.08, 0.45, 0], lR: [0.3, 0, 0.1], kR: [0.25, 0, -0.06] })],
      [0.44, pose(GUARD2)],
      [0.56, pose(GUARD2, { aL: [-1.3, 0, -1.2], fL: [-1.5, 0, 0.1], tor: [0.05, 0.3, 0] })],
      [0.66, pose(GUARD2, { aL: [-1.25, 0, 0.3], fL: [-1.55, 0, 0.1], tor: [0.05, -0.75, 0], hd: [0.1, 0.6, 0] })],
      [0.85, pose(GUARD2)],
      [1, pose(GUARD2)],
    ],
  },
  gancho: {
    label: 'Gancho (uppercut)', period: 1.3,
    keys: [
      [0, pose(GUARD2)],
      [0.22, pose(GUARD2, crouch(0.55), { aR: [0.35, 0, 0.3], fR: [-1.6, 0, -0.1], tor: [0.3, 0.45, 0], hd: [0.2, 0.2, 0] })],
      [0.36, pose(GUARD2, { aR: [-2.6, 0, -0.1], fR: [-1.5, 0, 0], tor: [-0.25, -0.35, 0], hd: [-0.25, 0, 0], bob: 0.06, lL: [-0.1, 0, -0.1], kL: [0.1, 0, 0.06], lR: [0.2, 0, 0.1], kR: [0.3, 0, -0.06] })],
      [0.55, pose(GUARD2, { aR: [-2.65, 0, -0.1], fR: [-1.45, 0, 0], tor: [-0.22, -0.3, 0], hd: [-0.2, 0, 0], bob: 0.05, lL: [-0.1, 0, -0.1], kL: [0.1, 0, 0.06], lR: [0.2, 0, 0.1], kR: [0.3, 0, -0.06] })],
      [0.85, pose(GUARD2)],
      [1, pose(GUARD2)],
    ],
  },
  chuteGiro: {
    label: 'Chute giratório', period: 1.4,
    keys: [
      [0, pose(GUARD2)],
      [0.18, pose(GUARD2, { spin: -0.5, tor: [0, -0.5, 0] })],
      [0.42, pose({ spin: Math.PI * 1.1, lR: [-0.35, 0, 1.35], kR: [0.15, 0, 0], lL: [0, 0, -0.08], kL: [0.15, 0, 0.06], body: [0, 0, -0.3], aL: [-0.2, 0, -1.3], aR: [0.1, 0, 0.9], fL: [-0.6, 0, 0], fR: [-0.6, 0, 0], hd: [0, -0.5, 0.2] })],
      [0.6, pose({ spin: Math.PI * 1.75, lR: [-0.3, 0, 1.2], kR: [0.5, 0, 0], lL: [0, 0, -0.08], kL: [0.15, 0, 0.06], body: [0, 0, -0.25], aL: [-0.2, 0, -1.2], aR: [0.1, 0, 0.8], fL: [-0.6, 0, 0], fR: [-0.6, 0, 0], hd: [0, -0.4, 0.15] })],
      [0.8, pose(GUARD2, { spin: Math.PI * 2 })],
      [1, pose(GUARD2, { spin: Math.PI * 2 })],
    ],
  },
  pisao: {
    label: 'Salto e esmagar o chão', period: 2,
    keys: [
      [0, pose()],
      [0.15, pose(crouch(0.7, 0.08), { aL: [0.5, 0, -0.4], aR: [0.5, 0, 0.4], fL: [-0.4, 0, 0], fR: [-0.4, 0, 0], body: [0.2, 0, 0], hd: [-0.1, 0, 0] })],
      [0.3, pose({ bob: 0.75, lL: [-1.1, 0, -0.1], kL: [1.9, 0, 0.06], lR: [-1.1, 0, 0.1], kR: [1.9, 0, -0.06], aL: [-2.9, 0, -0.3], aR: [-2.9, 0, 0.3], fL: [-0.3, 0, 0], fR: [-0.3, 0, 0], hd: [-0.35, 0, 0], tor: [-0.15, 0, 0] })],
      [0.42, pose(crouch(0.85, 0.12), { aL: [-0.9, 0, -0.15], aR: [-0.9, 0, 0.15], fL: [-0.15, 0, 0], fR: [-0.15, 0, 0], body: [0.3, 0, 0], tor: [0.45, 0, 0], hd: [0.3, 0, 0] })],
      [0.65, pose(crouch(0.85, 0.12), { aL: [-0.85, 0, -0.15], aR: [-0.85, 0, 0.15], fL: [-0.15, 0, 0], fR: [-0.15, 0, 0], body: [0.3, 0, 0], tor: [0.45, 0, 0], hd: [0.3, 0, 0] })],
      [0.9, pose()],
      [1, pose()],
    ],
  },
  pular: {
    label: 'Pular', period: 1.3,
    keys: [
      [0, pose()],
      [0.2, pose(crouch(0.6), { aL: [0.6, 0, -0.25], aR: [0.6, 0, 0.25], body: [0.15, 0, 0] })],
      [0.38, pose({ bob: 0.55, aL: [-2.6, 0, -0.35], aR: [-2.6, 0, 0.35], fL: [-0.2, 0, 0], fR: [-0.2, 0, 0], lL: [-0.6, 0, -0.06], kL: [1.3, 0, 0.06], lR: [-0.5, 0, 0.06], kR: [1.2, 0, -0.06], hd: [-0.2, 0, 0] })],
      [0.55, pose({ bob: 0.42, aL: [-1.2, 0, -0.6], aR: [-1.2, 0, 0.6], lL: [-0.3, 0, -0.06], kL: [0.5, 0, 0.06], lR: [-0.3, 0, 0.06], kR: [0.5, 0, -0.06] })],
      [0.7, pose(crouch(0.55), { aL: [-0.4, 0, -0.5], aR: [-0.4, 0, 0.5], body: [0.12, 0, 0] })],
      [0.9, pose()],
      [1, pose()],
    ],
  },
  defender: {
    label: 'Defender (bloqueio)', period: 1.6,
    keys: [
      [0, pose(GUARD2)],
      [0.2, pose(GUARD2, { aL: [-1.45, 0, 0.45], fL: [-2.1, 0, 0.1], aR: [-1.45, 0, -0.45], fR: [-2.1, 0, -0.1], tor: [0.15, 0, 0], hd: [0.3, 0, 0], bob: -0.06 })],
      [0.3, pose(GUARD2, { aL: [-1.35, 0, 0.45], fL: [-2.15, 0, 0.1], aR: [-1.35, 0, -0.45], fR: [-2.15, 0, -0.1], tor: [-0.05, 0, 0], hd: [0.2, 0, 0], body: [-0.06, 0, 0], bob: -0.07 })],
      [0.65, pose(GUARD2, { aL: [-1.45, 0, 0.45], fL: [-2.1, 0, 0.1], aR: [-1.45, 0, -0.45], fR: [-2.1, 0, -0.1], tor: [0.15, 0, 0], hd: [0.3, 0, 0], bob: -0.06 })],
      [0.85, pose(GUARD2)],
      [1, pose(GUARD2)],
    ],
  },
  esquivar: {
    label: 'Esquivar', period: 1.6,
    keys: [
      [0, pose(GUARD2)],
      [0.18, pose(GUARD2, { body: [-0.12, 0, 0.18], tor: [-0.2, -0.3, 0.25], hd: [0, 0, 0.2], bob: -0.08 })],
      [0.35, pose(GUARD2)],
      [0.55, pose(GUARD2, crouch(0.55, 0.1), { tor: [0.45, 0.2, -0.2], hd: [0.2, 0, 0], body: [0.1, 0, 0] })],
      [0.75, pose(GUARD2, { body: [0, 0, -0.18], tor: [0, 0.3, -0.25], hd: [0, 0, -0.2], bob: -0.06 })],
      [1, pose(GUARD2)],
    ],
  },
  carregar: {
    label: 'Carregar e disparar rajada', period: 3,
    tremble: 0.008,
    keys: [
      [0, pose()],
      [0.12, pose(crouch(0.35, 0.12), { aL: [0.6, 0, 0.35], aR: [0.6, 0, -0.1], fL: [-1.9, 0, 0.3], fR: [-1.9, 0, -0.3], tor: [0, 0.55, 0], hd: [0.15, -0.4, 0] })],
      [0.5, pose(crouch(0.4, 0.12), { aL: [0.7, 0, 0.35], aR: [0.7, 0, -0.1], fL: [-1.95, 0, 0.3], fR: [-1.95, 0, -0.3], tor: [0.05, 0.6, 0], hd: [0.2, -0.45, 0] })],
      [0.58, pose(crouch(0.3, 0.12), { aL: [-1.55, 0, 0.12], aR: [-1.55, 0, -0.12], fL: [-0.05, 0, 0], fR: [-0.05, 0, 0], tor: [0.05, 0, 0], body: [0.06, 0, 0] })],
      [0.9, pose(crouch(0.3, 0.12), { aL: [-1.52, 0, 0.12], aR: [-1.52, 0, -0.12], fL: [-0.08, 0, 0], fR: [-0.08, 0, 0], tor: [0.05, 0, 0], body: [0.05, 0, 0] })],
      [1, pose()],
    ],
  },
  apontar: {
    label: 'Apontar e disparar (uma mão)', period: 2,
    keys: [
      [0, pose()],
      [0.2, pose(STANCE, { aR: [-1.55, 0, 0], fR: [-0.05, 0, 0], aL: [-0.6, 0, -0.3], fL: [-1.6, 0, 0], tor: [0, 0.35, 0], hd: [0, 0.1, 0] })],
      [0.3, pose(STANCE, { aR: [-1.65, 0, 0], fR: [-0.05, 0, 0], aL: [-0.6, 0, -0.3], fL: [-1.6, 0, 0], tor: [-0.05, 0.4, 0], hd: [0, 0.1, 0], body: [-0.05, 0, 0] })],
      [0.8, pose(STANCE, { aR: [-1.55, 0, 0], fR: [-0.05, 0, 0], aL: [-0.6, 0, -0.3], fL: [-1.6, 0, 0], tor: [0, 0.35, 0], hd: [0, 0.1, 0] })],
      [1, pose()],
    ],
  },
  arremessar: {
    label: 'Arremessar (por cima)', period: 1.6,
    keys: [
      [0, pose()],
      [0.15, pose(STANCE, { aR: [0.6, 0, 0.5], fR: [-0.8, 0, 0], aL: [-0.9, 0, -0.3], fL: [-0.4, 0, 0], tor: [-0.1, 0.5, 0], body: [-0.04, 0, 0] })],
      [0.3, pose(STANCE, { aR: [-3.3, 0, 0.45], fR: [-1.9, 0, 0], aL: [-1.2, 0, -0.3], fL: [-0.3, 0, 0], tor: [-0.2, 0.7, 0], body: [-0.08, 0, 0], hd: [0, -0.4, 0] })],
      [0.45, pose(STANCE, { aR: [-1.1, 0, -0.2], fR: [-0.1, 0, 0], aL: [0.3, 0, -0.4], fL: [-0.8, 0, 0], tor: [0.3, -0.5, 0], body: [0.1, 0, 0], hd: [0.1, -0.2, 0] })],
      [0.6, pose(STANCE, { aR: [-0.2, 0, -0.5], fR: [-0.2, 0, 0], aL: [0.3, 0, -0.4], fL: [-0.8, 0, 0], tor: [0.4, -0.6, 0], body: [0.12, 0, 0], hd: [0.1, -0.2, 0] })],
      [0.85, pose()],
      [1, pose()],
    ],
  },
  levitar: {
    label: 'Levitar (meditação)', period: 4,
    keys: (() => {
      const sit = { lL: [-1.35, 0.5, -0.55], kL: [2.3, 0, 0.06], lR: [-1.35, -0.5, 0.55], kR: [2.3, 0, -0.06], aL: [-0.25, 0, -0.35], aR: [-0.25, 0, 0.35], fL: [-1.2, 0, 0.4], fR: [-1.2, 0, -0.4], hd: [0.15, 0, 0] };
      return [[0, pose(sit, { bob: 0.35 })], [0.5, pose(sit, { bob: 0.5, hd: [0.05, 0, 0], aL: [-0.25, 0, -0.45], aR: [-0.25, 0, 0.45] })], [1, pose(sit, { bob: 0.35 })]];
    })(),
  },
  comemorar: {
    label: 'Comemorar', period: 2,
    keys: [
      [0, pose()],
      [0.15, pose(crouch(0.3), { aR: [-0.3, 0, 0.3], fR: [-2.2, 0, 0], tor: [0.2, 0.2, 0], hd: [0.2, 0, 0] })],
      [0.3, pose({ bob: 0.12, aR: [-3.0, 0, 0.15], fR: [-0.2, 0, 0], aL: [-0.2, 0, -0.5], fL: [-1.6, 0, 0], tor: [-0.12, 0, 0], hd: [-0.4, 0, 0] })],
      [0.42, pose({ aR: [-2.9, 0, 0.2], fR: [-0.6, 0, 0], aL: [-0.2, 0, -0.5], fL: [-1.6, 0, 0], tor: [-0.1, 0, 0], hd: [-0.35, 0, 0] })],
      [0.54, pose({ bob: 0.08, aR: [-3.0, 0, 0.15], fR: [-0.15, 0, 0], aL: [-0.2, 0, -0.5], fL: [-1.6, 0, 0], tor: [-0.12, 0, 0], hd: [-0.4, 0, 0] })],
      [0.8, pose({ aR: [-2.9, 0, 0.2], fR: [-0.5, 0, 0], aL: [-0.2, 0, -0.5], fL: [-1.6, 0, 0], tor: [-0.1, 0, 0], hd: [-0.3, 0, 0] })],
      [1, pose()],
    ],
  },
  dano: {
    label: 'Receber golpe', period: 1.2,
    keys: [
      [0, pose(GUARD2)],
      [0.1, pose(GUARD2, { body: [-0.2, 0, 0], tor: [-0.35, 0.3, 0.1], hd: [-0.5, 0.3, 0], aL: [-0.3, 0, -0.6], aR: [-0.2, 0, 0.7], fL: [-0.8, 0, 0], fR: [-0.7, 0, 0], lL: [-0.6, 0, -0.1], kL: [0.3, 0, 0.06] })],
      [0.3, pose(GUARD2, crouch(0.3), { body: [-0.08, 0, 0], tor: [0.25, 0.1, 0], hd: [0.3, 0.1, 0] })],
      [0.7, pose(GUARD2)],
      [1, pose(GUARD2)],
    ],
  },
  cair: {
    label: 'Cair e levantar', period: 3,
    keys: [
      [0, pose()],
      [0.08, pose({ body: [-0.35, 0, 0], hd: [-0.4, 0, 0], aL: [-1.2, 0, -0.7], aR: [-1.2, 0, 0.7], fL: [-0.6, 0, 0], fR: [-0.6, 0, 0], lL: [-0.4, 0, -0.1], kL: [0.5, 0, 0.06] })],
      [0.22, pose({ body: [-1.5, 0, 0], bob: 0.16, aL: [-2.6, 0, -0.8], aR: [-2.6, 0, 0.8], fL: [-0.3, 0, 0], fR: [-0.3, 0, 0], lL: [-0.5, 0, -0.15], kL: [0.9, 0, 0.06], lR: [-0.2, 0, 0.15], kR: [0.4, 0, -0.06], hd: [0.3, 0, 0] })],
      [0.5, pose({ body: [-1.5, 0, 0], bob: 0.16, aL: [-2.8, 0, -0.9], aR: [-2.8, 0, 0.9], fL: [-0.2, 0, 0], fR: [-0.2, 0, 0], lL: [-0.2, 0, -0.15], kL: [0.5, 0, 0.06], lR: [-0.1, 0, 0.15], kR: [0.3, 0, -0.06], hd: [0.2, 0, 0] })],
      [0.68, pose({ body: [-0.6, 0, 0], bob: 0.02, lL: [-1.6, 0, -0.2], kL: [2.3, 0, 0.06], lR: [-1.5, 0, 0.2], kR: [2.2, 0, -0.06], aL: [0.5, 0, -0.5], aR: [0.5, 0, 0.5], fL: [-0.3, 0, 0], fR: [-0.3, 0, 0], tor: [0.6, 0, 0], hd: [0.3, 0, 0] })],
      [0.82, pose(crouch(0.8, 0.1), { body: [0.15, 0, 0], tor: [0.4, 0, 0], aL: [-0.6, 0, -0.3], aR: [-0.6, 0, 0.3], fL: [-1.2, 0, 0], fR: [-1.2, 0, 0] })],
      [1, pose()],
    ],
  },
  correr: {
    label: 'Correr (no lugar)', period: 0.6,
    keys: (() => {
      const a = { lL: [-1.0, 0, -0.05], kL: [0.6, 0, 0.06], lR: [0.5, 0, 0.05], kR: [1.4, 0, -0.06], aL: [0.7, 0, -0.15], aR: [-0.9, 0, 0.15], fL: [-1.2, 0, 0], fR: [-1.6, 0, 0], body: [0.15, 0, 0], tor: [0, 0.15, 0], bob: 0.03 };
      const b = { lL: [-0.3, 0, -0.05], kL: [0.3, 0, 0.06], lR: [-0.2, 0, 0.05], kR: [1.8, 0, -0.06], aL: [0, 0, -0.15], aR: [0, 0, 0.15], fL: [-1.4, 0, 0], fR: [-1.4, 0, 0], body: [0.15, 0, 0], tor: [0, 0, 0], bob: -0.03 };
      const m = p => ({ ...p, lL: [p.lR[0], 0, -0.05], lR: [p.lL[0], 0, 0.05], kL: [p.kR[0], 0, 0.06], kR: [p.kL[0], 0, -0.06], aL: [p.aR[0], 0, -0.15], aR: [p.aL[0], 0, 0.15], fL: p.fR, fR: p.fL, tor: [0, -p.tor[1], 0] });
      return [[0, pose(a)], [0.25, pose(b)], [0.5, pose(m(a))], [0.75, pose(m(b))], [1, pose(a)]];
    })(),
  },
  chuteAlto: {
    label: 'Chute machado (de cima)', period: 1.5,
    keys: [
      [0, pose(GUARD2)],
      [0.3, pose(GUARD2, { lR: [-2.5, 0, 0.15], kR: [0.1, 0, 0], lL: [0, 0, -0.1], kL: [0.15, 0, 0.06], body: [-0.2, 0, 0], tor: [-0.1, 0, 0], bob: 0.02 })],
      [0.42, pose(GUARD2, { lR: [-0.9, 0, 0.1], kR: [0.1, 0, 0], lL: [0.1, 0, -0.1], kL: [0.35, 0, 0.06], body: [0.12, 0, 0], tor: [0.2, 0, 0], bob: -0.06, hd: [0.2, 0, 0] })],
      [0.6, pose(GUARD2, crouch(0.35), { lR: [-0.8, 0, 0.1], kR: [0.6, 0, 0], body: [0.1, 0, 0], tor: [0.15, 0, 0] })],
      [0.85, pose(GUARD2)],
      [1, pose(GUARD2)],
    ],
  },
  joelhada: {
    label: 'Joelhada', period: 1.3,
    keys: [
      [0, pose(GUARD2)],
      [0.2, pose(GUARD2, { aL: [-1.3, 0, 0.3], fL: [-0.9, 0, 0], aR: [-1.3, 0, -0.3], fR: [-0.9, 0, 0], tor: [0.25, 0, 0], hd: [0.2, 0, 0] })],
      [0.38, pose(GUARD2, { aL: [-0.6, 0, 0.3], fL: [-1.3, 0, 0], aR: [-0.6, 0, -0.3], fR: [-1.3, 0, 0], lR: [-1.9, 0, 0.05], kR: [2.3, 0, 0], lL: [0.1, 0, -0.1], kL: [0.15, 0, 0.06], body: [-0.15, 0, 0], tor: [0.35, 0, 0], bob: 0.04 })],
      [0.55, pose(GUARD2, { aL: [-0.6, 0, 0.3], fL: [-1.3, 0, 0], aR: [-0.6, 0, -0.3], fR: [-1.3, 0, 0], lR: [-1.8, 0, 0.05], kR: [2.3, 0, 0], lL: [0.1, 0, -0.1], kL: [0.15, 0, 0.06], body: [-0.12, 0, 0], tor: [0.3, 0, 0], bob: 0.03 })],
      [0.85, pose(GUARD2)],
      [1, pose(GUARD2)],
    ],
  },
  voadora: {
    label: 'Voadora (chute no ar)', period: 1.6,
    keys: [
      [0, pose(GUARD2)],
      [0.18, pose(GUARD2, crouch(0.6), { body: [0.15, 0, 0] })],
      [0.36, pose({ bob: 0.7, lR: [-1.45, 0, 0.08], kR: [0.05, 0, 0], lL: [-1.1, 0, -0.08], kL: [2.1, 0, 0.06], body: [-0.3, 0, 0], tor: [0.1, 0, 0], aL: [-0.4, 0, -1.0], aR: [0.3, 0, 0.9], fL: [-0.8, 0, 0], fR: [-0.6, 0, 0], hd: [0.25, 0, 0] })],
      [0.55, pose({ bob: 0.6, lR: [-1.4, 0, 0.08], kR: [0.05, 0, 0], lL: [-1.1, 0, -0.08], kL: [2.1, 0, 0.06], body: [-0.3, 0, 0], tor: [0.1, 0, 0], aL: [-0.4, 0, -1.0], aR: [0.3, 0, 0.9], fL: [-0.8, 0, 0], fR: [-0.6, 0, 0], hd: [0.25, 0, 0] })],
      [0.72, pose(GUARD2, crouch(0.6), { body: [0.1, 0, 0] })],
      [0.92, pose(GUARD2)],
      [1, pose(GUARD2)],
    ],
  },
  rasteira: {
    label: 'Rasteira giratória', period: 1.6,
    keys: [
      [0, pose(GUARD2)],
      [0.18, pose(crouch(1.0, 0.05), { lR: [0, 0, 1.0], kR: [0, 0, -0.06], body: [0.25, 0, 0], aL: [-0.9, 0, -0.4], aR: [-0.9, 0, 0.4], fL: [-0.3, 0, 0], fR: [-0.3, 0, 0], hd: [-0.2, 0, 0], spin: 0 })],
      [0.62, pose(crouch(1.0, 0.05), { lR: [0, 0, 1.0], kR: [0, 0, -0.06], body: [0.25, 0, 0], aL: [-0.9, 0, -0.4], aR: [-0.9, 0, 0.4], fL: [-0.3, 0, 0], fR: [-0.3, 0, 0], hd: [-0.2, 0, 0], spin: Math.PI * 2 })],
      [0.85, pose(GUARD2, { spin: Math.PI * 2 })],
      [1, pose(GUARD2, { spin: Math.PI * 2 })],
    ],
  },
  estocada: {
    label: 'Estocada (lâmina à frente)', period: 1.3,
    keys: [
      [0, pose(GUARD2)],
      [0.22, pose(GUARD2, { aR: [0.3, 0, 0.2], fR: [-1.6, 0, 0], tor: [0, 0.5, 0], lL: [-0.3, 0, -0.1], kL: [0.4, 0, 0.06] })],
      [0.36, pose({ aR: [-1.6, 0, -0.05], fR: [-0.02, 0, 0], aL: [0.4, 0, -0.5], fL: [-0.3, 0, 0], tor: [0.1, -0.35, 0], lL: [-0.95, 0, -0.1], kL: [1.05, 0, 0.06], lR: [0.55, 0, 0.1], kR: [0.05, 0, -0.06], bob: -0.14, body: [0.12, 0, 0], hd: [-0.1, 0, 0] })],
      [0.6, pose({ aR: [-1.58, 0, -0.05], fR: [-0.02, 0, 0], aL: [0.4, 0, -0.5], fL: [-0.3, 0, 0], tor: [0.1, -0.35, 0], lL: [-0.95, 0, -0.1], kL: [1.05, 0, 0.06], lR: [0.55, 0, 0.1], kR: [0.05, 0, -0.06], bob: -0.14, body: [0.12, 0, 0], hd: [-0.1, 0, 0] })],
      [0.85, pose(GUARD2)],
      [1, pose(GUARD2)],
    ],
  },
  corteHorizontal: {
    label: 'Corte horizontal (duas mãos)', period: 1.4,
    keys: [
      [0, pose(STANCE)],
      [0.25, pose(STANCE, { aL: [-1.0, 0, 0.5], aR: [-1.0, 0, -0.1], fL: [-0.6, 0, 0], fR: [-0.9, 0, 0], tor: [0, 1.1, 0], hd: [0, -0.4, 0], bob: -0.06 })],
      [0.4, pose(STANCE, { aL: [-1.5, 0, 0.1], aR: [-1.5, 0, -0.5], fL: [-0.3, 0, 0], fR: [-0.1, 0, 0], tor: [0.1, -1.0, 0], hd: [0, 0.4, 0], bob: -0.08, body: [0.05, 0, 0] })],
      [0.58, pose(STANCE, { aL: [-1.45, 0, 0.1], aR: [-1.45, 0, -0.5], fL: [-0.3, 0, 0], fR: [-0.1, 0, 0], tor: [0.1, -1.05, 0], hd: [0, 0.4, 0], bob: -0.08, body: [0.05, 0, 0] })],
      [0.85, pose(STANCE)],
      [1, pose(STANCE)],
    ],
  },
  empurrar: {
    label: 'Empurrar à distância', period: 1.8,
    keys: [
      [0, pose()],
      [0.25, pose(STANCE, { aL: [0.2, 0, -0.2], aR: [0.2, 0, 0.2], fL: [-2.1, 0, 0.2], fR: [-2.1, 0, -0.2], tor: [-0.15, 0, 0], body: [-0.06, 0, 0] })],
      [0.36, pose(STANCE, { aL: [-1.5, 0, 0.18], aR: [-1.5, 0, -0.18], fL: [-0.35, 0, 0], fR: [-0.35, 0, 0], tor: [0.15, 0, 0], body: [0.1, 0, 0], lL: [-0.7, 0, -0.1], kL: [0.8, 0, 0.06], lR: [0.35, 0, 0.1], kR: [0.15, 0, -0.06], bob: -0.08 })],
      [0.65, pose(STANCE, { aL: [-1.5, 0, 0.18], aR: [-1.5, 0, -0.18], fL: [-0.35, 0, 0], fR: [-0.35, 0, 0], tor: [0.12, 0, 0], body: [0.08, 0, 0], lL: [-0.7, 0, -0.1], kL: [0.8, 0, 0.06], lR: [0.35, 0, 0.1], kR: [0.15, 0, -0.06], bob: -0.08 })],
      [1, pose()],
    ],
  },
  puxar: {
    label: 'Puxar à distância', period: 2,
    keys: [
      [0, pose()],
      [0.22, pose(STANCE, { aL: [-1.55, 0, 0.12], aR: [-1.55, 0, -0.12], fL: [-0.1, 0, 0], fR: [-0.1, 0, 0], body: [0.06, 0, 0], tor: [0.1, 0, 0] })],
      [0.4, pose(STANCE, { aL: [-1.5, 0, 0.12], aR: [-1.5, 0, -0.12], fL: [-0.15, 0, 0], fR: [-0.15, 0, 0], body: [0.06, 0, 0], tor: [0.1, 0, 0] })],
      [0.55, pose(STANCE, { aL: [-0.3, 0, -0.3], aR: [-0.3, 0, 0.3], fL: [-2.2, 0, 0.3], fR: [-2.2, 0, -0.3], body: [-0.12, 0, 0], tor: [-0.2, 0, 0], hd: [-0.15, 0, 0], lL: [-0.2, 0, -0.1], kL: [0.25, 0, 0.06], lR: [0.4, 0, 0.1], kR: [0.5, 0, -0.06], bob: -0.06 })],
      [0.8, pose(STANCE, { aL: [-0.3, 0, -0.3], aR: [-0.3, 0, 0.3], fL: [-2.2, 0, 0.3], fR: [-2.2, 0, -0.3], body: [-0.1, 0, 0], tor: [-0.18, 0, 0], hd: [-0.1, 0, 0] })],
      [1, pose()],
    ],
  },
  invocar: {
    label: 'Invocar (braços ao céu e golpe no chão)', period: 3,
    tremble: 0.006,
    keys: [
      [0, pose()],
      [0.35, pose({ aL: [-0.1, 0, -2.7], aR: [-0.1, 0, 2.7], fL: [-0.2, 0, 0], fR: [-0.2, 0, 0], hd: [-0.55, 0, 0], tor: [-0.15, 0, 0], bob: 0.03 })],
      [0.6, pose({ aL: [-0.05, 0, -2.9], aR: [-0.05, 0, 2.9], fL: [-0.1, 0, 0], fR: [-0.1, 0, 0], hd: [-0.6, 0, 0], tor: [-0.18, 0, 0], bob: 0.05 })],
      [0.7, pose(crouch(1.05, 0.15), { aL: [-0.75, 0, -0.1], aR: [-0.75, 0, 0.1], fL: [-0.1, 0, 0], fR: [-0.1, 0, 0], body: [0.35, 0, 0], tor: [0.5, 0, 0], hd: [0.35, 0, 0] })],
      [0.88, pose(crouch(1.05, 0.15), { aL: [-0.75, 0, -0.1], aR: [-0.75, 0, 0.1], fL: [-0.1, 0, 0], fR: [-0.1, 0, 0], body: [0.35, 0, 0], tor: [0.5, 0, 0], hd: [0.35, 0, 0] })],
      [1, pose()],
    ],
  },
  provocar: {
    label: 'Provocar (bater no peito)', period: 1.6,
    keys: [
      [0, pose()],
      [0.15, pose(crouch(0.2, 0.08), { aR: [-0.6, 0, -0.3], fR: [-2.3, 0, 0], tor: [-0.1, 0, 0], hd: [-0.3, 0, 0] })],
      [0.3, pose(crouch(0.2, 0.08), { aL: [-0.6, 0, 0.3], fL: [-2.3, 0, 0], aR: [0.3, 0, 0.3], fR: [-0.8, 0, 0], tor: [-0.15, 0, 0], hd: [-0.35, 0, 0] })],
      [0.45, pose(crouch(0.2, 0.08), { aR: [-0.6, 0, -0.3], fR: [-2.3, 0, 0], aL: [0.3, 0, -0.3], fL: [-0.8, 0, 0], tor: [-0.1, 0, 0], hd: [-0.3, 0, 0] })],
      [0.6, pose(crouch(0.2, 0.08), { aL: [-0.6, 0, 0.3], fL: [-2.3, 0, 0], aR: [0.3, 0, 0.3], fR: [-0.8, 0, 0], tor: [-0.15, 0, 0], hd: [-0.35, 0, 0] })],
      [0.78, pose({ aL: [0.1, 0, -0.9], aR: [0.1, 0, 0.9], fL: [-1.2, 0, 0], fR: [-1.2, 0, 0], tor: [-0.2, 0, 0], hd: [-0.45, 0, 0], bob: 0.02 })],
      [1, pose()],
    ],
  },
  acenar: {
    label: 'Acenar', period: 2,
    keys: [
      [0, pose()],
      [0.15, pose({ aR: [-0.2, 0, 2.5], fR: [-0.4, 0, 0], hd: [0, 0.15, 0.05] })],
      [0.3, pose({ aR: [-0.2, 0, 2.6], fR: [-1.1, 0, 0], hd: [0, 0.15, 0.05] })],
      [0.45, pose({ aR: [-0.2, 0, 2.5], fR: [-0.3, 0, 0], hd: [0, 0.15, 0.05] })],
      [0.6, pose({ aR: [-0.2, 0, 2.6], fR: [-1.1, 0, 0], hd: [0, 0.15, 0.05] })],
      [0.75, pose({ aR: [-0.2, 0, 2.5], fR: [-0.4, 0, 0], hd: [0, 0.15, 0.05] })],
      [1, pose()],
    ],
  },
  reverencia: {
    label: 'Reverência', period: 2.4,
    keys: [
      [0, pose()],
      [0.15, pose({ aR: [-0.9, 0, -0.3], fR: [-1.7, 0, 0], aL: [0.15, 0, -0.1] })],
      [0.4, pose({ aR: [-0.9, 0, -0.3], fR: [-1.7, 0, 0], aL: [0.4, 0, -0.1], tor: [0.85, 0, 0], hd: [0.3, 0, 0], body: [0.05, 0, 0] })],
      [0.65, pose({ aR: [-0.9, 0, -0.3], fR: [-1.7, 0, 0], aL: [0.4, 0, -0.1], tor: [0.85, 0, 0], hd: [0.3, 0, 0], body: [0.05, 0, 0] })],
      [0.85, pose({ aR: [-0.9, 0, -0.3], fR: [-1.7, 0, 0], aL: [0.15, 0, -0.1] })],
      [1, pose()],
    ],
  },
  ofegante: {
    label: 'Ofegante (cansado)', period: 1.5,
    keys: (() => {
      const tired = (k) => pose(crouch(0.45, 0.1), { aL: [-0.75, 0, 0.1], aR: [-0.75, 0, -0.1], fL: [-0.25, 0, 0], fR: [-0.25, 0, 0], body: [0.2, 0, 0], tor: [0.55 + 0.08 * k, 0, 0], hd: [-0.2 - 0.12 * k, 0, 0] });
      return [[0, tired(0)], [0.45, tired(1)], [1, tired(0)]];
    })(),
  },
  girar: {
    label: 'Girar', period: 1, linearSpin: true,
    keys: [
      [0, pose({ aL: [0, 0, -1.45], aR: [0, 0, 1.45], fL: [0, 0, -0.1], fR: [0, 0, 0.1], spin: 0 })],
      [1, pose({ aL: [0, 0, -1.45], aR: [0, 0, 1.45], fL: [0, 0, -0.1], fR: [0, 0, 0.1], spin: Math.PI * 2 })],
    ],
  },
};

export const ANIMATIONS = Object.entries(CLIPS).map(([id, c]) => [id, c.label]);
export const ANIMATION_IDS = Object.keys(CLIPS);

const smooth = x => x * x * (3 - 2 * x);
const lerp = (a, b, k) => a + (b - a) * k;

export function cyclePeriod(id, duration) {
  const clip = CLIPS[id] || CLIPS.parado;
  const reps = Math.max(1, Math.round(duration / clip.period));
  return duration / reps;
}

// Pose do clipe no instante t (segundos) de um efeito com a duração dada.
export function sampleAnimation(id, t, duration, out = {}) {
  const clip = CLIPS[id] || CLIPS.parado;
  const period = cyclePeriod(id, duration);
  const ph = ((t % period) + period) % period / period;
  const keys = clip.keys;
  let i = 0;
  while (i < keys.length - 2 && ph > keys[i + 1][0]) i++;
  const [p0, A] = keys[i], [p1, B] = keys[i + 1];
  const raw = p1 > p0 ? Math.min(1, Math.max(0, (ph - p0) / (p1 - p0))) : 0;
  const k = smooth(raw);
  for (const key of Object.keys(BASE_POSE)) {
    const a = A[key], b = B[key];
    if (Array.isArray(a)) out[key] = [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
    else out[key] = lerp(a, b, key === 'spin' && clip.linearSpin ? raw : k);
  }
  if (clip.tremble) {
    const tr = clip.tremble * Math.sin(t * 47) * Math.sin(t * 13.3) * Math.sin(Math.PI * ph); // zera na emenda
    out.body = [out.body[0] + tr, out.body[1], out.body[2] + tr * 0.6];
  }
  return out;
}
