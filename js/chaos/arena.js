// OVERDRIVE — Rally Chaos: Território do Caos (arena natural de 5 × 5 km, coordenadas −2500…+2500 m).
// Mundo físico com a mesma interface dos outros (castRay / groundAt / wallCheck), gerado por semente fixa:
// - relevo: ruído de baixa frequência + dunas nas manchas de areia + crateras e rampas naturais suaves (sem degraus);
//   centro de ~2 × 2 km mais plano para aceleração e drifts longos; montanhas periféricas delimitam o mapa;
// - superfícies por manchas (terra compactada predominante, areia, cascalho, rocha, gramado seco) com aderência
//   interpolada na transição (out.gmul), nunca trocada de uma vez;
// - rochas: pequenas (só visuais), médias e grandes (colisor circular sólido), em grupos nas regiões externas com
//   corredores largos; poucas e isoladas no centro; nada sobre spawns e suprimentos;
// - 4 pontos de suprimento discretos e pontos de reaparecimento validados.
// A física consulta a função de altura analítica: o terreno colide em qualquer lugar, carregado ou não.
import { SURFACES } from '../physics/tire.js';

export const HALF = 2500;
export const SEED = 0x0c4a05;
// índices de superfície da arena (acrescentados em tire.js): aderência relativa à terra compactada
export const SURF = { dirt: 9, gravel: 10, sand: 11, rock: 12, grass: 13 };
const REL = { 9: 1.0, 10: 0.8, 11: 0.65, 12: 0.9, 13: 0.75 };

