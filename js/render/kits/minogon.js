// OVERDRIVE — MINOGON: kits de componentes construídos separadamente e montados sobre a carroceria-base.
// Minotauro (SUV), Dragão (cupê) e Brasa (cupê de linhas retas). Paleta: preto metálico, vermelho fogo, laranja e
// dourado; emblema único de cristal facetado laranja em chama (geometria própria, nunca logotipo real).
// Coordenadas do modelo: x lateral (+x = lado esquerdo), y para cima, z de 0 (traseira) a L (frente).
// Todas as posições derivam das dimensões do carro (comprimento, entre-eixos, arcos), não de números fixos.
import * as THREE from 'three';
import * as TX from '../textures.js';

let M = null;
function makeMats(ledHex = '#ff7a1a') {
  const LED = new THREE.Color(ledHex);
  return {
    black: new THREE.MeshStandardMaterial({ color: 0x0e0e10, metalness: 0.7, roughness: 0.3 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x232326, metalness: 0.6, roughness: 0.45 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd4a23a, metalness: 1, roughness: 0.25 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd9dce0, metalness: 1, roughness: 0.12 }),
    red: new THREE.MeshStandardMaterial({ color: 0xd2201a, metalness: 0.4, roughness: 0.35 }),
    hole: new THREE.MeshStandardMaterial({ color: 0x050505, metalness: 0.2, roughness: 0.9 }),
    led: new THREE.MeshBasicMaterial({ color: LED.clone().multiplyScalar(2.0) }),
    ledSoft: new THREE.MeshBasicMaterial({ color: LED.clone().multiplyScalar(1.0) }),
    crystal: new THREE.MeshPhysicalMaterial({ color: 0xff7a1a, emissive: 0xff5a00, emissiveIntensity: 0.9, metalness: 0.1, roughness: 0.08, transmission: 0.2, thickness: 0.05, flatShading: true }),
    ember: new THREE.MeshStandardMaterial({ color: 0x2a0d04, emissive: 0xff4a10, emissiveIntensity: 0.0, metalness: 0.4, roughness: 0.5 }),
  };
}
const sideGroup = (s) => { const g = new THREE.Group(); g.scale.x = s; g.userData.dir = new THREE.Vector3(s, 0, 0); return g; };
function plateGeo(pts, depth = 0.012, bevel = 0.004) {
  const sh = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y))); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.rotateY(-Math.PI / 2); g.translate(depth, 0, 0); return g;
}
const tubeAlong = (pts, r, mat, seg = 8) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), Math.max(8, pts.length * 6), r, seg), mat);
function rivets(list, mat, r = 0.009) {
  const geo = new THREE.SphereGeometry(r, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2); geo.rotateZ(-Math.PI / 2);
  const im = new THREE.InstancedMesh(geo, mat, list.length), m4 = new THREE.Matrix4();
  list.forEach(([x, y, z], i) => { m4.makeTranslation(x, y, z); im.setMatrixAt(i, m4); });
  im.userData.detail = true; return im;
}
// cristal facetado em chama (emblema MINOGON): bipirâmide alongada e torcida
function crystalGeo(h = 0.16) {
  const g = new THREE.OctahedronGeometry(h * 0.4, 0); g.scale(0.7, 1.6, 0.45);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0) p.setX(i, p.getX(i) + y * 0.25); }
  g.computeVertexNormals(); return g;
}
const frontZ = (K, x, y) => { const h = K.hit(new THREE.Vector3(x, y, K.L + 2), new THREE.Vector3(0, 0, -1)); return h ? h.point.z : K.L - 0.1; };
const rearZ = (K, x, y) => { const h = K.hit(new THREE.Vector3(x, y, -2), new THREE.Vector3(0, 0, 1)); return h ? h.point.z : 0.05; };

