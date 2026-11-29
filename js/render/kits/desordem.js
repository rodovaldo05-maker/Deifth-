// OVERDRIVE — DESORDEM Apocalipse: kit de componentes construídos separadamente e montados sobre a
// carroceria-base widebody (loft de js/render/carModel.js). Referência: folha do autor (frente, lateral,
// traseira, rodas, interior). Cada função abaixo gera UM componente num grupo próprio; o montador
// (buildDesordemKit) junta tudo, guarda a direção de "vista explodida" de cada peça e anima os LEDs.
//
// Coordenadas do modelo: x lateral (+x = lado esquerdo), y para cima a partir do solo, z de 0 (traseira)
// a L (frente). Peças laterais são construídas para +x e espelhadas com scale.x = -1.
import * as THREE from 'three';
import * as TX from '../textures.js';

const PURPLE = new THREE.Color('#a64dff');
const VIOLET = '#9b30ff', LILAC = '#c77dff';

// ---------------------------------------------------------------- materiais do kit
// cada carro montado tem seus próprios materiais (os LEDs de um carro não piscam nos outros)
let M = null, STEEL_TEX = null;
function mats() { return M; }
function makeMats(ledHex = '#a64dff') {
  const LED = new THREE.Color(ledHex);
  const steelTex = STEEL_TEX || (STEEL_TEX = (() => {
    const c = TX.canvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#7b818a'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { const v = 100 + Math.random() * 70 | 0; g.strokeStyle = `rgba(${v},${v + 4},${v + 10},0.25)`; g.lineWidth = Math.random() * 1.2; const x = Math.random() * 256, y = Math.random() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6 + Math.random() * 30, y + (Math.random() - 0.5) * 3); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(20,20,26,0.25)'; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 10, 1); }
    const t = TX.tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t;
  })());
  return {
    steel: new THREE.MeshStandardMaterial({ map: steelTex, color: 0xc4cad3, metalness: 0.55, roughness: 0.48 }),
    rivet: new THREE.MeshStandardMaterial({ color: 0xd2d7de, metalness: 1, roughness: 0.25 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0f1015, metalness: 0.7, roughness: 0.32 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x24262d, metalness: 0.6, roughness: 0.45 }),
    hole: new THREE.MeshStandardMaterial({ color: 0x040406, metalness: 0.2, roughness: 0.9 }),
    led: new THREE.MeshBasicMaterial({ color: LED.clone().multiplyScalar(2.2) }),
    ledSoft: new THREE.MeshBasicMaterial({ color: LED.clone().multiplyScalar(1.1) }),
    spikeLit: new THREE.MeshStandardMaterial({ color: 0x2a1240, emissive: LED, emissiveIntensity: 1.6, metalness: 0.5, roughness: 0.4 }),
  };
}

// ---------------------------------------------------------------- utilidades geométricas
// placa no plano (z, y) com espessura em +x (0..depth): shape.X -> z, shape.Y -> y
function plateGeo(pts, depth = 0.012, bevel = 0.004) {
  const sh = new THREE.Shape();
  pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.rotateY(-Math.PI / 2); g.translate(depth, 0, 0);
  return g;
}
// rebites instanciados (um InstancedMesh por componente)
function rivets(list, r = 0.0075) {
  const geo = new THREE.SphereGeometry(r, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2); geo.rotateZ(-Math.PI / 2); // cúpula virada para +x
  const im = new THREE.InstancedMesh(geo, mats().rivet, list.length);
  const m4 = new THREE.Matrix4();
  list.forEach(([x, y, z], i) => { m4.makeTranslation(x, y, z); im.setMatrixAt(i, m4); });
  im.userData.detail = true;
  return im;
}
// pontos ao longo das arestas de um polígono (z, y)
function edgePoints(pts, step = 0.07, inset = 0.018) {
  const out = [];
  const cz = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(len / step));
    for (let q = 0; q < n; q++) {
      const t = (q + 0.5) / n; let z = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      const dz = cz - z, dy = cy - y, d = Math.hypot(dz, dy) || 1; z += dz / d * inset; y += dy / d * inset;
      out.push([z, y]);
    }
  }
  return out;
}
const sideGroup = (s) => { const g = new THREE.Group(); g.scale.x = s; g.userData.dir = new THREE.Vector3(s, 0, 0); return g; };
const tubeAlong = (pts, r, mat) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), Math.max(8, pts.length * 6), r, 6), mat);

// ======================================================================= COMPONENTES
// 1) para-lamas blindados: arcos facetados de aço com rebites e LED roxo na borda interna
function fenderArmor(K, o = {}) {
  const { body, m } = K, Mt = mats();
  const RO = o.ro ?? 0.11, TEETH = o.teeth ?? 0.025, NN = o.n ?? 9;
  const grp = new THREE.Group();
  for (const s of [1, -1]) {
    const sg = sideGroup(s);
    for (const a of body.arches) {
      const ri = a.r + 0.012, ro = a.r + RO, N = NN, t0 = 0.16, t1 = Math.PI - 0.16;
      const outer = [], inner = [];
      for (let q = 0; q <= N; q++) {
        const t = t0 + (t1 - t0) * q / N;
        const rr = ro + (q % 2 ? TEETH : 0); // borda externa denteada
        outer.push([Math.cos(t) * rr, Math.sin(t) * rr]);
        inner.push([Math.cos(t) * ri, Math.sin(t) * ri]);
      }
      const poly = [...outer, ...inner.reverse()].map(([u, v]) => [a.z + u, a.yc + v]);
      const xs = body.sideX(a.z, a.yc + a.r * 0.82) + m.flare * 0.85 + 0.004;
      const plate = new THREE.Mesh(plateGeo(poly, 0.03, 0.006), Mt.steel); plate.position.x = xs; plate.castShadow = true;
      sg.add(plate);
      const rv = [];
      for (let q = 0; q <= 10; q++) { const t = t0 + 0.08 + (t1 - t0 - 0.16) * q / 10, rr = (ri + ro) / 2 + 0.01; rv.push([xs + 0.036, a.yc + Math.sin(t) * rr, a.z + Math.cos(t) * rr]); }
      sg.add(rivets(rv));
      const ledPts = []; for (let q = 0; q <= 16; q++) { const t = t0 + (t1 - t0) * q / 16; ledPts.push([xs + 0.034, a.yc + Math.sin(t) * (ri + 0.006), a.z + Math.cos(t) * (ri + 0.006)]); }
      sg.add(tubeAlong(ledPts, 0.006, Mt.led));
    }
    grp.add(sg);
  }
  return grp;
}

