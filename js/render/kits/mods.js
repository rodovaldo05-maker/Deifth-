// OVERDRIVE — Mudanças visuais das peças instaladas na garagem (cada uma é um componente próprio).
//  • Troca de motor maior que o cofre: abertura no capô (ou na tampa do motor central) com o motor aparente —
//    tampas de válvulas por arquitetura (linha, V, W), admissão conforme a indução (cornetas no aspirado,
//    blower com borboletas no compressor, turbinas e tubulação no turbo).
//  • Preparação do motor: saídas de ar no capô (Sport+) e pinos de capô (Extreme).
//  • Turbo/compressor: intercooler aparente atrás da grade.
//  • Redução de peso: capô de carbono (Racing) e teto de carbono (Extreme).
//  • Nitro: dois cilindros azuis atrás dos bancos.
// Rodas (modelo/tamanho), largura dos pneus, freios e ponteiras são aplicados direto no modelo (carModel.js).
import * as THREE from 'three';
import * as TX from '../textures.js';

let M = null;
function mats() {
  return M || (M = {
    black: new THREE.MeshStandardMaterial({ color: 0x0b0b0d, metalness: 0.4, roughness: 0.6 }),
    hole: new THREE.MeshStandardMaterial({ color: 0x030304, metalness: 0, roughness: 1 }),
    alu: new THREE.MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.95, roughness: 0.28 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe8ebef, metalness: 1, roughness: 0.1 }),
    red: new THREE.MeshStandardMaterial({ color: 0xb0171c, metalness: 0.5, roughness: 0.45 }),
    black2: new THREE.MeshStandardMaterial({ color: 0x1c1d21, metalness: 0.7, roughness: 0.35 }),
    titanium: new THREE.MeshStandardMaterial({ color: 0x7a7066, metalness: 1, roughness: 0.3 }),
    core: new THREE.MeshStandardMaterial({ color: 0x8e949b, metalness: 0.8, roughness: 0.5 }),
    nos: new THREE.MeshStandardMaterial({ color: 0x1f5bd6, metalness: 0.6, roughness: 0.25 }),
  });
}
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r1, r2, h, m, seg = 16) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
const frontZ = (ctx, x, y) => { const h = ctx.hit(new THREE.Vector3(x, y, ctx.car.dims.length + 2), new THREE.Vector3(0, 0, -1)); return h ? h.point.z : ctx.car.dims.length - 0.1; };

// posição do motor: carros de capô longo têm motor dianteiro; os demais, central/traseiro (sob a tampa traseira)
export function engineBayPlacement(car, body) {
  const m = car.model, L = car.dims.length;
  // motor central: supercarros, hipercarros e carros de pista regulares (os especiais têm motor dianteiro)
  const mid = car.midEngine ?? (['Supercarro', 'Hipercarro', 'Carro de pista'].includes(car.category) && !['tempest', 'desordem', 'minogon', 'celeste'].includes(car.brand));
  const front = !mid && m.hoodRear > L * 0.55;
  const z = front ? m.hoodRear + (L - m.hoodRear) * 0.42 : Math.max(0.5, Math.min(m.cabin.roofRear - 0.25, m.cabin.roofRear * 0.55));
  return { front, z, y: body.topY(z, 0), W: body.prof(z).W };
}

