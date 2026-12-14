// Apoio das patas (IK de dois ossos sobre cinemática direta real do esqueleto) para as formas quadrúpedes.
// As coreografias pedem alvos por pseudo-ossos ik_fL/ik_fR/ik_hL/ik_hR = [Δz, Δy, inclinação] relativos à pata
// em repouso (espaço do osso root). A pose do tronco (quadril, coluna, peito) é aplicada primeiro; depois
// ombro/cotovelo (ou coxa/joelho) se dobram no plano da perna para alcançar o alvo, e punho e pata ficam
// na orientação de repouso girada pela inclinação: pata apoiada fica plana e não desliza.
import * as THREE from 'three';

const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);

export const QUAD_LEGS = {
  fL: ['fUpper_L', 'fLower_L', 'fWrist_L', 'fPaw_L'], fR: ['fUpper_R', 'fLower_R', 'fWrist_R', 'fPaw_R'],
  hL: ['hThigh_L', 'hShin_L', 'hHock_L', 'hPaw_L'], hR: ['hThigh_R', 'hShin_R', 'hHock_R', 'hPaw_R'],
};

/** cópia leve do esqueleto (ossos com as posições de repouso) para calcular a cinemática direta */
export function makePoseRig(skeleton, rest) {
  const bones = {}; let root = null;
  for (const b of skeleton.bones) { const n = new THREE.Bone(); n.name = b.name; n.position.copy(rest.get(b.name)); bones[b.name] = n; }
  for (const b of skeleton.bones) { const p = b.parent; if (p && p.isBone && bones[p.name]) bones[p.name].add(bones[b.name]); else if (!root) root = bones[b.name]; }
  const rig = { bones, root, rest, pawRest: {}, segRest: {} };
  root.updateMatrixWorld(true);
  for (const [k, ch] of Object.entries(QUAD_LEGS)) {
    if (!bones[ch[0]]) continue;
    const w = ch.map((n) => bones[n].getWorldPosition(new THREE.Vector3()));
    rig.pawRest[k] = w[3];
    rig.segRest[k] = w[3].clone().sub(w[2]);
  }
  return rig;
}

/** aplica a pose (rotações Euler YXZ e deslocamentos) ao esqueleto de cálculo */
function applyPose(rig, P) {
  for (const [name, b] of Object.entries(rig.bones)) {
    const r = P.r[name];
    if (r) b.quaternion.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')); else b.quaternion.identity();
    const p = P.p[name];
    b.position.copy(rig.rest.get(name)); if (p) b.position.add(_p.set(p[0], p[1], p[2]));
  }
  rig.root.updateMatrixWorld(true);
}

/** gira o osso b (no espaço do mundo) para que o vetor from (mundo) aponte para to */
function aim(b, from, to) {
  if (from.lengthSq() < 1e-10 || to.lengthSq() < 1e-10) return;
  _q.setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
  b.getWorldQuaternion(_q2);
  _q2.premultiply(_q);
  b.parent.getWorldQuaternion(_q3).invert();
  b.quaternion.copy(_q3.multiply(_q2));
  b.updateMatrixWorld(true);
}
/** fixa a orientação de mundo do osso */
function setWorldQuat(b, qw) { b.parent.getWorldQuaternion(_q3).invert(); b.quaternion.copy(_q3.multiply(qw)); b.updateMatrixWorld(true); }

/** resolve as pernas com alvo (pseudo-ossos ik_*) e grava as rotações locais de volta em P */
export function solveQuadLegs(P, rig) {
  const tg = {};
  for (const k of Object.keys(QUAD_LEGS)) { const v = P.r['ik_' + k]; if (v) { tg[k] = v; delete P.r['ik_' + k]; } }
  if (!Object.keys(tg).length) return;
  applyPose(rig, P);
  const rootM = rig.bones.root ? rig.bones.root.matrixWorld : rig.root.matrixWorld;
  for (const [k, v] of Object.entries(tg)) {
    const ch = QUAD_LEGS[k].map((n) => rig.bones[n]); if (!ch[0]) continue;
    const [b0, b1, b2, b3] = ch;
    const tilt = v[2] || 0;
    // alvo da pata e do punho (segmento punho→pata na direção de repouso, girado pela inclinação)
    const T = rig.pawRest[k].clone().add(_d.set(0, v[1], v[0])).applyMatrix4(rootM);
    const rootQ = (rig.bones.root || rig.root).getWorldQuaternion(new THREE.Quaternion());
    const qt = new THREE.Quaternion().setFromAxisAngle(X, tilt).premultiply(rootQ);
    const seg = rig.segRest[k].clone().applyQuaternion(qt);
    const W = T.clone().sub(seg);
    const J0 = b0.getWorldPosition(new THREE.Vector3()), J1 = b1.getWorldPosition(new THREE.Vector3()), J2 = b2.getWorldPosition(new THREE.Vector3());
    const a = J1.distanceTo(J0), bl = J2.distanceTo(J1);
    const dv = _a.subVectors(W, J0); let d = dv.length();
    d = Math.min(Math.max(d, Math.abs(a - bl) + 1e-3), a + bl - 1e-4);
    const dir = dv.normalize().clone();
    // polo: direção atual do joelho/cotovelo fora da linha quadril→punho (mantém o sentido de dobra)
    const pole = _b.subVectors(J1, J0); pole.addScaledVector(dir, -pole.dot(dir));
    if (pole.lengthSq() < 1e-8) pole.set(0, 0, k[0] === 'f' ? -1 : 1).addScaledVector(dir, -dir.z);
    pole.normalize();
    const cosA = (a * a + d * d - bl * bl) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const J1n = J0.clone().addScaledVector(dir, a * cosA).addScaledVector(pole, a * sinA);
    aim(b0, _c.subVectors(J1, J0).clone(), J1n.clone().sub(J0));
    const J1b = b1.getWorldPosition(new THREE.Vector3()), J2b = b2.getWorldPosition(new THREE.Vector3());
    aim(b1, J2b.clone().sub(J1b), W.clone().sub(J1b));
    setWorldQuat(b2, qt);
    setWorldQuat(b3, qt);
    for (const b of ch) { _e.setFromQuaternion(b.quaternion, 'YXZ'); P.r[b.name] = [_e.x, _e.y, _e.z]; }
  }
}
