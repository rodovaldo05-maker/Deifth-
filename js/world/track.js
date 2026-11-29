// OVERDRIVE — Pista por spline (Catmull-Rom centrípeta) com largura, elevação, inclinação transversal,
// zebras, áreas de escape, muros, linha ideal e velocidade-alvo. Sem dependência de Three.js.
import { clamp, lerp } from '../physics/math.js';

const DS = 2.0; // espaçamento das amostras (m)

function catmull(p0, p1, p2, p3, t, alpha = 0.5) {
  // centrípeta (Barry–Goldman)
  const d = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] - a[2]) * 0.5) || 1e-4, alpha);
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const out = [];
  for (let k = 0; k < p0.length; k++) {
    const A1 = (t1 - tt) / (t1 - t0) * p0[k] + (tt - t0) / (t1 - t0) * p1[k];
    const A2 = (t2 - tt) / (t2 - t1) * p1[k] + (tt - t1) / (t2 - t1) * p2[k];
    const A3 = (t3 - tt) / (t3 - t2) * p2[k] + (tt - t2) / (t3 - t2) * p3[k];
    const B1 = (t2 - tt) / (t2 - t0) * A1 + (tt - t0) / (t2 - t0) * A2;
    const B2 = (t3 - tt) / (t3 - t1) * A2 + (tt - t1) / (t3 - t1) * A3;
    out.push((t2 - tt) / (t2 - t1) * B1 + (tt - t1) / (t2 - t1) * B2);
  }
  return out;
}

export class Track {
  constructor(def) {
    this.def = def;
    this.name = def.name;
    this.runoff = def.runoff ?? 4;
    this.wallH = def.wallH ?? 1.1;
    this.surfaceRunoff = def.surfaceRunoff ?? 4; // concreto
    this.gripMul = 1; this.ambient = def.ambient ?? 22; this.wet = false; this.wearMul = 0;
    this.build();
    this.buildGrid();
    // zonas definidas por pontos do mundo -> intervalos de amostras
    this.zones = (def.zones || []).map((z) => ({ ...z, i0: this.nearestIndex(z.from[0], z.from[1], -1), i1: this.nearestIndex(z.to[0], z.to[1], -1) }));
    this.computeRacingLine();
  }

