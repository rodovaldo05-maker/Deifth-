// OVERDRIVE — ECLIPSE PULSAR: kit de componentes sobre a carroceria-base (hipercarro baixo, largo e geométrico).
// Componentes separados: frente em lâminas com LEDs, segundo motor traseiro aparente sob grelha, 4 escapes laterais
// (os outros 4 ficam na traseira: 8 no total), estabilizadores traseiros retráteis (abrem/fecham com a física),
// aerofólio articulado (gira e sobe com o ângulo físico), difusor, saias e emblema. Animações no update().
import * as THREE from 'three';
import * as TX from '../textures.js';

let M = null;
function makeMats() {
  return {
    black: new THREE.MeshStandardMaterial({ color: 0x0b0b0d, metalness: 0.6, roughness: 0.3 }),
    carbon: new THREE.MeshStandardMaterial({ color: 0x16171a, metalness: 0.5, roughness: 0.3 }),
    lime: new THREE.MeshStandardMaterial({ color: 0x9be22a, metalness: 0.45, roughness: 0.3, emissive: 0x1a2a05 }),
    pink: new THREE.MeshStandardMaterial({ color: 0xff2aa8, metalness: 0.5, roughness: 0.3, emissive: 0x2a0518 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe9ecf0, metalness: 1, roughness: 0.1 }),
    hole: new THREE.MeshStandardMaterial({ color: 0x050506, metalness: 0.1, roughness: 0.95 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2aa8').multiplyScalar(2.2) }),
    ledG: new THREE.MeshBasicMaterial({ color: new THREE.Color('#9be22a').multiplyScalar(1.8) }),
    flame: new THREE.MeshBasicMaterial({ color: 0x9be22a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
}
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const frontZ = (K, x, y) => { const h = K.hit(new THREE.Vector3(x, y, K.L + 2), new THREE.Vector3(0, 0, -1)); return h ? h.point.z : K.L - 0.1; };
const rearZ = (K, x, y) => { const h = K.hit(new THREE.Vector3(x, y, -2), new THREE.Vector3(0, 0, 1)); return h ? h.point.z : 0.05; };
function plateGeo(pts, depth = 0.014) {
  const sh = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y))); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(depth / 2, 0, 0); return g;
}

// frente: splitter em lâminas rosa (dentes), filete de LED e emblema
function bladeFront(K) {
  const { body, L, car } = K, g = new THREE.Group(); g.userData.dir = new THREE.Vector3(0, 0, 1);
  const Wf = body.prof(L - 0.12).W, y = car.dims.clearance + 0.025;
  const sp = box(Wf * 2.05, 0.022, 0.3, M.carbon); sp.position.set(0, y, L - 0.06); g.add(sp);
  for (let q = -5; q <= 5; q++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 3), q % 2 ? M.pink : M.lime); t.rotation.x = Math.PI / 2 + 0.45; t.position.set(q * Wf * 0.17, y - 0.01, L + 0.08); g.add(t); }
  for (const yy of [0.2, 0.27]) { const z = frontZ(K, 0, yy); const bar = box(Wf * (yy < 0.25 ? 1.2 : 0.8), 0.016, 0.02, M.led); bar.position.set(0, yy, z + 0.012); g.add(bar); }
  const sym = TX.IMAGES.sym_eclipse;
  if (sym) {
    const c = TX.canvas(256, 256), cg = c.getContext('2d'); cg.drawImage(sym, 0, 0, 256, 256); const t = TX.tex(c);
    const yE = K.m.lights.head.y - 0.04, zE = frontZ(K, 0, yE);
    const em = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.05, metalness: 0.7, roughness: 0.25, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.4 }));
    em.position.set(0, yE, zE + 0.02); em.rotation.x = -0.3; g.add(em);
  }
  return g;
}
// segundo motor (traseiro): tampa com grelhas e plenum cromado aparente entre as lâminas
function rearEngine(K) {
  const { body, m } = K, g = new THREE.Group(); g.userData.dir = new THREE.Vector3(0, 0.8, -0.3);
  const z = Math.max(0.55, m.cabin.roofRear * 0.6), y = body.topY(z, 0), w = body.prof(z).W * 0.55;
  const frame = box(w * 2, 0.025, 0.7, M.black); frame.position.set(0, y + 0.012, z); g.add(frame);
  for (let q = 0; q < 6; q++) { const sl = box(w * 1.85, 0.02, 0.05, q % 2 ? M.carbon : M.lime); sl.position.set(0, y + 0.035, z - 0.28 + q * 0.11); g.add(sl); }
  const plen = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, w * 1.4, 12), M.chrome); plen.rotation.z = Math.PI / 2; plen.position.set(0, y + 0.06, z + 0.05); g.add(plen);
  return g;
}
// 4 escapes laterais (2 por lado, à frente da roda traseira) com chama verde/rosa
function sidePipes(K) {
  const { body, car } = K, g = new THREE.Group(); g.userData.dir = new THREE.Vector3(1, 0, 0);
  const zR = body.arches[1].z, rR = body.arches[1].r, z = zR + rR + 0.12, y = car.dims.clearance + 0.2;
  const flames = [];
  for (const s of [1, -1]) for (let k = 0; k < 2; k++) {
    const x = s * (body.sideX(z, y) + 0.04), yy = y + k * 0.11;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 14, 1, true), M.chrome); tube.rotation.z = Math.PI / 2; tube.position.set(x, yy, z); g.add(tube);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.4, 10, 1, true), M.flame); f.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2; f.position.set(x + s * 0.28, yy, z); g.add(f); flames.push(f);
  }
  g.userData.flames = flames;
  return g;
}
// estabilizadores traseiros retráteis: placas que giram para fora (abertos) ou rentes à carroceria (fechados)
function stabilizers(K) {
  const { body } = K, g = new THREE.Group(); g.userData.dir = new THREE.Vector3(1, 0.3, -0.5);
  const z = 0.4, y = body.prof(z).belt - 0.05, pivots = [];
  for (const s of [1, -1]) {
    const pv = new THREE.Group(); pv.position.set(s * (body.sideX(z, y) + 0.01), y, z);
    const fin = new THREE.Mesh(plateGeo([[-0.28, -0.05], [0.12, -0.03], [0.05, 0.16], [-0.3, 0.1]], 0.016), M.pink); fin.position.x = s * 0.01; pv.add(fin);
    const edge = box(0.02, 0.012, 0.36, M.ledG); edge.position.set(s * 0.015, 0.13, -0.1); pv.add(edge);
    pv.userData.side = s; g.add(pv); pivots.push(pv);
  }
  g.userData.stab = pivots;
  return g;
}
// aerofólio articulado: lâmina preta com bordas verdes e placas rosa
function wing(K) {
  const { body } = K, g = new THREE.Group(); g.userData.dir = new THREE.Vector3(0, 1, -0.6);
  const zc = 0.22, deck = body.topY(zc, 0), span = body.prof(zc).W * 2.1, chord = 0.34;
  const af = new THREE.Shape(); af.moveTo(0, 0); af.bezierCurveTo(chord * 0.15, 0.05, chord * 0.6, 0.045, chord, 0.012); af.lineTo(chord, -0.004); af.bezierCurveTo(chord * 0.6, 0.01, chord * 0.2, -0.016, 0, 0);
  const wg = new THREE.ExtrudeGeometry(af, { depth: span, bevelEnabled: false, curveSegments: 12 }); wg.translate(-chord * 0.35, 0, -span / 2); wg.rotateY(Math.PI / 2);
  const lift = new THREE.Group(); lift.position.set(0, deck + 0.2, zc); g.add(lift);
  const pv = new THREE.Group(); lift.add(pv);
  const wm = new THREE.Mesh(wg, M.black); wm.castShadow = true; pv.add(wm);
  const lip = box(span * 0.98, 0.01, 0.014, M.lime); lip.position.set(0, 0.034, -chord * 0.6); pv.add(lip);
  for (const s of [1, -1]) { const ep = new THREE.Mesh(plateGeo([[-0.26, -0.14], [0.24, -0.18], [0.36, 0.16], [-0.27, 0.06]], 0.016), M.pink); ep.position.x = s * span / 2; pv.add(ep); }
  const struts = [];
  for (const s of [1, -1]) { const st = box(0.03, 1, 0.1, M.black); st.position.set(s * span * 0.26, deck + 0.1, zc); g.add(st); struts.push(st); }
  g.userData.wing = { lift, pv, struts, deck };
  return g;
}
function diffuser(K) {
  const { body, car } = K, g = new THREE.Group(); g.userData.dir = new THREE.Vector3(0, -0.3, -1);
  const Wr = body.prof(0.1).W, y = car.dims.clearance + 0.03, z = rearZ(K, 0, y + 0.1);
  const base = box(Wr * 1.6, 0.02, 0.34, M.carbon); base.position.set(0, y, z + 0.12); base.rotation.x = -0.2; g.add(base);
  for (let q = -4; q <= 4; q++) { const f = box(0.012, 0.12, 0.32, q % 2 ? M.black : M.pink); f.position.set(q * Wr * 0.16, y + 0.04, z + 0.12); g.add(f); }
  return g;
}
function skirts(K) {
  const { body, car } = K, g = new THREE.Group(); g.userData.dir = new THREE.Vector3(1, -0.3, 0);
  const A = body.arches, z0 = A[1].z + A[1].r + 0.3, z1 = A[0].z - A[0].r - 0.04, y = car.dims.clearance + 0.05;
  for (const s of [1, -1]) { const zm = (z0 + z1) / 2, x = body.sideX(zm, y + 0.05); const sk = box(0.05, 0.07, z1 - z0, M.black); sk.position.set(s * (x + 0.012), y, zm); g.add(sk); const led = box(0.006, 0.012, (z1 - z0) * 0.9, M.led); led.position.set(s * (x + 0.04), y - 0.02, zm); g.add(led); }
  return g;
}