// 2) placas rebitadas da lateral (cantos dianteiros/traseiros e parte baixa das portas)
function armorPanels(K, o = {}) {
  const { body, flareAt } = K, Mt = mats();
  const grp = new THREE.Group();
  const plates = o.plates || [
    [[1.9, 0.26], [2.86, 0.26], [2.94, 0.43], [1.98, 0.46]],            // parte baixa da porta
    [[4.2, 0.3], [4.6, 0.33], [4.55, 0.58], [4.27, 0.63]],              // canto dianteiro (à frente da roda)
    [[0.1, 0.33], [0.52, 0.31], [0.55, 0.62], [0.16, 0.66]],            // canto traseiro (atrás da roda)
    [[2.2, 0.5], [2.62, 0.48], [2.7, 0.6], [2.26, 0.63]],               // reforço acima da faixa
  ];
  for (const s of [1, -1]) {
    const sg = sideGroup(s);
    for (const pts of plates) {
      let xs = 0;
      for (const [z, y] of pts) xs = Math.max(xs, body.sideX(z, y) + flareAt(z));
      xs += 0.004;
      const pl = new THREE.Mesh(plateGeo(pts, 0.012, 0.004), Mt.steel); pl.position.x = xs; pl.castShadow = true; sg.add(pl);
      sg.add(rivets(edgePoints(pts, 0.075).map(([z, y]) => [xs + 0.017, y, z])));
    }
    grp.add(sg);
  }
  return grp;
}

// 3) espinhos ("juba" do lobo) ao longo das cristas dos para-lamas, com lâmina interna roxa
function spikes(K, o = {}) {
  const { body } = K, Mt = mats();
  const blade = (h) => plateGeo([[0, 0], [0.15, 0], [-0.07, h]], 0.016, 0.003);
  const grp = new THREE.Group();
  const rows = o.rows || [
    { z0: 3.05, z1: 4.4, n: 10, h0: 0.13, h1: 0.07 },   // crista dos para-lamas dianteiros (maiores perto do para-brisa)
    { z0: 0.22, z1: 1.08, n: 7, h0: 0.06, h1: 0.11 },    // para-lamas traseiros
  ];
  for (const s of [1, -1]) {
    const sg = sideGroup(s); sg.userData.dir = new THREE.Vector3(s * 0.5, 1, 0);
    for (const r of rows) {
      for (let i = 0; i < r.n; i++) {
        const t = i / (r.n - 1), z = r.z0 + (r.z1 - r.z0) * t, h = r.h0 + (r.h1 - r.h0) * t;
        const x = body.prof(z).W - 0.075, y = body.topY(z, x) - 0.012;
        const b = new THREE.Mesh(blade(h), Mt.black); b.position.set(x - 0.008, y, z); b.rotation.z = -0.28; b.castShadow = true; sg.add(b);
        const lit = new THREE.Mesh(blade(h * 0.62), Mt.spikeLit); lit.position.set(x + 0.006, y + 0.004, z + 0.02); lit.rotation.z = -0.28; lit.scale.set(0.5, 1, 0.8); sg.add(lit);
      }
    }
    grp.add(sg);
  }
  return grp;
}

// 4) capô: elevação central com fendas iluminadas + extratores laterais
function hood(K, o = {}) {
  const { body, bodyMat } = K, Mt = mats();
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, 0);
  if (o.creases) return hoodCreases(K, grp);
  const z0 = 3.05, z1 = 4.3, len = z1 - z0;
  const y0 = body.topY(z0, 0), y1 = body.topY(z1, 0);
  const sec = new THREE.Shape(); sec.moveTo(-0.36, -0.02); sec.lineTo(0.36, -0.02); sec.lineTo(0.2, 0.075); sec.lineTo(-0.2, 0.075); sec.closePath();
  const bg = new THREE.ExtrudeGeometry(sec, { depth: len, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.01, bevelSegments: 2 });
  const bulge = new THREE.Mesh(bg, bodyMat); bulge.castShadow = true;
  const holder = new THREE.Group(); holder.position.set(0, y0 - 0.005, z0); holder.rotation.x = Math.atan2(y0 - y1, len); holder.add(bulge);
  // fendas no topo da elevação (escuras com brilho roxo por baixo)
  for (let q = 0; q < 4; q++) {
    const zz = 0.25 + q * 0.13;
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.004, 0.05), Mt.ledSoft); glow.position.set(0, 0.078, zz); holder.add(glow);
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.03), Mt.black); slat.position.set(0, 0.09, zz + 0.035); slat.rotation.x = -0.5; holder.add(slat);
  }
  // nariz em V da elevação
  const v = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.25, 3), bodyMat); v.rotation.x = Math.PI / 2; v.rotation.y = Math.PI; v.scale.set(1.6, 1, 0.28); v.position.set(0, 0.03, len + 0.1); holder.add(v);
  grp.add(holder);
  // extratores laterais
  for (const s of [1, -1]) {
    const sg = sideGroup(s); sg.userData.dir = new THREE.Vector3(s * 0.4, 1, 0);
    const x = 0.5, za = 3.3, zb = 3.85, ya = body.topY(za, x), yb = body.topY(zb, x);
    const h = new THREE.Group(); h.position.set(x, ya + 0.004, za); h.rotation.x = Math.atan2(ya - yb, zb - za);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.01, zb - za), Mt.hole); base.position.z = (zb - za) / 2; h.add(base);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.003, zb - za - 0.06), Mt.ledSoft); gl.position.set(0, 0.006, (zb - za) / 2); h.add(gl);
    for (let q = 0; q < 6; q++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.008, 0.045), Mt.black); sl.position.set(0, 0.018, 0.05 + q * 0.09); sl.rotation.x = -0.45; h.add(sl); }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 4, 4), Mt.graphite); rim.rotation.x = Math.PI / 2; rim.rotation.z = Math.PI / 4; rim.scale.set(0.17, 0.39, 1); rim.position.set(0, 0.008, (zb - za) / 2); h.add(rim);
    sg.add(h); grp.add(sg);
  }
  return grp;
}

