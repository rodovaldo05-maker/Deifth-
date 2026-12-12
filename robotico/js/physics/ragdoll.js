// Ragdoll ativo por partículas (Verlet) com restrições de distância do esqueleto rígido, colisão com o
// cenário e "motores" que puxam para uma pose-alvo protetora (rigidez reduz com dano/energia).
// Colapso total (rigidez zero) apenas no desligamento.
import * as THREE from 'three';
import { V3, Q, clamp, basisQuat } from '../core/math.js';
import { GRAVITY } from './world.js';

export const RD = { pelvis: 0, chest: 1, head: 2, lSh: 3, lEl: 4, lHa: 5, rSh: 6, rEl: 7, rHa: 8, lHip: 9, lKn: 10, lFt: 11, rHip: 12, rKn: 13, rFt: 14, lToe: 15, rToe: 16 };
const N = 17;
// mapeamento partícula -> osso cuja posição de mundo inicializa a partícula
const SRC = ['pelvis', 'chest', 'head', 'upperArm_L', 'foreArm_L', 'hand_L', 'upperArm_R', 'foreArm_R', 'hand_R', 'thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R', 'toe_L', 'toe_R'];

const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _q = new Q(), _q2 = new Q();
const B_DOWN = new V3(0, -1, 0), B_UP = new V3(0, 1, 0), P_FWD = new V3(0, 0, 1), P_BACK = new V3(0, 0, -1), P_LEFT = new V3(1, 0, 0);