// ======================================================================= COMPONENTES COMUNS
// emblema de cristal na frente (sobre a grade) e na traseira
function crystalEmblems(K) {
  const { m } = K, Mt = M;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 0.3, 1);
  const yF = m.lights.grille.y + m.lights.grille.h * 0.9, zf = frontZ(K, 0, yF);
  const cf = new THREE.Mesh(crystalGeo(0.15), Mt.crystal); cf.position.set(0, yF, zf + 0.01); cf.rotation.x = -0.2; grp.add(cf);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 6, 6), Mt.gold); ring.position.set(0, yF, zf - 0.005); ring.rotation.z = Math.PI / 6; grp.add(ring);
  const yR = m.lights.tail.y - 0.02, zr = rearZ(K, 0, yR);
  const cr = new THREE.Mesh(crystalGeo(0.11), Mt.crystal); cr.position.set(0, yR, zr - 0.01); grp.add(cr);
  return grp;
}
// difusor traseiro com aletas e barra de brasa
function diffuser(K, o = {}) {
  const { body, m } = K, Mt = M;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, -0.2, -1);
  const Wd = body.prof(0.2).W, y0 = K.car.dims.clearance + 0.03;
  const base = new THREE.Mesh(new THREE.BoxGeometry(Wd * 1.6, 0.02, 0.45), Mt.black); base.position.set(0, y0, 0.2); base.rotation.x = -0.12; grp.add(base);
  const n = o.fins ?? 4;
  for (let q = -n; q <= n; q++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.15, 0.42), q % 2 ? Mt.graphite : Mt.black); fin.position.set(q * Wd * 0.7 / n, y0 + 0.07, 0.18); fin.rotation.x = 0.14; grp.add(fin); }
  const ty = m.lights.tail.y - 0.12, tz = rearZ(K, 0, ty);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(Wd * 1.1, 0.012, 0.012), Mt.led); bar.position.set(0, ty, tz - 0.006); grp.add(bar);
  return grp;
}
// arcos de roda com moldura dourada fina e rebites (opcional)
function archTrims(K, o = {}) {
  const { body, m } = K, Mt = M;
  const grp = new THREE.Group();
  for (const s of [1, -1]) {
    const sg = sideGroup(s);
    for (const a of body.arches) {
      const ri = a.r + 0.01, ro = a.r + (o.width ?? 0.06), N = 14, t0 = 0.12, t1 = Math.PI - 0.12;
      const outer = [], inner = [];
      for (let q = 0; q <= N; q++) { const t = t0 + (t1 - t0) * q / N; outer.push([a.z + Math.cos(t) * ro, a.yc + Math.sin(t) * ro]); inner.push([a.z + Math.cos(t) * ri, a.yc + Math.sin(t) * ri]); }
      const xs = body.sideX(a.z, a.yc + a.r * 0.8) + m.flare * 0.85 + 0.004;
      const plate = new THREE.Mesh(plateGeo([...outer, ...inner.reverse()], o.depth ?? 0.025, 0.005), o.mat ? Mt[o.mat] : Mt.black); plate.position.x = xs; plate.castShadow = true; sg.add(plate);
      const edge = []; for (let q = 0; q <= 18; q++) { const t = t0 + (t1 - t0) * q / 18; edge.push([xs + (o.depth ?? 0.025) + 0.004, a.yc + Math.sin(t) * (ro - 0.006), a.z + Math.cos(t) * (ro - 0.006)]); }
      sg.add(tubeAlong(edge, 0.006, Mt.gold, 5));
      if (o.rivets) { const rv = []; for (let q = 0; q <= 9; q++) { const t = t0 + 0.1 + (t1 - t0 - 0.2) * q / 9, rr = (ri + ro) / 2; rv.push([xs + (o.depth ?? 0.025) + 0.002, a.yc + Math.sin(t) * rr, a.z + Math.cos(t) * rr]); } sg.add(rivets(rv, Mt.gold)); }
    }
    grp.add(sg);
  }
  return grp;
}
// saias laterais pretas com filete laranja
function skirts(K) {
  const { body } = K, Mt = M;
  const grp = new THREE.Group();
  const zA = K.zR + K.RR + 0.12, zB = K.zF - K.RF - 0.12, y = K.car.dims.clearance + 0.02;
  for (const s of [1, -1]) {
    const sg = sideGroup(s);
    let xs = 0; for (let q = 0; q <= 4; q++) xs = Math.max(xs, body.sideX(zA + (zB - zA) * q / 4, y + 0.1));
    const sk = new THREE.Mesh(plateGeo([[zA, y], [zB, y], [zB - 0.06, y + 0.08], [zA + 0.04, y + 0.09]], 0.05, 0.006), Mt.black); sk.position.x = xs - 0.03; sg.add(sk);
    const ln = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.006, zB - zA - 0.1), Mt.led); ln.position.set(xs + 0.024, y + 0.07, (zA + zB) / 2); sg.add(ln);
    grp.add(sg);
  }
  return grp;
}

