// Texturas procedurais (canvas) — faróis, lanternas, grades, pneus, discos, placas, pintura.
import * as THREE from 'three';
import { drawSymbol } from '../data/brands.js';

// imagens externas pré-carregadas (decalques de marca)
export const IMAGES = {};
export function preloadImages(list) {
  return Promise.all(Object.entries(list).map(([k, url]) => new Promise((res) => { const im = new Image(); im.onload = () => { IMAGES[k] = im; res(); }; im.onerror = () => res(); im.src = url; })));
}

export function canvas(w, h) {
  const c = typeof OffscreenCanvas !== 'undefined' && false ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function tex(c, opts = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso ?? 8;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  if (opts.mirror) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; }
  t.needsUpdate = true;
  return t;
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}

function poly(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }

function chromeGrad(g, x0, y0, x1, y1) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, '#f4f7fa'); gr.addColorStop(0.35, '#8a929c'); gr.addColorStop(0.5, '#2c3138'); gr.addColorStop(0.65, '#a8b0ba'); gr.addColorStop(1, '#e6eaee');
  return gr;
}

function reflector(g, cx, cy, r) {
  const gr = g.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.05, cx, cy, r);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, '#cfd6de'); gr.addColorStop(0.6, '#59616b'); gr.addColorStop(0.85, '#c7ced6'); gr.addColorStop(1, '#2a2f35');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  // facetas
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1;
  for (let a = 0; a < 12; a++) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a * 0.52) * r, cy + Math.sin(a * 0.52) * r); g.stroke(); }
}

function lensShine(g, w, h) {
  const gr = g.createLinearGradient(0, 0, w * 0.6, h);
  gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}

