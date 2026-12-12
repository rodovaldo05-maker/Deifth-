// Kit de geometria hard-surface v2 (modelos dedicados): painéis em grade com bisel real que podem
// ser curvados/envolvidos em membros (sem rachaduras), loft de seções superelípticas para volumes
// estruturais, torno (lathe) com chanfros para juntas/discos, tubos e caixas chanfradas.
// Todas as funções retornam BufferGeometry não indexada com normais "vincadas" (bordas nítidas,
// superfícies suaves), prontas para virar peças individuais.
import * as THREE from 'three';

const lerp = (a, b, t) => a + (b - a) * t;
const CREASE = THREE.MathUtils.degToRad(32);

// valor por partes: número, função t->v, ou [[t,v],...] linear
export function pw(src, t) {
  if (typeof src === 'number') return src;
  if (typeof src === 'function') return src(t);
  if (t <= src[0][0]) return src[0][1];
  for (let i = 1; i < src.length; i++) if (t <= src[i][0]) { const a = src[i - 1], b = src[i]; return lerp(a[1], b[1], (t - a[0]) / ((b[0] - a[0]) || 1)); }
  return src[src.length - 1][1];
}

// normais vincadas com hash fino (0,1 mm): suaviza entre faces com ângulo < crease, ponderado por área
export function toCreasedNormals(geo, crease = CREASE) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position.array, cnt = p.length / 3, nt = cnt / 3;
  const fn = new Float32Array(nt * 3), fa = new Float32Array(nt);
  for (let t = 0; t < nt; t++) {
    const i = t * 9;
    const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2];
    const vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); fa[t] = l;
    if (l > 1e-12) { nx /= l; ny /= l; nz /= l; }
    fn[t * 3] = nx; fn[t * 3 + 1] = ny; fn[t * 3 + 2] = nz;
  }
  const H = 1e4, map = new Map(), keys = new Array(cnt);
  for (let v = 0; v < cnt; v++) {
    const k = Math.round(p[v * 3] * H) + ',' + Math.round(p[v * 3 + 1] * H) + ',' + Math.round(p[v * 3 + 2] * H);
    keys[v] = k; let a = map.get(k); if (!a) map.set(k, a = []); a.push((v / 3) | 0);
  }
  const cd = Math.cos(crease), nrm = new Float32Array(cnt * 3);
  for (let v = 0; v < cnt; v++) {
    const t0 = (v / 3) | 0; let x = 0, y = 0, z = 0;
    for (const t of map.get(keys[v])) {
      if (fa[t] <= 1e-12) continue;
      const d = fn[t0 * 3] * fn[t * 3] + fn[t0 * 3 + 1] * fn[t * 3 + 1] + fn[t0 * 3 + 2] * fn[t * 3 + 2];
      if (d >= cd || t === t0) { x += fn[t * 3] * fa[t]; y += fn[t * 3 + 1] * fa[t]; z += fn[t * 3 + 2] * fa[t]; }
    }
    const l = Math.hypot(x, y, z) || 1;
    nrm[v * 3] = x / l; nrm[v * 3 + 1] = y / l; nrm[v * 3 + 2] = z / l;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return out;
}

function finish(pos, idx, crease = CREASE) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const out = toCreasedNormals(g, crease);
  out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  return out;
}