// ======================================================================= MINOTAURO
function bullBumper(K) {
  const { body, L } = K, Mt = M;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, -0.2, 1);
  const Wf = body.prof(L - 0.2).W, cl = K.car.dims.clearance;
  // proteção inferior dourada (skid plate)
  const sk = new THREE.Mesh(plateGeo([[L - 0.7, cl - 0.02], [L + 0.05, cl + 0.02], [L + 0.12, cl + 0.18], [L - 0.05, cl + 0.12]], Wf * 1.5, 0.01), Mt.gold);
  sk.position.x = -Wf * 0.75; sk.castShadow = true; grp.add(sk);
  // ganchos vermelhos de reboque
  for (const s of [1, -1]) {
    const x = s * Wf * 0.52, y = cl + 0.22, z = frontZ(K, x, y);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 8, 16, Math.PI * 1.5), Mt.red); hook.position.set(x, y, z + 0.04); hook.rotation.y = Math.PI / 2; hook.rotation.z = Math.PI * 0.25; grp.add(hook);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.05), Mt.black); base.position.set(x, y, z + 0.005); grp.add(base);
  }
  // para-choque de impacto preto com rebites dourados
  const yb = cl + 0.3, zb = frontZ(K, 0, yb);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.7, 0.09, 0.06), Mt.black); bar.position.set(0, yb, zb + 0.02); grp.add(bar);
  const rv = []; for (let q = -6; q <= 6; q++) rv.push([0, 0, 0, q * Wf * 0.13]);
  const rim = rivets(rv.map(([, , , x]) => [x, yb, zb + 0.052]), Mt.gold, 0.01); rim.rotation.y = -Math.PI / 2; // cúpula para +z
  const fix = new THREE.Group(); rv.forEach(([, , , x]) => { const r = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), Mt.gold); r.position.set(x, yb, zb + 0.052); fix.add(r); }); grp.add(fix);
  return grp;
}
function roofRack(K) {
  const { body, m } = K, Mt = M;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, 0);
  const zA = m.cabin.roofRear + 0.15, zB = m.cabin.wsTop - 0.05, Tw = body.prof((zA + zB) / 2).Tw;
  const yr = (z) => body.topY(z, 0) + 0.07;
  for (const s of [1, -1]) { const rail = tubeAlong([[s * Tw * 0.85, yr(zA) - 0.05, zA], [s * Tw * 0.85, yr(zA), zA + 0.1], [s * Tw * 0.85, yr(zB), zB - 0.1], [s * Tw * 0.85, yr(zB) - 0.05, zB]], 0.018, Mt.black); grp.add(rail); }
  for (let q = 0; q < 4; q++) { const z = zA + 0.15 + (zB - zA - 0.3) * q / 3; const cb = new THREE.Mesh(new THREE.BoxGeometry(Tw * 1.7, 0.02, 0.04), Mt.graphite); cb.position.set(0, yr(z), z); grp.add(cb); }
  // barra de luz âmbar na frente do teto
  const lb = new THREE.Mesh(new THREE.BoxGeometry(Tw * 1.5, 0.07, 0.07), Mt.black); lb.position.set(0, yr(zB) + 0.04, zB - 0.03); grp.add(lb);
  for (let q = -5; q <= 5; q++) { const l = new THREE.Mesh(new THREE.BoxGeometry(Tw * 1.5 / 12, 0.045, 0.005), Mt.led); l.position.set(q * Tw * 1.5 / 11, yr(zB) + 0.04, zB + 0.008); grp.add(l); }
  return grp;
}
function suvWing(K) {
  const { body, m } = K, Mt = M;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, -0.6);
  const z = m.cabin.roofRear + 0.02, y = body.topY(z + 0.1, 0) + 0.02, span = body.prof(z).Tw * 2.05;
  const w = new THREE.Mesh(new THREE.BoxGeometry(span, 0.025, 0.3), Mt.black); w.position.set(0, y + 0.06, z - 0.05); w.rotation.x = 0.12; w.castShadow = true; grp.add(w);
  for (const s of [1, -1]) { const ep = new THREE.Mesh(plateGeo([[z - 0.22, y], [z + 0.12, y], [z + 0.05, y + 0.14], [z - 0.25, y + 0.12]], 0.012, 0), Mt.red); ep.position.x = s * span / 2 - (s > 0 ? 0 : 0.012); grp.add(ep); }
  const lip = new THREE.Mesh(new THREE.BoxGeometry(span * 0.95, 0.006, 0.006), Mt.led); lip.position.set(0, y + 0.08, z - 0.2); grp.add(lip);
  return grp;
}

