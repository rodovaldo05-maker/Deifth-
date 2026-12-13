// TITÃ INVOKAR — modelo (ref_invokar_folha_definitiva_v1): quadrúpede mecânico com armadura prata/grafite,
// núcleo vermelho-alaranjado no peito, garras, cabeça dracônica com mandíbula articulada, cauda segmentada e
// placas dorsais. Peças rígidas independentes presas a ossos; peças móveis (mandíbula, garras, placas dorsais,
// radiadores, escotilhas de mísseis, pétalas do núcleo) têm pivô próprio. Detalhes fixos de cada osso são
// mesclados por material (desempenho), mantendo as peças geometricamente separadas.
// Coordenadas em metros, pose neutra quadrúpede, frente = +Z, esquerda = +X. Rotação de repouso = identidade
// em todos os ossos (geometria criada em coordenadas de mundo de repouso).
// Escala medida (pose neutra): 15,2 m de comprimento, 7,4 m de largura, dorso ~6 m, cauda erguida até 10,8 m.
import * as THREE from 'three';
import * as H from '../render/hs.js';
import * as G from '../render/geo.js';
import { hardSurface } from '../render/materials.js';
import { V3, Q, basisQuat } from '../core/math.js';

const P = (x, y, z) => new V3(x, y, z);
const DOWN = P(0, -1, 0), FWD = P(0, 0, 1);
export const SIDES = [['L', 1], ['R', -1]];

// ---------- esqueleto (posições de repouso em mundo) ----------
export const REST = {
  hips: P(0, 4.4, -2.6), spine1: P(0, 4.55, -1.3), spine2: P(0, 4.75, 0.1), chest: P(0, 4.9, 1.6),
  neck1: P(0, 5.5, 3.0), neck2: P(0, 5.82, 3.75), head: P(0, 5.85, 4.55), jaw: P(0, 5.5, 5.0), core: P(0, 4.45, 3.62),
};
// a cabeça e a mandíbula são modeladas na posição original e deslocadas por HEAD_OFS (mais baixa e recolhida)
export const HEAD_OFS = P(0, -0.55, -0.45);
export const PARENT = { hips: 'root', spine1: 'hips', spine2: 'spine1', chest: 'spine2', neck1: 'chest', neck2: 'neck1', head: 'neck2', jaw: 'head', core: 'chest' };
export const FOOT = {};   // ponto de contato de cada pé (repouso)
for (const [n, s] of SIDES) {
  REST['upper_' + n] = P(2.05 * s, 4.6, 2.2); REST['fore_' + n] = P(2.25 * s, 2.55, 1.6); REST['paw_' + n] = P(2.5 * s, 0.95, 2.75);
  REST['thigh_' + n] = P(1.85 * s, 4.3, -2.9); REST['shin_' + n] = P(2.05 * s, 2.5, -2.1); REST['meta_' + n] = P(2.25 * s, 1.2, -3.45);
  PARENT['upper_' + n] = 'chest'; PARENT['fore_' + n] = 'upper_' + n; PARENT['paw_' + n] = 'fore_' + n;
  PARENT['thigh_' + n] = 'hips'; PARENT['shin_' + n] = 'thigh_' + n; PARENT['meta_' + n] = 'shin_' + n;
  FOOT['F' + n] = P(2.5 * s, 0, 3.05); FOOT['H' + n] = P(2.25 * s, 0, -2.75);
}
// cauda: 9 segmentos subindo e curvando (contrapeso)
export const TAIL_N = 9;
{
  const lens = [0.95, 0.92, 0.88, 0.84, 0.8, 0.75, 0.7, 0.65, 0.6];
  let p = P(0, 4.75, -4.0), a = 0.17;
  for (let i = 0; i < TAIL_N; i++) {
    REST['tail' + i] = p.clone(); PARENT['tail' + i] = i ? 'tail' + (i - 1) : 'hips';
    p = p.clone().add(P(0, Math.sin(a) * lens[i], -Math.cos(a) * lens[i])); a += 0.24;
  }
  REST.tailTip = p;
}
export const BONE_ORDER = Object.keys(PARENT);

// ---------- materiais (paleta da folha) ----------
export function invokarMaterials() {
  const paint = (color, rough, metal) => hardSurface({ color, roughness: rough, metalness: metal, clearcoat: 0.5, clearcoatRoughness: 0.28 }, { physical: true, scale: 0.55, bump: 0.01, grime: 0.22, roughVar: 0.35, lines: 0.35 });
  return {
    armor: paint(0xc6cad2, 0.34, 0.35),
    armor2: paint(0x8d939c, 0.36, 0.5),
    graphite: hardSurface({ color: 0x2a2c32, roughness: 0.42, metalness: 0.7 }, { scale: 0.9, bump: 0.012, grime: 0.3, lines: 0.5 }),
    struct: hardSurface({ color: 0x55585f, roughness: 0.36, metalness: 0.88 }, { scale: 1.2, bump: 0.01, grime: 0.25, lines: 0.6 }),
    joint: hardSurface({ color: 0x323439, roughness: 0.3, metalness: 0.95 }, { scale: 1.6, bump: 0.008, grime: 0.2 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd9dee4, roughness: 0.14, metalness: 1 }),
    emis: new THREE.MeshStandardMaterial({ color: 0x220300, emissive: 0xff1c08, emissiveIntensity: 1.9, roughness: 0.4, metalness: 0.1 }),
    emis2: new THREE.MeshStandardMaterial({ color: 0x281000, emissive: 0xff9a20, emissiveIntensity: 2.4, roughness: 0.35, metalness: 0.2 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x200000, emissive: 0xff3818, emissiveIntensity: 6, roughness: 0.2 }),
    mouth: new THREE.MeshStandardMaterial({ color: 0x200000, emissive: 0xff5a10, emissiveIntensity: 2.5, roughness: 0.5 }),
    core: new THREE.MeshStandardMaterial({ color: 0x401000, emissive: 0xff4a10, emissiveIntensity: 6, roughness: 0.25 }),
    coreHot: new THREE.MeshBasicMaterial({ color: 0xffe2a0, toneMapped: false }),
  };
}