  build() {
    const P = this.def.points; // [x, z, y, halfW]
    const n = P.length;
    const dense = [];
    for (let i = 0; i < n; i++) {
      const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      const steps = 60;
      for (let s = 0; s < steps; s++) dense.push(catmull(p0, p1, p2, p3, s / steps));
    }
    // comprimento acumulado
    const cum = [0];
    for (let i = 1; i <= dense.length; i++) {
      const a = dense[i - 1], b = dense[i % dense.length];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
    const total = cum[dense.length];
    const N = Math.round(total / DS);
    this.N = N; this.length = total; this.ds = total / N;
    const px = new Float64Array(N), py = new Float64Array(N), pz = new Float64Array(N), hw = new Float64Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const s = i * this.ds;
      while (cum[j + 1] < s) j++;
      const a = dense[j], b = dense[(j + 1) % dense.length];
      const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
      px[i] = lerp(a[0], b[0], f); pz[i] = lerp(a[1], b[1], f); py[i] = lerp(a[2], b[2], f); hw[i] = lerp(a[3], b[3], f);
    }
    // suaviza largura/elevação
    const smooth = (arr, it, k) => {
      for (let r = 0; r < it; r++) {
        const c = Float64Array.from(arr);
        for (let i = 0; i < N; i++) {
          let s = 0; for (let q = -k; q <= k; q++) s += c[(i + q + N) % N];
          arr[i] = s / (2 * k + 1);
        }
      }
    };
    smooth(py, 3, 6); smooth(hw, 2, 8);
    const tx = new Float64Array(N), tz = new Float64Array(N), heading = new Float64Array(N), curv = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      const dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz);
      tx[i] = dx / l; tz[i] = dz / l; heading[i] = Math.atan2(tx[i], tz[i]);
    }
    for (let i = 0; i < N; i++) {
      const a = (i - 2 + N) % N, b = (i + 2) % N;
      let dh = heading[b] - heading[a];
      while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      curv[i] = -dh / (4 * this.ds); // positivo = curva para a direita
    }
    smooth(curv, 2, 3);
    // inclinação transversal (positiva = lado direito mais alto). Curva à direita => lado esquerdo (externo) mais alto.
    const slope = new Float64Array(N);
    const bank = this.def.bank ?? 6;
    for (let i = 0; i < N; i++) slope[i] = clamp(-curv[i] * bank, -0.07, 0.07);
    smooth(slope, 3, 5);
    Object.assign(this, { px, py, pz, hw, tx, tz, heading, curv, slope });
    // zebras onde a curvatura é alta
    const kerb = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (Math.abs(curv[i]) > (this.def.kerbCurv ?? 1 / 110)) kerb[i] = 1;
    // dilata
    const k2 = Uint8Array.from(kerb);
    for (let i = 0; i < N; i++) if (kerb[i]) for (let q = -8; q <= 8; q++) k2[(i + q + N) % N] = 1;
    this.kerb = k2;
  }

  inZone(i, type) {
    for (const z of this.zones) if (z.type === type && (z.i0 <= z.i1 ? i >= z.i0 && i <= z.i1 : i >= z.i0 || i <= z.i1)) return z;
    return null;
  }

  buildGrid() {
    this.cell = 24;
    this.grid = new Map();
    const reach = Math.max(...this.hw) + this.runoff + 6;
    for (let i = 0; i < this.N; i++) {
      const x0 = Math.floor((this.px[i] - reach) / this.cell), x1 = Math.floor((this.px[i] + reach) / this.cell);
      const z0 = Math.floor((this.pz[i] - reach) / this.cell), z1 = Math.floor((this.pz[i] + reach) / this.cell);
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const key = gx * 73856093 ^ gz * 19349663;
        let arr = this.grid.get(key); if (!arr) this.grid.set(key, arr = []);
        if (arr[arr.length - 1] !== i) arr.push(i);
      }
    }
  }

  // índice da amostra mais próxima (busca local a partir da dica, ou grade)
  nearestIndex(x, z, hint) {
    const N = this.N;
    let best = -1, bd = Infinity;
    if (hint >= 0) {
      for (let q = -6; q <= 6; q++) {
        const i = (hint + q + N) % N;
        const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      // se a melhor está na borda da janela, continua andando
      let guard = 0;
      while (guard++ < 200) {
        const a = (best + 1) % N, b = (best - 1 + N) % N;
        const da = (this.px[a] - x) ** 2 + (this.pz[a] - z) ** 2, db = (this.px[b] - x) ** 2 + (this.pz[b] - z) ** 2;
        if (da < bd) { bd = da; best = a; } else if (db < bd) { bd = db; best = b; } else break;
      }
      if (bd < 60 * 60) return best;
    }
    const key = Math.floor(x / this.cell) * 73856093 ^ Math.floor(z / this.cell) * 19349663;
    const arr = this.grid.get(key);
    if (!arr) return -1;
    for (const i of arr) {
      const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  // projeção: retorna i (segmento), f (fração), d (lateral, + = direita), s (distância ao longo)
  project(x, z, hint, out) {
    const i = this.nearestIndex(x, z, hint);
    if (i < 0) { out.i = -1; return out; }
    const N = this.N;
    let bestI = i, bestF = 0, bestD = 0, bestAbs = Infinity;
    for (const a of [(i - 1 + N) % N, i]) {
      const b = (a + 1) % N;
      const sx = this.px[b] - this.px[a], sz = this.pz[b] - this.pz[a];
      const l2 = sx * sx + sz * sz;
      let f = ((x - this.px[a]) * sx + (z - this.pz[a]) * sz) / l2;
      const fc = clamp(f, 0, 1);
      const cx = this.px[a] + sx * fc, cz = this.pz[a] + sz * fc;
      const dist = Math.hypot(x - cx, z - cz);
      if (dist < bestAbs) {
        bestAbs = dist; bestI = a; bestF = fc;
        const l = Math.sqrt(l2);
        // direita = (-tz, tx)
        bestD = ((x - cx) * (-sz / l) + (z - cz) * (sx / l));
      }
    }
    out.i = bestI; out.f = bestF; out.d = bestD; out.s = (bestI + bestF) * this.ds;
    return out;
  }

  updateHint(x, z, hint) { return this.nearestIndex(x, z, hint); }

  // bioma do trecho (pistas com zonas 'desert' / 'ice' / 'forest'): muda asfalto, escape e cenário
  biomeAt(i) { if (!this._biome) { this._biome = new Int8Array(this.N); for (let k = 0; k < this.N; k++) this._biome[k] = this.inZone(k, 'ice') ? 2 : this.inZone(k, 'desert') ? 1 : this.inZone(k, 'forest') ? 3 : 0; } return this._biome[i]; }
  surfaceAt(i, d) {
    const hw = this.hw[i], ad = Math.abs(d), bio = this.biomeAt(i);
    const road = bio === 2 ? 6 : bio === 1 ? 8 : 0;
    if (ad <= hw - 0.9) return road;
    if (this.kerb[i] && ad <= hw + 0.5) return bio === 2 ? 6 : 1;
    if (ad <= hw) return road;
    return bio === 2 ? 7 : bio === 1 ? 5 : bio === 3 ? 2 : this.surfaceRunoff;
  }

  groundAt(x, z, hint, out) {
    const p = this.project(x, z, hint, _proj);
    if (p.i < 0) { out.h = this.def.groundY ?? 0; out.nx = 0; out.ny = 1; out.nz = 0; out.surf = 2; return out; }
    const N = this.N, i = p.i, j = (i + 1) % N, f = p.f;
    const yc = lerp(this.py[i], this.py[j], f);
    const sl = lerp(this.slope[i], this.slope[j], f);
    const hwv = lerp(this.hw[i], this.hw[j], f);
    const wallD = hwv + this.runoff;
    let d = p.d;
    const ad = Math.abs(d);
    let h, dhdd = sl, surf;
    if (ad > wallD + 2.5) {
      // fora dos muros: terreno base (ou o próprio nível da pista se elevada — usado só em capotamentos)
      h = this.def.groundY ?? 0; dhdd = 0; surf = 2;
      out.h = h; out.nx = 0; out.ny = 1; out.nz = 0; out.surf = surf; return out;
    }
    h = yc + d * sl;
    surf = this.surfaceAt(i, d);
    // zebra: ondulação baixa
    if (surf === 1) {
      const s = (i + f) * this.ds;
      const rip = Math.abs(Math.sin(s * Math.PI / 1.2));
      const edge = clamp((ad - (hwv - 0.9)) / 0.3, 0, 1) * clamp((hwv + 0.5 - ad) / 0.2, 0, 1);
      h += 0.022 * rip * edge + 0.03 * edge;
    }
    const grade = (this.py[j] - this.py[i]) / this.ds;
    const txv = this.tx[i], tzv = this.tz[i];
    // gradiente em xz = t*grade + r*slope ; r = (-tz, tx)
    const gx = txv * grade + (-tzv) * dhdd, gz = tzv * grade + txv * dhdd;
    const l = Math.hypot(gx, 1, gz);
    out.h = h; out.nx = -gx / l; out.ny = 1 / l; out.nz = -gz / l; out.surf = surf;
    return out;
  }

  castRay(px, py, pz, dx, dy, dz, maxT, hint, out) {
    if (dy > -1e-3) return false;
    this.groundAt(px, pz, hint, _g);
    let t = (py - _g.h) / -dy;
    for (let k = 0; k < 2; k++) {
      this.groundAt(px + dx * t, pz + dz * t, hint, _g);
      t = (py - _g.h) / -dy;
    }
    if (t < -0.3 || t > maxT) return false;
    out.t = Math.max(t, 0); out.nx = _g.nx; out.ny = _g.ny; out.nz = _g.nz; out.surf = _g.surf;
    return true;
  }

  wallCheck(x, z, hint, out) {
    const p = this.project(x, z, hint, _proj2);
    if (p.i < 0) return false;
    const N = this.N, j = (p.i + 1) % N;
    const wallD = lerp(this.hw[p.i], this.hw[j], p.f) + this.runoff;
    const ad = Math.abs(p.d);
    if (ad < wallD || ad > wallD + 3) return false;
    const sgn = Math.sign(p.d);
    // normal aponta para dentro da pista: -sgn * direita
    out.pen = ad - wallD;
    out.nx = -sgn * (-this.tz[p.i]); out.nz = -sgn * this.tx[p.i];
    return true;
  }

  // posição no mundo para (s, d)
  pointAt(s, d, out = {}) {
    const N = this.N;
    s = ((s % this.length) + this.length) % this.length;
    const fi = s / this.ds, i = Math.floor(fi) % N, j = (i + 1) % N, f = fi - Math.floor(fi);
    const x = lerp(this.px[i], this.px[j], f), z = lerp(this.pz[i], this.pz[j], f);
    const tx = lerp(this.tx[i], this.tx[j], f), tz = lerp(this.tz[i], this.tz[j], f);
    const l = Math.hypot(tx, tz);
    out.x = x + (-tz / l) * d; out.z = z + (tx / l) * d;
    out.y = lerp(this.py[i], this.py[j], f) + d * lerp(this.slope[i], this.slope[j], f);
    out.heading = Math.atan2(tx, tz);
    out.i = i;
    return out;
  }

  // ---------- linha ideal (aproximação de curvatura mínima por relaxação) ----------
  computeRacingLine() {
    const N = this.N;
    const off = new Float64Array(N);
    const lim = new Float64Array(N);
    for (let i = 0; i < N; i++) lim[i] = Math.max(0.5, this.hw[i] - 1.4);
    const X = new Float64Array(N), Z = new Float64Array(N);
    const k = 4;
    for (let it = 0; it < 600; it++) {
      for (let i = 0; i < N; i++) {
        X[i] = this.px[i] + (-this.tz[i]) * off[i];
        Z[i] = this.pz[i] + this.tx[i] * off[i];
      }
      for (let i = 0; i < N; i++) {
        const a = (i - k + N) % N, b = (i + k) % N;
        const mx = (X[a] + X[b]) / 2, mz = (Z[a] + Z[b]) / 2;
        const d = (mx - this.px[i]) * (-this.tz[i]) + (mz - this.pz[i]) * this.tx[i];
        off[i] = clamp(lerp(off[i], d, 0.5), -lim[i], lim[i]);
      }
    }
    this.lineOff = off;
    // curvatura da linha
    const lx = new Float64Array(N), lz = new Float64Array(N);
    for (let i = 0; i < N; i++) { lx[i] = this.px[i] + (-this.tz[i]) * off[i]; lz[i] = this.pz[i] + this.tx[i] * off[i]; }
    const lk = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i - 6 + N) % N, b = (i + 6) % N;
      const ax = lx[i] - lx[a], az = lz[i] - lz[a], bx = lx[b] - lx[i], bz = lz[b] - lz[i];
      const cr = ax * bz - az * bx;
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), lc = Math.hypot(lx[b] - lx[a], lz[b] - lz[a]);
      lk[i] = 2 * Math.abs(cr) / (la * lb * lc + 1e-9);
    }
    for (let r = 0; r < 3; r++) { const c = Float64Array.from(lk); for (let i = 0; i < N; i++) { let m = 0; for (let q = -3; q <= 3; q++) m += c[(i + q + N) % N]; lk[i] = m / 7; } }
    this.lineCurv = lk;
  }

  // velocidade-alvo por curvatura e aderência (com passe de frenagem para trás)
  speedProfile(mu, vmax, brakeG, downforcePerV2OverM = 0) {
    const N = this.N, g = 9.81;
    const v = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const k = Math.max(this.lineCurv[i], 1e-5);
      // v² k = mu (g + c v²)  =>  v² = mu g / (k - mu c)
      const sg = this.biomeAt(i) === 2 ? 0.6 : this.biomeAt(i) === 1 ? 0.92 : 1; // aderência do asfalto do bioma (gelo/areia)
      const mi = mu * sg, den = k - mi * downforcePerV2OverM;
      v[i] = den > 1e-6 ? Math.min(vmax, Math.sqrt(mi * g / den)) : vmax;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let q = N * 2; q >= 0; q--) {
        const i = q % N, nx = (i + 1) % N;
        const lim = Math.sqrt(v[nx] * v[nx] + 2 * brakeG * (this.biomeAt(i) === 2 ? 0.6 : 1) * g * this.ds);
        if (v[i] > lim) v[i] = lim;
      }
    }
    return v;
  }

  // posições de largada (grade)
  gridSlot(k) {
    const row = Math.floor(k / 2), col = k % 2;
    const s = this.length - 14 - row * 9;
    return this.pointAt(s, col ? 3.2 : -3.2);
  }
}

const _proj = { i: 0, f: 0, d: 0, s: 0 }, _proj2 = { i: 0, f: 0, d: 0, s: 0 };
const _g = { h: 0, nx: 0, ny: 1, nz: 0, surf: 0 };