// ---------------------------------------------------------------------------------------------
// Painel: placa sólida definida por bordas esquerda/direita em função da altura normalizada t.
// Espessura ao longo de +Z (verso em z=0, face em z=thick). Bisel real na borda frontal.
//   y0,y1      extensão vertical
//   l, r       borda esquerda/direita (x) — número | [[t,x]] | fn(t)
//   thick      espessura; bevel = largura do chanfro frontal
//   crown      abaulamento da face (m) no centro
//   wrap       raio de envolvimento em torno de um eixo vertical atrás do painel (curva em X)
//   wrapAxis   true: o eixo de envolvimento fica na origem (placas de membro em torno do eixo do osso)
//   zOff       deslocamento em Z antes das curvaturas (camadas concêntricas sobre outra placa)
//   bend       raio de curvatura vertical (curva em Y)
//   fn         deformador final (p:Vector3, s, t) -> void
// ---------------------------------------------------------------------------------------------
export function panel(o) {
  const nu = o.nu ?? 8, nv = o.nv ?? 8;
  const y0 = o.y0 ?? -0.05, y1 = o.y1 ?? 0.05;
  const L = o.l ?? -0.05, R = o.r ?? 0.05;
  const th = o.thick ?? 0.02, b = Math.min(o.bevel ?? th * 0.45, th * 0.9);
  const crown = o.crown ?? 0;
  const pos = [], idx = [], meta = [];
  const P = (x, y, z, s, t) => { pos.push(x, y, z); meta.push(s, t); return pos.length / 3 - 1; };
  const edge = (t, inset) => {
    let l = pw(L, t), r = pw(R, t);
    if (inset) { l += b; r -= b; if (l > r) { const m = (l + r) / 2; l = r = m; } }
    return [l, r];
  };
  // grades
  const F = [], K = [];
  for (let j = 0; j <= nv; j++) {
    F.push([]); K.push([]);
    const t = j / nv;
    const yF = lerp(y0 + b, y1 - b, t), yK = lerp(y0, y1, t);
    const [lf, rf] = edge(t, true), [lk, rk] = edge(t, false);
    for (let i = 0; i <= nu; i++) {
      const s = i / nu;
      const cz = crown * Math.sin(Math.PI * s) * Math.sin(Math.PI * t);
      F[j].push(P(lerp(lf, rf, s), yF, th + cz, s, t));
      K[j].push(P(lerp(lk, rk, s), yK, 0, s, t));
    }
  }
  // laço da borda (ordem anti-horária vista de +Z)
  const loop = [];
  for (let i = 0; i < nu; i++) loop.push([i, 0]);
  for (let j = 0; j < nv; j++) loop.push([nu, j]);
  for (let i = nu; i > 0; i--) loop.push([i, nv]);
  for (let j = nv; j > 0; j--) loop.push([0, j]);
  const E = loop.map(([i, j]) => { const k = K[j][i]; return P(pos[k * 3], pos[k * 3 + 1], th - b, i / nu, j / nv); });
  // faces
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = F[j][i], bb = F[j][i + 1], c = F[j + 1][i + 1], d = F[j + 1][i];
    idx.push(a, bb, c, a, c, d);
    const a2 = K[j][i], b2 = K[j][i + 1], c2 = K[j + 1][i + 1], d2 = K[j + 1][i];
    idx.push(a2, c2, b2, a2, d2, c2);
  }
  const n = loop.length;
  for (let k = 0; k < n; k++) {
    const k1 = (k + 1) % n;
    const [i0, j0] = loop[k], [i1, j1] = loop[k1];
    const f0 = F[j0][i0], f1 = F[j1][i1], k0v = K[j0][i0], k1v = K[j1][i1];
    idx.push(E[k], E[k1], f1, E[k], f1, f0);
    idx.push(k0v, k1v, E[k1], k0v, E[k1], E[k]);
  }
  // deformações
  const v = new THREE.Vector3();
  const yc = (y0 + y1) / 2;
  for (let q = 0; q < pos.length / 3; q++) {
    v.set(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]);
    const s = meta[q * 2], t = meta[q * 2 + 1];
    if (o.zOff) v.z += o.zOff;
    if (o.bend) { const Rv = pw(o.bend, s); const ang = (v.y - yc) / Rv, rad = Rv + v.z; v.y = yc + Math.sin(ang) * rad; v.z = Math.cos(ang) * rad - Rv; }
    if (o.wrap) { const Rw = pw(o.wrap, t); const ang = v.x / Rw, rad = Rw + v.z; v.x = Math.sin(ang) * rad; v.z = Math.cos(ang) * rad - (o.wrapAxis ? 0 : Rw); }
    if (o.fn) o.fn(v, s, t);
    pos[q * 3] = v.x; pos[q * 3 + 1] = v.y; pos[q * 3 + 2] = v.z;
  }
  return finish(pos, idx, o.crease ?? CREASE);
}

// Placa envolvendo um membro vertical: ângulos a0..a1 (rad, de +Z para +X), raio R(t), eixo na origem
export function wrapPlate(o) {
  const R = o.R, span = Math.abs(pw(o.a1, 0.5) - pw(o.a0, 0.5));
  const nu = o.nu ?? Math.max(4, Math.ceil(span / 0.11)), nv = o.nv ?? Math.min(16, Math.max(4, Math.ceil((o.y1 - o.y0) / 0.025)));
  const g = panel({ ...o, nu, nv, wrap: (t) => pw(R, t), wrapAxis: true,
    l: (t) => pw(o.a0, t) * pw(R, t), r: (t) => pw(o.a1, t) * pw(R, t) });
  return g;
}