// ---------- faróis ----------
// retorna { map, emissive } canvases (512x256)
export function headlightCanvases(kind) {
  const W = 512, H = 256;
  const c = canvas(W, H), e = canvas(W, H);
  const g = c.getContext('2d'), ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  if (kind === 'rect') {
    rr(g, 6, 20, W - 12, H - 40, 18); g.fillStyle = chromeGrad(g, 0, 0, 0, H); g.fill();
    rr(g, 22, 36, W - 44, H - 72, 10); g.fillStyle = '#1b1f25'; g.fill();
    reflector(g, 150, H / 2, 82); reflector(g, 360, H / 2, 70);
    // lente prismática
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2;
    for (let x = 30; x < W - 30; x += 14) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, H - 40); g.stroke(); }
    // pisca âmbar
    g.fillStyle = 'rgba(255,170,40,0.85)'; g.fillRect(W - 70, 44, 40, H - 88);
    ge.fillStyle = '#fff'; ge.beginPath(); ge.arc(150, H / 2, 40, 0, 7); ge.fill(); ge.beginPath(); ge.arc(360, H / 2, 32, 0, 7); ge.fill();
    lensShine(g, W, H);
  } else if (kind === 'twinround') {
    g.fillStyle = '#16191e'; rr(g, 4, 10, W - 8, H - 20, 30); g.fill();
    for (const cx of [128, 384]) {
      g.fillStyle = chromeGrad(g, cx - 110, 0, cx + 110, H); g.beginPath(); g.arc(cx, H / 2, 112, 0, 7); g.fill();
      reflector(g, cx, H / 2, 96);
      g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 2;
      for (let r = 20; r < 96; r += 14) { g.beginPath(); g.arc(cx, H / 2, r, 0, 7); g.stroke(); }
      ge.fillStyle = '#fff'; ge.beginPath(); ge.arc(cx, H / 2, 46, 0, 7); ge.fill();
    }
    lensShine(g, W, H);
  } else if (kind === 'slant') {
    const shape = [[10, 60], [W - 10, 12], [W - 40, H - 30], [60, H - 10]];
    poly(g, shape); g.fillStyle = '#20242b'; g.fill();
    g.lineWidth = 8; g.strokeStyle = '#0b0d10'; g.stroke();
    // projetor
    g.fillStyle = chromeGrad(g, 120, 40, 260, 220); g.beginPath(); g.arc(190, 140, 70, 0, 7); g.fill();
    const lg = g.createRadialGradient(175, 125, 5, 190, 140, 52); lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.4, '#7fa6c9'); lg.addColorStop(1, '#0c1522');
    g.fillStyle = lg; g.beginPath(); g.arc(190, 140, 52, 0, 7); g.fill();
    reflector(g, 360, 100, 60);
    g.fillStyle = 'rgba(255,165,30,0.9)'; poly(g, [[W - 60, 22], [W - 14, 14], [W - 40, 120], [W - 80, 120]]); g.fill();
    ge.fillStyle = '#fff'; ge.beginPath(); ge.arc(190, 140, 36, 0, 7); ge.fill(); ge.beginPath(); ge.arc(360, 100, 26, 0, 7); ge.fill();
    lensShine(g, W, H);
  } else if (kind === 'yblade') {
    const shape = [[0, 90], [W, 10], [W - 30, 120], [80, H - 20]];
    poly(g, shape); g.fillStyle = '#0d0f13'; g.fill();
    // Y em LED
    const ys = (ctx, col, lw) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(40, 110); ctx.lineTo(260, 90); ctx.lineTo(W - 30, 30); ctx.moveTo(260, 90); ctx.lineTo(W - 60, 110); ctx.stroke();
    };
    ys(g, '#e9f4ff', 14); ys(ge, '#ffffff', 16);
    for (const cx of [330, 400]) { g.fillStyle = '#1e2530'; g.beginPath(); g.arc(cx, 75, 24, 0, 7); g.fill(); g.fillStyle = '#9fc2e6'; g.beginPath(); g.arc(cx, 75, 12, 0, 7); g.fill(); ge.fillStyle = '#bbb'; ge.beginPath(); ge.arc(cx, 75, 12, 0, 7); ge.fill(); }
    lensShine(g, W, H);
  } else if (kind === 'quad') {
    rr(g, 0, 70, W, 120, 50); g.fillStyle = '#0b0d11'; g.fill();
    for (let i = 0; i < 4; i++) {
      const x = 40 + i * 112;
      rr(g, x, 98, 88, 62, 12); g.fillStyle = '#d9ecff'; g.fill();
      rr(ge, x, 98, 88, 62, 12); ge.fillStyle = '#ffffff'; ge.fill();
      g.fillStyle = 'rgba(30,40,55,0.6)'; g.fillRect(x + 8, 112, 72, 6);
    }
    lensShine(g, W, H);
  } else if (kind === 'sixround') {
    // três projetores redondos por lado com anéis de LED azul
    rr(g, 0, 40, W, 176, 60); g.fillStyle = '#05070b'; g.fill();
    for (let i = 0; i < 3; i++) {
      const cx = 90 + i * 166, cy = 128, r = 62;
      g.fillStyle = chromeGrad(g, cx - r, cy - r, cx + r, cy + r); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
      g.fillStyle = '#0a1020'; g.beginPath(); g.arc(cx, cy, r - 10, 0, 7); g.fill();
      g.strokeStyle = '#5fb0ff'; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, r - 16, 0, 7); g.stroke();
      const lg = g.createRadialGradient(cx - 8, cy - 8, 2, cx, cy, 30); lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.5, '#9cc8ff'); lg.addColorStop(1, '#14223a');
      g.fillStyle = lg; g.beginPath(); g.arc(cx, cy, 28, 0, 7); g.fill();
      ge.strokeStyle = '#fff'; ge.lineWidth = 12; ge.beginPath(); ge.arc(cx, cy, r - 16, 0, 7); ge.stroke();
      ge.fillStyle = '#aaa'; ge.beginPath(); ge.arc(cx, cy, 24, 0, 7); ge.fill();
    }
    lensShine(g, W, H);
  } else if (kind === 'rectblue') {
    rr(g, 6, 40, W - 12, 176, 16); g.fillStyle = chromeGrad(g, 0, 40, 0, 216); g.fill();
    rr(g, 18, 52, W - 36, 152, 10); g.fillStyle = '#060a12'; g.fill();
    for (const cx of [150, 300]) { g.fillStyle = '#1a2436'; g.beginPath(); g.arc(cx, 128, 52, 0, 7); g.fill(); const lg = g.createRadialGradient(cx - 10, 118, 4, cx, 128, 44); lg.addColorStop(0, '#fff'); lg.addColorStop(0.5, '#7fb8ff'); lg.addColorStop(1, '#0c1830'); g.fillStyle = lg; g.beginPath(); g.arc(cx, 128, 44, 0, 7); g.fill(); ge.fillStyle = '#ddd'; ge.beginPath(); ge.arc(cx, 128, 40, 0, 7); ge.fill(); }
    g.fillStyle = '#4da3ff'; rr(g, 380, 70, 100, 116, 10); g.fill(); rr(ge, 380, 70, 100, 116, 10); ge.fillStyle = '#fff'; ge.fill();
    g.fillRect(30, 188, W - 60, 10); ge.fillRect(30, 188, W - 60, 10);
    lensShine(g, W, H);
  } else if (kind === 'angular') {
    const shape = [[0, 120], [60, 50], [W - 10, 30], [W - 40, 150], [140, 210], [20, 200]];
    poly(g, shape); g.fillStyle = '#04060b'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#2a313b'; g.stroke();
    const led = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(70, 90); ctx.lineTo(120, 170); ctx.lineTo(220, 170); ctx.lineTo(250, 90); ctx.moveTo(290, 80); ctx.lineTo(310, 160); ctx.lineTo(420, 150); ctx.lineTo(470, 60); ctx.stroke(); };
    led(g, '#5aa8ff', 18); led(ge, '#fff', 20);
    lensShine(g, W, H);
  } else if (kind === 'atlasA') {
    // ATLAS: caixa trapezoidal angular, projetor retangular e DRL em "A" abstrato (duas pernas + travessa)
    const shape = [[8, 52], [W - 36, 22], [W - 8, H - 34], [26, H - 18]];
    poly(g, shape); g.fillStyle = '#14181e'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#8a939d'; g.stroke();
    rr(g, 300, 70, 150, 110, 10); g.fillStyle = chromeGrad(g, 300, 70, 450, 180); g.fill();
    rr(g, 312, 82, 126, 86, 8); const lg = g.createLinearGradient(312, 82, 438, 168); lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.5, '#a9c7dd'); lg.addColorStop(1, '#16222e'); g.fillStyle = lg; g.fill();
    rr(ge, 318, 88, 114, 74, 8); ge.fillStyle = '#e8e8e8'; ge.fill();
    const A = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
      ctx.beginPath(); ctx.moveTo(40, 200); ctx.lineTo(118, 70); ctx.lineTo(284, 52); ctx.moveTo(150, 196); ctx.lineTo(196, 120); ctx.stroke(); };
    A(g, '#dff3ff', 14); A(ge, '#ffffff', 16); // perna + ápice do A abstratos (sem letra literal)
    g.fillStyle = 'rgba(255,170,40,0.85)'; poly(g, [[W - 60, 30], [W - 30, 26], [W - 16, 90], [W - 50, 92]]); g.fill();
    lensShine(g, W, H);
  } else if (kind === 'kazeCurve') {
    // KAZE: caixa afilada em curva (fluxo), sobrancelha de LED curva e projetor único
    const path = (ctx) => { ctx.beginPath(); ctx.moveTo(6, 150); ctx.quadraticCurveTo(150, 40, W - 8, 30); ctx.quadraticCurveTo(W - 40, 120, 300, 190); ctx.quadraticCurveTo(140, 236, 6, 150); ctx.closePath(); };
    path(g); g.fillStyle = '#0f1318'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#2a3038'; g.stroke();
    g.fillStyle = chromeGrad(g, 120, 90, 250, 210); g.beginPath(); g.arc(185, 150, 56, 0, 7); g.fill();
    const lg = g.createRadialGradient(172, 138, 4, 185, 150, 44); lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.45, '#8fdcff'); lg.addColorStop(1, '#0a1a26'); g.fillStyle = lg; g.beginPath(); g.arc(185, 150, 42, 0, 7); g.fill();
    ge.fillStyle = '#ddd'; ge.beginPath(); ge.arc(185, 150, 32, 0, 7); ge.fill();
    const brow = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(40, 132); ctx.quadraticCurveTo(170, 60, W - 34, 46); ctx.stroke(); };
    brow(g, '#d8fbff', 12); brow(ge, '#ffffff', 14);
    g.fillStyle = 'rgba(255,165,30,0.85)'; g.beginPath(); g.moveTo(W - 120, 92); g.quadraticCurveTo(W - 60, 70, W - 40, 56); g.lineTo(W - 56, 104); g.closePath(); g.fill();
    lensShine(g, W, H);
  } else if (kind === 'predatorEye') {
    // CAÇADOR: olho estreito de predador — amêndoa afilada, íris violeta com pupila em fenda, sobrancelha de LED
    const eye = (ctx) => { ctx.beginPath(); ctx.moveTo(8, 168); ctx.quadraticCurveTo(170, 46, W - 10, 40); ctx.quadraticCurveTo(W - 90, 168, 250, 206); ctx.quadraticCurveTo(120, 220, 8, 168); ctx.closePath(); };
    eye(g); g.fillStyle = '#060309'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#2a2233'; g.stroke();
    const glow = g.createRadialGradient(300, 128, 6, 300, 128, 120); glow.addColorStop(0, '#ffffff'); glow.addColorStop(0.18, '#f0c8ff'); glow.addColorStop(0.45, '#b03cff'); glow.addColorStop(1, 'rgba(60,0,90,0)');
    g.save(); eye(g); g.clip(); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.fillStyle = '#12001c'; g.beginPath(); g.ellipse(300, 128, 9, 44, 0.25, 0, 7); g.fill(); g.restore();
    const brow = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(20, 160); ctx.quadraticCurveTo(170, 58, W - 24, 48); ctx.stroke(); ctx.beginPath(); ctx.moveTo(60, 192); ctx.quadraticCurveTo(200, 214, W - 110, 150); ctx.stroke(); };
    brow(g, '#e4a6ff', 10); brow(ge, '#ffffff', 12);
    ge.save(); eye(ge); ge.clip(); const ge2 = ge.createRadialGradient(300, 128, 4, 300, 128, 110); ge2.addColorStop(0, '#fff'); ge2.addColorStop(0.5, '#aaa'); ge2.addColorStop(1, '#000'); ge.fillStyle = ge2; ge.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.beginPath(); ge.ellipse(300, 128, 9, 44, 0.25, 0, 7); ge.fill(); ge.restore();
    lensShine(g, W, H);
  } else if (kind === 'forgeEye') {
    // MINOGON: olho em lâmina facetada, contorno de LED âmbar-laranja e três projetores em cristal
    const eye = [[8, 170], [120, 96], [W - 10, 38], [W - 70, 150], [300, 200], [100, 210]];
    poly(g, eye); g.fillStyle = '#070505'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#3a2418'; g.stroke();
    const contour = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineJoin = 'miter';
      ctx.beginPath(); ctx.moveTo(24, 166); ctx.lineTo(128, 104); ctx.lineTo(W - 30, 48); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(60, 200); ctx.lineTo(300, 190); ctx.lineTo(W - 80, 146); ctx.stroke(); };
    contour(g, '#ffb347', 12); contour(ge, '#ffffff', 14);
    for (const [cx, cy, r] of [[200, 150, 30], [290, 128, 30], [380, 100, 28]]) {
      const pts = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      poly(g, pts); const lg = g.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, r); lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.5, '#ffe2b0'); lg.addColorStop(1, '#5a2a08'); g.fillStyle = lg; g.fill();
      poly(ge, pts); ge.fillStyle = '#ccc'; ge.fill();
    }
    lensShine(g, W, H);
  } else if (kind === 'celesteBlade') {
    // CELESTE: lâmina estreita e afiada com sobrancelha de LED (cor pela luz do farol) e três refletores
    const blade = [[6, 176], [140, 112], [W - 8, 46], [W - 40, 104], [300, 170], [110, 200]];
    poly(g, blade); g.fillStyle = '#060607'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#2a2a30'; g.stroke();
    const led = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(18, 172); ctx.lineTo(142, 118); ctx.lineTo(W - 20, 54); ctx.stroke(); ctx.beginPath(); ctx.moveTo(150, 186); ctx.lineTo(300, 160); ctx.stroke(); };
    led(g, '#fff2c8', 12); led(ge, '#ffffff', 14);
    for (const [cx, cy] of [[250, 140], [330, 118], [405, 96]]) { const lg = g.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 22); lg.addColorStop(0, '#fff'); lg.addColorStop(1, '#3a3a40'); g.fillStyle = lg; g.beginPath(); g.ellipse(cx, cy, 24, 14, -0.35, 0, 7); g.fill(); ge.fillStyle = '#999'; ge.beginPath(); ge.ellipse(cx, cy, 18, 10, -0.35, 0, 7); ge.fill(); }
    lensShine(g, W, H);
  } else if (kind === 'eclipseEye') {
    // ECLIPSE: carcaça angular escura, anel de LED rosa ao redor do projetor e sobrancelha rosa em ângulo (olhar agressivo)
    poly(g, [[8, 70], [W - 10, 18], [W - 30, 200], [60, 236], [10, 180]]); g.fillStyle = '#07070a'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#26262c'; g.stroke();
    const brow = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(24, 96); ctx.lineTo(W * 0.55, 40); ctx.lineTo(W - 26, 34); ctx.stroke(); ctx.beginPath(); ctx.moveTo(40, 214); ctx.lineTo(W * 0.42, 226); ctx.stroke(); };
    brow(g, '#ff7ad4', 13); brow(ge, '#ffffff', 15);
    const cx = W * 0.6, cy = H * 0.56, R0 = 70;
    const ring = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, R0, 0, Math.PI * 2); ctx.stroke(); };
    ring(g, '#ff4cc4', 16); ring(ge, '#ffffff', 18);
    const lg = g.createRadialGradient(cx - 10, cy - 10, 4, cx, cy, R0 - 10); lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.5, '#ffd6f2'); lg.addColorStop(1, '#3a2a36');
    g.fillStyle = lg; g.beginPath(); g.arc(cx, cy, R0 - 12, 0, Math.PI * 2); g.fill();
    ge.fillStyle = '#bbbbbb'; ge.beginPath(); ge.arc(cx, cy, R0 - 26, 0, Math.PI * 2); ge.fill();
    lensShine(g, W, H);
  } else if (kind === 'pulsarEye') {
    // PULSAR: farol angular estreito com dupla lâmina de LED rosa e ponta verde-limão
    poly(g, [[6, 150], [W - 6, 40], [W - 30, 120], [40, 220]]); g.fillStyle = '#060608'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#2a2a30'; g.stroke();
    const led = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(30, 160); ctx.lineTo(W * 0.5, 96); ctx.lineTo(W - 24, 56); ctx.stroke(); ctx.beginPath(); ctx.moveTo(70, 196); ctx.lineTo(W * 0.55, 140); ctx.lineTo(W - 60, 104); ctx.stroke(); };
    led(g, '#ff6ad0', 12); led(ge, '#ffffff', 14);
    g.fillStyle = '#9be22a'; g.beginPath(); g.moveTo(W - 50, 50); g.lineTo(W - 10, 42); g.lineTo(W - 34, 70); g.closePath(); g.fill();
    lensShine(g, W, H);
  } else if (kind === 'wolfEye') {
    // DESORDEM: olho de lobo angular — canto interno pontudo e baixo, contorno de LED roxo, dois projetores com anel
    const eye = [[10, 176], [150, 78], [W - 12, 30], [W - 58, 150], [318, 206], [120, 216]];
    poly(g, eye); g.fillStyle = '#05040a'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#2a2433'; g.stroke();
    const contour = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(26, 170); ctx.lineTo(156, 90); ctx.lineTo(W - 34, 46); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(40, 196); ctx.lineTo(128, 204); ctx.lineTo(310, 194); ctx.lineTo(W - 70, 142); ctx.stroke(); };
    contour(g, '#d79bff', 12); contour(ge, '#ffffff', 14);
    for (const [cx, cy, r] of [[262, 140, 50], [392, 106, 38]]) {
      g.fillStyle = chromeGrad(g, cx - r, cy - r, cx + r, cy + r); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
      g.fillStyle = '#0c0614'; g.beginPath(); g.arc(cx, cy, r - 8, 0, 7); g.fill();
      g.strokeStyle = '#c77dff'; g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, r - 14, 0, 7); g.stroke();
      const lg = g.createRadialGradient(cx - 6, cy - 6, 2, cx, cy, r * 0.5); lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.5, '#e2c2ff'); lg.addColorStop(1, '#2a0a4a');
      g.fillStyle = lg; g.beginPath(); g.arc(cx, cy, r * 0.42, 0, 7); g.fill();
      ge.strokeStyle = '#fff'; ge.lineWidth = 10; ge.beginPath(); ge.arc(cx, cy, r - 14, 0, 7); ge.stroke();
      ge.fillStyle = '#bbb'; ge.beginPath(); ge.arc(cx, cy, r * 0.36, 0, 7); ge.fill();
    }
    lensShine(g, W, H);
  }
  return { c, e };
}

