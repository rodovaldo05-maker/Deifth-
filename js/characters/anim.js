// Animações procedurais "assadas" em AnimationClips (quatérnios por osso a 30 qps), compatíveis com
// AnimationMixer e exportáveis em glTF. Ciclos de locomoção calculados por fase (passada, trote,
// galope) e golpes/reações por poses-chave interpoladas com suavização + camadas de tremor e respiração.
import * as THREE from 'three';
import { gauss, adiff, smooth, lerp, clamp } from './kit.js';

const _e = new THREE.Euler(), _q = new THREE.Quaternion();
export const TAU = Math.PI * 2;
const SIDES = [[1, 'L'], [-1, 'R']];

export class Pose {
  constructor() { this.r = {}; this.p = {}; }
  rot(b, x = 0, y = 0, z = 0) { const a = this.r[b] || (this.r[b] = [0, 0, 0]); a[0] += x; a[1] += y; a[2] += z; return this; }
  pos(b, x = 0, y = 0, z = 0) { const a = this.p[b] || (this.p[b] = [0, 0, 0]); a[0] += x; a[1] += y; a[2] += z; return this; }
}

/** fn(t, pose) → clip. loop: ciclo fechado (último quadro = primeiro) */
export function bake(name, dur, rest, fn, { fps = 30, loop = true } = {}) {
  const N = Math.max(2, Math.round(dur * fps));
  const times = [], frames = [];
  for (let i = 0; i <= N; i++) { const t = (i / N) * dur; times.push(t); const P = new Pose(); fn(loop && i === N ? 0 : t, P); frames.push(P); }
  const rb = new Set(), pb = new Set();
  for (const f of frames) { Object.keys(f.r).forEach((k) => rb.add(k)); Object.keys(f.p).forEach((k) => pb.add(k)); }
  const tracks = [];
  for (const b of rb) {
    if (!rest.has(b)) continue;
    const v = [];
    for (const f of frames) { const a = f.r[b] || [0, 0, 0]; _q.setFromEuler(_e.set(a[0], a[1], a[2], 'YXZ')); v.push(_q.x, _q.y, _q.z, _q.w); }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, v));
  }
  for (const b of pb) {
    if (!rest.has(b)) continue;
    const r0 = rest.get(b), v = [];
    for (const f of frames) { const a = f.p[b] || [0, 0, 0]; v.push(r0.x + a[0], r0.y + a[1], r0.z + a[2]); }
    tracks.push(new THREE.VectorKeyframeTrack(`${b}.position`, times, v));
  }
  const clip = new THREE.AnimationClip(name, dur, tracks);
  clip.userData = { loop };
  return clip;
}

/**
 * Poses-chave: K = [[t, {osso: [x,y,z], '@osso': [dx,dy,dz]}], ...] com interpolação suave.
 * Ossos ausentes numa chave valem zero (pose de repouso).
 */
export function keyed(P, t, K, ease = (x) => x * x * (3 - 2 * x)) {
  let i = 0;
  while (i < K.length - 2 && t >= K[i + 1][0]) i++;
  const [t0, a] = K[i], [t1, b] = K[Math.min(i + 1, K.length - 1)];
  const w = t1 > t0 ? ease(clamp((t - t0) / (t1 - t0), 0, 1)) : 0;
  const names = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const n of names) {
    const va = a[n] || [0, 0, 0], vb = b[n] || [0, 0, 0];
    const x = lerp(va[0], vb[0], w), y = lerp(va[1], vb[1], w), z = lerp(va[2], vb[2], w);
    if (n[0] === '@') P.pos(n.slice(1), x, y, z); else P.rot(n, x, y, z);
  }
}
/** mescla vários objetos de pose (somando) */
export const mix = (...objs) => { const o = {}; for (const x of objs) for (const [k, v] of Object.entries(x)) { const a = o[k] || (o[k] = [0, 0, 0]); a[0] += v[0]; a[1] += v[1]; a[2] += v[2]; } return o; };
/** envelope 0→1→0 em [a, b] com rampas r */
export const env = (t, a, b, r = 0.15) => smooth(a, a + r, t) * (1 - smooth(b - r, b, t));

// =============================================================================================
// BÍPEDE
const FING = ['index', 'middle', 'ring', 'pinky'];
/** mão: k=1 punho fechado, k=0 aberta; claw curva só as pontas (garras) */
function hand(P, S, s, k = 1, claw = 0) {
  for (let i = 0; i < 4; i++) {
    const sp = (i - 1.5) * 0.06 * (1 - k);
    P.rot(`${FING[i]}1_${S}`, sp, 0, -s * (1.4 * k + 0.25 * claw));
    P.rot(`${FING[i]}2_${S}`, 0, 0, -s * (1.55 * k + 0.5 * claw));
    P.rot(`${FING[i]}3_${S}`, 0, 0, -s * (1.1 * k + 0.7 * claw));
  }
  P.rot(`thumb1_${S}`, 0.55 * k, -s * 0.2 * k, -s * 0.35 * k);
  P.rot(`thumb2_${S}`, 0.55 * k + 0.2 * claw, 0, 0);
  P.rot(`thumb3_${S}`, 0.5 * k + 0.3 * claw, 0, 0);
}
const arms = (ux, uz, fx, uy = 0) => Object.fromEntries(SIDES.flatMap(([s, S]) => [[`upperArm_${S}`, [ux, uy * s, s * uz]], [`foreArm_${S}`, [fx, 0, 0]]]));
const arm = (S, s, ux, uz, fx, uy = 0, fz = 0) => ({ [`upperArm_${S}`]: [ux, uy, s * uz], [`foreArm_${S}`]: [fx, 0, s * fz] });
/** pernas flexionadas mantendo o pé plano: dobra (rad) → coxa, canela, pé; desce o quadril */
const crouch = (k, spread = 0) => {
  const o = { '@hips': [0, -0.44 * (1 - Math.cos(k)) * 1.9, 0] };
  for (const [s, S] of SIDES) { o[`thigh_${S}`] = [-k, 0, s * spread]; o[`shin_${S}`] = [2 * k, 0, 0]; o[`foot_${S}`] = [-k, 0, -s * spread]; }
  return o;
};
const IDLE_ARMS = mix(arms(0, 0.07, -0.18));