// ======================================================================= DRAGÃO
function roofCrests(K) {
  const { body, m } = K, Mt = M;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, 0);
  const zA = m.cabin.roofRear - 0.25, zB = m.cabin.wsTop + 0.05, N = 7;
  for (const x of [-0.14, 0.14]) {
    for (let q = 0; q < N; q++) {
      const z = zA + (zB - zA) * q / (N - 1), y = body.topY(z, x), h = 0.05 + 0.05 * Math.sin(Math.PI * q / (N - 1));
      const sp = new THREE.Mesh(plateGeo([[-0.06, 0], [0.07, 0], [-0.08, h]], 0.01, 0.002), q % 2 ? Mt.gold : Mt.red);
      sp.position.set(x - 0.005, y - 0.005, z); sp.rotation.z = x > 0 ? -0.18 : 0.18; grp.add(sp);
    }
  }
  const zl = zB - 0.05, yl = body.topY(zl, 0) + 0.02;
  const lb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.04), Mt.black); lb.position.set(0, yl, zl); grp.add(lb);
  const ll = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.005), Mt.led); ll.position.set(0, yl, zl + 0.022); grp.add(ll);
  return grp;
}
// aerofólio em asas de dragão: membranas com "dedos" ósseos, giram com o ângulo da asa ativa (pivôs)
function dragonWing(K) {
  const { body } = K, Mt = M;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, -0.6);
  const zc = 0.18, deck = body.prof(0.45).top, yW = deck + 0.3, half = body.prof(zc).W * 1.02;
  const membrane = new THREE.MeshStandardMaterial({ color: 0x14080a, metalness: 0.5, roughness: 0.35, side: THREE.DoubleSide });
  const pivots = [];
  for (const s of [1, -1]) {
    const pv = new THREE.Group(); pv.position.set(0, yW, zc);
    // membrana: plano horizontal recortado em asa de morcego (x lateral, z longitudinal)
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.14); sh.lineTo(half * 0.35, 0.16); sh.lineTo(half, 0.22); sh.quadraticCurveTo(half * 0.82, 0.02, half * 0.95, -0.14);
    sh.quadraticCurveTo(half * 0.7, -0.04, half * 0.62, -0.18); sh.quadraticCurveTo(half * 0.45, -0.06, half * 0.3, -0.18); sh.quadraticCurveTo(half * 0.18, -0.06, 0, -0.12); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false, curveSegments: 8 }); g.rotateX(Math.PI / 2);
    const mem = new THREE.Mesh(g, membrane); mem.scale.x = s; mem.castShadow = true; pv.add(mem);
    // ossos (dedos) dourados
    for (const [x1, z1] of [[half, 0.22], [half * 0.95, -0.14], [half * 0.62, -0.18], [half * 0.3, -0.18]]) pv.add(tubeAlong([[0, 0.012, 0.1], [s * x1 * 0.5, 0.02, (0.1 + z1) / 2 + 0.03], [s * x1, 0.012, z1]], 0.008, Mt.gold, 5));
    const le = tubeAlong([[0, 0.014, 0.14], [s * half * 0.35, 0.016, 0.16], [s * half, 0.014, 0.22]], 0.006, Mt.led, 4); pv.add(le);
    grp.add(pv); pivots.push(pv);
    // pilar
    const py = new THREE.Mesh(plateGeo([[zc - 0.1, deck - 0.02], [zc + 0.14, deck - 0.02], [zc + 0.06, yW], [zc - 0.06, yW]], 0.02, 0.003), Mt.black);
    py.position.x = s * half * 0.32 - 0.01; grp.add(py);
  }
  grp.userData.pivots = pivots;
  return grp;
}
function dragonIntakes(K) {
  const { body, flareAt } = K, Mt = M;
  const grp = new THREE.Group();
  for (const s of [1, -1]) {
    const sg = sideGroup(s);
    const zi = K.zR + K.RR + 0.25, ip = [[zi - 0.1, 0.32], [zi + 0.3, 0.3], [zi + 0.36, 0.58], [zi + 0.02, 0.5]];
    let ix = 0; for (const [z, y] of ip) ix = Math.max(ix, body.sideX(z, y) + flareAt(z));
    const it = new THREE.Mesh(plateGeo(ip, 0.008, 0), Mt.hole); it.position.x = ix; sg.add(it);
    sg.add(tubeAlong([...ip, ip[0]].map(([z, y]) => [ix + 0.012, y, z]), 0.006, Mt.led, 4));
    for (let q = 0; q < 3; q++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.22, 0.014), Mt.gold); f.position.set(ix + 0.012, 0.43, zi + 0.04 + q * 0.1); f.rotation.x = -0.3; sg.add(f); }
    grp.add(sg);
  }
  return grp;
}

