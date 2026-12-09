// Kit de modelagem procedural dos personagens.
// Tudo é gerado em código: geometria facetada (low-poly estilizado, normais por face), malhas com
// esqueleto (SkinnedMesh) que compartilham um único Skeleton, pesos de pele automáticos por distância
// aos segmentos dos ossos, e "superfícies paramétricas" (surf) para assentar sobre qualquer peça
// frisos luminosos, rachaduras e veias que acompanham a curvatura.
import * as THREE from 'three';

export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const gauss = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
/** diferença angular em (-π, π] */
export const adiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d <= -Math.PI) d += TAU; return d; };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

/** gerador pseudoaleatório determinístico (xorshift32) */
export function rng(seed = 1) {
  let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 0x9e3779b9;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** ruído por hash da posição: vértices coincidentes recebem sempre o mesmo valor (sem rachar a malha) */
export function hnoise(x, y, z, k = 0) {
  const q = (n) => Math.round(n * 2e3) / 2e3;
  const h = Math.sin(q(x) * 127.1 + q(y) * 311.7 + q(z) * 74.7 + k * 19.19) * 43758.5453;
  return h - Math.floor(h);
}
export function jitter(p, amt, k = 0) {
  if (!amt) return p;
  const x = p.x, y = p.y, z = p.z;
  p.x += (hnoise(x, y, z, k) - 0.5) * 2 * amt;
  p.y += (hnoise(x, y, z, k + 1) - 0.5) * 2 * amt;
  p.z += (hnoise(x, y, z, k + 2) - 0.5) * 2 * amt;
  return p;
}

// ---------------------------------------------------------------------------------------------
// Sopa de triângulos com orientação automática: cada face recebe um ponto "interno" de referência e
// é virada para que a normal aponte para fora dele.
export class Soup {
  constructor() { this.p = []; }
  _push(a, b, c) { this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); }
  tri(a, b, c, hint, inward = false) {
    if (hint) {
      _a.subVectors(b, a); _b.subVectors(c, a); _a.cross(_b);
      _c.set((a.x + b.x + c.x) / 3 - hint.x, (a.y + b.y + c.y) / 3 - hint.y, (a.z + b.z + c.z) / 3 - hint.z);
      let d = _a.dot(_c); if (inward) d = -d;
      if (d < 0) { this._push(a, c, b); return; }
    }
    this._push(a, b, c);
  }
  quad(a, b, c, d, hint, inward = false) {
    let flip = false;
    if (hint) {
      _a.subVectors(c, a); _b.subVectors(d, b); _a.cross(_b); // normal pela diagonal (robusta em quads tortos)
      _c.set((a.x + b.x + c.x + d.x) / 4 - hint.x, (a.y + b.y + c.y + d.y) / 4 - hint.y, (a.z + b.z + c.z + d.z) / 4 - hint.z);
      let dd = _a.dot(_c); if (inward) dd = -dd;
      flip = dd < 0;
    }
    if (flip) { this._push(a, c, b); this._push(a, d, c); } else { this._push(a, b, c); this._push(a, c, d); }
  }
  get count() { return this.p.length / 9; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.computeVertexNormals();
    return g;
  }
}

// ---------------------------------------------------------------------------------------------
// Superfície paramétrica sobre uma sequência de anéis (u = volta, v = ao longo dos anéis).
export function ringSurf(rings, centers, closedU = true) {
  const R = rings.length, n = rings[0].length;
  const P = (u, v, out) => {
    const fv = clamp(v, 0, 1) * (R - 1), i = Math.min(R - 2, Math.floor(fv)), tv = fv - i;
    let fu = closedU ? (((u % 1) + 1) % 1) * n : clamp(u, 0, 1) * (n - 1);
    let j = Math.floor(fu), tu = fu - j;
    if (!closedU && j >= n - 1) { j = n - 2; tu = 1; }
    const j2 = closedU ? (j + 1) % n : j + 1; j %= n;
    const a = rings[i][j], b = rings[i][j2], c = rings[i + 1][j], d = rings[i + 1][j2];
    out.set(
      lerp(lerp(a.x, b.x, tu), lerp(c.x, d.x, tu), tv),
      lerp(lerp(a.y, b.y, tu), lerp(c.y, d.y, tu), tv),
      lerp(lerp(a.z, b.z, tu), lerp(c.z, d.z, tu), tv));
    return out;
  };
  const C = (v, out) => { const fv = clamp(v, 0, 1) * (R - 1), i = Math.min(R - 2, Math.floor(fv)); return out.copy(centers[i]).lerp(centers[i + 1], fv - i); };
  return (u, v) => {
    const p = P(u, v, v3()), e = 1e-3;
    const du = P(u + e, v, v3()).sub(P(u - e, v, v3()));
    const dv = P(u, Math.min(1, v + e), v3()).sub(P(u, Math.max(0, v - e), v3()));
    const nrm = du.cross(dv).normalize();
    if (nrm.dot(_d.subVectors(p, C(v, v3()))) < 0) nrm.negate();
    return { p, n: nrm };
  };
}

