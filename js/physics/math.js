// OVERDRIVE — matemática mínima para a física (independente de Three.js para rodar em Node/testes).
// Convenção do corpo (destro): x = esquerda do carro, y = cima, z = frente. Unidades SI.

export class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new V3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  scale(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  addScaled(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  crossVectors(a, b) {
    const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
    this.x = ay * bz - az * by; this.y = az * bx - ax * bz; this.z = ax * by - ay * bx;
    return this;
  }
  len() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
  lenSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  normalize() { const l = this.len(); if (l > 1e-9) this.scale(1 / l); return this; }
}

export class Quat {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
  setAxisAngle(ax, ay, az, a) {
    const s = Math.sin(a / 2); this.x = ax * s; this.y = ay * s; this.z = az * s; this.w = Math.cos(a / 2); return this;
  }
  normalize() {
    const l = Math.hypot(this.x, this.y, this.z, this.w) || 1;
    this.x /= l; this.y /= l; this.z /= l; this.w /= l; return this;
  }
  // out = q * v * q^-1
  rotate(v, out = new V3()) {
    const x = v.x, y = v.y, z = v.z, qx = this.x, qy = this.y, qz = this.z, qw = this.w;
    const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
    out.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
    out.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
    out.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
    return out;
  }
  rotateInv(v, out = new V3()) {
    this.x = -this.x; this.y = -this.y; this.z = -this.z;
    this.rotate(v, out);
    this.x = -this.x; this.y = -this.y; this.z = -this.z;
    return out;
  }
  // integra velocidade angular (mundo) por dt
  integrate(w, dt) {
    const hx = w.x * dt * 0.5, hy = w.y * dt * 0.5, hz = w.z * dt * 0.5;
    const qx = this.x, qy = this.y, qz = this.z, qw = this.w;
    this.x += hx * qw + hy * qz - hz * qy;
    this.y += hy * qw + hz * qx - hx * qz;
    this.z += hz * qw + hx * qy - hy * qx;
    this.w += -hx * qx - hy * qy - hz * qz;
    return this.normalize();
  }
  multiply(b) { // this = this * b
    const ax = this.x, ay = this.y, az = this.z, aw = this.w;
    this.x = ax * b.w + aw * b.x + ay * b.z - az * b.y;
    this.y = ay * b.w + aw * b.y + az * b.x - ax * b.z;
    this.z = az * b.w + aw * b.z + ax * b.y - ay * b.x;
    this.w = aw * b.w - ax * b.x - ay * b.y - az * b.z;
    return this;
  }
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
export const DEG = Math.PI / 180;
export const KMH = 3.6;
export const G = 9.81;
export const RHO_AIR = 1.225;

// interpolação linear em tabela [[x,y],...] ordenada por x
export function interpTable(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) {
    if (x <= tab[i][0]) {
      const a = tab[i - 1], b = tab[i];
      return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    }
  }
  return tab[tab.length - 1][1];
}

// RNG determinístico (mulberry32) para geração procedural reproduzível
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// calibração de suspensão (seção 05.4)
export function springRateFromFreq(massCorner, freqHz) { return Math.pow(2 * Math.PI * freqHz, 2) * massCorner; }
export function criticalDamping(k, m) { return 2 * Math.sqrt(k * m); }
// Ackermann ideal (seção 05.6): retorna [interna, externa] para ângulo médio delta
export function ackermannAngles(delta, wheelbase, track) {
  if (Math.abs(delta) < 1e-6) return [0, 0];
  const R = wheelbase / Math.tan(Math.abs(delta));
  const inner = Math.atan(wheelbase / (R - track / 2));
  const outer = Math.atan(wheelbase / (R + track / 2));
  const s = Math.sign(delta);
  return [inner * s, outer * s];
}