// 5) frente: placa em V com o lobo, splitter com presas, aletas de LED verticais e canards
function frontFascia(K, o = {}) {
  const { body, L, hit, addDecal } = K, Mt = mats();
  const NF = o.fangs ?? 5, FL = o.fangLen ?? 0.09, FR = o.fangR ?? 0.026;
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 0, 1);
  const frontZ = (x, y) => { const h = hit(new THREE.Vector3(x, y, L + 2), new THREE.Vector3(0, 0, -1)); return h ? h.point.z : L - 0.1; };
  // placa em V (nariz) atrás do emblema
  const vz = frontZ(0, 0.5);
  const vShape = new THREE.Shape(); vShape.moveTo(-0.34, 0.1); vShape.lineTo(0.34, 0.1); vShape.lineTo(0.06, -0.16); vShape.lineTo(-0.06, -0.16); vShape.closePath();
  const vg = new THREE.ExtrudeGeometry(vShape, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 });
  const vPlate = new THREE.Mesh(vg, Mt.black); vPlate.position.set(0, 0.5, vz - 0.012); vPlate.rotation.x = -0.35; grp.add(vPlate);
  const vEdge = tubeAlong([[-0.34, 0.6, vz + 0.02], [-0.06, 0.34, vz + 0.035], [0.06, 0.34, vz + 0.035], [0.34, 0.6, vz + 0.02]], 0.006, Mt.led); grp.add(vEdge);
  // emblema do lobo (símbolo oficial, com brilho próprio)
  const sym = TX.IMAGES.sym_desordem;
  if (sym) {
    const c = TX.canvas(256, 256), g = c.getContext('2d'); g.drawImage(sym, 0, 0, 256, 256);
    const t = TX.tex(c);
    const em = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.21), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.05, metalness: 0.6, roughness: 0.3, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.55 }));
    em.position.set(0, 0.5, vz + 0.045); em.rotation.x = -0.35; grp.add(em);
  }
  // splitter com presas
  const Wf = body.prof(L - 0.1).W;
  const sp = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.92, 0.02, 0.26), Mt.black); sp.position.set(0, 0.135, L - 0.05); sp.castShadow = true; grp.add(sp);
  const fang = new THREE.ConeGeometry(FR, FL, 3); fang.rotateX(Math.PI / 2 + 0.6);
  if (NF > 0) for (let q = -NF; q <= NF; q++) { const f = new THREE.Mesh(fang, q % 2 ? Mt.steel : Mt.black); f.position.set(q * Wf * 0.85 / NF, 0.115, L + 0.1); grp.add(f); }
  const lip = new THREE.Mesh(new THREE.BoxGeometry(Wf * 1.8, 0.006, 0.01), Mt.led); lip.position.set(0, 0.147, L + 0.075); grp.add(lip);
  // aletas verticais de LED na entrada inferior
  for (const x of [-0.6, -0.42, -0.2, 0.2, 0.42, 0.6]) {
    const z = frontZ(x, 0.3);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.05), Mt.black); fin.position.set(x, 0.29, z - 0.005); grp.add(fin);
    const lf = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.15, 0.01), Mt.led); lf.position.set(x, 0.29, z + 0.022); grp.add(lf);
  }
  // canards e presas laterais nos cantos do para-choque
  for (const s of [1, -1]) {
    const sg = sideGroup(s); sg.userData.dir = new THREE.Vector3(s * 0.5, 0, 1);
    const zc = L - 0.2, xs = body.sideX(zc, 0.36);
    for (const [y, h] of [[0.33, 0.09], [0.44, 0.07]]) {
      const cn = new THREE.Mesh(plateGeo([[-0.12, 0], [0.12, 0], [0.12, h * 0.4], [-0.08, h]], 0.01, 0), Mt.black);
      cn.position.set(xs - 0.01, y, zc); cn.rotation.y = -0.25; cn.rotation.z = -1.25; cn.scale.set(1, 1, 1); sg.add(cn);
    }
    const ft = new THREE.Mesh(plateGeo([[0, 0], [0.16, 0.0], [0.03, -0.12]], 0.014, 0.003), Mt.steel); ft.position.set(xs - 0.03, 0.26, L - 0.32); sg.add(ft);
    grp.add(sg);
  }
  // emblema decalcado no centro do capô (pequeno, como na folha)
  if (sym && addDecal) {
    const c = TX.canvas(256, 256), g = c.getContext('2d'); g.drawImage(sym, 0, 0, 256, 256);
    addDecal(c, 0, 1.5, L - 0.55, new THREE.Vector3(0, -1, 0), 0.16, 0.16, { metalness: 0.5, roughness: 0.3, emissive: new THREE.Color(0xffffff), emissiveMap: TX.tex(c), emissiveIntensity: 0.4 });
  }
  return grp;
}

// 6) lateral: saias angulares, guelras atrás da roda dianteira e tomada de ar à frente da traseira
function sides(K, o = {}) {
  const { body, flareAt } = K, Mt = mats();
  const NB = o.blades ?? 4, NS = o.slats ?? 3;
  const grp = new THREE.Group();
  for (const s of [1, -1]) {
    const sg = sideGroup(s);
    // saia
    const sk = [[1.42, 0.115], [3.36, 0.115], [3.28, 0.2], [2.4, 0.215], [1.5, 0.2]];
    let xs = 0; for (const [z] of sk) xs = Math.max(xs, body.sideX(z, 0.24));
    const skirt = new THREE.Mesh(plateGeo(sk, 0.055, 0.008), Mt.black); skirt.position.x = xs - 0.03; skirt.castShadow = true; sg.add(skirt);
    for (let q = 0; q < 3; q++) { const w = new THREE.Mesh(plateGeo([[0, 0], [0.18, 0], [0.04, 0.07]], 0.01, 0), Mt.steel); w.position.set(xs + 0.025, 0.2, 1.62 + q * 0.42); sg.add(w); }
    // guelras atrás da roda dianteira
    const zg = K.zF - K.RF - 0.2;
    const gx = body.sideX(zg, 0.52) + flareAt(zg);
    const back = new THREE.Mesh(plateGeo([[zg - 0.16, 0.36], [zg + 0.1, 0.34], [zg + 0.14, 0.7], [zg - 0.1, 0.68]], 0.006, 0), Mt.hole); back.position.x = gx; sg.add(back);
    const glow = new THREE.Mesh(plateGeo([[zg - 0.12, 0.4], [zg + 0.08, 0.38], [zg + 0.1, 0.64], [zg - 0.08, 0.63]], 0.002, 0), Mt.ledSoft); glow.position.x = gx + 0.007; sg.add(glow);
    for (let q = 0; q < NB; q++) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, 0.05), q % 2 && o.litBlades ? Mt.spikeLit : Mt.black);
      bl.position.set(gx + 0.022, 0.52, zg - 0.1 + q * 0.28 / NB); bl.rotation.z = 0; bl.rotation.x = 0.18; bl.rotation.y = 0.5; sg.add(bl);
    }
    if (o.intake !== false) {
      // tomada de ar à frente da roda traseira (colmeia escura com contorno roxo)
      const zi = K.zR + K.RR + 0.28;
      const ip = [[zi - 0.12, 0.34], [zi + 0.22, 0.32], [zi + 0.3, 0.6], [zi + 0.02, 0.64]];
      let ix = 0; for (const [z, y] of ip) ix = Math.max(ix, body.sideX(z, y) + flareAt(z));
      const intake = new THREE.Mesh(plateGeo(ip, 0.008, 0), Mt.hole); intake.position.x = ix; sg.add(intake);
      sg.add(tubeAlong([...ip, ip[0]].map(([z, y]) => [ix + 0.012, y, z]), 0.006, Mt.led));
      for (let q = 0; q < NS; q++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.26, 0.012), q % 2 && o.litBlades ? Mt.led : Mt.graphite); f.position.set(ix + 0.012, 0.48, zi - 0.06 + q * 0.3 / NS); f.rotation.x = -0.25; sg.add(f); }
    }
    grp.add(sg);
  }
  return grp;
}