// ---------- utilidades de geometria ----------
// loft ao longo de Z: s = { z, w | [wl, wr], h | [baixo, cima], y, x, n }
function loftZ(secs, o = {}) {
  const g = H.loft(secs.map((s) => ({ y: s.z, x: s.x ?? 0, z: -(s.y ?? 0), w: s.w, d: s.h, n: s.n })), o);
  g.rotateX(Math.PI / 2);
  return g;
}
const _q = new Q();
// orienta geometria construída ao longo de -Y (origem na raiz) para o segmento A->B; +Z local -> polo
function along(geo, A, B, pole = FWD) {
  basisQuat(DOWN, FWD, B.clone().sub(A), pole, _q);
  geo.applyQuaternion(_q); geo.translate(A.x, A.y, A.z); return geo;
}
// volume de membro entre A e B: s = { t (0..1), w, d, x, z, n }
function limbLoft(A, B, secs, pole, o = {}) {
  const L = A.distanceTo(B);
  return along(H.loft(secs.map((s) => ({ y: -s.t * L, w: s.w, d: s.d, x: s.x ?? 0, z: s.z ?? 0, n: s.n })), o), A, B, pole);
}
// placa envolvendo o segmento (ângulos de +Z(polo) para +X), t0..t1 ao longo do segmento
function limbPlate(A, B, pole, o) {
  const L = A.distanceTo(B);
  const g = H.wrapPlate({ bevel: 0.03, crown: 0.03, ...o, y0: -o.t1 * L, y1: -o.t0 * L });
  return along(g, A, B, pole);
}
// chifre/espinho/garra cônico curvado, construído ao longo de +Z (curva > 0: para cima)
function horn(len, r, curve = 0, o = {}) {
  const N = o.n ?? 6, secs = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, k = Math.pow(1 - t, o.pow ?? 0.85);
    secs.push({ z: t * len, w: Math.max(0.012, r * k * (o.flat ?? 1)), h: Math.max(0.012, r * k), y: curve * len * t * t, n: o.sq ?? 2.6 });
  }
  return loftZ(secs, { seg: o.seg ?? 10, sub: 1, capInset: 0.5 });
}
const place = (g, pos, dir, up = [0, 1, 0]) => H.aim(g, pos, dir, up);
// placa curvada sobre um eixo longitudinal (sela dorsal): comprimento ao longo de -Z a partir de zc
function saddle(o) {
  const g = H.panel({ y0: -o.len / 2, y1: o.len / 2, l: o.l ?? -o.half, r: o.r ?? o.half, thick: o.thick ?? 0.12, bevel: o.bevel ?? 0.04, crown: o.crown ?? 0.05, wrap: o.R, wrapAxis: true, nu: o.nu ?? 12, nv: o.nv ?? 6, fn: o.fn });
  g.rotateX(-Math.PI / 2); g.translate(o.x ?? 0, o.axisY, o.zc);
  return g;
}