/** costura uma sequência de anéis (cada um um array de Vector3 com o mesmo número de pontos) */
export function loft(rings, centers, { cap0 = true, cap1 = true, closedU = true, soup = null, apex0 = 0, apex1 = 0 } = {}) {
  const S = soup || new Soup();
  const R = rings.length, n = rings[0].length;
  const m = closedU ? n : n - 1;
  for (let i = 0; i < R - 1; i++) {
    const h = centers[i].clone().lerp(centers[i + 1], 0.5);
    for (let j = 0; j < m; j++) { const j2 = (j + 1) % n; S.quad(rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j], h); }
  }
  const cap = (ring, c, dir, apex) => {
    const ctr = ring.reduce((s, p) => s.add(p), v3()).multiplyScalar(1 / ring.length);
    const rad = ring.reduce((s, p) => s + p.distanceTo(ctr), 0) / ring.length;
    const tip = ctr.clone().addScaledVector(dir, -apex);
    const hint = ctr.clone().addScaledVector(dir, Math.max(rad, 0.002));
    for (let j = 0; j < n; j++) S.tri(ring[j], ring[(j + 1) % n], tip, hint);
  };
  if (closedU) {
    if (cap0 && R > 1) cap(rings[0], centers[0], centers[1].clone().sub(centers[0]).normalize(), apex0);
    if (cap1 && R > 1) cap(rings[R - 1], centers[R - 1], centers[R - 2].clone().sub(centers[R - 1]).normalize(), apex1);
  }
  return { soup: S, rings, centers, surf: ringSurf(rings, centers, closedU), get geo() { return S.geometry(); } };
}

/** anel horizontal (no plano XZ): θ=0 → +X, θ=π/2 → +Z (frente). rzF/rzB = raio frontal/traseiro */
export function hring(c, rx, rzF, rzB, n, { f, dy, sq = 0, jit = 0, k = 0, rot = 0 } = {}) {
  const pts = [];
  for (let j = 0; j < n; j++) {
    const t = j / n * TAU + rot;
    let cx = Math.cos(t), sz = Math.sin(t);
    if (sq) { cx = Math.sign(cx) * Math.abs(cx) ** (1 - sq); sz = Math.sign(sz) * Math.abs(sz) ** (1 - sq); }
    const ff = f ? f(t) : 1;
    const p = v3(c.x + cx * rx * ff, c.y + (dy ? dy(t) : 0), c.z + sz * (sz > 0 ? rzF : rzB) * ff);
    pts.push(jitter(p, jit, k));
  }
  return pts;
}

/** loft de anéis horizontais: defs = [[y, rx, rzF, rzB, (cz), (cx)], ...] */
export function hloft(defs, n, opts = {}) {
  const rings = [], centers = [];
  defs.forEach((d, i) => {
    const c = v3(d[5] || 0, d[0], d[4] || 0);
    centers.push(c);
    rings.push(hring(c, d[1], d[2], d[3], n, { ...opts, f: opts.f ? (t) => opts.f(t, i, d) : null, dy: opts.dy ? (t) => opts.dy(t, i, d) : null, k: (opts.k || 0) + i * 3 }));
  });
  return loft(rings, centers, opts);
}

/** quadros de transporte paralelo ao longo de um caminho */
export function frames(path, up = v3(0, 0, 1)) {
  const T = path.map((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    return b.clone().sub(a).normalize();
  });
  const X = [], Y = [];
  let x = up.clone().addScaledVector(T[0], -up.dot(T[0]));
  if (x.lengthSq() < 1e-8) x = v3(1, 0, 0).addScaledVector(T[0], -T[0].x);
  x.normalize();
  for (let i = 0; i < path.length; i++) {
    x.addScaledVector(T[i], -x.dot(T[i])).normalize();
    X.push(x.clone()); Y.push(T[i].clone().cross(x).normalize());
  }
  return { T, X, Y };
}