// 7) asa traseira: plano principal, pescoços de cisne e placas laterais com o lobo
function rearWing(K) {
  const { body } = K, Mt = mats();
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, -0.6);
  const zc = 0.1, deck = body.prof(0.45).top, yW = deck + 0.42;
  const span = body.prof(zc).W * 2 * 0.98, chord = 0.36;
  const af = new THREE.Shape();
  af.moveTo(0, 0); af.bezierCurveTo(chord * 0.15, 0.05, chord * 0.6, 0.045, chord, 0.012); af.lineTo(chord, -0.004); af.bezierCurveTo(chord * 0.6, 0.01, chord * 0.2, -0.016, 0, 0);
  const wg = new THREE.ExtrudeGeometry(af, { depth: span, bevelEnabled: false, curveSegments: 14 });
  wg.translate(-chord * 0.5, 0, -span / 2); wg.rotateY(Math.PI / 2);
  const wing = new THREE.Mesh(wg, Mt.black); wing.position.set(0, yW, zc); wing.rotation.x = 0.1; wing.castShadow = true; grp.add(wing);
  const gurney = new THREE.Mesh(new THREE.BoxGeometry(span, 0.025, 0.006), Mt.graphite); gurney.position.set(0, yW + 0.03, zc - chord * 0.5); grp.add(gurney);
  const ledE = new THREE.Mesh(new THREE.BoxGeometry(span * 0.96, 0.006, 0.006), Mt.led); ledE.position.set(0, yW + 0.045, zc - chord * 0.5 + 0.004); grp.add(ledE);
  // placas laterais: textura com o símbolo do lobo e contorno roxo
  const ep = [[-0.2, -0.14], [0.26, -0.2], [0.34, 0.02], [0.18, 0.24], [-0.22, 0.17]];
  const zmin = -0.22, zmax = 0.34, ymin = -0.2, ymax = 0.24;
  const c = TX.canvas(256, 256), g = c.getContext('2d'), ce = TX.canvas(256, 256), ge = ce.getContext('2d');
  g.fillStyle = '#0d0e13'; g.fillRect(0, 0, 256, 256); ge.fillStyle = '#000'; ge.fillRect(0, 0, 256, 256);
  const toPx = ([z, y]) => [(z - zmin) / (zmax - zmin) * 256, (1 - (y - ymin) / (ymax - ymin)) * 256];
  for (const ctx of [g, ge]) { ctx.strokeStyle = ctx === g ? LILAC : '#fff'; ctx.lineWidth = 7; ctx.beginPath(); ep.forEach((p, i) => { const [px, py] = toPx(p); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); ctx.stroke(); }
  const sym = TX.IMAGES.sym_desordem; if (sym) { g.drawImage(sym, 78, 60, 110, 110); ge.globalAlpha = 0.6; ge.drawImage(sym, 78, 60, 110, 110); }
  const epTex = TX.tex(c), epE = TX.tex(ce);
  // UV da face = coordenadas absolutas (z, y) da forma: mapeia o retângulo da placa para [0,1]
  const Z0 = zc + zmin, Y0 = yW + ymin;
  for (const t of [epTex, epE]) { t.repeat.set(1 / (zmax - zmin), 1 / (ymax - ymin)); t.offset.set(-Z0 / (zmax - zmin), -Y0 / (ymax - ymin)); }
  const epMat = new THREE.MeshStandardMaterial({ map: epTex, emissive: 0xffffff, emissiveMap: epE, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.35 });
  for (const s of [1, -1]) {
    const sg = sideGroup(s); sg.userData.dir = new THREE.Vector3(s, 0.6, -0.4);
    const plate = new THREE.Mesh(plateGeo(ep.map(([z, y]) => [zc + z, yW + y]), 0.014, 0), epMat); plate.position.x = span / 2 - 0.004; plate.castShadow = true; sg.add(plate);
    // pescoço de cisne: sai do deck, sobe e prende por cima do plano
    const nx = span * 0.24, neck = new THREE.Shape();
    neck.moveTo(0.38, deck - 0.02); neck.bezierCurveTo(0.3, deck + 0.18, 0.18, yW + 0.12, 0.02, yW + 0.07);
    neck.lineTo(-0.05, yW + 0.07); neck.bezierCurveTo(0.12, yW + 0.03, 0.2, deck + 0.14, 0.24, deck - 0.02); neck.closePath();
    const ng = new THREE.ExtrudeGeometry(neck, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
    ng.rotateY(-Math.PI / 2); ng.translate(0.011, 0, 0);
    const nm = new THREE.Mesh(ng, Mt.black); nm.position.set(nx, 0, zc - 0.04); sg.add(nm);
    const nl = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.2, 0.004), Mt.led); nl.position.set(nx + 0.016, deck + 0.14, zc + 0.24); nl.rotation.x = 0.7; sg.add(nl);
    grp.add(sg);
  }
  return grp;
}

// 8) traseira: difusor com aletas de LED, barra de luz roxa e molduras dos escapes
function rearFascia(K, o = {}) {
  const { body, hit, m } = K, Mt = mats();
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, -0.2, -1);
  const rearZ = (x, y) => { const h = hit(new THREE.Vector3(x, y, -2), new THREE.Vector3(0, 0, 1)); return h ? h.point.z : 0.05; };
  const Wd = body.prof(0.2).W;
  const base = new THREE.Mesh(new THREE.BoxGeometry(Wd * 1.6, 0.02, 0.5), Mt.black); base.position.set(0, 0.135, 0.22); base.rotation.x = -0.12; grp.add(base);
  for (let q = -4; q <= 4; q++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.17, 0.48), Mt.black); fin.position.set(q * Wd * 0.17, 0.2, 0.2); fin.rotation.x = 0.16; grp.add(fin);
    if (Math.abs(q) <= 3) { const lf = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.2, 0.012), Mt.led); lf.position.set(q * Wd * 0.17, 0.25, -0.04); grp.add(lf); }
  }
  if (o.fangs) {
    // presas de LED apontando para baixo sob o para-choque (CAÇADOR)
    const fg = new THREE.ConeGeometry(0.022, 0.16, 3); fg.rotateX(Math.PI);
    for (let q = -3; q <= 3; q++) { const f = new THREE.Mesh(fg, q % 2 ? Mt.led : Mt.spikeLit); f.position.set(q * Wd * 0.2, 0.2, -0.02); grp.add(f); }
  }
  // barra de luz roxa sob as lanternas
  const ty = m.lights.tail.y - 0.11, tz = rearZ(0, ty);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.014, 0.012), Mt.led); bar.position.set(0, ty, tz - 0.006); grp.add(bar);
  // molduras dos pares de escapes
  for (const s of [1, -1]) {
    const ex = m.exhaust.filter((e) => Math.sign(e.x) === s);
    if (!ex.length) continue;
    const cx = ex.reduce((a, e) => a + e.x, 0) / ex.length, y = ex[0].y;
    const fr = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(ex[0].x - ex[ex.length - 1].x) + 0.15, 0.13, 0.02), Mt.graphite); fr.position.set(cx, y, rearZ(cx, y) - 0.012); grp.add(fr);
  }
  return grp;
}