// ======================================================================= BRASA
// cinco cornetas douradas (velocity stacks) sobre o plenum, ligadas ao biturbo por dutos — não são cilindros
function velocityStacks(K) {
  const { body, m, L } = K, Mt = M;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, 0.2);
  const z0 = m.hoodRear + 0.25, z1 = Math.min(L - 0.7, m.hoodRear + 1.1), zc = (z0 + z1) / 2, y0 = body.topY(zc, 0);
  const plen = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, z1 - z0 + 0.1), Mt.black); plen.position.set(0, y0 + 0.02, zc); grp.add(plen);
  const trumpet = new THREE.LatheGeometry([new THREE.Vector2(0.04, 0), new THREE.Vector2(0.038, 0.06), new THREE.Vector2(0.045, 0.1), new THREE.Vector2(0.06, 0.13), new THREE.Vector2(0.068, 0.14)], 20);
  for (let q = 0; q < 5; q++) {
    const z = z0 + (z1 - z0) * q / 4, t = new THREE.Mesh(trumpet, Mt.gold); t.position.set(0, y0 + 0.055, z); grp.add(t);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.036, 16), Mt.hole); hole.rotation.x = -Math.PI / 2; hole.position.set(0, y0 + 0.19, z); grp.add(hole);
  }
  // dutos até as laterais (lado dos turbos)
  for (const s of [1, -1]) grp.add(tubeAlong([[0.12 * s, y0 + 0.03, z0], [0.3 * s, y0 - 0.02, z0 - 0.15], [0.45 * s, y0 - 0.06, z0 - 0.3]], 0.03, Mt.graphite));
  return grp;
}
// tubulações e escapes laterais longos (da roda dianteira à traseira), cromo com ponteira dourada
function sidePipes(K) {
  const { body } = K, Mt = M;
  const grp = new THREE.Group();
  const zA = K.zF - K.RF - 0.12, zB = K.zR + K.RR + 0.15, y = K.car.dims.clearance + 0.12;
  for (const s of [1, -1]) {
    const sg = sideGroup(s);
    const x = body.sideX((zA + zB) / 2, y + 0.05) + 0.06;
    for (const [dy, r] of [[0, 0.032], [0.075, 0.026]]) {
      sg.add(tubeAlong([[x - 0.06, y + dy + 0.08, zA + 0.08], [x, y + dy, zA - 0.08], [x, y + dy, zB + 0.12], [x - 0.01, y + dy + 0.01, zB]], r, Mt.chrome, 10));
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.1, 0.07, 6, 1, true), Mt.gold); tip.rotation.x = Math.PI / 2; tip.position.set(x - 0.01, y + dy + 0.01, zB - 0.02); sg.add(tip);
    }
    const heat = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.12, (zA - zB) * 0.5), Mt.black); heat.position.set(x + 0.035, y + 0.04, (zA + zB) / 2); sg.add(heat);
    grp.add(sg);
  }
  return grp;
}
// asa grande com placas laterais em cristal
function crystalWing(K) {
  const { body } = K, Mt = M;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, -0.6);
  const zc = 0.16, deck = body.prof(0.45).top, yW = deck + 0.34, span = body.prof(zc).W * 2.0, chord = 0.34;
  const af = new THREE.Shape(); af.moveTo(0, 0); af.bezierCurveTo(chord * 0.15, 0.05, chord * 0.6, 0.045, chord, 0.012); af.lineTo(chord, -0.004); af.bezierCurveTo(chord * 0.6, 0.01, chord * 0.2, -0.016, 0, 0);
  const wg = new THREE.ExtrudeGeometry(af, { depth: span, bevelEnabled: false, curveSegments: 12 }); wg.translate(-chord * 0.5, 0, -span / 2); wg.rotateY(Math.PI / 2);
  const wing = new THREE.Mesh(wg, Mt.black); wing.position.set(0, yW, zc); wing.rotation.x = 0.1; wing.castShadow = true; grp.add(wing);
  const gl = new THREE.Mesh(new THREE.BoxGeometry(span * 0.96, 0.008, 0.008), Mt.gold); gl.position.set(0, yW + 0.035, zc - chord * 0.5); grp.add(gl);
  for (const s of [1, -1]) {
    const ep = new THREE.Mesh(crystalGeo(0.42), Mt.crystal); ep.scale.set(0.12, 1, 1.3); ep.position.set(s * span / 2, yW - 0.02, zc); ep.rotation.x = -0.5; grp.add(ep);
    const st = new THREE.Mesh(plateGeo([[zc - 0.08, deck - 0.02], [zc + 0.12, deck - 0.02], [zc + 0.05, yW], [zc - 0.05, yW]], 0.02, 0.003), Mt.black); st.position.x = s * span * 0.28 - 0.01; grp.add(st);
  }
  return grp;
}
function brasaNose(K) {
  const { body, L } = K, Mt = M;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 0, 1);
  const Wf = body.prof(L - 0.1).W;
  const sp = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.9, 0.02, 0.24), Mt.black); sp.position.set(0, K.car.dims.clearance + 0.03, L - 0.05); sp.castShadow = true; grp.add(sp);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.8, 0.008, 0.01), Mt.gold); lip.position.set(0, K.car.dims.clearance + 0.045, L + 0.07); grp.add(lip);
  for (const s of [1, -1]) { const c = new THREE.Mesh(plateGeo([[-0.12, 0], [0.12, 0], [-0.08, 0.07]], 0.01, 0), Mt.black); c.position.set(s * (Wf - 0.02), 0.34, L - 0.25); c.rotation.z = s * -1.3; grp.add(c); }
  return grp;
}

