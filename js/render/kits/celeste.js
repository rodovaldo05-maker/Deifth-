// OVERDRIVE — CELESTE: kit de componentes (Golden Sky, Black Sky, Underworld), montado sobre a carroceria-base.
// Cada componente é um grupo próprio (frente em lâminas, guelras laterais, saias, Celestial Wings, difusor, emblema),
// posicionado pelas dimensões do carro. Cores do acabamento e dos emissivos vêm do modelo (stripeHex / led).
import * as THREE from 'three';
import * as TX from '../textures.js';

let M = null;
function makeMats(trimHex, ledHex) {
  const LED = new THREE.Color(ledHex);
  return {
    black: new THREE.MeshStandardMaterial({ color: 0x0d0d0f, metalness: 0.6, roughness: 0.32 }),
    carbon: new THREE.MeshStandardMaterial({ color: 0x18191c, metalness: 0.5, roughness: 0.28 }),
    trim: new THREE.MeshStandardMaterial({ color: new THREE.Color(trimHex), metalness: 0.95, roughness: 0.2 }),
    hole: new THREE.MeshStandardMaterial({ color: 0x050506, metalness: 0.1, roughness: 0.95 }),
    led: new THREE.MeshBasicMaterial({ color: LED.clone().multiplyScalar(2.0) }),
    ledSoft: new THREE.MeshBasicMaterial({ color: LED.clone().multiplyScalar(1.0) }),
  };
}
const sideGroup = (s) => { const g = new THREE.Group(); g.scale.x = s; g.userData.dir = new THREE.Vector3(s, 0, 0); return g; };
function plateGeo(pts, depth = 0.012, bevel = 0.003) {
  const sh = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y))); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 });
  g.rotateY(-Math.PI / 2); g.translate(depth, 0, 0); return g;
}
const frontZ = (K, x, y) => { const h = K.hit(new THREE.Vector3(x, y, K.L + 2), new THREE.Vector3(0, 0, -1)); return h ? h.point.z : K.L - 0.1; };
const rearZ = (K, x, y) => { const h = K.hit(new THREE.Vector3(x, y, -2), new THREE.Vector3(0, 0, 1)); return h ? h.point.z : 0.05; };