/**
 * Tubo ao longo de um caminho. radii[i] = r | [rx, ry]. θ=0 aponta para o vetor `up` projetado.
 * shape(θ, i) multiplica o raio (saliências, arestas, quinas).
 */
export function tube(path, radii, { n = 8, up = v3(0, 0, 1), shape, rot = 0, jit = 0, k = 0, cap0 = true, cap1 = true, soup, apex0 = 0, apex1 = 0, offset } = {}) {
  const F = frames(path, up);
  const rings = [], centers = [];
  path.forEach((c, i) => {
    const r = radii[Math.min(i, radii.length - 1)];
    const rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r;
    const ring = [];
    for (let j = 0; j < n; j++) {
      const t = j / n * TAU + rot;
      const f = shape ? shape(t, i, path.length) : 1;
      const p = c.clone().addScaledVector(F.X[i], Math.cos(t) * rx * f).addScaledVector(F.Y[i], Math.sin(t) * ry * f);
      if (offset) offset(p, t, i, F);
      ring.push(jitter(p, jit * Math.min(1, (rx + ry) * 6), k + i * 3));
    }
    rings.push(ring); centers.push(c.clone());
  });
  return { ...loft(rings, centers, { cap0, cap1, soup, apex0, apex1 }), frames: F };
}

/** chifre / espinho: ponta afiada, curvatura quadrática (bend) */
export function horn(base, dir, len, r, { n = 5, segs = 4, bend = v3(), r1 = 0, flat = 1, up, rot = 0, pow = 1, jit = 0, k = 0, soup } = {}) {
  const d = dir.clone().normalize();
  const path = [], radii = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    path.push(base.clone().addScaledVector(d, len * t).addScaledVector(bend, t * t));
    const rr = lerp(r, r1, t ** pow) * (i === segs && !r1 ? 0 : 1);
    radii.push([rr, rr * flat]);
  }
  return tube(path, radii, { n, up: up || (Math.abs(d.y) > 0.9 ? v3(0, 0, 1) : v3(0, 1, 0)), rot, cap0: true, cap1: !!r1, jit, k, soup });
}

/** elipsoide facetado (icosaedro subdividido) com deformação opcional; retorna também uma surf */
export function blob(c, r, { detail = 1, jit = 0, k = 0, deform, q } = {}) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position;
  const p = v3(), dir = v3();
  for (let i = 0; i < pos.count; i++) {
    dir.fromBufferAttribute(pos, i).normalize();
    p.set(dir.x * r[0], dir.y * r[1], dir.z * r[2]);
    if (jit) p.addScaledVector(v3(hnoise(dir.x, dir.y, dir.z, k) - 0.5, hnoise(dir.x, dir.y, dir.z, k + 1) - 0.5, hnoise(dir.x, dir.y, dir.z, k + 2) - 0.5), 2 * jit);
    if (deform) deform(p, dir);
    if (q) p.applyQuaternion(q);
    p.add(c);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  const surf = (u, v) => {
    const t = u * TAU, f = (v - 0.5) * Math.PI;
    const d = v3(Math.cos(f) * Math.cos(t), Math.sin(f), Math.cos(f) * Math.sin(t));
    const pp = v3(d.x * r[0], d.y * r[1], d.z * r[2]);
    const nn = v3(d.x / r[0], d.y / r[1], d.z / r[2]).normalize();
    if (deform) deform(pp, d);
    if (q) { pp.applyQuaternion(q); nn.applyQuaternion(q); }
    return { p: pp.add(c), n: nn };
  };
  return { geo: g, surf };
}

/**
 * Casca de elipsoide com espessura (placas de armadura, ombreiras, joelheiras).
 * u percorre th (ângulo em torno de Y), v percorre ph (latitude). deform(p, u, v) no espaço local.
 */