// ======================================================================= MONTADOR
export const MINOTAURO_COMPONENTS = [
  ['Para-lamas reforçados com rebites dourados', (K) => archTrims(K, { width: 0.1, depth: 0.035, rivets: true, mat: 'black' })],
  ['Para-choque de impacto, ganchos vermelhos e proteção dourada', bullBumper],
  ['Bagageiro e barra luminosa do teto', roofRack],
  ['Asa traseira de teto', suvWing],
  ['Cristais MINOGON', crystalEmblems],
  ['Traseira: difusor e escapes poligonais', (K) => diffuser(K, { fins: 3 })],
];
export const DRAGAO_COMPONENTS = [
  ['Molduras dos arcos', (K) => archTrims(K, { width: 0.05 })],
  ['Cristas do teto e barra luminosa', roofCrests],
  ['Asas de dragão (aerofólio ativo)', dragonWing],
  ['Tomadas laterais', dragonIntakes],
  ['Saias laterais', skirts],
  ['Cristais MINOGON', crystalEmblems],
  ['Traseira: difusor e escapes hexagonais', diffuser],
];
export const BRASA_COMPONENTS = [
  ['Admissão exposta (5 cornetas douradas)', velocityStacks],
  ['Tubulações e escapes laterais longos', sidePipes],
  ['Asa grande com placas de cristal', crystalWing],
  ['Frente: splitter e canards', brasaNose],
  ['Cristais MINOGON', crystalEmblems],
  ['Traseira: difusor', (K) => diffuser(K, { fins: 5 })],
];