// 9) interior: iluminação ambiente roxa, símbolo no volante, faixas nos bancos, painel roxo
function cabinTrim(K) {
  const { body, m, car, interior } = K, Mt = mats();
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1.4, 0);
  const c = m.cabin, zDash = c.wsBase - 0.22, beltY = body.prof(zDash).belt, Wi = body.prof(zDash).W - 0.12;
  const dashLed = new THREE.Mesh(new THREE.BoxGeometry(Wi * 1.8, 0.006, 0.006), Mt.led); dashLed.position.set(0, beltY + 0.03, zDash - 0.19); grp.add(dashLed);
  for (const s of [1, -1]) {
    const pts = []; for (let q = 0; q <= 6; q++) { const z = zDash - 1.1 + q * 0.18; pts.push([s * (body.prof(z).W - 0.17), beltY - 0.07, z]); }
    grp.add(tubeAlong(pts, 0.004, Mt.led));
  }
  const seatY = car.dims.clearance + 0.18;
  for (const sx of [0.37, -0.37]) {
    const g = new THREE.Group(); g.position.set(sx, seatY, zDash - 0.85);
    for (const ox of [-0.11, 0.11]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.5, 0.006), Mt.ledSoft); st.position.set(ox, 0.32, -0.236); st.rotation.x = -0.22; g.add(st); }
    grp.add(g);
  }
  // painel de instrumentos roxo
  interior?.traverse((o) => { if (o.isMesh && o.material?.isMeshBasicMaterial && o.material.color.getHex() === 0x39d8ff) o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(VIOLET).multiplyScalar(1.4) }); });
  // símbolo no centro do volante (segue o giro do volante)
  const sym = TX.IMAGES.sym_desordem, wheel = interior?.userData.wheel;
  if (sym && wheel) {
    const cc = TX.canvas(128, 128); cc.getContext('2d').drawImage(sym, 0, 0, 128, 128);
    const t = TX.tex(cc);
    const hub = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    hub.position.set(0, 0, -0.02); hub.rotation.y = Math.PI; wheel.add(hub);
  }
  return grp;
}

// 4b) capô do CAÇADOR: vincos em V (cabeça de lobo), entradas de ar e extratores
function hoodCreases(K, grp) {
  const { body } = K, Mt = mats();
  const ridge = (xa, za, xb, zb, h, mat) => {
    const len = Math.hypot(xb - xa, zb - za), ya = body.topY(za, xa), yb = body.topY(zb, xb);
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.03, h, len), mat);
    g.position.set((xa + xb) / 2, (ya + yb) / 2 + h / 2 - 0.006, (za + zb) / 2);
    g.rotation.y = Math.atan2(xb - xa, zb - za); g.rotation.x = Math.atan2(ya - yb, len);
    return g;
  };
  for (const s of [1, -1]) {
    // dois vincos em V convergindo para o nariz + filete roxo
    grp.add(ridge(s * 0.5, 3.0, s * 0.08, 4.45, 0.035, Mt.black));
    grp.add(ridge(s * 0.62, 3.1, s * 0.3, 4.3, 0.025, Mt.graphite));
    const l = ridge(s * 0.49, 3.02, s * 0.09, 4.43, 0.006, Mt.led); l.position.y += 0.036; grp.add(l);
    // entrada de ar no capô (escura com brilho)
    const sg = sideGroup(s); sg.userData.dir = new THREE.Vector3(s * 0.4, 1, 0);
    const x = 0.36, za = 3.5, zb = 3.95, ya = body.topY(za, x), yb = body.topY(zb, x);
    const h = new THREE.Group(); h.position.set(x, ya + 0.004, za); h.rotation.x = Math.atan2(ya - yb, zb - za);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.01, zb - za), Mt.hole); base.position.z = (zb - za) / 2; h.add(base);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.003, zb - za - 0.06), Mt.ledSoft); gl.position.set(0, 0.006, (zb - za) / 2); h.add(gl);
    for (let q = 0; q < 5; q++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.008, 0.04), Mt.black); sl.position.set(0, 0.016, 0.05 + q * 0.09); sl.rotation.x = -0.5; h.add(sl); }
    sg.add(h); grp.add(sg);
  }
  return grp;
}

// 5b) sobrancelhas de lobo sobre os faróis (CAÇADOR): placas angulares pretas com LED
function wolfBrows(K) {
  const { L, m, hit } = K, Mt = mats();
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 0.4, 1);
  const hl = m.lights.head;
  for (const s of [1, -1]) {
    const sg = sideGroup(s); sg.userData.dir = new THREE.Vector3(s * 0.4, 0.4, 1);
    const x0 = hl.x - hl.w * 0.55, x1 = hl.x + hl.w * 0.5, y = hl.y + hl.h * 0.75;
    const z0 = (hit(new THREE.Vector3(x0, y, L + 2), new THREE.Vector3(0, 0, -1))?.point.z ?? L - 0.2);
    const z1 = (hit(new THREE.Vector3(x1, y + 0.05, L + 2), new THREE.Vector3(0, 0, -1))?.point.z ?? L - 0.4);
    const len = Math.hypot(x1 - x0, z1 - z0, 0.05);
    const br = new THREE.Mesh(new THREE.BoxGeometry(len, 0.025, 0.07), Mt.black);
    br.position.set((x0 + x1) / 2, y + 0.025, (z0 + z1) / 2 + 0.01); br.rotation.y = Math.atan2(z0 - z1, x1 - x0); br.rotation.z = 0.12; sg.add(br);
    const led = new THREE.Mesh(new THREE.BoxGeometry(len * 0.95, 0.006, 0.006), Mt.led);
    led.position.copy(br.position); led.position.y -= 0.016; led.position.z += 0.03; led.rotation.copy(br.rotation); sg.add(led);
    grp.add(sg);
  }
  return grp;
}

// 6b) espinhos dorsais e aletas fixas no teto
function roofFins(K, o = {}) {
  const { body, m } = K, Mt = mats();
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1.2, 0);
  const fin = (h, len) => plateGeo([[0, 0], [len, 0], [-len * 0.35, h]], 0.014, 0.003);
  if (o.dorsal) {
    // fileira central do teto ao deck (juba)
    const z0 = m.cabin.wsTop - 0.15, z1 = 0.35, n = o.dorsal;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), z = z0 + (z1 - z0) * t, h = 0.06 + 0.07 * Math.sin(Math.PI * t);
      const f = new THREE.Mesh(fin(h, 0.16), i % 2 ? Mt.spikeLit : Mt.black);
      f.position.set(-0.007, body.topY(z, 0) - 0.008, z - 0.06); f.castShadow = true; grp.add(f);
    }
  }
  // aletas fixas nas bordas do teto
  for (const s of [1, -1]) {
    const sg = sideGroup(s); sg.userData.dir = new THREE.Vector3(s * 0.3, 1.2, 0);
    const xs = (o.edgeX ?? 0.42), zA = m.cabin.roofRear + 0.1, zB = m.cabin.wsTop - 0.1;
    const f = new THREE.Mesh(plateGeo([[zA, 0], [zB, 0], [zB - 0.1, 0.045], [zA - 0.12, 0.03]], 0.012, 0.002), Mt.black);
    f.position.set(xs, body.topY((zA + zB) / 2, xs) - 0.012, 0); sg.add(f);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, zB - zA - 0.15), Mt.led); l.position.set(xs + 0.016, body.topY((zA + zB) / 2, xs) + 0.02, (zA + zB) / 2 - 0.03); sg.add(l);
    grp.add(sg);
  }
  return grp;
}

