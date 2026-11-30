// OVERDRIVE — ECLIPSE: kit de componentes montado sobre a carroceria-base (desenho próprio inspirado num sedã clássico
// arredondado, alongado, com três eixos). Cada componente é um grupo próprio, posicionado pelas dimensões do carro:
// para-choque/splitter com LEDs rosa, seis para-lamas pretos, saias com LED, aerofólio retrátil (gira e sobe com o
// ângulo físico), difusor, tomadas no teto, faixa ECLIPSE no para-brisa, emblema e tampas dos dois porta-malas.
// O V8 com as quatro bocas cromadas sai de js/render/kits/mods.js (abertura real no capô, bloco no cofre).
import * as THREE from 'three';
import * as TX from '../textures.js';

let M = null;
function makeMats(ledHex) {
  const LED = new THREE.Color(ledHex);
  return {
    black: new THREE.MeshStandardMaterial({ color: 0x0c0c0e, metalness: 0.45, roughness: 0.42 }),
    satin: new THREE.MeshStandardMaterial({ color: 0x141518, metalness: 0.3, roughness: 0.55 }),
    pink: new THREE.MeshStandardMaterial({ color: 0xff2aa8, metalness: 0.55, roughness: 0.3 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe9ecf0, metalness: 1, roughness: 0.1 }),
    hole: new THREE.MeshStandardMaterial({ color: 0x050506, metalness: 0.1, roughness: 0.95 }),
    led: new THREE.MeshBasicMaterial({ color: LED.clone().multiplyScalar(2.2) }),
    ledSoft: new THREE.MeshBasicMaterial({ color: LED.clone().multiplyScalar(1.1) }),
  };
}
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const frontZ = (K, x, y) => { const h = K.hit(new THREE.Vector3(x, y, K.L + 2), new THREE.Vector3(0, 0, -1)); return h ? h.point.z : K.L - 0.1; };
const rearZ = (K, x, y) => { const h = K.hit(new THREE.Vector3(x, y, -2), new THREE.Vector3(0, 0, 1)); return h ? h.point.z : 0.05; };
function plateGeo(pts, depth = 0.012) {
  const sh = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y))); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(depth / 2, 0, 0); return g;
}

// para-choque dianteiro: splitter largo, grade baixa e duas barras de LED rosa (como na arte)
function frontBumper(K) {
  const { body, L, car } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 0, 1);
  const Wf = body.prof(L - 0.12).W, y = car.dims.clearance + 0.02;
  const sp = box(Wf * 2.02, 0.022, 0.3, M.black); sp.position.set(0, y, L - 0.05); sp.castShadow = true; grp.add(sp);
  for (const s of [1, -1]) {
    const lip = box(0.012, 0.09, 0.22, M.pink); lip.position.set(s * Wf * 1.0, y + 0.05, L - 0.04); grp.add(lip); // placas laterais rosa
  }
  for (const [yy, w] of [[0.2, 1.1], [0.27, 0.8]]) {
    const z = frontZ(K, 0, yy);
    const bar = box(Wf * w, 0.018, 0.02, M.led); bar.position.set(0, yy, z + 0.012); grp.add(bar);
  }
  // emblema no bico
  const sym = TX.IMAGES.sym_eclipse;
  if (sym) {
    const c = TX.canvas(256, 256), g = c.getContext('2d'); g.drawImage(sym, 0, 0, 256, 256); const t = TX.tex(c);
    const yE = K.m.lights.head.y - 0.02, zE = frontZ(K, 0, yE);
    const em = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.05, metalness: 0.7, roughness: 0.25, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.4 }));
    em.position.set(0, yE, zE + 0.02); em.rotation.x = -0.25; grp.add(em);
  }
  return grp;
}

// seis para-lamas: arco preto sobre cada caixa de roda (três eixos × dois lados), sem cobrir o pneu
function fenders(K) {
  const { body } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(1, 0, 0);
  for (const a of body.arches) for (const s of [1, -1]) {
    const pts = [];
    for (let q = 0; q <= 16; q++) {
      const t = Math.PI * (0.06 + 0.88 * q / 16), dz = Math.cos(t) * (a.r + 0.03), y = a.yc + Math.sin(t) * (a.r + 0.03);
      const z = a.z + dz; pts.push(new THREE.Vector3(s * (body.sideX(z, Math.min(y, body.prof(z).belt - 0.05)) + 0.012), y, z));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.028, 6), M.black); tube.castShadow = true; grp.add(tube);
  }
  return grp;
}