function assemble(ctx, COMPONENTS, id) {
  const { car, body, model, paint } = ctx, m = car.model;
  M = makeMats(m.led || '#ff7a1a');
  const flareAt = (z) => { let f = 0; for (const a of body.arches) f += m.flare * Math.exp(-(((z - a.z) / (a.r * 1.3)) ** 2)); return f; };
  const K = { ...ctx, m, L: car.dims.length, flareAt, zF: body.ohR + car.dims.wheelbase, zR: body.ohR, RF: car.wheelF.R, RR: car.wheelR.R };
  const root = new THREE.Group(); root.name = 'kit:' + id;
  const parts = [];
  for (const [name, fn] of COMPONENTS) { const g = fn(K); g.name = 'componente:' + name; root.add(g); parts.push({ name, group: g }); }
  model.add(root);
  const movers = []; root.traverse((o) => { if (o.userData.dir) movers.push({ o, base: o.position.clone(), dir: o.userData.dir.clone().normalize() }); });
  const Mt = M, ledBase = Mt.led.color.clone(), softBase = Mt.ledSoft.color.clone();
  const pivots = []; root.traverse((o) => { if (o.userData.pivots) pivots.push(...o.userData.pivots); });
  return {
    root, parts,
    explode(k) { for (const mv of movers) mv.o.position.copy(mv.base).addScaledVector(mv.dir, k); },
    setLOD(level) { root.traverse((o) => { if (o.userData.detail) o.visible = level < 2; }); },
    // brasas crescem com o Overdrive (sem flashes: oscilação lenta); asas de dragão seguem o ângulo físico da asa ativa
    update(v) {
      const r = v ? (v.modeRamp || 0) : 0, k = 1 + r * (0.35 + 0.2 * Math.sin((v?.time || 0) * 6));
      Mt.led.color.copy(ledBase).multiplyScalar(k); Mt.ledSoft.color.copy(softBase).multiplyScalar(k);
      Mt.crystal.emissiveIntensity = 0.9 + r * 0.8;
      if (pivots.length) { const ang = v ? (v.wingAngle || 0) : (car.aero.wingBase || 0); pivots.forEach((p) => { p.rotation.x = -ang * Math.PI / 180; }); }
    },
  };
}
export const buildMinotauroKit = (ctx) => assemble(ctx, MINOTAURO_COMPONENTS, 'minotauro');
export const buildDragaoKit = (ctx) => assemble(ctx, DRAGAO_COMPONENTS, 'dragao');
export const buildBrasaKit = (ctx) => assemble(ctx, BRASA_COMPONENTS, 'brasa');