function bipedBase(P, t, hyb, amt = 1) {
  // camada de vida: respiração, coque balançando, cauda e aura (híbrida)
  const b = Math.sin(t * 1.6);
  P.rot('chest', -0.02 * b * amt, 0, 0); P.rot('spine', 0.012 * b * amt, 0, 0);
  P.rot('hair1', 0.06 * Math.sin(t * 2.1 + 1), 0.04 * Math.sin(t * 1.3), 0.05 * Math.sin(t * 1.7));
  P.rot('hair2', 0.08 * Math.sin(t * 2.1 + 0.3), 0, 0.06 * Math.sin(t * 1.9));
  if (hyb) {
    for (let i = 1; i <= 6; i++) P.rot('tail' + i, 0.05 * Math.sin(t * 2.2 - i * 0.6), 0.1 * Math.sin(t * 1.7 - i * 0.55), 0.06 * Math.sin(t * 1.3 - i * 0.5));
    P.rot('aura', 0.06 * Math.sin(t * 2.6), 0.05 * Math.sin(t * 1.9), 0.05 * Math.sin(t * 2.3));
  }
}

function gait(P, ph, o) {
  for (const [s, S] of SIDES) {
    const p = ph + (s > 0 ? 0 : Math.PI);
    const sw = Math.sin(p), c = Math.cos(p);
    const thigh = -o.A * sw - o.bias;
    const knee = o.kneeBase + o.knee * Math.max(0, c) ** 1.3 + o.kneeLand * gauss(adiff(p, Math.PI * 0.62), 0, 0.5);
    P.rot(`thigh_${S}`, thigh, -s * 0.04, s * o.out);
    P.rot(`shin_${S}`, knee, 0, 0);
    P.rot(`foot_${S}`, -(thigh + knee) * 0.92 + o.drop * Math.max(0, c) - 0.25 * o.push * gauss(adiff(p, 1.5 * Math.PI + 0.25), 0, 0.45), 0, 0);
    P.rot(`toe_${S}`, -0.5 * o.push * gauss(adiff(p, 1.5 * Math.PI + 0.3), 0, 0.45), 0, 0);
    // braço oposto à perna
    const ax = s * o.armA * Math.sin(ph);
    P.rot(`upperArm_${S}`, ax - o.armF, s * 0.05, s * o.armOut);
    P.rot(`foreArm_${S}`, -o.elbow - o.elbowSwing * Math.max(0, -ax), 0, 0);
    P.rot(`clavicle_${S}`, 0, -s * 0.06 * Math.sin(ph) * (o.armA / 0.4), 0);
  }
  P.pos('hips', -0.028 * Math.cos(ph) * o.sway, o.bobBase + o.bob * Math.cos(2 * ph), 0);
  P.rot('hips', o.lean * 0.5, -0.13 * Math.sin(ph) * o.twist, 0.045 * Math.cos(ph) * o.sway);
  P.rot('spine', o.lean * 0.5, 0.06 * Math.sin(ph) * o.twist, -0.02 * Math.cos(ph));
  P.rot('chest', o.lean * 0.3, 0.09 * Math.sin(ph) * o.twist, -0.02 * Math.cos(ph));
  P.rot('neck', -o.lean * 0.4, -0.06 * Math.sin(ph) * o.twist, 0);
  P.rot('head', -o.lean * 0.5 + 0.03 * Math.cos(2 * ph), -0.05 * Math.sin(ph) * o.twist, 0.02 * Math.cos(ph));
}

