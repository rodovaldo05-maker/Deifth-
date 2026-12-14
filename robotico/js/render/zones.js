// Mapa de combate do Titã Invokar (ref_mapa_invokar_v1, enviado pelo usuário): a praça atual é a
// PLATAFORMA CENTRAL / ARENA DO TITÃ, no nível mais alto (y 0), cercada por falésias. Cinco portões descem por
// rampas para as zonas do mapa, em níveis diferentes (perfil do terreno da referência, escala reduzida para o
// tamanho do robô): PASSAGEM ELEVADA (ponte −3 sobre o CÂNION −16, que é a rota inferior), RUÍNAS MECÂNICAS (−5),
// SETOR DE MANUTENÇÃO (−3), NÚCLEO DE ENERGIA (−2) e ZONA DE RESFRIAMENTO (−2). Tudo com colisão; nas bordas,
// parapeitos com colisão alta; queda no vazio volta ao ponto de partida (regra do ator, y < −25).
import * as THREE from 'three';
import * as G from './geo.js';
import { V3, Q, rng } from '../core/math.js';
import { rockForm, mistTexture } from './terrain.js';

export const PLATEAU_R = 84;
// portões (ângulo a: direção (sin a, cos a) no plano xz; 0 = sul/+z, que é a frente da câmera inicial vista de trás)
export const GATES = [
  { id: 'S', a: 0, zone: 'ponte' },
  { id: 'E', a: Math.PI / 2, zone: 'manutencao' },
  { id: 'NE', a: 2.2, zone: 'nucleo' },
  { id: 'NW', a: 3.77, zone: 'resfriamento' },
  { id: 'W', a: Math.PI * 1.5, zone: 'ruinas' },
];
// guarda invisível (corrimãos): só o corpo do robô colide; visão, mira e projéteis ignoram (ver isGuard)
export const GUARD = { tag: 'guard' };
export const isGuard = (c) => c.tag === 'guard';
export const VALLEY_WATER = -44;   // lago do vale (abaixo de tudo; cair nele ainda é queda no vazio)
export const FALL_ANGLES = [0.8, 2.98, 4.24, 5.5];   // drenos do platô que despejam no lago
export const GATE_HALF = 7;   // meia abertura do portão (m) na barreira do platô
// zonas: retângulos orientados (centro a rC na direção a; hw = meia largura lateral, hl = meia profundidade radial)
export const ZONES = [
  { id: 'ponte', name: 'PASSAGEM ELEVADA', a: 0, rC: 125, hw: 5, hl: 25, y: -3, floor: 'plaza', phys: 'metal' },
  { id: 'terraco', name: 'ARENAS ABERTAS', a: 0, rC: 176, hw: 60, hl: 26, y: -3, floor: 'stone', phys: 'stone' },
  { id: 'canion', name: 'SETOR INFERIOR · CÂNION', a: 0, rC: 110, hw: 75, hl: 40, y: -16, floor: 'rock', phys: 'stone' },
  { id: 'ruinas', name: 'RUÍNAS MECÂNICAS', a: Math.PI * 1.5, rC: 134, hw: 40, hl: 30, y: -5, floor: 'stone', phys: 'stone' },
  { id: 'manutencao', name: 'SETOR DE MANUTENÇÃO', a: Math.PI / 2, rC: 131, hw: 34, hl: 29, y: -3, floor: 'plaza', phys: 'metal' },
  { id: 'nucleo', name: 'NÚCLEO DE ENERGIA', a: 2.2, rC: 125, hw: 28, hl: 25, y: -2, floor: 'plaza', phys: 'metal' },
  { id: 'resfriamento', name: 'ZONA DE RESFRIAMENTO', a: 3.77, rC: 125, hw: 28, hl: 25, y: -2, floor: 'plaza', phys: 'metal' },
];
// rampas: início (x, z) e direção a, comprimento, alturas inicial/final, largura
const radial = (a, r0, r1, y0, y1, w = 10) => ({ x: Math.sin(a) * r0, z: Math.cos(a) * r0, a, len: r1 - r0, y0, y1, w });
export const RAMPS = [
  radial(0, PLATEAU_R, 100, 0, -3),
  radial(Math.PI / 2, PLATEAU_R, 102, 0, -3),
  radial(2.2, PLATEAU_R, 100, 0, -2),
  radial(3.77, PLATEAU_R, 100, 0, -2),
  radial(Math.PI * 1.5, PLATEAU_R, 104, 0, -5),
  { x: 45, z: 150, a: Math.PI, len: 50, y0: -3, y1: -16, w: 9, lower: true },   // rota inferior: terraço -> cânion
];
// passarela oeste: liga o lado sul das Ruínas Mecânicas (z = 40) ao lado oeste do terraço das Arenas Abertas
// (x = −60), contornando o cânion por fora. Dois trechos: sul (sobe de −5 a −3) e leste (plano em −3).
// cut: aberturas no corrimão [lado s, de, até] (distâncias ao longo do trecho); cap: mureta no início
export const LINK_NAME = 'PASSARELA OESTE';
export const LINKS = [
  { id: 'sul', x: -126, z: 40, a: 0, len: 132, y0: -5, y1: -3, w: 8, cut: [] },
  { id: 'leste', x: -130, z: 176, a: Math.PI / 2, len: 70, y0: -3, y1: -3, w: 8, cut: [[1, 0, 8]], cap: true },
];
export const linkY = (L, x, z) => { const [, lz] = rampLocal(L, x, z); return L.y0 + (L.y1 - L.y0) * Math.min(1, Math.max(0, lz / L.len)); };