// ---------- ruído de valor determinístico ----------
function hash2(ix, iz, s) {
  let h = (ix * 374761393 + iz * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t) => t * t * (3 - 2 * t);
function vnoise(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s);
  const u = fade(fx), v = fade(fz);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; // −1..1
}
function fbm(x, z, s, oct) { let sum = 0, amp = 1, f = 1, n = 0; for (let o = 0; o < oct; o++) { sum += vnoise(x * f, z * f, s + o * 17) * amp; n += amp; amp *= 0.5; f *= 2.03; } return sum / n; }
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// gerador pseudoaleatório (mulberry32) para a disposição de rochas e pontos
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Arena {
  constructor(seed = SEED) {
    this.seed = seed; this.half = HALF; this.ambient = 30; this.wet = false; this.gripMul = 1;
    this.def = { id: 'territorio_caos', name: 'Território do Caos', theme: 'chaos' };
    this.features = [];   // crateras e rampas (no relevo)
    this.rocks = [];      // { x, z, r, h, size: 0 pequena | 1 média | 2 grande, solid, y }
    this.grid = new Map(); this.cell = 40;
    this.supplies = []; this.spawns = []; this.landmarks = [];
    this.generate();
  }

  // ---------- relevo ----------
  baseHeight(x, z) {
    const s = this.seed;
    const edge = Math.max(Math.abs(x), Math.abs(z));
    const center = sstep(700, 1400, Math.hypot(x, z));                  // 0 no centro → 1 fora dele
    let h = fbm(x / 900, z / 900, s, 3) * (6 + 16 * center) + fbm(x / 180, z / 180, s + 5, 2) * (0.8 + 2.2 * center);
    // dunas nas manchas de areia (ondulação direcional)
    const sand = this.sandField(x, z);
    if (sand > 0) h += Math.sin((x * 0.8 + z * 0.6) / 22 + fbm(x / 300, z / 300, s + 9, 2) * 3) * 1.6 * sand;
    // montanhas periféricas
    const m = sstep(2050, 2450, edge);
    if (m > 0) h += m * m * (110 + 70 * fbm(x / 260, z / 260, s + 3, 3));
    return h;
  }
  height(x, z) {
    let h = this.baseHeight(x, z);
    // crateras e rampas naturais (todas suaves; a rampa tem face de saída mais íngreme para saltar)
    const fs = this.featuresNear(x, z);
    for (const f of fs) {
      const dx = x - f.x, dz = z - f.z;
      if (f.kind === 'hill') { const d2 = (dx * dx + dz * dz) / (f.r * f.r); if (d2 < 4) h += f.hgt * Math.exp(-d2 * 1.6); continue; }
      if (f.kind === 'crater') {
        const d = Math.hypot(dx, dz) / f.r; if (d < 1.6) h += d < 1 ? -f.depth * (1 - d * d) : f.depth * 0.35 * Math.sin((d - 1) / 0.6 * Math.PI);
      } else {
        // rampa: comprimento ao longo de (cx, cz), largura w; sobe suave e corta em 85 % do comprimento
        const u = dx * f.cx + dz * f.cz, v = -dx * f.cz + dz * f.cx;
        if (Math.abs(v) < f.w * 1.8 && u > -f.len * 0.5 && u < f.len * 0.65) {
          // laterais em declive suave (≈ 1,4 × a largura): sem paredes laterais nem degraus
          const t = (u + f.len * 0.5) / f.len, side = sstep(f.w * 1.8, f.w * 0.4, Math.abs(v));
          const rise = t < 0.85 ? f.hgt * sstep(0, 0.85, t) : f.hgt * (1 - sstep(0.85, 1.15, t));
          h += rise * side;
        }
      }
    }
    // rocha irregular: pequena trepidação na suspensão
    const rk = this.rockField(x, z);
    if (rk > 0.2) h += vnoise(x / 1.7, z / 1.7, this.seed + 44) * 0.06 * rk;
    return h;
  }
  featuresNear(x, z) {
    const out = this._fOut || (this._fOut = []); out.length = 0;
    const k = this.fkey(Math.floor(x / 200), Math.floor(z / 200)), a = this.fgrid.get(k);
    if (a) for (const f of a) out.push(f);
    return out;
  }
  fkey(i, j) { return i * 4096 + j; }

  // ---------- superfícies (campos contínuos) ----------
  sandField(x, z) { return sstep(0.28, 0.48, fbm(x / 520, z / 520, this.seed + 101, 3)); }
  gravelField(x, z) { return sstep(0.32, 0.5, fbm(x / 380, z / 380, this.seed + 202, 3)); }
  grassField(x, z) { return sstep(0.25, 0.45, fbm(x / 450, z / 450, this.seed + 303, 3)) * (1 - this.sandField(x, z)); }
  rockField(x, z) {
    const edge = sstep(1900, 2300, Math.max(Math.abs(x), Math.abs(z)));
    return Math.max(edge, sstep(0.38, 0.55, fbm(x / 260, z / 260, this.seed + 404, 2)) * sstep(600, 1300, Math.hypot(x, z)));
  }
  // retorna a superfície dominante e a aderência relativa interpolada
  surface(x, z, out) {
    const w = [[SURF.dirt, 1], [SURF.sand, this.sandField(x, z)], [SURF.gravel, this.gravelField(x, z)], [SURF.grass, this.grassField(x, z)], [SURF.rock, this.rockField(x, z)]];
    // pesos por cima da terra: a última camada com mais força domina, transição suave
    let g = 1, best = SURF.dirt, bw = 0.5;
    for (let i = 1; i < w.length; i++) { const [id, k] = w[i]; g = g + (REL[id] - g) * k; if (k > bw) { bw = k; best = id; } }
    out.surf = best; out.rel = g;
    return out;
  }

  // ---------- geração da disposição (relevo extra, rochas, suprimentos, spawns) ----------
  generate() {
    const R = rng(this.seed);
    this.fgrid = new Map();
    const addF = (f) => { const r = (f.r || f.len) * 1.7; for (let i = Math.floor((f.x - r) / 200); i <= Math.floor((f.x + r) / 200); i++) for (let j = Math.floor((f.z - r) / 200); j <= Math.floor((f.z + r) / 200); j++) { const k = this.fkey(i, j); if (!this.fgrid.has(k)) this.fgrid.set(k, []); this.fgrid.get(k).push(f); } this.features.push(f); };
    // suprimentos (4 quadrantes, a ~950 m do centro) e área livre ao redor
    const sp = [[-950, -900], [980, -940], [-920, 960], [940, 930]];
    this.supplies = sp.map(([x, z], i) => ({ id: i, x, z, r: 6, type: i % 2 ? 'ammo' : 'repair', t: 0 }));
    const clear = [{ x: 0, z: 0, r: 60 }, ...this.supplies.map((s) => ({ x: s.x, z: s.z, r: 45 }))];
    // ---- pontos de referência (fixos, com nome; visíveis de longe e no minimapa) ----
    const LM = [
      { id: 'arco', name: 'Arco do Caos', kind: 'arch', x: 1480, z: -320, ang: 0.6, gap: 14 },
      { id: 'agulhas', name: 'Agulhas de Pedra', kind: 'spires', x: -1450, z: -1150 },
      { id: 'morro', name: 'Morro do Vigia', kind: 'hill', x: -1350, z: 700, r: 130, hgt: 24 },
      { id: 'cratera', name: 'Cratera Gigante', kind: 'bigcrater', x: 520, z: 1420, r: 75, depth: 8 },
      { id: 'saltos', name: 'Parque de Saltos', kind: 'jumps', x: 0, z: -620, len: 260 },
    ];
    for (const L of LM) {
      this.landmarks.push(L);
      if (L.kind === 'hill') { addF({ kind: 'hill', x: L.x, z: L.z, r: L.r, hgt: L.hgt, len: L.r * 1.3 }); clear.push({ x: L.x, z: L.z, r: L.r * 1.2 }); }
      else if (L.kind === 'bigcrater') { addF({ kind: 'crater', x: L.x, z: L.z, r: L.r, depth: L.depth }); clear.push({ x: L.x, z: L.z, r: L.r * 1.7 }); }
      else if (L.kind === 'jumps') {
        // fila de 6 rampas grandes alternando a direção, com área livre para pegar embalo
        for (let k = 0; k < 6; k++) addF({ kind: 'ramp', x: L.x + (k % 2 ? 18 : -18), z: L.z - L.len / 2 + k * (L.len / 5), cx: 0, cz: k % 2 ? -1 : 1, len: 34, w: 8, hgt: 3.2 });
        clear.push({ x: L.x, z: L.z, r: L.len * 0.65 });
      }
      else clear.push({ x: L.x, z: L.z, r: 70 });
    }
    // crateras e rampas
    for (let n = 0; n < 70; n++) {
      const x = (R() * 2 - 1) * 2000, z = (R() * 2 - 1) * 2000;
      if (clear.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 40)) continue;
      if (R() < 0.45) addF({ kind: 'crater', x, z, r: 8 + R() * 14, depth: 1.2 + R() * 2.2 });
      else { const a = R() * Math.PI * 2; addF({ kind: 'ramp', x, z, cx: Math.cos(a), cz: Math.sin(a), len: 22 + R() * 18, w: 5 + R() * 4, hgt: 1.6 + R() * 1.8 }); }
    }
    // pilares do arco e agulhas (sólidos, altos, fora da disposição aleatória)
    const solid = (x, z, r, h, kind, lm) => { const rock = { x, z, r, size: 3, solid: true, h, rot: R() * 6.28, v: 0, kind, landmark: lm }; rock.y = this.baseHeight(x, z); this.rocks.push(rock); this.addToGrid(rock); return rock; };
    for (const L of this.landmarks) {
      if (L.kind === 'arch') { const px = Math.cos(L.ang), pz = Math.sin(L.ang); L.pillars = [solid(L.x + px * (L.gap / 2 + 4.5), L.z + pz * (L.gap / 2 + 4.5), 4.5, 16, 'pillar', L.id), solid(L.x - px * (L.gap / 2 + 4.5), L.z - pz * (L.gap / 2 + 4.5), 4.5, 16, 'pillar', L.id)]; }
      if (L.kind === 'spires') { L.pillars = []; for (let k = 0; k < 7; k++) { const a = k * 0.9 + R(), d = 18 + k * 9; L.pillars.push(solid(L.x + Math.cos(a) * d, L.z + Math.sin(a) * d, 2.6 + R() * 2, 18 + R() * 22, 'spire', L.id)); } }
    }
    // rochas: grupos nas regiões externas, isoladas no centro
    const tryRock = (x, z, r, size) => {
      if (Math.max(Math.abs(x), Math.abs(z)) > 2330) return false;
      if (clear.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + r)) return false;
      if (size > 0) for (const o of this.rocksNear(x, z, r + 14)) if (o.size > 0 && Math.hypot(o.x - x, o.z - z) < o.r + r + 11) return false; // corredores: ≥ 11 m entre sólidos
      const rock = { x, z, r, size, solid: size > 0, h: size === 2 ? r * (0.9 + R() * 0.7) : size === 1 ? r * (0.7 + R() * 0.5) : r * 0.6, rot: R() * 6.28, v: (R() * 4) | 0 };
      rock.y = this.baseHeight(x, z);
      this.rocks.push(rock); this.addToGrid(rock); return true;
    };
    for (let g = 0; g < 150; g++) {
      const ang = R() * Math.PI * 2, rad = 1150 + R() * 1150;
      const gx = Math.cos(ang) * rad, gz = Math.sin(ang) * rad;
      const n = 3 + ((R() * 6) | 0);
      for (let k = 0; k < n; k++) {
        const big = R() < 0.35;
        tryRock(gx + (R() * 2 - 1) * 55, gz + (R() * 2 - 1) * 55, big ? 3.5 + R() * 5 : 1.2 + R() * 1.6, big ? 2 : 1);
      }
      for (let k = 0; k < 8; k++) tryRock(gx + (R() * 2 - 1) * 80, gz + (R() * 2 - 1) * 80, 0.3 + R() * 0.5, 0);
    }
    for (let k = 0; k < 40; k++) { const x = (R() * 2 - 1) * 1000, z = (R() * 2 - 1) * 1000; tryRock(x, z, R() < 0.2 ? 3 + R() * 2 : 1 + R() * 1.4, R() < 0.2 ? 2 : 1); }
    for (let k = 0; k < 900; k++) { const x = (R() * 2 - 1) * 2300, z = (R() * 2 - 1) * 2300; tryRock(x, z, 0.25 + R() * 0.45, 0); }
    // pontos de reaparecimento validados: chão quase plano, longe de rochas sólidas e das bordas
    for (let k = 0; k < 400 && this.spawns.length < 64; k++) {
      const x = (R() * 2 - 1) * 1900, z = (R() * 2 - 1) * 1900;
      if (this.rocksNear(x, z, 16).some((o) => o.solid)) continue;
      const e = 3, sl = Math.max(Math.abs(this.height(x + e, z) - this.height(x - e, z)), Math.abs(this.height(x, z + e) - this.height(x, z - e))) / (2 * e);
      if (sl > 0.12) continue;
      this.spawns.push({ x, z, heading: R() * Math.PI * 2 });
    }
  }
  addToGrid(r) {
    const c = this.cell;
    for (let i = Math.floor((r.x - r.r) / c); i <= Math.floor((r.x + r.r) / c); i++) for (let j = Math.floor((r.z - r.r) / c); j <= Math.floor((r.z + r.r) / c); j++) {
      const k = i * 8192 + j; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(r);
    }
  }
  rocksNear(x, z, rad) {
    const c = this.cell, out = [], seen = new Set();
    for (let i = Math.floor((x - rad) / c); i <= Math.floor((x + rad) / c); i++) for (let j = Math.floor((z - rad) / c); j <= Math.floor((z + rad) / c); j++) {
      const a = this.grid.get(i * 8192 + j); if (!a) continue;
      for (const r of a) if (!seen.has(r)) { seen.add(r); out.push(r); }
    }
    return out;
  }

  // ---------- interface física ----------
  castRay(px, py, pz, dx, dy, dz, maxT, hint, out) {
    if (dy > -1e-4) return false;
    let t = (py - this.height(px, pz)) / -dy;
    for (let i = 0; i < 2; i++) t = (py - this.height(px + dx * t, pz + dz * t)) / -dy;
    if (t < 0 || t > maxT) return false;
    out.t = t;
    const x = px + dx * t, z = pz + dz * t;
    this.normal(x, z, out);
    const s = this.surface(x, z, this._s || (this._s = {}));
    out.surf = s.surf; out.gmul = s.rel * 0.8 / SURFACES[s.surf].grip; // aderência interpolada (terra = 0,8 do asfalto)
    return true;
  }
  normal(x, z, out) {
    const e = 0.35;
    const hx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e), hz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
    const l = Math.hypot(hx, 1, hz); out.nx = -hx / l; out.ny = 1 / l; out.nz = -hz / l;
    return out;
  }
  groundAt(x, z, hint, out) { out.h = this.height(x, z); this.normal(x, z, out); out.surf = SURF.dirt; return out; }
  // rochas médias/grandes e o limite do mapa como paredes
  wallCheck(x, z, hint, out) {
    const lim = HALF - 30;
    if (Math.abs(x) > lim || Math.abs(z) > lim) {
      const ax = Math.abs(x) - lim, az = Math.abs(z) - lim;
      if (ax > az) { out.pen = ax; out.nx = -Math.sign(x); out.nz = 0; } else { out.pen = az; out.nx = 0; out.nz = -Math.sign(z); }
      return true;
    }
    const a = this.grid.get(Math.floor(x / this.cell) * 8192 + Math.floor(z / this.cell));
    if (!a) return false;
    for (const r of a) {
      if (!r.solid) continue;
      const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz);
      if (d < r.r && d > 1e-4) { out.pen = r.r - d; out.nx = dx / d; out.nz = dz / d; return true; }
    }
    return false;
  }
  // linha de visada (rochas sólidas e relevo) entre dois pontos 3D
  lineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 1) return true;
    const n = Math.min(40, Math.ceil(L / 12));
    for (let i = 1; i < n; i++) { const t = i / n, x = ax + dx * t, z = az + dz * t, y = ay + (by - ay) * t; if (this.height(x, z) > y - 0.3) return false; }
    for (const r of this.rocksNear((ax + bx) / 2, (az + bz) / 2, L / 2 + 8)) {
      if (!r.solid) continue;
      const t = Math.max(0, Math.min(1, ((r.x - ax) * dx + (r.z - az) * dz) / (L * L)));
      const px = ax + dx * t, pz = az + dz * t, y = ay + (by - ay) * t;
      if (Math.hypot(px - r.x, pz - r.z) < r.r * 0.9 && y < r.y + r.h) return false;
    }
    return true;
  }
  // nome da região (aparece no HUD ao entrar)
  regionAt(x, z) {
    for (const L of this.landmarks) if (Math.hypot(x - L.x, z - L.z) < (L.r ? L.r * 1.2 : L.len ? L.len * 0.6 : 90)) return L.name;
    if (Math.hypot(x, z) < 900) return 'Planície Central';
    const a = Math.atan2(z, x);
    return a > 2.36 || a < -2.36 ? 'Vale Oeste' : a > 0.79 ? 'Dunas do Norte' : a > -0.79 ? 'Savana Leste' : 'Pedreira do Sul';
  }
  // distância ao limite (para o aviso de retorno)
  edgeDist(x, z) { return HALF - 120 - Math.max(Math.abs(x), Math.abs(z)); }

  // compatibilidade com a interface de "pista" usada pelo jogo (efeitos, áudio)
  inZone() { return false; }
}