const COMPONENTS = [
  ['Frente em lâminas, LEDs e emblema', bladeFront],
  ['Motor traseiro (Dual Core) sob grelha', rearEngine],
  ['Escapes laterais (4 de 8)', sidePipes],
  ['Estabilizadores traseiros retráteis', stabilizers],
  ['Aerofólio articulado', wing],
  ['Difusor de efeito solo', diffuser],
  ['Saias laterais com LED', skirts],
];

export function buildPulsarKit(ctx) {
  const { car, model } = ctx, m = car.model;
  M = makeMats();
  const K = { ...ctx, m, L: car.dims.length };
  const root = new THREE.Group(); root.name = 'kit:pulsar';
  const parts = [];
  for (const [name, fn] of COMPONENTS) { const g = fn(K); g.name = 'componente:' + name; root.add(g); parts.push({ name, group: g }); }
  model.add(root);
  const movers = []; root.traverse((o) => { if (o.userData.dir) movers.push({ o, base: o.position.clone(), dir: o.userData.dir.clone().normalize() }); });
  let rig = null, stab = [], flames = []; root.traverse((o) => { if (o.userData.wing) rig = o.userData.wing; if (o.userData.stab) stab = o.userData.stab; if (o.userData.flames) flames = o.userData.flames; });
  const Mt = M, ledBase = Mt.led.color.clone();
  return {
    root, parts,
    explode(k) { for (const mv of movers) mv.o.position.copy(mv.base).addScaledVector(mv.dir, k); },
    setLOD(level) { root.traverse((o) => { if (o.userData.detail) o.visible = level < 2; }); },
    update(v) {
      const p = v?.pul, sn = v && v.modeFx?.supernova ? v.modeRamp : 0, burst = p && p.burstT > 0 ? 1 : 0;
      Mt.led.color.copy(ledBase).multiplyScalar(1 + Math.max(sn, burst) * (0.6 + 0.4 * Math.sin((v?.time || 0) * 12)));
      // chamas dos escapes laterais proporcionais à carga (nitro, Burst, Supernova)
      const fk = v ? Math.max(v.nitroActive ? 0.8 : 0, burst, sn) : 0;
      Mt.flame.opacity += (fk * 0.85 - Mt.flame.opacity) * 0.2; Mt.flame.color.setHex(sn > 0.5 ? 0xff2aa8 : 0x9be22a);
      for (const f of flames) { const s = 0.7 + Math.random() * 0.6; f.scale.set(1, s * (0.4 + fk), 1); }
      // estabilizadores: abertos ≈ 70° para fora
      const open = p ? p.stab : 0;
      for (const pv of stab) pv.rotation.z = pv.userData.side * open * 1.2;
      if (rig) {
        const ang = v ? (v.wingAngle || 0) : (car.aero.wingBase || 0), raise = Math.min(1, Math.max(0, (ang - 1) / 10)) * 0.14;
        rig.lift.position.y = rig.deck + 0.2 + raise; rig.pv.rotation.x = -ang * Math.PI / 180;
        for (const st of rig.struts) { st.scale.y = 0.2 + raise; st.position.y = rig.deck + (0.2 + raise) / 2; }
      }
    },
  };
}