export class Ragdoll {
  constructor(rig, world) {
    this.rig = rig; this.world = world;
    this.p = Array.from({ length: N }, () => new V3());
    this.prev = Array.from({ length: N }, () => new V3());
    this.target = Array.from({ length: N }, () => new V3());
    this.local = Array.from({ length: N }, () => new V3()); // pose-alvo no referencial do tronco
    const s = rig.scale;
    const bulk = rig.ch.bulk;
    this.r = [0.2 * bulk.torso, 0.26 * bulk.torso, 0.17, 0.13 * bulk.shoulder, 0.09 * bulk.upperArm, 0.09 * bulk.foreArm, 0.13 * bulk.shoulder, 0.09 * bulk.upperArm, 0.09 * bulk.foreArm, 0.12 * bulk.thigh, 0.1 * bulk.shin, 0.1 * bulk.foot, 0.12 * bulk.thigh, 0.1 * bulk.shin, 0.1 * bulk.foot, 0.07 * bulk.foot, 0.07 * bulk.foot].map((v) => v * s);
    this.cons = [];
    this.minCons = [];
    this.active = false; this.stiff = 0.5; this.settleT = 0; this.time = 0;
    this.contacts = new Array(N).fill(null);
    this.groundTime = 0;
  }
  _jointPos(name, out) { return this.rig.bones[name].getWorldPosition(out); }
  start(vel, impulses = [], stiffness = 0.5) {
    const rig = this.rig;
    rig.root.updateMatrixWorld(true);
    for (let i = 0; i < N; i++) {
      this._jointPos(SRC[i], this.p[i]);
      if (i === RD.lToe || i === RD.rToe) { // ponta do pé
        const foot = rig.bones[i === RD.lToe ? 'toe_L' : 'toe_R'];
        foot.localToWorld(this.p[i].set(0, -0.02, rig.dims.foot * 0.35));
      }
      if (i === RD.chest) { const n = rig.bones.neck; n.getWorldPosition(this.p[i]); }
      if (i === RD.head) { rig.bones.head.localToWorld(this.p[i].set(0, rig.dims.head * 0.45, 0)); }
      this.prev[i].copy(this.p[i]).addScaledVector(vel, -1 / 60);
    }
    for (const im of impulses) this.applyImpulse(im.point, im.dv, im.radius || 0.8);
    // restrições: comprimento atual (já é o comprimento rígido dos ossos)
    const L = (a, b) => this.cons.push([a, b, this.p[a].distanceTo(this.p[b])]);
    this.cons.length = 0; this.minCons.length = 0;
    const R = RD;
    [[R.pelvis, R.chest], [R.chest, R.head], [R.chest, R.lSh], [R.chest, R.rSh], [R.lSh, R.rSh], [R.pelvis, R.lHip], [R.pelvis, R.rHip], [R.lHip, R.rHip],
     [R.lSh, R.lHip], [R.rSh, R.rHip], [R.lSh, R.rHip], [R.rSh, R.lHip], [R.head, R.lSh], [R.head, R.rSh], [R.pelvis, R.lSh], [R.pelvis, R.rSh],
     [R.lSh, R.lEl], [R.lEl, R.lHa], [R.rSh, R.rEl], [R.rEl, R.rHa], [R.lHip, R.lKn], [R.lKn, R.lFt], [R.rHip, R.rKn], [R.rKn, R.rFt],
     [R.lFt, R.lToe], [R.rFt, R.rToe], [R.lKn, R.lToe], [R.rKn, R.rToe]].forEach(([a, b]) => L(a, b));
    const M = (a, b, f) => this.minCons.push([a, b, this.p[a].distanceTo(this.p[b]) * f]);
    // limites articulares aproximados (cotovelo/joelho não dobram além do limite)
    M(R.lSh, R.lHa, 0.0); this.minCons[this.minCons.length - 1][2] = (this.cons[16][2] + this.cons[17][2]) * 0.32;
    M(R.rSh, R.rHa, 0.0); this.minCons[this.minCons.length - 1][2] = (this.cons[18][2] + this.cons[19][2]) * 0.32;
    M(R.lHip, R.lFt, 0.0); this.minCons[this.minCons.length - 1][2] = (this.cons[20][2] + this.cons[21][2]) * 0.38;
    M(R.rHip, R.rFt, 0.0); this.minCons[this.minCons.length - 1][2] = (this.cons[22][2] + this.cons[23][2]) * 0.38;
    this.minCons.push([R.lHa, R.chest, 0.28 * rig.scale], [R.rHa, R.chest, 0.28 * rig.scale], [R.lKn, R.rKn, 0.18 * rig.scale], [R.lFt, R.rFt, 0.16 * rig.scale], [R.lHa, R.pelvis, 0.22 * rig.scale], [R.rHa, R.pelvis, 0.22 * rig.scale]);
    // pose-alvo protetora: a pose atual, levemente encolhida, no referencial do tronco
    this._frame(_a, _b, _c, _d);
    for (let i = 0; i < N; i++) this._toFrame(this.p[i], this.local[i]);
    // encolhe braços para proteger o tronco/sensores
    for (const i of [R.lHa, R.rHa, R.lEl, R.rEl]) this.local[i].lerp(new V3(this.local[i].x * 0.6, this.local[i].y * 0.7 + 0.15, this.local[i].z + 0.25), 0.5);
    this.stiff = stiffness; this.active = true; this.settleT = 0; this.time = 0; this.groundTime = 0;
  }
  applyImpulse(point, dv, radius = 0.8) {
    for (let i = 0; i < N; i++) {
      const d = this.p[i].distanceTo(point);
      const w = clamp(1 - d / (radius * 2.5), 0.25, 1);
      this.prev[i].addScaledVector(dv, -w / 60);
    }
  }
  // Referencial do tronco: origem na pelve, Y = coluna, X = esquerda
  _frame(o, x, y, z) {
    o.copy(this.p[RD.pelvis]);
    y.subVectors(this.p[RD.chest], this.p[RD.pelvis]).normalize();
    x.subVectors(this.p[RD.lHip], this.p[RD.rHip]);
    x.x += this.p[RD.lSh].x - this.p[RD.rSh].x; x.y += this.p[RD.lSh].y - this.p[RD.rSh].y; x.z += this.p[RD.lSh].z - this.p[RD.rSh].z;
    x.addScaledVector(y, -x.dot(y)).normalize();
    z.crossVectors(x, y).normalize();
    this._fo = this._fo || new V3(); this._fx = this._fx || new V3(); this._fy = this._fy || new V3(); this._fz = this._fz || new V3();
    this._fo.copy(o); this._fx.copy(x); this._fy.copy(y); this._fz.copy(z);
  }
  _toFrame(p, out) { const d = _c.subVectors(p, this._fo); return out.set(d.dot(this._fx), d.dot(this._fy), d.dot(this._fz)); }
  _fromFrame(l, out) { return out.copy(this._fo).addScaledVector(this._fx, l.x).addScaledVector(this._fy, l.y).addScaledVector(this._fz, l.z); }