export function shell({ c, r, th = [0, TAU], ph = [-Math.PI / 2, Math.PI / 2], nu = 12, nv = 6, thick = 0.02, q, jit = 0, k = 0, deform, closedU = false }) {
  const S = new Soup();
  const avg = (r[0] + r[1] + r[2]) / 3;
  const P = (u, v, kk = 1) => {
    const t = th[0] + (th[1] - th[0]) * u, f = ph[0] + (ph[1] - ph[0]) * v;
    const p = v3(Math.cos(f) * Math.cos(t) * r[0] * kk, Math.sin(f) * r[1] * kk, Math.cos(f) * Math.sin(t) * r[2] * kk);
    if (deform) deform(p, u, v);
    if (q) p.applyQuaternion(q);
    return p.add(c);
  };
  const O = [], I = [];
  const kin = 1 - thick / avg;
  for (let i = 0; i <= nu; i++) {
    O.push([]); I.push([]);
    for (let j = 0; j <= nv; j++) {
      const o = P(i / nu, j / nv), inn = P(i / nu, j / nv, kin);
      if (jit) { const before = o.clone(); jitter(o, jit, k); inn.add(o.clone().sub(before)); }
      O[i].push(o); I[i].push(inn);
    }
  }
  if (closedU) { O[nu] = O[0]; I[nu] = I[0]; }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    S.quad(O[i][j], O[i + 1][j], O[i + 1][j + 1], O[i][j + 1], c);
    S.quad(I[i][j], I[i + 1][j], I[i + 1][j + 1], I[i][j + 1], c, true);
  }
  for (let i = 0; i < nu; i++) {
    S.quad(O[i][0], O[i + 1][0], I[i + 1][0], I[i][0], O[i][1]);
    S.quad(O[i][nv], O[i + 1][nv], I[i + 1][nv], I[i][nv], O[i][nv - 1]);
  }
  if (!closedU) for (let j = 0; j < nv; j++) {
    S.quad(O[0][j], O[0][j + 1], I[0][j + 1], I[0][j], O[1][j]);
    S.quad(O[nu][j], O[nu][j + 1], I[nu][j + 1], I[nu][j], O[nu - 1][j]);
  }
  const surf = (u, v) => {
    const p = P(u, v), e = 1e-3;
    const du = P(Math.min(1, u + e), v).sub(P(Math.max(0, u - e), v));
    const dv = P(u, Math.min(1, v + e)).sub(P(u, Math.max(0, v - e)));
    const n = du.cross(dv).normalize();
    if (n.dot(_d.subVectors(p, c)) < 0) n.negate();
    return { p, n };
  };
  return { soup: S, surf, O, get geo() { return S.geometry(); } };
}

/**
 * Painel: contorno 2D extrudado (espessura), opcionalmente curvado em torno de um eixo vertical
 * (raio bend) e posicionado por (pos, quaternion). surf cobre a face frontal (u,v na caixa do contorno).
 */
export function panel(outline, { thick = 0.015, bend = 0, pos = v3(), q = new THREE.Quaternion(), bevel = 0.004 } = {}) {
  const S = new Soup();
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const map = (x, y, z) => {
    let p;
    if (bend) { const a = x / bend; p = v3(Math.sin(a) * (bend + z), y, Math.cos(a) * (bend + z) - bend); } else p = v3(x, y, z);
    return p.applyQuaternion(q).add(pos);
  };
  const ctr2 = [(x0 + x1) / 2, (y0 + y1) / 2];
  const inset = outline.map(([x, y]) => { const dx = ctr2[0] - x, dy = ctr2[1] - y, l = Math.hypot(dx, dy) || 1; return [x + dx / l * bevel, y + dy / l * bevel]; });
  const tris = THREE.ShapeUtils.triangulateShape(inset.map(([x, y]) => new THREE.Vector2(x, y)), []);
  const front = inset.map(([x, y]) => map(x, y, thick / 2 + bevel * 0.6)), back = inset.map(([x, y]) => map(x, y, -thick / 2));
  const midF = outline.map(([x, y]) => map(x, y, thick / 2)), midB = outline.map(([x, y]) => map(x, y, -thick / 2));
  const inner = map(ctr2[0], ctr2[1], 0);
  const fh = map(ctr2[0], ctr2[1], -thick * 4), bh = map(ctr2[0], ctr2[1], thick * 4);
  for (const [a, b, c] of tris) { S.tri(front[a], front[b], front[c], fh); S.tri(back[a], back[b], back[c], bh); }
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    S.quad(front[i], front[j], midF[j], midF[i], inner);
    S.quad(midF[i], midF[j], midB[j], midB[i], inner);
  }
  const surf = (u, v) => {
    const x = lerp(x0, x1, u), y = lerp(y0, y1, v), e = 1e-3;
    const p = map(x, y, thick / 2 + bevel * 0.6);
    const n = map(x, y, thick).sub(map(x, y, 0)).normalize();
    void e;
    return { p, n };
  };
  const edge = (t) => { // ponto do contorno (t em 0..1 ao longo do perímetro) como uv
    const L = []; let tot = 0;
    for (let i = 0; i < n; i++) { const a = outline[i], b = outline[(i + 1) % n]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); L.push(l); tot += l; }
    let d = (((t % 1) + 1) % 1) * tot;
    for (let i = 0; i < n; i++) { if (d <= L[i]) { const a = outline[i], b = outline[(i + 1) % n], s = d / L[i]; return [(lerp(a[0], b[0], s) - x0) / (x1 - x0), (lerp(a[1], b[1], s) - y0) / (y1 - y0)]; } d -= L[i]; }
    return [0, 0];
  };
  return { soup: S, surf, edge, get geo() { return S.geometry(); } };
}