// pintura de fábrica: preto metálico + cortes verde-limão angulares, acentos rosa, ECLIPSE nas portas e PULSAR nas saias
export function drawPulsarLivery(g, car, paint, U, V, h) {
  const L = car.dims.length, Hc = g.canvas.height, Wc = g.canvas.width;
  const { sideText, K3 } = h;
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  for (const side of [1, -1]) {
    g.fillStyle = '#9be22a';
    poly([[U(L - 0.1), V(K3 - 0.6, side)], [U(L - 1.3), V(K3 - 0.6, side)], [U(L - 1.7), V(K3 - 2.0, side)], [U(L - 0.6), V(K3 - 1.6, side)]]); g.fill();
    poly([[U(1.9), V(1.0, side)], [U(2.4), V(1.0, side)], [U(1.6), V(K3 - 0.7, side)], [U(1.15), V(K3 - 0.7, side)]]); g.fill();
    poly([[U(0.1), V(K3 - 0.8, side)], [U(0.9), V(K3 - 0.8, side)], [U(0.5), V(K3 - 2.2, side)], [U(0.1), V(K3 - 1.8, side)]]); g.fill();
    g.fillStyle = '#ff2aa8';
    poly([[U(2.55), V(1.0, side)], [U(2.75), V(1.0, side)], [U(1.95), V(K3 - 0.7, side)], [U(1.75), V(K3 - 0.7, side)]]); g.fill();
    poly([[U(L - 1.8), V(0.7, side)], [U(L - 0.8), V(0.7, side)], [U(L - 1.0), V(1.3, side)], [U(L - 2.0), V(1.3, side)]]); g.fill();
    g.fillStyle = '#c9ced6';
    poly([[U(L * 0.33), V(1.0, side)], [U(L * 0.4), V(1.0, side)], [U(L * 0.36), V(K3 - 2.6, side)], [U(L * 0.3), V(K3 - 2.6, side)]]); g.fill();
    sideText(g, side, 'ECLIPSE', U(L * 0.55), V(K3 - 2.3, side), 70, '#f4f6f8');
    sideText(g, side, 'PULSAR', U(L * 0.5), V(1.25, side), 34, '#ffffff');
  }
  // capô e teto: lâminas verde/rosa convergindo para a frente
  const cy = Hc * 0.5; const hr = car.model.hoodRear;
  for (const sgn of [-1, 1]) {
    g.fillStyle = '#9be22a'; poly([[U(hr), cy + sgn * Hc * 0.14], [U(hr + 0.15), cy + sgn * Hc * 0.12], [U(L - 0.3), cy + sgn * Hc * 0.03], [U(L - 0.35), cy + sgn * Hc * 0.05]]); g.fill();
    g.fillStyle = '#ff2aa8'; poly([[U(hr - 0.6), cy + sgn * Hc * 0.08], [U(hr - 0.5), cy + sgn * Hc * 0.07], [U(L * 0.2), cy + sgn * Hc * 0.05], [U(L * 0.2), cy + sgn * Hc * 0.06]]); g.fill();
  }
  g.fillStyle = '#9be22a'; g.fillRect(0, cy - 3, Wc * 0.3, 6);
}
