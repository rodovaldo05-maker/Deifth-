// OVERDRIVE — Gerador procedural de carros detalhados.
// Carroceria: loft de seções transversais (perfil por quadros-chave com interpolação monotônica),
// estufa (vidros/colunas) por região, caixas de roda recortadas com para-lamas alargados,
// pintura com linhas de painel/maçanetas/faixas pintadas em textura UV, faróis/lanternas/grades/placas
// como decalques projetados na superfície, rodas com raios extrudados, pneus com banda e flanco,
// discos (aquecem), pinças, molas/amortecedores visíveis, interior, retrovisores, escapes, aerofólios.
import * as THREE from 'three';
import { DecalGeometry } from '../vendor/three/addons/geometries/DecalGeometry.js';
import * as TX from './textures.js';
import { BRAND_BY_ID, drawSymbol } from '../data/brands.js';
import { BRAND_DNA } from '../data/dna.js';
import { buildDesordemKit, buildCacadorKit, buildDesintegracaoKit, drawDesordemLivery, drawCacadorLivery, drawDesintegracaoLivery } from './kits/desordem.js';
import { buildCommonKit } from './kits/common.js';
import { buildMods, holeRect } from './kits/mods.js';
import { buildCelesteKit, drawCelesteLivery } from './kits/celeste.js';
import { buildEclipseKit, drawEclipseLivery } from './kits/eclipse.js';
import { buildPulsarKit, drawPulsarLivery } from './kits/pulsar.js';
import { buildMinotauroKit, buildDragaoKit, buildBrasaKit, drawMinogonLivery } from './kits/minogon.js';

// kits de componentes por modelo (peças construídas separadamente e montadas sobre a carroceria-base)
const KITS = { pecas: buildCommonKit, celeste: buildCelesteKit, eclipse: buildEclipseKit, pulsar: buildPulsarKit, desordem: buildDesordemKit, cacador: buildCacadorKit, desintegracao: buildDesintegracaoKit, minotauro: buildMinotauroKit, dragao: buildDragaoKit, brasa: buildBrasaKit };

const SEG = [3, 3, 2, 2, 7, 4, 4];
const NH = 25, K3 = 8, K4 = 10, K5 = 17;
const NZ = 132;

// ---------- interpolação monotônica (Fritsch–Carlson) ----------
function monotone(xs, ys) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

function catmull2(p0, p1, p2, p3, t) {
  const d = (a, b) => Math.max(Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5), 1e-4);
  const t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const r = [];
  for (let k = 0; k < 2; k++) {
    const A1 = (t1 - tt) / t1 * p0[k] + tt / t1 * p1[k];
    const A2 = (t2 - tt) / (t2 - t1) * p1[k] + (tt - t1) / (t2 - t1) * p2[k];
    const A3 = (t3 - tt) / (t3 - t2) * p2[k] + (tt - t2) / (t3 - t2) * p3[k];
    const B1 = (t2 - tt) / t2 * A1 + tt / t2 * A2;
    const B2 = (t3 - tt) / (t3 - t1) * A2 + (tt - t1) / (t3 - t1) * A3;
    r.push((t2 - tt) / (t2 - t1) * B1 + (tt - t1) / (t2 - t1) * B2);
  }
  return r;
}

// pontos de controle da meia-seção (x>=0), de baixo para o topo central
function sectionCtrl(p, m) {
  const W = p.W, B = p.belt, S = p.sill, T = Math.max(p.top, p.belt + 0.006);
  const sh = m.shoulder, bx = m.boxy;
  const gh = T - B;
  const rc = Math.min(0.10 * (1 - bx * 0.45), gh * 0.3);
  const x4 = W - sh - 0.012;
  const Tw = Math.min(p.Tw, x4 - 0.012);
  const y4 = B + Math.min(0.012, gh * 0.3);
  return [
    [W - 0.055 * (1 - bx * 0.6), S],
    [W, S + (B - S) * 0.4],
    [W - 0.004, B - 0.025 - 0.035 * (1 - bx)],
    [W - sh * 0.55, B - 0.003],
    [x4, y4],
    [Tw, Math.max(T - rc, y4 + 0.002)],
    [Tw * 0.52, T - rc * 0.12],
    [0, T],
  ];
}

function sectionPoints(p, m) {
  const P = sectionCtrl(p, m);
  const pts = [];
  const ext = (i) => {
    if (i < 0) return [P[0][0] + (P[0][0] - P[1][0]), P[0][1] + (P[0][1] - P[1][1])];
    if (i > 7) return [-P[6][0], P[6][1]];
    return P[i];
  };
  for (let s = 0; s < 7; s++) {
    const n = SEG[s];
    for (let q = 0; q < n; q++) pts.push(catmull2(ext(s - 1), ext(s), ext(s + 1), ext(s + 2), q / n));
  }
  pts.push(P[7]);
  return pts; // NH+1 pontos
}

function makeProfile(model) {
  const pr = model.profile;
  const zs = pr.map((r) => r[0]);
  const f = [1, 2, 3, 4, 5].map((c) => monotone(zs, pr.map((r) => r[c])));
  return (z) => ({ top: f[0](z), belt: f[1](z), sill: f[2](z), W: f[3](z), Tw: f[4](z) });
}

// ---------- materiais ----------
export function paintMaterial(finish, map) {
  const base = { map, envMapIntensity: 1.25 };
  switch (finish) {
    case 'matte': return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.15, roughness: 0.62, clearcoat: 0.05, clearcoatRoughness: 0.6 });
    case 'satin': return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.35, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.35 });
    case 'solid': return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.05, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05 });
    case 'pearl': return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.35, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.35, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 500], sheen: 0.4, sheenColor: new THREE.Color('#ffffff') });
    case 'chrome': return new THREE.MeshPhysicalMaterial({ ...base, metalness: 1, roughness: 0.06, clearcoat: 0.4, clearcoatRoughness: 0.02 });
    case 'chameleon': return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.6, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 1, iridescenceIOR: 2.0, iridescenceThicknessRange: [250, 900] });
    case 'carbon': return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.3, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04 });
    default: return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.6, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04 });
  }
}

const shared = {};
function sharedMats() {
  if (shared.trim) return shared;
  shared.trim = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.55, metalness: 0.2 });
  shared.rubber = new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.9, metalness: 0 });
  shared.chrome = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 1, envMapIntensity: 1.4 });
  shared.darkChrome = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.18, metalness: 1 });
  shared.carbon = new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.3, metalness: 0.5 });
  shared.under = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  shared.liner = new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 0.95, side: THREE.DoubleSide });
  shared.interior = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.8 });
  shared.seat = new THREE.MeshStandardMaterial({ color: 0x1c1d22, roughness: 0.75 });
  shared.metal = new THREE.MeshStandardMaterial({ color: 0x6d737b, roughness: 0.35, metalness: 0.9 });
  shared.spring = new THREE.MeshStandardMaterial({ color: 0xd22a2a, roughness: 0.35, metalness: 0.6 });
  shared.mirrorGlass = new THREE.MeshStandardMaterial({ color: 0xb8c4d0, roughness: 0.02, metalness: 1 });
  const tc = TX.tireCanvas();
  shared.tireMap = TX.tex(tc);
  shared.tire = new THREE.MeshStandardMaterial({ map: shared.tireMap, roughness: 0.88, metalness: 0, bumpMap: shared.tireMap, bumpScale: 2.5 });
  shared.discSteel = TX.tex(TX.discCanvas(false));
  shared.discCarbon = TX.tex(TX.discCanvas(true));
  shared.glow = makeGlowTexture();
  return shared;
}

function makeGlowTexture() {
  const c = TX.canvas(128, 128), g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return TX.tex(c);
}

export function glassMaterial(tint = 0.55) {
  return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0x0a0f16), metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.35 + tint * 0.55, envMapIntensity: 1.8, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false });
}

// ---------- textura de pintura (linhas de painel, maçanetas, faixas) ----------
export function paintCanvas(car, paint) {
  const m = car.model, L = car.dims.length;
  const W = 2048, H = 1024;
  const c = TX.canvas(W, H), g = c.getContext('2d');
  const U = (z) => (z / L) * W;
  const V = (k, side) => { const v = side > 0 ? k / (2 * NH) : 1 - k / (2 * NH); return (1 - v) * H; };
  g.fillStyle = paint.color; g.fillRect(0, 0, W, H);
  // leve variação/flocos metálicos
  if (paint.finish === 'metallic' || paint.finish === 'pearl') {
    const id = g.getImageData(0, 0, W, 64);
    for (let i = 0; i < id.data.length; i += 4) { const n = (Math.random() - 0.5) * 10; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
    for (let y = 0; y < H; y += 64) g.putImageData(id, 0, y);
  }
  if (paint.finish === 'carbon') {
    for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) { g.fillStyle = ((x + y) / 8) % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)'; g.fillRect(x, y, 8, 8); }
  }
  // bicolor (parte superior/dianteira)
  if (m.twoTone) {
    g.fillStyle = m.twoTone;
    g.fillRect(0, V(K3 + 0.5, -1), W, V(K3 + 0.5, 1) - V(K3 + 0.5, -1));
    g.fillRect(U(L * 0.8), 0, W, H);
  }
  for (const side of [1, -1]) {
    // saia lateral
    if (m.sideSkirt) { g.fillStyle = m.accent; const y0 = V(0, side), y1 = V(1.3, side); g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); }
    // faixas de fábrica
    if (paint.stripe === 'turbo') {
      const cols = ['#e03131', '#f08c00', '#ffd43b'];
      cols.forEach((col, q) => { g.fillStyle = col; const y = V(4.3 + q * 0.28, side); g.fillRect(U(0.15), y - 5, U(L * 0.72), 9); });
      sideText(g, side, 'TURBO', U(0.95), V(5.6, side), 64, '#15171c');
    } else if (paint.stripe === 'ss') {
      sideText(g, side, 'SS 4.1', U(0.85), V(6, side), 60, '#0f1114');
      g.fillStyle = paint.stripeColor || '#111318';
      g.fillRect(U(0.3), V(1.1, side) - 7, U(L - 0.6), 14);
    }
  }
  if (paint.stripe === 'racing' || paint.stripe === 'ss') {
    g.fillStyle = paint.stripeColor || '#101215';
    const from = paint.stripe === 'ss' ? U(m.hoodRear) : 0;
    for (const o of [-0.03, 0.03]) { const v = 0.5 + o; g.fillRect(from, (1 - v) * H - 18, W - from, 36); }
  }
  // pintura original TEMPEST (camadas: cor base do jogador + secundárias fixas + Kirin + textos)
  if (m.livery && paint.stripe === 'livery') (car.brand === 'tempest' ? drawLivery : drawBrandLivery)(g, car, paint, U, V);
  // número de corrida
  if (paint.number) {
    for (const side of [1, -1]) {
      const d = m.doors[0]; const cx = U((d[0] + d[1]) / 2), cy = V(4.5, side);
      g.fillStyle = '#f4f5f6'; g.beginPath(); g.ellipse(cx, cy, 70, 90, 0, 0, 7); g.fill();
      sideText(g, side, String(paint.number), cx, cy + 4, 110, '#111');
    }
  }
  // linhas de painel
  const gap = (x0, y0, x1, y1) => {
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0 + 2, y0 + 2); g.lineTo(x1 + 2, y1 + 2); g.stroke();
  };
  for (const side of [1, -1]) {
    for (const d of m.doors) {
      gap(U(d[0]), V(0.7, side), U(d[0]), V(K4 - 0.2, side));
      gap(U(d[1]), V(0.7, side), U(d[1]), V(K4 - 0.2, side));
      gap(U(d[0]), V(0.7, side), U(d[1]), V(0.7, side));
      // maçaneta
      const hx = U(d[0] + 0.14), hy = V(K3 - 1.2, side);
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(hx - 28, hy - 7, 56, 14);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(hx - 26, hy - 7, 52, 3);
    }
    gap(U(m.hoodRear), V(K3 + 0.2, side), U(L * 0.985), V(K3 + 0.2, side));
    if (m.trunkFront > 0) gap(U(m.trunkFront), V(K3 + 0.2, side), U(0.03), V(K3 + 0.2, side));
    // para-lama dianteiro / tampa de combustível
    if (side > 0) { const fx = U(L * 0.18), fy = V(K3 - 1.6, side); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 3; g.beginPath(); g.arc(fx, fy, 22, 0, 7); g.stroke(); }
  }
  gap(U(m.hoodRear), V(K3 + 0.2, 1), U(m.hoodRear), V(K3 + 0.2, -1));
  if (m.trunkFront > 0) gap(U(m.trunkFront), V(K3 + 0.2, 1), U(m.trunkFront), V(K3 + 0.2, -1));
  return c;
}

