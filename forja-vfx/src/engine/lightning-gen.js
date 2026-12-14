// Gerador de raios (Lightning Engine): linhas subdivididas por deslocamento de
// ponto médio, com ramificações. Puro e determinístico: o mesmo (semente,
// arco, janela de tempo) sempre gera o mesmo raio, então o scrub é previsível.

import { createRng, hashSeed } from './rng.js';

function perpendicular(dx, dy, dz, rng) {
  // vetor aleatório ortogonal à direção (dx,dy,dz)
  let rx = rng.signed(), ry = rng.signed(), rz = rng.signed();
  const len2 = dx * dx + dy * dy + dz * dz || 1;
  const d = (rx * dx + ry * dy + rz * dz) / len2;
  rx -= dx * d; ry -= dy * d; rz -= dz * d;
  const l = Math.hypot(rx, ry, rz) || 1;
  return [rx / l, ry / l, rz / l];
}

// Subdivide o segmento a→b em 2^detail trechos. Retorna array plano xyz.
export function subdivide(a, b, detail, jagged, rng) {
  let pts = [a[0], a[1], a[2], b[0], b[1], b[2]];
  let amp = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 0.5 * jagged;
  for (let level = 0; level < detail; level++) {
    const out = [];
    const n = pts.length / 3;
    for (let i = 0; i < n - 1; i++) {
      const x0 = pts[i * 3], y0 = pts[i * 3 + 1], z0 = pts[i * 3 + 2];
      const x1 = pts[i * 3 + 3], y1 = pts[i * 3 + 4], z1 = pts[i * 3 + 5];
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      const [px, py, pz] = perpendicular(dx, dy, dz, rng);
      const off = rng.signed() * amp;
      out.push(x0, y0, z0, (x0 + x1) / 2 + px * off, (y0 + y1) / 2 + py * off, (z0 + z1) / 2 + pz * off);
    }
    out.push(pts[pts.length - 3], pts[pts.length - 2], pts[pts.length - 1]);
    pts = out;
    amp *= 0.55;
  }
  return pts;
}

// Gera um arco com ramificações. Cada faixa: { pts: number[], w: number[] }
export function generateBolt(rng, a, b, { detail = 5, jagged = 0.38, branches = 3 } = {}) {
  const strips = [];
  const main = subdivide(a, b, detail, jagged, rng);
  const n = main.length / 3;
  const w = new Array(n);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    w[i] = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.08));
  }
  strips.push({ pts: main, w });

  const total = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  for (let k = 0; k < branches; k++) {
    const idx = 1 + Math.floor(rng.range(0.15, 0.8) * (n - 2));
    const s = [main[idx * 3], main[idx * 3 + 1], main[idx * 3 + 2]];
    const nx = main[(idx + 1) * 3] - main[(idx - 1) * 3];
    const ny = main[(idx + 1) * 3 + 1] - main[(idx - 1) * 3 + 1];
    const nz = main[(idx + 1) * 3 + 2] - main[(idx - 1) * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    const [px, py, pz] = perpendicular(nx, ny, nz, rng);
    const len = total * rng.range(0.18, 0.42);
    const bend = rng.range(0.5, 1.1);
    const e = [s[0] + (nx / nl + px * bend) * len, s[1] + (ny / nl + py * bend) * len, s[2] + (nz / nl + pz * bend) * len];
    const bp = subdivide(s, e, Math.max(2, detail - 2), jagged * 1.1, rng);
    const bn = bp.length / 3;
    const bw = new Array(bn);
    const base = w[idx] * 0.55;
    for (let i = 0; i < bn; i++) bw[i] = base * (1 - i / (bn - 1)) + 0.04;
    strips.push({ pts: bp, w: bw });
  }
  return strips;
}

// Pontos extremos de um arco, no espaço local da camada.
export function boltEndpoints(rng, params) {
  if (params.mode === 'radial') {
    const c = rng.signed(), s = Math.sqrt(1 - c * c), ph = rng() * Math.PI * 2;
    const L = params.size * rng.range(0.55, 1);
    return [[0, 0, 0], [Math.cos(ph) * s * L, c * L, Math.sin(ph) * s * L]];
  }
  const R = params.size;
  const ang = rng() * Math.PI * 2;
  if (rng() < 0.25) {
    // arco rasteiro, correndo pelo chão em volta da base
    const da = rng.range(0.4, 1.1) * (rng() < 0.5 ? -1 : 1);
    const r1 = R * rng.range(0.8, 1.1), r2 = R * rng.range(0.8, 1.1);
    return [[Math.cos(ang) * r1, 0.03, Math.sin(ang) * r1], [Math.cos(ang + da) * r2, rng.range(0.05, 0.35), Math.sin(ang + da) * r2]];
  }
  const r1 = R * rng.range(0.85, 1.1);
  const a2 = ang + rng.range(-0.6, 0.6);
  const r2 = R * rng.range(0.45, 1.1);
  const h = params.height * rng.range(0.55, 1.05);
  return [[Math.cos(ang) * r1, 0.03, Math.sin(ang) * r1], [Math.cos(a2) * r2, h, Math.sin(a2) * r2]];
}

// Estado temporal de um arco no instante local tau (segundos desde o início da camada).
// Retorna { slot, alpha }. A forma do arco muda a cada "slot" (frequência = flicker).
export function boltTiming(seed, index, tau, flicker) {
  const phase = createRng(hashSeed(seed, 'fase', index))();
  const f = tau * flicker + phase;
  const slot = Math.floor(f);
  const frac = f - slot;
  const r = createRng(hashSeed(seed, 'slot', index, slot));
  const on = r() < 0.82;
  const peak = 0.6 + 0.4 * r();
  // flash rápido no início do slot + religamento ocasional no meio
  let alpha = on ? peak * Math.pow(1 - frac, 1.3) : 0;
  if (on && r() < 0.35 && frac > 0.45 && frac < 0.6) alpha = Math.max(alpha, peak * 0.9);
  return { slot, alpha };
}

export function boltShape(seed, index, slot, params) {
  const rng = createRng(hashSeed(seed, 'forma', index, slot));
  const [a, b] = boltEndpoints(rng, params);
  return generateBolt(rng, a, b, { detail: Math.round(params.detail), jagged: params.jagged, branches: Math.round(params.branches) });
}

export function maxPointsPerBolt(detail, branches) {
  const main = (1 << detail) + 1;
  const br = (1 << Math.max(2, detail - 2)) + 1;
  return main + branches * br;
}