export function bipedClips(rest, form) {
  const hyb = form === 'hibrido';
  const fists = (P, k = 1) => { for (const [s, S] of SIDES) hyb ? hand(P, S, s, 0.4 * k, 1) : hand(P, S, s, k, 0); };
  const clips = [];
  clips.push(bake('idle', 4, rest, (t, P) => {
    const ph = (t / 4) * TAU, b = Math.sin(2 * ph);
    bipedBase(P, t, hyb);
    keyed(P, 0, [[0, mix(IDLE_ARMS, crouch(0.07))]]);
    P.pos('hips', 0.008 * Math.sin(ph), -0.004 * b, 0); P.rot('hips', 0, 0.03 * Math.sin(ph), 0.018 * Math.sin(ph));
    P.rot('spine', 0.02 * b, -0.02 * Math.sin(ph), -0.012 * Math.sin(ph));
    P.rot('chest', -0.03 * b, 0.02 * Math.sin(ph + 0.5), 0);
    P.rot('head', 0.03 * Math.sin(ph + 1), 0.13 * Math.sin(ph) + 0.05 * Math.sin(3 * ph), 0.025 * Math.sin(ph * 2));
    for (const [s, S] of SIDES) {
      P.rot(`clavicle_${S}`, 0, 0, s * 0.035 * b);
      P.rot(`upperArm_${S}`, 0.04 * Math.sin(ph + s), 0, s * 0.02 * b);
      P.rot(`foreArm_${S}`, -0.04 * b, 0, 0);
    }
    if (hyb) { P.rot('jaw', 0.06 + 0.04 * Math.max(0, Math.sin(ph * 2 + 2)), 0, 0); for (const [s, S] of SIDES) hand(P, S, s, 0.35 + 0.12 * Math.sin(ph * 2 + s), 1); } else fists(P);
  }));
  clips.push(bake('walk', 1.1, rest, (t, P) => {
    const ph = (t / 1.1) * TAU;
    bipedBase(P, t * 1.3, hyb, 0.5);
    gait(P, ph, { A: 0.42, bias: 0.02, knee: 0.95, kneeBase: 0.08, kneeLand: 0.12, drop: 0.25, push: 0.6, out: 0.02, armA: 0.38, armF: 0.05, armOut: 0.1, elbow: 0.28, elbowSwing: 0.5, sway: 1, bob: 0.018, bobBase: -0.015, lean: 0.04, twist: 1 });
    fists(P);
  }));
  clips.push(bake('run', 0.66, rest, (t, P) => {
    const ph = (t / 0.66) * TAU;
    bipedBase(P, t * 2, hyb, 0.3);
    gait(P, ph, { A: 0.78, bias: 0.18, knee: 1.75, kneeBase: 0.3, kneeLand: 0.25, drop: 0.35, push: 1, out: 0.03, armA: 0.62, armF: 0.2, armOut: 0.14, elbow: 1.35, elbowSwing: 0.2, sway: 0.6, bob: -0.038, bobBase: -0.05, lean: 0.22, twist: 1.25 });
    fists(P);
  }));
  const G = mix(crouch(0.2, 0.05), arm('L', 1, -0.6, -0.12, -1.95), arm('R', -1, -0.45, -0.1, -2.05), { spine: [0.08, 0, 0], chest: [0.04, -0.12, 0], head: [-0.06, 0.12, 0] });
  const N = mix(IDLE_ARMS, crouch(0.07));
  if (!hyb) {
    clips.push(bake('attack', 2.0, rest, (t, P) => {
      bipedBase(P, t, hyb, 0.4);
      keyed(P, t, [
        [0, N], [0.18, G],
        [0.3, mix(G, arm('L', 1, -0.95, 0.05, 1.85), { chest: [0, -0.32, 0], spine: [0, -0.12, 0], '@hips': [0, 0, 0.03] })],
        [0.48, G],
        [0.66, mix(G, arm('R', -1, -1.05, 0.05, 1.95), { chest: [0, 0.48, 0], spine: [0, 0.18, 0], hips: [0, 0.18, 0], '@hips': [0, 0, 0.05], thigh_R: [0.1, 0, 0], foot_R: [-0.1, 0, 0] })],
        [0.86, G],
        [1.04, mix(G, crouch(0.35), arm('L', 1, 0.35, 0.15, 0.3), { chest: [0.15, 0.2, 0], spine: [0.1, 0, 0] })],
        [1.2, mix(G, arm('L', 1, -0.6, 0.1, 0.15), { chest: [-0.2, -0.4, 0.05], spine: [-0.1, -0.15, 0], head: [-0.15, -0.1, 0], '@hips': [0, 0.06, 0.03] })],
        [1.55, G], [2.0, N],
      ]);
      fists(P);
    }, { loop: false }));
  } else {
    clips.push(bake('attack', 2.0, rest, (t, P) => {
      bipedBase(P, t, hyb, 0.4);
      keyed(P, t, [
        [0, N], [0.22, mix(G, arm('R', -1, -2.25, 0.55, -1.1), { chest: [0, -0.35, 0], spine: [-0.08, -0.1, 0] })],
        [0.4, mix(G, arm('R', -1, -0.7, -0.5, -0.25, -0.3), { chest: [0.15, 0.48, 0], spine: [0.1, 0.2, 0], '@hips': [0, -0.04, 0.05] })],
        [0.66, mix(G, arm('L', 1, -2.25, 0.55, -1.1), { chest: [0, 0.35, 0], spine: [-0.08, 0.1, 0] })],
        [0.84, mix(G, arm('L', 1, -0.7, -0.5, -0.25, 0.3), { chest: [0.15, -0.48, 0], spine: [0.1, -0.2, 0], '@hips': [0, -0.04, 0.05] })],
        [1.12, mix(crouch(0.1), arms(-2.65, 0.3, -0.6), { spine: [-0.2, 0, 0], chest: [-0.15, 0, 0], head: [-0.2, 0, 0], jaw: [0.45, 0, 0], aura: [0.4, 0, 0] })],
        [1.32, mix(crouch(0.55, 0.08), arms(-0.55, -0.08, -0.2), { spine: [0.42, 0, 0], chest: [0.25, 0, 0], head: [-0.3, 0, 0], jaw: [0.5, 0, 0], '@hips': [0, 0, 0.08], aura: [-0.5, 0, 0] })],
        [1.55, mix(crouch(0.5, 0.08), arms(-0.5, -0.08, -0.25), { spine: [0.38, 0, 0], chest: [0.22, 0, 0], head: [-0.25, 0, 0], jaw: [0.2, 0, 0], '@hips': [0, 0, 0.08] })],
        [2.0, N],
      ]);
      for (const [s, S] of SIDES) hand(P, S, s, 0.25, 1.2);
    }, { loop: false }));
  }
  clips.push(bake('slam', 2.0, rest, (t, P) => {
    bipedBase(P, t, hyb, 0.3);
    const shake = env(t, 0.8, 1.15, 0.05) * 0.03 * Math.sin(t * 70);
    keyed(P, t, [
      [0, N],
      [0.38, mix(crouch(0.38), arms(-2.75, 0.22, -0.95), { spine: [-0.15, 0, 0], chest: [-0.18, 0, 0], head: [-0.15, 0, 0], aura: [0.35, 0, 0] })],
      [0.58, mix(arms(-2.9, 0.18, -0.7), { '@hips': [0, 0.14, 0.04], thigh_L: [-0.55, 0, 0.05], thigh_R: [-0.3, 0, -0.05], shin_L: [1.0, 0, 0], shin_R: [0.7, 0, 0], foot_L: [-0.3, 0, 0], foot_R: [-0.25, 0, 0], spine: [-0.1, 0, 0] })],
      [0.8, mix(crouch(0.82, 0.12), arms(-0.95, 0.1, -0.15), { spine: [0.45, 0, 0], chest: [0.3, 0, 0], head: [-0.3, 0, 0], '@hips': [0, 0, 0.1], jaw: [0.3, 0, 0], aura: [-0.55, 0, 0] })],
      [1.2, mix(crouch(0.78, 0.12), arms(-0.9, 0.12, -0.2), { spine: [0.42, 0, 0], chest: [0.28, 0, 0], head: [-0.32, 0, 0], '@hips': [0, 0, 0.1], jaw: [0.15, 0, 0], aura: [-0.5, 0, 0] })],
      [1.65, mix(crouch(0.25), IDLE_ARMS, { spine: [0.1, 0, 0] })], [2.0, N],
    ]);
    P.rot('chest', shake, shake, 0); P.rot('head', shake, 0, shake);
    fists(P);
  }, { loop: false }));
  clips.push(bake('hit', 0.75, rest, (t, P) => {
    bipedBase(P, t, hyb, 0.3);
    keyed(P, t, [
      [0, N],
      [0.1, mix(crouch(0.15), arms(0.25, 0.35, -0.6), { '@hips': [0, 0, -0.07], spine: [-0.22, 0.1, 0], chest: [-0.25, 0.15, 0.06], neck: [-0.15, 0, 0], head: [-0.35, 0.3, 0.12], jaw: [0.3, 0, 0], aura: [0.4, 0, 0] })],
      [0.3, mix(crouch(0.18), arms(-0.1, 0.15, -0.5), { '@hips': [0, 0, -0.04], spine: [0.1, 0.05, 0], chest: [0.08, 0.05, 0], head: [0.1, 0.1, 0] })],
      [0.75, N],
    ], (x) => 1 - (1 - x) ** 3);
    fists(P);
  }, { loop: false }));
  clips.push(bake('roar', 2.4, rest, (t, P) => {
    bipedBase(P, t, hyb, 0.3);
    const sh = env(t, 0.7, 1.95, 0.1) * 0.018 * Math.sin(t * 55);
    const out = mix(crouch(0.18, 0.06), arms(-0.3, 0.95, -1.15, -0.3), { clavicle_L: [0, 0, 0.18], clavicle_R: [0, 0, -0.18], spine: [-0.18, 0, 0], chest: [-0.28, 0, 0], neck: [-0.18, 0, 0], head: [-0.38, 0, 0], jaw: [hyb ? 0.62 : 0.38, 0, 0], aura: [0.55, 0, 0] });
    keyed(P, t, [
      [0, N],
      [0.42, mix(crouch(0.3), arms(-0.35, -0.05, -1.35), { spine: [0.28, 0, 0], chest: [0.18, 0, 0], head: [0.25, 0, 0] })],
      [0.72, out], [1.9, out], [2.4, N],
    ]);
    P.rot('chest', sh, 0, sh); P.rot('head', sh, sh, 0);
    for (const [s, S] of SIDES) hand(P, S, s, lerp(hyb ? 0.4 : 1, 0.25, env(t, 0.5, 2.1, 0.2)), hyb ? 1.2 : 1 * env(t, 0.5, 2.1, 0.2));
  }, { loop: false }));
  clips.push(bake('flex', 2.6, rest, (t, P) => {
    bipedBase(P, t, hyb, 0.5);
    const tr = env(t, 0.5, 2.0, 0.1) * 0.012 * Math.sin(t * 48);
    const F = mix(crouch(0.12, 0.08), arm('L', 1, -0.15, 1.38, 0, 0, 1.65), arm('R', -1, -0.15, 1.38, 0, 0, 1.65), { chest: [-0.12, 0, 0], head: [-0.08, 0, 0], jaw: [hyb ? 0.25 : 0.05, 0, 0] });
    keyed(P, t, [[0, N], [0.5, F], [2.0, F], [2.6, N]]);
    P.rot('upperArm_L', 0, 0, tr); P.rot('upperArm_R', 0, 0, -tr); P.rot('chest', 0, tr, 0);
    fists(P);
  }, { loop: false }));
  clips.push(bake('death', 2.8, rest, (t, P) => {
    bipedBase(P, t, hyb, 1 - smooth(0.5, 1.5, t));
    const kneel = { '@hips': [0, -0.47, 0.04], thigh_L: [-0.12, 0, 0.06], thigh_R: [-0.12, 0, -0.06], shin_L: [1.7, 0, 0], shin_R: [1.7, 0, 0], foot_L: [-0.35, 0, 0], foot_R: [-0.35, 0, 0], toe_L: [-0.6, 0, 0], toe_R: [-0.6, 0, 0] };
    keyed(P, t, [
      [0, N],
      [0.25, mix(crouch(0.1), arms(0.2, 0.4, -0.5), { spine: [-0.3, 0, 0], chest: [-0.22, 0, 0], head: [-0.45, 0.1, 0], jaw: [0.35, 0, 0], '@hips': [0, 0, -0.06] })],
      [0.85, mix(kneel, arms(-0.25, 0.12, -0.3), { spine: [0.25, 0, 0], chest: [0.15, 0, 0], head: [0.45, 0, 0], jaw: [0.2, 0, 0] })],
      [1.15, mix(kneel, arms(-0.3, 0.15, -0.3), { spine: [0.3, 0, 0], chest: [0.18, 0, 0], head: [0.5, 0, 0], jaw: [0.2, 0, 0] })],
      [1.6, mix(kneel, arms(-2.2, 0.7, -0.4), { root: [1.38, 0, 0], '@root': [0, 0.14, 0], spine: [0.05, 0, 0], head: [-0.2, 0.9, 0] })],
      [1.75, mix(kneel, arms(-2.3, 0.75, -0.3), { root: [1.32, 0, 0], '@root': [0, 0.17, 0], head: [-0.2, 0.95, 0] })],
      [2.2, mix(arms(-2.4, 0.8, -0.2), { root: [1.42, 0, 0], '@root': [0, 0.16, 0], '@hips': [0, -0.04, 0], thigh_L: [0.05, 0, 0.12], thigh_R: [0.1, 0, -0.1], shin_L: [0.4, 0, 0], shin_R: [0.25, 0, 0], foot_L: [0.6, 0, 0], foot_R: [0.6, 0, 0], head: [-0.25, 1.0, 0], jaw: [0.15, 0, 0] })],
      [2.8, mix(arms(-2.4, 0.8, -0.2), { root: [1.42, 0, 0], '@root': [0, 0.16, 0], '@hips': [0, -0.04, 0], thigh_L: [0.05, 0, 0.12], thigh_R: [0.1, 0, -0.1], shin_L: [0.4, 0, 0], shin_R: [0.25, 0, 0], foot_L: [0.6, 0, 0], foot_R: [0.6, 0, 0], head: [-0.25, 1.0, 0], jaw: [0.15, 0, 0] })],
    ]);
    for (const [s, S] of SIDES) hand(P, S, s, lerp(hyb ? 0.4 : 1, 0.3, smooth(0.8, 1.8, t)), hyb ? 1 : 0);
  }, { loop: false }));
  if (!hyb) {
    clips.push(bake('transform', 2.4, rest, (t, P) => {
      bipedBase(P, t, false, 0.4);
      const sh = smooth(0.2, 1.4, t) * (1 - smooth(1.9, 2.4, t)) * 0.035 * Math.sin(t * 62);
      const clutch = mix(crouch(0.32), arms(-0.65, -0.22, -2.05), { spine: [0.45, 0, 0], chest: [0.3, 0, 0], neck: [0.2, 0, 0], head: [0.25, 0, 0], jaw: [0.15, 0, 0] });
      const erupt = mix(crouch(0.15, 0.08), arms(-0.15, 1.1, -0.6, -0.2), { clavicle_L: [0, 0, 0.2], clavicle_R: [0, 0, -0.2], spine: [-0.25, 0, 0], chest: [-0.35, 0, 0], neck: [-0.2, 0, 0], head: [-0.5, 0, 0], jaw: [0.5, 0, 0] });
      keyed(P, t, [[0, N], [0.35, clutch], [1.05, mix(clutch, { spine: [0.08, 0, 0], head: [0.1, 0, 0] })], [1.45, erupt], [2.4, erupt]]);
      P.rot('spine', sh, sh, 0); P.rot('chest', sh, 0, sh); P.rot('head', sh * 1.5, sh, 0);
      for (const [s, S] of SIDES) hand(P, S, s, t < 1.3 ? 1 : 0.15, t < 1.3 ? 0 : 1.2);
    }, { loop: false }));
  }
  return clips;
}