// frente: splitter em lâminas (dentes) com filete do acabamento, canards duplos e emblema de asas
function bladeNose(K) {
  const { body, L, car } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 0, 1);
  const Wf = body.prof(L - 0.1).W, y = car.dims.clearance + 0.03;
  const sp = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.95, 0.02, 0.26), M.carbon); sp.position.set(0, y, L - 0.04); sp.castShadow = true; grp.add(sp);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.9, 0.008, 0.008), M.trim); edge.position.set(0, y + 0.012, L + 0.09); grp.add(edge);
  for (let q = -4; q <= 4; q++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.12, 3), q % 2 ? M.trim : M.black); t.rotation.x = Math.PI / 2 + 0.5; t.position.set(q * Wf * 0.2, y - 0.01, L + 0.1); grp.add(t); }
  for (const s of [1, -1]) {
    const sg = sideGroup(s); sg.userData.dir = new THREE.Vector3(s * 0.5, 0, 1);
    for (const [yy, w] of [[0.3, 0.24], [0.42, 0.18]]) {
      const x = body.sideX(L - 0.25, yy) - 0.02;
      const c = new THREE.Mesh(plateGeo([[-w / 2, 0], [w / 2, 0], [w / 2 - 0.03, 0.035], [-w / 2, 0.07]], 0.01, 0), M.trim); c.position.set(x, yy, L - 0.25); c.rotation.z = -1.2; sg.add(c);
    }
    grp.add(sg);
  }
  const sym = TX.IMAGES.sym_celeste;
  if (sym) {
    const c = TX.canvas(256, 256), g = c.getContext('2d'); g.drawImage(sym, 0, 0, 256, 256); const t = TX.tex(c);
    const yE = K.m.lights.grille.y + K.m.lights.grille.h * 0.6, zE = frontZ(K, 0, yE);
    const em = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.05, metalness: 0.7, roughness: 0.25, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 }));
    em.position.set(0, yE, zE + 0.03); em.rotation.x = -0.2; grp.add(em);
  }
  return grp;
}
// guelras atrás da roda dianteira (três lâminas inclinadas, filete luminoso)
function gills(K) {
  const { body, flareAt } = K, grp = new THREE.Group();
  const zg = K.zF - K.RF - 0.22;
  for (const s of [1, -1]) {
    const sg = sideGroup(s), x = body.sideX(zg, 0.5) + flareAt(zg);
    const back = new THREE.Mesh(plateGeo([[zg - 0.2, 0.3], [zg + 0.12, 0.3], [zg + 0.18, 0.72], [zg - 0.12, 0.68]], 0.006, 0), M.hole); back.position.x = x; sg.add(back);
    for (let q = 0; q < 3; q++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.4, 0.04), q === 1 ? M.trim : M.black); b.position.set(x + 0.02, 0.5, zg - 0.12 + q * 0.11); b.rotation.x = 0.35; b.rotation.y = 0.45; sg.add(b); }
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.36, 0.006), M.led); l.position.set(x + 0.012, 0.5, zg + 0.16); l.rotation.x = 0.35; sg.add(l);
    grp.add(sg);
  }
  return grp;
}
// saias em lâminas com faixa luminosa
function skirts(K) {
  const { body } = K, grp = new THREE.Group();
  const zA = K.zR + K.RR + 0.1, zB = K.zF - K.RF - 0.1, y = K.car.dims.clearance + 0.02;
  for (const s of [1, -1]) {
    const sg = sideGroup(s); let x = 0; for (let q = 0; q <= 4; q++) x = Math.max(x, body.sideX(zA + (zB - zA) * q / 4, y + 0.1));
    const sk = new THREE.Mesh(plateGeo([[zA, y], [zB, y], [zB - 0.1, y + 0.1], [zA + 0.05, y + 0.08]], 0.05, 0.005), M.black); sk.position.x = x - 0.03; sg.add(sk);
    for (let q = 0; q < 4; q++) { const z = zA + 0.2 + q * (zB - zA - 0.4) / 3; const f = new THREE.Mesh(plateGeo([[z, y], [z + 0.22, y], [z + 0.02, y + 0.08]], 0.01, 0), M.trim); f.position.x = x + 0.02; sg.add(f); }
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.008, zB - zA - 0.1), M.led); l.position.set(x + 0.022, y + 0.03, (zA + zB) / 2); sg.add(l);
    grp.add(sg);
  }
  return grp;
}
// Celestial Wings: asa principal sobre pescoços de cisne, placas laterais angulares; gira com o ângulo físico
function celestialWings(K) {
  const { body } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, -0.6);
  const zc = 0.16, deck = body.prof(0.45).top, yW = deck + 0.38, span = body.prof(zc).W * 2.05, chord = 0.36;
  const af = new THREE.Shape(); af.moveTo(0, 0); af.bezierCurveTo(chord * 0.15, 0.05, chord * 0.6, 0.045, chord, 0.012); af.lineTo(chord, -0.004); af.bezierCurveTo(chord * 0.6, 0.01, chord * 0.2, -0.016, 0, 0);
  const wg = new THREE.ExtrudeGeometry(af, { depth: span, bevelEnabled: false, curveSegments: 12 }); wg.translate(-chord * 0.35, 0, -span / 2); wg.rotateY(Math.PI / 2);
  const pv = new THREE.Group(); pv.position.set(0, yW, zc);
  const wing = new THREE.Mesh(wg, M.black); wing.castShadow = true; pv.add(wing);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(span * 0.97, 0.007, 0.007), M.trim); lip.position.set(0, 0.03, -chord * 0.62); pv.add(lip);
  const led = new THREE.Mesh(new THREE.BoxGeometry(span * 0.9, 0.004, 0.004), M.led); led.position.set(0, 0.045, -chord * 0.6); pv.add(led);
  for (const s of [1, -1]) {
    const ep = new THREE.Mesh(plateGeo([[-0.28, -0.12], [0.26, -0.18], [0.46, 0.22], [0.1, 0.12], [-0.3, 0.16]], 0.014, 0), M.trim);
    ep.position.x = s * span / 2 - (s > 0 ? 0 : 0.014); pv.add(ep);
  }
  grp.add(pv);
  for (const s of [1, -1]) {
    const neck = new THREE.Shape(), nx = span * 0.22;
    neck.moveTo(0.4, deck - 0.02); neck.bezierCurveTo(0.3, deck + 0.2, 0.18, yW + 0.12, 0.02, yW + 0.07); neck.lineTo(-0.05, yW + 0.07); neck.bezierCurveTo(0.12, yW + 0.03, 0.2, deck + 0.16, 0.24, deck - 0.02); neck.closePath();
    const ng = new THREE.ExtrudeGeometry(neck, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }); ng.rotateY(-Math.PI / 2); ng.translate(0.011, 0, 0);
    const nm = new THREE.Mesh(ng, M.black); nm.position.set(s * nx, 0, zc - 0.04); grp.add(nm);
  }
  grp.userData.pivots = [pv];
  return grp;
}
// traseira: difusor com aletas luminosas verticais e molduras dos quatro escapes
function rearDiffuser(K) {
  const { body, m } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, -0.2, -1);
  const Wd = body.prof(0.2).W, y0 = K.car.dims.clearance + 0.03;
  const base = new THREE.Mesh(new THREE.BoxGeometry(Wd * 1.6, 0.02, 0.48), M.carbon); base.position.set(0, y0, 0.2); base.rotation.x = -0.12; grp.add(base);
  for (let q = -3; q <= 3; q++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.16, 0.44), M.black); fin.position.set(q * Wd * 0.18, y0 + 0.08, 0.18); fin.rotation.x = 0.14; grp.add(fin);
    const lf = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.15, 0.01), M.led); lf.position.set(q * Wd * 0.18, y0 + 0.1, -0.03); grp.add(lf);
  }
  for (const s of [1, -1]) {
    const ex = m.exhaust.filter((e) => Math.sign(e.x) === s); if (!ex.length) continue;
    const cx = ex.reduce((a, e) => a + e.x, 0) / ex.length, y = ex[0].y;
    const fr = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(ex[0].x - ex.at(-1).x) + 0.16, 0.13, 0.02), M.trim); fr.position.set(cx, y, rearZ(K, cx, y) - 0.012); grp.add(fr);
  }
  return grp;
}
// teto: aleta central (tubarão) com filete
function roofFin(K) {
  const { body, m } = K, grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, 0);
  const zA = m.cabin.roofRear - 0.1, zB = m.cabin.roofRear + 0.5, y = (z) => body.topY(z, 0);
  const f = new THREE.Mesh(plateGeo([[zA, y(zA) - 0.01], [zB, y(zB) - 0.01], [zA + 0.05, y(zA) + 0.09]], 0.012, 0.002), M.black); f.position.x = -0.006; grp.add(f);
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, zB - zA - 0.1), M.trim); l.position.set(0, (y(zA) + y(zB)) / 2 + 0.04, (zA + zB) / 2); grp.add(l);
  return grp;
}

