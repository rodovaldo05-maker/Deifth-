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

// posição do motor: carros de capô longo têm motor dianteiro; supercarros/hipercarros regulares, central (tampa traseira)
function isFront(car) {
  const m = car.model, L = car.dims.length;
  const mid = car.midEngine ?? (['Supercarro', 'Hipercarro', 'Carro de pista'].includes(car.category) && !['tempest', 'desordem', 'minogon', 'celeste', 'eclipse'].includes(car.brand));
  return !mid && m.hoodRear > L * 0.55;
}
// retângulo da abertura (centro z, meia-largura, meia-comprimento) — usado para recortar a malha e montar o cofre
export function holeRect(car, prof, size) {
  const m = car.model, L = car.dims.length, front = isFront(car);
  const z = front ? m.hoodRear + (L - m.hoodRear) * 0.45 : Math.max(0.5, Math.min(m.cabin.roofRear - 0.3, m.cabin.roofRear * 0.55));
  const room = front ? (L - m.hoodRear) : m.cabin.roofRear;
  const hw = Math.min(prof(z).W * 0.42, 0.2 + size * 0.035), hl = Math.min(room * 0.3, 0.18 + size * 0.045);
  return { front, z, hw, hl };
}
export function engineBayPlacement(car, body) {
  const front = isFront(car), m = car.model, L = car.dims.length;
  const z = front ? m.hoodRear + (L - m.hoodRear) * 0.42 : Math.max(0.5, Math.min(m.cabin.roofRear - 0.25, m.cabin.roofRear * 0.55));
  return { front, z, y: body.topY(z, 0), W: body.prof(z).W };
}