function sideImage(g, side, img, cx, cy, w, h) {
  // a cabeça do Kirin aponta para a frente do carro nos dois lados (lado -x inverte só na vertical; verificado em vista lateral)
  g.save(); g.translate(cx, cy);
  if (side < 0) g.scale(1, -1);
  g.drawImage(img, -w / 2, -h / 2, w, h);
  g.restore();
}

function zigzag(g, pts, col, lw) {
  g.save(); g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'miter'; g.shadowColor = col; g.shadowBlur = 14;
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.restore();
}

// pinturas originais das demais fabricantes (separadas da TEMPEST, que fica protegida em drawLivery)
function drawBrandLivery(g, car, paint, U, V) {
  const m = car.model, L = car.dims.length, W = g.canvas.width;
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  if (m.livery === 'desordem') return drawDesordemLivery(g, car, paint, U, V, { sideText, sideImage, zigzag, K3 });
  if (m.livery === 'cacador') return drawCacadorLivery(g, car, paint, U, V, { sideText, sideImage, zigzag, K3 });
  if (m.livery === 'golden_sky' || m.livery === 'black_sky' || m.livery === 'underworld') return drawCelesteLivery(g, car, paint, U, V, { sideText, sideImage, zigzag, K3 });
  if (m.livery === 'eclipse') return drawEclipseLivery(g, car, paint, U, V, { sideText, sideImage, zigzag, K3 });
  if (m.livery === 'pulsar') return drawPulsarLivery(g, car, paint, U, V, { sideText, sideImage, zigzag, K3 });
  if (m.livery === 'desintegracao') return drawDesintegracaoLivery(g, car, paint, U, V, { sideText, sideImage, zigzag, K3 });
  if (m.livery === 'minotauro' || m.livery === 'dragao' || m.livery === 'brasa') return drawMinogonLivery(g, car, paint, U, V, { sideText, sideImage, zigzag, K3 });
  if (m.livery === 'brand') return drawCatalogLivery(g, car, paint, U, V, poly);
  for (const side of [1, -1]) {
    if (m.livery === 'atlas') {
      // ATLAS: duas lâminas trapezoidais azul-petróleo (pernas do A) + filete grafite na soleira
      const PET = paint.stripeColor && paint.stripeColor !== '#111318' ? paint.stripeColor : '#176B82';
      g.fillStyle = PET;
      poly([[U(L * 0.16), V(2.2, side)], [U(L * 0.27), V(2.2, side)], [U(L * 0.47), V(6.4, side)], [U(L * 0.36), V(6.4, side)]]); g.fill();
      poly([[U(L * 0.30), V(2.2, side)], [U(L * 0.35), V(2.2, side)], [U(L * 0.55), V(6.4, side)], [U(L * 0.50), V(6.4, side)]]); g.fill();
      g.fillStyle = '#2b3036'; g.fillRect(U(0.2), Math.min(V(1.0, side), V(1.6, side)), U(L - 0.4), Math.abs(V(1.6, side) - V(1.0, side)));
      g.fillStyle = '#c5ced6'; g.fillRect(U(0.2), V(1.7, side) - 2, U(L - 0.4), 4);
      sideText(g, side, 'ATLAS', U(L * 0.72), V(2.4, side), 40, '#2b3036');
    } else if (m.livery === 'kaze') {
      // KAZE: duas linhas de fluxo ciano subindo da roda dianteira até a traseira + saia em carbono
      const CY = paint.stripeColor && paint.stripeColor !== '#111318' ? paint.stripeColor : '#00B8D9';
      g.lineCap = 'round';
      for (const [k0, k1, lw] of [[2.0, 5.6, 16], [1.6, 4.6, 7]]) {
        g.strokeStyle = CY; g.lineWidth = lw;
        g.beginPath(); g.moveTo(U(L * 0.78), V(k0, side)); g.bezierCurveTo(U(L * 0.55), V(k0 + 0.3, side), U(L * 0.35), V(k1 - 0.8, side), U(L * 0.08), V(k1, side)); g.stroke();
      }
      sideText(g, side, 'KAZE', U(L * 0.9), V(2.6, side), 44, '#1b2026');
    }
  }
}

// pintura de fábrica dos carros do catálogo: estilo por marca (liveryStyle) na cor secundária da paleta,
// nome da fabricante e do modelo nas laterais (texto legível nos dois lados)
function drawCatalogLivery(g, car, paint, U, V, poly) {
  const m = car.model, L = car.dims.length, H = g.canvas.height, col = paint.stripeColor && paint.stripeColor !== '#111318' ? paint.stripeColor : m.stripeHex || '#c9d0d8';
  const brand = BRAND_BY_ID[car.brand], st = m.liveryStyle || 'stripe';
  const dark = (() => { const c = new THREE.Color(paint.color); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.45; })();
  const txt = dark ? '#e9edf2' : '#15181d';
  for (const side of [1, -1]) {
    g.fillStyle = col;
    if (st === 'stripe') {
      g.fillRect(U(0.25), V(K3 - 0.9, side) - 6, U(L - 0.5) - U(0.25), 12);
      g.fillRect(U(0.25), V(K3 - 1.35, side) - 2, U(L - 0.5) - U(0.25), 4);
    } else if (st === 'racing') {
      g.fillRect(U(0.2), V(1.6, side) - 10, U(L - 0.4) - U(0.2), 20);
    } else if (st === 'chevron') {
      for (let q = 0; q < 3; q++) { const z = L * 0.62 - q * 0.22; poly([[U(z), V(2.0, side)], [U(z + 0.12), V(2.0, side)], [U(z + 0.32), V(4.6, side)], [U(z + 0.12), V(7.2, side)], [U(z), V(7.2, side)], [U(z + 0.2), V(4.6, side)]]); g.fill(); }
    } else if (st === 'rally') {
      poly([[U(L * 0.15), V(1.2, side)], [U(L * 0.62), V(1.2, side)], [U(L * 0.48), V(K3 - 0.6, side)], [U(L * 0.08), V(K3 - 0.6, side)]]); g.fill();
      g.fillStyle = '#f4f5f6'; g.beginPath(); g.arc(U(L * 0.42), V(4.4, side), 52, 0, 7); g.fill();
      sideText(g, side, String(Math.abs(hashStr(car.id)) % 90 + 10), U(L * 0.42), V(4.4, side) + 3, 64, '#111');
    } else if (st === 'flow') {
      g.lineCap = 'round'; g.strokeStyle = col;
      for (const [k0, k1, lw] of [[2.2, 5.8, 14], [1.7, 4.8, 6]]) { g.lineWidth = lw; g.beginPath(); g.moveTo(U(L * 0.8), V(k0, side)); g.bezierCurveTo(U(L * 0.55), V(k0 + 0.3, side), U(L * 0.35), V(k1 - 0.8, side), U(L * 0.07), V(k1, side)); g.stroke(); }
    }
    if (brand) sideText(g, side, brand.displayName.toUpperCase(), U(L * 0.2), V(2.3, side), 34, txt);
    sideText(g, side, car.name.toUpperCase(), U(L * (st === 'rally' ? 0.72 : 0.6)), V(2.3, side), 26, st === 'rally' ? txt : col);
  }
  // capô: faixa dupla no estilo 'racing', filete central nos demais
  if (st === 'racing') { g.fillStyle = col; for (const o of [-0.035, 0.035]) g.fillRect(0, (0.5 - o) * H - 16, g.canvas.width, 32); }
  else if (st === 'stripe') { g.fillStyle = col; g.fillRect(U(m.hoodRear + 0.1), 0.5 * H - 4, U(L - 0.25) - U(m.hoodRear + 0.1), 8); }
}

