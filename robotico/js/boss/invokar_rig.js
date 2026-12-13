// Pose do Titã Invokar: corpo (altura, inclinação, empinar), coluna segmentada, pescoço/cabeça/mandíbula,
// cauda (contrapeso) e IK das quatro patas (dianteiras: ombro-cotovelo-punho + pata; traseiras digitígradas:
// quadril-joelho-jarrete + metatarso). Peças móveis: garras, placas dorsais, radiadores, escotilhas, pétalas.
import * as THREE from 'three';
import { V3, Q, clamp, basisQuat } from '../core/math.js';
import { twoBone, newIK, setWorldQuat } from '../mech/ik.js';
import { REST, FOOT, SIDES, TAIL_N } from './invokar_model.js';

const _v = Array.from({ length: 10 }, () => new V3());
const _q = new Q(), _q2 = new Q(), _qy = new Q();
const UP = new V3(0, 1, 0), XA = new V3(1, 0, 0);
export const LEGS = ['FL', 'FR', 'HL', 'HR'];
// vetores de repouso (corpo) por pata
const PAW_V = {}, META_V = {}, LEN = {}, RPOLE = {}, B0 = {};
for (const [n] of SIDES) {
  const S = REST['upper_' + n], E = REST['fore_' + n], W = REST['paw_' + n], F = FOOT['F' + n];
  PAW_V['F' + n] = W.clone().sub(F);                          // pé -> punho
  LEN['F' + n] = [S.distanceTo(E), E.distanceTo(W)];
  RPOLE['F' + n] = restPole(S, E, W);
  B0['F' + n] = [E.clone().sub(S).normalize(), W.clone().sub(E).normalize()];
  const Hp = REST['thigh_' + n], K = REST['shin_' + n], A = REST['meta_' + n], FH = FOOT['H' + n];
  META_V['H' + n] = A.clone().sub(FH);                        // pé -> jarrete
  LEN['H' + n] = [Hp.distanceTo(K), K.distanceTo(A)];
  RPOLE['H' + n] = restPole(Hp, K, A);
  B0['H' + n] = [K.clone().sub(Hp).normalize(), A.clone().sub(K).normalize(), FH.clone().sub(A).normalize()];
}
function restPole(A, M, T) { const n = T.clone().sub(A).normalize(); const m = M.clone().sub(A); return m.addScaledVector(n, -m.dot(n)).normalize(); }
export const LEG_BONES = { FL: ['upper_L', 'fore_L', 'paw_L'], FR: ['upper_R', 'fore_R', 'paw_R'], HL: ['thigh_L', 'shin_L', 'meta_L'], HR: ['thigh_R', 'shin_R', 'meta_R'] };
export const FOOT_REST = { FL: FOOT.FL, FR: FOOT.FR, HL: FOOT.HL, HR: FOOT.HR };

export function newPose() {
  return {
    pos: new V3(), yaw: 0,
    h: 0, pitch: 0, roll: 0, shiftZ: 0, rear: 0, flex: 0, bend: 0, twist: 0,
    neckYaw: 0, neckPitch: 0, raise: 0, headPitch: 0, jaw: 0,
    tail: Array.from({ length: TAIL_N }, () => ({ x: 0, y: 0 })),
    feet: Object.fromEntries(LEGS.map((k) => [k, new V3()])), pawPitch: { FL: 0, FR: 0, HL: 0, HR: 0 },
    claws: 0, clawLeg: { FL: 0, FR: 0, HL: 0, HR: 0 }, plates: 0, radiators: 0, hatches: 0, petals: 0,
    core: 1, coreSpin: 0, eyes: 1, glow: 1,
  };
}

