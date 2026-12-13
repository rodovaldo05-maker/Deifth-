// Ragdoll ativo por partículas (Verlet) com restrições de distância do esqueleto rígido, colisão com o
// cenário e "motores" que puxam para uma pose-alvo protetora (rigidez reduz com dano/energia).
// Colapso total (rigidez zero) apenas no desligamento.
import * as THREE from 'three';
import { V3, Q, clamp, basisQuat } from '../core/math.js';
import { GRAVITY } from './world.js';
import { closestSegSeg } from '../mech/selfcollide.js';

export const RD = { pelvis: 0, chest: 1, head: 2, lSh: 3, lEl: 4, lHa: 5, rSh: 6, rEl: 7, rHa: 8, lHip: 9, lKn: 10, lFt: 11, rHip: 12, rKn: 13, rFt: 14, lToe: 15, rToe: 16 };
const N = 17;
// mapeamento partícula -> osso cuja posição de mundo inicializa a partícula
// segmentos com volume (cápsulas) para autocolisão: [partícula A, partícula B, segmento do corpo, grupo]
const R_ = RD;
const SEGS = [
  [R_.pelvis, R_.chest, 'spine1', 'T'], [R_.lSh, R_.rSh, 'chest', 'T'], [R_.lHip, R_.rHip, 'pelvis', 'T'], [R_.chest, R_.head, 'head', 'T'],
  [R_.lSh, R_.lEl, 'upperArm_L'], [R_.lEl, R_.lHa, 'foreArm_L'], [R_.rSh, R_.rEl, 'upperArm_R'], [R_.rEl, R_.rHa, 'foreArm_R'],
  [R_.lHip, R_.lKn, 'thigh_L'], [R_.lKn, R_.lFt, 'shin_L'], [R_.lFt, R_.lToe, 'foot_L'],
  [R_.rHip, R_.rKn, 'thigh_R'], [R_.rKn, R_.rFt, 'shin_R'], [R_.rFt, R_.rToe, 'foot_R'],
];
const SEG_PAIRS = [];
for (let i = 0; i < SEGS.length; i++) for (let j = i + 1; j < SEGS.length; j++) {
  const A = SEGS[i], B = SEGS[j];
  if (A[3] && B[3]) continue;                                       // tronco rígido entre si
  if (A[0] === B[0] || A[0] === B[1] || A[1] === B[0] || A[1] === B[1]) continue; // articulados
  SEG_PAIRS.push([i, j]);
}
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
    // autocolisão: raios das cápsulas ajustadas às peças (SelfCollider); sobreposição inicial é tolerada e
    // relaxada aos poucos (sem explosão quando a queda começa com membros já cruzados)
    const sc = rig.selfCol;
    this.segR = SEGS.map(([a, b, name]) => (sc ? sc.radiusOf(name, this.r[a]) * 0.9 : Math.min(this.r[a], this.r[b])));
    this.segAllow = SEG_PAIRS.map(([i, j]) => {
      const A = SEGS[i], B = SEGS[j], rr = this.segR[i] + this.segR[j];
      const d = Math.sqrt(closestSegSeg(this.p[A[0]], this.p[A[1]], this.p[B[0]], this.p[B[1]], _a, _b));
      return Math.min(rr, d * 0.98);
    });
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
      // atuadores internos não movem o centro de massa: a correção média é descontada de todas as partículas
      // (sem isso, com o corpo travado entre degraus, a puxada vira propulsão e o corpo "anda" sozinho)
      let mx = 0, my = 0, mz = 0;
      for (let i = 1; i < N; i++) {
        this._fromFrame(this.local[i], this.target[i]);
        const t = this.target[i], p = this.p[i], dx = (t.x - p.x) * k, dy = (t.y - p.y) * k, dz = (t.z - p.z) * k;
        p.x += dx; p.y += dy; p.z += dz; mx += dx; my += dy; mz += dz;
      }
      mx /= N; my /= N; mz /= N;
      for (let i = 0; i < N; i++) { const p = this.p[i]; p.x -= mx; p.y -= my; p.z -= mz; }
    }
    for (let it = 0; it < 8; it++) {
      for (const [a, b, len] of this.cons) solveDist(this.p[a], this.p[b], len, 1);
      for (const [a, b, len] of this.minCons) { const d = this.p[a].distanceTo(this.p[b]); if (d < len) solveDist(this.p[a], this.p[b], len, 1); }
      if (it % 2 === 0) this._selfCollide(dt);
      if (it % 2 === 1) this._collide();
    }
    this._collide(true);
    // perda de energia ao tombar: placas rígidas batendo no chão freiam o corpo inteiro, não só as partículas em contato
    // (sem isto o corpo rolava quase sem perder velocidade horizontal)
    let sup = 0; for (let i = 0; i < N; i++) { const c = this.contacts[i]; if (c && c.normal.y > 0.3) sup++; }
    this.supportN = sup;
    if (sup >= 2) {
      const k = Math.min(0.09, 0.013 * sup);
      for (let i = 0; i < N; i++) { const p = this.p[i], pr = this.prev[i]; pr.x += (p.x - pr.x) * k; pr.z += (p.z - pr.z) * k; }
    }
    if (speed < 0.35) this.settleT += dt; else this.settleT = Math.max(0, this.settleT - dt * 2);
    this.speed = speed;
  }
  // cápsula x cápsula entre segmentos não articulados (braço não atravessa tronco, pernas não se cruzam)
  _selfCollide(dt) {
    if (!this.segAllow) return;
    const off = this.rig.selfCol && this.rig.selfCol.enabled === false;
    const st = this._st || (this._st = { s: 0, t: 0 });
    let worst = 0;
    for (let k = 0; k < SEG_PAIRS.length; k++) {
      const [i, j] = SEG_PAIRS[k], A = SEGS[i], B = SEGS[j];
      const rr = this.segR[i] + this.segR[j];
      if (this.segAllow[k] < rr) this.segAllow[k] = Math.min(rr, this.segAllow[k] + dt * 0.12);
      const a0 = this.p[A[0]], a1 = this.p[A[1]], b0 = this.p[B[0]], b1 = this.p[B[1]];
      const d2 = closestSegSeg(a0, a1, b0, b1, _a, _b, st);
      const lim = this.segAllow[k];
      if (d2 < rr * rr) worst = Math.max(worst, rr - Math.sqrt(d2));
      if (off || d2 >= lim * lim) continue;
      const d = Math.sqrt(d2);
      const n = _c.subVectors(_a, _b); if (d > 1e-5) n.divideScalar(d); else n.set(0, 1, 0);
      const s = st.s, t = st.t, w0 = 1 - s, w1 = s, w2 = 1 - t, w3 = t;
      const lam = (lim - d) / Math.max(1e-6, w0 * w0 + w1 * w1 + w2 * w2 + w3 * w3);
      a0.addScaledVector(n, lam * w0); a1.addScaledVector(n, lam * w1);
      b0.addScaledVector(n, -lam * w2); b1.addScaledVector(n, -lam * w3);
    }
    this.selfPen = worst; // maior interpenetração entre cápsulas (antes desta correção)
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
