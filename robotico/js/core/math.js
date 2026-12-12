// Utilidades matemáticas: molas, curvas de quadros-chave, ruído, quaternions.
// Unidades SI; tempo em segundos. Quadros de referência a 60 FPS (F(n) = n/60).
import * as THREE from 'three';

export const V3 = THREE.Vector3;
export const Q = THREE.Quaternion;
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const UP = Object.freeze(new THREE.Vector3(0, 1, 0));
export const FPS_REF = 60;
export const F = (n) => n / FPS_REF;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : clamp01((v - a) / (b - a)));
export const remap = (a, b, c, d, v) => lerp(c, d, invLerp(a, b, v));
export const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const smoother = (t) => { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInCubic = (t) => Math.pow(clamp01(t), 3);
export const easeInOutCubic = (t) => { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const easeOutBack = (t, s = 1.4) => { t = clamp01(t) - 1; return 1 + (s + 1) * t * t * t + s * t * t; };
// Amortecimento exponencial independente de dt
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const dampV3 = (out, target, lambda, dt) => out.lerp(target, 1 - Math.exp(-lambda * dt));
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const angleDiff = (from, to) => wrapAngle(to - from);
export const moveTowards = (a, b, step) => (Math.abs(b - a) <= step ? b : a + Math.sign(b - a) * step);
export const moveTowardsAngle = (a, b, step) => { const d = angleDiff(a, b); return Math.abs(d) <= step ? b : a + Math.sign(d) * step; };
export const sign0 = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

// Gerador pseudoaleatório determinístico (mulberry32)
export function rng(seed = 1) {
  let s = seed >>> 0;
  const f = () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(a + (b - a + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}

// Ruído de valor 1D suave (para microcorreções de servo, varredura de sensores)
const PERM = new Float32Array(512);
{ const r = rng(1337); for (let i = 0; i < 512; i++) PERM[i] = r() * 2 - 1; }
export function noise1(x) {
  const i = Math.floor(x), f = x - i, a = PERM[i & 511], b = PERM[(i + 1) & 511];
  return lerp(a, b, f * f * (3 - 2 * f));
}

// ---------- Molas ----------
// Mola escalar de 2ª ordem (frequência em Hz, razão de amortecimento zeta). Estável para dt grandes via subpassos.
export class Spring {
  constructor(value = 0, freq = 4, zeta = 0.8) { this.x = value; this.v = 0; this.target = value; this.set(freq, zeta); }
  set(freq, zeta) { this.w = TAU * freq; this.z = zeta; return this; }
  step(dt, target = this.target) {
    this.target = target;
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n, w = this.w, z = this.z;
    for (let i = 0; i < n; i++) {
      const a = w * w * (target - this.x) - 2 * z * w * this.v;
      this.v += a * h; this.x += this.v * h;
    }
    return this.x;
  }
  impulse(dv) { this.v += dv; }
  reset(v = 0) { this.x = v; this.v = 0; this.target = v; }
}

export class Spring3 {
  constructor(v = new V3(), freq = 4, zeta = 0.8) { this.x = v.clone(); this.v = new V3(); this.target = v.clone(); this.set(freq, zeta); }
  set(freq, zeta) { this.w = TAU * freq; this.z = zeta; return this; }
  step(dt, target = this.target) {
    if (target !== this.target) this.target.copy(target);
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n, w = this.w, z = this.z;
    for (let i = 0; i < n; i++) {
      const ax = w * w * (this.target.x - this.x.x) - 2 * z * w * this.v.x;
      const ay = w * w * (this.target.y - this.x.y) - 2 * z * w * this.v.y;
      const az = w * w * (this.target.z - this.x.z) - 2 * z * w * this.v.z;
      this.v.x += ax * h; this.v.y += ay * h; this.v.z += az * h;
      this.x.x += this.v.x * h; this.x.y += this.v.y * h; this.x.z += this.v.z * h;
    }
    return this.x;
  }
  impulse(dv) { this.v.add(dv); }
  reset(v) { this.x.copy(v); this.target.copy(v); this.v.set(0, 0, 0); }
}

// Mola rotacional (servo): segue um quaternion-alvo com velocidade angular própria.
// Dá aceleração progressiva, leve sobrepasso e assentamento (caráter de servo), sem tremor.
const _qa = new Q(), _qb = new Q(), _va = new V3();
export function quatToRotVec(q, out) {
  // q deve estar normalizado; retorna vetor de rotação (eixo * ângulo)
  let w = q.w; const s = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z);
  if (s < 1e-8) return out.set(q.x * 2, q.y * 2, q.z * 2);
  if (w < 0) { w = -w; out.set(-q.x, -q.y, -q.z); } else out.set(q.x, q.y, q.z);
  const ang = 2 * Math.atan2(s, w);
  return out.multiplyScalar(ang / s);
}
export function rotVecToQuat(v, out) {
  const ang = v.length();
  if (ang < 1e-8) return out.set(v.x * 0.5, v.y * 0.5, v.z * 0.5, 1).normalize();
  const s = Math.sin(ang / 2) / ang;
  return out.set(v.x * s, v.y * s, v.z * s, Math.cos(ang / 2));
}
export class QuatSpring {
  constructor(freq = 6, zeta = 0.75) { this.q = new Q(); this.w = new V3(); this.set(freq, zeta); }
  set(freq, zeta) { this.omega = TAU * freq; this.zeta = zeta; return this; }
  reset(q) { this.q.copy(q); this.w.set(0, 0, 0); }
  step(dt, target) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n, k = this.omega * this.omega, c = 2 * this.zeta * this.omega;
    for (let i = 0; i < n; i++) {
      _qa.copy(this.q).invert(); _qb.copy(target).multiply(_qa); // erro no espaço do pai
      quatToRotVec(_qb, _va);
      this.w.x += (k * _va.x - c * this.w.x) * h;
      this.w.y += (k * _va.y - c * this.w.y) * h;
      this.w.z += (k * _va.z - c * this.w.z) * h;
      _va.copy(this.w).multiplyScalar(h);
      rotVecToQuat(_va, _qa);
      this.q.premultiply(_qa).normalize();
    }
    return this.q;
  }
  impulse(rotVel) { this.w.add(rotVel); }
}

// ---------- Curvas de quadros-chave ----------
// keys: [[quadro, valor], ...] com valor número ou array. Interpolação Catmull-Rom (contínua em velocidade).
export function sampleKeys(keys, frame, out) {
  const n = keys.length;
  if (frame <= keys[0][0]) return copyVal(keys[0][1], out);
  if (frame >= keys[n - 1][0]) return copyVal(keys[n - 1][1], out);
  let i = 0; while (i < n - 2 && frame > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const t = (frame - k1[0]) / Math.max(1e-6, k2[0] - k1[0]);
  const v1 = k1[1];
  if (typeof v1 === 'number') return cr(k0[1], k1[1], k2[1], k3[1], t);
  const res = out || new Array(v1.length);
  for (let j = 0; j < v1.length; j++) res[j] = cr(k0[1][j], k1[1][j], k2[1][j], k3[1][j], t);
  return res;
}
function copyVal(v, out) { if (typeof v === 'number') return v; const r = out || new Array(v.length); for (let j = 0; j < v.length; j++) r[j] = v[j]; return r; }
function cr(p0, p1, p2, p3, t) {
  // Catmull-Rom centrípeto simplificado (uniforme) com tensão 0.5
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// ---------- Bases e rotações ----------
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _s = new V3(), _p = new V3(), _b = new V3();
// Quaternion que leva a base de repouso (b0, p0) para a base desejada (b, p). b = eixo do osso, p = polo.
export function basisQuat(b0, p0, b, p, out) {
  _b.copy(b).normalize();
  _p.copy(p).addScaledVector(_b, -p.dot(_b));
  if (_p.lengthSq() < 1e-10) { _p.set(0, 0, 1).addScaledVector(_b, -_b.z); if (_p.lengthSq() < 1e-10) _p.set(1, 0, 0); }
  _p.normalize();
  _s.crossVectors(_b, _p);
  _m1.makeBasis(_b, _p, _s);
  const s0 = new V3().crossVectors(b0, p0);
  _m2.makeBasis(b0, p0, s0).transpose();
  _m1.multiply(_m2);
  return out.setFromRotationMatrix(_m1);
}
// Converte rotação de mundo em rotação local do osso (dado o objeto pai)
const _pq = new Q();
export function worldToLocalQuat(obj, worldQ, out) {
  obj.parent.getWorldQuaternion(_pq);
  return out.copy(_pq).invert().multiply(worldQ);
}
export function yawQuat(yaw, out = new Q()) { return out.setFromAxisAngle(UP, yaw); }
export function dirFromYaw(yaw, out = new V3()) { return out.set(Math.sin(yaw), 0, Math.cos(yaw)); }
export function yawFromDir(d) { return Math.atan2(d.x, d.z); }
// Limita o ângulo de um quaternion (em torno de qualquer eixo) a maxAng
export function clampQuatAngle(q, maxAng) {
  const ang = 2 * Math.acos(clamp(Math.abs(q.w), 0, 1));
  if (ang <= maxAng || ang < 1e-6) return q;
  return q.slerp(_qa.identity(), 1 - maxAng / ang);
}
export function eulerQuat(x, y, z, out = new Q(), order = 'YXZ') { return out.setFromEuler(new THREE.Euler(x, y, z, order)); }

// Ponto mais próximo num segmento
export function closestOnSegment(a, b, p, out) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  let t = l2 > 1e-12 ? ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l2 : 0;
  t = clamp01(t);
  return out.set(a.x + abx * t, a.y + aby * t, a.z + abz * t);
}
// Distância entre dois segmentos (para varredura de armas contra cápsulas)
export function segSegDist(p1, q1, p2, q2) {
  const d1 = new V3().subVectors(q1, p1), d2 = new V3().subVectors(q2, p2), r = new V3().subVectors(p1, p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s, t;
  if (a <= 1e-9 && e <= 1e-9) return p1.distanceTo(p2);
  if (a <= 1e-9) { s = 0; t = clamp01(f / e); }
  else {
    const c = d1.dot(r);
    if (e <= 1e-9) { t = 0; s = clamp01(-c / a); }
    else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den > 1e-9 ? clamp01((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp01(-c / a); } else if (t > 1) { t = 1; s = clamp01((b - c) / a); }
    }
  }
  const c1 = p1.clone().addScaledVector(d1, s), c2 = p2.clone().addScaledVector(d2, t);
  return c1.distanceTo(c2);
}

// Identificadores estáveis de evento/golpe
let _uid = 1;
export const uid = (prefix = 'id') => `${prefix}_${(_uid++).toString(36)}`;