// motor aparente: o motor fica DENTRO do cofre, sob a abertura recortada na chapa; só a admissão passa um pouco
// pelo buraco (blower e bocal no compressor, pontas das cornetas no aspirado, plenum no turbo)
function exposedEngine(ctx, sw) {
  const { car, body } = ctx, Mt = mats();
  const H = body.hole; if (!H) return new THREE.Group();
  const g = new THREE.Group(); g.userData.dir = new THREE.Vector3(0, 0.8, 0);
  const { hw, hl, z } = H;
  const yTop = Math.max(body.topY(z - hl, 0), body.topY(z + hl, 0), body.topY(z, 0)); // chapa mais alta sobre a abertura
  const yS = (zz, x = 0) => body.topY(zz, x);
  const floorY = car.dims.clearance + 0.22;
  const yLow = Math.min(yS(z - hl, hw), yS(z + hl, hw), yS(z - hl, 0), yS(z + hl, 0)) - 0.012; // borda mais baixa da chapa
  const depth = Math.max(0.25, yLow - floorY);
  // cofre: paredes e fundo escuros (sem isso, a abertura mostraria o vazio dentro da carroceria)
  const bay = new THREE.Group(); g.add(bay);
  const wall = (w, h, d, x, y, zz) => { const b = box(w, h, d, Mt.hole); b.position.set(x, y, zz); bay.add(b); };
  wall(hw * 2 + 0.04, 0.02, hl * 2 + 0.04, 0, yLow - depth, z);
  wall(0.02, depth, hl * 2 + 0.04, hw + 0.01, yLow - depth / 2, z); wall(0.02, depth, hl * 2 + 0.04, -hw - 0.01, yLow - depth / 2, z);
  wall(hw * 2 + 0.04, depth, 0.02, 0, yLow - depth / 2, z + hl + 0.01); wall(hw * 2 + 0.04, depth, 0.02, 0, yLow - depth / 2, z - hl - 0.01);
  // moldura da abertura acompanhando a chapa (esconde a borda serrilhada do recorte)
  const N = 10, ring = [];
  for (let q = 0; q <= N; q++) { const zz = z - hl + 2 * hl * q / N; ring.push([hw, zz], [-hw, zz]); }
  for (const sx of [1, -1]) {
    const pts = []; for (let q = 0; q <= N; q++) { const zz = z - hl + 2 * hl * q / N; pts.push(new THREE.Vector3(sx * hw, yS(zz, hw) + 0.004, zz)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.018, 6), Mt.black2));
  }
  for (const sz of [1, -1]) {
    const zz = z + sz * hl, pts = []; for (let q = 0; q <= 6; q++) { const x = -hw + 2 * hw * q / 6; pts.push(new THREE.Vector3(x, yS(zz, x) + 0.004, zz)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.018, 6), Mt.black2));
  }
  // motor: bloco e cabeçotes abaixo da chapa
  const eng = new THREE.Group(); eng.position.set(0, 0, z); g.add(eng);
  const banks = sw.cyl >= 16 ? 4 : sw.layout === 'V' ? 2 : 1;
  const lenE = hl * 1.75, perBank = Math.max(3, Math.round(sw.cyl / banks));
  const coverY = yLow - 0.05;                                         // tampas de válvulas logo abaixo da chapa
  const coverMat = sw.ind === 'na' ? Mt.red : sw.ind === 'sc' ? Mt.black2 : Mt.alu;
  const block = box(hw * 1.5, depth * 0.55, lenE, Mt.black2); block.position.y = coverY - depth * 0.33; eng.add(block);
  for (let b = 0; b < banks; b++) {
    const x = banks === 1 ? 0 : (b - (banks - 1) / 2) * hw * (banks === 4 ? 0.45 : 0.85);
    const c = box(hw * (banks === 1 ? 0.6 : banks === 4 ? 0.36 : 0.5), 0.06, lenE * 0.95, coverMat); c.position.set(x, coverY, 0); c.rotation.z = banks === 2 ? (b ? -0.3 : 0.3) : 0; eng.add(c);
    for (let k = 0; k < perBank; k++) { const zz = -lenE / 2 + (k + 0.5) * lenE / perBank; const coil = cyl(0.014, 0.014, 0.04, Mt.black, 8); coil.position.set(x, coverY + 0.045, zz); eng.add(coil); }
  }
  // parte que sai pela abertura (limitada)
  const out = Math.min(0.16, 0.06 + (sw.size - sw.bay) * 0.025);   // altura acima da chapa
  if (sw.ind === 'sc') {
    const bl = box(hw * 0.9, (yTop - coverY) + out * 0.6, lenE * 0.6, Mt.alu); bl.position.y = coverY + ((yTop - coverY) + out * 0.6) / 2; eng.add(bl);
    for (let k = 0; k < 5; k++) { const r = box(hw * 0.92, 0.01, 0.01, Mt.black); r.position.set(0, yTop + out * 0.6 - 0.004, -lenE * 0.25 + k * lenE * 0.125); eng.add(r); }
    const sc = box(hw * 0.7, out * 0.5, lenE * 0.3, Mt.black2); sc.position.set(0, yTop + out * 0.6 + out * 0.25, 0); eng.add(sc);
    const mouth = box(hw * 0.6, out * 0.35, 0.012, Mt.hole); mouth.position.set(0, yTop + out * 0.85, (H.front ? 1 : -1) * lenE * 0.15 + 0.008); eng.add(mouth);
  } else if (sw.ind === 'eclipse' || sw.ind === 'pulsar') {
    // ECLIPSE: plenum preto com pintura rosa e quatro bocas cromadas grandes, deitadas, apontando para a frente,
    // lado a lado (só o plenum e as bocas passam pela abertura; bloco e cabeçotes ficam no cofre)
    const pink = new THREE.MeshStandardMaterial({ color: 0xff2aa8, metalness: 0.5, roughness: 0.35 });
    const hP = (yTop - coverY) + 0.06;
    const plen = box(hw * 1.5, hP, lenE * 0.62, Mt.black2); plen.position.set(0, coverY + hP / 2, -lenE * 0.08); eng.add(plen);
    for (const sx of [1, -1]) { const st = box(0.03, hP * 0.7, lenE * 0.5, pink); st.position.set(sx * hw * 0.55, coverY + hP * 0.55, -lenE * 0.08); eng.add(st); }
    const nT = sw.ind === 'pulsar' ? 3 : 4; // Pulsar: três entradas de ar grandes; Eclipse: quatro bocas
    const r = sw.ind === 'pulsar' ? Math.min(0.1, hw * 0.27) : Math.min(0.075, hw * 0.2), len = lenE * 0.68, yS0 = yTop + 0.06 + r * 0.6;
    const bell = new THREE.LatheGeometry([new THREE.Vector2(r * 0.86, 0), new THREE.Vector2(r * 0.88, len * 0.72), new THREE.Vector2(r * 1.05, len * 0.9), new THREE.Vector2(r * 1.32, len)], 20);
    bell.rotateX(Math.PI / 2); // eixo +z (para a frente)
    const inner = new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.02, 18); inner.rotateX(Math.PI / 2);
    for (let k = 0; k < nT; k++) {
      const x = (k - (nT - 1) / 2) * r * 2.55;
      const tube = new THREE.Mesh(bell, Mt.chrome); tube.position.set(x, yS0, -len * 0.45); tube.castShadow = true; eng.add(tube);
      const hole = new THREE.Mesh(inner, Mt.hole); hole.position.set(x, yS0, -len * 0.45 + len - 0.01); eng.add(hole);
      const clamp = cyl(r * 1.0, r * 1.0, 0.03, Mt.black, 16); clamp.rotation.x = Math.PI / 2; clamp.position.set(x, yS0, -len * 0.3); eng.add(clamp);
      const foot = box(0.03, yS0 - yTop, 0.05, Mt.black2); foot.position.set(x, (yS0 + yTop) / 2 - 0.01, -len * 0.2); eng.add(foot);
    }
  } else if (sw.ind === 'na') {
    const n = Math.min(sw.cyl, 12), rows = sw.cyl >= 10 ? 2 : 1, per = Math.ceil(n / rows);
    const hgt = (yTop - coverY) + out * 0.5;
    const horn = new THREE.LatheGeometry([new THREE.Vector2(0.024, 0), new THREE.Vector2(0.023, hgt * 0.7), new THREE.Vector2(0.03, hgt * 0.92), new THREE.Vector2(0.04, hgt)], 14);
    for (let k = 0; k < n; k++) { const row = k % rows, i = Math.floor(k / rows); const h = new THREE.Mesh(horn, Mt.chrome); h.position.set(rows === 2 ? (row ? 0.06 : -0.06) : 0, coverY + 0.02, -lenE * 0.38 + i * lenE * 0.76 / Math.max(1, per - 1)); eng.add(h); }
  } else {
    const plen = box(hw * 0.7, (yTop - coverY) + out * 0.35, lenE * 0.55, Mt.alu); plen.position.y = coverY + ((yTop - coverY) + out * 0.35) / 2; eng.add(plen);
    const lid = box(hw * 0.55, 0.012, lenE * 0.45, Mt.black2); lid.position.y = yTop + out * 0.35 + 0.006; eng.add(lid);
    const nT = sw.cyl >= 16 ? 4 : 2;
    for (let k = 0; k < nT; k++) {
      const x = (k % 2 ? 1 : -1) * hw * 0.62, zz = nT === 4 ? (k < 2 ? -0.22 : 0.22) * lenE : lenE * 0.3;
      const sn = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.032, 10, 18), Mt.titanium); sn.position.set(x, coverY - 0.02, zz); sn.rotation.y = Math.PI / 2; eng.add(sn);
    }
  }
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
  else if (ctx.car.model.engineHole) { const pk = ctx.car.model.engineKind === 'pulsar'; add(pk ? 'Motor dianteiro (Dual Core) exposto com três entradas de ar' : 'V8 parcialmente exposto com quatro admissões cromadas (de fábrica)', exposedEngine(ctx, { cyl: rt.engine.cyl || 8, layout: 'V', ind: pk ? 'pulsar' : 'eclipse', size: ctx.car.model.engineHole, bay: ctx.car.model.engineBay || 5 })); }
  else if ((up.engine | 0) >= 2) add('Saídas de ar do capô', hoodVents(ctx, up.engine | 0));
  if ((up.turbo | 0) >= 2 || (sw && sw.ind === 'turbo')) add('Intercooler aparente', intercooler(ctx));
  if ((up.nitro | 0) >= 1) add('Cilindros de nitro', nitroBottles(ctx));
  if ((up.weight | 0) >= 3) carbonPanels(ctx, up.weight | 0);
  if (root.children.length) model.add(root);
  return root;
}
