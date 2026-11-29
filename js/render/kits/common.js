// OVERDRIVE — Biblioteca de peças genéricas (manual de modelagem modular, 44 carros das 17 fabricantes regulares).
// Cada função gera UMA peça num grupo próprio, posicionada pelas dimensões do carro (arcos, entre-eixos, cabine),
// para que carros semelhantes reaproveitem a mesma peça e qualquer uma possa ser refeita sem mexer nas outras.
// A lista de peças de cada carro vem de car.model.accessories (derivada das descrições do manual).
// Nunca usada por TEMPEST, DESORDEM, MINOGON ou CELESTE (esses têm kits próprios).
import * as THREE from 'three';

let M = null;
function mats(accent) {
  return {
    black: new THREE.MeshStandardMaterial({ color: 0x111214, metalness: 0.5, roughness: 0.45 }),
    carbon: new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.4, roughness: 0.3 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.9, roughness: 0.3 }),
    hole: new THREE.MeshStandardMaterial({ color: 0x050506, metalness: 0.1, roughness: 0.95 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x151515, metalness: 0, roughness: 0.95 }),
    accent: new THREE.MeshStandardMaterial({ color: new THREE.Color(accent || '#c9d0d8'), metalness: 0.6, roughness: 0.35 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xf4f6ff, emissive: 0xfff2d0, emissiveIntensity: 0.5, metalness: 0.2, roughness: 0.1 }),
  };
}
const frontZ = (K, x, y) => { const h = K.hit(new THREE.Vector3(x, y, K.L + 2), new THREE.Vector3(0, 0, -1)); return h ? h.point.z : K.L - 0.1; };
const rearZ = (K, x, y) => { const h = K.hit(new THREE.Vector3(x, y, -2), new THREE.Vector3(0, 0, 1)); return h ? h.point.z : 0.05; };
const dirGroup = (d) => { const g = new THREE.Group(); g.userData.dir = new THREE.Vector3(...d); return g; };