// =============================================================================================
// QUADRÚPEDE
const LEGS = [['f', 1, 'L'], ['f', -1, 'R'], ['h', 1, 'L'], ['h', -1, 'R']];
/** ângulo de balanço e elevação de uma pata na fase p∈[0,1) com fator de apoio duty */
function legCycle(p, duty) {
  p = ((p % 1) + 1) % 1;
  if (p < duty) { const s = p / duty; return { a: 1 - 2 * s, lift: 0 }; }
  const s = (p - duty) / (1 - duty);
  return { a: -1 + 2 * (s * s * (3 - 2 * s)), lift: Math.sin(Math.PI * s) };
}
function beastLeg(P, type, S, a, lift, A, liftK = 1) {
  if (type === 'f') {
    const up = -a * A + lift * 0.25 * liftK, lo = -lift * 0.45 * liftK;
    P.rot(`fUpper_${S}`, up, 0, 0); P.rot(`fLower_${S}`, lo, 0, 0);
    P.rot(`fWrist_${S}`, -(up + lo) * 0.85 + lift * 1.35 * liftK, 0, 0);
    P.rot(`fPaw_${S}`, lift * 0.35 * liftK - 0.15 * Math.max(0, -a) * (1 - lift), 0, 0);
  } else {
    const th = -a * A - lift * 0.15 * liftK, sh = lift * 0.85 * liftK;
    P.rot(`hThigh_${S}`, th, 0, 0); P.rot(`hShin_${S}`, sh, 0, 0);
    P.rot(`hHock_${S}`, -lift * 1.0 * liftK + 0.12 * Math.max(0, -a), 0, 0);
    P.rot(`hPaw_${S}`, -(th + sh) * 0.6 + lift * 0.6 * liftK - 0.2 * Math.max(0, -a) * (1 - lift), 0, 0);
  }
}
function beastLife(P, t, amt = 1) {
  const b = Math.sin(t * 1.5);
  P.rot('chest', 0.015 * b * amt, 0, 0);
  for (let i = 1; i <= 3; i++) P.rot('tail' + i, 0.06 * Math.sin(t * 2.4 - i * 0.7), 0.16 * Math.sin(t * 1.9 - i * 0.6), 0);
  P.rot('earL', 0.1 * Math.sin(t * 1.1), 0, 0.08 * Math.sin(t * 2.3)); P.rot('earR', 0.1 * Math.sin(t * 1.2 + 1), 0, -0.08 * Math.sin(t * 2.1));
  for (let i = 1; i <= 4; i++) P.rot('mane' + i, 0.05 * Math.sin(t * 3.1 - i * 0.8), 0.06 * Math.sin(t * 2.3 - i), 0.04 * Math.sin(t * 2.7 - i * 0.5));
}
const neckPose = (n1, n2, n3, h, yaw = 0) => ({ neck1: [n1, yaw * 0.3, 0], neck2: [n2, yaw * 0.3, 0], neck3: [n3, yaw * 0.3, 0], head: [h, yaw * 0.2, 0] });

