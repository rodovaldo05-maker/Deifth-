// Rosto facetado dos bípedes (Cavalo, Besta e Tigre nas formas humana e híbrida): olhos amendoados
// com esclera, íris, pupila, brilho e linha grossa da pálpebra; sobrancelhas em relevo; nariz com
// ponte, ponta, asas e narinas; lábios. Cada detalhe é projetado na superfície facetada REAL da cabeça
// (raio contra a malha), então não afunda entre as facetas nem flutua acima delas.
import * as THREE from 'three';
import { v3, TAU, Soup, clamp, lerp, ribbon } from './kit.js';

/** projeta (p, n) na malha facetada ao longo de -n; lift afasta o ponto da superfície pela normal suave */
export function makeSnap(geo) {
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const rc = new THREE.Raycaster(); rc.far = 0.14;
  const o = v3(), d = v3();
  return (p, n, lift = 0) => {
    o.copy(p).addScaledVector(n, 0.06); d.copy(n).negate();
    rc.set(o, d);
    const h = rc.intersectObject(mesh, false)[0];
    return { p: (h ? h.point.clone() : p.clone()).addScaledVector(n, lift), n: n.clone() };
  };
}

const inner = (pts) => pts.reduce((s, q) => s.add(q.p), v3()).multiplyScalar(1 / pts.length).addScaledVector(pts[0].n, -0.01);

/** malha de quads sobre linhas de pontos já projetados */
function grid(S, rows) {
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < rows[j].length - 1; i++) {
    const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i + 1], d = rows[j + 1][i];
    S.quad(a.p, b.p, c.p, d.p, inner([a, b, c, d]));
  }
  return S;
}

/** disco (elipse) em coordenadas locais, cada ponto passado por lim(x, y) antes de projetar */
function disk(S, P, cx, cy, rx, ry, lim, lift, segs = 12, rings = 2) {
  const c = P(...lim(cx, cy), lift);
  const R = [];
  for (let k = 1; k <= rings; k++) {
    const row = [];
    for (let i = 0; i <= segs; i++) { const f = (i % segs) / segs * TAU; row.push(P(...lim(cx + Math.cos(f) * rx * k / rings, cy + Math.sin(f) * ry * k / rings), lift)); }
    R.push(row);
  }
  for (let i = 0; i < segs; i++) S.tri(c.p, R[0][i].p, R[0][i + 1].p, inner([c]));
  for (let k = 0; k < rings - 1; k++) grid(S, [R[k], R[k + 1]]);
  return S;
}

/**
 * Ferramentas de rosto sobre uma cabeça feita com blob(). onHead(t, y) → {p, n} na superfície suave
 * (t = ângulo em torno de Y, y relativo ao centro da cabeça). rH = raio horizontal do rosto na altura
 * dos olhos (converte metros ao longo da superfície em ângulo).
 */