/**
 * Fita elevada sobre uma surf (frisos, rachaduras, veias): seção trapezoidal (topo + laterais),
 * largura w → w1 ao longo do caminho uv.
 */
export function ribbon(surf, uv, { w = 0.012, w1, lift = -0.0015, h = 0.0045, soup } = {}) {
  const S = soup || new Soup();
  const N = uv.length; if (N < 2) return S;
  const s = uv.map(([u, v]) => surf(u, v));
  const W1 = w1 ?? w;
  const pts = s.map(({ p, n }, i) => {
    const t = s[Math.min(N - 1, i + 1)].p.clone().sub(s[Math.max(0, i - 1)].p);
    const side = n.clone().cross(t).normalize();
    const wi = lerp(w, W1, i / (N - 1)) / 2;
    const base = p.clone().addScaledVector(n, lift), top = p.clone().addScaledVector(n, lift + h);
    return { bl: base.clone().addScaledVector(side, -wi), br: base.clone().addScaledVector(side, wi), tl: top.clone().addScaledVector(side, -wi * 0.72), tr: top.clone().addScaledVector(side, wi * 0.72), p, mid: p.clone().addScaledVector(n, lift + h * 0.4) };
  });
  for (let i = 0; i < N - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const hint = a.mid.clone().lerp(b.mid, 0.5);
    S.quad(a.tl, a.tr, b.tr, b.tl, a.p.clone().lerp(b.p, 0.5).addScaledVector(surf(...uv[i]).n, -0.01));
    S.quad(a.bl, a.tl, b.tl, b.bl, hint);
    S.quad(a.tr, a.br, b.br, b.tr, hint);
  }
  const e0 = pts[0], e1 = pts[N - 1];
  S.quad(e0.bl, e0.br, e0.tr, e0.tl, pts[1].mid);
  S.quad(e1.bl, e1.br, e1.tr, e1.tl, pts[N - 2].mid);
  return S;
}

/** caminho de rachadura com ramificações, medido em metros (su, sv = tamanho da surf em u e v) */
export function crackPaths(rand, u0, v0, ang, len, { su = 1, sv = 1, seg = 0.025, jag = 0.7, branch = 0.3, depth = 2 } = {}) {
  const out = [];
  const walk = (u, v, a, L, d) => {
    const pts = [[u, v]];
    const steps = Math.max(2, Math.round(L / seg));
    for (let i = 0; i < steps; i++) {
      a += (rand() - 0.5) * jag;
      u += Math.cos(a) * L / steps / su; v += Math.sin(a) * L / steps / sv;
      v = clamp(v, 0.01, 0.99);
      pts.push([u, v]);
      if (d > 0 && i > 0 && i < steps - 1 && rand() < branch) walk(u, v, a + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.6), L * (0.3 + rand() * 0.3), d - 1);
    }
    out.push({ pts, d });
  };
  walk(u0, v0, ang, len, depth);
  return out;
}

/** rachaduras/veias luminosas sobre uma surf */
export function cracks(surf, rand, list, { w = 0.009, h = 0.004, su = 1, sv = 1, soup } = {}) {
  const S = soup || new Soup();
  for (const c of list) {
    const paths = crackPaths(rand, c[0], c[1], c[2], c[3], { su, sv, depth: c[4] ?? 2, branch: c[5] ?? 0.3, jag: c[6] ?? 0.7 });
    for (const p of paths) { const ww = w * (p.d === (c[4] ?? 2) ? 1 : 0.65 ** ((c[4] ?? 2) - p.d)); ribbon(surf, p.pts, { w: ww, w1: ww * 0.12, h, soup: S }); }
  }
  return S;
}