function drawLivery(g, car, paint, U, V) {
  const m = car.model, L = car.dims.length, kirin = TX.IMAGES.kirin;
  const BLUE = '#087BFF', GOLD = '#C9A34E', WHITE = '#F3F6FA', BLACK = '#090D14', SILVER = '#BFC9D5';
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const band = (k0, k1, col) => { g.fillStyle = col; const y0 = V(k0, 1), y1 = V(k1, -1); g.fillRect(0, Math.min(y0, y1), g.canvas.width, Math.abs(y1 - y0)); };
  const lv = m.livery;
  for (const side of [1, -1]) {
    if (lv === 'trovoada') {
      // traseira lateral branca com corte diagonal e filete dourado
      const p = [[U(0), V(0.3, side)], [U(1.95), V(0.3, side)], [U(1.45), V(K3 + 1.5, side)], [U(0), V(K3 + 1.5, side)]];
      g.fillStyle = WHITE; poly(p); g.fill();
      g.strokeStyle = GOLD; g.lineWidth = 7; g.beginPath(); g.moveTo(U(2.02), V(0.3, side)); g.lineTo(U(1.52), V(K3 + 1.5, side)); g.stroke();
      // raios azuis
      for (let q = 0; q < 3; q++) {
        const z0 = 3.9 - q * 0.25, k0 = 2 + q * 1.6;
        zigzag(g, [[U(z0), V(k0, side)], [U(z0 - 0.35), V(k0 + 0.9, side)], [U(z0 - 0.55), V(k0 + 0.2, side)], [U(z0 - 0.95), V(k0 + 1.1, side)], [U(z0 - 1.25), V(k0 + 0.4, side)]], BLUE, 5);
      }
      if (kirin) sideImage(g, side, kirin, U(2.35), (V(0.7, side) + V(K3 - 0.3, side)) / 2, U(1.45), Math.abs(V(K3 - 0.3, side) - V(0.7, side)));
      sideText(g, side, 'TEMPEST', U(3.75), V(6.2, side), 50, WHITE);
      sideText(g, side, '///', U(3.7), V(4.4, side), 58, SILVER);
    } else if (lv === 'estrondo') {
      // painel preto da lateral com raios e Kirin
      const p = [[U(1.25), V(0.6, side)], [U(3.45), V(0.6, side)], [U(3.3), V(K3 - 0.4, side)], [U(1.45), V(K3 - 0.4, side)]];
      g.fillStyle = BLACK; poly(p); g.fill();
      for (let q = 0; q < 4; q++) zigzag(g, [[U(3.3 - q * 0.45), V(1.2 + q * 1.3, side)], [U(3.0 - q * 0.45), V(2.6 + q * 1.1, side)], [U(2.8 - q * 0.45), V(1.8 + q * 1.2, side)], [U(2.5 - q * 0.45), V(3.1 + q, side)]], BLUE, 4);
      if (kirin) sideImage(g, side, kirin, U(2.3), (V(0.7, side) + V(K3 - 0.5, side)) / 2, U(1.75), Math.abs(V(K3 - 0.5, side) - V(0.7, side)));
      g.fillStyle = BLUE; g.fillRect(0, V(K3 - 0.25, side) - 4, U(L), 8); g.fillRect(U(0.3), V(0.9, side) - 4, U(L - 0.6), 8);
      sideText(g, side, 'TEMPEST', U(3.62), V(6.3, side), 46, BLACK);
      g.fillStyle = BLACK; const by = V(4.4, side); g.fillRect(U(3.27), by - 22, U(0.7), 44);
      sideText(g, side, 'ESTRONDO', U(3.62), by, 34, BLUE);
    } else if (lv === 'exorcista') {
      // placas pretas (baixo) e prata (cantos), faixas brancas, rebites
      g.fillStyle = BLACK; poly([[U(3.7), V(0, side)], [U(L), V(0, side)], [U(L), V(3, side)], [U(3.9), V(3, side)]]); g.fill();
      poly([[U(0), V(0, side)], [U(1.15), V(0, side)], [U(1.0), V(3, side)], [U(0), V(3, side)]]); g.fill();
      g.fillStyle = SILVER; poly([[U(3.95), V(3.2, side)], [U(4.6), V(3.2, side)], [U(4.5), V(6.6, side)], [U(4.1), V(6.6, side)]]); g.fill();
      poly([[U(0.15), V(3.2, side)], [U(0.85), V(3.2, side)], [U(0.75), V(6.6, side)], [U(0.25), V(6.6, side)]]); g.fill();
      g.fillStyle = WHITE; for (let q = 0; q < 4; q++) { const z = 1.05 + q * 0.17; poly([[U(z), V(3.4, side)], [U(z + 0.08), V(3.4, side)], [U(z + 0.16), V(6.4, side)], [U(z + 0.08), V(6.4, side)]]); g.fill(); }
      if (kirin) sideImage(g, side, kirin, U(2.25), (V(0.9, side) + V(K3 - 0.2, side)) / 2, U(1.4), Math.abs(V(K3 - 0.2, side) - V(0.9, side)));
      sideText(g, side, 'TEMPEST', U(3.02), V(6.2, side), 44, WHITE);
      sideText(g, side, 'EXORCISTA', U(3.02), V(4.6, side), 32, '#5aa8ff');
    }
  }
  if (lv === 'estrondo') {
    // teto e centro do capô pretos
    band(K5 - 0.8, K5 - 0.8, BLACK);
    g.fillStyle = BLACK; g.fillRect(U(m.hoodRear), (1 - 0.56) * g.canvas.height, U(L) - U(m.hoodRear), 0.12 * g.canvas.height);
    g.fillStyle = BLUE; for (const o of [-0.065, 0.065]) g.fillRect(U(m.hoodRear), (1 - (0.5 + o)) * g.canvas.height - 3, U(L) - U(m.hoodRear), 6);
  } else if (lv === 'trovoada') {
    g.fillStyle = GOLD; for (const o of [-0.09, 0.09]) g.fillRect(U(m.hoodRear), (1 - (0.5 + o)) * g.canvas.height - 2, U(L) - U(m.hoodRear), 4);
    g.fillStyle = BLUE; for (const o of [-0.05, 0.05]) g.fillRect(U(m.hoodRear + 0.2), (1 - (0.5 + o)) * g.canvas.height - 3, U(L - 0.3) - U(m.hoodRear + 0.2), 6);
  } else if (lv === 'exorcista') {
    // placa central do capô ventilado e costuras das placas com rebites
    g.fillStyle = BLACK; g.fillRect(U(m.hoodRear + 0.1), (1 - 0.58) * g.canvas.height, U(L - 0.25) - U(m.hoodRear + 0.1), 0.16 * g.canvas.height);
    g.fillStyle = '#1a2230'; for (let z = m.hoodRear + 0.25; z < L - 0.4; z += 0.12) g.fillRect(U(z), (1 - 0.555) * g.canvas.height, U(0.05), 0.11 * g.canvas.height);
    const H = g.canvas.height, Wc = g.canvas.width;
    g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 4;
    const seamsZ = [0.55, 1.2, 1.9, 2.6, 3.3, 3.9, 4.4];
    for (const z of seamsZ) { g.beginPath(); g.moveTo(U(z), 0); g.lineTo(U(z - 0.08), H); g.stroke(); }
    for (const k of [3, 6, K3 + 2, K5]) for (const side of [1, -1]) { g.beginPath(); g.moveTo(0, V(k, side)); g.lineTo(Wc, V(k, side)); g.stroke(); }
    for (const z of seamsZ) for (let y = 12; y < H; y += 34) { g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(U(z) + 9, y + 1, 4.2, 0, 7); g.fill(); g.fillStyle = '#c8d0da'; g.beginPath(); g.arc(U(z) + 8, y, 3.2, 0, 7); g.fill(); }
  }
}