// motor aparente: tampa(s) de válvulas e admissão sobre a abertura recortada
function exposedEngine(ctx, sw) {
  const { car, body } = ctx, Mt = mats(), m = car.model;
  const pl = engineBayPlacement(car, body);
  const g = new THREE.Group(); g.userData.dir = new THREE.Vector3(0, 1, 0);
  const over = sw.size - sw.bay;                                   // quanto o motor "sobra" para o cofre
  const hw = Math.min(pl.W * 0.62, 0.32 + sw.size * 0.06), hl = Math.min(0.46 + sw.size * 0.07, (pl.front ? car.dims.length - m.hoodRear : m.cabin.roofRear) * 0.45);
  const slope = pl.front ? Math.atan2(body.topY(pl.z - hl, 0) - body.topY(pl.z + hl, 0), hl * 2) : Math.atan2(body.topY(pl.z - hl, 0) - body.topY(pl.z + hl, 0), hl * 2);
  const holder = new THREE.Group(); holder.position.set(0, pl.y, pl.z); holder.rotation.x = slope; g.add(holder);
  // abertura: moldura e fundo escuro rente ao capô (lê-se como recorte na chapa)
  const hole = box(hw * 2, 0.012, hl * 2, Mt.hole); hole.position.y = 0.006; holder.add(hole);
  for (const [x, z, w, d] of [[0, hl, hw * 2 + 0.06, 0.03], [0, -hl, hw * 2 + 0.06, 0.03], [hw, 0, 0.03, hl * 2], [-hw, 0, 0.03, hl * 2]]) { const f = box(w, 0.03, d, Mt.black2); f.position.set(x, 0.015, z); holder.add(f); }
  // altura que o motor sobe acima do capô: cresce com a diferença de tamanho
  const lift = 0.04 + over * 0.05;
  const eng = new THREE.Group(); eng.position.y = lift; holder.add(eng);
  const banks = sw.cyl >= 16 ? 4 : sw.cyl === 6 && sw.layout !== 'V' ? 1 : 2;
  const lenE = hl * 1.7, perBank = Math.max(3, Math.round(sw.cyl / banks));
  const coverMat = sw.ind === 'na' ? Mt.red : sw.ind === 'sc' ? Mt.black2 : Mt.alu;
  for (let b = 0; b < banks; b++) {
    const x = banks === 1 ? 0 : (b - (banks - 1) / 2) * hw * (banks === 4 ? 0.42 : 0.8);
    const c = box(hw * (banks === 1 ? 0.7 : 0.32), 0.07, lenE, coverMat); c.position.set(x, 0, 0); c.rotation.z = banks === 2 ? (b ? -0.35 : 0.35) : 0; eng.add(c);
    for (let k = 0; k < perBank; k++) { const z = -lenE / 2 + (k + 0.5) * lenE / perBank; const coil = cyl(0.016, 0.016, 0.05, Mt.black, 8); coil.position.set(x, 0.055, z); eng.add(coil); }
  }
  if (sw.ind === 'sc') {
    // compressor tipo blower com bocal e borboletas (sai bem acima do capô)
    const bl = box(hw * 1.0, 0.16, lenE * 0.75, Mt.alu); bl.position.y = 0.12; eng.add(bl);
    for (let k = 0; k < 6; k++) { const r = box(hw * 1.02, 0.012, 0.01, Mt.black); r.position.set(0, 0.2, -lenE * 0.33 + k * lenE * 0.13); eng.add(r); }
    const sc = box(hw * 0.8, 0.12, 0.28, Mt.black2); sc.position.set(0, 0.28, 0.02); eng.add(sc);
    const mouth = box(hw * 0.7, 0.08, 0.02, Mt.hole); mouth.position.set(0, 0.29, 0.17); eng.add(mouth);
    for (let k = 0; k < 2; k++) { const fl = box(hw * 0.32, 0.006, 0.12, Mt.chrome); fl.position.set((k ? 1 : -1) * hw * 0.18, 0.36, 0.06); fl.rotation.x = -0.6; eng.add(fl); }
  } else if (sw.ind === 'na') {
    // cornetas de admissão individuais (cromadas) entre as bancadas
    const n = Math.min(sw.cyl, 12), rows = sw.cyl >= 10 ? 2 : 1;
    const horn = new THREE.LatheGeometry([new THREE.Vector2(0.028, 0), new THREE.Vector2(0.026, 0.06), new THREE.Vector2(0.034, 0.1), new THREE.Vector2(0.046, 0.12)], 14);
    for (let k = 0; k < n; k++) { const row = k % rows, i = Math.floor(k / rows), per = Math.ceil(n / rows); const h = new THREE.Mesh(horn, Mt.chrome); h.position.set(rows === 2 ? (row ? 0.07 : -0.07) : 0, 0.06, -lenE * 0.4 + i * lenE * 0.8 / Math.max(1, per - 1)); eng.add(h); }
  } else {
    // turbo: plenum, tubulação e turbinas aparentes
    const plen = box(hw * 0.7, 0.1, lenE * 0.7, Mt.alu); plen.position.y = 0.08; eng.add(plen);
    const nT = sw.cyl >= 16 ? 4 : 2;
    for (let k = 0; k < nT; k++) {
      const x = (k % 2 ? 1 : -1) * hw * 0.72, z = nT === 4 ? (k < 2 ? -0.15 : 0.15) * lenE : lenE * 0.25;
      const sn = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.045, 10, 18), Mt.titanium); sn.position.set(x, 0.06, z); sn.rotation.y = Math.PI / 2; eng.add(sn);
      const pipe = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x, 0.08, z), new THREE.Vector3(x * 0.6, 0.16, z + 0.05), new THREE.Vector3(0, 0.12, z * 0.3)]), 12, 0.03, 8), Mt.alu); eng.add(pipe);
    }
  }
  g.userData.info = { front: pl.front, z: pl.z, hw, hl, lift };
  return g;
}