export function taillightCanvases(kind) {
  const W = 512, H = 256;
  const c = canvas(W, H), e = canvas(W, H);
  const g = c.getContext('2d'), ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const red = (ctx, col) => { ctx.fillStyle = col; };
  if (kind === 'tallrect') {
    rr(g, 30, 4, W - 60, H - 8, 16); g.fillStyle = '#2a0508'; g.fill();
    rr(g, 44, 14, W - 88, H * 0.62, 10); red(g, '#c3121b'); g.fill();
    rr(g, 44, H * 0.66, W - 88, H * 0.14, 6); g.fillStyle = '#f0a020'; g.fill();
    rr(g, 44, H * 0.83, W - 88, H * 0.12, 6); g.fillStyle = '#e8e8e8'; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; for (let y = 24; y < H * 0.62; y += 16) { g.beginPath(); g.moveTo(50, y); g.lineTo(W - 50, y); g.stroke(); }
    rr(ge, 44, 14, W - 88, H * 0.62, 10); ge.fillStyle = '#fff'; ge.fill();
  } else if (kind === 'widerect') {
    rr(g, 2, 20, W - 4, H - 40, 10); g.fillStyle = chromeGrad(g, 0, 0, 0, H); g.fill();
    rr(g, 16, 34, W - 32, H - 68, 6); g.fillStyle = '#b0101a'; g.fill();
    g.fillStyle = '#efefef'; g.fillRect(W * 0.62, 34, W * 0.12, H - 68);
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 3; for (let x = 24; x < W - 20; x += 18) { g.beginPath(); g.moveTo(x, 36); g.lineTo(x, H - 36); g.stroke(); }
    ge.fillStyle = '#fff'; ge.fillRect(16, 34, W * 0.6, H - 68);
  } else if (kind === 'slantTail') {
    poly(g, [[0, 40], [W, 10], [W - 20, H - 30], [20, H - 10]]); g.fillStyle = '#350609'; g.fill();
    for (const cx of [130, 300]) { g.fillStyle = '#d0141f'; g.beginPath(); g.arc(cx, 130, 70, 0, 7); g.fill(); g.strokeStyle = '#ff6a6a'; g.lineWidth = 6; g.beginPath(); g.arc(cx, 130, 48, 0, 7); g.stroke(); ge.fillStyle = '#fff'; ge.beginPath(); ge.arc(cx, 130, 70, 0, 7); ge.fill(); }
    g.fillStyle = '#ececec'; rr(g, 400, 80, 80, 90, 10); g.fill();
  } else if (kind === 'ytail') {
    poly(g, [[0, 60], [W, 20], [W, 200], [0, 170]]); g.fillStyle = '#12070a'; g.fill();
    const y = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(20, 110); ctx.lineTo(260, 110); ctx.lineTo(W - 20, 50); ctx.moveTo(260, 110); ctx.lineTo(W - 20, 170); ctx.stroke(); };
    y(g, '#ff2a35', 18); y(ge, '#fff', 20);
  } else if (kind === 'bar') {
    rr(g, 0, 90, W, 76, 30); g.fillStyle = '#16070a'; g.fill();
    rr(g, 8, 108, W - 16, 40, 20); g.fillStyle = '#ff1e2c'; g.fill();
    for (let x = 16; x < W - 16; x += 10) { g.fillStyle = 'rgba(255,190,190,0.5)'; g.fillRect(x, 112, 4, 32); }
    rr(ge, 8, 108, W - 16, 40, 20); ge.fillStyle = '#fff'; ge.fill();
  }
  else if (kind === 'blades') {
    poly(g, [[0, 70], [W, 30], [W, 200], [0, 190]]); g.fillStyle = '#12060a'; g.fill();
    for (let i = 0; i < 5; i++) { const x = 30 + i * 92; const p = [[x, 150], [x + 40, 80], [x + 80, 80], [x + 40, 150]]; poly(g, p); g.fillStyle = '#ff2433'; g.fill(); poly(ge, p); ge.fillStyle = '#fff'; ge.fill(); }
    g.fillStyle = '#ff2433'; g.fillRect(20, 162, W - 40, 12); ge.fillStyle = '#fff'; ge.fillRect(20, 162, W - 40, 12);
  } else if (kind === 'tallbar') {
    rr(g, 140, 0, 232, H, 20); g.fillStyle = '#16070a'; g.fill();
    const L = (ctx, col) => { ctx.fillStyle = col; rr(ctx, 170, 14, 60, H - 28, 16); ctx.fill(); rr(ctx, 170, 14, 170, 40, 14); ctx.fill(); rr(ctx, 170, H - 54, 170, 40, 14); ctx.fill(); };
    L(g, '#ff2030'); L(ge, '#fff');
  } else if (kind === 'segment') {
    poly(g, [[0, 60], [W, 40], [W - 10, 200], [10, 210]]); g.fillStyle = '#100508'; g.fill();
    for (let i = 0; i < 6; i++) { const x = 24 + i * 78; const p = [[x, 80], [x + 60, 80], [x + 46, 170], [x - 14, 170]]; poly(g, p); g.fillStyle = i % 3 === 2 ? '#ff4050' : '#ff1e2c'; g.fill(); poly(ge, p); ge.fillStyle = '#fff'; ge.fill(); }
  } else if (kind === 'atlasSeg') {
    // ATLAS: lanterna vertical segmentada (quatro blocos trapezoidais) + ré e pisca separados
    rr(g, 40, 4, W - 80, H - 8, 10); g.fillStyle = '#1a0406'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#3b4048'; g.stroke();
    for (let i = 0; i < 4; i++) { const y = 18 + i * 34; const p = [[64, y], [W - 64, y + 6], [W - 64, y + 28], [64, y + 22]]; poly(g, p); g.fillStyle = '#d0121c'; g.fill(); poly(ge, p); ge.fillStyle = '#fff'; ge.fill(); }
    g.fillStyle = '#f0a020'; rr(g, 64, 160, W - 128, 34, 4); g.fill();
    g.fillStyle = '#ececec'; rr(g, 64, 202, W - 128, 34, 4); g.fill();
  } else if (kind === 'predatorTail') {
    // CAÇADOR: lanternas predadoras — olho vermelho estreito e afilado com contorno em garra
    const eye = (ctx) => { ctx.beginPath(); ctx.moveTo(6, 120); ctx.quadraticCurveTo(200, 30, W - 8, 66); ctx.lineTo(W - 40, 150); ctx.quadraticCurveTo(220, 210, 6, 120); ctx.closePath(); };
    eye(g); g.fillStyle = '#140306'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#2b2430'; g.stroke();
    const led = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'miter'; ctx.beginPath(); ctx.moveTo(24, 118); ctx.quadraticCurveTo(200, 46, W - 26, 76); ctx.lineTo(W - 52, 136); ctx.stroke(); ctx.beginPath(); ctx.moveTo(120, 140); ctx.lineTo(260, 150); ctx.lineTo(330, 118); ctx.stroke(); };
    led(g, '#ff2a36', 18); led(ge, '#ffffff', 20);
    g.fillStyle = '#ff5a64'; g.beginPath(); g.ellipse(360, 104, 34, 14, -0.2, 0, 7); g.fill(); ge.fillStyle = '#fff'; ge.beginPath(); ge.ellipse(360, 104, 34, 14, -0.2, 0, 7); ge.fill();
  } else if (kind === 'forgeBar') {
    // MINOGON: barra vermelha contínua em lâmina com brasas laranja nas pontas
    poly(g, [[0, 96], [W, 70], [W - 10, 170], [12, 178]]); g.fillStyle = '#120406'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#3a2418'; g.stroke();
    const bar = (ctx, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(20, 140); ctx.lineTo(W - 20, 112); ctx.stroke(); };
    bar(g, '#ff1a24', 26); bar(ge, '#ffffff', 28);
    for (let x = 60; x < W - 40; x += 46) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 96, 4, 60); }
    g.fillStyle = '#ff8a1a'; g.beginPath(); g.moveTo(W - 60, 84); g.lineTo(W - 18, 78); g.lineTo(W - 24, 104); g.closePath(); g.fill();
    ge.fillStyle = '#fff'; ge.beginPath(); ge.moveTo(W - 60, 84); ge.lineTo(W - 18, 78); ge.lineTo(W - 24, 104); ge.closePath(); ge.fill();
  } else if (kind === 'celesteTail') {
    // CELESTE: lanterna em asa (traço afilado vermelho com penas segmentadas)
    poly(g, [[0, 120], [W, 60], [W - 20, 150], [30, 190]]); g.fillStyle = '#120406'; g.fill();
    const wing = (ctx, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(20, 150); ctx.quadraticCurveTo(250, 70, W - 14, 70); ctx.lineTo(W - 40, 104); ctx.quadraticCurveTo(250, 120, 40, 172); ctx.closePath(); ctx.fill(); };
    wing(g, '#ff1a2a'); wing(ge, '#ffffff');
    for (let x = 120; x < W - 60; x += 56) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, 70, 5, 90); }
  } else if (kind === 'eclipseTail') {
    // ECLIPSE: lanterna rosa em cunha com três filetes e moldura escura
    poly(g, [[0, 70], [W, 40], [W - 12, 200], [20, 210]]); g.fillStyle = '#12040c'; g.fill();
    for (let q = 0; q < 3; q++) { const y = 80 + q * 40; const p = [[20, y + 4], [W - 20, y - 18], [W - 26, y + 6], [26, y + 26]]; poly(g, p); g.fillStyle = '#ff2aa8'; g.fill(); poly(ge, p); ge.fillStyle = '#ffffff'; ge.fill(); }
  } else if (kind === 'pulsarTail') {
    // PULSAR: lanterna em seta com segmentos rosa
    poly(g, [[0, 90], [W, 50], [W - 16, 190], [24, 200]]); g.fillStyle = '#12040c'; g.fill();
    for (let q = 0; q < 6; q++) { const x = 30 + q * 74; const p = [[x, 150 - q * 8], [x + 60, 120 - q * 8], [x + 64, 150 - q * 8], [x + 4, 178 - q * 8]]; poly(g, p); g.fillStyle = '#ff2aa8'; g.fill(); poly(ge, p); ge.fillStyle = '#ffffff'; ge.fill(); }
  } else if (kind === 'wolfTail') {
    // DESORDEM: lanternas em segmentos angulares (traços em "П" e "T" estilizados), leitura de freio em vermelho
    poly(g, [[0, 70], [W, 40], [W - 16, 206], [20, 220]]); g.fillStyle = '#0d0408'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#2b2430'; g.stroke();
    const segs = (ctx, col) => { ctx.strokeStyle = col; ctx.lineWidth = 20; ctx.lineJoin = 'miter'; ctx.lineCap = 'square';
      ctx.beginPath(); ctx.moveTo(40, 176); ctx.lineTo(40, 100); ctx.lineTo(190, 92); ctx.lineTo(190, 168); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(240, 88); ctx.lineTo(W - 40, 70); ctx.moveTo(360, 80); ctx.lineTo(360, 164); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W - 40, 70); ctx.lineTo(W - 46, 160); ctx.stroke(); };
    segs(g, '#ff2230'); segs(ge, '#ffffff');
    g.fillStyle = '#9b30ff'; g.fillRect(36, 196, W - 80, 6);
  } else if (kind === 'kazeArc') {
    // KAZE: lanternas em arcos concêntricos
    g.beginPath(); g.moveTo(0, 60); g.quadraticCurveTo(W / 2, 0, W, 50); g.lineTo(W - 20, 200); g.quadraticCurveTo(W / 2, 250, 16, 196); g.closePath(); g.fillStyle = '#16060a'; g.fill();
    for (const cx of [150, 360]) {
      const arcs = (ctx, col) => { ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(cx, 128, 74, Math.PI * 0.62, Math.PI * 2.38); ctx.stroke(); ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(cx, 128, 46, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke(); };
      arcs(g, '#ff2330'); arcs(ge, '#ffffff');
      g.fillStyle = '#5a0a10'; g.beginPath(); g.arc(cx, 128, 26, 0, 7); g.fill();
    }
    g.fillStyle = '#e8e8e8'; rr(g, 228, 186, 56, 26, 6); g.fill();
  }
  lensShine(g, W, H);
  return { c, e };
}