// ---------- validação: nenhuma região acessível isolada; suprimentos com acesso; fração livre ----------
export function validateArena(A, step = 10) {
  const N = Math.floor((2 * 2200) / step), off = -2200;
  const blocked = new Uint8Array(N * N);
  let solidCells = 0, steep = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = off + (i + 0.5) * step, z = off + (j + 0.5) * step;
    const sol = A.rocksNear(x, z, step).some((r) => r.solid && Math.hypot(r.x - x, r.z - z) < r.r + step * 0.5);
    const e = step / 2, sl = Math.max(Math.abs(A.height(x + e, z) - A.height(x - e, z)), Math.abs(A.height(x, z + e) - A.height(x, z - e))) / step;
    if (sol) solidCells++;
    if (sl > 0.45) steep++;
    blocked[i * N + j] = sol || sl > 0.6 ? 1 : 0;
  }
  // inundação a partir do centro
  const seen = new Uint8Array(N * N), q = [];
  const c0 = (N >> 1) * N + (N >> 1); q.push(c0); seen[c0] = 1;
  while (q.length) { const k = q.pop(), i = (k / N) | 0, j = k % N; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue; const kk = a * N + b; if (!seen[kk] && !blocked[kk]) { seen[kk] = 1; q.push(kk); } } }
  let free = 0, reached = 0; for (let k = 0; k < N * N; k++) if (!blocked[k]) { free++; if (seen[k]) reached++; }
  const idx = (x, z) => Math.floor((x - off) / step) * N + Math.floor((z - off) / step);
  return {
    cells: N * N, solidFrac: solidCells / (N * N), steepFrac: steep / (N * N), freeFrac: free / (N * N),
    reachableOfFree: reached / free, suppliesReachable: A.supplies.every((s) => seen[idx(s.x, s.z)]), spawns: A.spawns.length,
    spawnsReachable: A.spawns.filter((s) => seen[idx(s.x, s.z)]).length,
  };
}