// ---------- construção ----------
export function buildInvokar(M = invokarMaterials()) {
  const root = new THREE.Group(); root.name = 'invokar';
  const bones = { root };
  for (const name of BONE_ORDER) {
    const b = new THREE.Object3D(); b.name = name;
    const par = PARENT[name];
    b.position.copy(REST[name]); if (par !== 'root') b.position.sub(REST[par]);
    bones[par].add(b); bones[name] = b;
  }
  // acumuladores de peças fixas por osso+material
  const acc = new Map();
  const S = (bone, mat, geo) => { const k = bone + '|' + mat; if (!acc.has(k)) acc.set(k, []); acc.get(k).push(geo); };
  const meshes = [];
  // peça móvel: grupo-pivô (em mundo de repouso) preso ao osso; geometria em coordenadas de mundo
  const mov = (bone, pivotW, list, name) => {
    const g = new THREE.Group(); g.name = name || 'mov';
    g.position.copy(pivotW).sub(REST[bone]); bones[bone].add(g);
    for (const [mat, geo, shadow] of list) {
      geo.translate(-pivotW.x, -pivotW.y, -pivotW.z);
      const m = new THREE.Mesh(G.clean(geo), M[mat]); m.castShadow = shadow !== false; m.receiveShadow = true; g.add(m); meshes.push(m);
    }
    return g;
  };
  const A = {};   // alças de animação

  // ===================== TRONCO =====================
  // perfil do núcleo estrutural (grafite) ao longo de Z
  const KEYS = [[-4.3, 1.2, 0.85, 0.85, 4.55], [-2.6, 1.8, 1.1, 1.1, 4.45], [-1.2, 1.6, 1.0, 1.0, 4.55], [0.4, 1.8, 1.15, 1.05, 4.7], [2.0, 2.1, 1.45, 1.2, 4.8], [3.6, 1.6, 1.2, 0.95, 4.72]];
  const prof = (z) => {
    for (let i = 0; i < KEYS.length - 1; i++) {
      const a = KEYS[i], b = KEYS[i + 1];
      if (z <= b[0] || i === KEYS.length - 2) { const t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))); return a.map((v, j) => v + (b[j] - v) * t); }
    }
    return KEYS[0];
  };
  const coreSec = (z0, z1, k = 1) => loftZ([0, 0.33, 0.66, 1].map((t) => { const z = z0 + (z1 - z0) * t; const [, w, hd, hu, y] = prof(z); return { z, w: w * k, h: [hd * k, hu * k], y, n: 3.4 }; }), { seg: 28 });
  S('hips', 'graphite', coreSec(-4.3, -1.75));
  S('spine1', 'graphite', coreSec(-2.0, -0.45));
  S('spine2', 'graphite', coreSec(-0.7, 1.0));
  S('chest', 'graphite', coreSec(0.8, 3.65));
  // ventre (estrutura) e costelas mecânicas
  for (const [bone, z0, z1] of [['hips', -3.8, -2.0], ['spine1', -1.9, -0.6], ['spine2', -0.5, 0.9], ['chest', 1.0, 3.2]]) {
    for (let z = z0; z <= z1; z += 0.45) {
      const [, w, hd, , y] = prof(z);
      S(bone, 'struct', H.xf(H.cbox(w * 1.7, 0.18, 0.16, 0.03), [0, y - hd * 0.82, z]));
      for (const s of [1, -1]) S(bone, 'joint', H.xf(H.cbox(0.16, hd * 0.9, 0.14, 0.03), [s * w * 0.92, y - hd * 0.35, z], [0, 0, s * 0.25]));
    }
  }
  // armadura: sela da garupa, selas do peito/manto, placas laterais
  const [, wH, , huH, yH] = prof(-2.9);
  S('hips', 'armor', saddle({ zc: -2.9, len: 2.4, R: 1.4, half: 2.0, axisY: yH + huH - 1.33, thick: 0.16, fn: (p) => { p.x *= 1 + 0.1 * Math.cos(p.z); } }));
  S('hips', 'armor2', saddle({ zc: -4.05, len: 0.9, R: 1.0, half: 1.25, axisY: yH + huH - 1.05, thick: 0.13 }));
  for (const [n, s] of SIDES) {
    S('hips', 'armor', H.xf(H.trap(1.3, 1.6, 1.2, 0.14, 0.04), [s * (wH + 0.02), yH - 0.1, -2.9], [0, s * Math.PI / 2, 0]));
    S('hips', 'emis', H.xf(H.cbox(0.75, 0.08, 0.05, 0.02), [s * (wH + 0.17), yH - 0.15, -2.9], [0, s * Math.PI / 2, 0.25 * s]));
    void n;
  }
  const [, wC, hdC, huC, yC] = prof(2.0);
  S('chest', 'armor', saddle({ zc: 2.1, len: 2.9, R: 1.7, half: 2.7, axisY: yC + huC - 1.6, thick: 0.18, crown: 0.08 }));
  S('chest', 'armor2', saddle({ zc: 0.75, len: 0.9, R: 1.35, half: 2.0, axisY: yC + huC - 1.3, thick: 0.14 }));
  S('chest', 'armor', saddle({ zc: 3.3, len: 0.8, R: 1.25, half: 1.7, axisY: yC + huC - 1.25, thick: 0.15 }));
  // peitoral: placas em V ao redor do núcleo
  for (const [, s] of SIDES) {
    S('chest', 'armor', H.aim(H.trap(0.95, 0.6, 1.7, 0.16, 0.04), [s * 1.5, 4.4, 3.35], [s * 0.42, -0.05, 1], [-s * 0.3, 1, 0]));
    S('chest', 'armor2', H.aim(H.trap(0.9, 0.5, 1.1, 0.12, 0.03), [s * 1.2, 3.3, 3.2], [s * 0.4, -0.5, 1], [-s * 0.2, 1, 0]));
    S('chest', 'emis', H.aim(H.cbox(0.08, 0.95, 0.05, 0.02), [s * 1.95, 4.4, 3.05], [s * 0.55, 0, 1], [-s * 0.35, 1, 0]));
    S('chest', 'armor', H.xf(H.trap(1.6, 1.3, 1.5, 0.15, 0.04), [s * (wC + 0.05), yC - 0.25, 1.4], [0, s * Math.PI / 2, 0]));
    S('chest', 'emis', H.xf(H.cbox(1.0, 0.09, 0.05, 0.02), [s * (wC + 0.22), yC - 0.35, 1.4], [0, s * Math.PI / 2, -0.12 * s]));
  }
  S('chest', 'armor', H.xf(H.trap(0.45, 1.0, 0.8, 0.16, 0.04), [0, 3.05, 3.3], [0.35, 0, 0]));       // quilha sob o núcleo
  S('chest', 'armor2', H.xf(H.trap(1.0, 0.35, 0.55, 0.14, 0.03), [0, 5.7, 3.4], [-0.35, 0, 0]));     // gola sobre o núcleo
  // espinhos dorsais (fileira central + pares no manto), pontas vermelho-alaranjadas
  const spike = (bone, pos, dir, len, r, tip = true) => {
    S(bone, 'armor2', place(horn(len * 0.78, r, 0.25), pos, dir));
    if (tip) { const d = new V3(...dir).normalize(); const tp = new V3(...pos).addScaledVector(d, len * 0.72); S(bone, 'emis', place(horn(len * 0.3, r * 0.32, 0.2, { n: 3 }), tp.toArray(), dir)); }
  };
  spike('chest', [0, 6.1, 2.4], [0, 1, -0.55], 1.6, 0.3); spike('chest', [0, 6.0, 1.3], [0, 1, -0.75], 1.3, 0.26);
  for (const [, s] of SIDES) { spike('chest', [s * 1.15, 5.9, 2.2], [s * 0.45, 1, -0.6], 1.45, 0.26); spike('chest', [s * 1.6, 5.55, 1.3], [s * 0.7, 0.9, -0.7], 1.1, 0.22); }
  spike('hips', [0, 5.65, -2.4], [0, 1, -0.7], 1.2, 0.26); spike('hips', [0, 5.55, -3.4], [0, 1, -0.9], 1.0, 0.22);
  for (const [, s] of SIDES) spike('hips', [s * 1.0, 5.4, -3.0], [s * 0.6, 0.9, -0.8], 0.9, 0.2);

  // placas dorsais móveis (abrem para expor radiadores) + radiadores luminosos por baixo
  A.plates = [];
  for (const [bone, z0] of [['spine1', -0.55], ['spine1', -1.45], ['spine2', 0.95], ['spine2', 0.05]]) {
    const [, w, , hu, y] = prof(z0 - 0.45); const top = y + hu;
    S(bone, 'emis', H.xf(H.cbox(w * 1.1, 0.06, 0.7, 0.02), [0, top - 0.02, z0 - 0.45]));
    for (let k = -2; k <= 2; k++) S(bone, 'struct', H.xf(H.cbox(0.05, 0.22, 0.75, 0.01), [k * w * 0.22, top + 0.04, z0 - 0.45]));
    const plate = saddle({ zc: z0 - 0.5, len: 1.05, R: 1.2, half: w * 1.25, axisY: top - 1.12, thick: 0.15, crown: 0.06 });
    const sp = place(horn(0.9, 0.2, 0.3), [0, top + 0.15, z0 - 0.35], [0, 1, -0.8]);
    const spt = place(horn(0.32, 0.07, 0.2, { n: 3 }), [0, top + 0.78, z0 - 0.88], [0, 1, -0.8]);
    const g = mov(bone, P(0, top + 0.05, z0), [['armor', plate], ['armor2', sp], ['emis', spt, false]], 'placa_dorsal');
    A.plates.push(g);
  }
  // radiadores laterais deslizantes (abrem no superaquecimento / fase 2)
  A.radiators = [];
  for (const [bone, zc] of [['spine1', -1.2], ['spine2', 0.25]]) {
    for (const [n, s] of SIDES) {
      const [, w, , , y] = prof(zc);
      S(bone, 'graphite', H.xf(H.cbox(0.3, 0.9, 1.15, 0.04), [s * (w + 0.05), y + 0.1, zc]));
      const fins = [];
      for (let k = 0; k < 6; k++) fins.push(['struct', H.xf(H.cbox(0.34, 0.05, 1.0, 0.01), [s * (w + 0.12), y - 0.22 + k * 0.13, zc])]);
      fins.push(['emis', H.xf(H.cbox(0.22, 0.7, 0.9, 0.02), [s * (w + 0.06), y + 0.1, zc]), false]);
      fins.push(['armor', H.xf(H.cbox(0.12, 1.0, 1.25, 0.04), [s * (w + 0.3), y + 0.1, zc])]);
      const g = mov(bone, P(s * (w + 0.1), y + 0.1, zc), fins, 'radiador_' + n); g.userData.s = s;
      A.radiators.push(g);
    }
  }
  // casulos de mísseis (escotilhas articuladas) sobre a garupa
  A.hatches = []; A.missileTubes = [];
  for (const [n, s] of SIDES) {
    const c = P(s * 0.95, 5.55, -1.6);
    S('spine1', 'graphite', H.xf(H.cbox(0.75, 0.45, 1.35, 0.06), [c.x, c.y - 0.12, c.z]));
    for (let k = 0; k < 3; k++) {
      const tp = [c.x, c.y + 0.05, c.z + 0.4 - k * 0.4];
      S('spine1', 'struct', H.xf(H.disc(0.13, 0.3, 0.02, 12, 'y'), tp));
      S('spine1', 'emis', H.xf(H.disc(0.08, 0.04, 0.01, 10, 'y'), [tp[0], tp[1] + 0.16, tp[2]]));
      A.missileTubes.push(new V3(tp[0], tp[1] + 0.2, tp[2]));
    }
    const hinge = P(c.x + s * 0.38, c.y + 0.12, c.z);
    const door = H.xf(H.cbox(0.78, 0.1, 1.4, 0.03), [c.x, c.y + 0.16, c.z]);
    const g = mov('spine1', hinge, [['armor', door], ['emis', H.xf(H.cbox(0.5, 0.03, 0.06, 0.01), [c.x, c.y + 0.22, c.z + 0.5]), false]], 'escotilha_' + n);
    g.userData.s = s; A.hatches.push(g);
  }

  // ===================== NÚCLEO =====================
  const C = REST.core.clone().add(P(0, 0, 0.02));
  S('chest', 'graphite', H.xf(H.lathe([[0.55, -0.35], [1.0, -0.35], [1.08, -0.1], [0.98, 0.1], [0.72, 0.14], [0.62, 0.05]], 28, 'z'), C.toArray()));
  S('chest', 'chrome', H.xf(H.lathe([[0.6, 0.0], [0.7, 0.0], [0.7, 0.08], [0.6, 0.08]], 28, 'z'), [C.x, C.y, C.z + 0.08]));
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; S('chest', 'joint', H.xf(H.cbox(0.12, 0.12, 0.16, 0.02), [C.x + Math.cos(a) * 0.92, C.y + Math.sin(a) * 0.92, C.z + 0.08], [0, 0, a])); }
  A.coreGroup = new THREE.Group(); A.coreGroup.position.copy(C).sub(REST.chest); A.coreGroup.position.z -= 0.4; bones.chest.add(A.coreGroup);
  A.coreSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 2), M.core); A.coreGroup.add(A.coreSphere);
  A.coreHot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), M.coreHot); A.coreGroup.add(A.coreHot);
  A.coreRings = [0.58, 0.66].map((r, i) => { const m = new THREE.Mesh(G.clean(new THREE.TorusGeometry(r, 0.03, 6, 32)), M.emis2); m.rotation.x = i ? 0.9 : -0.6; A.coreGroup.add(m); return m; });
  A.coreLight = new THREE.PointLight(0xff4010, 0, 26, 2); A.coreLight.position.set(0, 0, 0.6); A.coreGroup.add(A.coreLight);
  // pétalas de blindagem do núcleo (abrem no raio, na explosão e na fase 3)
  A.petals = [];
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    const base = new THREE.Group(); base.position.set(C.x + Math.cos(a) * 0.86, C.y + Math.sin(a) * 0.86, C.z + 0.22).sub(REST.chest);
    base.rotation.z = a - Math.PI / 2; bones.chest.add(base);
    const hinge = new THREE.Group(); base.add(hinge);
    const geo = H.xf(H.trap(0.12, 1.05, 0.84, 0.13, 0.03), [0, -0.42, 0]);
    const m = new THREE.Mesh(G.clean(geo), M.armor); m.castShadow = true; hinge.add(m); meshes.push(m);
    const st = new THREE.Mesh(G.clean(H.xf(H.cbox(0.05, 0.5, 0.03, 0.01), [0, -0.45, 0.14])), M.emis); hinge.add(st);
    A.petals.push(hinge);
  }

  // ===================== PESCOÇO E CABEÇA =====================
  const UPV = P(0, 1, 0);
  S('neck1', 'graphite', limbLoft(P(0, 5.15, 2.6), REST.neck2, [{ t: 0, w: 0.85, d: 0.8 }, { t: 0.5, w: 0.75, d: 0.72 }, { t: 1, w: 0.7, d: 0.66 }], UPV));
  S('neck2', 'graphite', limbLoft(REST.neck2, REST.head.clone().add(P(0, 0, 0.1)), [{ t: 0, w: 0.72, d: 0.66 }, { t: 1, w: 0.62, d: 0.6 }], UPV));
  for (const [bone, A0, B0] of [['neck1', P(0, 5.25, 2.75), REST.neck2], ['neck2', REST.neck2, REST.head]]) {
    S(bone, 'armor', limbPlate(A0, B0, UPV, { R: 0.92, a0: -1.7, a1: 1.7, t0: 0.05, t1: 0.95, thick: 0.13 }));
    S(bone, 'struct', limbPlate(A0, B0, UPV, { R: 0.78, a0: 2.0, a1: 4.28, t0: 0.15, t1: 0.85, thick: 0.08 }));
    const mid = A0.clone().lerp(B0, 0.45);
    spike(bone, [0, mid.y + 0.85, mid.z], [0, 1, -0.7], 1.0, 0.2);
    for (const [, s] of SIDES) S(bone, 'emis', H.xf(H.cbox(0.05, 0.1, 0.6, 0.02), [s * 0.88, mid.y - 0.05, mid.z], [-0.5, 0, 0]));
  }
  // crânio dracônico
  S('head', 'graphite', loftZ([{ z: 4.6, w: 0.7, h: [0.6, 0.6], y: 6.45 }, { z: 5.4, w: 0.82, h: [0.45, 0.62], y: 6.5 }, { z: 6.2, w: 0.62, h: [0.28, 0.45], y: 6.45 }, { z: 7.0, w: 0.4, h: [0.2, 0.3], y: 6.36 }, { z: 7.55, w: 0.2, h: [0.12, 0.17], y: 6.3 }], { seg: 22 }));
  S('head', 'armor', loftZ([{ z: 4.8, w: 0.86, h: [0.1, 0.66], y: 6.55 }, { z: 5.6, w: 0.9, h: [0.08, 0.66], y: 6.55 }, { z: 6.4, w: 0.66, h: [0.08, 0.48], y: 6.5 }, { z: 7.2, w: 0.38, h: [0.06, 0.32], y: 6.42 }, { z: 7.65, w: 0.18, h: [0.05, 0.2], y: 6.36 }], { seg: 22, capBottom: true }));
  for (const [, s] of SIDES) {
    // sobrancelha blindada, bochecha, olhos em fenda
    S('head', 'armor2', H.aim(H.trap(0.5, 0.25, 1.05, 0.12, 0.03), [s * 0.5, 6.95, 6.05], [s * 0.35, 0.2, 1], [-s * 0.5, 1, 0]));
    S('head', 'armor', H.aim(H.trap(0.7, 0.4, 0.9, 0.12, 0.03), [s * 0.66, 6.3, 5.55], [s * 0.6, -0.1, 1], [0, 1, 0]));
    S('head', 'eye', H.aim(H.cbox(0.3, 0.07, 0.06, 0.02), [s * 0.5, 6.72, 6.25], [s * 0.45, 0.05, 1], [-s * 0.45, 1, 0]));
    // chifres da crista (varridos para trás)
    S('head', 'armor2', place(horn(2.0, 0.24, 0.12), [s * 0.45, 7.05, 5.35], [s * 0.3, 0.5, -0.82]));
    S('head', 'emis', place(horn(0.5, 0.08, 0.1, { n: 3 }), [s * 0.45 + s * 0.3 * 1.48, 7.05 + 0.5 * 1.48, 5.35 - 0.82 * 1.48], [s * 0.3, 0.5, -0.82]));
    S('head', 'armor2', place(horn(1.2, 0.15, 0.1), [s * 0.7, 6.75, 5.2], [s * 0.75, 0.25, -0.7]));
    S('head', 'armor2', place(horn(0.7, 0.1, 0.05), [s * 0.72, 6.25, 5.4], [s * 0.85, -0.1, -0.5]));
    // dentes superiores
    for (let k = 0; k < 5; k++) S('head', 'chrome', place(horn(0.22 - k * 0.015, 0.05, 0, { n: 2 }), [s * (0.32 - k * 0.04), 6.18, 6.0 + k * 0.32], [0, -1, 0.15]));
  }
  S('head', 'armor2', place(horn(0.55, 0.12, 0.3), [0, 6.62, 7.25], [0, 0.85, 0.45]));
  S('head', 'mouth', H.xf(H.cbox(0.48, 0.12, 1.6, 0.03), [0, 6.08, 6.4]));
  // mandíbula articulada
  S('jaw', 'graphite', loftZ([{ z: 5.2, w: 0.6, h: [0.28, 0.12], y: 5.88 }, { z: 6.2, w: 0.5, h: [0.22, 0.1], y: 5.92 }, { z: 7.2, w: 0.28, h: [0.14, 0.08], y: 5.98 }], { seg: 18 }));
  S('jaw', 'armor', loftZ([{ z: 5.3, w: 0.66, h: [0.32, 0.02], y: 5.86 }, { z: 6.3, w: 0.54, h: [0.25, 0.02], y: 5.9 }, { z: 7.3, w: 0.3, h: [0.16, 0.02], y: 5.97 }], { seg: 18 }));
  for (const [, s] of SIDES) for (let k = 0; k < 5; k++) S('jaw', 'chrome', place(horn(0.18 - k * 0.012, 0.045, 0, { n: 2 }), [s * (0.28 - k * 0.035), 5.98, 6.05 + k * 0.28], [0, 1, 0.1]));
  S('jaw', 'mouth', H.xf(H.cbox(0.4, 0.06, 1.5, 0.02), [0, 5.99, 6.3]));
  A.jaw = bones.jaw;

  // ===================== PATAS DIANTEIRAS =====================
  // colunas maciças com ombreiras em camadas (folha: membros grossos, ombros largos)
  A.claws = {};
  for (const [n, s] of SIDES) {
    const Sh = REST['upper_' + n], E = REST['fore_' + n], W = REST['paw_' + n], F = FOOT['F' + n];
    const back = P(0, 0, -1);
    S('upper_' + n, 'graphite', limbLoft(Sh, E, [{ t: -0.12, w: 1.0, d: 1.08 }, { t: 0.45, w: 0.9, d: 0.98 }, { t: 1.05, w: 0.7, d: 0.74 }], back));
    S('upper_' + n, 'joint', H.xf(H.disc(0.98, 1.0, 0.06, 28, 'x'), [Sh.x - s * 0.12, Sh.y, Sh.z]));
    for (let k = 0; k < 3; k++) S('upper_' + n, 'struct', limbPlate(Sh, E, back, { R: 0.98, a0: 2.4 + k * 0.5, a1: 2.75 + k * 0.5, t0: 0.15 + k * 0.05, t1: 0.9, thick: 0.1 }));
    // ombreira em duas camadas, com espinhos e emissor (área de supressão)
    S('upper_' + n, 'armor', limbPlate(Sh, E, back, { R: [[0, 1.2], [1, 1.5]], a0: s > 0 ? -2.3 : -0.6, a1: s > 0 ? 0.6 : 2.3, t0: -0.36, t1: 0.4, thick: 0.2, crown: 0.07 }));
    S('upper_' + n, 'armor2', limbPlate(Sh, E, back, { R: [[0, 1.0], [1, 1.25]], a0: s > 0 ? -2.7 : 0.45, a1: s > 0 ? -0.45 : 2.7, t0: 0.32, t1: 0.95, thick: 0.15 }));
    S('upper_' + n, 'emis', limbPlate(Sh, E, back, { R: [[0, 1.17], [1, 1.42]], a0: s > 0 ? -1.75 : 1.45, a1: s > 0 ? -1.45 : 1.75, t0: 0.4, t1: 0.88, thick: 0.05, bevel: 0.01, crown: 0 }));
    for (const [dx, dy, dz, len] of [[1.15, 1.05, 0.25, 1.45], [1.35, 0.6, -0.55, 1.15], [0.7, 1.25, 0.75, 1.0]]) spike('upper_' + n, [Sh.x + s * dx * 0.78, Sh.y + dy * 0.6, Sh.z + dz * 0.65], [s * 0.6, 1, dz * 0.4 - 0.2], len, 0.26);
    const emitter = H.xf(H.lathe([[0.26, -0.07], [0.38, -0.07], [0.41, 0.07], [0.26, 0.07]], 22, 'x'), [Sh.x + s * 1.55, Sh.y + 0.05, Sh.z + 0.15]);
    S('upper_' + n, 'emis2', emitter);
    S('upper_' + n, 'graphite', H.xf(H.disc(0.27, 0.12, 0.02, 20, 'x'), [Sh.x + s * 1.53, Sh.y + 0.05, Sh.z + 0.15]));
    // antebraço
    S('fore_' + n, 'graphite', limbLoft(E, W, [{ t: -0.1, w: 0.76, d: 0.8 }, { t: 0.5, w: 0.68, d: 0.72 }, { t: 1.05, w: 0.58, d: 0.62 }], back));
    S('fore_' + n, 'joint', H.xf(H.disc(0.74, 0.95, 0.05, 24, 'x'), E.toArray()));
    S('fore_' + n, 'struct', limbPlate(E, W, back, { R: 0.74, a0: 2.3, a1: 3.9, t0: 0.12, t1: 0.92, thick: 0.08 }));
    S('fore_' + n, 'armor', limbPlate(E, W, back, { R: [[0, 0.88], [1, 0.95]], a0: s > 0 ? -3.2 : 0.4, a1: s > 0 ? -0.4 : 3.2, t0: 0.04, t1: 0.84, thick: 0.16, crown: 0.05 }));
    S('fore_' + n, 'emis', limbPlate(E, W, back, { R: [[0, 1.02], [1, 1.09]], a0: s > 0 ? -1.5 : 1.12, a1: s > 0 ? -1.12 : 1.5, t0: 0.16, t1: 0.72, thick: 0.05, bevel: 0.01, crown: 0 }));
    S('fore_' + n, 'armor2', place(horn(1.15, 0.26, -0.2), [E.x, E.y - 0.1, E.z - 0.55], [0, -0.35, -1]));
    // pata e garras
    S('paw_' + n, 'graphite', limbLoft(W, F.clone().add(P(0, 0.3, -0.15)), [{ t: -0.12, w: 0.6, d: 0.62 }, { t: 1, w: 0.78, d: 0.82 }], FWD));
    S('paw_' + n, 'armor', H.xf(H.cbox(1.35, 0.46, 1.25, 0.1), [F.x, 0.5, F.z - 0.08]));
    S('paw_' + n, 'armor2', H.xf(H.trap(1.3, 0.8, 0.7, 0.16, 0.04), [F.x, 0.76, F.z + 0.52], [-1.0, 0, 0]));
    S('paw_' + n, 'emis', H.xf(H.cbox(0.9, 0.06, 0.05, 0.02), [F.x, 0.62, F.z + 0.6]));
    A.claws['F' + n] = [];
    for (const dx of [-0.42, 0, 0.42]) {
      const base = P(F.x + dx * s, 0.36, F.z + 0.55 - Math.abs(dx) * 0.15);
      const dir = [dx * s * 0.35, -0.15, 1];
      const g = mov('paw_' + n, base, [['armor2', place(horn(1.15, 0.2, -0.45, { flat: 0.75 }), base.toArray(), dir)], ['emis', place(horn(0.44, 0.075, -0.5, { n: 3, flat: 0.75 }), base.clone().add(new V3(...dir).normalize().multiplyScalar(0.94)).add(P(0, -0.22, 0)).toArray(), [dir[0], -0.7, 1]), false]], 'garra');
      A.claws['F' + n].push(g);
    }
    const dew = P(F.x + s * 0.55, 0.62, F.z - 0.45);
    A.claws['F' + n].push(mov('paw_' + n, dew, [['armor2', place(horn(0.7, 0.14, -0.4), dew.toArray(), [s * 0.5, -0.4, -0.6])]], 'garra'));
  }

  // ===================== PATAS TRASEIRAS =====================
  for (const [n, s] of SIDES) {
    const Hp = REST['thigh_' + n], K = REST['shin_' + n], An = REST['meta_' + n], F = FOOT['H' + n];
    S('thigh_' + n, 'graphite', limbLoft(Hp, K, [{ t: -0.15, w: 1.15, d: 1.25 }, { t: 0.4, w: 0.98, d: 1.1 }, { t: 1.05, w: 0.68, d: 0.74 }], FWD));
    S('thigh_' + n, 'joint', H.xf(H.disc(1.05, 1.0, 0.06, 28, 'x'), [Hp.x - s * 0.12, Hp.y, Hp.z]));
    // coxa: placa principal facetada (afunila para o joelho) + placa sobreposta e lâmina traseira
    S('thigh_' + n, 'armor', limbPlate(Hp, K, FWD, { R: [[0, 0.95], [0.55, 1.3], [1, 1.42]], a0: s > 0 ? 0.35 : -2.35, a1: s > 0 ? 2.35 : -0.35, t0: -0.32, t1: 0.74, thick: 0.2, crown: 0.04, nu: 6 }));
    S('thigh_' + n, 'armor2', limbPlate(Hp, K, FWD, { R: [[0, 1.12], [1, 1.5]], a0: s > 0 ? 1.0 : -2.9, a1: s > 0 ? 2.9 : -1.0, t0: -0.38, t1: 0.2, thick: 0.16, nu: 5 }));
    S('thigh_' + n, 'emis', limbPlate(Hp, K, FWD, { R: [[0, 1.12], [0.55, 1.47], [1, 1.59]], a0: s > 0 ? 1.45 : -1.75, a1: s > 0 ? 1.75 : -1.45, t0: 0.22, t1: 0.62, thick: 0.05, bevel: 0.01, crown: 0 }));
    S('thigh_' + n, 'armor2', place(horn(1.0, 0.24, 0.2, { flat: 0.4 }), [Hp.x + s * 0.3, Hp.y - 0.4, Hp.z - 1.0], [s * 0.2, 0.2, -1], [s, 0, 0]));
    spike('thigh_' + n, [Hp.x + s * 0.75, Hp.y + 0.85, Hp.z - 0.2], [s * 0.6, 0.9, -0.6], 1.15, 0.24);
    S('shin_' + n, 'graphite', limbLoft(K, An, [{ t: -0.1, w: 0.76, d: 0.8 }, { t: 0.5, w: 0.62, d: 0.68 }, { t: 1.05, w: 0.54, d: 0.58 }], FWD));
    S('shin_' + n, 'joint', H.xf(H.disc(0.76, 1.0, 0.05, 24, 'x'), K.toArray()));
    S('shin_' + n, 'armor', limbPlate(K, An, FWD, { R: 0.86, a0: -1.5, a1: 1.5, t0: -0.1, t1: 0.36, thick: 0.17, crown: 0.05 }));
    S('shin_' + n, 'armor2', limbPlate(K, An, FWD, { R: [[0, 0.72], [1, 0.82]], a0: s > 0 ? 1.15 : -3.7, a1: s > 0 ? 3.7 : -1.15, t0: 0.18, t1: 0.92, thick: 0.14 }));
    S('shin_' + n, 'emis', limbPlate(K, An, FWD, { R: [[0, 0.87], [1, 0.97]], a0: s > 0 ? 2.2 : -2.5, a1: s > 0 ? 2.5 : -2.2, t0: 0.3, t1: 0.8, thick: 0.05, bevel: 0.01, crown: 0 }));
    S('meta_' + n, 'graphite', limbLoft(An, F.clone().add(P(0, 0.3, -0.1)), [{ t: -0.12, w: 0.55, d: 0.58 }, { t: 1, w: 0.62, d: 0.66 }], FWD));
    S('meta_' + n, 'joint', H.xf(H.disc(0.58, 0.9, 0.04, 20, 'x'), An.toArray()));
    S('meta_' + n, 'armor2', place(horn(1.05, 0.24, 0.25), [An.x, An.y + 0.05, An.z - 0.4], [0, 0.35, -1]));
    S('meta_' + n, 'armor', H.xf(H.cbox(1.15, 0.42, 1.1, 0.1), [F.x, 0.46, F.z - 0.08]));
    S('meta_' + n, 'emis', H.xf(H.cbox(0.75, 0.06, 0.05, 0.02), [F.x, 0.55, F.z + 0.48]));
    A.claws['H' + n] = [];
    for (const dx of [-0.36, 0, 0.36]) {
      const base = P(F.x + dx * s, 0.34, F.z + 0.48 - Math.abs(dx) * 0.12);
      const dir = [dx * s * 0.4, -0.15, 1];
      A.claws['H' + n].push(mov('meta_' + n, base, [['armor2', place(horn(0.95, 0.18, -0.45, { flat: 0.75 }), base.toArray(), dir)], ['emis', place(horn(0.36, 0.065, -0.5, { n: 3, flat: 0.75 }), base.clone().add(new V3(...dir).normalize().multiplyScalar(0.78)).add(P(0, -0.18, 0)).toArray(), [dir[0], -0.7, 1]), false]], 'garra'));
    }
  }

  // ===================== CAUDA =====================
  for (let i = 0; i < TAIL_N; i++) {
    const a = REST['tail' + i], b = i < TAIL_N - 1 ? REST['tail' + (i + 1)] : REST.tailTip;
    const d = b.clone().sub(a).normalize(); const up = new V3(1, 0, 0).cross(d).normalize();
    const r0 = 0.56 - i * 0.045, r1 = r0 - 0.045;
    S('tail' + i, 'graphite', limbLoft(a, b, [{ t: -0.12, w: r0, d: r0 }, { t: 1.08, w: r1, d: r1 }], up));
    S('tail' + i, 'armor', limbPlate(a, b, up, { R: r0 + 0.12, a0: -1.9, a1: 1.9, t0: 0.0, t1: 0.82, thick: 0.12 }));
    S('tail' + i, 'struct', limbPlate(a, b, up, { R: r0 + 0.02, a0: 2.2, a1: 4.08, t0: 0.1, t1: 0.9, thick: 0.08 }));
    S('tail' + i, 'emis', limbPlate(a, b, up, { R: r0 + 0.13, a0: s1(i), a1: s1(i) + 0.35, t0: 0.15, t1: 0.65, thick: 0.04, bevel: 0.01, crown: 0 }));
    const mid = a.clone().lerp(b, 0.35).addScaledVector(up, r0 + 0.05);
    spike('tail' + i, mid.toArray(), up.clone().addScaledVector(d, -0.6).toArray(), 0.9 - i * 0.05, 0.17 - i * 0.008);
    if (i === TAIL_N - 1) {
      S('tail' + i, 'armor2', place(horn(1.4, 0.3, 0.35, { flat: 0.45 }), b.toArray(), d.toArray(), up.toArray()));
      S('tail' + i, 'emis', place(horn(0.6, 0.12, 0.3, { flat: 0.45, n: 3 }), b.clone().addScaledVector(d, 1.0).addScaledVector(up, 0.25).toArray(), d.clone().addScaledVector(up, 0.4).toArray(), up.toArray()));
    }
  }

  // ---------- mescla das peças fixas ----------
  for (const [k, list] of acc) {
    const [bone, mat] = k.split('|');
    const r = REST[bone];
    const o = bone === 'head' || bone === 'jaw' ? HEAD_OFS : null;
    for (const g of list) { if (o) g.translate(o.x, o.y, o.z); g.translate(-r.x, -r.y, -r.z); }
    const geo = G.merge(list);
    const m = new THREE.Mesh(geo, M[mat]);
    const glow = mat === 'emis' || mat === 'emis2' || mat === 'eye' || mat === 'mouth';
    m.castShadow = !glow; m.receiveShadow = !glow; m.name = k;
    bones[bone].add(m); meshes.push(m);
  }
  return { root, bones, M, A, meshes };
}
function s1(i) { return i % 2 ? 0.6 : -0.95; }
