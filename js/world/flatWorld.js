// Mundo plano infinito usado para testes medidos (dinamômetro, 0–100, frenagem, skidpad) e testes automatizados.
export class FlatWorld {
  constructor(opts = {}) { this.gripMul = opts.gripMul ?? 1; this.ambient = 25; this.wet = false; this.bumps = opts.bumps || null; }
  height(x, z) {
    if (!this.bumps) return 0;
    let h = 0;
    for (const b of this.bumps) {
      if (b.side !== undefined && Math.sign(x) !== b.side) continue;
      const d = (z - b.z) / b.len;
      if (d > -0.5 && d < 0.5) h += b.h * Math.cos(d * Math.PI) ** 2;
    }
    return h;
  }
  castRay(px, py, pz, dx, dy, dz, maxT, hint, out) {
    if (dy > -1e-4) return false;
    let t = (py - this.height(px, pz)) / -dy;
    for (let i = 0; i < 2; i++) t = (py - this.height(px + dx * t, pz + dz * t)) / -dy;
    if (t < 0 || t > maxT) return false;
    out.t = t; out.surf = 0;
    const x = px + dx * t, z = pz + dz * t, e = 0.05;
    const hz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
    const hx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e);
    const l = Math.hypot(hx, 1, hz);
    out.nx = -hx / l; out.ny = 1 / l; out.nz = -hz / l;
    return true;
  }
  groundAt(x, z, hint, out) { out.h = this.height(x, z); out.nx = 0; out.ny = 1; out.nz = 0; out.surf = 0; return out; }
  wallCheck() { return false; }
}