// bagageiro de teto (Ridge 4x4)
function roofRack(K) {
  const { body, m } = K, g = dirGroup([0, 1, 0]);
  const zA = m.cabin.roofRear + 0.12, zB = m.cabin.wsTop - 0.08, Tw = body.prof((zA + zB) / 2).Tw, y = (z) => body.topY(z, 0) + 0.06;
  for (const s of [1, -1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, zB - zA), M.black); r.position.set(s * Tw * 0.82, y((zA + zB) / 2), (zA + zB) / 2); g.add(r);
    for (const z of [zA + 0.05, zB - 0.05]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.05), M.black); f.position.set(s * Tw * 0.82, y(z) - 0.035, z); g.add(f); } }
  for (let q = 0; q < 5; q++) { const z = zA + 0.1 + (zB - zA - 0.2) * q / 4; const c = new THREE.Mesh(new THREE.BoxGeometry(Tw * 1.64, 0.018, 0.03), M.metal); c.position.set(0, y(z) + 0.015, z); g.add(c); }
  return g;
}
// faróis auxiliares (rally / rally-raid): quatro na frente, sobre o para-choque
function auxLights(K) {
  const { body, L } = K, g = dirGroup([0, 0.3, 1]);
  const y = K.car.dims.clearance + 0.42, Wf = body.prof(L - 0.15).W;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.3, 0.025, 0.025), M.black); bar.position.set(0, y - 0.07, frontZ(K, 0, y) + 0.06); g.add(bar);
  for (const x of [-0.45, -0.15, 0.15, 0.45].map((k) => k * Wf * 1.5)) {
    const z = frontZ(K, x, y) + 0.08;
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.07, 20), M.black); can.rotation.x = Math.PI / 2; can.position.set(x, y, z); g.add(can);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), M.lamp); lens.position.set(x, y, z + 0.036); g.add(lens);
  }
  return g;
}
// estepe preso à estrutura traseira (Canyon Raid)
function spareTire(K) {
  const g = dirGroup([0, 0, -1]), R = K.RR * 0.95, y = K.car.dims.clearance + 0.55, z = rearZ(K, 0, y) - 0.14;
  const t = new THREE.Mesh(new THREE.TorusGeometry(R * 0.78, R * 0.22, 12, 28), M.rubber); t.position.set(0, y, z); g.add(t);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.55, R * 0.55, 0.12, 20), M.metal); hub.rotation.x = Math.PI / 2; hub.position.set(0, y, z); g.add(hub);
  const br = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.12), M.black); br.position.set(0, y, z + 0.1); g.add(br);
  return g;
}
// canards nos cantos do para-choque (Scatto R, Crest Track, Iron XR)
function canards(K) {
  const { body, L } = K, g = dirGroup([0, 0, 0.6]);
  for (const s of [1, -1]) for (const [y, w] of [[0.32, 0.2], [0.42, 0.15]]) {
    const z = L - 0.22, x = body.sideX(z, y + K.car.dims.clearance - 0.1);
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.008, w * 0.45, w), M.carbon); c.position.set(s * (x - 0.01), y + K.car.dims.clearance - 0.1, z); c.rotation.x = -0.35; c.rotation.y = s * 0.4; g.add(c);
  }
  return g;
}
// saídas de ar no capô (capô ventilado)
function hoodVents(K) {
  const { body, m, L } = K, g = dirGroup([0, 0.6, 0]);
  const z0 = m.hoodRear + (L - m.hoodRear) * 0.35;
  for (const s of [1, -1]) {
    const x = 0.32, h = new THREE.Group(); const ya = body.topY(z0, x), yb = body.topY(z0 + 0.32, x);
    h.position.set(s * x, ya + 0.003, z0); h.rotation.x = Math.atan2(ya - yb, 0.32);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.006, 0.32), M.hole); base.position.z = 0.16; h.add(base);
    for (let q = 0; q < 6; q++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.006, 0.035), M.carbon); sl.position.set(0, 0.012, 0.03 + q * 0.052); sl.rotation.x = -0.45; h.add(sl); }
    g.add(h);
  }
  return g;
}
// tomada / ressalto no capô (muscle, compressor, boxer)
function hoodScoop(K, o = {}) {
  const { body, m, L, bodyMat } = K, g = dirGroup([0, 0.7, 0]);
  const n = o.twin ? 2 : 1, z0 = m.hoodRear + 0.2, len = Math.min(0.75, (L - m.hoodRear) * 0.45);
  for (let i = 0; i < n; i++) {
    const x = n === 2 ? (i ? 0.28 : -0.28) : 0, ya = body.topY(z0, x), yb = body.topY(z0 + len, x);
    const sh = new THREE.Shape(); sh.moveTo(-0.22, 0); sh.lineTo(0.22, 0); sh.lineTo(0.17, 0.07); sh.lineTo(-0.17, 0.07); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.01, bevelSegments: 2 });
    const scoop = new THREE.Mesh(geo, bodyMat); const h = new THREE.Group(); h.position.set(x * (n === 2 ? 1 : 1), ya - 0.004, z0); h.rotation.x = Math.atan2(ya - yb, len); h.add(scoop);
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.05), M.hole); mouth.position.set(0, 0.04, len + 0.016); h.add(mouth);
    if (o.blower) { const bw = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.3), M.metal); bw.position.set(0, 0.12, len * 0.4); h.add(bw); }
    g.add(h);
  }
  return g;
}
// para-barros (rally)
function mudFlaps(K) {
  const g = dirGroup([0, -0.4, 0]);
  for (const a of K.body.arches) for (const s of [1, -1]) {
    const x = K.body.sideX(a.z, 0.3) - 0.08, f = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.008), M.rubber);
    f.position.set(s * x, 0.12 + K.car.dims.clearance * 0.3, a.z - a.r - 0.02); g.add(f);
  }
  return g;
}
// proteção inferior dianteira (skid plate)
function skidPlate(K) {
  const { body, L } = K, g = dirGroup([0, -0.5, 0.6]), Wf = body.prof(L - 0.3).W, cl = K.car.dims.clearance;
  const p = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.3, 0.02, 0.6), M.metal); p.position.set(0, cl + 0.02, L - 0.35); p.rotation.x = -0.18; g.add(p);
  for (const x of [-0.3, 0, 0.3]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), M.black); b.position.set(x, cl + 0.07, L - 0.08); g.add(b); }
  return g;
}
// dutos laterais atrás das portas / à frente da roda traseira
function sideDucts(K) {
  const { body, flareAt } = K, g = dirGroup([0, 0, 0]);
  const zi = K.zR + K.RR + 0.25;
  for (const s of [1, -1]) {
    const pts = [[zi - 0.08, 0.34], [zi + 0.34, 0.33], [zi + 0.4, 0.56], [zi + 0.02, 0.52]];
    let x = 0; for (const [z, y] of pts) x = Math.max(x, body.sideX(z, y + K.car.dims.clearance - 0.1) + flareAt(z));
    const sh = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y))); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: false }); geo.rotateY(-Math.PI / 2);
    const d = new THREE.Mesh(geo, M.hole); d.position.set(s * (x + 0.003) + (s < 0 ? 0.006 : 0), K.car.dims.clearance - 0.1, 0); g.add(d);
    for (let q = 0; q < 3; q++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.2, 0.012), M.carbon); f.position.set(s * (x + 0.01), 0.45 + K.car.dims.clearance - 0.1, zi + 0.06 + q * 0.1); f.rotation.x = -0.3; g.add(f); }
  }
  return g;
}
// carenagem parcial das rodas traseiras (Stratum X, Ion X)
function wheelCovers(K) {
  const { body, m } = K, g = dirGroup([0, 0, 0]);
  const a = body.arches[1];
  for (const s of [1, -1]) {
    const x = body.sideX(a.z, a.yc + 0.05) + m.flare * 0.8 + 0.002;
    const c = new THREE.Mesh(new THREE.CircleGeometry(a.r * 0.98, 32, 0, Math.PI), K.bodyMat); c.rotation.y = s * Math.PI / 2; c.position.set(s * x, a.yc - a.r * 0.15, a.z); g.add(c);
  }
  return g;
}
// splitter dianteiro
function splitter(K) {
  const { body, L } = K, g = dirGroup([0, -0.2, 0.7]), Wf = body.prof(L - 0.1).W;
  const sp = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.85, 0.018, 0.2), M.carbon); sp.position.set(0, K.car.dims.clearance + 0.02, L - 0.02); g.add(sp);
  return g;
}
// gaiola de proteção (versões de pista/rally) — visível pelos vidros
function rollCage(K) {
  const { body, m } = K, g = dirGroup([0, 1.2, 0]);
  const zA = m.cabin.roofRear + 0.25, zB = m.cabin.wsTop - 0.15, Tw = body.prof((zA + zB) / 2).Tw * 0.8;
  const yTop = (z) => body.topY(z, 0) - 0.07, y0 = m.profile[0][3] + 0.12;
  const tube = (a, b) => { const d = new THREE.Vector3().subVectors(b, a), t = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, d.length(), 8), M.metal); t.position.copy(a).addScaledVector(d, 0.5); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(t); };
  for (const s of [1, -1]) { tube(new THREE.Vector3(s * Tw, y0, zA), new THREE.Vector3(s * Tw, yTop(zA), zA)); tube(new THREE.Vector3(s * Tw, yTop(zA), zA), new THREE.Vector3(s * Tw, yTop(zB), zB)); }
  tube(new THREE.Vector3(-Tw, yTop(zA), zA), new THREE.Vector3(Tw, yTop(zA), zA));
  tube(new THREE.Vector3(-Tw, y0, zA), new THREE.Vector3(Tw, yTop(zA), zA));
  return g;
}

