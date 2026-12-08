// Animações do manequim por poses-chave. A pose é função do tempo do efeito,
// então a simulação continua determinística (scrub e loop previsíveis).
// O ciclo é ajustado para caber um número inteiro de vezes na duração do
// efeito: a animação repete sem emenda quando o efeito volta ao início.
// Puro: sem Three.js (o manequim aplica a pose).

// Ângulos em radianos: [x, y, z]. Frente do corpo = +z.
// Braço: x negativo leva para frente; z positivo abre o braço direito.
export const BASE_POSE = {
  aL: [0.05, 0, -0.2], aR: [0.05, 0, 0.2],
  fL: [-0.35, 0, 0.05], fR: [-0.35, 0, -0.05],
  lL: [0, 0, -0.06], lR: [0, 0, 0.06],
  kL: [0, 0, 0.06], kR: [0, 0, -0.06],
  body: [0, 0, 0], bob: 0, spin: 0,
};

const pose = (...parts) => Object.assign({}, BASE_POSE, ...parts);

const GUARD = {
  aL: [-0.9, 0, -0.15], fL: [-1.7, 0, 0.1], aR: [-0.8, 0, 0.15], fR: [-1.8, 0, -0.1],
  lL: [-0.25, 0, -0.1], kL: [0.3, 0, 0.06], lR: [0.15, 0, 0.1], kR: [0.15, 0, -0.06],
};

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