export function grilleCanvas(kind) {
  const W = 512, H = 256;
  const c = canvas(W, H), g = c.getContext('2d');
  if (kind === 'slats') {
    rr(g, 4, 4, W - 8, H - 8, 20); g.fillStyle = '#0c0e11'; g.fill();
    for (let y = 30; y < H - 20; y += 34) { const gr = g.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#4a5058'); gr.addColorStop(1, '#14171b'); g.fillStyle = gr; g.fillRect(16, y, W - 32, 16); }
    g.fillStyle = '#c9ced4'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.fillText('◆', W / 2, H / 2 + 18);
  } else if (kind === 'classic') {
    g.fillStyle = chromeGrad(g, 0, 0, 0, H); rr(g, 2, 2, W - 4, H - 4, 14); g.fill();
    g.fillStyle = '#0b0c0f'; rr(g, 16, 16, W - 32, H - 32, 8); g.fill();
    g.strokeStyle = '#8d949c'; g.lineWidth = 6;
    for (let x = 40; x < W - 30; x += 28) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, H - 20); g.stroke(); }
    g.lineWidth = 4; g.beginPath(); g.moveTo(16, H / 2); g.lineTo(W - 16, H / 2); g.stroke();
    g.fillStyle = '#d8b04a'; g.beginPath(); g.ellipse(W / 2, H / 2, 46, 26, 0, 0, 7); g.fill();
    g.fillStyle = '#20232a'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText('SS', W / 2, H / 2 + 11);
  } else if (kind === 'mesh' || kind === 'hex') {
    rr(g, 2, 2, W - 4, H - 4, kind === 'hex' ? 60 : 40); g.fillStyle = '#060708'; g.fill();
    g.save(); g.clip();
    g.strokeStyle = kind === 'hex' ? '#2b2f36' : '#3a3f47'; g.lineWidth = 5;
    const s = 22;
    for (let y = 0; y < H + s; y += s * 0.87) for (let x = 0; x < W + s; x += s * 1.5) {
      const ox = (Math.round(y / (s * 0.87)) % 2) * s * 0.75;
      g.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; const px = x + ox + Math.cos(a) * s * 0.5, py = y + Math.sin(a) * s * 0.5; k ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath(); g.stroke();
    }
    const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(0,0,0,0.6)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = sh; g.fillRect(0, 0, W, H);
    g.restore();
  } else if (kind === 'horseshoe') {
    g.fillStyle = chromeGrad(g, 0, 0, W, 0);
    g.beginPath(); g.moveTo(W * 0.12, 10); g.lineTo(W * 0.88, 10); g.quadraticCurveTo(W, H * 0.45, W * 0.75, H - 6); g.lineTo(W * 0.25, H - 6); g.quadraticCurveTo(0, H * 0.45, W * 0.12, 10); g.fill();
    g.save(); g.beginPath(); g.moveTo(W * 0.16, 26); g.lineTo(W * 0.84, 26); g.quadraticCurveTo(W * 0.94, H * 0.45, W * 0.72, H - 22); g.lineTo(W * 0.28, H - 22); g.quadraticCurveTo(W * 0.06, H * 0.45, W * 0.16, 26); g.clip();
    g.fillStyle = '#07080a'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#3a4048'; g.lineWidth = 4;
    for (let x = -H; x < W + H; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }
    g.restore();
    g.fillStyle = '#c0161f'; g.beginPath(); g.ellipse(W / 2, 46, 40, 22, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('AX', W / 2, 56);
  }
  if (kind === 'wolfMaw') {
    // DESORDEM: entrada baixa em colmeia com nariz em V e cantos facetados
    const maw = (ctx) => { ctx.beginPath(); ctx.moveTo(6, 40); ctx.lineTo(W / 2 - 40, 60); ctx.lineTo(W / 2, 120); ctx.lineTo(W / 2 + 40, 60); ctx.lineTo(W - 6, 40); ctx.lineTo(W - 50, H - 16); ctx.lineTo(50, H - 16); ctx.closePath(); };
    maw(g); g.fillStyle = '#050507'; g.fill(); g.save(); maw(g); g.clip();
    g.strokeStyle = '#26232c'; g.lineWidth = 4; const s = 20;
    for (let y = 0; y < H + s; y += s * 0.87) for (let x = 0; x < W + s; x += s * 1.5) {
      const ox = (Math.round(y / (s * 0.87)) % 2) * s * 0.75; g.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; const px = x + ox + Math.cos(a) * s * 0.5, py = y + Math.sin(a) * s * 0.5; k ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath(); g.stroke();
    }
    const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(0,0,0,0.7)'); sh.addColorStop(0.6, 'rgba(0,0,0,0.1)'); sh.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = sh; g.fillRect(0, 0, W, H);
    g.restore();
    maw(g); g.lineWidth = 6; g.strokeStyle = '#6b6f78'; g.stroke();
  } else if (kind === 'atlasNarrow') {
    // ATLAS: grade estreita, moldura prata acetinada, filete azul-petróleo e símbolo oficial
    rr(g, 4, 70, W - 8, 116, 14); g.fillStyle = chromeGrad(g, 0, 70, 0, 186); g.fill();
    rr(g, 14, 80, W - 28, 96, 8); g.fillStyle = '#0d1014'; g.fill();
    for (let y = 92; y < 170; y += 18) { g.fillStyle = '#262b32'; g.fillRect(24, y, W - 48, 8); }
    g.fillStyle = '#1a8fa8'; g.fillRect(24, 124, W - 48, 6);
    const im = IMAGES.sym_atlas; if (im) { g.fillStyle = '#0d1014'; g.fillRect(W / 2 - 50, 84, 100, 88); g.drawImage(im, W / 2 - 42, 86, 84, 84); }
  } else if (kind === 'kazeLow') {
    // KAZE: entrada baixa e larga com topo curvo, aletas finas e filete ciano
    g.beginPath(); g.moveTo(10, 90); g.quadraticCurveTo(W / 2, 40, W - 10, 90); g.lineTo(W - 50, H - 20); g.lineTo(50, H - 20); g.closePath();
    g.fillStyle = '#07090b'; g.fill(); g.save(); g.clip();
    g.strokeStyle = '#2c3239'; g.lineWidth = 4; for (let y = 70; y < H; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.restore();
    g.strokeStyle = '#00d9ff'; g.lineWidth = 5; g.beginPath(); g.moveTo(22, 94); g.quadraticCurveTo(W / 2, 48, W - 22, 94); g.stroke();
  }
  if (kind === 'tvertical') {
    // grade vertical central com moldura dourada e monograma T
    g.fillStyle = '#c9a34e'; rr(g, W * 0.2, 4, W * 0.6, H - 8, 70); g.fill();
    g.fillStyle = '#05070b'; rr(g, W * 0.2 + 12, 16, W * 0.6 - 24, H - 32, 60); g.fill();
    g.save(); rr(g, W * 0.2 + 12, 16, W * 0.6 - 24, H - 32, 60); g.clip();
    g.strokeStyle = '#1d2733'; g.lineWidth = 3; for (let y = 0; y < H; y += 12) for (let x = 0; x < W; x += 12) { g.beginPath(); g.arc(x + (y % 24 ? 6 : 0), y, 4, 0, 7); g.stroke(); }
    g.restore();
    drawSymbol(g, 'tempest', W / 2, H * 0.42, 110, '#2f8bff');
  } else if (kind === 'pantheon') {
    // grade monumental com lâminas verticais cromadas e T
    g.fillStyle = chromeGrad(g, 0, 0, W, 0); rr(g, W * 0.12, 0, W * 0.76, H, 10); g.fill();
    g.fillStyle = '#060910'; rr(g, W * 0.12 + 16, 16, W * 0.76 - 32, H - 32, 6); g.fill();
    for (let x = W * 0.12 + 26; x < W * 0.88 - 20; x += 22) { const gr = g.createLinearGradient(x, 0, x + 12, 0); gr.addColorStop(0, '#f4f7fa'); gr.addColorStop(0.5, '#7c8590'); gr.addColorStop(1, '#dfe5eb'); g.fillStyle = gr; g.fillRect(x, 20, 10, H - 40); }
    g.fillStyle = 'rgba(47,139,255,.35)'; g.fillRect(W * 0.12 + 16, 16, W * 0.76 - 32, H - 32);
    g.fillStyle = '#05070b'; rr(g, W / 2 - 52, 34, 104, 92, 12); g.fill();
    drawSymbol(g, 'tempest', W / 2, 80, 78, '#4da3ff');
  } else if (kind === 'armor') {
    rr(g, 4, 20, W - 8, H - 40, 14); g.fillStyle = '#0a0c10'; g.fill();
    for (let y = 44; y < H - 30; y += 34) { g.fillStyle = '#2a3038'; g.fillRect(20, y, W - 40, 14); g.fillStyle = '#4a525c'; g.fillRect(20, y, W - 40, 3); }
    g.fillStyle = '#9aa3ad'; for (const x of [24, W - 24]) for (let y = 34; y < H - 20; y += 30) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    g.fillStyle = '#05070b'; rr(g, W / 2 - 60, 50, 120, 120, 14); g.fill();
    drawSymbol(g, 'tempest', W / 2, 110, 96, '#2f8bff');
  }
  return c;
}

// letreiro traseiro: TEMPEST + modelo
export function wordmarkCanvas(brand, model, modelColor = '#3d9bff') {
  const W = 1024, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 900 120px Arial, sans-serif'; g.fillStyle = chromeGrad(g, 0, 20, 0, 150); g.fillText(brand, W / 2, 80);
  if (model) { g.font = 'italic 800 62px Arial, sans-serif'; g.fillStyle = modelColor || '#3d9bff'; g.fillText(model, W / 2, 196); }
  return c;
}

// centro de roda com símbolo da marca
export function capCanvas(brand, bg = '#0b0e14', fg = '#2f8bff') {
  const S = 128, c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  drawSymbol(g, brand, S / 2, S / 2, 96, fg, IMAGES['sym_' + brand]);
  return c;
}

export function intakeCanvas(shape = 'rect', flip = false) {
  const W = 256, H = 128, c = canvas(W, H), g = c.getContext('2d');
  if (shape === 'tri') { const p = flip ? [[W - 4, 8], [4, H * 0.45], [W * 0.2, H - 6], [W - 10, H - 6]] : [[4, 8], [W - 4, H * 0.45], [W * 0.8, H - 6], [10, H - 6]]; poly(g, p); }
  else rr(g, 2, 2, W - 4, H - 4, 20);
  g.fillStyle = '#050607'; g.fill();
  g.save(); g.clip();
  g.strokeStyle = '#272b31'; g.lineWidth = 3;
  for (let x = -H; x < W + H; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }
  const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(0,0,0,0.85)'); sh.addColorStop(1, 'rgba(0,0,0,0.1)');
  g.fillStyle = sh; g.fillRect(0, 0, W, H);
  g.restore();
  return c;
}

export function plateCanvas(text, rear, custom) {
  const W = 512, H = 160, c = canvas(W, H), g = c.getContext('2d');
  if (custom) {
    rr(g, 2, 2, W - 4, H - 4, 14); g.fillStyle = '#05070b'; g.fill(); g.strokeStyle = '#9aa3ad'; g.lineWidth = 5; g.stroke();
    g.textAlign = 'center'; g.fillStyle = '#f3f6fa'; g.font = 'italic 900 64px Arial, sans-serif'; g.fillText(custom[0], W / 2, 74);
    g.fillStyle = '#3d9bff'; g.font = 'italic 800 42px Arial, sans-serif'; g.fillText(custom[1] || '', W / 2, 132);
    return c;
  }
  rr(g, 2, 2, W - 4, H - 4, 14); g.fillStyle = '#f4f5f6'; g.fill();
  g.fillStyle = '#1d4fb0'; g.fillRect(2, 2, W - 4, 34);
  g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'left'; g.fillText('OVERDRIVE', 16, 28);
  g.textAlign = 'right'; g.fillText('BR', W - 16, 28);
  g.fillStyle = '#16181c'; g.font = 'bold 96px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.fillText(text, W / 2, 138);
  g.strokeStyle = '#2a2d33'; g.lineWidth = 4; rr(g, 2, 2, W - 4, H - 4, 14); g.stroke();
  return c;
}

export function badgeCanvas(text) {
  const W = 256, H = 64, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = chromeGrad(g, 0, 0, 0, H);
  g.font = 'italic bold 44px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, W / 2, H / 2 + 2);
  return c;
}

// pneu: faixa de rodagem + flanco com letras
export function tireCanvas() {
  const W = 1024, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#141414'; g.fillRect(0, 0, W, H);
  // v: 0..1 ao longo do perfil (flanco interno -> banda -> flanco externo)
  const tread0 = H * 0.32, tread1 = H * 0.68;
  g.fillStyle = '#1b1b1b'; g.fillRect(0, tread0, W, tread1 - tread0);
  g.fillStyle = '#060606';
  // sulcos longitudinais
  for (const f of [0.40, 0.5, 0.6]) g.fillRect(0, H * f - 3, W, 6);
  // blocos laterais
  for (let x = 0; x < W; x += 16) { g.fillRect(x, tread0, 5, H * 0.07); g.fillRect(x + 8, tread1 - H * 0.07, 5, H * 0.07); }
  // letras no flanco externo
  g.fillStyle = '#5a5a5a'; g.font = 'bold 26px Arial, sans-serif'; g.textAlign = 'center';
  for (let i = 0; i < 2; i++) { g.fillText('OVERDRIVE  PERFORMANCE', W * (0.25 + i * 0.5), H * 0.86); }
  g.fillStyle = '#3e3e3e'; g.font = '18px Arial'; for (let i = 0; i < 4; i++) g.fillText('245/35 ZR19', W * (0.125 + i * 0.25), H * 0.95);
  return c;
}

export function discCanvas(carbon) {
  const W = 256, c = canvas(W, W), g = c.getContext('2d');
  const r = W / 2;
  const gr = g.createRadialGradient(r, r, r * 0.4, r, r, r);
  if (carbon) { gr.addColorStop(0, '#2b2d30'); gr.addColorStop(1, '#3d4045'); }
  else { gr.addColorStop(0, '#8b9097'); gr.addColorStop(0.5, '#b7bcc2'); gr.addColorStop(1, '#7c8188'); }
  g.fillStyle = gr; g.fillRect(0, 0, W, W);
  // marcas concêntricas
  g.strokeStyle = carbon ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.15)';
  for (let k = 0; k < 30; k++) { g.lineWidth = Math.random() * 1.5; g.beginPath(); g.arc(r, r, r * (0.55 + Math.random() * 0.43), 0, 7); g.stroke(); }
  // furos/ranhuras
  g.fillStyle = '#111';
  for (let a = 0; a < 36; a++) {
    const ang = a * Math.PI * 2 / 36, rr2 = r * (0.65 + (a % 3) * 0.1);
    g.beginPath(); g.arc(r + Math.cos(ang) * rr2, r + Math.sin(ang) * rr2, 3.2, 0, 7); g.fill();
  }
  // cubo
  g.fillStyle = carbon ? '#44474c' : '#5f646b'; g.beginPath(); g.arc(r, r, r * 0.5, 0, 7); g.fill();
  return c;
}