export const COMMON_PARTS = {
  roofRack: ['Bagageiro de teto', roofRack], auxLights: ['Faróis auxiliares', auxLights], spareTire: ['Estepe traseiro', spareTire],
  canards: ['Canards', canards], hoodVents: ['Saídas de ar do capô', hoodVents], hoodScoop: ['Tomada do capô', hoodScoop],
  hoodScoopTwin: ['Dois dutos de capô', (K) => hoodScoop(K, { twin: true })], blower: ['Ressalto do compressor', (K) => hoodScoop(K, { blower: true })],
  mudFlaps: ['Para-barros', mudFlaps], skidPlate: ['Proteção inferior', skidPlate], sideDucts: ['Dutos laterais', sideDucts],
  wheelCovers: ['Carenagem das rodas traseiras', wheelCovers], splitter: ['Splitter', splitter], rollCage: ['Gaiola de proteção', rollCage],
};

export function buildCommonKit(ctx) {
  const { car, body, model, paintMat } = ctx, m = car.model;
  M = mats(m.stripeHex);
  const flareAt = (z) => { let f = 0; for (const a of body.arches) f += m.flare * Math.exp(-(((z - a.z) / (a.r * 1.3)) ** 2)); return f; };
  const K = { ...ctx, m, L: car.dims.length, flareAt, bodyMat: paintMat, zF: body.ohR + car.dims.wheelbase, zR: body.ohR, RF: car.wheelF.R, RR: car.wheelR.R };
  const root = new THREE.Group(); root.name = 'kit:pecas';
  const parts = [];
  for (const id of m.accessories || []) {
    const P = COMMON_PARTS[id]; if (!P) continue;
    const g = P[1](K); g.name = 'componente:' + P[0]; g.userData.partId = id; root.add(g); parts.push({ name: P[0], id, group: g });
  }
  model.add(root);
  const movers = []; root.traverse((o) => { if (o.userData.dir) movers.push({ o, base: o.position.clone(), dir: o.userData.dir.clone() }); });
  return { root, parts, explode(k) { for (const mv of movers) mv.o.position.copy(mv.base).addScaledVector(mv.dir, k); }, setLOD() {}, update() {} };
}