// 7b) Predator Wings: aerofólio segmentado e ativo (3 segmentos giram com o ângulo da física)
function predatorWing(K) {
  const { body } = K, Mt = mats();
  const grp = new THREE.Group(); grp.userData.dir = new THREE.Vector3(0, 1, -0.6);
  const zc = 0.12, deck = body.prof(0.45).top, yW = deck + 0.36;
  const span = body.prof(zc).W * 2 * 1.02, chord = 0.32, seg = [[-0.5, -0.17], [-0.17, 0.17], [0.17, 0.5]];
  const af = (c) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(c * 0.15, 0.045, c * 0.6, 0.04, c, 0.01); s.lineTo(c, -0.004); s.bezierCurveTo(c * 0.6, 0.008, c * 0.2, -0.014, 0, 0); return s; };
  const pivots = [];
  for (const [a, b] of seg) {
    const w = (b - a) * span - 0.03;
    const g = new THREE.ExtrudeGeometry(af(chord), { depth: w, bevelEnabled: false, curveSegments: 12 });
    g.translate(-chord * 0.35, 0, -w / 2); g.rotateY(Math.PI / 2);
    const pv = new THREE.Group(); pv.position.set((a + b) / 2 * span, yW + (a === -0.17 ? 0.03 : 0), zc);
    const wm = new THREE.Mesh(g, Mt.black); wm.castShadow = true; pv.add(wm);
    const le = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.005, 0.005), Mt.led); le.position.set(0, 0.03, -chord * 0.62); pv.add(le);
    grp.add(pv); pivots.push(pv);
  }
  // placas laterais em garra com o lobo (reaproveita a textura do Apocalipse via rearWing não: desenho próprio)
  const ep = [[-0.24, -0.16], [0.3, -0.12], [0.44, 0.3], [0.2, 0.12], [-0.12, 0.2]];
  const zmin = -0.24, zmax = 0.44, ymin = -0.16, ymax = 0.3;
  const c = TX.canvas(256, 256), g = c.getContext('2d'), ce = TX.canvas(256, 256), ge = ce.getContext('2d');
  g.fillStyle = '#0a0a0d'; g.fillRect(0, 0, 256, 256); ge.fillStyle = '#000'; ge.fillRect(0, 0, 256, 256);
  const toPx = ([z, y]) => [(z - zmin) / (zmax - zmin) * 256, (1 - (y - ymin) / (ymax - ymin)) * 256];
  for (const ctx of [g, ge]) { ctx.strokeStyle = ctx === g ? '#e000ff' : '#fff'; ctx.lineWidth = 8; ctx.beginPath(); ep.forEach((p, i) => { const [px, py] = toPx(p); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); ctx.stroke(); }
  const sym = TX.IMAGES.sym_desordem; if (sym) { g.drawImage(sym, 70, 70, 100, 100); ge.globalAlpha = 0.6; ge.drawImage(sym, 70, 70, 100, 100); }
  const Z0 = zc + zmin, Y0 = yW + ymin, epTex = TX.tex(c), epE = TX.tex(ce);
  for (const t of [epTex, epE]) { t.repeat.set(1 / (zmax - zmin), 1 / (ymax - ymin)); t.offset.set(-Z0 / (zmax - zmin), -Y0 / (ymax - ymin)); }
  const epMat = new THREE.MeshStandardMaterial({ map: epTex, emissive: 0xffffff, emissiveMap: epE, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.35 });
  for (const s of [1, -1]) {
    const sg = sideGroup(s); sg.userData.dir = new THREE.Vector3(s, 0.6, -0.4);
    const plate = new THREE.Mesh(plateGeo(ep.map(([z, y]) => [zc + z, yW + y]), 0.014, 0), epMat); plate.position.x = span / 2 - 0.004; plate.castShadow = true; sg.add(plate);
    // suportes em pescoço de cisne
    const nx = span * 0.2, neck = new THREE.Shape();
    neck.moveTo(0.4, deck - 0.02); neck.bezierCurveTo(0.32, deck + 0.16, 0.2, yW + 0.1, 0.04, yW + 0.06);
    neck.lineTo(-0.03, yW + 0.06); neck.bezierCurveTo(0.14, yW + 0.02, 0.22, deck + 0.12, 0.26, deck - 0.02); neck.closePath();
    const ng = new THREE.ExtrudeGeometry(neck, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
    ng.rotateY(-Math.PI / 2); ng.translate(0.011, 0, 0);
    const nm = new THREE.Mesh(ng, Mt.black); nm.position.set(nx, 0, zc - 0.04); sg.add(nm);
    grp.add(sg);
  }
  grp.userData.pivots = pivots;
  return grp;
}

// ======================================================================= MONTADOR
export const DESORDEM_COMPONENTS = [
  ['Para-lamas blindados', fenderArmor],
  ['Placas rebitadas', armorPanels],
  ['Espinhos (juba)', spikes],
  ['Capô e extratores', hood],
  ['Frente: nariz, splitter e LEDs', frontFascia],
  ['Laterais: saias, guelras e tomadas', sides],
  ['Asa traseira pescoço de cisne', rearWing],
  ['Traseira: difusor e escapes', rearFascia],
  ['Interior roxo', cabinTrim],
  ['Aletas fixas do teto', (K) => roofFins(K, { edgeX: 0.46 })],
];

export const CACADOR_COMPONENTS = [
  ['Para-lamas blindados (garras)', (K) => fenderArmor(K, { ro: 0.075, teeth: 0.035, n: 13 })],
  ['Placas segmentadas', (K) => armorPanels(K, { plates: [
    [[1.85, 0.25], [2.8, 0.25], [2.88, 0.38], [1.92, 0.4]],
    [[4.15, 0.3], [4.55, 0.33], [4.5, 0.55], [4.22, 0.6]],
    [[0.1, 0.33], [0.5, 0.31], [0.53, 0.58], [0.16, 0.62]],
  ] })],
  ['Espinhos laterais', (K) => spikes(K, { rows: [
    { z0: 2.95, z1: 4.4, n: 13, h0: 0.14, h1: 0.06 },
    { z0: 0.2, z1: 1.15, n: 9, h0: 0.06, h1: 0.13 },
  ] })],
  ['Espinhos dorsais e aletas do teto', (K) => roofFins(K, { dorsal: 9, edgeX: 0.44 })],
  ['Capô com vincos em V', (K) => hood(K, { creases: true })],
  ['Frente: cabeça de lobo e presas', (K) => frontFascia(K, { fangs: 7, fangLen: 0.14, fangR: 0.024 })],
  ['Sobrancelhas de lobo', wolfBrows],
  ['Laterais: saias e lâminas', (K) => sides(K, { blades: 6, slats: 5, litBlades: true, intake: false })],
  ['Predator Wings (aerofólio segmentado ativo)', predatorWing],
  ['Traseira: difusor e presas de LED', (K) => rearFascia(K, { fangs: true })],
  ['Interior roxo', cabinTrim],
];

// DESINTEGRAÇÃO (3ª geração): carroceria preta LISA — sem placas rebitadas nem espinhos; olhos e sobrancelhas
// violetas, capô com vincos, laterais com lâminas iluminadas, asa ativa elevada (Void Aero), difusor segmentado
export const DESINTEGRACAO_COMPONENTS = [
  ['Capô liso com vincos', (K) => hood(K, { creases: true })],
  ['Frente: boca de lobo e splitter', (K) => frontFascia(K, { fangs: 0 })],
  ['Sobrancelhas de lobo', wolfBrows],
  ['Laterais: saias e lâminas violetas', (K) => sides(K, { blades: 4, slats: 4, litBlades: true, intake: true })],
  ['Void Aero (asa ativa elevada)', predatorWing],
  ['Traseira: difusor segmentado e 4 escapes', (K) => rearFascia(K, {})],
  ['Interior preto e violeta', cabinTrim],
];
export function buildDesintegracaoKit(ctx) { return assembleKit(ctx, DESINTEGRACAO_COMPONENTS, 'desintegracao', '#9b30ff'); }
export function buildCacadorKit(ctx) { return assembleKit(ctx, CACADOR_COMPONENTS, 'cacador', '#b000ff'); }
export function buildDesordemKit(ctx) { return assembleKit(ctx, DESORDEM_COMPONENTS, 'desordem', '#a64dff'); }

function assembleKit(ctx, COMPONENTS, id, ledHex) {
  const { car, body, model, paint } = ctx, m = car.model;
  M = makeMats(ledHex);
  const flareAt = (z) => { let f = 0; for (const a of body.arches) f += m.flare * Math.exp(-(((z - a.z) / (a.r * 1.3)) ** 2)); return f; };
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(paint.color), metalness: 0.3, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.25, envMapIntensity: 0.8 });
  const K = {
    ...ctx, m, L: car.dims.length, flareAt, bodyMat,
    zF: body.ohR + car.dims.wheelbase, zR: body.ohR, RF: car.wheelF.R, RR: car.wheelR.R,
  };
  const root = new THREE.Group(); root.name = 'kit:' + id;
  const parts = [];
  for (const [name, fn] of COMPONENTS) {
    const g = fn(K); g.name = 'componente:' + name;
    root.add(g); parts.push({ name, group: g });
  }
  model.add(root);
  root.traverse((o) => { if (o.isMesh) o.castShadow = o.castShadow || false; });
  // objetos com direção de explosão: o próprio componente ou suas metades laterais
  const movers = [];
  root.traverse((o) => { if (o.userData.dir) movers.push({ o, base: o.position.clone(), dir: o.userData.dir.clone().normalize() }); });
  const Mt = mats(), ledBase = Mt.led.color.clone(), softBase = Mt.ledSoft.color.clone();
  const wingPivots = []; root.traverse((o) => { if (o.userData.pivots) wingPivots.push(...o.userData.pivots); });
  return {
    root, parts,
    explode(k) { for (const mv of movers) mv.o.position.copy(mv.base).addScaledVector(mv.dir, k); },
    setLOD(level) { root.traverse((o) => { if (o.userData.detail) o.visible = level < 2; }); },
    // iluminação violeta cresce com a entrada do modo especial; aerofólio segmentado segue o ângulo físico
    update(v, dt, t) {
      const r = v ? (v.modeRamp || 0) : 0;
      const k = 1 + r * (0.4 + 0.45 * Math.sin((v?.time || 0) * 14));
      Mt.led.color.copy(ledBase).multiplyScalar(k); Mt.ledSoft.color.copy(softBase).multiplyScalar(k);
      if (wingPivots.length) {
        const ang = v ? (v.wingAngle || 0) : (car.aero.wingBase || 0);
        wingPivots.forEach((p, i) => { p.rotation.x = -(ang * (i === 1 ? 1 : 1.15)) * Math.PI / 180; });
      }
    },
  };
}