// saias laterais pretas com filete de LED rosa entre as rodas
function skirts(K) {
  const { body, car } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(1, -0.3, 0);
  const A = body.arches, z0 = A[1].z + A[1].r + 0.04, z1 = A[0].z - A[0].r - 0.04, y = car.dims.clearance + 0.06;
  for (const s of [1, -1]) {
    const zm = (z0 + z1) / 2, x = body.sideX(zm, y + 0.05);
    const sk = box(0.05, 0.08, z1 - z0, M.black); sk.position.set(s * (x + 0.012), y, zm); grp.add(sk);
    const led = box(0.006, 0.012, (z1 - z0) * 0.92, M.led); led.position.set(s * (x + 0.04), y - 0.025, zm); grp.add(led);
    // entre os dois eixos traseiros
    const zt = (A[1].z + A[2].z) / 2, wt = Math.max(0.02, (A[1].z - A[1].r) - (A[2].z + A[2].r) - 0.06);
    const sk2 = box(0.05, 0.08, wt, M.black); sk2.position.set(s * (body.sideX(zt, y + 0.05) + 0.012), y, zt); grp.add(sk2);
  }
  return grp;
}

// aerofólio retrátil: lâmina preta com bordas e placas rosa, dois montantes; sobe e gira com o ângulo físico
function retractableWing(K) {
  const { body } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, -0.6);
  const zc = 0.3, deck = body.topY(zc, 0), span = body.prof(zc).W * 2.1, chord = 0.36;
  const af = new THREE.Shape(); af.moveTo(0, 0); af.bezierCurveTo(chord * 0.15, 0.05, chord * 0.6, 0.045, chord, 0.012); af.lineTo(chord, -0.004); af.bezierCurveTo(chord * 0.6, 0.01, chord * 0.2, -0.016, 0, 0);
  const wg = new THREE.ExtrudeGeometry(af, { depth: span, bevelEnabled: false, curveSegments: 12 }); wg.translate(-chord * 0.35, 0, -span / 2); wg.rotateY(Math.PI / 2);
  const lift = new THREE.Group(); lift.position.set(0, deck + 0.12, zc); grp.add(lift);
  const pv = new THREE.Group(); lift.add(pv);
  const wing = new THREE.Mesh(wg, M.black); wing.castShadow = true; pv.add(wing);
  const edge = box(span * 0.98, 0.012, 0.016, M.pink); edge.position.set(0, 0.034, -chord * 0.6); pv.add(edge);
  for (const s of [1, -1]) {
    const ep = new THREE.Mesh(plateGeo([[-0.24, -0.12], [0.22, -0.15], [0.32, 0.13], [0.04, 0.12], [-0.25, 0.04]], 0.016), M.pink);
    ep.position.x = s * span / 2; pv.add(ep);
  }
  const struts = [];
  for (const s of [1, -1]) {
    const st = box(0.03, 1, 0.1, M.black); st.position.set(s * span * 0.24, deck + 0.06, zc + 0.02); grp.add(st); struts.push(st);
  }
  grp.userData.wing = { lift, pv, struts, deck };
  return grp;
}

// difusor traseiro com aletas e LED
function diffuser(K) {
  const { body, car } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, -0.3, -1);
  const Wr = body.prof(0.1).W, y = car.dims.clearance + 0.03, z = rearZ(K, 0, y + 0.1);
  const base = box(Wr * 1.5, 0.02, 0.32, M.black); base.position.set(0, y, z + 0.12); base.rotation.x = -0.18; grp.add(base);
  for (let q = -3; q <= 3; q++) { const f = box(0.012, 0.11, 0.3, M.satin); f.position.set(q * Wr * 0.2, y + 0.04, z + 0.12); grp.add(f); }
  const led = box(Wr * 1.2, 0.014, 0.012, M.ledSoft); led.position.set(0, y + 0.13, z - 0.005); grp.add(led);
  return grp;
}

// tomadas de ar no teto (três caixas pretas com interior rosa, como na arte)
function roofScoops(K) {
  const { body, m } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, 0);
  const zs = [m.cabin.roofRear + 0.25, (m.cabin.roofRear + m.cabin.wsTop) / 2, m.cabin.wsTop - 0.22];
  zs.forEach((z, i) => {
    const y = body.topY(z, 0), w = i === 1 ? 0.5 : 0.36;
    const sc = box(w, 0.07, 0.26, M.black); sc.position.set(0, y + 0.03, z); grp.add(sc);
    const mouth = box(w * 0.8, 0.045, 0.01, M.pink); mouth.position.set(0, y + 0.035, z + 0.13); grp.add(mouth);
  });
  return grp;
}