export const CELESTE_COMPONENTS = [
  ['Frente em lâminas, canards e emblema de asas', bladeNose],
  ['Guelras laterais', gills],
  ['Saias em lâminas', skirts],
  ['Celestial Wings (asa ativa)', celestialWings],
  ['Traseira: difusor e quatro escapes', rearDiffuser],
  ['Aleta do teto', roofFin],
];

export function buildCelesteKit(ctx) {
  const { car, body, model } = ctx, m = car.model;
  M = makeMats(m.stripeHex || '#e3b341', m.led || '#ffc64a');
  const flareAt = (z) => { let f = 0; for (const a of body.arches) f += m.flare * Math.exp(-(((z - a.z) / (a.r * 1.3)) ** 2)); return f; };
  const K = { ...ctx, m, L: car.dims.length, flareAt, zF: body.ohR + car.dims.wheelbase, zR: body.ohR, RF: car.wheelF.R, RR: car.wheelR.R };
  const root = new THREE.Group(); root.name = 'kit:celeste';
  const parts = [];
  for (const [name, fn] of CELESTE_COMPONENTS) { const g = fn(K); g.name = 'componente:' + name; root.add(g); parts.push({ name, group: g }); }
  model.add(root);
  const movers = []; root.traverse((o) => { if (o.userData.dir) movers.push({ o, base: o.position.clone(), dir: o.userData.dir.clone().normalize() }); });
  const Mt = M, ledBase = Mt.led.color.clone(), softBase = Mt.ledSoft.color.clone();
  const pivots = []; root.traverse((o) => { if (o.userData.pivots) pivots.push(...o.userData.pivots); });
  return {
    root, parts,
    explode(k) { for (const mv of movers) mv.o.position.copy(mv.base).addScaledVector(mv.dir, k); },
    setLOD(level) { root.traverse((o) => { if (o.userData.detail) o.visible = level < 2; }); },
    update(v) {
      // emissivos acompanham Overdrive, Ascensão (proteção), descarga do Lamento e Rejeição (sem flashes)
      const r = v ? Math.max(v.modeRamp || 0, (v.cel?.prot || 0) * 1.5, v.cel?.discharge > 0 ? 1 : 0, v.cel?.reject > 0 ? 0.7 : 0) : 0;
      const k = 1 + r * (0.4 + 0.15 * Math.sin((v?.time || 0) * 5));
      Mt.led.color.copy(ledBase).multiplyScalar(k); Mt.ledSoft.color.copy(softBase).multiplyScalar(k);
      const ang = v ? (v.wingAngle || 0) : (car.aero.wingBase || 0); pivots.forEach((p) => { p.rotation.x = -ang * Math.PI / 180; });
    },
  };
}