/** remove triângulos cujo centróide satisfaz pred(centroid) */
export function cut(geo, pred) {
  const p = geo.attributes.position.array, out = [];
  const c = v3();
  for (let i = 0; i < p.length; i += 9) {
    c.set((p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 1] + p[i + 4] + p[i + 7]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3);
    if (!pred(c)) for (let k = 0; k < 9; k++) out.push(p[i + k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

/** aplica uma função a cada vértice (deformações escultóricas) */
export function sculpt(geo, fn) {
  const pos = geo.attributes.position, p = v3();
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); fn(p); pos.setXYZ(i, p.x, p.y, p.z); }
  geo.computeVertexNormals();
  return geo;
}

/** espelha geometria em X (inverte o enrolamento para manter as normais para fora) */
export function mirrorX(geo) {
  const g = geo.clone(); const a = g.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) a[i] = -a[i];
  for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------------------------
// Esqueleto e montagem
export class Rig {
  /** defs: [{ name, parent, p:[x,y,z], tail?:[x,y,z] }] — todos os ossos com rotação de repouso identidade */
  constructor(defs) {
    this.map = new Map(); this.list = [];
    for (const d of defs) {
      const b = new THREE.Bone(); b.name = d.name;
      const head = v3(...d.p);
      const par = d.parent ? this.map.get(d.parent) : null;
      if (d.parent && !par) throw new Error('osso pai inexistente: ' + d.parent);
      b.position.copy(par ? head.clone().sub(par.head) : head);
      if (par) par.bone.add(b);
      const e = { name: d.name, bone: b, head, parent: par, children: [], tail: d.tail ? v3(...d.tail) : null };
      if (par) par.children.push(e);
      this.map.set(d.name, e); this.list.push(e);
    }
    for (const e of this.list) if (!e.tail) {
      e.tail = e.children.length ? e.children[0].head.clone()
        : e.parent ? e.head.clone().add(e.head.clone().sub(e.parent.head).multiplyScalar(0.5)) : e.head.clone().add(v3(0, 0.1, 0));
    }
    this.index = new Map(this.list.map((e, i) => [e.name, i]));
    this.bones = this.list.map((e) => e.bone);
  }
  get(name) { const e = this.map.get(name); if (!e) throw new Error('osso inexistente: ' + name); return e; }
  head(name) { return this.get(name).head.clone(); }
  tail(name) { return this.get(name).tail.clone(); }
  segDist(name, p) {
    const e = this.get(name);
    _a.subVectors(e.tail, e.head); const L2 = _a.lengthSq();
    const t = L2 > 0 ? clamp(_b.subVectors(p, e.head).dot(_a) / L2, 0, 1) : 0;
    return _c.copy(e.head).addScaledVector(_a, t).distanceTo(p);
  }
  /** pesos automáticos: ossos equidistantes dividem a influência (juntas), suavidade em metros */
  auto(p, names, soft = 0.035) {
    const d = names.map((n) => this.segDist(n, p));
    const dmin = Math.min(...d);
    const w = d.map((x) => Math.exp(-(((x - dmin) / soft) ** 2)));
    return names.map((n, i) => [n, w[i]]);
  }
}

const tmpColor = new THREE.Color();
export class Builder {
  constructor(rig) { this.rig = rig; this.parts = []; }
  /**
   * geo: BufferGeometry ou {geo}/{soup}; mat: chave do material; skin: 'osso' | [[osso,w],...] |
   * {auto:[ossos], soft} | (p) => [[osso,w],...]; color: Color | hex | (p, i, geo) => Color
   */
  add(geo, mat, skin, color = 0xffffff, jit = 0.05) {
    if (geo instanceof Soup) geo = geo.geometry();
    else if (!geo.isBufferGeometry) geo = geo.soup ? geo.soup.geometry() : geo.geo;
    if (geo.index) geo = geo.toNonIndexed();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    this.parts.push({ geo, mat, skin, color: typeof color === 'number' ? new THREE.Color(color) : color, jit });
    return geo;
  }
  weightsFor(skin, p) {
    let list;
    if (typeof skin === 'string') list = [[skin, 1]];
    else if (Array.isArray(skin)) list = skin;
    else if (typeof skin === 'function') list = skin(p);
    else list = this.rig.auto(p, skin.auto, skin.soft);
    list = list.filter((x) => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = list.reduce((t, x) => t + x[1], 0) || 1;
    return list.map(([n, w]) => [this.rig.index.get(n) ?? (() => { throw new Error('osso inexistente: ' + n); })(), w / s]);
  }
  build(mats, name = 'personagem') {
    const group = new THREE.Group(); group.name = name;
    for (const e of this.rig.list) if (!e.parent) group.add(e.bone);
    group.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(this.rig.bones);
    const byMat = new Map();
    for (const part of this.parts) { if (!byMat.has(part.mat)) byMat.set(part.mat, []); byMat.get(part.mat).push(part); }
    const meshes = [];
    let tris = 0;
    const rand = rng(7);
    for (const [key, parts] of byMat) {
      const mat = mats[key]; if (!mat) throw new Error('material inexistente: ' + key);
      const hasFlame = parts.some((p) => p.geo.attributes.aFlame);
      const P = [], N = [], C = [], SI = [], SW = [], F = [];
      const p = v3();
      for (const part of parts) {
        const pos = part.geo.attributes.position, nor = part.geo.attributes.normal, fl = part.geo.attributes.aFlame;
        const cache = new Map();
        for (let i = 0; i < pos.count; i++) {
          if (i % 3 === 0) { // descarta triângulos degenerados (pontas de espinhos colapsadas)
            _a.fromBufferAttribute(pos, i); _b.fromBufferAttribute(pos, i + 1); _c.fromBufferAttribute(pos, i + 2);
            if (_b.sub(_a).cross(_c.sub(_a)).lengthSq() < 1e-14) { i += 2; continue; }
          }
          p.fromBufferAttribute(pos, i);
          P.push(p.x, p.y, p.z); _d.set(nor.getX(i), nor.getY(i), nor.getZ(i)); if (_d.lengthSq() < 1e-12) _d.set(0, 1, 0); _d.normalize(); N.push(_d.x, _d.y, _d.z);
          if (i % 3 === 0) part._f = 1 + (rand() - 0.5) * 2 * part.jit;
          const col = typeof part.color === 'function' ? part.color(p, i, part.geo) : part.color;
          tmpColor.copy(col).multiplyScalar(part._f);
          C.push(Math.min(1, tmpColor.r), Math.min(1, tmpColor.g), Math.min(1, tmpColor.b));
          const key2 = `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`;
          let w = cache.get(key2);
          if (!w) { w = this.weightsFor(part.skin, p); cache.set(key2, w); }
          for (let k = 0; k < 4; k++) { SI.push(w[k] ? w[k][0] : 0); SW.push(w[k] ? w[k][1] : 0); }
          if (hasFlame) { if (fl) F.push(fl.getX(i), fl.getY(i), fl.getZ(i)); else F.push(0, 0, 0); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
      if (hasFlame) g.setAttribute('aFlame', new THREE.Float32BufferAttribute(F, 3));
      tris += P.length / 9;
      g.computeBoundingSphere();
      const m = new THREE.SkinnedMesh(g, mat);
      m.name = `${name}_${key}`;
      m.castShadow = true; m.receiveShadow = key !== 'flame';
      m.frustumCulled = false;
      group.add(m);
      m.bind(skeleton, new THREE.Matrix4());
      meshes.push(m);
    }
    const rest = new Map(this.rig.list.map((e) => [e.name, e.bone.position.clone()]));
    return { group, skeleton, meshes, rest, tris, bones: this.rig.list.length };
  }
}

/** cor por gradiente de altura: stops = [[y, hex], ...] */
export function yGradient(stops) {
  const cs = stops.map(([y, c]) => [y, new THREE.Color(c)]);
  const out = new THREE.Color();
  return (p) => {
    if (p.y <= cs[0][0]) return out.copy(cs[0][1]);
    for (let i = 0; i < cs.length - 1; i++) if (p.y <= cs[i + 1][0]) return out.copy(cs[i][1]).lerp(cs[i + 1][1], (p.y - cs[i][0]) / (cs[i + 1][0] - cs[i][0]));
    return out.copy(cs[cs.length - 1][1]);
  };
}
