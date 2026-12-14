// Núcleos de energia: modelos 3D a partir das referências enviadas pelo usuário (registro: ref_nucleos_3d_v1).
// Cada núcleo é uma montagem de peças rígidas separadas: casco de blindagem clara desgastada, mecânica
// escura, latão, tubos de vidro, mangueiras e um coração emissivo. Peças com movimento ficam em grupos
// próprios (anéis, braços, condutores, placas, órbitas) para as animações do guia:
//   IGNIS   circular, 8 câmaras e anéis: placas abrem, anéis aceleram, circuitos pulsam
//   CRYON   hexagonal, 6 câmaras e cristal: bombas/válvulas giram, descarga fria (gelo e condensação)
//   VOLTRIX losangular, 4 condutores: condutores expandem, arcos elétricos pela moldura
//   AEGIRON placas encaixáveis + escudo: placas travam (encaixam) e o emissor gira
//   NEXORIS piramidal, centro suspenso: estrutura abre, centro gira e flutua
// Modelo em unidades de raio ~1 (frente = +Z); buildCoreEmitter escala para o soquete do peito/costas.
import * as THREE from 'three';
import * as G from '../render/geo.js';
import { hardSurface } from '../render/materials.js';

const TAU = Math.PI * 2;
// cores tiradas das referências 3D (podem diferir do guia: ver registro)
export const CORE_LOOK = {
  ignis: { glow: 0xff4a12, hot: 0xffc860, paint: 0xa3201a },
  cryon: { glow: 0x4cc4ff, hot: 0xe6f8ff, paint: 0xdcefff },
  voltrix: { glow: 0xffb30f, hot: 0xfff0b0, paint: 0x2e2a1e, haloK: 0.42, emisK: 0.5 },
  aegiron: { glow: 0x5cff2a, hot: 0xffe04a, paint: 0x2c3326 },
  nexoris: { glow: 0x22f0c8, hot: 0xd8fff4, paint: 0x22302e },
};
const SHAPE_TO_ID = { circle: 'ignis', hex: 'cryon', diamond: 'voltrix', cube: 'aegiron', pyramid: 'nexoris' };