// ======================================================================= PINTURA ORIGINAL (textura UV)
// placas de aço pintadas, raios roxos, lobo rosnando, DESORDEM / APOCALIPSE e "///"; capô com V roxos
export function drawDesordemLivery(g, car, paint, U, V, h) {
  const m = car.model, L = car.dims.length, Wc = g.canvas.width, Hc = g.canvas.height;
  const { sideText, sideImage, zigzag, K3 } = h;
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const steel = (pts, side) => {
    const P = pts.map(([z, k]) => [U(z), V(k, side)]);
    const ys = P.map((p) => p[1]), gr = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
    gr.addColorStop(0, '#9aa1ab'); gr.addColorStop(0.5, '#5d636c'); gr.addColorStop(1, '#7e858f');
    g.fillStyle = gr; poly(P); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 4; poly(P); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 18; i++) { const a = P[0], b = P[2]; const x = a[0] + (b[0] - a[0]) * Math.random(), y = a[1] + (b[1] - a[1]) * Math.random(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20 + Math.random() * 40, y + (Math.random() - 0.5) * 4); g.stroke(); }
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(2, Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 34)); for (let q = 0; q < n; q++) { const t = (q + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(x + 1.5, y + 1.5, 4, 0, 7); g.fill(); g.fillStyle = '#d6dbe2'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); } }
  };
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const side of [1, -1]) {
    // placas de aço sobre os para-lamas e na traseira (sob os componentes 3D)
    steel([[3.2, 3.0], [4.55, 3.2], [4.45, K3 - 0.6], [3.55, K3 - 0.4]], side);
    steel([[0.15, 3.1], [1.05, 3.0], [1.2, K3 - 0.5], [0.25, K3 - 0.6]], side);
    steel([[1.85, 0.6], [2.9, 0.6], [2.98, 2.3], [1.95, 2.5]], side);
    // raios roxos
    seed = 7;
    for (let q = 0; q < 6; q++) {
      const z0 = 0.3 + rnd() * (L - 0.8), k0 = 1.6 + rnd() * 5, pts = [];
      let z = z0, k = k0; for (let s = 0; s < 6; s++) { pts.push([U(z), V(k, side)]); z += 0.12 + rnd() * 0.18; k += (rnd() - 0.5) * 2.2; }
      zigzag(g, pts, VIOLET, 3 + rnd() * 3);
    }
    // lobo rosnando sobre a porta traseira/coluna (cabeça para a frente)
    const wolf = TX.IMAGES.decal_desordem;
    if (wolf) { g.save(); g.filter = 'brightness(1.55) contrast(1.1)'; sideImage(g, side, wolf, U(1.5), (V(0.7, side) + V(K3 - 0.1, side)) / 2, U(1.3), Math.abs(V(K3 - 0.1, side) - V(0.7, side))); g.restore(); }
    // letreiro
    sideText(g, side, 'DESORDEM', U(2.5), V(5.4, side), 46, '#e9edf2');
    sideText(g, side, 'APOCALIPSE', U(2.5), V(4.1, side), 30, '#b45cff');
    sideText(g, side, '///', U(3.0), V(2.7, side), 54, '#a64dff');
  }
  // capô: dois V roxos apontando para a frente + raio central
  const cy = Hc * 0.5;
  g.lineCap = 'round';
  for (const [o, w] of [[0.07, 9], [0.12, 6]]) {
    zigzag(g, [[U(m.hoodRear + 0.15), cy - Hc * o], [U(L - 0.45), cy], [U(m.hoodRear + 0.15), cy + Hc * o]], VIOLET, w);
  }
  zigzag(g, [[U(m.hoodRear + 0.3), cy], [U(m.hoodRear + 0.6), cy + 18], [U(m.hoodRear + 0.85), cy - 14], [U(m.hoodRear + 1.1), cy + 10]], LILAC, 4);
  // teto preto fosco com faixa central grafite
  g.fillStyle = 'rgba(30,32,38,.8)'; g.fillRect(U(m.cabin.roofRear), cy - 22, U(m.cabin.wsTop) - U(m.cabin.roofRear), 44);
}

