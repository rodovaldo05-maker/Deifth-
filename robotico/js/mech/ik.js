// IK analítico de dois ossos e utilidades de orientação de membros (espaço de mundo -> local).
import * as THREE from 'three';
import { V3, Q, clamp, basisQuat } from '../core/math.js';

export const AX = {
  down: new V3(0, -1, 0), up: new V3(0, 1, 0), fwd: new V3(0, 0, 1), back: new V3(0, 0, -1), left: new V3(1, 0, 0), right: new V3(-1, 0, 0),
};
const _n = new V3(), _pp = new V3(), _t = new V3();

// Resolve cadeia A(raiz) -> M(meio) -> E(extremidade) com comprimentos l1, l2 e direção de polo.
// res: { mid, end, d1, d2, pole, reach } (vetores reaproveitados)
// minAng (opcional): ângulo interno mínimo na articulação do meio (limite mecânico de dobra)
export function twoBone(A, T, l1, l2, pole, res, minAng = 0) {
  _n.subVectors(T, A);
  let d = _n.length();
  const maxD = (l1 + l2) * 0.9993;
  const minD = Math.max(Math.abs(l1 - l2) + 0.02, minAng > 0 ? Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(minAng)) : 0);
  res.reach = d / (l1 + l2);
  d = clamp(d, minD, maxD);
  if (_n.lengthSq() < 1e-10) _n.set(0, -1, 0); else _n.normalize();
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  _pp.copy(pole).addScaledVector(_n, -pole.dot(_n));
  if (_pp.lengthSq() < 1e-8) { _pp.set(0, 0, 1).addScaledVector(_n, -_n.z); if (_pp.lengthSq() < 1e-8) _pp.set(1, 0, 0); }
  _pp.normalize();
  res.mid.copy(A).addScaledVector(_n, l1 * cosA).addScaledVector(_pp, l1 * sinA);
  res.end.copy(A).addScaledVector(_n, d);
  res.d1.subVectors(res.mid, A).normalize();
  res.d2.subVectors(res.end, res.mid).normalize();
  res.pole.copy(_pp);
  return res;
}
export const newIK = () => ({ mid: new V3(), end: new V3(), d1: new V3(), d2: new V3(), pole: new V3(), reach: 0 });

// Define a rotação de mundo de um osso (o pai deve ter matrixWorld atualizada) e atualiza sua matriz.
const _pq = new Q();
export function setWorldQuat(bone, worldQ) {
  bone.parent.getWorldQuaternion(_pq);
  bone.quaternion.copy(_pq.invert().multiply(worldQ));
  bone.updateWorldMatrix(false, false);
}
// Rotação de mundo de um osso a partir da direção do eixo e do polo (eixos de repouso b0/p0)
export function limbQuat(b0, p0, dir, pole, out) { return basisQuat(b0, p0, dir, pole, out); }

// Limita a rotação relativa (child vs parent) a um ângulo máximo
const _rel = new Q();
export function limitRelative(parentQ, childQ, maxAng) {
  _rel.copy(parentQ).invert().multiply(childQ);
  const ang = 2 * Math.acos(clamp(Math.abs(_rel.w), 0, 1));
  if (ang > maxAng) { _rel.slerp(new Q(), 1 - maxAng / ang); childQ.copy(parentQ).multiply(_rel); }
  return childQ;
}