export function beastClips(rest) {
  const clips = [];
  clips.push(bake('idle', 4, rest, (t, P) => {
    const ph = (t / 4) * TAU, b = Math.sin(2 * ph);
    beastLife(P, t);
    P.pos('hips', 0, -0.008 + 0.006 * b, 0); P.pos('chest', 0, 0.006 * b, 0);
    P.rot('spine1', -0.012 * b, 0.02 * Math.sin(ph), 0); P.rot('spine2', 0.015 * b, 0, 0);
    keyed(P, 0, [[0, neckPose(0, 0, 0, 0)]]);
    P.rot('neck1', 0.03 * b, 0.05 * Math.sin(ph), 0); P.rot('neck2', -0.02 * b, 0.07 * Math.sin(ph), 0);
    P.rot('head', 0.05 * Math.sin(ph + 1), 0.18 * Math.sin(ph) + 0.06 * Math.sin(3 * ph), 0.05 * Math.sin(2 * ph));
    P.rot('jaw', 0.06 + 0.05 * Math.max(0, Math.sin(ph * 2 + 1)), 0, 0);
    for (const [ty, s, S] of LEGS) beastLeg(P, ty, S, 0, 0, 0);
  }));
  const loco = (name, dur, phases, duty, A, liftK, bodyBob, spineFlex, neckK) => bake(name, dur, rest, (t, P) => {
    const ph = t / dur;
    beastLife(P, t * 1.5, 0.5);
    const off = { fL: phases[0], fR: phases[1], hL: phases[2], hR: phases[3] };
    for (const [ty, s, S] of LEGS) { const c = legCycle(ph + off[ty + S], duty); beastLeg(P, ty, S, c.a, c.lift, A[ty], liftK); }
    const w = TAU * ph;
    P.pos('hips', 0, -0.01 + bodyBob * Math.cos(2 * w + 0.6), 0);
    P.pos('chest', 0, bodyBob * Math.cos(2 * w), 0);
    P.rot('hips', spineFlex * Math.sin(w), 0.05 * Math.sin(w), 0.03 * Math.sin(w));
    P.rot('spine1', -spineFlex * 0.6 * Math.sin(w), -0.03 * Math.sin(w), 0);
    P.rot('spine2', -spineFlex * 0.5 * Math.sin(w), -0.03 * Math.sin(w), 0);
    P.rot('chest', spineFlex * 0.4 * Math.sin(w + 0.4), 0.03 * Math.sin(w), -0.03 * Math.sin(w));
    P.rot('neck1', neckK * 0.08 * Math.cos(2 * w), 0, 0);
    P.rot('neck2', -neckK * 0.05 * Math.cos(2 * w + 0.5), 0, 0);
    P.rot('head', 0.08 * neckK + neckK * 0.06 * Math.cos(2 * w + 1), 0.04 * Math.sin(w), 0);
    P.rot('jaw', 0.1 + 0.04 * Math.sin(2 * w), 0, 0);
    for (let i = 1; i <= 3; i++) P.rot('tail' + i, 0.1 * Math.sin(2 * w - i * 0.8) * neckK, 0.15 * Math.sin(w - i * 0.6), 0);
  });
  clips.push(loco('walk', 1.3, [0.25, 0.75, 0, 0.5], 0.68, { f: 0.36, h: 0.32 }, 1, 0.012, 0.03, 1));
  clips.push(loco('run', 0.55, [0.55, 0.65, 0.0, 0.1], 0.4, { f: 0.7, h: 0.62 }, 1.25, 0.045, 0.16, 1.6));
  const NB = Object.fromEntries([['neck1', [0, 0, 0]]]);
  const brace = { fUpper_L: [-0.2, 0, 0], fUpper_R: [-0.2, 0, 0], fWrist_L: [0.2, 0, 0], fWrist_R: [0.2, 0, 0], hThigh_L: [0.12, 0, 0], hThigh_R: [0.12, 0, 0], hPaw_L: [-0.1, 0, 0], hPaw_R: [-0.1, 0, 0] };
  clips.push(bake('attack', 1.6, rest, (t, P) => {
    beastLife(P, t, 0.4);
    keyed(P, t, [
      [0, NB],
      [0.35, mix(neckPose(-0.25, -0.2, -0.1, -0.25), { jaw: [0.15, 0, 0], '@hips': [0, -0.05, -0.04], '@chest': [0, -0.03, -0.06], hThigh_L: [0.2, 0, 0], hThigh_R: [0.2, 0, 0], hShin_L: [0.25, 0, 0], hShin_R: [0.25, 0, 0], hHock_L: [-0.3, 0, 0], hHock_R: [-0.3, 0, 0] })],
      [0.52, mix(neckPose(0.5, 0.35, 0.1, 0.15), brace, { jaw: [0.85, 0, 0], '@hips': [0, -0.02, 0.1], '@chest': [0, -0.08, 0.12] })],
      [0.62, mix(neckPose(0.55, 0.4, 0.12, 0.2), brace, { jaw: [0.0, 0, 0], '@hips': [0, -0.02, 0.1], '@chest': [0, -0.08, 0.12] })],
      [0.8, mix(neckPose(0.4, 0.3, 0.05, 0.1, 0.5), brace, { jaw: [0.02, 0, 0], '@chest': [0, -0.06, 0.1] })],
      [0.95, mix(neckPose(0.4, 0.3, 0.05, 0.1, -0.5), brace, { jaw: [0.02, 0, 0], '@chest': [0, -0.06, 0.1] })],
      [1.6, NB],
    ]);
  }, { loop: false }));
  clips.push(bake('pounce', 2.2, rest, (t, P) => {
    beastLife(P, t, 0.3);
    const rear = { hips: [-0.62, 0, 0], '@hips': [0, 0.12, -0.05], spine1: [-0.08, 0, 0], hThigh_L: [0.75, 0, 0.05], hThigh_R: [0.75, 0, -0.05], hShin_L: [0.35, 0, 0], hShin_R: [0.35, 0, 0], hHock_L: [-0.55, 0, 0], hHock_R: [-0.55, 0, 0], hPaw_L: [0.05, 0, 0], hPaw_R: [0.05, 0, 0] };
    keyed(P, t, [
      [0, NB],
      [0.45, mix(rear, neckPose(-0.25, -0.15, 0.1, 0.3), { fUpper_L: [-1.4, 0, 0.1], fLower_L: [-0.6, 0, 0], fWrist_L: [1.0, 0, 0], fUpper_R: [-1.1, 0, -0.1], fLower_R: [-0.4, 0, 0], fWrist_R: [1.2, 0, 0], jaw: [0.6, 0, 0] })],
      [0.75, mix(rear, neckPose(-0.3, -0.2, 0.1, 0.3), { fUpper_L: [-2.0, 0, 0.25], fLower_L: [-0.2, 0, 0], fWrist_L: [-0.3, 0, 0], fUpper_R: [-0.6, 0, -0.2], fLower_R: [-0.8, 0, 0], fWrist_R: [1.0, 0, 0], jaw: [0.75, 0, 0] })],
      [0.95, mix(rear, neckPose(-0.1, 0, 0.15, 0.25), { fUpper_L: [-0.3, 0, 0.1], fLower_L: [-0.3, 0, 0], fWrist_L: [0.6, 0, 0], fUpper_R: [-1.9, 0, -0.25], fLower_R: [-0.2, 0, 0], fWrist_R: [-0.3, 0, 0], jaw: [0.5, 0, 0] })],
      [1.3, mix(neckPose(0.3, 0.25, 0.1, 0.1), brace, { '@hips': [0, -0.02, 0.06], '@chest': [0, -0.1, 0.1], jaw: [0.4, 0, 0], fUpper_L: [-0.35, 0, 0], fUpper_R: [-0.35, 0, 0] })],
      [1.5, mix(neckPose(0.2, 0.15, 0.05, 0.05), brace, { '@chest': [0, -0.06, 0.06], jaw: [0.2, 0, 0] })],
      [2.2, NB],
    ]);
  }, { loop: false }));
  clips.push(bake('roar', 2.6, rest, (t, P) => {
    beastLife(P, t, 0.3);
    const sh = env(t, 0.75, 2.05, 0.1) * 0.02 * Math.sin(t * 50);
    const R = mix(neckPose(-0.35, -0.3, -0.25, -0.35), { jaw: [0.95, 0, 0], '@chest': [0, 0.04, -0.04], spine2: [-0.06, 0, 0], earL: [-0.4, 0, 0], earR: [-0.4, 0, 0], fUpper_L: [-0.1, 0, 0.05], fUpper_R: [-0.1, 0, -0.05] });
    keyed(P, t, [
      [0, NB],
      [0.45, mix(neckPose(0.25, 0.2, 0.15, 0.25), { jaw: [0.1, 0, 0], '@chest': [0, -0.05, 0], earL: [0.3, 0, 0], earR: [0.3, 0, 0], fUpper_L: [-0.6, 0, 0], fLower_L: [-0.3, 0, 0], fWrist_L: [0.9, 0, 0] })],
      [0.75, mix(R, { fUpper_L: [0.05, 0, 0], fWrist_L: [-0.05, 0, 0] })], [2.0, R], [2.6, NB],
    ]);
    P.rot('neck3', sh, sh, 0); P.rot('head', sh, 0, sh);
  }, { loop: false }));
  clips.push(bake('hit', 0.8, rest, (t, P) => {
    beastLife(P, t, 0.3);
    keyed(P, t, [
      [0, NB],
      [0.12, mix(neckPose(-0.3, -0.2, 0.1, -0.2, -0.6), { jaw: [0.5, 0, 0], '@chest': [0, -0.03, -0.06], '@hips': [0, -0.02, -0.05], spine2: [0, 0.12, 0.08], chest: [0, 0.1, 0.06] })],
      [0.35, mix(neckPose(0.1, 0.05, 0.05, 0.1, 0.2), { jaw: [0.15, 0, 0] })],
      [0.8, NB],
    ], (x) => 1 - (1 - x) ** 3);
  }, { loop: false }));
  clips.push(bake('death', 3.0, rest, (t, P) => {
    beastLife(P, t, 1 - smooth(0.4, 1.4, t));
    const down = {
      root: [0, 0, 1.45], '@root': [0.62, 0.27, 0],
      fUpper_L: [-0.3, 0, -0.1], fLower_L: [-0.2, 0, 0], fWrist_L: [0.6, 0, 0], fUpper_R: [-0.45, 0, 0.15], fLower_R: [-0.3, 0, 0], fWrist_R: [0.8, 0, 0],
      hThigh_L: [-0.3, 0, -0.1], hShin_L: [0.4, 0, 0], hHock_L: [-0.3, 0, 0], hThigh_R: [-0.5, 0, 0.15], hShin_R: [0.6, 0, 0], hHock_R: [-0.4, 0, 0],
      ...neckPose(0.2, 0.25, 0.3, 0.2, -0.3), jaw: [0.45, 0, 0], tail1: [0.3, 0, 0],
    };
    keyed(P, t, [
      [0, NB],
      [0.3, mix(neckPose(-0.3, -0.25, -0.1, -0.3), { jaw: [0.8, 0, 0], '@chest': [0, 0.03, -0.03] })],
      [0.9, mix(neckPose(0.35, 0.3, 0.2, 0.3), { jaw: [0.3, 0, 0], '@chest': [0, -0.25, 0], '@hips': [0, -0.12, 0], fUpper_L: [-0.5, 0, 0.1], fLower_L: [0.3, 0, 0], fWrist_L: [1.3, 0, 0], fUpper_R: [-0.5, 0, -0.1], fLower_R: [0.3, 0, 0], fWrist_R: [1.3, 0, 0], hShin_L: [0.4, 0, 0], hShin_R: [0.4, 0, 0], hHock_L: [-0.4, 0, 0], hHock_R: [-0.4, 0, 0] })],
      [1.5, mix(down, { root: [0, 0, 1.52], '@root': [0.64, 0.24, 0] })],
      [1.7, mix(down, { root: [0, 0, 1.42] })], [1.9, down], [3.0, mix(down, { jaw: [0.35, 0, 0] })],
    ]);
  }, { loop: false }));
  return clips;
}

export const CLIP_LABELS = { idle: 'Parado', walk: 'Andar', run: 'Correr', attack: 'Ataque', slam: 'Golpe pesado', hit: 'Dano', roar: 'Rugido', flex: 'Pose de força', death: 'Morte', transform: 'Transformação', pounce: 'Bote' };

// auxiliares reaproveitados pelas coreografias de combate (js/combat)
export { SIDES, FING, hand, arms, arm, crouch, IDLE_ARMS, bipedBase, gait, LEGS, legCycle, beastLeg, beastLife, neckPose };