export class InvokarRig {
  constructor(B) {
    this.B = B; this.bones = B.bones; this.A = B.A;
    this.ik = Object.fromEntries(LEGS.map((k) => [k, newIK()]));
    this.reach = { FL: 1, FR: 1, HL: 1, HR: 1 };
    for (const g of B.A.radiators) g.userData.base = g.position.clone();
    this.pose = newPose();
    for (const k of LEGS) this.pose.feet[k].copy(FOOT_REST[k]);
  }
  // aplica a pose completa (chamado no tick, para hitboxes, e no render, com raiz interpolada)
  apply(P) {
    const b = this.bones, A = this.A;
    b.root.position.copy(P.pos); b.root.rotation.set(0, P.yaw, 0);
    // corpo: empinar gira em torno dos quadris; altura/inclinação/rolagem
    b.hips.position.set(REST.hips.x, REST.hips.y + P.h, REST.hips.z + P.shiftZ);
    b.hips.rotation.set(P.pitch - P.rear, P.bend * 0.2, P.roll, 'YXZ');
    b.spine1.rotation.set(P.flex * 0.35, P.bend * 0.25, P.twist * 0.3, 'YXZ');
    b.spine2.rotation.set(P.flex * 0.35, P.bend * 0.3, P.twist * 0.3, 'YXZ');
    b.chest.rotation.set(P.flex * 0.3 + P.rear * 0.25, P.bend * 0.25, P.twist * 0.4, 'YXZ');
    b.neck1.rotation.set(P.neckPitch * 0.35 - P.raise * 0.45, P.neckYaw * 0.35, 0, 'YXZ');
    b.neck2.rotation.set(P.neckPitch * 0.35 - P.raise * 0.35, P.neckYaw * 0.35, 0, 'YXZ');
    b.head.rotation.set(P.headPitch + P.neckPitch * 0.3 + P.raise * 0.35, P.neckYaw * 0.3, 0, 'YXZ');
    b.jaw.rotation.x = clamp(P.jaw, 0, 1) * 0.62;
    for (let i = 0; i < TAIL_N; i++) b['tail' + i].rotation.set(P.tail[i].x, P.tail[i].y, 0, 'YXZ');
    // peças móveis
    for (const h of A.petals) h.rotation.x = -P.petals * 1.25;
    for (const g of A.plates) g.rotation.x = P.plates * 0.72;
    for (const g of A.radiators) g.position.x = g.userData.base.x + g.userData.s * 0.42 * P.radiators;
    for (const g of A.hatches) g.rotation.z = -g.userData.s * P.hatches * 1.9;
    for (const k of LEGS) { const c = clamp(P.claws + P.clawLeg[k], -0.4, 1.2); for (const g of A.claws[k]) g.rotation.x = c * 0.55; }
    b.root.updateMatrixWorld(true);
    // patas
    _qy.setFromAxisAngle(UP, P.yaw);
    for (const k of LEGS) this._leg(k, P);
  }
  _leg(k, P) {
    const b = this.bones, [n1, n2, n3] = LEG_BONES[k], front = k[0] === 'F';
    const F = P.feet[k], ik = this.ik[k];
    const root = b[n1].getWorldPosition(_v[0]);
    // ponto intermediário (punho/jarrete) a partir do pé, no referencial de guinada do corpo
    const off = _v[1].copy(front ? PAW_V[k] : META_V[k]);
    const pp = P.pawPitch[k] || 0;
    if (pp) off.applyAxisAngle(XA, pp);
    off.applyQuaternion(_qy);
    const T = _v[2].copy(F).add(off);
    // polo: polo de repouso girado pelo corpo (quadris/peito), cotovelo para trás, joelho para frente
    const pole = _v[3].copy(RPOLE[k]).applyQuaternion(b.hips.getWorldQuaternion(_q2));
    const [l1, l2] = LEN[k];
    twoBone(root, T, l1, l2, pole, ik, 0.35);
    this.reach[k] = ik.reach;
    const [b0a, b0b] = B0[k];
    setWorldQuat(b[n1], basisQuat(b0a, RPOLE[k], ik.d1, ik.pole, _q));
    setWorldQuat(b[n2], basisQuat(b0b, RPOLE[k], ik.d2, ik.pole, _q));
    b[n2].updateMatrixWorld(true);
    if (front) {
      // pata: alinhada à guinada; inclinação quando erguida
      _q.copy(_qy).multiply(_q2.setFromAxisAngle(XA, pp));
      setWorldQuat(b[n3], _q);
    } else {
      const end = b[n3].getWorldPosition(_v[4]);
      const dir = _v[5].subVectors(F, end); if (dir.lengthSq() < 1e-6) dir.set(0, -1, 0);
      setWorldQuat(b[n3], basisQuat(B0[k][2], XA, dir.normalize(), _v[6].copy(XA).applyQuaternion(_qy), _q));
    }
    b[n3].updateMatrixWorld(true);
  }
  boneWorld(name, out) { return this.bones[name].getWorldPosition(out); }
  // pose de demonstração para o visualizador
  debugPose(name, t) {
    const P = this.pose;
    P.pos.set(0, 0, 0); P.yaw = 0;
    for (const k of LEGS) P.feet[k].copy(FOOT_REST[k]);
    P.h = Math.sin(t * 1.4) * 0.05; P.neckPitch = Math.sin(t * 0.7) * 0.05;
    for (let i = 0; i < TAIL_N; i++) { P.tail[i].y = Math.sin(t * 0.9 - i * 0.45) * 0.05; P.tail[i].x = 0; }
    P.core = 1; P.coreSpin = t;
    const all = name === 'open';
    P.petals = all || name === 'core' ? 1 : 0; P.plates = all ? 1 : 0; P.radiators = all ? 1 : 0; P.hatches = all ? 1 : 0;
    P.jaw = name === 'roar' ? 1 : 0; P.raise = name === 'roar' ? 0.7 : 0;
    P.rear = name === 'rear' ? 0.42 : 0;
    if (name === 'rear') { for (const k of ['FL', 'FR']) P.feet[k].set(FOOT_REST[k].x, 2.6, FOOT_REST[k].z - 0.6); P.pawPitch.FL = P.pawPitch.FR = 0.6; P.h = -0.3; }
    else P.pawPitch.FL = P.pawPitch.FR = 0;
    if (name === 'claw') { P.feet.FL.set(3.4, 2.4, 4.6); P.pawPitch.FL = 1.1; P.clawLeg.FL = 0.6; P.roll = -0.06; P.bend = 0.2; } else { P.clawLeg.FL = 0; P.roll = 0; P.bend = 0; }
    if (name === 'walk') { const ph = t * 1.6; for (const [i, k] of LEGS.entries()) { const o = [0.25, 0.75, 0, 0.5][i]; const c = (ph + o) % 1; const sw = c < 0.3 ? c / 0.3 : 0; P.feet[k].copy(FOOT_REST[k]); P.feet[k].z += (sw > 0 ? -0.9 + sw * 1.8 : 0.9 - (c - 0.3) / 0.7 * 1.8); P.feet[k].y = sw > 0 ? Math.sin(sw * Math.PI) * 0.8 : 0; } }
    this.apply(P);
    const A = this.A, glow = 0.6 + 0.4 * Math.sin(t * 3);
    A.coreSphere.material.emissiveIntensity = 4 + glow * 3; A.coreLight.intensity = 30 * glow; A.coreRings[0].rotation.z = t * 1.3; A.coreRings[1].rotation.z = -t * 0.9;
  }
}