// caixa chanfrada (centrada)
export function cbox(w, h, d, c = 0.008, o = {}) {
  const g = panel({ y0: -h / 2, y1: h / 2, l: -w / 2, r: w / 2, thick: d, bevel: c, nu: 1, nv: 1, ...o });
  g.translate(0, 0, -d / 2);
  return g;
}
// cunha/trapézio chanfrado: largura de baixo wb, de cima wt
export function trap(wb, wt, h, d, c = 0.006, o = {}) {
  const g = panel({ y0: -h / 2, y1: h / 2, l: [[0, -wb / 2], [1, -wt / 2]], r: [[0, wb / 2], [1, wt / 2]], thick: d, bevel: c, nu: 2, nv: 2, ...o });
  g.translate(0, 0, -d / 2);
  return g;
}

// ---------------------------------------------------------------------------------------------
// Loft de seções superelípticas ao longo de Y (volumes estruturais: tronco, coxa, canela...)
// sec: { y, w | [wl(+X), wr(-X)], d | [df(+Z), db(-Z)], x, z, n }
// ---------------------------------------------------------------------------------------------
export function loft(secs, o = {}) {
  const seg = o.seg ?? 24, sub = o.sub ?? 2, nDef = o.n ?? 3.2;
  const norm = (s) => ({
    y: s.y, x: s.x ?? 0, z: s.z ?? 0, n: s.n ?? nDef,
    wl: Array.isArray(s.w) ? s.w[0] : s.w, wr: Array.isArray(s.w) ? s.w[1] : s.w,
    df: Array.isArray(s.d) ? s.d[0] : s.d, db: Array.isArray(s.d) ? s.d[1] : s.d,
  });
  const S = secs.map(norm);
  // subdivisão Catmull-Rom para silhueta suave
  const keys = ['y', 'x', 'z', 'n', 'wl', 'wr', 'df', 'db'];
  const rings = [];
  for (let i = 0; i < S.length - 1; i++) {
    const p0 = S[Math.max(0, i - 1)], p1 = S[i], p2 = S[i + 1], p3 = S[Math.min(S.length - 1, i + 2)];
    const steps = o.smooth === false ? 1 : sub;
    for (let k = 0; k < steps; k++) {
      const t = k / steps, r = {};
      for (const key of keys) {
        const a = p0[key], b = p1[key], c = p2[key], d = p3[key];
        r[key] = 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      }
      if (key0(r)) rings.push(r);
    }
  }
  rings.push(S[S.length - 1]);
  const pos = [], idx = [];
  const ringPts = (r) => {
    const start = pos.length / 3;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const sa = Math.sin(a), ca = Math.cos(a), e = 2 / r.n;
      const ux = Math.sign(sa) * Math.abs(sa) ** e, uz = Math.sign(ca) * Math.abs(ca) ** e;
      pos.push(r.x + ux * (ux > 0 ? r.wl : r.wr), r.y, r.z + uz * (uz > 0 ? r.df : r.db));
    }
    return start;
  };
  const starts = rings.map(ringPts);
  for (let k = 0; k < rings.length - 1; k++) {
    const A = starts[k], B = starts[k + 1];
    const up = rings[k + 1].y > rings[k].y;
    for (let i = 0; i < seg; i++) {
      const i1 = (i + 1) % seg;
      if (up) idx.push(A + i, A + i1, B + i1, A + i, B + i1, B + i);
      else idx.push(A + i, B + i1, A + i1, A + i, B + i, B + i1);
    }
  }
  const capIn = o.capInset ?? 0.78, capH = o.capH ?? 0.012;
  const cap = (r, dir) => {
    // anel chanfrado + leque
    const rr = { ...r, y: r.y + dir * capH, wl: r.wl * capIn, wr: r.wr * capIn, df: r.df * capIn, db: r.db * capIn };
    const A = starts[rings.indexOf(r)], B = ringPts(rr);
    for (let i = 0; i < seg; i++) {
      const i1 = (i + 1) % seg;
      if (dir > 0) idx.push(A + i, A + i1, B + i1, A + i, B + i1, B + i);
      else idx.push(A + i, B + i1, A + i1, A + i, B + i, B + i1);
    }
    pos.push(rr.x, rr.y, rr.z); const c = pos.length / 3 - 1;
    for (let i = 0; i < seg; i++) { const i1 = (i + 1) % seg; if (dir > 0) idx.push(c, B + i, B + i1); else idx.push(c, B + i1, B + i); }
  };
  const asc = rings[rings.length - 1].y > rings[0].y;
  if (o.capBottom !== false) cap(rings[0], asc ? -1 : 1);
  if (o.capTop !== false) cap(rings[rings.length - 1], asc ? 1 : -1);
  return finish(pos, idx, o.crease ?? THREE.MathUtils.degToRad(40));
}
function key0() { return true; }