// ======================================================================= PINTURA ORIGINAL — CAÇADOR
// preto abissal fosco, placas segmentadas de titânio, grafismo de simbionte (riscos roxos afiados),
// marcas de garra atrás da roda dianteira, lobo negro na porta traseira, DESORDEM / CAÇADOR e "V8"
export function drawCacadorLivery(g, car, paint, U, V, h) {
  const m = car.model, L = car.dims.length, Hc = g.canvas.height;
  const { sideText, sideImage, K3 } = h;
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const VIO = '#a000ff', HOT = '#e000ff';
  const plate = (pts, side) => {
    const P = pts.map(([z, k]) => [U(z), V(k, side)]), ys = P.map((p) => p[1]);
    const gr = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys)); gr.addColorStop(0, '#a8a8b2'); gr.addColorStop(0.55, '#55555e'); gr.addColorStop(1, '#7b7b86');
    g.fillStyle = gr; poly(P); g.fill(); g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 4; poly(P); g.stroke();
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(2, Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40)); for (let q = 0; q < n; q++) { const t = (q + 0.5) / n; g.fillStyle = '#d5d6dc'; g.beginPath(); g.arc(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 3, 0, 7); g.fill(); } }
  };
  // risco afiado (lâmina de simbionte): faixa que afina até a ponta, com brilho
  const blade = (pts, w, col) => {
    g.save(); g.shadowColor = col; g.shadowBlur = 16; g.fillStyle = col; g.beginPath();
    pts.forEach(([x, y], i) => { const ww = w * (1 - i / (pts.length - 1)) + 1.5; i ? g.lineTo(x, y - ww) : g.moveTo(x, y - ww); });
    for (let i = pts.length - 1; i >= 0; i--) { const [x, y] = pts[i]; const ww = w * (1 - i / (pts.length - 1)) + 1.5; g.lineTo(x, y + ww); }
    g.closePath(); g.fill(); g.restore();
  };
  for (const side of [1, -1]) {
    plate([[3.3, 3.2], [4.5, 3.4], [4.4, K3 - 0.7], [3.6, K3 - 0.5]], side);
    plate([[0.15, 3.2], [1.0, 3.1], [1.12, K3 - 0.6], [0.25, K3 - 0.7]], side);
    plate([[2.0, 0.7], [2.75, 0.7], [2.82, 2.0], [2.06, 2.2]], side);
    // grafismo de simbionte: lâminas roxas varrendo da frente para trás
    const S = [[4.5, 2.2, 1.0, 5.2, 12], [4.2, 1.4, 0.4, 3.4, 9], [3.6, 4.8, 1.3, 6.8, 7], [2.2, 1.2, 0.2, 2.6, 8], [1.5, 5.6, 0.3, 6.6, 6]];
    for (const [z0, k0, z1, k1, w] of S) {
      const pts = []; for (let q = 0; q <= 10; q++) { const t = q / 10; pts.push([U(z0 + (z1 - z0) * t), V(k0 + (k1 - k0) * t + Math.sin(t * 9) * 0.35, side)]); }
      blade(pts, w, w > 8 ? VIO : HOT);
    }
    // marcas de garra (3 rasgos) atrás da roda dianteira
    for (let q = 0; q < 3; q++) {
      const z = 3.15 - q * 0.11, pts = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([U(z - 0.22 * t), V(6.4 - 4.4 * t, side)]); }
      blade(pts, 10, HOT);
    }
    // lobo negro na porta traseira (cabeça para a frente)
    const wolf = TX.IMAGES.decal_desordem;
    if (wolf) { g.save(); g.filter = 'brightness(1.45) contrast(1.15) hue-rotate(10deg)'; sideImage(g, side, wolf, U(1.72), (V(0.6, side) + V(K3 - 0.05, side)) / 2, U(1.3), Math.abs(V(K3 - 0.05, side) - V(0.6, side))); g.restore(); }
    sideText(g, side, 'DESORDEM', U(2.4), V(5.5, side), 46, '#eceef2');
    sideText(g, side, 'CAÇADOR', U(2.4), V(4.2, side), 32, HOT);
    sideText(g, side, 'V8', U(3.62), V(2.4, side), 40, '#d8dbe2');
  }
  // capô: vincos pintados e lâminas convergindo para o nariz
  const cy = Hc * 0.5;
  for (const o of [0.06, 0.1]) for (const sgn of [-1, 1]) blade([[U(m.hoodRear + 0.1), cy + sgn * Hc * o], [U(L - 0.6), cy + sgn * Hc * 0.02], [U(L - 0.3), cy]], 6, VIO);
  g.fillStyle = 'rgba(53,52,59,.85)'; g.fillRect(U(m.cabin.roofRear), cy - 18, U(m.cabin.wsTop) - U(m.cabin.roofRear), 36);
}

// ======================================================================= PINTURA ORIGINAL — DESINTEGRAÇÃO
// preto liso, lobo lateral com chamas roxas, DESORDEM / DESINTEGRAÇÃO e "/// V16"
export function drawDesintegracaoLivery(g, car, paint, U, V, h) {
  const m = car.model, L = car.dims.length, Hc = g.canvas.height;
  const { sideText, sideImage, zigzag, K3 } = h;
  for (const side of [1, -1]) {
    const fl = TX.IMAGES.flames_desordem;
    if (fl) { g.save(); g.globalAlpha = 0.95; sideImage(g, side, fl, U(L * 0.33), (V(0.6, side) + V(K3 - 0.4, side)) / 2, U(L * 0.55), Math.abs(V(K3 - 0.4, side) - V(0.6, side))); g.restore(); }
    const wolf = TX.IMAGES.decal_desordem;
    if (wolf) { g.save(); g.filter = 'brightness(1.5) contrast(1.1)'; sideImage(g, side, wolf, U(L * 0.62), (V(1.2, side) + V(K3 - 0.2, side)) / 2, U(1.1), Math.abs(V(K3 - 0.2, side) - V(1.2, side))); g.restore(); }
    zigzag(g, [[U(0.2), V(1.3, side)], [U(L - 0.3), V(1.3, side)]], VIOLET, 4);
    sideText(g, side, 'DESORDEM', U(L * 0.83), V(5.6, side), 40, '#e9edf2');
    sideText(g, side, 'DESINTEGRAÇÃO', U(L * 0.83), V(4.4, side), 24, LILAC);
    sideText(g, side, '/// V16', U(L * 0.2), V(5.2, side), 40, VIOLET);
  }
  const cy = Hc * 0.5;
  for (const o of [0.05, 0.09]) for (const sgn of [-1, 1]) zigzag(g, [[U(m.hoodRear + 0.15), cy + sgn * Hc * o], [U(L - 0.4), cy + sgn * Hc * 0.015]], VIOLET, 5);
}