// ======================================================================= PINTURAS ORIGINAIS (textura UV)
const FIRE = '#e23a14', ORANGE = '#ff7a1a', GOLD = '#d4a23a';
function flameStroke(g, pts, w, col, blur = 14) {
  g.save(); g.shadowColor = col; g.shadowBlur = blur; g.fillStyle = col; g.beginPath();
  pts.forEach(([x, y], i) => { const ww = w * (1 - i / (pts.length - 1)) + 1; i ? g.lineTo(x, y - ww) : g.moveTo(x, y - ww); });
  for (let i = pts.length - 1; i >= 0; i--) { const [x, y] = pts[i]; const ww = w * (1 - i / (pts.length - 1)) + 1; g.lineTo(x, y + ww); }
  g.closePath(); g.fill(); g.restore();
}
// línguas de fogo varrendo da frente para trás (vermelho por baixo, laranja e dourado por cima)
function flames(g, U, V, side, z0, z1, kLo, kHi, seed = 3) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (const [col, w, n] of [[FIRE, 16, 6], [ORANGE, 10, 6], [GOLD, 5, 5]]) {
    for (let q = 0; q < n; q++) {
      const k0 = kLo + rnd() * (kHi - kLo), len = (z0 - z1) * (0.45 + rnd() * 0.55), pts = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([U(z0 - len * t), V(k0 + Math.sin(t * 7 + q) * 0.5 + t * (rnd() - 0.3) * 1.5, side)]); }
      flameStroke(g, pts, w, col);
    }
  }
}
export function drawMinogonLivery(g, car, paint, U, V, h) {
  const m = car.model, L = car.dims.length, Hc = g.canvas.height, lv = m.livery;
  const { sideText, sideImage, K3 } = h;
  const name = { minotauro: 'MINOTAURO', dragao: 'DRAGÃO', brasa: 'BRASA' }[lv];
  for (const side of [1, -1]) {
    // filete dourado na cintura e brasa na soleira
    g.fillStyle = GOLD; g.fillRect(U(0.15), V(K3 - 0.35, side) - 3, U(L - 0.3), 6);
    if (lv === 'brasa') {
      flames(g, U, V, side, L - 0.5, 0.3, 1.2, K3 - 1.2, 5);
    } else {
      flames(g, U, V, side, L - 0.4, L * 0.55, 1.0, 4.5, lv === 'dragao' ? 11 : 7);
      const img = TX.IMAGES[lv === 'dragao' ? 'decal_minogon_dragao' : 'decal_minogon_minotauro'];
      if (img) {
        const zc = lv === 'dragao' ? L * 0.42 : L * 0.45, w = lv === 'dragao' ? L * 0.42 : L * 0.32;
        const ya = V(1.0, side), yb = V(K3 - 0.6, side);
        g.save(); g.filter = 'brightness(1.25) contrast(1.1)'; sideImage(g, side, img, U(zc), (ya + yb) / 2, U(w), Math.abs(yb - ya)); g.restore();
      }
    }
    sideText(g, side, 'MINOGON', U(L * 0.24), V(K3 - 1.3, side), 38, GOLD);
    sideText(g, side, name, U(L * 0.24), V(K3 - 2.5, side), 26, ORANGE);
  }
  // capô: faixas de fogo convergindo para o nariz
  const cy = Hc * 0.5;
  for (const sgn of [-1, 1]) flameStroke(g, [[U(m.hoodRear + 0.1), cy + sgn * Hc * 0.08], [U(L - 0.6), cy + sgn * Hc * 0.03], [U(L - 0.25), cy + sgn * Hc * 0.01]], 7, lv === 'brasa' ? GOLD : FIRE);
}
