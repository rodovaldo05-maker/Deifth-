// TRONCO do Bastion (ref_bastion_v2: folha frente / 3-4 / lado / costas enviada pelo usuário).
// Blindagem verde em blocos largos, placas cinza claro (esterno, frente das coxas, ombreiras), armação
// grafite. Peito com dois blocos peitorais verdes, esterno cinza afunilado, luzes verdes nos cantos de
// baixo e grades escuras; abdômen em placas sextavadas escuras com pistões; cinto grafite em ângulo e
// placa frontal verde. Costas: placa central cinza octogonal, painel de ventilação, dois propulsores
// redondos e duas torres de ventilação que sobem ao lado da cabeça. Coordenadas locais de cada osso.
import * as THREE from 'three';
import * as G from '../../render/geo.js';
import { glowMaterial } from '../../render/materials.js';
import { blk, slab, rect, shell, box, wedge, disc, ring, stack, lathe } from './kit.js';
import { Thruster } from '../mechanisms.js';
import { V3 } from '../../core/math.js';

const PI = Math.PI;
const hexPts = (w, h, k = 0.3) => [[-w * (1 - k), h], [w * (1 - k), h], [w, 0], [w * (1 - k), -h], [-w * (1 - k), -h], [-w, 0]];

export function buildBastionTorso(K) {
  const { p, s, c, bolts, vent, R } = K;
  const hipX = R.thigh_L.x, hipY = R.thigh_L.y - R.pelvis.y;
  const CH = R.neck.y - R.chest.y;

  // =========================== PELVE ===========================
  p('pelve_nucleo', 'pelvis', 'struct', blk([
    { y: -0.2, w: 0.12, d: 0.12 }, { y: -0.12, w: 0.24, d: [0.17, 0.16] }, { y: 0.02, w: 0.27, d: [0.18, 0.17] },
    { y: 0.12, w: 0.23, d: [0.16, 0.15] }], { c: 0.3 }), [0, 0, 0]);
  p('quadril_eixo', 'pelvis', 'joint', disc(0.07, hipX * 2 - 0.08, 0.01, 12, 'x'), [0, hipY, 0]);
  // tambores do quadril (grandes, escuros, com aro)
  s('quadril_tambor_L', 'pelvis', 'graphite', disc(0.13, 0.1, 0.014, 14, 'x'), [hipX - 0.07, hipY, 0]);
  s('quadril_tambor_aro_L', 'pelvis', 'joint', ring(0.135, 0.095, 0.03, 14, 'x'), [hipX - 0.11, hipY, 0]);
  for (let i = 0; i < 4; i++) s(`quadril_tambor_nervura${i}_L`, 'pelvis', 'struct', box(0.1, 0.02, 0.26, 0.004), [hipX - 0.07, hipY, 0], [i * PI / 4, 0, 0]);
  // cinto grafite em ângulo (placas largas que descem para os lados)
  p('cinto', 'pelvis', 'graphite', blk([{ y: 0.03, w: 0.29, d: [0.2, 0.19] }, { y: 0.07, w: 0.3, d: [0.205, 0.195] }, { y: 0.12, w: 0.27, d: [0.19, 0.18] }], { c: 0.35, cap: 0.006 }), [0, 0, 0]);
  const cl = s('cinto_lateral_L', 'pelvis', 'graphite', slab([[-0.12, 0.04], [0.12, 0.04], [0.13, -0.03], [-0.11, -0.04]], 0.05, 0.012), [0.2, 0.04, 0.17], [0.05, 0.45, -0.32]);
  bolts(cl, 'cinto_lateral_parafuso', [[-0.08, 0.0, 0.026], [0.08, 0.0, 0.026]]);
  const fiv = p('cinto_fivela', 'pelvis', 'graphite', box(0.12, 0.07, 0.05, 0.01), [0, 0.08, 0.215]);
  c(fiv, 'cinto_fivela_placa', 'struct', rect(0.08, 0.04, 0.012, 0.003, 0.008), [0, 0, 0.028]);
  // placa frontal verde com recorte cinza e bloco escuro embaixo
  const cod = p('pelve_frontal', 'pelvis', 'main', slab([[-0.12, 0.05], [0.12, 0.05], [0.13, -0.12], [0.08, -0.26], [-0.08, -0.26], [-0.13, -0.12]], 0.06, 0.014), [0, -0.04, 0.2], [0.08, 0, 0]);
  c(cod, 'pelve_frontal_centro', 'sec', slab([[-0.06, 0.03], [0.06, 0.03], [0.05, -0.1], [-0.05, -0.1]], 0.014, 0.004), [0, -0.05, 0.032]);
  c(cod, 'pelve_frontal_bloco', 'graphite', box(0.1, 0.06, 0.03, 0.008), [0, -0.22, 0.02]);
  bolts(cod, 'pelve_frontal_parafuso', [[-0.09, 0.02, 0.031], [0.09, 0.02, 0.031]]);
  // traseira: placa verde larga em escudo + placa cinza central
  const tr = p('pelve_traseira', 'pelvis', 'main', slab([[-0.26, 0.08], [0.26, 0.08], [0.22, -0.1], [0.0, -0.24], [-0.22, -0.1]], 0.05, 0.012), [0, -0.02, -0.19], [0.12, PI, 0]);
  c(tr, 'pelve_traseira_centro', 'sec', slab([[-0.07, 0.05], [0.07, 0.05], [0.05, -0.08], [-0.05, -0.08]], 0.012, 0.004), [0, -0.03, 0.028]);
  p('pelve_virilha', 'pelvis', 'struct', box(0.14, 0.1, 0.2, 0.014), [0, -0.19, 0]);

  // =========================== ABDÔMEN (placas sextavadas escuras, pistões) ===========================
  const cin = p('cintura_nucleo', 'spine1', 'joint', stack([[0.15, 0.016], [0.17, 0.02], [0.145, 0.014], [0.17, 0.02], [0.15, 0.016]], 12), [0, 0.03, -0.01]);
  cin.scale.set(1.1, 1, 0.85);
  p('abdomen_nucleo', 'spine2', 'struct', blk([{ y: -0.1, w: 0.17, d: [0.13, 0.13] }, { y: 0.05, w: 0.2, d: [0.15, 0.14] }, { y: 0.12, w: 0.25, d: [0.17, 0.16] }], { c: 0.3 }), [0, 0, 0]);
  p('abdomen_hex_0', 'spine1', 'graphite', slab(hexPts(0.07, 0.04), 0.04, 0.01), [0, 0.05, 0.14], [0.05, 0, 0]);
  s('abdomen_hex_1_L', 'spine2', 'graphite', slab(hexPts(0.065, 0.045), 0.04, 0.01), [0.075, 0.0, 0.15], [0.05, 0.3, 0]);
  p('abdomen_hex_2', 'spine2', 'graphite', slab(hexPts(0.08, 0.045), 0.045, 0.01), [0, 0.06, 0.17], [0.05, 0, 0]);
  s('abdomen_lateral_L', 'spine2', 'graphite', slab(hexPts(0.06, 0.06), 0.035, 0.009), [0.18, 0.03, 0.06], [0, 0.95, 0]);
  for (const [bone, y, n] of [['spine1', 0.05, 1], ['spine2', 0.03, 2]]) p(`coluna_seg${n}`, bone, 'struct', box(0.12, 0.06, 0.06, 0.01), [0, y, -0.16]);
  K.piston('abdomen_pistao_L', 'pelvis', [0.11, 0.12, 0.12], 'chest', [0.13, 0.05, 0.14], 0.022, { housing: 0.5, rod: 0.6 });
  K.piston('abdomen_pistao_lat_L', 'pelvis', [0.2, 0.1, 0.0], 'chest', [0.22, 0.06, 0.0], 0.018);
  K.cable('abdomen_mangueira_L', 'pelvis', [0.16, 0.13, 0.1], 'chest', [0.19, 0.06, 0.11], 0.01, 7, 1.15);

  // =========================== TÓRAX ===========================
  p('torax_nucleo', 'chest', 'struct', blk([
    { y: -0.02, w: 0.26, d: [0.17, 0.17], z: -0.02 }, { y: 0.14, w: 0.38, d: [0.22, 0.22], z: -0.02 }, { y: 0.32, w: 0.42, d: [0.24, 0.24], z: -0.02 },
    { y: CH - 0.04, w: 0.36, d: [0.2, 0.22], z: -0.02 }, { y: CH + 0.02, w: 0.2, d: [0.12, 0.14], z: -0.03 }], { c: 0.28 }), [0, 0, 0]);
  // peitorais: blocos verdes sextavados com chanfro largo, luz verde no canto de baixo e grade abaixo
  const pec = s('peitoral_L', 'chest', 'main', blk([
    { y: -0.13, w: [0.13, 0.1], d: [0.05, 0.06], c: 0.55 }, { y: -0.06, w: [0.17, 0.13], d: [0.09, 0.07] },
    { y: 0.1, w: [0.17, 0.13], d: [0.1, 0.07] }, { y: 0.16, w: [0.14, 0.1], d: [0.07, 0.06], c: 0.55 }], { c: 0.32, cap: 0.012 }), [0.2, 0.3, 0.16]);
  pec.rotation.set(0, 0.22, 0);
  c(pec, 'peitoral_luz', 'emis', box(0.07, 0.012, 0.016, 0.003), [0.1, -0.095, 0.07], [0, 0.6, -0.55], { shadow: false });
  c(pec, 'peitoral_painel', 'main', slab(hexPts(0.11, 0.08, 0.25), 0.012, 0.003), [0.01, 0.03, 0.098]);
  bolts(pec, 'peitoral_parafuso', [[-0.1, 0.12, 0.08], [0.12, 0.1, 0.08], [0.12, -0.04, 0.09]]);
  for (let i = 0; i < 3; i++) c(pec, `peitoral_risco${i}`, 'dark', rect(0.022, 0.004, 0.008, 0.001), [-0.06 + i * 0.05, 0.12 - i * 0.01, 0.1], [0, 0, 0.6]);
  const pg = s('peitoral_grade_L', 'chest', 'graphite', slab(hexPts(0.07, 0.05), 0.04, 0.01), [0.25, 0.1, 0.17], [0.1, 0.35, 0]);
  vent(pg, 'peitoral_grade_lamelas', 0.07, 0.06, 5, [0, 0, 0.022]);
  // esterno cinza afunilado (do colarinho até o meio do peito)
  const est = p('esterno', 'chest', 'sec', slab([[-0.12, 0.12], [0.12, 0.12], [0.11, -0.08], [0.06, -0.17], [-0.06, -0.17], [-0.11, -0.08]], 0.07, 0.016), [0, 0.33, 0.24], [-0.06, 0, 0]);
  c(est, 'esterno_vinco', 'dark', rect(0.004, 0.18, 0.01, 0.001), [0, -0.02, 0.036]);
  bolts(est, 'esterno_parafuso', [[-0.08, 0.08, 0.036], [0.08, 0.08, 0.036], [-0.05, -0.12, 0.036], [0.05, -0.12, 0.036]]);
  const ti = p('torax_inferior', 'chest', 'graphite', slab(hexPts(0.11, 0.07), 0.06, 0.014), [0, 0.1, 0.22], [0.1, 0, 0]);
  c(ti, 'torax_inferior_bloco', 'struct', box(0.08, 0.05, 0.03, 0.008), [0, 0.02, 0.03]);
  s('torax_hex_lateral_L', 'chest', 'graphite', slab(hexPts(0.06, 0.05), 0.045, 0.01), [0.15, 0.06, 0.19], [0.1, 0.35, 0]);
  // flancos verdes sob os braços
  const fl = s('flanco_L', 'chest', 'main', slab(hexPts(0.13, 0.12, 0.25), 0.05, 0.012), [0.38, 0.22, 0.0], [0, PI / 2 - 0.15, 0]);
  c(fl, 'flanco_placa', 'sec', rect(0.08, 0.06, 0.012, 0.003, 0.01), [0, 0.02, 0.028]);
  // colarinho cinza em ferradura que emoldura a cabeça e capuz verde atrás dela
  s('colar_L', 'chest', 'sec', blk([{ y: -0.06, w: 0.04, d: [0.1, 0.09] }, { y: 0.1, w: 0.035, d: [0.09, 0.08] }], { c: 0.35 }), [0.15, CH + 0.04, 0.02], [0, 0, -0.2]);
  p('colar_traseiro', 'chest', 'sec', box(0.26, 0.08, 0.07, 0.014), [0, CH + 0.1, -0.1]);
  const cap = p('capuz', 'chest', 'main', slab([[-0.2, -0.06], [0.2, -0.06], [0.2, 0.1], [0.12, 0.2], [-0.12, 0.2], [-0.2, 0.1]], 0.06, 0.014), [0, CH + 0.07, -0.13]);
  c(cap, 'capuz_friso', 'graphite', rect(0.2, 0.012, 0.012, 0.003), [0, 0.12, 0.032]);
  s('trapezio_L', 'chest', 'main', blk([{ y: -0.05, w: 0.1, d: 0.12 }, { y: 0.05, w: 0.08, d: 0.1 }], { c: 0.35 }), [0.29, CH - 0.03, -0.02]);
  // torres de ventilação (sobem atrás dos ombros, ao lado da cabeça): verde com topo cinza e grades
  for (const sd of [1]) {
    const tw = s('torre_L', 'chest', 'main', blk([{ y: -0.12, w: 0.07, d: [0.08, 0.09] }, { y: 0.2, w: 0.065, d: [0.075, 0.085] }], { c: 0.25 }), [0.22 * sd, CH + 0.06, -0.12]);
    c(tw, 'torre_grade_frente', 'dark', box(0.08, 0.1, 0.012, 0.003), [0, 0.0, 0.082]);
    for (let i = 0; i < 5; i++) c(tw, `torre_grade_lamela${i}`, 'gray', box(0.07, 0.008, 0.012, 0.002), [0, -0.04 + i * 0.02, 0.086], null, { shadow: false });
    const tp = c(tw, 'torre_topo', 'sec', blk([{ y: 0.0, w: 0.075, d: [0.09, 0.095] }, { y: 0.1, w: 0.07, d: [0.085, 0.09] }], { c: 0.22 }), [0, 0.2, 0]);
    c(tp, 'torre_topo_grade', 'dark', box(0.1, 0.07, 0.012, 0.003), [0, 0.05, 0.09]);
    for (let i = 0; i < 4; i++) c(tp, `torre_topo_lamela${i}`, 'gray', box(0.09, 0.008, 0.012, 0.002), [0, 0.025 + i * 0.016, 0.095], null, { shadow: false });
  }
  // soquete do ombro (a ombreira fica no módulo do braço)
  const shX = R.upperArm_L.x - R.chest.x, shY = R.upperArm_L.y - R.chest.y;
  s('ombro_soquete_L', 'chest', 'struct', disc(0.13, 0.08, 0.014, 12, 'x'), [shX - 0.17, shY, 0]);
  s('ombro_soquete_anel_L', 'chest', 'joint', ring(0.14, 0.09, 0.024, 12, 'x'), [shX - 0.13, shY, 0]);
  const claX = R.clavicle_L.x - R.chest.x;
  s('clavicula_barra_L', 'clavicle_L', 'joint', disc(0.04, shX - 0.2, 0.008, 10, 'x'), [(shX - 0.02) / 2 - claX, 0, 0]);

  // =========================== COSTAS ===========================
  p('mochila_carcaca', 'chest', 'struct', blk([{ y: 0.0, w: 0.3, d: [0.02, 0.12], z: -0.2 }, { y: CH - 0.02, w: 0.32, d: [0.02, 0.12], z: -0.2 }], { c: 0.3 }), [0, 0, 0]);
  const mc = p('mochila_central', 'chest', 'sec', slab([[-0.17, 0.08], [-0.09, 0.17], [0.09, 0.17], [0.17, 0.08], [0.17, -0.08], [0.09, -0.17], [-0.09, -0.17], [-0.17, -0.08]], 0.08, 0.016), [0, 0.32, -0.33], [0, PI, 0]);
  c(mc, 'mochila_central_placa', 'sec', rect(0.18, 0.18, 0.014, 0.004, 0.03), [0, 0, 0.045]);
  bolts(mc, 'mochila_central_parafuso', [[-0.12, 0.12, 0.042], [0.12, 0.12, 0.042], [-0.12, -0.12, 0.042], [0.12, -0.12, 0.042]]);
  const ml = s('mochila_lateral_L', 'chest', 'main', blk([{ y: 0.0, w: 0.09, d: [0.06, 0.1], z: -0.27 }, { y: 0.3, w: 0.08, d: [0.06, 0.09], z: -0.27 }], { c: 0.3 }), [0.24, 0.12, 0]);
  c(ml, 'mochila_lateral_grade', 'dark', box(0.1, 0.12, 0.012, 0.003), [0, 0.2, -0.37]);
  const pv = p('mochila_ventilacao', 'chest', 'graphite', slab(hexPts(0.12, 0.09), 0.07, 0.014), [0, 0.09, -0.3], [0, PI, 0]);
  vent(pv, 'mochila_ventilacao_lamelas', 0.12, 0.1, 6, [0, 0, 0.038]);
  // propulsores redondos (acendem no dash/salto)
  const mats = K.rig.mats;
  for (const sd of [1, -1]) {
    const piv = K.rig.pivotAt('chest', new V3(R.chest.x + 0.21 * sd, R.chest.y + 0.08, R.chest.z - 0.34));
    const aim = new THREE.Object3D(); aim.rotation.x = 1.2; piv.add(aim);
    aim.add(new THREE.Mesh(G.place(G.cyl(0.07, 0.085, 0.12, 14, true), [0, -0.06, 0]), mats.graphite));
    aim.add(new THREE.Mesh(G.place(G.cyl(0.092, 0.092, 0.03, 14), [0, -0.015, 0]), mats.chrome));
    aim.add(new THREE.Mesh(G.place(G.cyl(0.08, 0.08, 0.02, 14), [0, -0.1, 0]), mats.joint));
    aim.add(new THREE.Mesh(G.place(G.cyl(0.06, 0.06, 0.01, 14), [0, -0.025, 0]), mats.emis));
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.6, 12, 1, true).rotateX(PI).translate(0, -0.32, 0), glowMaterial(K.rig.ch.colors.accent, 0.8));
    flame.position.y = -0.08; aim.add(flame);
    aim.traverse((o) => { if (o.isMesh && o !== flame) K.rig.parts.push({ name: 'propulsor_' + (sd > 0 ? 'L' : 'R'), bone: 'chest', group: 'torso', seg: 'torax', mesh: o, mat: 'graphite' }); });
    K.rig.thrusters.push(new Thruster(aim, flame));
  }
  s('escapula_L', 'chest', 'main', slab(hexPts(0.1, 0.11, 0.25), 0.045, 0.012), [0.3, 0.3, -0.2], [0, PI - 0.5, 0]);
  return { core: [0, 0.12, 0.27], backCore: null };
}