// faixa ECLIPSE no topo do para-brisa
function sunStrip(K) {
  const { body, m } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 0.6, 0.6);
  const zA = m.cabin.wsTop + 0.03, zB = m.cabin.wsTop + 0.2;
  const yA = body.topY(zA, 0) + 0.004, yB = body.topY(zB, 0) + 0.004, w = body.prof((zA + zB) / 2).Tw * 1.7;
  const c = TX.canvas(1024, 160), g = c.getContext('2d');
  g.fillStyle = '#ff2aa8'; g.fillRect(0, 0, 1024, 160);
  g.font = 'italic 900 118px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 8; g.strokeStyle = '#2a0718'; g.strokeText('ECLIPSE', 512, 84); g.fillStyle = '#ffffff'; g.fillText('ECLIPSE', 512, 84);
  const t = TX.tex(c);
  const len = Math.hypot(zB - zA, yB - yA);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.MeshStandardMaterial({ map: t, metalness: 0.2, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
  pl.position.set(0, (yA + yB) / 2, (zA + zB) / 2);
  pl.rotation.x = -Math.PI / 2 + Math.atan2(yA - yB, zB - zA);
  grp.add(pl);
  return grp;
}

// porta-malas dianteiro (compartimento reduzido à frente do cofre) e tampa traseira: frisos das tampas + dobradiças
function trunkLids(K) {
  const { body, m, L } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 0.5, 0);
  const H = body.hole;
  const line = (z0, z1, hw) => {
    const mk = (pts) => { const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.006, 5), M.satin); grp.add(t); };
    for (const sx of [1, -1]) { const pts = []; for (let q = 0; q <= 8; q++) { const z = z0 + (z1 - z0) * q / 8; pts.push(new THREE.Vector3(sx * hw, body.topY(z, hw) + 0.003, z)); } mk(pts); }
    for (const z of [z0, z1]) { const pts = []; for (let q = 0; q <= 8; q++) { const x = -hw + 2 * hw * q / 8; pts.push(new THREE.Vector3(x, body.topY(z, x) + 0.003, z)); } mk(pts); }
  };
  // dianteiro: entre a abertura do motor e o bico (compartimento separado, sem sobrepor o cofre)
  const zF0 = H ? H.z + H.hl + 0.06 : m.hoodRear + 0.5, zF1 = L - 0.22;
  if (zF1 - zF0 > 0.12) line(zF0, zF1, Math.min(0.42, body.prof((zF0 + zF1) / 2).W * 0.55));
  // traseiro: tampa entre o vidro traseiro e a traseira
  line(0.18, m.trunkFront, Math.min(0.5, body.prof(0.5).W * 0.6));
  return grp;
}

const ECLIPSE_COMPONENTS = [
  ['Para-choque dianteiro, grade, splitter e LEDs', frontBumper],
  ['Seis caixas de roda e para-lamas', fenders],
  ['Saias laterais com LED', skirts],
  ['Aerofólio traseiro retrátil (suportes e extremidades rosa)', retractableWing],
  ['Traseira e difusor', diffuser],
  ['Tomadas de ar do teto', roofScoops],
  ['Faixa ECLIPSE do para-brisa', sunStrip],
  ['Tampas dos porta-malas dianteiro e traseiro', trunkLids],
];

export function buildEclipseKit(ctx) {
  const { car, body, model } = ctx, m = car.model;
  M = makeMats(m.led || '#ff2aa8');
  const K = { ...ctx, m, L: car.dims.length };
  const root = new THREE.Group(); root.name = 'kit:eclipse';
  const parts = [];
  for (const [name, fn] of ECLIPSE_COMPONENTS) { const g = fn(K); g.name = 'componente:' + name; root.add(g); parts.push({ name, group: g }); }
  model.add(root);
  const movers = []; root.traverse((o) => { if (o.userData.dir) movers.push({ o, base: o.position.clone(), dir: o.userData.dir.clone().normalize() }); });
  let wingRig = null; root.traverse((o) => { if (o.userData.wing) wingRig = o.userData.wing; });
  const Mt = M, ledBase = Mt.led.color.clone();
  return {
    root, parts,
    explode(k) { for (const mv of movers) mv.o.position.copy(mv.base).addScaledVector(mv.dir, k); },
    setLOD(level) { root.traverse((o) => { if (o.userData.detail) o.visible = level < 2; }); },
    update(v) {
      // LEDs pulsam no Overdrive Caos Absoluto; aerofólio sobe (retrátil) e gira com o ângulo físico
      const r = v ? (v.modeRamp || 0) : 0;
      Mt.led.color.copy(ledBase).multiplyScalar(1 + r * (0.5 + 0.4 * Math.sin((v?.time || 0) * 9)));
      if (wingRig) {
        const ang = v ? (v.wingAngle || 0) : (car.aero.wingBase || 0);
        const raise = Math.min(1, Math.max(0, (ang - 1) / 10)) * 0.2;
        wingRig.lift.position.y = wingRig.deck + 0.12 + raise;
        wingRig.pv.rotation.x = -ang * Math.PI / 180;
        for (const st of wingRig.struts) { st.scale.y = 0.12 + raise; st.position.y = wingRig.deck + (0.12 + raise) / 2; }
      }
    },
  };
}