// ---------------------------------------------------------------------------------------------
// Torno: perfil [[r,y],...] de baixo para cima em torno de Y; axis 'x'|'y'|'z' reorienta
// ---------------------------------------------------------------------------------------------
export function lathe(profile, seg = 24, axis = 'y', o = {}) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg, o.phi0 ?? 0, o.phiLen ?? Math.PI * 2);
  if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
  const out = toCreasedNormals(g, o.crease ?? THREE.MathUtils.degToRad(35));
  out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  return out;
}
// disco de junta chanfrado (eixo dado): raio r, largura w, chanfro c
export function disc(r, w, c = 0.006, seg = 24, axis = 'x') {
  c = Math.min(c, r * 0.4, w * 0.45);
  return lathe([[0, -w / 2], [r - c, -w / 2], [r, -w / 2 + c], [r, w / 2 - c], [r - c, w / 2], [0, w / 2]], seg, axis);
}
// cilindro escalonado/ranhurado (cintura, punho): rings = [[r, h], ...] empilhados
export function stack(rings, seg = 24, axis = 'y') {
  const prof = []; let y = 0;
  const total = rings.reduce((a, r) => a + r[1], 0);
  y = -total / 2; prof.push([0, y]);
  for (const [r, h] of rings) { prof.push([r, y]); y += h; prof.push([r, y]); }
  prof.push([0, y]);
  return lathe(prof, seg, axis, { crease: THREE.MathUtils.degToRad(30) });
}
// parafuso sextavado
export function bolt(r = 0.008, h = 0.006) { return lathe([[0, 0], [r, 0], [r, h * 0.7], [r * 0.7, h], [0, h]], 6, 'z', { crease: 0.5 }); }

// tubo ao longo de pontos
export function tube(points, r = 0.01, segs = 16, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))));
  const g = new THREE.TubeGeometry(curve, segs, r, radial, false);
  const out = g.toNonIndexed(); out.deleteAttribute('uv'); out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2)); return out;
}

// ---------------------------------------------------------------------------------------------
// transformações utilitárias
// ---------------------------------------------------------------------------------------------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function xf(g, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], order = 'XYZ') {
  _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], order));
  _m.compose(new THREE.Vector3(...pos), _q, new THREE.Vector3(...(typeof scl === 'number' ? [scl, scl, scl] : scl)));
  g.applyMatrix4(_m);
  return g;
}
// orienta o eixo +Z do painel para a direção dir, com "cima" aproximado up
export function aim(g, pos, dir, up = [0, 1, 0]) {
  const z = new THREE.Vector3(...dir).normalize();
  const x = new THREE.Vector3(...up).cross(z).normalize();
  const y = z.clone().cross(x);
  _m.makeBasis(x, y, z).setPosition(...pos);
  g.applyMatrix4(_m);
  return g;
}
export function mirrorX(g) {
  const o = g.clone();
  const p = o.attributes.position, n = o.attributes.normal;
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
  const pa = p.array, na = n.array;
  for (let i = 0; i < p.count; i += 3) for (let j = 0; j < 3; j++) {
    let t = pa[(i + 1) * 3 + j]; pa[(i + 1) * 3 + j] = pa[(i + 2) * 3 + j]; pa[(i + 2) * 3 + j] = t;
    t = na[(i + 1) * 3 + j]; na[(i + 1) * 3 + j] = na[(i + 2) * 3 + j]; na[(i + 2) * 3 + j] = t;
  }
  return o;
}