const fwd = (a) => [Math.sin(a), Math.cos(a)];
const side = (a) => [Math.cos(a), -Math.sin(a)];
const zc = (Z) => { const [fx, fz] = fwd(Z.a); return [fx * Z.rC, fz * Z.rC]; };
// coordenadas locais de um ponto num retângulo de zona
export function toLocal(Z, x, z) { const [cx, cz] = zc(Z), [fx, fz] = fwd(Z.a), [sx, sz] = side(Z.a); const dx = x - cx, dz = z - cz; return [dx * sx + dz * sz, dx * fx + dz * fz]; }
export function toWorld(Z, lx, lz) { const [cx, cz] = zc(Z), [fx, fz] = fwd(Z.a), [sx, sz] = side(Z.a); return [cx + sx * lx + fx * lz, cz + sz * lx + fz * lz]; }
export const ZONE_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z]));
export function inZone(Z, x, z, m = 0) { const [lx, lz] = toLocal(Z, x, z); return Math.abs(lx) <= Z.hw + m && Math.abs(lz) <= Z.hl + m; }
export function rampLocal(R, x, z) { const [fx, fz] = fwd(R.a), [sx, sz] = side(R.a); const dx = x - R.x, dz = z - R.z; return [dx * sx + dz * sz, dx * fx + dz * fz]; }
export function onRamp(R, x, z, m = 0) { const [lx, lz] = rampLocal(R, x, z); return Math.abs(lx) <= R.w / 2 + m && lz >= -m && lz <= R.len + m; }
// ocupado por zonas/rampas (para não pôr rocha decorativa em cima)
export function occupied(x, z, m = 0) {
  for (const Z of ZONES) if (inZone(Z, x, z, m)) return true;
  for (const R of RAMPS) if (onRamp(R, x, z, m)) return true;
  for (const L of LINKS) if (onRamp(L, x, z, m)) return true;
  return false;
}
// nome da área num ponto (HUD avisa ao entrar)
export function zoneAt(p) {
  if (Math.hypot(p.x, p.z) < PLATEAU_R && p.y > -2.5) return 'ARENA DO TITÃ · PLATAFORMA CENTRAL';
  // ordem: zonas pequenas antes das grandes que as contêm (ponte sobre o cânion)
  for (const id of ['ponte', 'terraco', 'ruinas', 'manutencao', 'nucleo', 'resfriamento', 'canion']) {
    const Z = ZONES.find((z) => z.id === id);
    if (inZone(Z, p.x, p.z, 1) && Math.abs(p.y - Z.y) < 4) return Z.name;
  }
  for (const L of LINKS) if (onRamp(L, p.x, p.z, 0.5) && Math.abs(p.y - linkY(L, p.x, p.z)) < 4) return LINK_NAME;
  for (const R of RAMPS) if (onRamp(R, p.x, p.z, 1)) return R.lower ? 'ROTA INFERIOR' : null;
  return null;
}

const _m4 = new THREE.Matrix4(), _one = new V3(1, 1, 1);
const qYX = (a, tilt) => new Q().setFromAxisAngle(new V3(0, 1, 0), a).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), tilt));