function hoodVents(ctx, level) {
  const { car, body } = ctx, Mt = mats(), pl = engineBayPlacement(car, body);
  const g = new THREE.Group(); g.userData.dir = new THREE.Vector3(0, 0.6, 0);
  for (const s of [1, -1]) {
    const x = s * Math.min(0.3, pl.W * 0.35), z0 = pl.z - 0.15, ya = body.topY(z0, x), yb = body.topY(z0 + 0.3, x);
    const h = new THREE.Group(); h.position.set(x, ya + 0.004, z0); h.rotation.x = Math.atan2(ya - yb, 0.3);
    const base = box(0.24, 0.006, 0.3, Mt.hole); base.position.z = 0.15; h.add(base);
    for (let q = 0; q < 5; q++) { const sl = box(0.24, 0.006, 0.035, Mt.black2); sl.position.set(0, 0.012, 0.03 + q * 0.06); sl.rotation.x = -0.45; h.add(sl); }
    g.add(h);
  }
  if (level >= 4) for (const s of [1, -1]) { // pinos de capô
    const zp = pl.front ? car.dims.length - 0.35 : 0.25, xp = s * pl.W * 0.55, pin = cyl(0.02, 0.02, 0.012, Mt.chrome, 10); pin.position.set(xp, body.topY(zp, xp) + 0.006, zp); g.add(pin);
  }
  return g;
}
function intercooler(ctx) {
  const { car, body } = ctx, Mt = mats(), L = car.dims.length, m = car.model;
  const g = new THREE.Group(); g.userData.dir = new THREE.Vector3(0, 0, 0.6);
  const y = Math.max(car.dims.clearance + 0.18, m.lights.grille.y - 0.1), W = body.prof(L - 0.2).W, z = frontZ(ctx, 0, y);
  const core = box(W * 1.1, 0.16, 0.05, Mt.core); core.position.set(0, y, z - 0.05); g.add(core);
  for (let k = 0; k < 14; k++) { const fin = box(0.006, 0.15, 0.052, Mt.alu); fin.position.set(-W * 0.55 + k * W * 1.1 / 13, y, z - 0.05); g.add(fin); }
  return g;
}
function nitroBottles(ctx) {
  const { car, body } = ctx, Mt = mats(), m = car.model;
  const g = new THREE.Group(); g.userData.dir = new THREE.Vector3(0, 1.2, 0);
  const z = m.doors[0][0] - 0.05, y = m.profile[0][3] + 0.32;
  for (const s of [1, -1]) {
    const b = cyl(0.065, 0.065, 0.55, Mt.nos, 16); b.rotation.z = Math.PI / 2; b.position.set(s * 0.18, y, z); g.add(b);
    const v = cyl(0.025, 0.025, 0.06, Mt.chrome, 10); v.rotation.z = Math.PI / 2; v.position.set(s * 0.48, y, z); g.add(v);
  }
  return g;
}
function carbonPanels(ctx, level) {
  const { car, addDecal } = ctx, m = car.model, L = car.dims.length;
  if (!addDecal) return new THREE.Group();
  const c = TX.canvas(256, 256), gc = c.getContext('2d');
  for (let y = 0; y < 256; y += 8) for (let x = 0; x < 256; x += 8) { gc.fillStyle = ((x + y) / 8) % 2 ? '#25272c' : '#131417'; gc.fillRect(x, y, 8, 8); }
  const down = new THREE.Vector3(0, -1, 0), opt = { metalness: 0.5, roughness: 0.22, transparent: false, alphaTest: 0 };
  const W = car.dims.width;
  const mid = car.midEngine ?? (['Supercarro', 'Hipercarro', 'Carro de pista'].includes(car.category) && !['tempest', 'desordem', 'minogon', 'celeste'].includes(car.brand));
  const front = !mid && m.hoodRear > L * 0.55;
  if (level >= 3) { const z0 = front ? m.hoodRear : 0.05, z1 = front ? L - 0.15 : m.cabin.roofRear - 0.1; addDecal(c, 0, 3, (z0 + z1) / 2, down, W * 0.82, (z1 - z0), opt); }
  if (level >= 4) { const z0 = m.cabin.roofRear + 0.1, z1 = m.cabin.wsTop - 0.05; addDecal(c, 0, 3, (z0 + z1) / 2, down, W * 0.62, z1 - z0, opt); }
  return new THREE.Group();
}

// monta as mudanças visuais; devolve info do motor exposto (o capô fica "aberto" sob a peça)
export function buildMods(ctx, up = {}) {
  const { rt, model } = ctx;
  const root = new THREE.Group(); root.name = 'kit:preparacao';
  const add = (name, g) => { g.name = 'componente:' + name; root.add(g); };
  const sw = rt.swap;
  if (sw?.exposed) add('Motor aparente (troca de motor maior que o cofre)', exposedEngine(ctx, { ...sw, layout: /^V|W/.test(rt.engine.layout) ? 'V' : 'I' }));
  else if ((up.engine | 0) >= 2) add('Saídas de ar do capô', hoodVents(ctx, up.engine | 0));
  if ((up.turbo | 0) >= 2 || (sw && sw.ind === 'turbo')) add('Intercooler aparente', intercooler(ctx));
  if ((up.nitro | 0) >= 1) add('Cilindros de nitro', nitroBottles(ctx));
  if ((up.weight | 0) >= 3) carbonPanels(ctx, up.weight | 0);
  if (root.children.length) model.add(root);
  return root;
}