// pintura de fábrica: verde (cor do jogador) + blocos pretos quadriculados, faixa rosa central, cortes rosa
// diagonais e o letreiro ECLIPSE grande na lateral
export function drawEclipseLivery(g, car, paint, U, V, h) {
  const L = car.dims.length, Hc = g.canvas.height, Wc = g.canvas.width;
  const { sideText, K3 } = h;
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const checker = (z0, z1, k0, k1, side, cell = 0.16) => {
    for (let z = z0, iz = 0; z < z1 - 1e-3; z += cell, iz++) for (let k = k0, ik = 0; k < k1 - 1e-3; k += 1, ik++) {
      if ((iz + ik) % 2) continue;
      const x0 = U(z), x1 = U(Math.min(z1, z + cell)), ya = V(k, side), yb = V(Math.min(k1, k + 1), side);
      g.fillRect(x0, Math.min(ya, yb), x1 - x0, Math.abs(yb - ya));
    }
  };
  for (const side of [1, -1]) {
    // blocos pretos (frente, porta inferior, traseira) com quadriculado
    g.fillStyle = '#0c0d0f';
    poly([[U(L - 0.05), V(0.5, side)], [U(L - 1.05), V(0.5, side)], [U(L - 1.35), V(K3 - 1.5, side)], [U(L - 0.4), V(K3 - 0.5, side)]]); g.fill();
    poly([[U(0.05), V(0.5, side)], [U(1.2), V(0.5, side)], [U(0.9), V(K3 - 0.8, side)], [U(0.1), V(K3 - 0.5, side)]]); g.fill();
    g.fillStyle = '#0c0d0f'; checker(1.25, L - 1.4, 0.5, 2.5, side);
    // cortes rosa diagonais
    g.fillStyle = '#ff2aa8';
    poly([[U(1.55), V(0.8, side)], [U(1.85), V(0.8, side)], [U(2.65), V(K3 - 0.6, side)], [U(2.35), V(K3 - 0.6, side)]]); g.fill();
    poly([[U(1.95), V(0.8, side)], [U(2.1), V(0.8, side)], [U(2.9), V(K3 - 0.6, side)], [U(2.75), V(K3 - 0.6, side)]]); g.fill();
    poly([[U(L - 1.5), V(K3 - 0.4, side)], [U(L - 2.2), V(K3 - 0.4, side)], [U(L - 2.0), V(K3 - 1.0, side)], [U(L - 1.35), V(K3 - 1.0, side)]]); g.fill();
    // letreiro
    sideText(g, side, 'ECLIPSE', U(L * 0.52), V(K3 - 2.2, side), 74, '#f4f6f8');
  }
  // faixa rosa central (capô, teto e tampa) com filetes pretos + quadriculado nas bordas do capô
  const cy = Hc * 0.5;
  g.fillStyle = '#0c0d0f'; g.fillRect(0, cy - 40, Wc, 80);
  g.fillStyle = '#ff2aa8'; g.fillRect(0, cy - 30, Wc, 60);
  g.fillStyle = '#0c0d0f'; g.fillRect(0, cy - 4, Wc, 8);
  const cw = (U(0.18) - U(0)), ch = Hc * 0.035;
  for (let x = U(car.model.hoodRear + 0.05), i = 0; x < U(L - 0.1); x += cw, i++) for (const sgn of [-1, 1]) for (let j = 0; j < 3; j++) if ((i + j) % 2) g.fillRect(x, cy + sgn * (Hc * 0.08 + j * ch) - (sgn < 0 ? ch : 0), cw, ch);
}