// ======================================================================= PINTURAS ORIGINAIS
// asa lateral desenhada (penas afiladas) apontando para trás; Underworld com asa demoníaca e estrela
function sideWing(g, U, V, side, z0, len, k0, col, demon, K3) {
  // asa em leque: raiz perto da porta dianteira; penas curvas e afiladas abrem para trás e para cima
  const root = [U(z0), V(k0, side)];
  const N = demon ? 7 : 9;
  g.save(); g.shadowColor = col; g.shadowBlur = 12;
  for (let i = 0; i < N; i++) {
    const a = i / (N - 1);                                   // 0 = pena de baixo (longa), 1 = de cima
    const l = len * (1 - a * 0.45);
    const tipZ = z0 - l, tipK = k0 + 0.8 + a * 4.2;           // ponta
    const tip = [U(tipZ), V(tipK, side)];
    const ctrl = [U(z0 - l * 0.55), V(k0 + 0.2 + a * 2.6 - (demon ? 0.6 : 0), side)];
    const w = (demon ? 0.5 : 0.36) * (1 - a * 0.3);           // largura da pena (em unidades de k)
    const back = [U(z0 - l * 0.45), V(k0 + 0.2 + a * 2.6 + w * 2.2, side)];
    const grad = g.createLinearGradient(root[0], root[1], tip[0], tip[1]);
    grad.addColorStop(0, col); grad.addColorStop(1, demon ? '#ffffff' : '#fff6d8');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(root[0], root[1]);
    g.quadraticCurveTo(ctrl[0], ctrl[1], tip[0], tip[1]);
    if (demon) { const notch = [U(z0 - l * 0.8), V(tipK - 0.5, side)]; g.lineTo(notch[0], notch[1]); }
    g.quadraticCurveTo(back[0], back[1], root[0] - (U(0.04) - U(0)), V(k0 + w * 3, side));
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.stroke();
  }
  // braço da asa (osso superior) em arco
  g.strokeStyle = col; g.lineWidth = 9; g.lineCap = 'round';
  g.beginPath(); g.moveTo(root[0], root[1]); g.quadraticCurveTo(U(z0 - len * 0.25), V(k0 + 5.2, side), U(z0 - len * 0.58), V(k0 + 5.1, side)); g.stroke();
  g.restore();
}
export function drawCelesteLivery(g, car, paint, U, V, h) {
  const m = car.model, L = car.dims.length, Hc = g.canvas.height, lv = m.livery;
  const { sideText, K3 } = h;
  const trim = m.stripeHex, poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const second = lv === 'underworld' ? '#f2ece8' : lv === 'black_sky' ? '#e8ecf2' : '#c9962c';
  for (const side of [1, -1]) {
    // faixas angulares (lâminas) da frente para trás
    g.fillStyle = second; g.globalAlpha = lv === 'golden_sky' ? 0.9 : 1;
    poly([[U(L - 0.2), V(1.0, side)], [U(L - 0.9), V(1.0, side)], [U(L - 1.4), V(2.6, side)], [U(L - 0.5), V(2.0, side)]]); g.fill();
    poly([[U(1.2), V(0.9, side)], [U(0.2), V(1.2, side)], [U(0.25), V(3.2, side)], [U(0.9), V(2.0, side)]]); g.fill();
    g.globalAlpha = 1;
    sideWing(g, U, V, side, L * 0.64, L * 0.4, 1.6, lv === 'underworld' ? second : trim, lv === 'underworld', K3);
    if (lv === 'underworld') { // estrela de quatro pontas no centro da asa
      const cx = U(L * 0.45), cy = V(4.3, side), r = 34; g.fillStyle = '#ffffff'; g.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.28 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); g.fill();
    }
    g.fillStyle = trim; g.fillRect(U(0.3), V(1.4, side) - 3, U(L - 0.6) - U(0.3), 6);
    sideText(g, side, 'CELESTE', U(L * 0.8), V(K3 - 1.2, side), 34, trim);
    sideText(g, side, car.name.toUpperCase(), U(L * 0.8), V(K3 - 2.3, side), 22, second);
  }
  // capô: V de lâminas convergindo para o emblema
  const cy = Hc * 0.5; g.fillStyle = trim;
  for (const sgn of [-1, 1]) { poly([[U(m.hoodRear + 0.05), cy + sgn * Hc * 0.1], [U(m.hoodRear + 0.12), cy + sgn * Hc * 0.085], [U(L - 0.35), cy + sgn * Hc * 0.012], [U(L - 0.4), cy + sgn * Hc * 0.02]]); g.fill(); }
}