export function faceKit(B, head, onHead, { front = Math.PI / 2, rH = 0.09, bone = 'head' } = {}) {
  const snap = makeSnap(head.geo);
  /** ponto na superfície facetada: lado s, a = ângulo a partir da frente, y = altura */
  const at = (s, a, y, lift = 0) => { const r = onHead(front - s * a, y); return snap(r.p, r.n, lift); };
  /** superfície (u = metros na horizontal a partir do centro do rosto, v = altura) para ribbon() */
  const surf = (u, v) => at(1, u / rH, v);

  /**
   * Olho amendoado no lado s. x vai do canto interno (-W) ao externo (+W), em metros.
   * o = { a, y, W, H, low, tilt, sclera: [mat, cor], iris: [mat, cor, raio, dx, dy], pupil: [cor, 'round'|'slit', raio],
   *       core: [mat, raio], shine, lid: [cor, espessura], lower: cor }
   */
  function eye(s, o) {
    const { a, y, W = 0.016, H = 0.0095, low = 0.55, tilt = 0.12 } = o;
    const U = (x) => { const t = clamp(x / W, -1, 1); return H * (1 - t * t) ** 0.6 * (0.84 + 0.26 * t); };
    const L = (x) => { const t = clamp(x / W, -1, 1); return -H * low * (1 - t * t) ** 0.85; };
    const P = (x, yy, lift) => at(s, a + x / rH, y + yy + tilt * x, lift);
    const lim = (k) => (x, yy) => { const xx = clamp(x, -W * k, W * k); return [xx, clamp(yy, L(xx) * k, U(xx) * k)]; };
    // esclera
    const rows = [];
    for (let j = 0; j <= 3; j++) { const row = []; for (let i = 0; i <= 12; i++) { const x = lerp(-W, W, i / 12); row.push(P(x, lerp(L(x), U(x), j / 3), 0.0011)); } rows.push(row); }
    B.add(grid(new Soup(), rows), o.sclera[0], bone, o.sclera[1], 0);
    // íris, pupila, núcleo luminoso e brilho
    if (o.iris) {
      const [mat, col, r = H * 0.82, dx = W * 0.06, dy = H * 0.12] = o.iris;
      B.add(disk(new Soup(), P, dx, dy, r, r, lim(0.94), 0.0019), mat, bone, col, 0);
      if (o.pupil) {
        const [pc, kind = 'round', pr = r * 0.46] = o.pupil;
        const rx = kind === 'slit' ? pr * 0.36 : pr, ry = kind === 'slit' ? r * 0.98 : pr;
        B.add(disk(new Soup(), P, dx, dy, rx, ry, lim(0.92), 0.0026, 10, 1), 'skin', bone, pc, 0);
      }
      if (o.core) B.add(disk(new Soup(), P, dx, dy, o.core[1] ?? r * 0.42, o.core[1] ?? r * 0.42, lim(0.9), 0.0027, 8, 1), o.core[0], bone, 0xffffff, 0);
      if (o.shine) B.add(disk(new Soup(), P, dx - r * 0.34, dy + r * 0.36, r * 0.22, r * 0.22, lim(0.9), 0.0032, 6, 1), 'skin', bone, 0xffffff, 0);
    }
    // pálpebra de cima: traço grosso escuro que avança além do canto externo (asa)
    if (o.lid) {
      const [lc, th = 0.0034] = o.lid;
      const top = [], bot = [];
      for (let i = 0; i <= 14; i++) {
        const x = lerp(-W * 1.02, W * 1.22, i / 14);
        const yy = x > W ? U(W * 0.999) + (x - W) * 0.32 : U(x);
        const t = th * (0.5 + 0.7 * clamp((x + W) / (2 * W), 0, 1)) * (x > W ? 1 - (x - W) / (W * 0.22) * 0.85 : 1);
        bot.push(P(x, yy - t * 0.4, 0.0034)); top.push(P(x, yy + t * 0.6, 0.0034));
      }
      B.add(grid(new Soup(), [bot, top]), 'skin', bone, lc, 0);
    }
    if (o.lower) { // linha da pálpebra de baixo (metade externa)
      const top = [], bot = [];
      for (let i = 0; i <= 8; i++) { const x = lerp(-W * 0.2, W * 1.02, i / 8), yy = L(x), t = 0.0013 * (1 - 0.5 * Math.abs(i / 8 - 0.5)); bot.push(P(x, yy - t, 0.0016)); top.push(P(x, yy + t * 0.3, 0.0016)); }
      B.add(grid(new Soup(), [bot, top]), 'skin', bone, o.lower, 0);
    }
    return { U, L, P };
  }

  /** sobrancelha em relevo: pts = [[x, y], ...] do lado de dentro para fora (x em metros a partir do centro do rosto) */
  function brow(s, pts, { w = 0.012, w1 = 0.005, h = 0.0065, mat = 'hair', col = 0x111111 } = {}) {
    const uv = pts.map(([x, yy]) => [s * x, yy]);
    B.add(ribbon(surf, uv, { w, w1, h, lift: -0.001 }), mat, bone, col, 0.03);
  }

  /** nariz: ponte, ponta, asas e narinas. y0 = alto da ponte, y1 = base. k = escala (largura), out = projeção */
  function nose({ y0 = 0.03, tipY = -0.024, baseY = -0.036, k = 1, out = 1, col, dark = 0x2a1210, mat = 'skin', pad }) {
    const fwd = v3(0, 0, 1);
    const N = (x, yy, o) => { const r = at(1, (x * k) / rH, yy); return r.p.addScaledVector(fwd, o * out); };
    const S = new Soup(), hint = at(1, 0, (y0 + baseY) / 2).p.addScaledVector(fwd, -0.03);
    const pts = (sx) => ({
      B0: N(0, y0, 0.004), B1: N(0, lerp(y0, tipY, 0.5), 0.016), TIP: N(0, tipY, 0.03), C: N(0, baseY + 0.002, 0.016), U: N(0, baseY - 0.002, 0.001),
      S0: N(sx * 0.007, y0 - 0.004, 0.001), S1: N(sx * 0.0095, lerp(y0, tipY, 0.5), 0.006), TL: N(sx * 0.0085, tipY - 0.002, 0.023),
      AL: N(sx * 0.019, tipY - 0.004, 0.006), AB: N(sx * 0.012, baseY, 0.007), K: N(sx * 0.017, lerp(y0, tipY, 0.62), 0.0),
    });
    for (const sx of [1, -1]) {
      const q = pts(sx);
      S.tri(q.B0, q.S0, q.B1, hint); S.tri(q.S0, q.S1, q.B1, hint); S.tri(q.B1, q.S1, q.TL, hint); S.tri(q.B1, q.TL, q.TIP, hint);
      S.tri(q.S0, q.K, q.S1, hint); S.tri(q.S1, q.K, q.AL, hint); S.tri(q.S1, q.AL, q.TL, hint); S.tri(q.TL, q.AL, q.AB, hint);
      S.tri(q.TL, q.AB, q.C, hint); S.tri(q.TIP, q.TL, q.C, hint); S.tri(q.AB, q.U, q.C, hint); S.tri(q.K, q.AB, q.AL, hint);
      B.add(new THREE.SphereGeometry(1, 6, 3).scale(0.0038 * k, 0.0014, 0.0034).translate(...N(sx * 0.0068, baseY + 0.0006, 0.0078).toArray()), mat, bone, dark, 0);
    }
    B.add(S, mat, bone, col, 0.04);
    if (pad) B.add(new THREE.SphereGeometry(1, 7, 4).scale(0.0125 * k, 0.0068, 0.0062).translate(...N(0, tipY - 0.003, 0.026).toArray()), mat, bone, pad, 0.02); // almofada do focinho (felino)
  }

  /** boca fechada: traço escuro (cantos caídos = cara fechada) */
  function mouth({ y = -0.047, W = 0.025, frown = 0.003, th = 0.0032, col = 0x2a1210, lift = 0.0012 }) {
    const top = [], bot = [];
    for (let i = 0; i <= 12; i++) {
      const x = lerp(-W, W, i / 12), t = x / W, yy = y - frown * t * t + 0.0008 * (1 - t * t), w = th * (1 - 0.55 * t * t);
      bot.push(at(1, x / rH, yy - w * 0.5, lift)); top.push(at(1, x / rH, yy + w * 0.5, lift));
    }
    B.add(grid(new Soup(), [bot, top]), 'skin', bone, col, 0);
  }

  return { snap, at, surf, eye, brow, nose, mouth };
}

/** lábio de baixo: lente em relevo sobre outra malha (a mandíbula), via snap próprio */
export function lowerLip(B, jawGeo, { c, W = 0.022, H = 0.006, bulge = 0.003, col, bone = 'jaw', mat = 'skin' }) {
  const snap = makeSnap(jawGeo);
  const rows = [];
  for (let j = 0; j <= 3; j++) {
    const row = [];
    for (let i = 0; i <= 10; i++) {
      const t = lerp(-1, 1, i / 10), v = j / 3, x = t * W * (1 - 0.15 * v), yy = -H * v * (1 - 0.5 * t * t);
      const p = v3(c.x + x, c.y + yy, c.z), r = snap(p, v3(x * 3, 0, 1).normalize(), 0.0008 + bulge * (1 - t * t) * Math.sin(Math.PI * Math.min(1, v * 1.2 + 0.1)));
      row.push(r);
    }
    rows.push(row);
  }
  B.add(grid(new Soup(), rows), mat, bone, col, 0.02);
}