function sideText(g, side, text, x, y, size, color) {
  g.save(); g.translate(x, y);
  if (side > 0) g.scale(-1, 1); else g.scale(1, -1);
  g.font = `italic 900 ${size}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color; g.fillText(text, 0, 0);
  g.restore();
}

// ---------- carroceria ----------
function buildBody(car, holeSize = 0) {
  const m = car.model, L = car.dims.length;
  const prof = makeProfile(m);
  // recorte real no capô/tampa do motor para a troca de motor maior que o cofre (os quads da chapa saem da malha)
  const hole = holeSize ? holeRect(car, prof, holeSize) : null;
  const ohR = L - car.dims.wheelbase - car.dims.ohF;
  // caixas de roda: uma por eixo (carros de três eixos trazem car.axles com z relativo ao CG)
  const AXs = car.axles;
  const arches = (AXs ? AXs.map((ax, i) => ({ z: ohR + (ax.z - AXs[AXs.length - 1].z), R: i === 0 ? car.wheelF.R : car.wheelR.R })) : [
    { z: ohR + car.dims.wheelbase, R: car.wheelF.R },
    { z: ohR, R: car.wheelR.R },
  ]).map((a) => ({ ...a, yc: a.R + 0.018, r: a.R + m.archGap }));
  const NJ = 2 * NH + 1;
  const pos = new Float32Array(NZ * NJ * 3), uv = new Float32Array(NZ * NJ * 2);
  const zs = [];
  for (let i = 0; i < NZ; i++) {
    const t = i / (NZ - 1);
    zs.push(L * (0.5 * (1 - Math.cos(Math.PI * t)) * 0.45 + t * 0.55));
  }
  const sections = [];
  for (let i = 0; i < NZ; i++) {
    const z = zs[i];
    const p = prof(z);
    // alargamento sobre as rodas
    let flare = 0;
    for (const a of arches) flare += m.flare * Math.exp(-(((z - a.z) / (a.r * 1.3)) ** 2));
    const pts = sectionPoints(p, m);
    sections.push(pts);
    for (let j = 0; j < NJ; j++) {
      const k = j <= NH ? j : 2 * NH - j;
      const side = j < NH ? 1 : -1;
      let [x, y] = pts[k];
      if (k <= K3 && flare > 0) x += flare * Math.sin(Math.PI * Math.min(k, K3) / (K3 + 1)) ** 0.6;
      // recorte das caixas de roda
      if (k <= K4) for (const a of arches) {
        const dz = z - a.z;
        if (Math.abs(dz) < a.r) {
          const yA = a.yc + Math.sqrt(a.r * a.r - dz * dz);
          if (y < yA) { y = yA; x -= 0.004 * (K4 - k); }
        }
      }
      const o = (i * NJ + j) * 3;
      pos[o] = x * side; pos[o + 1] = y; pos[o + 2] = z;
      uv[(i * NJ + j) * 2] = z / L; uv[(i * NJ + j) * 2 + 1] = j / (2 * NH);
    }
  }
  // garante monotonicidade vertical nas laterais após recorte
  for (let i = 0; i < NZ; i++) for (const side of [0, 1]) {
    for (let k = 1; k <= K4; k++) {
      const j = side ? 2 * NH - k : k, jp = side ? 2 * NH - (k - 1) : k - 1;
      const o = (i * NJ + j) * 3, op = (i * NJ + jp) * 3;
      if (pos[o + 1] < pos[op + 1]) pos[o + 1] = pos[op + 1];
    }
  }
  const c = m.cabin;
  const groups = { paint: [], glass: [], trim: [], pillar: [] };
  for (let i = 0; i < NZ - 1; i++) {
    const zc = (zs[i] + zs[i + 1]) / 2;
    for (let j = 0; j < NJ - 1; j++) {
      const kc = ((j <= NH ? j : 2 * NH - j) + (j + 1 <= NH ? j + 1 : 2 * NH - j - 1)) / 2;
      let r = 'paint';
      if (kc >= K4 - 0.5) {
        if (zc > c.wsBase || zc < c.rwBase) r = kc < K4 ? 'paint' : 'paint';
        else if (kc < K4) r = 'trim';
        else if (zc >= c.wsTop) {
          r = kc > K5 + 0.5 ? 'glass' : kc > K5 - 0.5 ? 'pillar' : kc < K4 + 0.5 ? 'trim' : 'glass';
        } else if (zc >= c.roofRear) {
          if (kc > K5 + 0.5) r = c.centerSpine && Math.abs(kc - NH) < 0.6 ? 'trim' : 'paint';
          else if (kc > K5 - 0.5) r = 'trim';
          else if (kc < K4 + 0.5) r = 'trim';
          else if (c.bPillar >= 0 && Math.abs(zc - c.bPillar) < 0.045) r = 'pillar';
          else r = 'glass';
        } else {
          if (kc > K5 + 0.5) r = c.engineCover ? 'trim' : 'glass';
          else if (kc > K5 - 0.5) r = 'pillar';
          else if (c.rearQuarterGlass) r = kc < K4 + 0.5 ? 'trim' : 'glass';
          else r = 'paint';
        }
        // moldura da janela lateral (bordas em z)
        if (r === 'glass' && kc < K5 - 0.5 && zc >= c.roofRear - 0.4) {
          const zFront = c.wsBase - 0.08, zRear = c.rearQuarterGlass ? c.rwBase + 0.18 : c.roofRear + 0.02;
          if (zc > zFront || zc < zRear) r = c.rearQuarterGlass || zc > zFront ? 'trim' : 'paint';
        }
      }
      const a = i * NJ + j, b = (i + 1) * NJ + j, cI = (i + 1) * NJ + j + 1, d = i * NJ + j + 1;
      if (hole && zc > hole.z - hole.hl && zc < hole.z + hole.hl) {
        const xq = (pos[a * 3] + pos[cI * 3]) / 2, yq = (pos[a * 3 + 1] + pos[cI * 3 + 1]) / 2;
        if (Math.abs(xq) < hole.hw && yq > prof(zc).belt - 0.02) continue; // chapa removida: vira a abertura
      }
      groups[r].push(a, d, b, b, d, cI);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const idx = [];
  const order = ['paint', 'glass', 'trim', 'pillar'];
  let start = 0;
  for (let gi = 0; gi < order.length; gi++) {
    const arr = groups[order[gi]];
    for (const v of arr) idx.push(v);
    geo.addGroup(start, arr.length, gi);
    start += arr.length;
  }
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // tampas dianteira/traseira (vértices próprios => normais planas)
  const capGeo = (row, dir) => {
    const verts = [], ids = [], uvs = [];
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < NJ; j++) { const o = (row * NJ + j) * 3; cx += pos[o]; cy += pos[o + 1]; cz += pos[o + 2]; }
    cx /= NJ; cy /= NJ; cz /= NJ;
    verts.push(cx, cy, cz); uvs.push(row ? 0.995 : 0.005, 0.5);
    for (let j = 0; j < NJ; j++) { const o = (row * NJ + j) * 3; verts.push(pos[o], pos[o + 1], pos[o + 2]); uvs.push(row ? 0.995 : 0.005, j / (2 * NH)); }
    // fecha a base
    for (let j = 0; j < NJ - 1; j++) dir > 0 ? ids.push(0, j + 1, j + 2) : ids.push(0, j + 2, j + 1);
    dir > 0 ? ids.push(0, NJ, 1) : ids.push(0, 1, NJ);
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g2.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g2.setIndex(ids); g2.computeVertexNormals();
    return g2;
  };
  const capF = capGeo(NZ - 1, 1), capR = capGeo(0, -1);
  // função de lateral (x da carroceria em (z, y)) para posicionar peças
  const sideX = (z, y) => {
    const p = prof(z), pts = sectionPoints(p, m);
    for (let k = 0; k < NH; k++) {
      const a = pts[k], b = pts[k + 1];
      if ((y - a[1]) * (y - b[1]) <= 0 && a[1] !== b[1]) return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
    }
    return p.W;
  };
  // altura da superfície superior (capô/teto) na posição lateral x
  const topY = (z, x) => {
    const p = prof(z), pts = sectionPoints(p, m), ax = Math.abs(x);
    for (let k = NH; k > 0; k--) {
      const a = pts[k], b = pts[k - 1];
      if ((ax - a[0]) * (ax - b[0]) <= 0 && a[0] !== b[0]) return a[1] + (b[1] - a[1]) * (ax - a[0]) / (b[0] - a[0]);
    }
    return p.belt;
  };
  return { geo, capF, capR, prof, sideX, topY, arches, ohR, hole };
}

// ---------- rodas ----------
// raio em garra: ângulo do eixo do raio cresce com o raio (curva de foice); largura afina para fora
const CLAW = { twist: 1.05, r1: 0.3, r2: 0.93 };
function clawAxis(i, n, rho, r) { const t = (rho / r - CLAW.r1) / (CLAW.r2 - CLAW.r1); return i * Math.PI * 2 / n + CLAW.twist * Math.pow(Math.max(0, t), 1.4); }
function clawHalf(rho, r) { return (0.11 * r * (1 - 0.55 * (rho / r - CLAW.r1) / (CLAW.r2 - CLAW.r1))) / rho; }
function clawWindow(i, n, r) {
  const out = [], N = 14, r1 = CLAW.r1 * r, r2 = CLAW.r2 * r;
  for (let q = 0; q <= N; q++) { const rho = r1 + (r2 - r1) * q / N, a = clawAxis(i, n, rho, r) + clawHalf(rho, r); out.push([Math.cos(a) * rho, Math.sin(a) * rho]); }
  const aE0 = clawAxis(i, n, r2, r) + clawHalf(r2, r), aE1 = clawAxis(i + 1, n, r2, r) - clawHalf(r2, r);
  for (let q = 1; q < 8; q++) { const a = aE0 + (aE1 - aE0) * q / 8; out.push([Math.cos(a) * r2, Math.sin(a) * r2]); }
  for (let q = N; q >= 0; q--) { const rho = r1 + (r2 - r1) * q / N, a = clawAxis(i + 1, n, rho, r) - clawHalf(rho, r); out.push([Math.cos(a) * rho, Math.sin(a) * rho]); }
  const aI0 = clawAxis(i + 1, n, r1, r) - clawHalf(r1, r), aI1 = clawAxis(i, n, r1, r) + clawHalf(r1, r);
  for (let q = 1; q < 6; q++) { const a = aI0 + (aI1 - aI0) * q / 6; out.push([Math.cos(a) * r1, Math.sin(a) * r1]); }
  return out;
}
function rimShape(style, r) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0, Math.PI * 2, false);
  const holes = [];
  const sector = (a0, a1, r1, r2, spokeW) => {
    const h = new THREE.Path();
    const a0o = a0 + spokeW / 2 / r2, a1o = a1 - spokeW / 2 / r2;
    const a0i = a0 + spokeW / 2 / r1, a1i = a1 - spokeW / 2 / r1;
    if (a1i <= a0i) return null;
    const N = 10;
    h.moveTo(Math.cos(a0o) * r2, Math.sin(a0o) * r2);
    for (let q = 1; q <= N; q++) { const a = a0o + (a1o - a0o) * q / N; h.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); }
    for (let q = 0; q <= N; q++) { const a = a1i - (a1i - a0i) * q / N; h.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); }
    h.closePath();
    return h;
  };
  const addSectors = (n, r1, r2, spokeW, phase = 0) => {
    for (let i = 0; i < n; i++) {
      const a0 = phase + i * Math.PI * 2 / n, a1 = phase + (i + 1) * Math.PI * 2 / n;
      const h = sector(a0, a1, r1, r2, spokeW); if (h) holes.push(h);
    }
  };
  if (style === 'turbine') {
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; const h = new THREE.Path(); h.absellipse(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.17, r * 0.13, 0, Math.PI * 2, false, a); holes.push(h); }
  } else if (style === 'slot') {
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; const h = new THREE.Path(); h.absellipse(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, r * 0.26, r * 0.11, 0, Math.PI * 2, false, a); holes.push(h); }
  } else if (style === 'six') addSectors(6, r * 0.36, r * 0.9, r * 0.2, Math.PI / 6);
  else if (style === 'ten') addSectors(10, r * 0.34, r * 0.92, r * 0.085);
  else if (style === 'yspoke') {
    // 5 raios em Y: 10 janelas com larguras alternadas
    for (let i = 0; i < 10; i++) {
      const a0 = i * Math.PI / 5, a1 = (i + 1) * Math.PI / 5;
      const h = sector(a0, a1, r * (i % 2 ? 0.55 : 0.34), r * 0.92, r * (i % 2 ? 0.06 : 0.16)); if (h) holes.push(h);
    }
  } else if (style === 'twelve') addSectors(12, r * 0.3, r * 0.93, r * 0.055); // leve, raios finos (KAZE)
  else if (style === 'claw') {
    // CAÇADOR: 7 raios curvos em forma de garra (janelas entre raios que giram com o raio)
    for (let i = 0; i < 7; i++) {
      const pts = clawWindow(i, 7, r);
      const h = new THREE.Path(); pts.forEach(([x, y], q) => (q ? h.lineTo(x, y) : h.moveTo(x, y))); h.closePath(); holes.push(h);
    }
  } else if (style === 'swirl' || style === 'blade') {
    // MINOGON: Minotauro com 6 raios em redemoinho (robustos); Dragão com 9 lâminas curvas finas
    const n = style === 'swirl' ? 6 : 9;
    for (let i = 0; i < n; i++) {
      const pts = clawWindow(i, n, r);
      const h = new THREE.Path(); pts.forEach(([x, y], q) => (q ? h.lineTo(x, y) : h.moveTo(x, y))); h.closePath(); holes.push(h);
    }
  } else if (style === 'disc') {
    // MINOGON Brasa: disco liso (sem janelas), anel colorido via rim.glow
  } else if (style === 'wolf') {
    // DESORDEM: 10 raios duplos (janela grande + fenda estreita entre os pares)
    const st = Math.PI * 2 / 10;
    for (let i = 0; i < 10; i++) {
      const a = i * st;
      const big = sector(a, a + st * 0.78, r * 0.34, r * 0.93, r * 0.05); if (big) holes.push(big);
      const slot = sector(a + st * 0.78, a + st, r * 0.55, r * 0.9, r * 0.045); if (slot) holes.push(slot);
    }
  }
  else addSectors(5, r * 0.36, r * 0.9, r * 0.22); // 'five' e padrão: cinco raios robustos (ATLAS)
  s.holes = holes;
  return s;
}

function buildWheel(car, front, paint, S) {
  const wd = front ? car.wheelF : car.wheelR;
  const R = wd.R, w = wd.width * 1.0;
  const m = car.model;
  const rimR = R * m.rim.size;
  const group = new THREE.Group(); // eixo da roda = X; face externa em +X
  // pneu: perfil revolvido
  const prof = [];
  const sw = R - rimR; // altura do flanco
  const pts = [
    [rimR + 0.004, -w * 0.46], [rimR + sw * 0.25, -w * 0.5], [rimR + sw * 0.7, -w * 0.52], [R - 0.012, -w * 0.47], [R, -w * 0.38],
    [R + 0.002, 0], [R, w * 0.38], [R - 0.012, w * 0.47], [rimR + sw * 0.7, w * 0.52], [rimR + sw * 0.25, w * 0.5], [rimR + 0.004, w * 0.46],
  ];
  for (const [r, y] of pts) prof.push(new THREE.Vector2(r, y));
  const tireGeo = new THREE.LatheGeometry(prof, 64);
  tireGeo.rotateZ(-Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, S.tire); tire.castShadow = true;
  group.add(tire);
  // aro: barril + lábio
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.97, rimR * 0.97, w * 0.86, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.9, roughness: 0.4, side: THREE.DoubleSide }));
  barrel.rotation.z = Math.PI / 2; group.add(barrel);
  const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(paint.rim), metalness: 0.85, roughness: 0.22, envMapIntensity: 1.3 });
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.99, 0.011, 8, 48), rimMat);
  lip.rotation.y = Math.PI / 2; lip.position.x = w * 0.43; group.add(lip);
  if (m.rim.glow) {
    // anel de LED no aro (referência TEMPEST)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.955, 0.009, 6, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(m.rim.glow).multiplyScalar(2.4) }));
    ring.rotation.y = Math.PI / 2; ring.position.x = w * 0.43 + 0.004; group.add(ring);
  }
  if (m.rim.clawGlow) {
    // pontas de garra iluminadas sobre cada raio (CAÇADOR)
    const rr = rimR * 0.97, clawMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(m.rim.clawGlow).multiplyScalar(1.8) });
    for (let i = 0; i < 7; i++) {
      const sh = new THREE.Shape(), pts = [];
      for (let q = 0; q <= 8; q++) { const rho = rr * (0.62 + 0.3 * q / 8); pts.push([rho, clawAxis(i, 7, rho, rr), clawHalf(rho, rr) * 0.45]); }
      pts.forEach(([rho, a, hw], q) => { const x = Math.cos(a + hw) * rho, y = Math.sin(a + hw) * rho; q ? sh.lineTo(x, y) : sh.moveTo(x, y); });
      for (let q = pts.length - 1; q >= 0; q--) { const [rho, a, hw] = pts[q]; sh.lineTo(Math.cos(a - hw) * rho, Math.sin(a - hw) * rho); }
      const cg = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: false, curveSegments: 4 }); cg.rotateY(Math.PI / 2);
      const cm = new THREE.Mesh(cg, clawMat); cm.position.x = w * 0.43 - (m.rim.style === 'six' || m.rim.style === 'slot' ? 0.05 : 0.025) - 0.02 + 0.03; group.add(cm);
    }
  }
  // face com raios extrudados
  const dish = m.rim.style === 'six' || m.rim.style === 'slot' ? 0.05 : 0.025;
  const faceGeo = new THREE.ExtrudeGeometry(rimShape(m.rim.style, rimR * 0.97), { depth: 0.018, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2, curveSegments: 40 });
  faceGeo.rotateY(Math.PI / 2);
  const face = new THREE.Mesh(faceGeo, rimMat); face.position.x = w * 0.43 - dish - 0.02; face.castShadow = true;
  group.add(face);
  // cubo, porcas, calota
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.28, rimR * 0.32, 0.05, 24), rimMat);
  hub.rotation.z = Math.PI / 2; hub.position.x = w * 0.43 - dish - 0.005; group.add(hub);
  const nuts = m.rim.style === 'turbine' ? 4 : 5;
  const nutGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.03, 6); nutGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < nuts; i++) {
    const a = i * Math.PI * 2 / nuts;
    const n = new THREE.Mesh(nutGeo, S.chrome);
    n.position.set(w * 0.43 - dish + 0.02, Math.cos(a) * rimR * 0.19, Math.sin(a) * rimR * 0.19); group.add(n);
  }
  const brand = BRAND_BY_ID[car.brand];
  const capFace = brand ? new THREE.MeshStandardMaterial({ map: TX.tex(TX.capCanvas(brand.id, '#0b0e14', car.brand === 'tempest' ? '#2f8bff' : brand.colors.primary)), metalness: 0.5, roughness: 0.3, ...(car.brand === 'tempest' ? { emissive: new THREE.Color(0x2f8bff), emissiveIntensity: 0.6, emissiveMap: TX.tex(TX.capCanvas(brand.id, '#000', '#fff')) } : {}) }) : null;
  const capSide = new THREE.MeshStandardMaterial({ color: 0x15181d, metalness: 0.6, roughness: 0.3 });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.13, rimR * 0.13, 0.012, 24), capFace ? [capSide, capFace, capFace] : new THREE.MeshStandardMaterial({ color: 0xc8102e, metalness: 0.6, roughness: 0.3 }));
  cap.rotation.z = Math.PI / 2; cap.position.x = w * 0.43 - dish + 0.028; group.add(cap);
  // disco de freio (material próprio para aquecer)
  const discR = rimR * m.disc / m.rim.size * 0.95 * (m.rim.size / 0.7);
  const discMat = new THREE.MeshStandardMaterial({ map: m.carbonDisc ? S.discCarbon : S.discSteel, metalness: 0.8, roughness: 0.35, emissive: new THREE.Color(0xff4a10), emissiveIntensity: 0 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(discR, rimR * 0.86), Math.min(discR, rimR * 0.86), 0.028, 40), [S.metal, discMat, discMat]);
  disc.rotation.z = Math.PI / 2; disc.position.x = w * 0.1;
  group.add(disc);
  return { group, discMat, discR: Math.min(discR, rimR * 0.86), rimR, w, R, dish, rimMat };
}

function buildCaliper(color, discR, w) {
  const shape = new THREE.Shape();
  const r1 = discR * 0.72, r2 = discR * 1.08, a0 = -0.55, a1 = 0.55;
  shape.absarc(0, 0, r2, a0, a1, false);
  shape.absarc(0, 0, r1, a1, a0, true);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2, curveSegments: 16 });
  geo.translate(0, 0, -0.035);
  geo.rotateY(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), metalness: 0.4, roughness: 0.35 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.x = w * 0.1;
  mesh.rotation.x = -Math.PI * 0.35; // posição traseira-superior
  return { mesh, mat };
}

function helixGeometry(r, len, turns, tube) {
  const pts = [];
  for (let i = 0; i <= turns * 24; i++) { const a = i / 24 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, i / (turns * 24) * len - len / 2, Math.sin(a) * r)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 24, tube, 6, false);
}

// ---------- montagem do carro ----------
export function buildCarModel(car, rt, paint, opts = {}) {
  // peças instaladas que mudam o visual direto no modelo: modelo/tamanho de roda (pintura), largura do pneu,
  // freios (disco maior, furado, carbono-cerâmica) e ponteiras maiores na preparação forte do motor
  const up = opts.upgrades || {};
  if (paint.rimStyle || paint.rimInch || up.tireWidth || up.brakes || (up.engine | 0) >= 3 || rt?.swap) {
    const m0 = car.model, inch = paint.rimInch | 0, tw = 1 + (up.tireWidth | 0) * 0.08, bl = up.brakes | 0;
    const rimSize = (R) => Math.min(0.86, m0.rim.size + inch * 0.0127 / R);
    car = {
      ...car,
      wheelF: { ...car.wheelF, width: car.wheelF.width * tw }, wheelR: { ...car.wheelR, width: car.wheelR.width * tw },
      model: {
        ...m0,
        rim: { ...m0.rim, style: paint.rimStyle || m0.rim.style, size: rimSize(car.wheelF.R) },
        disc: Math.min(0.84, m0.disc * (1 + bl * 0.05) + inch * 0.01), carbonDisc: m0.carbonDisc || bl >= 3, drilledDisc: bl === 2,
        exhaust: (up.engine | 0) >= 3 || rt?.swap ? m0.exhaust.map((e) => ({ ...e, r: e.r * 1.28 })) : m0.exhaust,
        ornament: rt?.swap?.exposed ? false : m0.ornament,
      },
    };
  }
  const S = sharedMats();
  const m = car.model, L = car.dims.length;
  const body = buildBody(car, Math.max(rt?.swap?.exposed ? rt.swap.size : 0, m.engineHole || 0)); // motor parcialmente exposto de fábrica (Eclipse) ou troca grande
  const root = new THREE.Group(); root.name = car.id;
  // container de modelo: (x, y', z') -> corpo
  const model = new THREE.Group();
  model.position.set(0, -rt.cgHeight, rt.bodyRearZ);
  root.add(model);
  // ---------- montagem por peças ----------
  // Tudo o que é adicionado ao modelo entra num grupo de peça nomeado (peça:<id>), na ordem do manual P01–P16.
  // Cada peça pode ser escondida, explodida, inspecionada ou refeita sem mexer nas demais (ver partManifest()).
  const parts = {};
  const addRaw = model.add.bind(model);
  let curPart = 'carroceria';
  const partGroup = (id) => {
    if (!parts[id]) { const g = new THREE.Group(); g.name = 'peça:' + id; g.userData.part = { id, ...(PART_INFO[id] || {}) }; parts[id] = g; addRaw(g); }
    return parts[id];
  };
  const setPart = (id) => { curPart = id; return partGroup(id); };
  model.add = (...objs) => { partGroup(curPart).add(...objs); return model; };

  const paintTex = TX.tex(paintCanvas(car, paint), { aniso: 8 });
  const paintMat = paintMaterial(paint.finish, paintTex);
  const glass = glassMaterial(paint.tint ?? 0.55);
  const pillarMat = m.cabin.pillar === 'black' ? S.trim : paintMat;
  setPart('carroceria');
  const bodyMesh = new THREE.Mesh(body.geo, [paintMat, glass, S.trim, pillarMat]);
  bodyMesh.castShadow = true; bodyMesh.receiveShadow = false;
  model.add(bodyMesh);
  const capF = new THREE.Mesh(body.capF, paintMat), capR = new THREE.Mesh(body.capR, paintMat);
  model.add(capF, capR);
  bodyMesh.updateMatrixWorld(true); capF.updateMatrixWorld(true); capR.updateMatrixWorld(true);

  // assoalho
  setPart('chassi');
  const pW = body.prof(L / 2).W - 0.08;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(pW * 2, L - 0.3), S.under);
  floor.rotation.x = Math.PI / 2; floor.position.set(0, car.dims.clearance + 0.02, L / 2); model.add(floor);

  // caixas de roda (forro)
  setPart('caixas_de_roda');
  for (const a of body.arches) {
    const Wb = body.prof(a.z).W;
    for (const side of [1, -1]) {
      const g = new THREE.CylinderGeometry(a.r - 0.005, a.r - 0.005, 0.34, 28, 1, true, Math.PI / 2 - 1.75, 3.5);
      const liner = new THREE.Mesh(g, S.liner);
      liner.rotation.z = Math.PI / 2; liner.position.set(side * (Wb - 0.17), a.yc, a.z); model.add(liner);
      const back = new THREE.Mesh(new THREE.CircleGeometry(a.r, 28, 0, Math.PI), S.liner);
      back.rotation.y = Math.PI / 2; back.rotation.x = 0; back.position.set(side * (Wb - 0.34), a.yc, a.z); model.add(back);
    }
  }

  // ---------- decalques projetados ----------
  const ray = new THREE.Raycaster();
  const targets = [bodyMesh, capF, capR];
  const hit = (o, d) => { ray.set(o, d); const h = ray.intersectObjects(targets, false); return h[0]; };
  const decalMeshes = [];
  const addDecal = (canvasOrTex, x, y, z, dir, w, h, matOpts = {}, mirror = false) => {
    const origin = new THREE.Vector3(x, y, z).addScaledVector(dir, -2);
    const hh = hit(origin, dir);
    if (!hh) return null;
    const orient = new THREE.Euler(0, Math.atan2(-dir.x, -dir.z), 0);
    const targetMesh = hh.object;
    const geo = new DecalGeometry(targetMesh, hh.point, orient, new THREE.Vector3(w, h, 0.5));
    if (!geo.attributes.position.count) return null;
    const t = canvasOrTex.isTexture ? canvasOrTex : TX.tex(canvasOrTex, { mirror });
    const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, metalness: 0.4, roughness: 0.15, depthWrite: false, ...matOpts });
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 2;
    model.add(mesh); decalMeshes.push(mesh);
    return mesh;
  };
  const FWD = new THREE.Vector3(0, 0, -1), BACK = new THREE.Vector3(0, 0, 1);
  const lights = m.lights;
  // faróis
  setPart('farois');
  const head = TX.headlightCanvases(lights.head.kind);
  const headMap = TX.tex(head.c), headMapM = TX.tex(head.c, { mirror: true });
  const headE = TX.tex(head.e), headEM = TX.tex(head.e, { mirror: true });
  const headMats = [];
  for (const side of [1, -1]) {
    const dm = addDecal(side > 0 ? headMap : headMapM, side * lights.head.x, lights.head.y, L + 1, FWD, lights.head.w, lights.head.h * 1.6,
      { emissive: new THREE.Color(lights.head.color ?? 0xeaf4ff), emissiveMap: side > 0 ? headE : headEM, emissiveIntensity: 0.4, metalness: 0.6 });
    if (dm) headMats.push(dm.material);
  }
  // lanternas
  setPart('lanternas');
  const tail = TX.taillightCanvases(lights.tail.kind);
  const tailMats = [];
  if (lights.tail.kind === 'bar') {
    const dm = addDecal(TX.tex(tail.c), 0, lights.tail.y, -1, BACK, lights.tail.w, 0.14, { emissive: new THREE.Color(0xff1020), emissiveMap: TX.tex(tail.e), emissiveIntensity: 1.2 });
    if (dm) tailMats.push(dm.material);
  } else {
    for (const side of [1, -1]) {
      const dm = addDecal(TX.tex(tail.c, { mirror: side < 0 }), side * lights.tail.x, lights.tail.y, -1, BACK, lights.tail.w, lights.tail.h * 1.7,
        { emissive: new THREE.Color(0xff1020), emissiveMap: TX.tex(tail.e, { mirror: side < 0 }), emissiveIntensity: 1.2 });
      if (dm) tailMats.push(dm.material);
    }
  }
  // grade e tomadas
  setPart('para_choque_dianteiro');
  addDecal(TX.grilleCanvas(lights.grille.kind), 0, lights.grille.y, L + 1, FWD, lights.grille.w, lights.grille.h * 1.8, lights.grille.mat || { metalness: 0.5, roughness: 0.4 });
  const intake = TX.intakeCanvas();
  if (lights.lowerIntake) {
    if (lights.lowerIntake.side) {
      for (const side of [1, -1]) addDecal(intake, side * (body.prof(L - 0.1).W - lights.lowerIntake.w * 0.45), lights.lowerIntake.y, L + 1, FWD, lights.lowerIntake.w, lights.lowerIntake.h * 1.5, { metalness: 0.2, roughness: 0.6 });
    } else addDecal(intake, 0, lights.lowerIntake.y, L + 1, FWD, lights.lowerIntake.w, lights.lowerIntake.h * 1.6, { metalness: 0.2, roughness: 0.6 });
  }
  if (lights.sideIntake) {
    for (const side of [1, -1]) {
      const dir = new THREE.Vector3(-side, 0, 0);
      addDecal(TX.intakeCanvas('tri', side < 0), side * 1.5, lights.sideIntake.y, lights.sideIntake.z, dir, lights.sideIntake.w, lights.sideIntake.h * 1.6, { metalness: 0.2, roughness: 0.6 });
    }
  }
  // difusor traseiro escuro / placas / emblemas
  setPart('acabamento');
  if (m.diffuser) addDecal(intake, 0, car.dims.clearance + 0.12, -1, BACK, body.prof(0.05).W * 1.7, 0.3, { metalness: 0.2, roughness: 0.7 });
  const plateText = 'OVR' + String(Math.abs(hashStr(car.id)) % 9000 + 1000).slice(0, 1) + 'A' + String(Math.abs(hashStr(car.id)) % 100).padStart(2, '0');
  if (m.plateFront) addDecal(TX.plateCanvas(plateText, false, m.plateText), 0, m.plateFront, L + 1, FWD, 0.40, 0.13 * 1.6, { metalness: 0.1, roughness: 0.5 });
  if (m.plateRear) addDecal(TX.plateCanvas(plateText), 0, m.plateRear, -1, BACK, 0.40, 0.13 * 1.6, { metalness: 0.1, roughness: 0.5 });
  // emblemas: símbolo da fabricante (cromado) e letreiro traseiro do modelo
  const brand = BRAND_BY_ID[car.brand];
  if (brand) {
    const bc = TX.canvas(128, 128), bg = bc.getContext('2d');
    const gr = bg.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#f4f7fa'); gr.addColorStop(0.45, '#8a929c'); gr.addColorStop(0.55, '#3a4048'); gr.addColorStop(1, '#e6eaee');
    drawSymbol(bg, brand.id, 64, 64, 124, car.brand === 'tempest' ? '#2f8bff' : gr, TX.IMAGES['sym_' + brand.id]);
    const bt = TX.tex(bc);
    if (m.rearWordmark) addDecal(TX.wordmarkCanvas(brand.displayName.toUpperCase(), car.name.toUpperCase(), m.wordmarkHex), 0, lights.tail.y - 0.12, -1, BACK, 0.72, 0.18 * 1.6, { metalness: 0.8, roughness: 0.2, emissive: new THREE.Color(m.wordmarkColor ?? 0x2f8bff), emissiveMap: TX.tex(TX.wordmarkCanvas('', car.name.toUpperCase(), m.wordmarkHex)), emissiveIntensity: 0.6 });
    addDecal(bt, m.rearWordmark ? 0 : 0.35, m.rearWordmark ? lights.tail.y + 0.05 : (m.plateRear || 0.5) + 0.17, -1, BACK, m.rearWordmark ? 0.13 : 0.11, (m.rearWordmark ? 0.13 : 0.11) * 1.6, { metalness: 1, roughness: 0.12, ...(car.brand === 'tempest' ? { emissive: new THREE.Color(0x2f8bff), emissiveMap: bt, emissiveIntensity: 0.9 } : {}) });
  } else addDecal(TX.badgeCanvas(car.maker.toUpperCase()), 0.35, (m.plateRear || 0.5) + 0.17, -1, BACK, 0.28, 0.07 * 1.6, { metalness: 1, roughness: 0.1 });

  // ---------- retrovisores ----------
  setPart('retrovisores');
  const mirrorParts = new THREE.Group();
  for (const side of [1, -1]) {
    const sx = body.sideX(m.mirrors.z, m.mirrors.y);
    const g = new THREE.Group(); g.position.set(side * (sx + 0.03), m.mirrors.y + 0.03, m.mirrors.z);
    const housing = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), paintMat);
    housing.scale.set(0.085, 0.055, 0.045); housing.position.set(side * 0.1, 0.02, -0.01); housing.castShadow = true;
    const glassM = new THREE.Mesh(new THREE.CircleGeometry(1, 20), S.mirrorGlass);
    glassM.scale.set(0.075, 0.045, 1); glassM.position.set(side * 0.1, 0.02, -0.056); glassM.rotation.y = Math.PI;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.018, 0.04), S.trim); arm.position.set(side * 0.04, 0, 0);
    g.add(housing, glassM, arm); mirrorParts.add(g);
  }
  model.add(mirrorParts);

  // ---------- limpadores ----------
  setPart('vidros');
  const wsY = body.prof(m.cabin.wsBase - 0.06).top + 0.012;
  for (const side of [1, -1]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.012), S.trim);
    wiper.position.set(side * 0.22 - 0.05, wsY, m.cabin.wsBase - 0.07); wiper.rotation.z = side * 0.08;
    model.add(wiper);
  }

  // ---------- para-choques cromados ----------
  setPart('para_choques_cromados');
  if (m.bumpers === 'chrome') {
    for (const [zEnd, dirz] of [[L, 1], [0, -1]]) {
      const yB = 0.42, pts = [];
      for (let q = -10; q <= 10; q++) {
        const t = q / 10;
        const zz = zEnd - dirz * (0.22 * Math.abs(t) ** 4);
        const W0 = body.prof(zEnd - dirz * 0.1).W;
        pts.push(new THREE.Vector3(t * (W0 + 0.025), yB, zz + dirz * 0.035));
      }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.04, 10), S.chrome);
      tube.scale.y = 0.9; model.add(tube);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.05), S.rubber);
      for (const s of [1, -1]) { const gg = guard.clone(); gg.position.set(s * 0.45, yB, zEnd + dirz * 0.06); model.add(gg); }
    }
  }

  // ---------- escapamentos ----------
  setPart('escapamentos');
  for (const ex of m.exhaust) {
 const seg = ex.kind === 'hex' ? 6 : ex.kind === 'rect' ? 4 : 20;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(ex.r * (ex.kind === 'rect' ? 1.35 : 1), ex.r * (ex.kind === 'rect' ? 1.35 : 1), 0.14, seg, 1, true, ex.kind === 'rect' ? Math.PI / 4 : 0), new THREE.MeshStandardMaterial({ color: 0xd7d9dc, metalness: 1, roughness: 0.15, side: THREE.DoubleSide }));
    tube.rotation.x = Math.PI / 2; tube.position.set(ex.x, ex.y, 0.03); model.add(tube);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(ex.r * 0.92, seg), new THREE.MeshBasicMaterial({ color: 0x050505 }));
    inner.position.set(ex.x, ex.y, 0.07); inner.rotation.y = Math.PI; model.add(inner);
  }

  // ---------- difusor (aletas) ----------
  setPart('difusor');
  if (m.diffuser) {
    const Wd = body.prof(0.2).W;
    for (let q = -3; q <= 3; q++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.11, 0.42), S.carbon);
      fin.position.set(q * Wd * 0.2, car.dims.clearance + 0.06, 0.3); fin.rotation.x = 0.2; model.add(fin);
    }
  }

  // ---------- aerofólios ----------
  setPart('aero');
  const aeroParts = new THREE.Group(); model.add(aeroParts);
  let activeWing = null;
  const deckY = (z) => body.prof(z).top;
  const buildSpoiler = (kind) => {
    aeroParts.clear(); activeWing = null;
    if (kind === 'roof') {
      // aba presa ao fim do teto, acompanhando a queda do vidro traseiro (só a Atlas usa)
      const z = m.cabin.roofRear - 0.12, y = deckY(z) + 0.012;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(body.prof(z).Tw * 2 * 0.95, 0.02, 0.22), paintMat);
      sp.position.set(0, y, z); sp.rotation.x = 0.12; aeroParts.add(sp);
    } else if (kind === 'ducktail' || kind === 'lip') {
      const z = 0.12, y = deckY(z);
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(0.3, 0); shape.lineTo(0.02, kind === 'lip' ? 0.025 : 0.065); shape.lineTo(0, 0.06); shape.closePath();
      const Wd = body.prof(z + 0.1).Tw;
      const g = new THREE.ExtrudeGeometry(shape, { depth: Wd * 2, bevelEnabled: false });
      g.translate(0, 0, -Wd); g.rotateY(-Math.PI / 2);
      const sp = new THREE.Mesh(g, kind === 'lip' ? S.carbon : paintMat); sp.position.set(0, y - 0.012, 0.0); aeroParts.add(sp);
    } else if (kind === 'gt' || kind === 'timeattack' || kind === 'active') {
      const z = kind === 'active' ? 0.28 : 0.22, y = deckY(z);
      const span = kind === 'active' ? body.prof(z).W * 1.5 : body.prof(z).W * (kind === 'timeattack' ? 1.95 : 1.75);
      const chord = kind === 'timeattack' ? 0.34 : 0.27;
      const af = new THREE.Shape(); // perfil de asa
      af.moveTo(0, 0); af.bezierCurveTo(chord * 0.15, 0.04, chord * 0.6, 0.035, chord, 0.005); af.lineTo(chord, -0.004); af.bezierCurveTo(chord * 0.6, 0.008, chord * 0.2, -0.012, 0, 0);
      const wg = new THREE.ExtrudeGeometry(af, { depth: span, bevelEnabled: false, curveSegments: 12 });
      wg.translate(-chord * 0.5, 0, -span / 2); wg.rotateY(Math.PI / 2);
      const pivot = new THREE.Group(); pivot.position.set(0, y + (kind === 'active' ? 0.03 : 0.22), z);
      const wing = new THREE.Mesh(wg, kind === 'active' ? paintMat : S.carbon); wing.castShadow = true;
      pivot.add(wing);
      if (kind !== 'active') {
        for (const s of [1, -1]) {
          const ep = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, chord * 1.15), S.carbon); ep.position.set(s * span / 2, 0.02, 0); pivot.add(ep);
          const up = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.07), S.carbon); up.position.set(s * span * 0.3, y, z + 0.02); aeroParts.add(up);
          up.position.y = y + 0.11;
        }
      } else {
        const struts = [];
        for (const s of [1, -1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1, 0.05), S.carbon); st.position.set(s * span * 0.28, y + 0.02, z); st.scale.y = 0.04; aeroParts.add(st); struts.push(st); }
        activeWing = { pivot, struts, y, base: y + 0.03 };
      }
      aeroParts.add(pivot);
      if (!activeWing) aeroParts.userData.wing = pivot;
    }
    // splitter dianteiro
    if (opts.aeroLevel >= 2 && kind !== 'kit') {
      const Wf = body.prof(L - 0.1).W;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.9, 0.015, 0.18), S.carbon);
      sp.position.set(0, body.prof(L - 0.05).sill - 0.01, L - 0.03); aeroParts.add(sp);
    }
  };
  const aeroLevel = opts.aeroLevel || 0;
  const baseSp = m.spoiler === 'gtwing' ? 'gt' : m.spoiler;
  const spoilerKind = aeroLevel >= 4 ? 'timeattack' : aeroLevel >= 3 ? 'gt' : aeroLevel >= 1 && (baseSp === 'none' || baseSp === 'roof') ? 'ducktail' : baseSp;
  buildSpoiler(m.spoiler === 'kit' ? 'kit' : m.spoiler === 'active' && aeroLevel < 3 ? 'active' : spoilerKind); // 'kit': a asa vem do kit do modelo

  // ---------- linha em C cromada (hipercarro) ----------
  setPart('acabamento');
  if (m.cLine) {
    for (const side of [1, -1]) {
      const pts = [];
      for (let q = 0; q <= 24; q++) {
        const a = -Math.PI / 2 + q / 24 * Math.PI;
        const z = 2.55 - Math.cos(a) * 0.55, y = 0.47 + Math.sin(a) * 0.25;
        pts.push(new THREE.Vector3(side * (body.sideX(z, y) + 0.008), y, z));
      }
      model.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.012, 8), S.chrome));
    }
  }

  // ---------- LED nas soleiras ----------
  setPart('iluminacao_ambiente');
  if (m.led) {
    const ledMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(m.led).multiplyScalar(2.2) });
    const zA = body.ohR + car.wheelR.R + 0.18, zB = body.ohR + car.dims.wheelbase - car.wheelF.R - 0.18;
    for (const side of [1, -1]) {
      const pts = [];
      for (let q = 0; q <= 8; q++) { const z = zA + (zB - zA) * q / 8, y = body.prof(z).sill + 0.04; pts.push(new THREE.Vector3(side * (body.sideX(z, y) + 0.006), y, z)); }
      model.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 6), ledMat));
    }
  }
  // ---------- ornamento do capô (removível na pintura) ----------
  setPart('acabamento');
  if (m.ornament && paint.ornament !== false) {
    const sh = new THREE.Shape();
    const P = [[0, 0], [14, 0], [18, 12], [24, 26], [34, 32], [40, 34], [32, 37], [42, 42], [36, 48], [28, 50], [24, 56], [14, 72], [20, 54], [16, 52], [6, 66], [12, 48], [2, 44], [6, 36], [-2, 30], [4, 22], [-4, 14], [2, 8]];
    sh.moveTo(P[0][0], P[0][1]); for (const p of P.slice(1)) sh.lineTo(p[0], p[1]); sh.closePath();
    const og = new THREE.ExtrudeGeometry(sh, { depth: 8, bevelEnabled: true, bevelThickness: 1.5, bevelSize: 1.2, bevelSegments: 2 });
    og.translate(-18, 0, -4); og.scale(0.0032, 0.0032, 0.0032); og.rotateY(-Math.PI / 2);
    const om = new THREE.Mesh(og, new THREE.MeshStandardMaterial({ color: 0xd8b45a, metalness: 1, roughness: 0.18 }));
    const oz = L - 0.34; om.position.set(0, body.prof(oz).top + 0.012, oz); om.castShadow = true;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.025, 16), S.chrome); base.position.set(0, body.prof(oz).top + 0.006, oz);
    model.add(om, base);
  }
  // ---------- ganchos de reboque dianteiros ----------
  setPart('para_choque_dianteiro');
  if (m.towHooks) {
    for (const sx of [-0.34, 0.34]) {
      const hk = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 8, 20), S.chrome);
      hk.position.set(sx, body.prof(L - 0.05).sill + 0.1, L + 0.02); model.add(hk);
    }
  }

  // ---------- interior ----------
  setPart('cockpit');
  const interior = new THREE.Group(); model.add(interior);
  {
    const c = m.cabin, zDash = c.wsBase - 0.22, beltY = body.prof(zDash).belt;
    const Wi = body.prof(zDash).W - 0.12;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(Wi * 2, 0.14, 0.38), S.interior); dash.position.set(0, beltY - 0.04, zDash); interior.add(dash);
    const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.08), new THREE.MeshBasicMaterial({ color: 0x39d8ff })); cluster.position.set(0.37, beltY + 0.035, zDash - 0.15); cluster.rotation.x = -0.9; cluster.rotation.y = Math.PI; interior.add(cluster);
    const wheelS = new THREE.Group(); wheelS.position.set(0.37, beltY + 0.0, zDash - 0.32); wheelS.rotation.x = -0.35;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 28), S.rubber); wheelS.add(rim);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.02), S.interior); wheelS.add(spoke);
    interior.add(wheelS);
    const seatY = car.dims.clearance + 0.18;
    for (const sx of [0.37, -0.37]) {
      const seat = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.5), S.seat); base.position.y = 0;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.12), S.seat); back.position.set(0, 0.3, -0.3); back.rotation.x = -0.22;
      const headr = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.1), S.seat); headr.position.set(0, 0.68, -0.37);
      const bolsterL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.16), S.seat); bolsterL.position.set(0.24, 0.28, -0.25);
      const bolsterR = bolsterL.clone(); bolsterR.position.x = -0.24;
      seat.add(base, back, headr, bolsterL, bolsterR);
      seat.position.set(sx, seatY, zDash - 0.85); interior.add(seat);
    }
    const tunnel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.9), S.interior); tunnel.position.set(0, seatY, zDash - 0.6); interior.add(tunnel);
    if (car.model.style === 'hatch80' || car.model.style === 'coupe70') {
      const rear = new THREE.Mesh(new THREE.BoxGeometry(Wi * 1.8, 0.45, 0.15), S.seat); rear.position.set(0, seatY + 0.25, c.roofRear + 0.25); rear.rotation.x = -0.2; interior.add(rear);
    }
    interior.userData.wheel = wheelS;
  }

  // ---------- kit de componentes do modelo (montado sobre a carroceria-base) ----------
  setPart('kit');
  const kit = m.kit && KITS[m.kit] ? KITS[m.kit]({ car, rt, paint, body, model, paintMat, S, addDecal, hit, interior, opts }) : null;

  // ---------- preparação instalada na garagem (motor aparente, saídas de ar, intercooler, nitro, carbono) ----------
  setPart('preparacao');
  buildMods({ car, rt, body, model, hit, addDecal, interior }, up);

  // ---------- rodas + suspensão ----------
  const wheels = [];
  const wheelProtos = { true: buildWheel(car, true, paint, S), false: buildWheel(car, false, paint, S) };
  const susVis = new THREE.Group(); susVis.name = 'peça:suspensao'; susVis.userData.part = { id: 'suspensao', ...PART_INFO.suspensao }; root.add(susVis);
  const six = rt.wheels.length > 4;
  for (let i = 0; i < rt.wheels.length; i++) {
    const wd = rt.wheels[i];
    const proto = wheelProtos[wd.front];
    const side = wd.left ? 1 : -1;
    const wroot = new THREE.Group();
    const steer = new THREE.Group(); const camber = new THREE.Group(); const spin = new THREE.Group(); const mir = new THREE.Group();
    wroot.add(steer); steer.add(camber); camber.add(spin); spin.add(mir);
    mir.scale.x = side;
    const wg = proto.group.clone(true);
    // material de disco individual (temperatura por roda)
    const discMat = proto.discMat.clone();
    wg.traverse((o) => { if (o.isMesh && Array.isArray(o.material)) o.material = o.material.map((mm) => (mm === proto.discMat ? discMat : mm)); });
    mir.add(wg);
    const cal = buildCaliper(paint.caliper, proto.discR, proto.w);
    const calHolder = new THREE.Group(); calHolder.scale.x = side; calHolder.add(cal.mesh); camber.add(calHolder);
    // coilover
    const coilLen = 0.32;
    const coil = new THREE.Group();
    const spring = new THREE.Mesh(helixGeometry(0.05, 1, 7, 0.008), S.spring);
    const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 10), S.metal);
    coil.add(spring, damper);
    susVis.add(coil);
    // braço inferior
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1, 0.025, 0.05), S.metal); susVis.add(arm);
    // três eixos: FL/FR/ML/MR/RL/RR (+x do corpo = lado esquerdo); dois eixos: nomes originais (DE/DD/TE/TD)
    wroot.name = 'peça:roda_' + (six ? ['F', 'M', 'R'][wd.axle] + (wd.left ? 'L' : 'R') : (wd.front ? 'D' : 'T') + (wd.left ? 'E' : 'D')); wroot.userData.part = { id: wroot.name.slice(5), ...PART_INFO.roda };
    root.add(wroot);
    wheels.push({ root: wroot, steer, camber, spin, discMat, caliper: cal, coil, spring, damper, arm, side, def: wd, coilLen });
  }
  // eixo rígido
  let axleBeam = null;
  if (car.susp.solidRear) { axleBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 12), S.metal); root.add(axleBeam); }

  // ---------- brilhos (sprites aditivos) e chamas ----------
  setPart('efeitos_luz');
  const glowMatHead = new THREE.SpriteMaterial({ map: S.glow, color: m.headGlow ?? 0xdfeeff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.0 });
  const glowMatTail = new THREE.SpriteMaterial({ map: S.glow, color: 0xff2030, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 });
  const glows = { head: [], tail: [] };
  for (const side of [1, -1]) {
    const h = new THREE.Sprite(glowMatHead); h.position.set(side * lights.head.x, lights.head.y, L + 0.02); h.scale.set(0.7, 0.45, 1); model.add(h); glows.head.push(h);
    const t = new THREE.Sprite(glowMatTail); t.position.set(lights.tail.kind === 'bar' ? side * 0.5 : side * lights.tail.x, lights.tail.y, -0.03); t.scale.set(0.45, 0.3, 1); model.add(t); glows.tail.push(t);
  }
  // chama do nitro na cor da assinatura da fabricante (DNA); TEMPEST mantém a chama original
  const flameMat = new THREE.MeshBasicMaterial({ color: m.flameColor ?? ((car.brand !== 'tempest' && BRAND_DNA[car.brand]?.nitro?.color) || 0x7fb6ff), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = [];
  for (const ex of m.exhaust) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(ex.r * 0.9, 0.5, 12, 1, true), flameMat);
    f.rotation.x = -Math.PI / 2; f.position.set(ex.x, ex.y, -0.22); model.add(f); flames.push(f);
  }
  // neon inferior
  let underglow = null;
  if (paint.underglow && paint.underglow !== 'none') {
    underglow = new THREE.Mesh(new THREE.PlaneGeometry(car.dims.width * 1.3, L * 1.05), new THREE.MeshBasicMaterial({ map: S.glow, color: new THREE.Color(paint.underglow), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
    underglow.rotation.x = -Math.PI / 2; underglow.position.set(0, 0.02, L / 2); model.add(underglow);
  }

  root.traverse((o) => { if (o.isMesh && o !== bodyMesh) { o.castShadow = o.castShadow || false; } });

  model.add = addRaw; // fim da montagem
  const api = {
    parts, partManifest: () => partManifest(car, root, parts),
    // vista explodida e isolamento de peças (para refazer/inspecionar uma peça sem tocar nas outras)
    explodeParts(k) { for (const [id, g] of Object.entries(parts)) { const d = PART_INFO[id]?.dir || [0, 0, 0]; g.position.set(d[0] * k, d[1] * k, d[2] * k); } kit?.explode?.(k * 0.6); },
    showParts(ids) { const set = ids ? new Set(ids) : null; for (const [id, g] of Object.entries(parts)) g.visible = !set || set.has(id); for (const w of wheels) w.root.visible = !set || set.has('rodas'); susVis.visible = !set || set.has('suspensao'); },
    root, model, bodyMesh, paintMat, glass, wheels, headMats, tailMats, glows, flames, interior, mirrorParts, susVis, decalMeshes, kit,
    car, rt,
    lightsOn: true,
    setLights(on, glow = 1) { this.lightsOn = on; this.glowK = glow; },
    setLOD(level) {
      // 0 = completo, 1 = médio (sem interior/suspensão), 2 = distante
      interior.visible = level === 0; susVis.visible = level === 0;
      for (const w of wheels) w.caliper.mesh.visible = level < 2;
      for (const d of decalMeshes) d.visible = level < 2 || tailMats.includes(d.material) || headMats.includes(d.material);
      kit?.setLOD?.(level);
    },
    update(v, dt, t) {
      const rtw = rt.wheels;
      for (let i = 0; i < wheels.length; i++) {
        const w = wheels[i], pw = v ? v.wheels[i] : null, d = rtw[i];
        const L2 = pw ? pw.L : d.Lmax - d.cStatic;
        const y = d.mountY - L2;
        w.root.position.set(d.x, y, d.z);
        w.steer.rotation.y = pw ? pw.steer : 0;
        const cam = pw ? pw.camber : d.camberStatic;
        w.camber.rotation.z = w.side > 0 ? -cam : cam;
        w.spin.rotation.x = pw ? pw.angle : 0;
        if (pw) w.discMat.emissiveIntensity = Math.max(0, Math.min(2.5, (pw.bTemp - 280) / 260));
        // coilover entre o ponto de montagem e o cubo
        const top = _v1.set(d.x - w.side * 0.14, d.mountY + 0.02, d.z);
        const bot = _v2.set(d.x - w.side * 0.12, y + 0.02, d.z + (d.front ? 0.02 : -0.02));
        const len = top.distanceTo(bot);
        w.coil.position.copy(top).add(bot).multiplyScalar(0.5);
        w.spring.scale.set(1, len * 0.82, 1); w.damper.scale.set(1, len, 1);
        w.coil.quaternion.setFromUnitVectors(_Y, _v3.subVectors(top, bot).normalize());
        const inner = _v1.set(d.x * 0.35, y - 0.06, d.z);
        const outer = _v2.set(d.x - w.side * 0.06, y - 0.08, d.z);
        w.arm.position.copy(inner).add(outer).multiplyScalar(0.5);
        w.arm.scale.x = inner.distanceTo(outer);
        w.arm.rotation.z = Math.atan2(outer.y - inner.y, outer.x - inner.x);
      }
      if (axleBeam) {
        const a = wheels[2].root.position, b = wheels[3].root.position;
        axleBeam.position.copy(a).add(b).multiplyScalar(0.5);
        axleBeam.scale.y = a.distanceTo(b) - 0.2;
        axleBeam.rotation.set(0, 0, Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2);
      }
      if (v) {
        const braking = v.brk > 0.05 || v.input.handbrake > 0.5;
        for (const mt of tailMats) mt.emissiveIntensity = braking ? 4.5 : 1.3;
        glowMatTail.opacity = braking ? 0.95 : 0.35;
        for (const g of glows.tail) g.scale.set(braking ? 0.75 : 0.45, braking ? 0.45 : 0.3, 1);
        const n = v.nitroActive ? 1 : m.modeFlames && v.modeRamp > 0 ? 0.6 * v.modeRamp : 0;
        flameMat.opacity += ((n ? 0.85 : 0) - flameMat.opacity) * Math.min(1, dt * 12);
        for (const f of flames) { const s = 0.7 + Math.random() * 0.6; f.scale.set(1, s * (0.6 + n), 1); f.position.z = -0.22 * s; }
        if (interior.userData.wheel) interior.userData.wheel.rotation.z = -(v.steerAngle || 0) * 8;
        if (activeWing) {
          const ang = v.wingAngle || 0, raise = Math.min(1, ang / 10) * 0.16 + (ang > 20 ? 0.06 : 0);
          activeWing.pivot.position.y = activeWing.base + raise;
          activeWing.pivot.rotation.x = -ang * Math.PI / 180;
          for (const st of activeWing.struts) { st.scale.y = Math.max(0.02, raise + 0.02); st.position.y = activeWing.y + (raise + 0.02) / 2; }
        }
      }
      kit?.update?.(v, dt, t);
      const on = this.lightsOn;
      for (const mt of headMats) mt.emissiveIntensity = on ? 2.6 : 0.35;
      glowMatHead.opacity = on ? 0.85 * (this.glowK ?? 1) : 0;
    },
  };
  api.setLOD(0);
  api.update(null, 0, 0);
  return api;
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
// catálogo de peças (manual de modelagem modular P01–P16): etapa, descrição e direção da vista explodida
export const PART_INFO = {
  chassi: { step: 'P01', label: 'Chassi / assoalho', dir: [0, -0.6, 0] },
  carroceria: { step: 'P02–P05', label: 'Carroceria (loft por seções: soleiras, pilares, teto, capô, portas e para-lamas recortados)', dir: [0, 0, 0] },
  caixas_de_roda: { step: 'P05', label: 'Caixas de roda (forro interno)', dir: [0, -0.3, 0] },
  para_choque_dianteiro: { step: 'P06', label: 'Para-choque dianteiro: grade, tomadas, ganchos', dir: [0, 0, 0.8] },
  farois: { step: 'P09', label: 'Faróis (carcaça, lente e emissor)', dir: [0, 0.1, 0.9] },
  lanternas: { step: 'P09', label: 'Lanternas (freio, ré)', dir: [0, 0.1, -0.9] },
  acabamento: { step: 'P15', label: 'Emblemas, placas, letreiros e frisos', dir: [0, 0.3, -0.5] },
  retrovisores: { step: 'P08', label: 'Retrovisores', dir: [0, 0.4, 0] },
  vidros: { step: 'P08', label: 'Vidros e limpadores', dir: [0, 0.5, 0.2] },
  para_choques_cromados: { step: 'P06/P07', label: 'Para-choques cromados', dir: [0, -0.2, 0] },
  escapamentos: { step: 'P07/P12', label: 'Escapamentos', dir: [0, -0.2, -0.8] },
  difusor: { step: 'P07/P14', label: 'Difusor', dir: [0, -0.4, -0.6] },
  aero: { step: 'P14', label: 'Aerofólio, spoiler e suportes', dir: [0, 0.9, -0.5] },
  iluminacao_ambiente: { step: 'P09', label: 'LED das soleiras', dir: [0, -0.3, 0] },
  cockpit: { step: 'P13', label: 'Cockpit: painel, volante, bancos, console', dir: [0, 1.4, 0] },
  preparacao: { step: 'P12/P15', label: 'Peças instaladas na garagem: motor aparente da troca, saídas de ar, intercooler, nitro, carbono', dir: [0, 0.8, 0] },
  kit: { step: 'P14/P15', label: 'Kit de componentes da fabricante (cada componente é um grupo próprio)', dir: [0, 0.2, 0] },
  efeitos_luz: { step: 'P09', label: 'Brilhos e chamas (efeitos)', dir: [0, 0, 0] },
  roda: { step: 'P10', label: 'Roda: pneu, aro, raios, cubo, porcas, disco (gira) e pinça (não gira)' },
  suspensao: { step: 'P11', label: 'Suspensão: molas, amortecedores, braços' },
};
// manifesto da montagem: peças, malhas, triângulos, materiais e caixa de cada peça (para refazer peça a peça)
export function partManifest(car, root, parts) {
  root.updateMatrixWorld(true);
  const info = (obj) => {
    let meshes = 0, tris = 0; const mats = new Set(); const box = new THREE.Box3();
    obj.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      meshes++; const g = o.geometry; const n = g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3;
      tris += Math.round(n * (o.isInstancedMesh ? o.count : 1));
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m && mats.add(m.type));
      if (g.attributes.position?.count) { g.computeBoundingBox(); box.union(g.boundingBox.clone().applyMatrix4(o.matrixWorld)); }
    });
    const r = (v) => +v.toFixed(3);
    return { meshes, triangles: tris, materials: [...mats], box: box.isEmpty() ? null : { min: [r(box.min.x), r(box.min.y), r(box.min.z)], max: [r(box.max.x), r(box.max.y), r(box.max.z)] } };
  };
  const list = Object.entries(parts).map(([id, g]) => ({ id, ...(PART_INFO[id] ? { step: PART_INFO[id].step, label: PART_INFO[id].label } : {}), ...info(g),
    components: g.children.filter((c) => c.name?.startsWith('kit:')).flatMap((k) => k.children.map((c) => c.name.replace('componente:', ''))) }));
  root.traverse((o) => { if (o.name?.startsWith('peça:roda_') || o.name === 'peça:suspensao') list.push({ id: o.name.slice(5), step: o.userData.part?.step, label: o.userData.part?.label, ...info(o) }); });
  const total = list.reduce((a, p) => a + p.triangles, 0);
  return {
    id: car.id, brand: car.brand, name: car.name,
    dimensionsM: { length: car.dims.length, width: car.dims.width, height: car.dims.height, clearance: car.dims.clearance },
    wheelbaseM: car.dims.wheelbase, trackM: { front: car.dims.trackF, rear: car.dims.trackR }, wheelRadiusM: { front: car.wheelF.R, rear: car.wheelR.R },
    template: car.model.template || null, kit: car.model.kit || null, rim: car.model.rim?.style, lights: { head: car.model.lights.head.kind, tail: car.model.lights.tail.kind, grille: car.model.lights.grille.kind },
    hierarchy: 'root > modelo > peça:* (carroceria, chassi, …, kit > componente:*) ; root > peça:roda_* > esterço > cambagem > giro > roda (pinça no esterço) ; root > peça:suspensao',
    parts: list, triangles: total,
  };
}
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