export function buildZones(ctx) {
  const { scene, world, M, addS, streak, waterMat, makeWater } = ctx;
  const r = rng(91);
  const animated = { fans: [], pulse: [], falls: [], seals: [], mist: [] };
  // caixa orientada (ry = a, inclinação em x local); visual opcional (mat) e colisão opcional (phys)
  const obox = (cx, cy, cz, hx, hy, hz, a = 0, tilt = 0, mat = 'block', phys = 'stone', o = {}) => {
    const q = qYX(a, tilt);
    if (mat) { const g = G.box(hx * 2, hy * 2, hz * 2); g.applyMatrix4(_m4.compose(new V3(cx, cy, cz), q, _one)); addS(mat, g); }
    if (phys && world) return world.addBox(new V3(cx, cy, cz), new V3(hx, hy, hz), { quat: q, material: phys, ...o });
    return null;
  };
  // colisão do corrimão: mureta física de 1 m + guarda invisível de 1 a 4 m (tag GUARD: segura o robô, mas
  // linhas de visão, mira e projéteis passam por cima da mureta)
  const railCol = (rx, y, rz, n, hl, a, th) => {
    obox(rx + n.x * 0.5, y + n.y * 0.5, rz + n.z * 0.5, 0.35, 0.5, hl, a, th, null, 'metal');
    obox(rx + n.x * 2.5, y + n.y * 2.5, rz + n.z * 2.5, 0.35, 1.5, hl, a, th, null, 'metal', GUARD);
  };
  // ponto local de uma zona -> mundo
  const Lp = toWorld;
  const ZB = Object.fromEntries(ZONES.map((z) => [z.id, z]));

  // ---- platô central: massa de rocha sólida (paredes do penhasco) + saia visual ----
  if (world) world.addCyl(new V3(0, -21, 0), PLATEAU_R, 38, { material: 'stone' });
  {
    const g = new THREE.CylinderGeometry(PLATEAU_R + 0.4, PLATEAU_R + 7, 46, 72, 6, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(x, z); const k = 1 + (Math.sin(a * 9 + y * 0.3) * 0.018 + Math.sin(a * 23 - y * 0.5) * 0.01) * (y < 22 ? 1 : 0); p.setXYZ(i, x * k, y, z * k); }
    g.computeVertexNormals(); g.translate(0, -23.05, 0);
    addS('rock', G.clean(g));
  }
  // vale lá embaixo: lago turquesa sobre leito de rocha (a névoa esconde o fim), ilhas em mesa com
  // cachoeiras, agulhas (arena.js) e névoa nas quedas e sobre a água (mapa de ilhas da referência)
  const r2 = rng(92);                       // sorteios novos à parte: não deslocam o resto do mapa
  const mist = mistTexture();
  const mistMats = new Map();
  const mistAt = (x, y, z, s, op = 0.5) => {
    const k = op.toFixed(2); if (!mistMats.has(k)) mistMats.set(k, new THREE.SpriteMaterial({ map: mist, color: 0xe4f0f4, transparent: true, opacity: op, depthWrite: false, fog: true }));
    const sp = new THREE.Sprite(mistMats.get(k)); sp.position.set(x, y, z); sp.scale.set(s, s * 0.55, 1); sp.renderOrder = 2; scene.add(sp);
    animated.mist.push({ sp, s, y, ph: r2() * 6.28, sp0: 0.3 + r2() * 0.4 });
  };
  // cachoeira inclinada que acompanha um paredão (topo recuado para dentro); normal virada para (dx, dz)
  const fallAt = (x, z, yTop, yBot, dx, dz, w, lean, op = 0.8, color = 0xffffff) => {
    const h = yTop - yBot, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, th = Math.atan2(lean, h);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, Math.hypot(h, lean), 1, 8), fallMaterial(streak, op, color));
    f.rotation.order = 'YXZ'; f.rotation.set(-th, Math.atan2(ux, uz), 0);
    f.position.set(x + ux * lean * 0.5, (yTop + yBot) / 2, z + uz * lean * 0.5); scene.add(f); animated.falls.push(f);
    mistAt(x + ux * (lean + 1.5), yBot + 1.5, z + uz * (lean + 1.5), 10 + w * 1.6, 0.6);
    return f;
  };
  const mesaTops = [];
  {
    const v = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), M.rock); v.rotation.x = -Math.PI / 2; v.position.y = -46; scene.add(v);
    const lake = new THREE.Mesh(new THREE.CircleGeometry(900, 72), makeWater(0x125d6a, 0.9, 0.22)); lake.rotation.x = -Math.PI / 2; lake.position.y = VALLEY_WATER; lake.renderOrder = 1; scene.add(lake);
    const isl = [];
    for (let i = 0; i < 30; i++) {
      const a = r() * Math.PI * 2, R = 175 + r() * 110, x = Math.sin(a) * R, z = Math.cos(a) * R;
      if (occupied(x, z, 25)) continue;
      isl.push(mesa(x, z, -8 - r() * 22, 10 + r() * 14, 9 + r() * 12, r));
    }
    if (isl.length) addS('rock', G.merge(isl));
    // cachoeiras nas bordas das ilhas mais altas, viradas para o platô
    let nf = 0;
    for (const m of mesaTops) {
      if (nf >= 9 || m.y < -30) continue;
      const d = Math.hypot(m.x, m.z), wx = -m.x / d, wz = -m.z / d;
      const ca = Math.cos(m.rot), sa = Math.sin(m.rot), lx = wx * ca - wz * sa, lz = wx * sa + wz * ca;
      const rr = 1 / Math.sqrt(lx * lx / (m.r * m.r) + lz * lz / (m.r * m.r * m.sq * m.sq));
      const h = m.y - VALLEY_WATER;
      fallAt(m.x + wx * (rr + m.r * 0.08), m.z + wz * (rr + m.r * 0.08), m.y + 0.2, VALLEY_WATER, wx, wz, 3 + r2() * 2.5, m.r * 0.5 + h * 0.06, 0.78, 0xe8fbff);
      nf++;
    }
    // drenos do platô: bocas de metal na borda despejam no lago
    for (const a of FALL_ANGLES) {
      const fx = Math.sin(a), fz = Math.cos(a);
      if (occupied(fx * 92, fz * 92, 10)) continue;
      obox(fx * (PLATEAU_R + 0.6), -1.6, fz * (PLATEAU_R + 0.6), 3.4, 1.1, 1.6, a, 0, 'darkMetal', null);
      obox(fx * (PLATEAU_R + 2.25), -1.6, fz * (PLATEAU_R + 2.25), 3.6, 0.12, 0.08, a, 0, 'red', null);
      obox(fx * (PLATEAU_R + 1.9), -2.55, fz * (PLATEAU_R + 1.9), 2.6, 0.12, 0.45, a, 0, 'hazard', null);
      fallAt(fx * (PLATEAU_R + 2.3), fz * (PLATEAU_R + 2.3), -2.6, VALLEY_WATER, fx, fz, 5, 6.4, 0.85, 0xe8fbff);
    }
    // névoa baixa sobre o lago
    for (let i = 0; i < 26; i++) { const a = r2() * Math.PI * 2, R = 110 + r2() * 230; mistAt(Math.sin(a) * R, VALLEY_WATER + 4 + r2() * 5, Math.cos(a) * R, 60 + r2() * 50, 0.32); }
  }

  // ---- portões: aventais, pilares com luz vermelha e lacre de energia (modo boss) ----
  const sealMat = new THREE.MeshBasicMaterial({ color: 0xff2a14, map: streak, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  for (const Gt of GATES) {
    const [fx, fz] = fwd(Gt.a), [sx, sz] = side(Gt.a);
    // avental do portão: cobre as lascas entre as faixas do chão do platô e a rampa
    obox(fx * 80, -1, fz * 80, 6, 1, 4.5, Gt.a, 0, 'plaza', 'metal');
    for (const s of [-1, 1]) {
      const px = fx * 80 + sx * s * (GATE_HALF + 0.6), pz = fz * 80 + sz * s * (GATE_HALF + 0.6);
      obox(px, 3.5, pz, 0.7, 3.5, 0.9, Gt.a, 0, 'darkMetal', 'metal');
      obox(px - sx * s * 0.72, 3.5, pz - sz * s * 0.72, 0.06, 3.1, 0.25, Gt.a, 0, 'red', null);
    }
    obox(fx * 80, 7.4, fz * 80, GATE_HALF + 1.4, 0.45, 0.9, Gt.a, 0, 'darkMetal', null);
    obox(fx * 80 - fx * 0.95, 7.4, fz * 80 - fz * 0.95, GATE_HALF, 0.08, 0.06, Gt.a, 0, 'red', null);
    const seal = new THREE.Mesh(new THREE.PlaneGeometry(GATE_HALF * 2 + 1, 7), sealMat);
    seal.position.set(fx * 81, 3.5, fz * 81); seal.rotation.y = Gt.a; seal.visible = false; scene.add(seal);
    animated.seals.push({ mesh: seal, col: null, pos: new V3(fx * 81, 4, fz * 81), q: new Q().setFromAxisAngle(new V3(0, 1, 0), Gt.a) });
  }

  // ---- rampas com corrimão (visual baixo, colisão alta) ----
  for (const R of RAMPS) {
    const th = Math.atan2(R.y0 - R.y1, R.len), L = Math.hypot(R.len, R.y0 - R.y1), T = 0.6;
    const q = qYX(R.a, th);
    const n = new V3(0, 1, 0).applyQuaternion(q);
    const [fx, fz] = fwd(R.a), [sx, sz] = side(R.a);
    const mx = R.x + fx * R.len / 2, mz = R.z + fz * R.len / 2, my = (R.y0 + R.y1) / 2;
    obox(mx - n.x * T / 2, my - n.y * T / 2, mz - n.z * T / 2, R.w / 2, T / 2, L / 2, R.a, th, 'plaza', 'metal');
    // faixas amarelas nas bordas
    for (const s of [-1, 1]) {
      const ex = mx + sx * s * (R.w / 2 - 0.25), ez = mz + sz * s * (R.w / 2 - 0.25);
      obox(ex + n.x * 0.01, my + n.y * 0.01, ez + n.z * 0.01, 0.18, 0.02, L / 2, R.a, th, 'hazard', null);
      // corrimão: mureta de 1 m e guarda invisível até 4 m (GUARD: não bloqueia mira nem visão)
      const rx = mx + sx * s * (R.w / 2 + 0.35), rz = mz + sz * s * (R.w / 2 + 0.35);
      obox(rx + n.x * 0.5, my + n.y * 0.5, rz + n.z * 0.5, 0.35, 0.5, L / 2, R.a, th, 'darkMetal', null);
      obox(rx + n.x * 1.02, my + n.y * 1.02, rz + n.z * 1.02, 0.08, 0.04, L / 2, R.a, th, 'red', null);
      railCol(rx, my, rz, n, L / 2 + 0.3, R.a, th);
    }
    // sustentação: rocha embaixo das rampas do platô (a rampa da rota inferior encosta no cânion)
    if (!R.lower) { const g = mesa(mx, mz, my - 2.2, R.w * 0.55, R.len * 0.45, r); addS('rock', g); }
  }

  // ---- chão das zonas (lajes grossas) e mesas de rocha sob as bordas ----
  for (const Z of ZONES) {
    const [cx, cz] = zc(Z);
    if (Z.id === 'terraco') obox(cx, -11.5, cz, Z.hw, 8.5, Z.hl, Z.a, 0, Z.floor, Z.phys);       // massa do terraço (parede sul do cânion)
    else if (Z.id === 'canion') obox(cx, Z.y - 2, cz, Z.hw, 2, Z.hl, Z.a, 0, Z.floor, Z.phys);
    else if (Z.id === 'ponte') obox(cx, Z.y - 0.6, cz, Z.hw, 0.6, Z.hl, Z.a, 0, Z.floor, Z.phys);
    else obox(cx, Z.y - 3, cz, Z.hw, 3, Z.hl, Z.a, 0, Z.floor, Z.phys);
    if (Z.id === 'ponte' || Z.id === 'canion') continue;
    const rocks = [];
    for (const [sd, v] of [['in', -1], ['out', 1], ['l', -1], ['r', 1]]) {
      const lat = sd === 'in' || sd === 'out', along = lat ? Z.hw : Z.hl;
      for (let u = -along; u <= along + 0.01; u += 13) {
        const [x, z] = lat ? Lp(Z, u * 0.95, v * Z.hl * 0.95) : Lp(Z, v * Z.hw * 0.95, u * 0.95);
        if (Math.hypot(x, z) < PLATEAU_R + 6) continue;
        rocks.push(mesa(x, z, Z.y - (Z.id === 'terraco' ? 17 : 6), 6 + r() * 5, 6 + r() * 5, r));
      }
    }
    addS('rock', G.merge(rocks));
  }
  // parapeitos: mureta (visual e física) + guarda invisível até 4 m (GUARD); aberturas em coordenadas locais [lado, de, até]
  const parapet = (Z, open = []) => {
    const sides = [['in', -Z.hl], ['out', Z.hl], ['l', -Z.hw], ['r', Z.hw]];
    for (const [sd, v] of sides) {
      const along = sd === 'in' || sd === 'out' ? Z.hw : Z.hl;
      const cuts = open.filter((o) => o[0] === sd).map((o) => [o[1], o[2]]).sort((a, b) => a[0] - b[0]);
      if (cuts.some((c) => c[0] <= -along && c[1] >= along)) continue;
      let s0 = -along; const segs = [];
      for (const [c0, c1] of cuts) { if (c0 > s0) segs.push([s0, c0]); s0 = Math.max(s0, c1); }
      if (s0 < along) segs.push([s0, along]);
      for (const [a0, a1] of segs) {
        const m = (a0 + a1) / 2, h = (a1 - a0) / 2; if (h < 0.2) continue;
        let lx, lz, hx, hz;
        if (sd === 'in' || sd === 'out') { lx = m; lz = v; hx = h; hz = 0.4; } else { lx = v; lz = m; hx = 0.4; hz = h; }
        const [x, z] = Lp(Z, lx, lz);
        obox(x, Z.y + 0.55, z, hx, 0.55, hz, Z.a, 0, 'block', null);
        obox(x, Z.y + 1.12, z, sd === 'in' || sd === 'out' ? hx : 0.1, 0.03, sd === 'in' || sd === 'out' ? 0.1 : hz, Z.a, 0, 'red', null);
        obox(x, Z.y + 0.55, z, hx, 0.55, hz, Z.a, 0, null, Z.phys);                 // mureta física
        obox(x, Z.y + 2.55, z, hx, 1.45, hz, Z.a, 0, null, Z.phys, GUARD);         // guarda invisível até 4 m
      }
    }
  };
  const W = 5.6;   // meia abertura para uma rampa de 10 m
  parapet(ZB.ruinas, [['in', -W, W], ['r', -8 - 4.6, -8 + 4.6]]);   // lado sul: saída para a passarela oeste (x = −126)
  parapet(ZB.manutencao, [['in', -W, W]]);
  parapet(ZB.nucleo, [['in', -W, W]]);
  parapet(ZB.resfriamento, [['in', -W, W]]);
  parapet(ZB.ponte, [['in', -9, 9], ['out', -9, 9]]);
  parapet(ZB.terraco, [['in', -W, W], ['in', 45 - 5.1, 45 + 5.1], ['l', -4.6, 4.6]]);   // lado oeste: chegada da passarela
  // cânion: paredes laterais, parede norte (sob o platô) e cantos sul fora do terraço
  {
    const C = ZB.canion;
    for (const s of [-1, 1]) {
      obox(s * (C.hw + 1), -8, 110, 1, 8, C.hl, 0, 0, null, 'stone');
      obox(s * 67.5, -9.5, 151, 7.5, 6.5, 1, 0, 0, null, 'stone');
    }
    obox(0, -9, 70.5, C.hw, 7, 0.5, 0, 0, null, 'stone');
    const cr = [];
    for (let z = 74; z <= 148; z += 9) for (const s of [-1, 1]) cr.push(crag(s * (C.hw + 4 + r() * 3), -16 + 9 + r() * 6, z, 6 + r() * 3, 12 + r() * 6, 7 + r() * 3, r));
    for (let x = -72; x <= 72; x += 12) if (Math.abs(x) > 62) cr.push(crag(x, -6, 154, 7, 10, 5, r));
    // pedras no leito do rio
    for (let i = 0; i < 9; i++) { const x = -60 + r() * 120, z = 96 + r() * 46; if (Math.abs(x) < 8 || Math.abs(x - 45) < 7) continue; cr.push(crag(x, -16, z, 1.5 + r() * 2, 1.2 + r() * 1.6, 1.5 + r() * 2, r)); if (world) world.addCyl(new V3(x, -15, z), 1.4, 2, { material: 'stone' }); }
    addS('rock', G.merge(cr));
    // rio
    const river = new THREE.Mesh(new THREE.PlaneGeometry(C.hw * 2, 16), waterMat); river.rotation.x = -Math.PI / 2; river.position.set(0, -15.25, 120); scene.add(river);
    if (world) world.addWater(new V3(0, -15.8, 120), new V3(C.hw, 0.6, 8), -15.25);
    // cachoeiras do penhasco do platô para o cânion
    for (const x of [-28, 26]) {
      const z = Math.sqrt(PLATEAU_R * PLATEAU_R - x * x) + 0.4;
      const f = new THREE.Mesh(new THREE.PlaneGeometry(6, 16.4, 1, 6), fallMaterial(streak, 0.8)); f.position.set(x, -7.9, z); f.rotation.y = x < 0 ? 0.3 : -0.3; scene.add(f); animated.falls.push(f);
    }
  }

  // ---- PASSARELA OESTE: tabuleiro metálico sobre pilares, corrimão com aberturas, pórticos e postes ----
  for (const L of LINKS) {
    const th = Math.atan2(L.y0 - L.y1, L.len), Ln = Math.hypot(L.len, L.y0 - L.y1), T = 0.6;
    const q = qYX(L.a, th), n = new V3(0, 1, 0).applyQuaternion(q);
    const [fx, fz] = fwd(L.a), [sx, sz] = side(L.a);
    const at = (u) => [L.x + fx * u, L.y0 + (L.y1 - L.y0) * u / L.len, L.z + fz * u];   // ponto no eixo, a u metros do início
    const [mx, my, mz] = at(L.len / 2);
    obox(mx - n.x * T / 2, my - n.y * T / 2, mz - n.z * T / 2, L.w / 2, T / 2, Ln / 2, L.a, th, 'plaza', 'metal');
    // corrimão por lado, recortado nas aberturas
    for (const s of [-1, 1]) {
      const cuts = L.cut.filter((c) => c[0] === s).map((c) => [c[1], c[2]]);
      let u0 = 0; const segs = [];
      for (const [c0, c1] of cuts.sort((p, q) => p[0] - q[0])) { if (c0 > u0) segs.push([u0, c0]); u0 = Math.max(u0, c1); }
      if (u0 < L.len) segs.push([u0, L.len]);
      for (const [a0, a1] of segs) {
        const [cx, cy, cz] = at((a0 + a1) / 2), hl = (a1 - a0) / 2 / Math.cos(th);
        const ex = cx + sx * s * (L.w / 2 - 0.25), ez = cz + sz * s * (L.w / 2 - 0.25);
        obox(ex + n.x * 0.01, cy + n.y * 0.01, ez + n.z * 0.01, 0.18, 0.02, hl, L.a, th, 'hazard', null);
        const rx = cx + sx * s * (L.w / 2 + 0.35), rz = cz + sz * s * (L.w / 2 + 0.35);
        obox(rx + n.x * 0.5, cy + n.y * 0.5, rz + n.z * 0.5, 0.35, 0.5, hl, L.a, th, 'darkMetal', null);
        obox(rx + n.x * 1.02, cy + n.y * 1.02, rz + n.z * 1.02, 0.08, 0.04, hl, L.a, th, 'red', null);
        railCol(rx, cy, rz, n, hl + 0.3, L.a, th);
      }
    }
    // mureta no início (canto da curva)
    if (L.cap) { const [cx, cy, cz] = at(-0.35); obox(cx, cy + 0.5, cz, L.w / 2 + 0.7, 0.5, 0.35, L.a, 0, 'darkMetal', null); obox(cx, cy + 1.02, cz, L.w / 2 + 0.7, 0.04, 0.08, L.a, 0, 'red', null); obox(cx, cy + 0.5, cz, L.w / 2 + 0.7, 0.5, 0.35, L.a, 0, null, 'metal'); obox(cx, cy + 2.5, cz, L.w / 2 + 0.7, 1.5, 0.35, L.a, 0, null, 'metal', GUARD); }
    // pilares até o vale, com faixa vermelha e travessa sob o tabuleiro
    for (let u = 12; u < L.len - 4; u += 22) {
      const [cx, cy, cz] = at(u);
      for (const s of [-1, 1]) {
        const px = cx + sx * s * 2.9, pz = cz + sz * s * 2.9, h = cy - 0.6 + 46;
        addS('darkMetal', G.place(G.box(1.5, h, 1.5), [px, cy - 0.6 - h / 2, pz], [0, L.a, 0]));
        addS('red', G.place(G.box(0.08, h * 0.8, 0.3), [px + sx * s * 0.78, cy - 0.6 - h * 0.45, pz + sz * s * 0.78], [0, L.a, 0]));
      }
      addS('block', G.place(G.box(L.w + 0.6, 0.9, 1.4), [cx, cy - 1.1, cz], [0, L.a, 0]));
    }
    // postes de luz laranja alternados e setas da rota no tabuleiro
    for (let u = 6, k = 0; u < L.len - 2; u += 16, k++) {
      const s = k % 2 ? 1 : -1, [cx, cy, cz] = at(u), px = cx + sx * s * (L.w / 2 + 0.35), pz = cz + sz * s * (L.w / 2 + 0.35);
      obox(px, cy + 2.6, pz, 0.12, 1.6, 0.12, L.a, 0, 'darkMetal', null); obox(px - sx * s * 0.4, cy + 4.25, pz - sz * s * 0.4, 0.5, 0.1, 0.22, L.a + Math.PI / 2, 0, 'orange', null);
    }
    for (let u = 4; u < L.len - 2; u += 7) { const [cx, cy, cz] = at(u); obox(cx, cy + 0.012, cz, 0.15, 0.01, 1.1, L.a, th, 'hazard', null); }
  }
  // pórticos nas duas pontas da passarela (saída das ruínas e chegada ao terraço)
  for (const [x, z, a] of [[-126, 40.6, 0], [-60.6, 176, Math.PI / 2]]) {
    const [sx, sz] = side(a), y = x < -100 ? -5 : -3;
    for (const s of [-1, 1]) { obox(x + sx * s * 5, y + 3.5, z + sz * s * 5, 0.6, 3.5, 0.6, a, 0, 'darkMetal', 'metal'); obox(x + sx * s * 4.35, y + 3.5, z + sz * s * 4.35, 0.05, 3.1, 0.25, a, 0, 'red', null); }
    obox(x, y + 7.2, z, 5.6, 0.4, 0.7, a, 0, 'darkMetal', null); obox(x, y + 6.75, z, 4.4, 0.06, 0.05, a, 0, 'red', null);
  }

  // ---- PASSAGEM ELEVADA: ponte com arcos, pórticos vermelhos e luzes nos guarda-corpos ----
  {
    const Z = ZB.ponte;
    for (const z of [108, 125, 142]) {
      for (const s of [-1, 1]) {
        const g = G.place(G.box(1.8, 13, 1.8), [s * 3.6, -10.1, z]); addS('darkMetal', g);
        if (world) world.addBox(new V3(s * 3.6, -10, z), new V3(0.9, 6.5, 0.9), { material: 'metal' });
        addS('red', G.place(G.box(0.08, 11, 0.3), [s * 4.52, -10, z]));
      }
      // arco sob o tabuleiro
      const seg = [];
      for (let i = 0; i < 9; i++) { const t0 = Math.PI * i / 9, t1 = Math.PI * (i + 1) / 9, tm = (t0 + t1) / 2; seg.push(G.place(G.box(0.9, 0.9, 2.2), [Math.cos(tm) * 3.6, -3.6 - Math.sin(tm) * 2.4, z], [0, 0, tm - Math.PI / 2])); }
      addS('block', G.merge(seg));
    }
    // pórticos nas duas cabeceiras
    for (const z of [100.5, 149.5]) {
      for (const s of [-1, 1]) { obox(s * 6.2, Z.y + 3.5, z, 0.6, 3.5, 0.6, 0, 0, 'darkMetal', 'metal'); obox(s * 5.55, Z.y + 3.5, z, 0.05, 3.1, 0.25, 0, 0, 'red', null); }
      obox(0, Z.y + 7.2, z, 6.8, 0.4, 0.7, 0, 0, 'darkMetal', null); obox(0, Z.y + 6.75, z, 5.6, 0.06, 0.05, 0, 0, 'red', null);
    }
    // marcação central do tabuleiro (setas da rota principal)
    for (let z = 104; z < 148; z += 6) addS('hazard', G.place(G.box(0.3, 0.02, 2.4), [0, Z.y + 0.01, z]));
  }

  // ---- terraço sul: duas arenas abertas (círculos de combate), ruínas e cristais ----
  {
    const Z = ZB.terraco;
    for (const x of [-30, 30]) combatPad(x, Z.y, 178, 10);
    ruinArch(-52, 162, Z.y, 7, 6, 0.4); ruinWall(52, 190, Z.y, 12, 4.5, -0.3); ruinWall(-8, 196, Z.y, 14, 3.2, 0);
    ruinPillar(10, 160, Z.y, 6, 1.1); ruinPillar(-14, 166, Z.y, 4.2, 1, true);
    for (const [x, z] of [[-56, 196], [56, 160], [0, 200]]) crystals(x, Z.y, z, 1.4);
  }

  // ---- RUÍNAS MECÂNICAS (oeste) ----
  {
    const Z = ZB.ruinas, y = Z.y;
    const P = (lx, lz) => Lp(Z, lx, lz);
    { const [x, z] = P(0, 4); combatPad(x, y, z, 9); }
    { const [x, z] = P(-22, -12); ruinArch(x, z, y, 7, 6.5, Z.a); }
    { const [x, z] = P(22, -10); ruinArch(x, z, y, 6, 5.5, Z.a + 0.2); }
    for (const [lx, lz, len, h, rot] of [[-30, 14, 14, 5, 0.3], [28, 18, 12, 4, -0.4], [0, 25, 18, 6, 0], [-12, -22, 10, 3, 1.2], [34, -20, 9, 3.5, 1.4]]) { const [x, z] = P(lx, lz); ruinWall(x, z, y, len, h, Z.a + rot); }
    for (const [lx, lz, h, br] of [[-14, 10, 7, false], [14, 12, 5, true], [-34, -4, 6, false], [33, 2, 8, false], [8, -24, 4, true]]) { const [x, z] = P(lx, lz); ruinPillar(x, z, y, h, 1.1, br); }
    // engrenagem gigante caída (identidade "mecânica" do setor)
    { const [x, z] = P(-26, 20); gear(x, y + 0.6, z, 4.2, Z.a + 0.5); }
    for (const [lx, lz] of [[-36, 24], [36, -26], [18, 26]]) { const [x, z] = P(lx, lz); crystals(x, y, z, 1.2); }
  }

  // ---- SETOR DE MANUTENÇÃO (leste): hangares com portas iluminadas, dutos, caixas ----
  {
    const Z = ZB.manutencao, y = Z.y;
    const P = (lx, lz) => Lp(Z, lx, lz);
    for (const lx of [-16, 16]) {
      const [x, z] = P(lx, 16);
      // corpo do hangar (com colisão) e telhado
      obox(x, y + 5, z, 9, 5, 7, Z.a, 0, 'block', 'metal');
      obox(x, y + 10.5, z, 9.6, 0.5, 7.6, Z.a, 0, 'darkMetal', null);
      // porta voltada para a entrada (−z local): recesso escuro, moldura e faixa de luz amarela
      const [dx, dz] = P(lx, 16 - 7.05);
      obox(dx, y + 3.2, dz, 5, 3.2, 0.1, Z.a, 0, 'darkMetal', null);
      obox(dx, y + 6.55, dz, 5.4, 0.18, 0.16, Z.a, 0, 'orange', null);
      for (const s of [-1, 1]) { const [px, pz] = P(lx + s * 5.25, 16 - 7.1); obox(px, y + 3.2, pz, 0.18, 3.2, 0.16, Z.a, 0, 'orange', null); }
      for (let i = -4; i <= 4; i++) { const [hx, hz] = P(lx + i * 1.1, 16 - 8.4); obox(hx, y + 0.02, hz, 0.4, 0.02, 1.1, Z.a + 0.6, 0, 'hazard', null); }
      // dutos na fachada
      for (const hy of [7.4, 8.4]) { const [px, pz] = P(lx, 16 - 7.4); const g = G.place(G.cyl(0.32, 0.32, 17, 10), [px, y + hy, pz], [0, Z.a, Math.PI / 2]); addS('metal', g); }
    }
    // caixas de peças e postes de luz
    for (const [lx, lz, s] of [[-4, 2, 1], [-2.6, 2.2, 0.8], [4, -6, 1.2], [26, -12, 1], [27.4, -12.3, 0.9], [-28, -10, 1.1]]) { const [x, z] = P(lx, lz); obox(x, y + s / 2, z, s / 2, s / 2, s / 2, Z.a + lx, 0, 'wood', 'wood'); }
    for (const [lx, lz] of [[-30, -24], [30, -24], [-30, 2], [30, 2]]) { const [x, z] = P(lx, lz); obox(x, y + 3, z, 0.18, 3, 0.18, Z.a, 0, 'darkMetal', 'metal'); obox(x, y + 6.1, z, 0.6, 0.15, 0.3, Z.a, 0, 'orange', null); }
    // estação de reparo secundária (visual) no centro
    { const [x, z] = P(0, -8); obox(x, y + 0.1, z, 2.5, 0.1, 2.5, Z.a, 0, 'darkMetal', 'metal'); for (const s of [-1, 1]) { const [px, pz] = P(s * 2.2, -10.2); obox(px, y + 2.1, pz, 0.2, 2.1, 0.2, Z.a, 0, 'metal', 'metal'); } const [tx, tz] = P(0, -10.2); obox(tx, y + 4.3, tz, 2.4, 0.15, 0.25, Z.a, 0, 'metal', null); obox(tx, y + 4.12, tz, 2.1, 0.04, 0.1, Z.a, 0, 'cyan', null); }
  }

  // ---- NÚCLEO DE ENERGIA (nordeste): torre do reator com núcleo vermelho pulsante e dutos em arco ----
  {
    const Z = ZB.nucleo, y = Z.y;
    const [x, z] = Lp(Z, 0, 8);
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x200000, emissive: 0xff2a10, emissiveIntensity: 3, toneMapped: true });
    animated.core = { mat: coreMat, base: 3, amp: 1.4, hz: 0.9 }; animated.pulse.push(animated.core);
    addS('darkMetal', G.place(G.cyl(8, 9, 1.6, 24), [x, y + 0.8, z]));
    if (world) world.addCyl(new V3(x, y + 0.8, z), 9, 1.6, { material: 'metal' });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; addS('darkMetal', G.place(G.box(0.9, 18, 0.9), [x + Math.sin(a) * 4.3, y + 10.6, z + Math.cos(a) * 4.3], [0, a, 0])); }
    for (let k = 0; k < 5; k++) addS('red', G.place(G.torus(4.45, 0.16, 32, 6), [x, y + 4 + k * 3.6, z], [Math.PI / 2, 0, 0]));
    const core = new THREE.Mesh(G.cyl(2.3, 2.3, 16, 20), coreMat); core.position.set(x, y + 10, z); scene.add(core);
    addS('darkMetal', G.place(G.cyl(5.4, 5.4, 1.6, 20), [x, y + 20.4, z])); addS('darkMetal', G.place(G.cone(3.6, 4, 12), [x, y + 23.2, z]));
    if (world) world.addCyl(new V3(x, y + 11, z), 4.9, 20, { material: 'metal' });
    // feixe de energia para o céu
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 70, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3018, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    beam.position.set(x, y + 60, z); scene.add(beam); animated.pulse.push({ mat: beam.material, op: 0.22, amp: 0.1, hz: 0.9 });
    const L = new THREE.PointLight(0xff3a20, 40, 45, 1.6); L.position.set(x, y + 10, z); scene.add(L); animated.pulse.push({ light: L, I: 40, amp: 14, hz: 0.9 });
    // dutos em arco ligando o reator aos transformadores
    for (const s of [-1, 1]) {
      const [tx, tz] = Lp(Z, s * 18, 2);
      const mx = (x + tx) / 2, mz = (z + tz) / 2, span = Math.hypot(tx - x, tz - z) / 2, yaw = Math.atan2(tx - x, tz - z);
      addS('darkMetal', G.place(G.torus(span, 0.75, 24, 8, Math.PI), [mx, y + 1.6, mz], [0, yaw - Math.PI / 2, 0]));
      addS('red', G.place(G.torus(span, 0.3, 24, 6, Math.PI), [mx, y + 1.6, mz], [0, yaw - Math.PI / 2, 0]));
      obox(tx, y + 2.2, tz, 2.2, 2.2, 2.2, Z.a, 0, 'darkMetal', 'metal');
      obox(tx, y + 2.2, tz, 2.25, 0.12, 2.25, Z.a, 0, 'red', null);
    }
    for (const [lx, lz] of [[-22, -16], [22, -18], [0, 20]]) { const [cx2, cz2] = Lp(Z, lx, lz); crystals(cx2, y, cz2, 1.3); }
  }

  // ---- ZONA DE RESFRIAMENTO (noroeste): torres com ventoinhas giratórias, canal e cachoeiras azuis ----
  {
    const Z = ZB.resfriamento, y = Z.y;
    const fanMat = M.metal;
    for (const [lx, lz] of [[-14, 6], [0, 13], [14, 6]]) {
      const [x, z] = Lp(Z, lx, lz);
      addS('darkMetal', G.place(G.cyl(4.6, 5.1, 5.4, 24), [x, y + 2.7, z]));
      addS('metal', G.place(G.torus(4.7, 0.35, 32, 6), [x, y + 5.45, z], [Math.PI / 2, 0, 0]));
      addS('cyan', G.place(G.torus(4.25, 0.12, 32, 4), [x, y + 5.5, z], [Math.PI / 2, 0, 0]));
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; addS('cyan', G.place(G.box(0.1, 3.6, 0.5), [x + Math.sin(a) * 4.95, y + 2.6, z + Math.cos(a) * 4.95], [0, a, 0])); }
      if (world) world.addCyl(new V3(x, y + 2.7, z), 5.1, 5.4, { material: 'metal' });
      const fan = new THREE.Group(); fan.position.set(x, y + 5.3, z); scene.add(fan);
      const hub = new THREE.Mesh(G.cyl(0.8, 0.8, 0.5, 12), M.darkMetal); fan.add(hub);
      for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(G.box(3.7, 0.1, 1.1), fanMat); b.position.set(Math.cos(i / 5 * Math.PI * 2) * 2.1, 0, Math.sin(i / 5 * Math.PI * 2) * 2.1); b.rotation.y = -i / 5 * Math.PI * 2; b.rotation.x = 0.35; fan.add(b); }
      fan.userData.spd = 2.6; fan.userData.want = 2.6; animated.fans.push(fan);
    }
    // canal de água fria até a borda externa, de onde caem as cachoeiras azuis
    { const [x, z] = Lp(Z, 0, 13 + 11); const ch = new THREE.Mesh(new THREE.PlaneGeometry(6, 20), waterMat); ch.rotation.order = 'YXZ'; ch.rotation.set(-Math.PI / 2, Z.a, 0); ch.position.set(x, y + 0.06, z); scene.add(ch); }
    for (const lx of [-9, 0, 9]) {
      const [x, z] = Lp(Z, lx, Z.hl + 0.6);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 40, 1, 8), fallMaterial(streak, 0.85, 0x9fe8ff)); f.position.set(x, y - 20, z); f.rotation.y = Z.a; scene.add(f); animated.falls.push(f);
    }
    for (const [lx, lz] of [[-22, -14], [22, -14]]) { const [x, z] = Lp(Z, lx, lz); const g = G.place(G.cyl(0.45, 0.45, 20, 10), [x, y + 0.8, z], [Math.PI / 2, Z.a, 0]); addS('cyan', g); }
  }

  // ---------- auxiliares (com altura de base) ----------
  // (as formas antigas gastavam um sorteio por vértice; o mesmo número de sorteios é consumido para que
  //  o resto do mapa — pedras com colisor, cristais, destroços — continue nas mesmas posições)
  function burn(rr, n) { const v = rr(); for (let i = 1; i < n; i++) rr(); return v; }
  function mesa(x, z, yTop, sx, sz, rr) {
    const seed = Math.floor(burn(rr, 540) * 1e6), rot = rr() * 3;
    const R = Math.max(sx, sz), H = yTop + 46;
    const o = { x, z, y0: -46, R, H, top: 0.62 + (seed % 17) / 100, bands: 3 + seed % 3, segs: 15, squash: Math.min(sx, sz) / R, rot, skirt: 4, seed };
    mesaTops.push({ x, z, y: yTop, r: R * o.top * 0.92, sq: o.squash, rot });
    return rockForm(o);
  }
  function crag(x, y, z, sx, sy, sz, rr) {
    const seed = Math.floor(burn(rr, 240) * 1e6), rot = rr() * 3;
    const R = Math.max(sx, sz);
    return rockForm({ x, z, y0: y - sy, R, H: sy * 1.9, top: 0.45 + (seed % 23) / 100, bands: 2 + seed % 3, segs: 10, peak: seed % 3 === 0 ? 0.15 : 0, squash: Math.min(sx, sz) / R, rot, skirt: 1.5, rough: 0.2, seed });
  }
  function combatPad(x, y, z, R) {
    const disc = new THREE.CircleGeometry(R, 48); disc.rotateX(-Math.PI / 2); disc.translate(x, y + 0.03, z); addS('plaza', G.clean(disc));
    const dash = [];
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; dash.push(G.place(G.box(R * 0.17, 0.02, 0.35), [x + Math.sin(a) * (R - 0.6), y + 0.05, z + Math.cos(a) * (R - 0.6)], [0, a + Math.PI / 2, 0])); }
    addS('hazard', G.merge(dash));
    const ring = new THREE.RingGeometry(R * 0.28, R * 0.31, 6); ring.rotateX(-Math.PI / 2); ring.translate(x, y + 0.05, z); addS('red', G.clean(ring));
  }
  function crystals(x, y, z, s) {
    const g = [];
    for (let i = 0; i < 5; i++) { const h = (1.4 + r() * 2.2) * s, a = r() * Math.PI * 2, d = r() * 0.9 * s; g.push(G.place(G.clean(new THREE.OctahedronGeometry(1, 0)), [x + Math.sin(a) * d, y + h * 0.45, z + Math.cos(a) * d], [(r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.6], [0.35 * s, h, 0.35 * s])); }
    addS('red', G.merge(g));
    if (world) world.addCyl(new V3(x, y + 1.2 * s, z), 0.9 * s, 2.4 * s, { material: 'stone' });
  }
  function ruinWall(cx, cz, y0, len, height, ry) {
    const bh = 0.9, bw = 1.6, rows = Math.max(1, Math.round(height / bh)), c = Math.cos(ry), s = Math.sin(ry); let maxH = 0;
    for (let row = 0; row < rows; row++) {
      const n = Math.ceil(len / bw), off = row % 2 ? bw / 2 : 0;
      for (let k = 0; k < n; k++) {
        const u = -len / 2 + off + k * bw + bw / 2; if (u > len / 2) continue;
        const top = row / rows; if (top > 0.4 && r() < 0.45 * top) continue;
        const w = bw * (0.94 - r() * 0.06), h = bh * (0.92 + r() * 0.08), d = 1.1 + r() * 0.15;
        const yy = row * bh + h / 2;
        addS('block', G.place(G.box(w, h, d), [cx + c * u, y0 + yy, cz - s * u], [r() * 0.03, ry + (r() - 0.5) * 0.05, r() * 0.03]));
        maxH = Math.max(maxH, yy + h / 2);
      }
    }
    if (world) world.addBox(new V3(cx, y0 + maxH / 2, cz), new V3(len / 2, maxH / 2, 0.6), { quat: new Q().setFromAxisAngle(new V3(0, 1, 0), ry), material: 'stone' });
  }
  function ruinPillar(x, z, y0, h, rad = 1.1, broken = false) {
    addS('block', G.place(G.cyl(rad * 1.25, rad * 1.35, 0.6, 12), [x, y0 + 0.3, z]));
    const segs = Math.max(1, Math.round(h / 1.4));
    for (let i = 0; i < segs; i++) addS('block', G.place(G.cyl(rad, rad * 1.02, 1.36, 12), [x, y0 + 0.6 + i * 1.4 + 0.7, z], [0, r() * 2, (r() - 0.5) * 0.02]));
    const top = 0.6 + segs * 1.4;
    if (!broken) addS('block', G.place(G.box(rad * 2.6, 0.5, rad * 2.6), [x, y0 + top + 0.25, z]));
    if (world) world.addCyl(new V3(x, y0 + top / 2, z), rad * 1.05, top + (broken ? 0 : 0.5), { material: 'stone' });
    return top + (broken ? 0 : 0.5);
  }
  function ruinArch(cx, cz, y0, span, h, ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const top = ruinPillar(cx - c * span / 2, cz + s * span / 2, y0, h, 1.0);
    ruinPillar(cx + c * span / 2, cz - s * span / 2, y0, h, 1.0);
    const R = span / 2, n = 11;
    for (let i = 0; i < n; i++) {
      const am = Math.PI * (i + 0.5) / n, u = Math.cos(am) * R, yy = top + Math.sin(am) * R * 0.75;
      const g = G.place(G.box(R * Math.PI / n, 0.85, 1.6), [0, 0, 0], [0, 0, am - Math.PI / 2]);
      addS('block', G.place(g, [cx + c * u, y0 + yy, cz - s * u], [0, ry, 0]));
    }
  }
  function gear(x, y, z, R, ry) {
    const g = [G.place(G.cyl(R, R, 0.9, 32), [0, 0, 0], [Math.PI / 2, 0, 0]), G.place(G.cyl(R * 0.3, R * 0.3, 1.2, 16), [0, 0, 0], [Math.PI / 2, 0, 0])];
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.push(G.place(G.box(0.9, 0.9, 0.9), [Math.cos(a) * (R + 0.35), Math.sin(a) * (R + 0.35), 0], [0, 0, a])); }
    const m = G.merge(g); G.place(m, [x, y + R * 0.18, z], [Math.PI / 2 - 0.2, ry, 0]); addS('darkMetal', m);
    if (world) world.addCyl(new V3(x, y + 0.5, z), R * 0.95, 1.4, { material: 'metal' });
  }
  function fallMaterial(tex, op, color = 0xffffff) { return new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: true }); }

  // ---------- estado e atualização ----------
  let gatesOpen = true;
  const setGates = (open) => {
    gatesOpen = !!open;
    for (const s of animated.seals) {
      s.mesh.visible = !gatesOpen;
      if (!gatesOpen && !s.col && world) s.col = world.addBox(s.pos, new V3(GATE_HALF + 1.5, 4, 0.4), { quat: s.q, material: 'metal' });
      if (gatesOpen && s.col && world) { world.removeCollider(s.col); s.col = null; }
    }
  };
  const update = (dt, t) => {
    for (const f of animated.fans) { const u = f.userData; u.spd += (u.want - u.spd) * Math.min(1, dt * 0.8); f.rotation.y += dt * u.spd; }
    for (const p of animated.pulse) {
      const k = Math.sin(t * Math.PI * 2 * p.hz) * 0.5 + 0.5;
      if (p.light) p.light.intensity = p.I + p.amp * k;
      else if (p.op != null) p.mat.opacity = p.op + p.amp * k;
      else p.mat.emissiveIntensity = p.base + p.amp * k;
    }
    for (const m of animated.mist) { const k = Math.sin(t * m.sp0 + m.ph); m.sp.position.y = m.y + k * 0.6; m.sp.scale.set(m.s * (1 + k * 0.06), m.s * 0.55 * (1 - k * 0.04), 1); }
    for (const s of animated.seals) if (s.mesh.visible) s.mesh.material.opacity = 0.32 + Math.sin(t * 6) * 0.1;
  };
  // objetivos das zonas: torres de resfriamento desligadas/religadas e reator instável/estabilizado
  const setFan = (i, on) => { const f = animated.fans[i]; if (f) f.userData.want = on ? 2.6 : 0; };
  const setCoreStable = (on) => { const c = animated.core; if (!c) return; c.hz = on ? 0.9 : 2.8; c.amp = on ? 1.4 : 3.2; };
  return { update, setGates, setFan, setCoreStable, get gatesOpen() { return gatesOpen; }, zoneAt, falls: animated.falls, fans: animated.fans };
}