  step(dt) {
    if (!this.active) return;
    this.time += dt;
    const damp = 0.992;
    let speed = 0;
    for (let i = 0; i < N; i++) {
      const p = this.p[i], pr = this.prev[i];
      const vx = (p.x - pr.x) * damp, vy = (p.y - pr.y) * damp, vz = (p.z - pr.z) * damp;
      pr.copy(p);
      p.x += vx; p.y += vy - GRAVITY * dt * dt; p.z += vz;
      speed += Math.sqrt(vx * vx + vy * vy + vz * vz) / dt;
    }
    speed /= N;
    // motores ativos: puxam para a pose-alvo no referencial atual do tronco
    if (this.stiff > 0) {
      this._frame(_a, _b, _c, _d);
      const k = clamp(this.stiff, 0, 1) * 0.06;
      for (let i = 1; i < N; i++) { this._fromFrame(this.local[i], this.target[i]); this.p[i].lerp(this.target[i], k); }
    }
    for (let it = 0; it < 8; it++) {
      for (const [a, b, len] of this.cons) solveDist(this.p[a], this.p[b], len, 1);
      for (const [a, b, len] of this.minCons) { const d = this.p[a].distanceTo(this.p[b]); if (d < len) solveDist(this.p[a], this.p[b], len, 1); }
      if (it % 2 === 1) this._collide();
    }
    this._collide(true);
    if (speed < 0.35) this.settleT += dt; else this.settleT = Math.max(0, this.settleT - dt * 2);
    this.speed = speed;
  }
  _collide(friction) {
    let grounded = 0;
    for (let i = 0; i < N; i++) {
      const p = this.p[i];
      const res = this.world.pushOutSphere(p, this.r[i], { ignore: (c) => c.tag === 'actor' });
      this.contacts[i] = res.contacts.length ? res.contacts[0] : null;
      if (res.ground) grounded++;
      if (friction && res.contacts.length) {
        // atrito: remove parte da velocidade tangencial
        const pr = this.prev[i];
        const v = _a.subVectors(p, pr);
        const n = res.contacts[0].normal;
        const vn = v.dot(n);
        const vt = _b.copy(v).addScaledVector(n, -vn);
        const mu = res.contacts[0].collider.material.friction;
        vt.multiplyScalar(1 - clamp(mu * 0.6, 0, 0.95));
        if (vn < 0) v.copy(vt); else v.copy(vt).addScaledVector(n, vn * 0.2);
        pr.subVectors(p, v);
      }
    }
    this.grounded = grounded;
  }
  // Classificação da postura caída para escolher a recuperação contextual
  classify() {
    this._frame(_a, _b, _c, _d);
    const fwd = this._fz, up = this._fy;
    if (Math.abs(up.y) > 0.7) return up.y > 0 ? 'sentado' : 'invertido';
    if (fwd.y > 0.5) return 'costas';
    if (fwd.y < -0.5) return 'brucos';
    return 'lado';
  }
  // Aplica as partículas ao esqueleto (ossos rígidos; comprimentos preservados pelas restrições)
  applyToRig() {
    const rig = this.rig, P = this.p, b = rig.bones;
    const wq = {};
    const pelvisUp = _a.subVectors(P[RD.chest], P[RD.pelvis]);
    const pelvisLeft = _b.subVectors(P[RD.lHip], P[RD.rHip]);
    wq.pelvis = basisQuat(B_UP, P_LEFT, pelvisUp, pelvisLeft, new Q());
    const chestUp = new V3().subVectors(P[RD.head], P[RD.chest]).lerp(pelvisUp.clone().normalize(), 0.5);
    const chestLeft = new V3().subVectors(P[RD.lSh], P[RD.rSh]);
    wq.chest = basisQuat(B_UP, P_LEFT, chestUp, chestLeft, new Q());
    wq.spine1 = wq.pelvis.clone().slerp(wq.chest, 0.33);
    wq.spine2 = wq.pelvis.clone().slerp(wq.chest, 0.66);
    wq.neck = basisQuat(B_UP, P_LEFT, new V3().subVectors(P[RD.head], P[RD.chest]), chestLeft, new Q());
    wq.head = wq.neck.clone();
    const limb = (s, e, h, fallbackPole) => {
      const ax1 = new V3().subVectors(P[e], P[s]), ax2 = new V3().subVectors(P[h], P[e]);
      const mid = new V3().addVectors(P[s], P[h]).multiplyScalar(0.5);
      const pole = new V3().subVectors(P[e], mid);
      if (pole.lengthSq() < 1e-5) pole.copy(fallbackPole);
      return [pole, ax1, ax2];
    };
    const fwd = new V3().crossVectors(pelvisLeft, pelvisUp).normalize();
    const back = fwd.clone().negate();
    for (const side of ['L', 'R']) {
      const sh = side === 'L' ? RD.lSh : RD.rSh, el = side === 'L' ? RD.lEl : RD.rEl, ha = side === 'L' ? RD.lHa : RD.rHa;
      const [pole, a1, a2] = limb(sh, el, ha, back);
      wq['upperArm_' + side] = basisQuat(B_DOWN, P_BACK, a1, pole, new Q());
      wq['foreArm_' + side] = basisQuat(B_DOWN, P_BACK, a2, pole, new Q());
      wq['hand_' + side] = wq['foreArm_' + side].clone();
      const hp = side === 'L' ? RD.lHip : RD.rHip, kn = side === 'L' ? RD.lKn : RD.rKn, ft = side === 'L' ? RD.lFt : RD.rFt, to = side === 'L' ? RD.lToe : RD.rToe;
      const [pole2, b1, b2] = limb(hp, kn, ft, fwd);
      wq['thigh_' + side] = basisQuat(B_DOWN, P_FWD, b1, pole2, new Q());
      wq['shin_' + side] = basisQuat(B_DOWN, P_FWD, b2, pole2, new Q());
      const toeDir = new V3().subVectors(P[to], P[ft]);
      const footUp = b2.clone().negate();
      wq['foot_' + side] = basisQuat(P_FWD, B_UP, toeDir, footUp, new Q());
      wq['toe_' + side] = wq['foot_' + side].clone();
    }
    // raiz: posição sob a pelve, mantém guinada
    const root = rig.root;
    root.position.set(P[RD.pelvis].x, P[RD.pelvis].y - rig.restPelvisY, P[RD.pelvis].z);
    root.updateMatrixWorld();
    const rootQ = root.quaternion;
    // pelve: posição/rotação local
    const pel = b.pelvis;
    pel.position.copy(P[RD.pelvis]).sub(root.position).applyQuaternion(_q.copy(rootQ).invert());
    pel.quaternion.copy(_q).multiply(wq.pelvis);
    pel.updateMatrixWorld();
    const order = ['spine1', 'spine2', 'chest', 'neck', 'head', 'clavicle_L', 'upperArm_L', 'foreArm_L', 'hand_L', 'clavicle_R', 'upperArm_R', 'foreArm_R', 'hand_R', 'thigh_L', 'shin_L', 'foot_L', 'toe_L', 'thigh_R', 'shin_R', 'foot_R', 'toe_R'];
    for (const n of order) {
      const bone = b[n]; if (!bone) continue;
      let target = wq[n];
      if (!target) { // clavícula segue o tórax
        bone.quaternion.identity(); bone.updateMatrixWorld(); continue;
      }
      bone.parent.getWorldQuaternion(_q2);
      bone.quaternion.copy(_q2.invert().multiply(target));
      bone.updateMatrixWorld();
    }
  }
}
function solveDist(a, b, len, stiff) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
  const diff = (d - len) / d * 0.5 * stiff;
  a.x += dx * diff; a.y += dy * diff; a.z += dz * diff;
  b.x -= dx * diff; b.y -= dy * diff; b.z -= dz * diff;
}