// ---------- texturas procedurais (cache) ----------
const _tex = {};
function canvasTex(key, draw, n = 256) {
  if (_tex[key]) return _tex[key];
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  draw(g, n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (_tex[key] = t);
}
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const css = (c, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
function jag(g, x, y, ang, len, w, depth) { // raio/rachadura ramificada
  let px = x, py = y; const n = 9;
  g.lineWidth = w; g.beginPath(); g.moveTo(px, py);
  for (let i = 0; i < n; i++) { ang += (rnd() - 0.5) * 1.1; px += Math.cos(ang) * len / n; py += Math.sin(ang) * len / n; g.lineTo(px, py); if (depth > 0 && rnd() < 0.22) { g.stroke(); jag(g, px, py, ang + (rnd() - 0.5) * 2, len * 0.45, w * 0.6, depth - 1); g.lineWidth = w; g.beginPath(); g.moveTo(px, py); } }
  g.stroke();
}
const TEX = {
  crack: (L) => canvasTex('crack', (g, n) => { // fornalha do Ignis: brasa com rachaduras incandescentes
    const r = g.createRadialGradient(n / 2, n / 2, 4, n / 2, n / 2, n / 2); r.addColorStop(0, '#fff4c0'); r.addColorStop(0.25, '#ffb030'); r.addColorStop(0.6, '#e8400c'); r.addColorStop(1, '#5a0a04');
    g.fillStyle = r; g.fillRect(0, 0, n, n); g.strokeStyle = 'rgba(255,240,180,.85)'; g.shadowColor = '#ffd080'; g.shadowBlur = 6;
    for (let i = 0; i < 14; i++) { const a = rnd() * TAU; jag(g, n / 2 + Math.cos(a) * 20, n / 2 + Math.sin(a) * 20, a, n * 0.42, 2.2, 2); }
  }),
  frost: (L) => canvasTex('frost', (g, n) => { // janela do Cryon: gelo fosco azul
    const r = g.createRadialGradient(n / 2, n / 2, 4, n / 2, n / 2, n * 0.6); r.addColorStop(0, '#ffffff'); r.addColorStop(0.35, '#7fd8ff'); r.addColorStop(1, '#0a3a78');
    g.fillStyle = r; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.18})`; g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2, 1 + rnd() * 2); }
    g.strokeStyle = 'rgba(220,245,255,.35)'; for (let i = 0; i < 10; i++) { const a = rnd() * TAU; jag(g, n / 2, n / 2, a, n * 0.5, 1, 1); }
  }),
  veins: (L) => canvasTex('veins', (g, n) => { // janela do Voltrix: campo amarelo elétrico com veias de descarga
    const r = g.createRadialGradient(n / 2, n / 2, 6, n / 2, n / 2, n * 0.7); r.addColorStop(0, '#e8b820'); r.addColorStop(0.5, '#7a5206'); r.addColorStop(1, '#1e1202');
    g.fillStyle = r; g.fillRect(0, 0, n, n); g.shadowColor = '#fff0a0'; g.shadowBlur = 5;
    g.strokeStyle = 'rgba(255,250,215,.9)'; for (let i = 0; i < 12; i++) jag(g, rnd() * n, rnd() * n, rnd() * TAU, n * 0.5, 1.6, 2);
  }),
  hexgrid: (L) => canvasTex('hexgrid', (g, n) => { // janela do Aegiron: campo de força em colmeia
    const r = g.createRadialGradient(n / 2, n / 2, 6, n / 2, n / 2, n * 0.7); r.addColorStop(0, '#f6ff9a'); r.addColorStop(0.45, '#8ae82a'); r.addColorStop(1, '#1c4a08');
    g.fillStyle = r; g.fillRect(0, 0, n, n); g.strokeStyle = 'rgba(255,255,170,.75)'; g.lineWidth = 1.6;
    const s = 13, h = s * Math.sqrt(3);
    for (let y = -h; y < n + h; y += h) for (let x = -s * 3, k = 0; x < n + s * 3; x += s * 1.5, k++) {
      const cy = y + (k % 2 ? h / 2 : 0); g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * TAU; g.lineTo(x + Math.cos(a) * s, cy + Math.sin(a) * s); } g.stroke();
    }
  }),
  tunnel: (L) => canvasTex('tunnel', (g, n) => { // fundo do Nexoris: túnel de anéis de circuito
    g.fillStyle = '#04120f'; g.fillRect(0, 0, n, n); g.translate(n / 2, n / 2);
    for (let r = n * 0.48; r > 8; r -= 9) { g.strokeStyle = `rgba(40,255,210,${0.15 + 0.5 * (1 - r / (n * 0.5))})`; g.lineWidth = 2; g.setLineDash([6 + rnd() * 10, 3 + rnd() * 6]); g.beginPath(); g.arc(0, 0, r, rnd() * TAU, rnd() * TAU + TAU * 0.85); g.stroke(); }
    const r = g.createRadialGradient(0, 0, 2, 0, 0, n * 0.25); r.addColorStop(0, 'rgba(220,255,248,1)'); r.addColorStop(1, 'rgba(30,240,200,0)'); g.fillStyle = r; g.fillRect(-n / 2, -n / 2, n, n);
  }),
  halo: () => canvasTex('halo', (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); }, 128),
};

// ---------- montagem: peças agrupadas por material e mescladas (poucas chamadas de desenho) ----------
class Asm {
  constructor(parent) { this.g = new THREE.Group(); parent.add(this.g); this.L = {}; }
  add(key, geo, pos, rot, scl) { G.place(geo, pos, rot, scl); (this.L[key] || (this.L[key] = [])).push(geo); return this; }
  addM(key, geo, m) { geo.applyMatrix4(m); (this.L[key] || (this.L[key] = [])).push(geo); return this; }
  build(M) { for (const k in this.L) { const geo = G.merge(this.L[k]); if (!geo) continue; const mesh = new THREE.Mesh(geo, M[k]); mesh.name = 'core_' + k; this.g.add(mesh); } this.L = {}; return this.g; }
}
// base local numa direção n da esfera: +Z = normal, +X = tangente (anel), +Y = rumo ao polo frontal
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _t = new THREE.Vector3(), _mr = new THREE.Matrix4();
function onDir(n, r, roll = 0, extra) {
  _z.copy(n).normalize();
  _t.set(0, 0, 1); if (Math.abs(_z.z) > 0.999) _t.set(0, 1, 0);
  _x.crossVectors(_t, _z).normalize(); _y.crossVectors(_z, _x);
  const m = new THREE.Matrix4().makeBasis(_x, _y, _z);
  if (roll) m.multiply(_mr.makeRotationZ(roll));
  if (extra) m.multiply(extra);
  m.setPosition(_z.x * r, _z.y * r, _z.z * r); return m;
}
const cone = (theta, a) => new THREE.Vector3(Math.sin(theta) * Math.cos(a), Math.sin(theta) * Math.sin(a), Math.cos(theta));
const T = (x = 0, y = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z);
// viga entre dois pontos do plano frontal (comprimento ao longo de X local)
function beamM(a, b, z = 0) { const dx = b[0] - a[0], dy = b[1] - a[1]; const m = new THREE.Matrix4().makeRotationZ(Math.atan2(dy, dx)); m.setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z); return [m, Math.hypot(dx, dy)]; }
function hose(points, r = 0.035, seg = 24) { return G.clean(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), seg, r, 7, false)); }

function materials(id, look) {
  const glowC = new THREE.Color(look.glow), hotC = new THREE.Color(look.hot);
  const em = (c, k, extra = {}) => new THREE.MeshStandardMaterial({ color: 0x0b0b0b, emissive: c, emissiveIntensity: k, roughness: 0.35, metalness: 0.1, ...extra });
  const M = {
    armor: hardSurface({ color: 0x86837c, roughness: 0.68, metalness: 0.25 }, { scale: 4.0, bump: 0.014, grime: 0.75, lines: 0.3, roughVar: 0.5 }),
    paint: hardSurface({ color: look.paint, roughness: 0.55, metalness: 0.3 }, { scale: 3.0, bump: 0.008, grime: 0.4, lines: 0.15 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.45, metalness: 0.85 }),
    dark2: new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.32, metalness: 0.92 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.16, metalness: 1 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc98a2c, roughness: 0.3, metalness: 1 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.75, metalness: 0.2 }),
    glow: em(glowC, 3.2),
    hot: em(hotC, 4.2),
    glass: new THREE.MeshPhysicalMaterial({ color: glowC, emissive: glowC, emissiveIntensity: 0.35, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false, clearcoat: 1 }),
    tube: em(glowC, 1.6, { roughness: 0.2, metalness: 0.2 }),
  };
  M.frost = new THREE.MeshStandardMaterial({ color: 0xc8d8e4, roughness: 0.9, metalness: 0 });
  M.ice = new THREE.MeshPhysicalMaterial({ color: 0xd6efff, emissive: 0x2a6a9a, emissiveIntensity: 0.25, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.82, clearcoat: 1 });
  const winTex = { ignis: TEX.crack, cryon: TEX.frost, voltrix: TEX.veins, aegiron: TEX.hexgrid, nexoris: TEX.tunnel }[id]();
  M.win = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 1.5, roughness: 0.3 });
  M.emis = [[M.glow, 3.2], [M.hot, 4.2], [M.win, 1.5], [M.tube, 1.6], [M.glass, 0.35]];
  return M;
}
function halo(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.halo(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.setScalar(size); return s;
}

// ================= IGNIS: esfera de câmaras com fornalha circular =================
function ignis(root, M, look) {
  const A = new Asm(root), mv = [];
  A.add('dark', G.sphere(0.86, 32, 20), [0, 0, 0], [0, 0, 0], [1, 1, 0.62]);
  A.add('dark2', G.ringDisc(0.74, 0.58, 0.16, 48), [0, 0, 0.6]);
  A.add('win', G.sphere(0.5, 28, 16), [0, 0, 0.42], [Math.PI / 2, 0, 0], [1, 1, 1]);   // fornalha (calota)
  // 8 câmaras com grelhas incandescentes
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + TAU / 16, m = onDir(cone(1.02, a), 0.86);
    A.addM('armor', G.bevelBox(0.5, 0.4, 0.32, 0.06), m.clone().multiply(T(0, 0, 0.05)));
    A.addM('dark', G.box(0.32, 0.26, 0.04), m.clone().multiply(T(0, 0.02, 0.2)));
    for (let k = 0; k < 4; k++) A.addM('glow', G.bevelBox(0.045, 0.2, 0.03, 0.01), m.clone().multiply(T(-0.105 + k * 0.07, 0.02, 0.215)));
    if (i % 2) A.addM('paint', G.bevelBox(0.52, 0.14, 0.24, 0.04), m.clone().multiply(T(0, -0.25, -0.02)));
    for (const sx of [-0.19, 0.19]) A.addM('chrome', G.cyl(0.022, 0.022, 0.03, 10), m.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(sx, 0.17, 0.2)));
    // placas da coroa traseira
    const m2 = onDir(cone(1.62, a + TAU / 16), 0.84);
    A.addM(i % 2 ? 'paint' : 'armor', G.bevelBox(0.5, 0.42, 0.22, 0.05), m2);
    A.addM('glow', G.bevelBox(0.3, 0.035, 0.02, 0.008), m2.clone().multiply(T(0, 0, 0.115)));
    // mangueiras entre câmaras
    const p = (ang, r, z) => [Math.cos(ang) * r, Math.sin(ang) * r, z];
    A.add('rubber', hose([p(a + 0.3, 0.9, 0.18), p(a + TAU / 16, 1.02, 0.12), p(a + TAU / 8 - 0.3, 0.9, 0.18)], 0.034, 14));
  }
  // pistões laterais
  for (const sx of [-1, 1]) {
    A.add('dark2', G.bevelBox(0.18, 0.2, 0.2, 0.04), [sx * 0.86, 0, 0.42]);
    A.add('chrome', G.cyl(0.055, 0.055, 0.42, 16), [sx * 0.56, 0, 0.56], [0, 0, Math.PI / 2]);
  }
  A.build(M);
  // anéis concêntricos (giram, aceleram na sobrecarga)
  const rings = [];
  for (const [R, w, sp] of [[0.55, 0.022, 0.5], [0.45, 0.018, -0.8], [0.35, 0.015, 1.3]]) {
    const ra = new Asm(root);
    ra.add('glow', G.torus(R, w, 64, 8), [0, 0, 0.66]);
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; ra.add('dark2', G.bevelBox(0.07, 0.04, 0.05, 0.01), [Math.cos(a) * R, Math.sin(a) * R, 0.68], [0, 0, a]); }
    rings.push([ra.build(M), sp]);
  }
  // quatro garras de fixação (abrem na sobrecarga)
  const arms = [];
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * TAU, ga = new Asm(root);
    const r = new THREE.Matrix4().makeRotationZ(a - Math.PI / 2);
    ga.addM('armor', G.bevelBox(0.11, 0.3, 0.1, 0.03), r.clone().multiply(T(0, 0.42, 0.7)));
    ga.addM('armor', G.bevelBox(0.18, 0.1, 0.13, 0.03), r.clone().multiply(T(0, 0.25, 0.72)));
    ga.addM('glow', G.bevelBox(0.05, 0.05, 0.02, 0.01), r.clone().multiply(T(0, 0.25, 0.79)));
    ga.addM('dark2', G.bevelBox(0.14, 0.08, 0.12, 0.02), r.clone().multiply(T(0, 0.58, 0.66)));
    arms.push([ga.build(M), new THREE.Vector3(Math.cos(a), Math.sin(a), 0)]);
  }
  const heart = new THREE.Mesh(G.sphere(0.13, 20, 14), M.hot); heart.position.z = 0.66; root.add(heart);
  const h = halo(look.hot, 1.1); h.position.z = 0.75; root.add(h);
  mv.push((t, dt, b) => {
    for (const [g, sp] of rings) g.rotation.z += sp * dt * (1 + b * 5);
    for (const [g, d] of arms) g.position.copy(d).multiplyScalar(0.09 * b);
    h.material.opacity = 0.65 + 0.35 * Math.sin(t * 5) * 0.5 + b * 0.3;
  });
  return mv;
}

// ================= CRYON: hexágono criogênico com tanques, válvulas e gelo =================
function cryon(root, M, look) {
  const A = new Asm(root), mv = [];
  A.add('dark', G.sphere(0.84, 32, 20), [0, 0, 0], [0, 0, 0], [1, 1, 0.55]);
  const R = 0.62, hx = [];
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + Math.PI / 2; hx.push([Math.cos(a) * R, Math.sin(a) * R]); }
  for (let k = 0; k < 6; k++) {
    const [m, L] = beamM(hx[k], hx[(k + 1) % 6], 0.66);
    A.addM('armor', G.bevelBox(L + 0.12, 0.17, 0.2, 0.04), m);
    A.addM('glow', G.bevelBox(0.12, 0.03, 0.02, 0.008), m.clone().multiply(T(0, -0.04, 0.105)));
    // gelo acumulado no topo das vigas superiores e pingentes nas inferiores
    const mid = [(hx[k][0] + hx[(k + 1) % 6][0]) / 2, (hx[k][1] + hx[(k + 1) % 6][1]) / 2];
    if (mid[1] > 0.1) A.addM('frost', G.bevelBox(L * 0.8, 0.05, 0.2, 0.02), m.clone().multiply(T(0, 0.1, 0)));
  }
  A.add('win', G.ngon(6, 0.5, 0.05, Math.PI / 2), [0, 0, 0.62]);
  // floco de neve (6 braços com ramos) e cristal central
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * TAU, rz = new THREE.Matrix4().makeRotationZ(a);
    A.addM('hot', G.bevelBox(0.032, 0.4, 0.024, 0.008), rz.clone().multiply(T(0, 0.22, 0.68)));
    for (const [y, l] of [[0.22, 0.12], [0.32, 0.08]]) for (const s of [-1, 1]) A.addM('hot', G.bevelBox(0.022, l, 0.02, 0.006), rz.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, 0.68)).multiply(new THREE.Matrix4().makeRotationZ(s * 0.75)).multiply(T(0, l / 2, 0)));
  }
  A.add('hot', G.ngon(6, 0.075, 0.03, Math.PI / 2), [0, 0, 0.69]);
  // seis câmaras ao redor
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * TAU, m = onDir(cone(1.0, a), 0.84);
    A.addM('armor', G.bevelBox(0.46, 0.36, 0.3, 0.05), m.clone().multiply(T(0, 0, 0.04)));
    for (let j = 0; j < 3; j++) A.addM('glow', G.bevelBox(0.04, 0.1, 0.02, 0.008), m.clone().multiply(T(-0.07 + j * 0.07, 0, 0.2)));
    A.addM('dark2', G.bevelBox(0.48, 0.08, 0.26, 0.02), m.clone().multiply(T(0, -0.2, 0)));
    if (Math.sin(a) > 0.2) A.addM('frost', G.bevelBox(0.44, 0.05, 0.28, 0.02), m.clone().multiply(T(0, 0.2, 0.05)));
  }
  // tanques criogênicos de vidro (superior esquerdo/direito) com cristal interno
  const flakes = [];
  for (const sx of [-1, 1]) {
    const base = new THREE.Matrix4().makeRotationZ(sx * 0.55).setPosition(sx * 0.8, 0.48, 0.12);
    A.addM('glass', G.cyl(0.16, 0.16, 0.46, 20), base.clone());
    A.addM('tube', G.cyl(0.07, 0.07, 0.4, 12), base.clone());
    for (const y of [-0.27, 0.27]) { A.addM('dark2', G.cyl(0.19, 0.19, 0.08, 20), base.clone().multiply(T(0, y, 0))); A.addM('brass', G.torus(0.185, 0.018, 24, 6), base.clone().multiply(T(0, y * 0.82, 0)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))); }
    A.addM('frost', G.bevelBox(0.3, 0.06, 0.3, 0.03), base.clone().multiply(T(0, 0.32, 0)));
    A.add('tube', hose([[sx * 0.95, 0.2, 0.15], [sx * 1.02, -0.1, 0.25], [sx * 0.8, -0.38, 0.5], [sx * 0.5, -0.62, 0.5]], 0.045, 20));
    const f = new THREE.Mesh(G.merge([0, 1, 2].map((k) => G.place(G.bevelBox(0.02, 0.2, 0.02, 0.005), [0, 0, 0], [0, 0, k / 3 * Math.PI]))), M.hot);
    f.position.set(sx * 0.8, 0.48, 0.12); f.rotation.z = sx * 0.55; root.add(f); flakes.push(f);
  }
  // pingentes de gelo pendurados (mundo: para baixo)
  const ic = [[-0.42, -0.42, 0.72], [-0.2, -0.56, 0.74], [0.05, -0.6, 0.72], [0.3, -0.52, 0.74], [0.5, -0.36, 0.7], [-0.7, 0.24, 0.42], [0.72, 0.22, 0.42], [-0.62, -0.5, 0.45], [0.66, -0.48, 0.42], [-0.92, 0.25, 0.1], [0.92, 0.26, 0.1]];
  for (const [x, y, z] of ic) { const l = 0.08 + rnd() * 0.12; A.add('ice', G.cone(0.022 + rnd() * 0.012, l, 6), [x, y - l / 2, z], [Math.PI, 0, 0]); }
  A.build(M);
  // válvulas (giram com a bomba; abrem na habilidade)
  const valves = [];
  for (const sx of [-1, 1]) {
    const va = new Asm(root);
    va.add('chrome', G.torus(0.15, 0.022, 28, 8));
    for (let k = 0; k < 4; k++) va.add('dark2', G.bevelBox(0.026, 0.28, 0.022, 0.006), [0, 0, 0], [0, 0, k / 4 * Math.PI]);
    va.add('brass', G.cyl(0.045, 0.045, 0.05, 14), [0, 0, 0], [Math.PI / 2, 0, 0]);
    const g = va.build(M); g.position.set(sx * 0.98, -0.06, 0.22); g.rotation.y = sx * Math.PI / 2;
    const hub = new THREE.Mesh(G.cyl(0.08, 0.1, 0.18, 14), M.dark2); hub.position.set(sx * 0.9, -0.06, 0.22); hub.rotation.z = Math.PI / 2; root.add(hub);
    valves.push([g, sx]);
  }
  const h = halo(look.glow, 0.8); h.position.z = 0.72; root.add(h);
  mv.push((t, dt, b) => {
    for (const [g, s] of valves) g.rotation.z += s * dt * (0.4 + b * 6);
    for (const f of flakes) f.rotation.y += dt * (0.6 + b * 3);
    h.material.opacity = 0.35 + 0.12 * Math.sin(t * 2.2) + b * 0.3;
  });
  return mv;
}

// ================= VOLTRIX: losango com quatro condutores, capacitores e arcos =================
function voltrix(root, M, look) {
  const A = new Asm(root), mv = [];
  A.add('dark', new THREE.OctahedronGeometry(0.8, 1), [0, 0, -0.05], [0, 0, 0], [1, 1, 0.45]);
  const R = 0.84, tip = [[0, R], [R, 0], [0, -R], [-R, 0]];
  for (let k = 0; k < 4; k++) {
    const [m, L] = beamM(tip[k], tip[(k + 1) % 4], 0.4);
    A.addM('armor', G.bevelBox(L - 0.1, 0.22, 0.26, 0.05), m);
    A.addM('dark2', G.bevelBox(L - 0.3, 0.08, 0.22, 0.02), m.clone().multiply(T(0, -0.13, 0.02)));
    A.addM('brass', G.bevelBox(0.14, 0.12, 0.08, 0.02), m.clone().multiply(T(0, 0, 0.14)));
    for (const s of [-1, 1]) A.addM('glow', G.bevelBox(0.18, 0.026, 0.02, 0.006), m.clone().multiply(T(s * 0.28, -0.06, 0.135)));
  }
  A.add('win', G.ngon(4, 0.6, 0.05, 0), [0, 0, 0.4]);
  // raio central extrudado
  const bolt = [[0.06, 0.3], [-0.12, -0.02], [0.0, -0.02], [-0.07, -0.3], [0.13, 0.04], [0.01, 0.04], [0.09, 0.3]];
  A.add('hot', G.plate(bolt, 0.05, { bevel: 0.008 }), [0, 0, 0.45]);
  // capacitores de vidro nas diagonais (com bobina interna)
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * TAU + Math.PI / 4, base = new THREE.Matrix4().makeRotationZ(a).setPosition(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.05);
    A.addM('glass', G.cyl(0.13, 0.13, 0.42, 18), base.clone());
    A.addM('tube', G.coil(0.085, 0.34, 6, 0.012), base.clone());
    for (const y of [-0.24, 0.24]) { A.addM('dark2', G.cyl(0.15, 0.15, 0.08, 18), base.clone().multiply(T(0, y, 0))); A.addM('brass', G.cyl(0.155, 0.155, 0.03, 18), base.clone().multiply(T(0, y * 0.78, 0))); }
    // cabos amarelos em laço por fora
    const p = (ang, r, z) => [Math.cos(ang) * r, Math.sin(ang) * r, z];
    A.add('tube', hose([p(a - 0.45, 0.95, -0.05), p(a - 0.2, 1.12, 0.0), p(a + 0.2, 1.12, 0.0), p(a + 0.45, 0.95, -0.05)], 0.03, 16));
  }
  A.build(M);
  // quatro condutores nas pontas (expandem na habilidade)
  const cond = [];
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 2 - k / 4 * TAU, ca = new Asm(root);
    const r = new THREE.Matrix4().makeRotationZ(a - Math.PI / 2);
    ca.addM('armor', G.plate([[-0.17, -0.1], [0.17, -0.1], [0.12, 0.14], [0, 0.22], [-0.12, 0.14]], 0.3, { bevel: 0.03 }), r.clone().multiply(T(0, 0.86, 0.38)));
    ca.addM('glow', G.bevelBox(0.05, 0.16, 0.02, 0.006), r.clone().multiply(T(0, 0.88, 0.54)));
    ca.addM('brass', G.bevelBox(0.1, 0.1, 0.12, 0.02), r.clone().multiply(T(0, 0.7, 0.5)));
    ca.addM('dark2', G.bevelBox(0.26, 0.12, 0.2, 0.03), r.clone().multiply(T(0, 1.0, 0.3)));
    ca.addM('glow', G.bevelBox(0.16, 0.02, 0.02, 0.005), r.clone().multiply(T(0, 1.0, 0.41)));
    cond.push([ca.build(M), new THREE.Vector3(Math.cos(a), Math.sin(a), 0)]);
  }
  // arcos elétricos ao redor da moldura (regerados em intervalos curtos)
  const NA = 7, NS = 9, pos = new Float32Array(NA * NS * 2 * 3);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const lm = new THREE.LineBasicMaterial({ color: look.hot, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const arcs = new THREE.LineSegments(lg, lm); arcs.frustumCulled = false; root.add(arcs);
  const regen = (spread) => {
    let o = 0;
    for (let i = 0; i < NA; i++) {
      const a0 = rnd() * TAU, a1 = a0 + (0.4 + rnd() * 0.8) * (rnd() < 0.5 ? -1 : 1), r0 = 0.9 + rnd() * 0.25 * spread;
      let px = Math.cos(a0) * r0, py = Math.sin(a0) * r0, pz = 0.1 + rnd() * 0.4;
      for (let s = 1; s <= NS; s++) {
        const u = s / NS, a = a0 + (a1 - a0) * u, r = r0 + Math.sin(u * Math.PI) * 0.18 * spread + (rnd() - 0.5) * 0.1;
        const nx = Math.cos(a) * r, ny = Math.sin(a) * r, nz = 0.1 + rnd() * 0.45;
        pos[o++] = px; pos[o++] = py; pos[o++] = pz; pos[o++] = nx; pos[o++] = ny; pos[o++] = nz; px = nx; py = ny; pz = nz;
      }
    }
    lg.attributes.position.needsUpdate = true;
  };
  regen(1);
  const h = halo(new THREE.Color(look.glow).multiplyScalar(look.haloK || 1), 1.3); h.position.z = 0.5; root.add(h);
  let acc = 0;
  mv.push((t, dt, b) => {
    for (const [g, d] of cond) g.position.copy(d).multiplyScalar(0.11 * b);
    acc += dt; if (acc > 0.07 - b * 0.04) { acc = 0; regen(1 + b); }
    lm.opacity = (rnd() < 0.85 ? 0.75 : 0.2) * (0.6 + b * 0.4);
    h.material.opacity = 0.5 + 0.25 * Math.sin(t * 9) + b * 0.3;
  });
  return mv;
}

// ================= AEGIRON: esfera blindada com placas encaixáveis e emissor de escudo =================
function aegiron(root, M, look) {
  const A = new Asm(root), mv = [];
  A.add('dark', G.sphere(0.86, 32, 20), [0, 0, 0], [0, 0, 0], [1, 1, 0.55]);
  const R = 0.62, oc = [];
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + TAU / 16; oc.push([Math.cos(a) * R, Math.sin(a) * R]); }
  for (let k = 0; k < 8; k++) {
    const [m, L] = beamM(oc[k], oc[(k + 1) % 8], 0.64);
    A.addM('armor', G.bevelBox(L + 0.1, 0.16, 0.2, 0.04), m);
    A.addM('glow', G.bevelBox(0.03, 0.09, 0.02, 0.006), m.clone().multiply(T(0, 0, 0.105)));
  }
  A.add('brass', G.torus(0.53, 0.025, 48, 8), [0, 0, 0.64]);
  A.add('win', G.ngon(8, 0.52, 0.05, TAU / 16), [0, 0, 0.6]);
  // anéis laterais em camadas (latão / verde) e pistões
  for (const [r, k, x] of [[0.8, 'brass', -0.5], [0.74, 'glow', -0.58], [0.66, 'brass', -0.66], [0.56, 'dark2', -0.74]]) A.add(k, G.torus(r, k === 'glow' ? 0.012 : 0.03, 48, 6), [x, 0, 0], [0, Math.PI / 2, 0]);
  for (const y of [0.16, -0.22]) { A.add('chrome', G.cyl(0.05, 0.05, 0.5, 14), [-0.55, y, 0.55], [0, 0, Math.PI / 2]); A.add('dark2', G.bevelBox(0.16, 0.14, 0.14, 0.03), [-0.86, y, 0.45]); A.add('brass', G.cyl(0.065, 0.065, 0.06, 14), [-0.32, y, 0.58], [0, 0, Math.PI / 2]); }
  // emblema do escudo (contorno extrudado)
  const shield = (s) => [[0, 0.3 * s], [0.2 * s, 0.22 * s], [0.2 * s, 0.02 * s], [0.13 * s, -0.17 * s], [0, -0.3 * s], [-0.13 * s, -0.17 * s], [-0.2 * s, 0.02 * s], [-0.2 * s, 0.22 * s]];
  const sh = new THREE.Shape(shield(1).map(([x, y]) => new THREE.Vector2(x, y))); sh.holes.push(new THREE.Path(shield(0.82).map(([x, y]) => new THREE.Vector2(x, y))));
  const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }); sg.translate(0, 0, -0.015);
  A.add('hot', G.clean(sg), [0, 0.01, 0.67], [0, 0, 0], [1.05, 1.05, 1]);
  A.build(M);
  // oito placas encaixáveis (travam para dentro na Fortaleza)
  const plates = [];
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU, n = cone(1.05, a), pa = new Asm(root), m = onDir(n, 0.86);
    pa.addM('armor', G.bevelBox(0.5, 0.44, 0.24, 0.06), m.clone().multiply(T(0, 0, 0.06)));
    pa.addM('armor', G.bevelBox(0.3, 0.16, 0.16, 0.04), m.clone().multiply(T(0, 0.28, 0.0)));
    pa.addM('glow', G.bevelBox(0.05, 0.22, 0.02, 0.008), m.clone().multiply(T(0.15, 0, 0.19)));
    pa.addM('brass', G.bevelBox(0.1, 0.12, 0.08, 0.02), m.clone().multiply(T(-0.16, -0.12, 0.2)));
    pa.addM('dark2', G.bevelBox(0.52, 0.08, 0.2, 0.02), m.clone().multiply(T(0, -0.25, 0.0)));
    plates.push([pa.build(M), n]);
  }
  // órbita do escudo
  const orbit = new THREE.Group(); orbit.position.z = 0.68; root.add(orbit);
  const ring = new THREE.Mesh(G.torus(0.4, 0.008, 64, 4), M.hot); ring.rotation.x = 1.25; orbit.add(ring);
  const h = halo(look.hot, 1.0); h.position.z = 0.7; root.add(h);
  mv.push((t, dt, b) => {
    for (const [g, n] of plates) g.position.copy(n).multiplyScalar(0.06 - 0.1 * b);   // destravadas → encaixadas
    orbit.rotation.z += dt * (0.8 + b * 4);
    h.material.opacity = 0.45 + 0.15 * Math.sin(t * 1.6) + b * 0.4;
  });
  return mv;
}

// ================= NEXORIS: moldura piramidal com centro suspenso em órbita =================
function nexoris(root, M, look) {
  const A = new Asm(root), mv = [];
  A.add('dark', G.sphere(0.8, 32, 20), [0, 0, -0.08], [0, 0, 0], [1, 1, 0.45]);
  A.add('dark2', G.ringDisc(0.8, 0.6, 0.14, 48), [0, 0, 0.36]);
  A.add('win', G.cyl(0.58, 0.58, 0.04, 40), [0, 0, 0.3], [Math.PI / 2, 0, 0]);
  for (let k = 0; k < 28; k++) { const a = k / 28 * TAU; A.add('glow', G.bevelBox(0.05, 0.022, 0.02, 0.005), [Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0.44], [0, 0, a]); }
  A.add('dark', G.ringDisc(0.5, 0.42, 0.06, 40), [0, 0, 0.36]);
  for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; A.add('glow', G.bevelBox(0.035, 0.016, 0.016, 0.004), [Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.4], [0, 0, a]); }
  // anel de blocos externos
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * TAU + 0.35, m = onDir(cone(1.25, a), 0.82);
    A.addM('armor', G.bevelBox(0.4, 0.38, 0.26, 0.05), m);
    A.addM('glow', G.bevelBox(0.26, 0.022, 0.02, 0.006), m.clone().multiply(T(0, 0.06, 0.135)));
    A.addM('glow', G.bevelBox(0.26, 0.022, 0.02, 0.006), m.clone().multiply(T(0, -0.02, 0.135)));
    if (k % 3 === 1) A.addM('brass', G.bevelBox(0.12, 0.3, 0.1, 0.02), m.clone().multiply(T(0.2, 0, 0.05)));
  }
  // capa inferior em triângulo invertido
  A.add('armor', G.ngon(3, 0.26, 0.26, -Math.PI / 2), [0, -0.86, 0.32]);
  A.add('glow', G.ngon(3, 0.09, 0.03, -Math.PI / 2), [0, -0.84, 0.46]);
  A.build(M);
  // três vigas da pirâmide (abrem no Colapso)
  const R = 0.98, v = [0, 1, 2].map((k) => { const a = Math.PI / 2 + k / 3 * TAU; return [Math.cos(a) * R, Math.sin(a) * R]; });
  const beams = [];
  for (let k = 0; k < 3; k++) {
    const p = v[k], q = v[(k + 1) % 3], [m, L] = beamM(p, q, 0.5), ba = new Asm(root);
    ba.addM('armor', G.bevelBox(L - 0.18, 0.2, 0.28, 0.05), m);
    ba.addM('dark2', G.bevelBox(L - 0.5, 0.07, 0.22, 0.02), m.clone().multiply(T(0, -0.12, 0.02)));
    for (const s of [-0.32, 0, 0.32]) ba.addM('brass', G.bevelBox(0.1, 0.1, 0.06, 0.015), m.clone().multiply(T(s * L * 0.9, 0.02, 0.15)));
    // canto com marcador triangular
    const cm = new THREE.Matrix4().makeRotationZ(Math.atan2(p[1], p[0]) - Math.PI / 2).setPosition(p[0] * 0.92, p[1] * 0.92, 0.5);
    ba.addM('armor', G.ngon(3, 0.2, 0.3, Math.PI / 2), cm.clone());
    ba.addM('dark', G.ngon(3, 0.11, 0.04, Math.PI / 2), cm.clone().multiply(T(0, 0, 0.15)));
    ba.addM('glow', G.ngon(3, 0.075, 0.045, Math.PI / 2), cm.clone().multiply(T(0, 0, 0.155)));
    const mid = new THREE.Vector3((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0).normalize();
    beams.push([ba.build(M), mid]);
  }
  // centro suspenso: esfera + duas órbitas
  const center = new THREE.Group(); center.position.z = 0.52; root.add(center);
  center.add(new THREE.Mesh(G.sphere(0.11, 20, 14), M.hot));
  const o1 = new THREE.Mesh(G.torus(0.27, 0.01, 64, 4), M.hot), o2 = new THREE.Mesh(G.torus(0.22, 0.008, 64, 4), M.glow);
  o1.rotation.x = 1.2; o2.rotation.y = 1.1; center.add(o1, o2);
  const h = halo(look.glow, 1.2); center.add(h);
  mv.push((t, dt, b) => {
    for (const [g, d] of beams) g.position.copy(d).multiplyScalar(0.12 * b);
    center.position.z = 0.52 + Math.sin(t * 1.7) * 0.025; center.rotation.z += dt * (0.5 + b * 3);
    o1.rotation.y += dt * (1.4 + b * 5); o2.rotation.x += dt * (1.9 + b * 6);
    h.material.opacity = 0.6 + 0.2 * Math.sin(t * 3) + b * 0.3;
  });
  return mv;
}

const BUILDERS = { ignis, cryon, voltrix, aegiron, nexoris };

// Modelo completo (vitrine, hangar, ferramentas): raio ~1
export function buildCoreModel(core) {
  const id = core.id || SHAPE_TO_ID[core.shape] || 'ignis', look = CORE_LOOK[id];
  const group = new THREE.Group(); group.name = 'core_' + id;
  const M = materials(id, look);
  const movers = BUILDERS[id](group, M, look);
  group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  let t = 0;
  return {
    group, id, look, emis: M.glow,
    update(dt, power = 1, boost = 0) {
      t += dt;
      const pulse = 0.85 + 0.15 * Math.sin(t * (2 + boost * 6));
      const ek = look.emisK || 1;   // amarelo é muito mais luminoso que as outras cores: compensa o bloom
      for (const [m, base] of M.emis) m.emissiveIntensity = base * ek * pulse * power * (1 + boost * 0.8);
      for (const f of movers) f(t, dt, boost);
    },
  };
}

// Emissor montado no peito/costas: o modelo meio embutido no soquete (frente para fora)
export function buildCoreEmitter(core, scale = 1, mats) {
  const m = buildCoreModel(core);
  const group = new THREE.Group();
  const s = 0.088 * scale;
  m.group.scale.set(s, s, s * 0.72); m.group.position.z = -0.012 * scale;
  group.add(m.group);
  return { group, emis: m.emis, model: m, update: (dt, p = 1, boost = 0) => m.update(dt, p, boost) };
}
