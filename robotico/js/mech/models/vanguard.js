// VANGUARD — modelo dedicado do robô do jogador (ref_jogador_folha_definitiva_v1).
// Cada peça é uma malha individual (placa, junta, pistão, falange, luz), com pivô próprio e grupo
// de condição (torso, cabeca, braco_L/R, perna_L/R) para dano por parte. Peças do lado direito são
// espelhos das do esquerdo (mesma geometria, nó espelhado). Coordenadas em metros, repouso em I-pose,
// frente = +Z, esquerda do robô = +X. Paleta: armadura principal branca, secundária vermelha,
// estrutura grafite, energia laranja (tinge com o núcleo equipado).
import * as THREE from 'three';
import * as H from '../../render/hs.js';
import { Piston, MidPlate, DrivenPlate, Louvers, Cable } from '../mechanisms.js';
import { V3 } from '../../core/math.js';

const PI = Math.PI;
const AX = new V3(1, 0, 0);
const flip = (n) => n.replace(/_L(\b|_)/, '_R$1');
// geometria em coordenadas do modelo -> centraliza e devolve o centro
const centerOf = (geo) => { geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new V3()); geo.translate(-c.x, -c.y, -c.z); return [c.x, c.y, c.z]; };
const groupOfBone = (b) => (/^(pelvis|spine|chest)/.test(b) ? 'torso' : /^(neck|head)/.test(b) ? 'cabeca' : /^(clavicle|upperArm|foreArm|hand|f_|t_)/.test(b) ? 'braco_' + (/_R/.test(b) ? 'R' : 'L') : 'perna_' + (/_R/.test(b) ? 'R' : 'L'));

export function buildVanguard(rig) {
  const part = (name, bone, mat, geo, pos = null, rot = null, o = {}) => rig.part(name, bone, mat, geo, pos, rot, o);
  const sym = (name, bone, mat, geo, pos = null, rot = null, o = {}) => rig.part(name, bone, mat, geo, pos, rot, { ...o, sym: true });
  const child = (p, name, mat, geo, pos, rot, o) => rig.child(p, name, mat, geo, pos, rot, o);
  // painel plano centrado (face +Z)
  const pan = (w, h, t, o = {}) => H.panel({ y0: -h / 2, y1: h / 2, l: -w / 2, r: w / 2, thick: t, bevel: o.bevel ?? Math.min(t * 0.4, 0.009), nu: o.nu ?? 6, nv: o.nv ?? 6, ...o });
  // placa de membro em torno do eixo vertical (cx, cz)
  const limb = (cx, cz, o) => H.wrapPlate({ bevel: Math.min((o.thick ?? 0.03) * 0.4, 0.009), crown: 0.006, ...o }).translate(cx, 0, cz);
  // fenda luminosa sobre placa de membro: moldura escura + lâmina emissiva
  const limbGlow = (name, bone, cx, cz, R, a0, a1, y0, y1, zOff) => {
    const da = 0.008 / H.pw(R, 0.5);
    sym(name + '_moldura_L', bone, 'dark', limb(cx, cz, { R, a0: a0 - da, a1: a1 + da, y0: y0 - 0.008, y1: y1 + 0.008, thick: 0.006, zOff, bevel: 0.002, crown: 0, nu: 3 }));
    sym(name + '_L', bone, 'emis', limb(cx, cz, { R, a0, a1, y0, y1, thick: 0.007, zOff: zOff + 0.002, bevel: 0.0025, crown: 0, nu: 3 }), null, null, { shadow: false });
  };
  // fenda luminosa plana (filha de uma peça)
  const flatGlow = (parent, name, w, h, pos, rot = [0, 0, 0]) => {
    child(parent, name + '_moldura', 'dark', H.cbox(w + 0.012, h + 0.012, 0.006, 0.002), pos, rot);
    child(parent, name, 'emis', H.cbox(w, h, 0.008, 0.002), [pos[0], pos[1], pos[2] + 0.002], rot, { shadow: false });
  };
  const bolt = (parent, name, pos, rot = [0, 0, 0], r = 0.0065) => child(parent, name, 'chrome', H.bolt(r, 0.006), pos, rot, { shadow: false });
  const piston = (name, A, offA, B, offB, r, opts = {}) => {
    for (const s of [1, -1]) {
      const a = s > 0 ? A : flip(A), b = s > 0 ? B : flip(B);
      const p = new Piston(rig, a, new V3(offA[0] * s, offA[1], offA[2]), b, new V3(offB[0] * s, offB[1], offB[2]), r, rig.mats, opts);
      rig.pistons.push(p);
      const g = groupOfBone(a);
      rig.parts.push({ name: (s > 0 ? name : flip(name)) + '_carcaca', bone: a, group: g, mesh: p.housing, mat: 'struct' });
      rig.parts.push({ name: (s > 0 ? name : flip(name)) + '_haste', bone: b, group: g, mesh: p.rod, mat: 'chrome' });
      if (opts.center) break;
    }
  };
  // placa intermediária entre dois ossos (ombreira, joelheira, cotoveleira)
  const midLR = (name, A, B, t, J, build) => {
    for (const s of [1, -1]) {
      const g = rig.jointGroup(name + (s > 0 ? '_L' : '_R'), s);
      const S = s > 0 ? (n) => n : flip;
      rig.mechs.push(new MidPlate(rig, S(A), S(B), t, g, S(J)));
      const jw = rig.rest[J];
      build((nm, mat, geo, posW, rot, o = {}) => (posW = posW || centerOf(geo), rig.part(s > 0 ? nm : flip(nm), S(J), mat, geo, [posW[0] - jw.x, posW[1] - jw.y, posW[2] - jw.z], rot, { ...o, parent: g, group: groupOfBone(S(J)) })));
    }
  };
  // placa articulada em dobradiça acionada pelo ângulo de outro osso (saias do quadril)
  const drivenLR = (name, bone, pivotW, src, hinge, gain, min, max, build) => {
    for (const s of [1, -1]) {
      const parent = s > 0 ? rig.bones[bone] : rig.mirrorNode(bone);
      const pv = new THREE.Object3D(); pv.name = name + (s > 0 ? '_L' : '_R');
      pv.position.set(pivotW[0], pivotW[1], pivotW[2]).sub(rig.rest[bone]); parent.add(pv);
      rig.mechs.push(new DrivenPlate(pv, rig.bones[s > 0 ? src : flip(src)], AX, hinge, gain, min, max));
      build((nm, mat, geo, posW, rot, o = {}) => (posW = posW || centerOf(geo), rig.part(s > 0 ? nm : flip(nm), bone, mat, geo, [posW[0] - pivotW[0], posW[1] - pivotW[1], posW[2] - pivotW[2]], rot, { ...o, parent: pv, group: 'torso' })));
    }
  };

  // =============================================================================================
  // PELVE (osso pelvis, origem y 1.46)
  // =============================================================================================
  part('pelve_nucleo', 'pelvis', 'struct', H.loft([
    { y: 1.29, w: 0.085, d: 0.07 }, { y: 1.35, w: 0.155, d: [0.105, 0.1] }, { y: 1.44, w: 0.19, d: [0.12, 0.115] },
    { y: 1.52, w: 0.175, d: [0.118, 0.11] }, { y: 1.58, w: 0.15, d: [0.104, 0.1] }], { n: 3 }));
  sym('quadril_esfera_L', 'pelvis', 'joint', H.disc(0.072, 0.1, 0.022, 20, 'x'), [0.2, 1.40, 0]);
  part('cinto', 'pelvis', 'joint', H.loft([{ y: 1.532, w: 0.186, d: [0.13, 0.12] }, { y: 1.552, w: 0.19, d: [0.133, 0.123] }, { y: 1.58, w: 0.172, d: [0.12, 0.11] }], { n: 3.4, capInset: 0.6, sub: 1 }));
  const fivela = part('cinto_fivela', 'pelvis', 'gray', H.trap(0.1, 0.08, 0.05, 0.03, 0.006), [0, 1.556, 0.135]);
  flatGlow(fivela, 'cinto_fivela_luz', 0.05, 0.008, [0, 0, 0.015]);
  for (const [x, z, yaw] of [[0.085, 0.126, 0.55], [0.13, 0.1, 0.85], [0.165, 0.06, 1.15]]) sym(`cinto_luz_${x}_L`, 'pelvis', 'emis', H.cbox(0.02, 0.009, 0.008, 0.002), [x, 1.556, z], [0, yaw, 0], { shadow: false });
  sym('cinto_trava_L', 'pelvis', 'gray', H.cbox(0.035, 0.04, 0.03, 0.005), [0.17, 1.556, -0.05], [0, PI / 2, 0]);
  part('cinto_trava_traseira', 'pelvis', 'gray', H.cbox(0.07, 0.04, 0.03, 0.006), [0, 1.556, -0.125]);
  // tapa-sexo em V
  const cod = part('pelve_frontal', 'pelvis', 'main', pan(0.22, 0.24, 0.035, {
    l: [[0, -0.024], [0.45, -0.07], [1, -0.108]], r: [[0, 0.024], [0.45, 0.07], [1, 0.108]], crown: 0.012, wrap: 0.22, bevel: 0.011, nv: 8,
  }), [0, 1.395, 0.112], [0.14, 0, 0]);
  child(cod, 'pelve_frontal_vermelho', 'sec', pan(0.1, 0.15, 0.012, { l: [[0, -0.01], [1, -0.05]], r: [[0, 0.01], [1, 0.05]], wrap: 0.22, bevel: 0.004, zOff: 0.036 }), [0, 0.0, 0]);
  flatGlow(cod, 'pelve_frontal_fenda', 0.07, 0.009, [0, 0.095, 0.038]);
  part('pelve_virilha', 'pelvis', 'struct', H.cbox(0.1, 0.07, 0.15, 0.012), [0, 1.31, -0.01]);
  part('pelve_virilha_junta', 'pelvis', 'joint', H.disc(0.03, 0.07, 0.008, 16, 'z'), [0, 1.30, 0.06]);
  // saias laterais acionadas pela coxa
  drivenLR('saia', 'pelvis', [0.25, 1.535, 0.005], 'thigh_L', AX, 0.55, -1.0, 0.3, (P) => {
    const t = P('saia_lateral_L', 'main', pan(0.22, 0.22, 0.03, { l: [[0, -0.1], [0.85, -0.11], [1, -0.08]], r: [[0, 0.09], [0.15, 0.115], [1, 0.1]], crown: 0.012, wrap: 0.3, bend: 0.6, bevel: 0.01, nv: 8 }), [0.335, 1.42, 0.005], [-0.17, PI / 2, 0]);
    child(t, 'saia_lateral_friso_L', 'sec', pan(0.2, 0.032, 0.012, { wrap: 0.3, zOff: 0.03, bevel: 0.004 }), [0.0, -0.088, 0]);
    child(t, 'saia_lateral_risca_L', 'sec', pan(0.022, 0.13, 0.008, { zOff: 0.036, bevel: 0.003 }), [0.03, 0.01, 0], [0, 0, 0.5]);
    child(t, 'saia_lateral_risca2_L', 'sec', pan(0.014, 0.09, 0.008, { zOff: 0.036, bevel: 0.003 }), [0.06, 0.0, 0], [0, 0, 0.5]);
    bolt(t, 'saia_parafuso_a_L', [-0.07, 0.085, 0.04]); bolt(t, 'saia_parafuso_b_L', [0.07, 0.085, 0.04]);
    P('saia_dobradica_L', 'joint', H.disc(0.022, 0.12, 0.005, 14, 'z'), [0.26, 1.535, 0.005], [0, PI / 2, 0]);
  });
  drivenLR('gluteo', 'pelvis', [0.09, 1.505, -0.115], 'thigh_L', AX, -0.6, -0.25, 0.9, (P) => {
    const g = P('gluteo_placa_L', 'main', pan(0.15, 0.17, 0.03, { l: [[0, -0.065], [1, -0.075]], r: [[0, 0.06], [0.7, 0.075], [1, 0.07]], crown: 0.012, wrap: 0.25, bevel: 0.01 }), [0.1, 1.415, -0.13], [-0.15, PI, 0]);
    child(g, 'gluteo_friso_L', 'sec', pan(0.12, 0.022, 0.01, { zOff: 0.03, wrap: 0.25, bevel: 0.003 }), [0, -0.065, 0]);
  });

  // =============================================================================================
  // CINTURA / ABDÔMEN (spine1 origem y 1.56, spine2 origem y 1.66)
  // =============================================================================================
  part('cintura_nucleo', 'spine1', 'joint', H.stack([[0.115, 0.012], [0.128, 0.016], [0.11, 0.01], [0.128, 0.016], [0.11, 0.01], [0.124, 0.016], [0.112, 0.01]], 28), [0, 1.605, -0.01], null);
  rig.parts[rig.parts.length - 1].mesh.scale.set(1, 1, 0.85);
  part('cintura_coluna', 'spine1', 'struct', H.loft([{ y: 1.55, w: 0.14, d: [0.1, 0.1] }, { y: 1.66, w: 0.13, d: [0.095, 0.095] }], { n: 3, sub: 1 }));
  sym('abdomen_inferior_L', 'spine1', 'graphite', pan(0.074, 0.052, 0.024, { l: [[0, -0.034], [1, -0.037]], r: [[0, 0.03], [1, 0.037]], crown: 0.006, wrap: 0.2, bevel: 0.006 }), [0.044, 1.607, 0.094], [0.05, 0.22, 0]);
  sym('obliquo_L', 'spine1', 'main', pan(0.075, 0.075, 0.026, { l: [[0, -0.03], [1, -0.037]], r: [[0, 0.03], [1, 0.037]], crown: 0.008, wrap: 0.16, bevel: 0.008 }), [0.112, 1.612, 0.03], [0, 1.15, 0]);
  sym('cintura_luz_L', 'spine1', 'emis', H.cbox(0.008, 0.04, 0.008, 0.002), [0.088, 1.61, 0.084], [0, 0.65, 0], { shadow: false });
  part('coluna_seg1', 'spine1', 'struct', H.cbox(0.075, 0.05, 0.04, 0.008), [0, 1.61, -0.115]);
  part('coluna_seg1_crista', 'spine1', 'gray', H.cbox(0.026, 0.056, 0.024, 0.005), [0, 1.61, -0.138]);
  part('abdomen_nucleo', 'spine2', 'struct', H.loft([{ y: 1.62, w: 0.14, d: [0.105, 0.1], z: -0.012 }, { y: 1.69, w: 0.158, d: [0.115, 0.105], z: -0.012 }, { y: 1.76, w: 0.185, d: [0.125, 0.115], z: -0.012 }], { n: 3, sub: 2 }));
  sym('abdomen_medio_L', 'spine2', 'graphite', pan(0.078, 0.054, 0.024, { l: [[0, -0.036], [1, -0.039]], r: [[0, 0.036], [1, 0.039]], crown: 0.006, wrap: 0.2, bevel: 0.006 }), [0.046, 1.664, 0.099], [0.04, 0.22, 0]);
  sym('abdomen_superior_L', 'spine2', 'graphite', pan(0.088, 0.056, 0.024, { l: [[0, -0.038], [1, -0.044]], r: [[0, 0.038], [1, 0.044]], crown: 0.006, wrap: 0.2, bevel: 0.006 }), [0.05, 1.724, 0.107], [0.0, 0.24, 0]);
  sym('abdomen_aresta_L', 'spine2', 'gray', H.cbox(0.075, 0.006, 0.01, 0.002), [0.048, 1.693, 0.126], [0, 0.22, 0]);
  sym('abdomen_aresta2_L', 'spine2', 'gray', H.cbox(0.08, 0.006, 0.01, 0.002), [0.05, 1.755, 0.132], [0, 0.24, 0]);
  part('abdomen_sulco', 'spine2', 'dark', H.cbox(0.012, 0.13, 0.02, 0.003), [0, 1.69, 0.104]);
  sym('costela_lateral_L', 'spine2', 'main', pan(0.085, 0.1, 0.028, { l: [[0, -0.035], [1, -0.042]], r: [[0, 0.04], [1, 0.043]], crown: 0.008, wrap: 0.18, bevel: 0.008 }), [0.128, 1.70, 0.035], [0, 1.0, 0]);
  sym('costela_luz_L', 'spine2', 'emis', H.cbox(0.008, 0.075, 0.008, 0.002), [0.104, 1.70, 0.09], [0, 0.62, 0.35], { shadow: false });
  part('coluna_seg2', 'spine2', 'struct', H.cbox(0.08, 0.055, 0.04, 0.008), [0, 1.70, -0.122]);
  part('coluna_seg2_crista', 'spine2', 'gray', H.cbox(0.026, 0.06, 0.024, 0.005), [0, 1.70, -0.145]);
  piston('abdomen_pistao_L', 'pelvis', [0.125, 0.06, -0.035], 'chest', [0.135, 0.07, -0.03], 0.012);

  // =============================================================================================
  // TÓRAX (osso chest, origem y 1.74) — núcleo frontal, peitorais vermelhos, reator dorsal
  // =============================================================================================
  part('torax_nucleo', 'chest', 'struct', H.loft([
    { y: 1.72, w: 0.18, d: [0.125, 0.115], z: -0.01 }, { y: 1.80, w: 0.245, d: [0.15, 0.135], z: -0.01 }, { y: 1.92, w: 0.27, d: [0.163, 0.145], z: -0.01 },
    { y: 2.02, w: 0.262, d: [0.158, 0.14], z: -0.01 }, { y: 2.10, w: 0.19, d: [0.125, 0.12], z: -0.012 }, { y: 2.15, w: 0.11, d: 0.085, z: -0.015 }], { n: 3.2, sub: 3, seg: 32 }));
  // moldura octogonal do núcleo
  const frameProf = [[0.07, 0], [0.11, 0], [0.118, 0.007], [0.118, 0.024], [0.108, 0.032], [0.076, 0.032], [0.07, 0.026]];
  const coreFrame = part('nucleo_moldura', 'chest', 'gray', H.lathe(frameProf, 8, 'z', { phi0: PI / 8, crease: 0.3 }), [0, 1.93, 0.146]);
  part('nucleo_anel_interno', 'chest', 'joint', H.lathe([[0.062, 0], [0.074, 0], [0.074, 0.03], [0.066, 0.034], [0.062, 0.034]], 32, 'z'), [0, 1.93, 0.146]);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + PI / 8; bolt(coreFrame, 'nucleo_parafuso_' + i, [Math.cos(a) * 0.094, Math.sin(a) * 0.094, 0.032], [PI / 2, 0, 0]); }
  part('esterno_superior', 'chest', 'gray', H.trap(0.12, 0.075, 0.06, 0.03, 0.007), [0, 2.045, 0.13], [-0.4, 0, 0]);
  const esternoInf = part('esterno_inferior', 'chest', 'main', pan(0.2, 0.1, 0.03, { l: [[0, -0.025], [1, -0.095]], r: [[0, 0.025], [1, 0.095]], crown: 0.01, wrap: 0.25, bevel: 0.009 }), [0, 1.812, 0.13], [0.18, 0, 0]);
  child(esternoInf, 'esterno_inferior_vermelho', 'sec', pan(0.07, 0.05, 0.01, { l: [[0, -0.008], [1, -0.035]], r: [[0, 0.008], [1, 0.035]], zOff: 0.031, wrap: 0.25, bevel: 0.003 }), [0, 0.012, 0]);
  sym('esterno_luz_L', 'chest', 'emis', H.cbox(0.045, 0.008, 0.008, 0.002), [0.06, 1.80, 0.155], [0.18, 0.25, -0.6], { shadow: false });
  // peitorais
  const pec = sym('peitoral_L', 'chest', 'sec', pan(0.21, 0.2, 0.038, {
    l: [[0, -0.004], [0.4, -0.034], [0.75, -0.086], [1, -0.1]], r: [[0, 0.04], [0.35, 0.1], [1, 0.106]],
    crown: 0.014, wrap: 0.3, bend: 0.45, bevel: 0.012, nu: 8, nv: 8,
  }), [0.18, 1.98, 0.138], [-0.12, 0.44, 0]);
  flatGlow(pec, 'peitoral_fenda1', 0.075, 0.011, [0.005, 0.035, 0.042], [0, 0, 0.12]);
  flatGlow(pec, 'peitoral_fenda2', 0.055, 0.011, [0.02, 0.005, 0.042], [0, 0, 0.12]);
  child(pec, 'peitoral_inserto', 'gray', pan(0.05, 0.05, 0.01, { l: [[0, -0.025], [1, -0.012]], r: [[0, 0.025], [1, 0.02]], bevel: 0.003 }), [0.045, -0.05, 0.04], [0, 0, 0]);
  bolt(pec, 'peitoral_parafuso_a', [0.07, 0.07, 0.036], [PI / 2, 0, 0]);
  bolt(pec, 'peitoral_parafuso_b', [-0.05, 0.075, 0.036], [PI / 2, 0, 0]);
  const subpec = sym('subpeitoral_L', 'chest', 'sec', pan(0.11, 0.07, 0.028, { l: [[0, -0.045], [1, -0.055]], r: [[0, 0.025], [1, 0.055]], crown: 0.008, wrap: 0.25, bevel: 0.008 }), [0.15, 1.85, 0.128], [0.18, 0.5, 0]);
  flatGlow(subpec, 'subpeitoral_fenda', 0.05, 0.009, [0.005, 0.0, 0.03], [0, 0, -0.25]);
  sym('peito_deltoide_L', 'chest', 'main', pan(0.1, 0.1, 0.028, { l: [[0, -0.045], [1, -0.05]], r: [[0, 0.04], [1, 0.05]], crown: 0.01, wrap: 0.2, bevel: 0.009 }), [0.25, 2.035, 0.085], [-0.35, 0.95, 0]);
  sym('colar_L', 'chest', 'main', pan(0.13, 0.055, 0.026, { l: [[0, -0.065], [1, -0.05]], r: [[0, 0.065], [1, 0.06]], crown: 0.006, wrap: 0.25, bevel: 0.008 }), [0.12, 2.09, 0.085], [-0.75, 0.3, 0]);
  sym('trapezio_L', 'chest', 'sec', pan(0.13, 0.1, 0.03, { l: [[0, -0.065], [1, -0.05]], r: [[0, 0.065], [1, 0.045]], crown: 0.01, bend: 0.25, bevel: 0.009 }), [0.15, 2.115, -0.015], [-1.25, 0, -0.3], { order: 'ZXY' });
  sym('trapezio_friso_L', 'chest', 'gray', H.cbox(0.11, 0.012, 0.03, 0.004), [0.16, 2.1, 0.035], [0, 0, -0.3]);
  // laterais: costelas em lamelas sob o braço
  for (let i = 0; i < 4; i++) sym(`flanco_lamela_${i}_L`, 'chest', 'gray', pan(0.11, 0.032, 0.014, { wrap: 0.2, bevel: 0.004 }), [0.238, 1.80 + i * 0.04, -0.005], [-0.25, PI / 2, 0]);
  sym('flanco_placa_L', 'chest', 'main', pan(0.12, 0.09, 0.028, { crown: 0.008, wrap: 0.2, bevel: 0.008, l: [[0, -0.05], [1, -0.06]], r: [[0, 0.05], [1, 0.06]] }), [0.235, 1.98, -0.005], [0, PI / 2, 0]);
  sym('ombro_soquete_L', 'chest', 'struct', H.disc(0.09, 0.05, 0.012, 24, 'x'), [0.265, 2.03, -0.01]);
  sym('ombro_soquete_anel_L', 'chest', 'joint', H.lathe([[0.06, 0], [0.095, 0], [0.098, 0.006], [0.098, 0.014], [0.06, 0.014]], 24, 'x'), [0.287, 2.03, -0.01]);
  // costas: reator dorsal + escápulas + placas lombares + aletas
  part('reator_moldura', 'chest', 'struct', H.lathe([[0.12, 0], [0.158, 0], [0.165, 0.01], [0.165, 0.032], [0.152, 0.042], [0.124, 0.042], [0.12, 0.034]], 32, 'z'), [0, 1.95, -0.148], [0, PI, 0]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    part('reator_garra_' + i, 'chest', 'gray', H.cbox(0.03, 0.024, 0.02, 0.004), [Math.sin(a) * 0.172, 1.95 + Math.cos(a) * 0.172, -0.178], [0, 0, -a]);
  }
  part('reator_luz_externa', 'chest', 'emis', H.lathe([[0.16, 0], [0.165, 0], [0.165, 0.004], [0.16, 0.004]], 48, 'z'), [0, 1.95, -0.191], [0, PI, 0], { shadow: false });
  const esc = sym('escapula_L', 'chest', 'main', pan(0.12, 0.17, 0.032, { l: [[0, -0.045], [0.6, -0.06], [1, -0.05]], r: [[0, 0.05], [0.5, 0.065], [1, 0.055]], crown: 0.012, wrap: 0.25, bend: 0.4, bevel: 0.01 }), [0.205, 1.975, -0.13], [0.05, PI - 0.6, 0]);
  child(esc, 'escapula_friso', 'sec', pan(0.09, 0.03, 0.01, { wrap: 0.25, zOff: 0.033, bevel: 0.003 }), [0, 0.07, 0]);
  flatGlow(esc, 'escapula_fenda', 0.008, 0.07, [0.035, -0.02, 0.038]);
  sym('lombar_L', 'chest', 'main', pan(0.12, 0.08, 0.03, { l: [[0, -0.05], [1, -0.06]], r: [[0, 0.055], [1, 0.06]], crown: 0.01, wrap: 0.22, bevel: 0.009 }), [0.095, 1.775, -0.128], [0.1, PI - 0.35, 0]);
  sym('lombar_vermelho_L', 'chest', 'sec', H.cbox(0.05, 0.02, 0.012, 0.004), [0.13, 1.81, -0.145], [0.1, PI - 0.35, 0]);
  const fins = [];
  for (let i = 0; i < 4; i++) {
    const f = part('aleta_dorsal_' + i, 'chest', 'gray', pan(0.07, 0.02, 0.006, { bevel: 0.002 }), [0, 1.765 + i * 0.022, -0.148], [0, PI, 0]);
    f.userData.dir = 1; fins.push(f);
  }
  rig.louvers.push(new Louvers(fins, 'x', 0.9));
  part('aleta_dorsal_moldura', 'chest', 'dark', H.cbox(0.085, 0.1, 0.012, 0.003), [0, 1.797, -0.14]);
  part('pescoco_colar', 'chest', 'gray', H.loft([{ y: 2.115, w: 0.1, d: [0.085, 0.08], z: -0.02 }, { y: 2.15, w: 0.085, d: [0.072, 0.07], z: -0.02 }], { n: 2.6, sub: 1, capInset: 0.7 }));
  part('clavicula_barra_L', 'clavicle_L', 'joint', H.disc(0.026, 0.2, 0.006, 12, 'x'), [0.17, 2.036, -0.01]);
  part('clavicula_barra_R', 'clavicle_R', 'joint', H.disc(0.026, 0.2, 0.006, 12, 'x'), [-0.17, 2.036, -0.01]);

  // =============================================================================================
  // PESCOÇO E CABEÇA (neck y 2.12, head y 2.22)
  // =============================================================================================
  part('pescoco_nucleo', 'neck', 'joint', H.stack([[0.05, 0.014], [0.058, 0.012], [0.047, 0.012], [0.058, 0.012], [0.047, 0.012], [0.054, 0.014]], 20), [0, 2.17, -0.02]);
  piston('pescoco_pistao_L', 'chest', [0.042, 0.37, 0.035], 'head', [0.036, 0.02, 0.03], 0.008, { housing: 0.55, rod: 0.55 });
  for (const s of [1, -1]) {
    const c = new Cable(rig, 'chest', new V3(0.05 * s, 0.37, -0.075), 'head', new V3(0.04 * s, 0.03, -0.08), 0.007, rig.mats.dark, 6, 1.1);
    rig.mechs.push(c); for (const m of c.segs) rig.parts.push({ name: 'pescoco_cabo_' + (s > 0 ? 'L' : 'R'), bone: 'neck', group: 'cabeca', mesh: m, mat: 'dark' });
  }
  part('cranio_nucleo', 'head', 'struct', H.loft([
    { y: 2.19, w: 0.06, d: 0.06 }, { y: 2.24, w: 0.085, d: [0.1, 0.09] }, { y: 2.33, w: 0.1, d: [0.112, 0.11] },
    { y: 2.43, w: 0.096, d: [0.108, 0.105] }, { y: 2.49, w: 0.07, d: [0.08, 0.08] }], { n: 2.6, sub: 2 }));
  // capacete vermelho
  part('elmo_crista', 'head', 'sec', pan(0.075, 0.27, 0.03, { l: [[0, -0.008], [0.25, -0.032], [1, -0.03]], r: [[0, 0.008], [0.25, 0.032], [1, 0.03]], bend: 0.135, crown: 0.008, bevel: 0.009, nv: 12 }), [0, 2.485, 0.01], [-PI / 2, 0, 0], { order: 'ZXY' });
  part('elmo_crista_aresta', 'head', 'gray', pan(0.012, 0.2, 0.012, { bend: 0.165, bevel: 0.004, nv: 10 }), [0, 2.52, -0.01], [-PI / 2, 0, 0], { order: 'ZXY' });
  sym('elmo_lateral_L', 'head', 'sec', pan(0.1, 0.25, 0.028, { l: [[0, -0.02], [0.3, -0.045], [1, -0.04]], r: [[0, 0.03], [0.4, 0.045], [1, 0.035]], bend: 0.13, crown: 0.008, bevel: 0.008, nv: 10 }), [0.068, 2.45, 0.0], [-PI / 2, 0, -0.95], { order: 'ZXY' });
  sym('elmo_tempora_L', 'head', 'sec', pan(0.12, 0.07, 0.024, { l: [[0, -0.05], [1, -0.065]], r: [[0, 0.06], [1, 0.05]], wrap: 0.12, crown: 0.006, bevel: 0.007 }), [0.1, 2.395, 0.0], [-0.25, PI / 2, 0]);
  sym('elmo_guarda_face_L', 'head', 'sec', pan(0.045, 0.085, 0.022, { l: [[0, -0.012], [1, -0.022]], r: [[0, 0.02], [1, 0.022]], crown: 0.005, bevel: 0.006 }), [0.083, 2.33, 0.065], [0.05, 1.05, 0]);
  sym('elmo_testa_L', 'head', 'sec', pan(0.1, 0.065, 0.028, { l: [[0, -0.045], [1, -0.05]], r: [[0, 0.03], [1, 0.05]], crown: 0.006, wrap: 0.12, bevel: 0.008 }), [0.042, 2.405, 0.103], [-0.3, 0.38, 0.38]);
  sym('elmo_testa_aresta_L', 'head', 'dark', H.cbox(0.08, 0.008, 0.012, 0.002), [0.04, 2.385, 0.118], [-0.3, 0.38, 0.38]);
  part('rosto_placa', 'head', 'graphite', pan(0.13, 0.12, 0.025, { l: [[0, -0.035], [0.6, -0.06], [1, -0.065]], r: [[0, 0.035], [0.6, 0.06], [1, 0.065]], wrap: 0.09, crown: 0.006, bevel: 0.007 }), [0, 2.315, 0.088]);
  part('visor_vidro', 'head', 'glass', pan(0.135, 0.034, 0.012, { wrap: 0.09, bevel: 0.003, l: [[0, -0.06], [1, -0.068]], r: [[0, 0.06], [1, 0.068]] }), [0, 2.368, 0.106]);
  sym('visor_olho_L', 'head', 'visor', pan(0.06, 0.016, 0.01, { l: [[0, -0.03], [1, -0.03]], r: [[0, 0.022], [1, 0.03]], bevel: 0.003 }), [0.033, 2.366, 0.117], [0, 0.35, 0.3], { shadow: false });
  sym('bochecha_L', 'head', 'gray', pan(0.06, 0.075, 0.022, { l: [[0, -0.02], [1, -0.03]], r: [[0, 0.025], [1, 0.03]], crown: 0.005, bevel: 0.006 }), [0.065, 2.315, 0.08], [0.1, 0.75, -0.18]);
  sym('rosto_vinco_L', 'head', 'gray', pan(0.035, 0.06, 0.012, { l: [[0, -0.012], [1, -0.018]], r: [[0, 0.018], [1, 0.018]], bevel: 0.004 }), [0.032, 2.3, 0.112], [0.05, 0.32, 0]);
  sym('rosto_nariz_L', 'head', 'gray', H.cbox(0.012, 0.045, 0.012, 0.003), [0.009, 2.325, 0.116], [0.1, 0.2, 0]);
  sym('mandibula_lateral_L', 'head', 'graphite', pan(0.07, 0.06, 0.018, { wrap: 0.1, bevel: 0.005, l: [[0, -0.03], [1, -0.035]], r: [[0, 0.025], [1, 0.035]] }), [0.07, 2.265, 0.04], [0.15, 1.15, 0]);
  sym('cabeca_lateral_inf_L', 'head', 'gray', pan(0.1, 0.035, 0.014, { wrap: 0.12, bevel: 0.004 }), [0.1, 2.285, -0.015], [0, PI / 2, 0]);
  part('mandibula', 'head', 'struct', H.cbox(0.075, 0.042, 0.04, 0.008), [0, 2.255, 0.088]);
  const boca = part('boca_grade', 'head', 'joint', H.cbox(0.05, 0.03, 0.012, 0.003), [0, 2.262, 0.112]);
  for (let i = 0; i < 3; i++) child(boca, 'boca_lamela_' + i, 'gray', H.cbox(0.046, 0.005, 0.006, 0.0015), [0, -0.009 + i * 0.009, 0.007]);
  part('queixo', 'head', 'gray', H.trap(0.04, 0.075, 0.03, 0.035, 0.007), [0, 2.226, 0.083], [0.35, 0, 0]);
  sym('cabeca_lateral_L', 'head', 'struct', pan(0.15, 0.11, 0.022, { wrap: 0.12, crown: 0.005, bevel: 0.006, l: [[0, -0.06], [1, -0.075]], r: [[0, 0.07], [1, 0.07]] }), [0.092, 2.33, -0.01], [0, PI / 2, 0]);
  const ear = sym('orelha_disco_L', 'head', 'gray', H.disc(0.046, 0.032, 0.008, 28, 'x'), [0.118, 2.335, 0.0]);
  child(ear, 'orelha_anel', 'emis', H.lathe([[0.03, 0], [0.039, 0], [0.039, 0.006], [0.03, 0.006]], 32, 'x'), [0.014, 0, 0], null, { shadow: false });
  child(ear, 'orelha_centro', 'dark', H.disc(0.024, 0.012, 0.003, 24, 'x'), [0.016, 0, 0]);
  child(ear, 'orelha_ponto', 'emis', H.disc(0.009, 0.008, 0.002, 16, 'x'), [0.021, 0, 0], null, { shadow: false });
  // chifres
  const horn = sym('chifre_L', 'head', 'sec', H.panel({ y0: 0, y1: 0.29, l: [[0, -0.042], [0.45, -0.024], [1, -0.002]], r: [[0, 0.03], [0.5, 0.016], [1, 0.002]], thick: 0.026, bevel: 0.008, nu: 3, nv: 10, crown: 0.005, bend: 0.6 }), [0.088, 2.405, -0.015], [-0.62, PI / 2, -0.42], { order: 'ZXY' });
  child(horn, 'chifre_luz', 'emis', H.panel({ y0: 0.035, y1: 0.24, l: [[0, -0.036], [1, -0.008]], r: [[0, -0.026], [1, -0.004]], thick: 0.005, bevel: 0.0015, nu: 1, nv: 6, zOff: 0.026, bend: 0.6 }), [0, 0, 0], null, { shadow: false });
  child(horn, 'chifre_aresta', 'gray', H.panel({ y0: 0.0, y1: 0.12, l: [[0, 0.012], [1, 0.006]], r: [[0, 0.028], [1, 0.014]], thick: 0.006, bevel: 0.002, nu: 1, nv: 4, zOff: 0.026, bend: 0.6 }), [0, 0, 0]);
  sym('chifre_base_L', 'head', 'gray', H.cbox(0.03, 0.05, 0.06, 0.006), [0.096, 2.405, -0.01], [0, 0, -0.38]);
  part('nuca_placa', 'head', 'sec', pan(0.16, 0.12, 0.026, { wrap: 0.11, crown: 0.008, bevel: 0.008, l: [[0, -0.06], [1, -0.075]], r: [[0, 0.06], [1, 0.075]] }), [0, 2.385, -0.098], [0.1, PI, 0]);
  part('nuca_protecao', 'head', 'struct', pan(0.12, 0.06, 0.02, { wrap: 0.1, bevel: 0.006 }), [0, 2.262, -0.092], [0.45, PI, 0]);

  // =============================================================================================
  // BRAÇOS (upperArm 0.36/2.036, foreArm 1.666, hand 1.306) — autorado no esquerdo
  // =============================================================================================
  const ax = 0.36, az = -0.01;
  sym('ombro_esfera_L', 'upperArm_L', 'joint', H.lathe([[0, -0.075], [0.04, -0.066], [0.068, -0.04], [0.078, 0], [0.068, 0.04], [0.04, 0.066], [0, 0.075]], 20, 'x'), [ax, 2.036, az]);
  sym('braco_nucleo_L', 'upperArm_L', 'struct', H.loft([{ y: 2.0, w: 0.068, d: 0.068, x: ax, z: az }, { y: 1.9, w: 0.074, d: 0.074, x: ax, z: az }, { y: 1.78, w: 0.064, d: 0.064, x: ax, z: az }, { y: 1.69, w: 0.058, d: 0.06, x: ax, z: az }], { n: 2.8 }));
  sym('biceps_frontal_L', 'upperArm_L', 'main', limb(ax, az, { R: [[0, 0.078], [0.6, 0.088], [1, 0.084]], a0: [[0, -0.55], [1, -0.4]], a1: [[0, 0.62], [1, 0.75]], y0: 1.74, y1: 1.94, thick: 0.027, crown: 0.007 }));
  sym('biceps_externo_L', 'upperArm_L', 'main', limb(ax, az, { R: [[0, 0.078], [0.6, 0.088], [1, 0.084]], a0: [[0, 0.72], [1, 0.85]], a1: [[0, 1.95], [1, 2.05]], y0: 1.73, y1: 1.95, thick: 0.027, crown: 0.007 }));
  sym('biceps_friso_L', 'upperArm_L', 'sec', limb(ax, az, { R: [[0, 0.078], [0.6, 0.088], [1, 0.084]], a0: 1.15, a1: 1.42, y0: 1.75, y1: 1.93, thick: 0.009, zOff: 0.028, crown: 0, bevel: 0.003 }));
  sym('triceps_L', 'upperArm_L', 'gray', limb(ax, az, { R: 0.08, a0: 2.15, a1: 3.85, y0: 1.75, y1: 1.93, thick: 0.024, crown: 0.006 }));
  sym('braco_interno_L', 'upperArm_L', 'struct', limb(ax, az, { R: 0.074, a0: -2.2, a1: -0.65, y0: 1.77, y1: 1.92, thick: 0.018, crown: 0.004 }));
  sym('braco_anel_L', 'upperArm_L', 'joint', H.stack([[0.072, 0.008], [0.078, 0.01], [0.07, 0.008]], 24), [ax, 1.965, az]);
  piston('biceps_pistao_L', 'upperArm_L', [-0.035, -0.12, 0.062], 'foreArm_L', [-0.03, -0.07, 0.055], 0.011);
  // ombreira (placa intermediária clavícula -> braço)
  midLR('ombreira', 'clavicle_L', 'upperArm_L', 0.68, 'upperArm_L', (P) => {
    const px = ax + 0.045;
    P('ombreira_volume_L', 'main', H.loft([
      { y: 1.955, w: [0.118, 0.07], d: 0.112, x: px, z: az }, { y: 2.03, w: [0.148, 0.088], d: 0.13, x: px, z: az },
      { y: 2.11, w: [0.14, 0.088], d: 0.122, x: px, z: az }, { y: 2.162, w: [0.105, 0.072], d: 0.094, x: px, z: az }], { n: 3.6, sub: 2, seg: 28, capInset: 0.82, capH: 0.014 }));
    const face = P('ombreira_face_L', 'main', H.panel({ y0: -0.085, y1: 0.085, l: [[0, -0.09], [0.7, -0.112], [1, -0.08]], r: [[0, 0.085], [0.6, 0.11], [1, 0.07]], thick: 0.026, bevel: 0.01, crown: 0.012, wrap: 0.22, bend: 0.3, nu: 8, nv: 8 }), [px + 0.142, 2.045, az], [0, PI / 2, 0.16], { order: 'ZXY' });
    child(face, 'ombreira_emblema', 'sec', H.panel({ y0: -0.06, y1: 0.06, l: [[0, -0.004], [0.3, -0.044], [0.62, -0.032], [1, -0.012]], r: [[0, 0.004], [0.3, 0.044], [0.62, 0.032], [1, 0.012]], thick: 0.006, bevel: 0.002, nu: 6, nv: 8, wrap: 0.22, bend: 0.3, zOff: 0.036 }), [0, 0.0, 0]);
    child(face, 'ombreira_emblema_asa_a', 'sec', H.panel({ y0: -0.03, y1: 0.03, l: [[0, -0.004], [1, -0.03]], r: [[0, 0.004], [1, -0.018]], thick: 0.006, bevel: 0.002, nu: 3, nv: 4, wrap: 0.22, bend: 0.3, zOff: 0.036 }), [-0.045, 0.035, 0]);
    child(face, 'ombreira_emblema_asa_b', 'sec', H.panel({ y0: -0.03, y1: 0.03, l: [[0, -0.004], [1, 0.018]], r: [[0, 0.004], [1, 0.03]], thick: 0.006, bevel: 0.002, nu: 3, nv: 4, wrap: 0.22, bend: 0.3, zOff: 0.036 }), [0.045, 0.035, 0]);
    const top = P('ombreira_topo_L', 'main', H.panel({ y0: -0.11, y1: 0.11, l: [[0, -0.07], [0.3, -0.105], [1, -0.08]], r: [[0, 0.07], [0.3, 0.105], [1, 0.08]], thick: 0.028, bevel: 0.01, crown: 0.012, wrap: 0.3, bend: 0.35, nu: 8, nv: 8 }), [px + 0.03, 2.172, az], [-PI / 2 + 0.05, 0, -0.32], { order: 'ZXY' });
    child(top, 'ombreira_topo_aresta', 'gray', H.panel({ y0: -0.1, y1: 0.1, l: -0.006, r: 0.006, thick: 0.01, bevel: 0.003, nu: 1, nv: 8, bend: 0.35, zOff: 0.036 }), [0.02, 0, 0]);
    P('ombreira_frente_L', 'sec', pan(0.13, 0.15, 0.024, { l: [[0, -0.055], [1, -0.065]], r: [[0, 0.06], [1, 0.065]], crown: 0.008, wrap: 0.22, bevel: 0.008 }), [px + 0.04, 2.045, az + 0.13], [0, 0.3, 0]);
    P('ombreira_tras_L', 'gray', pan(0.12, 0.14, 0.022, { crown: 0.006, wrap: 0.22, bevel: 0.007 }), [px + 0.04, 2.045, az - 0.128], [0, PI - 0.3, 0]);
    P('ombreira_camada1_L', 'sec', pan(0.26, 0.055, 0.024, { wrap: 0.17, crown: 0.006, bevel: 0.007, l: [[0, -0.12], [1, -0.13]], r: [[0, 0.12], [1, 0.13]] }), [px + 0.11, 1.945, az], [0.28, PI / 2, 0]);
    P('ombreira_camada2_L', 'sec', pan(0.22, 0.05, 0.022, { wrap: 0.15, crown: 0.006, bevel: 0.007, l: [[0, -0.1], [1, -0.11]], r: [[0, 0.1], [1, 0.11]] }), [px + 0.1, 1.9, az], [0.33, PI / 2, 0]);
    P('ombreira_camada_friso_L', 'gray', pan(0.2, 0.012, 0.012, { wrap: 0.17, bevel: 0.003 }), [px + 0.125, 1.925, az], [0.3, PI / 2, 0]);
    const vent = P('ombreira_ventilacao_L', 'dark', H.cbox(0.06, 0.05, 0.012, 0.003), [px + 0.06, 2.06, az - 0.142], [0, 0, 0]);
    for (let i = 0; i < 3; i++) child(vent, 'ombreira_ventilacao_luz' + i, 'emis', H.cbox(0.045, 0.006, 0.006, 0.0015), [0, -0.014 + i * 0.014, -0.005], null, { shadow: false });
  });
  // cotovelo
  sym('cotovelo_eixo_L', 'foreArm_L', 'joint', H.disc(0.05, 0.13, 0.01, 20, 'x'), [ax, 1.666, az]);
  sym('cotovelo_tampa_ext_L', 'foreArm_L', 'gray', H.disc(0.046, 0.022, 0.006, 20, 'x'), [ax + 0.07, 1.666, az]);
  sym('cotovelo_tampa_int_L', 'foreArm_L', 'gray', H.disc(0.04, 0.018, 0.005, 20, 'x'), [ax - 0.068, 1.666, az]);
  midLR('cotoveleira', 'upperArm_L', 'foreArm_L', 0.5, 'foreArm_L', (P) => {
    const e = P('cotoveleira_L', 'sec', limb(ax, az, { R: 0.068, a0: 2.3, a1: 4.0, y0: 1.62, y1: 1.72, thick: 0.026, crown: 0.01 }));
    child(e, 'cotoveleira_crista', 'gray', H.cbox(0.012, 0.08, 0.016, 0.004), [0, 0, -0.03]);
  });
  // antebraço
  sym('antebraco_nucleo_L', 'foreArm_L', 'struct', H.loft([{ y: 1.64, w: 0.055, d: 0.06, x: ax, z: az }, { y: 1.56, w: 0.068, d: 0.07, x: ax, z: az }, { y: 1.42, w: 0.058, d: 0.06, x: ax, z: az }, { y: 1.33, w: 0.044, d: 0.048, x: ax, z: az }], { n: 2.8 }));
  const RF = [[0, 0.062], [0.7, 0.084], [1, 0.08]];
  sym('manopla_externa_L', 'foreArm_L', 'sec', limb(ax, az, { R: RF, a0: [[0, 0.45], [1, 0.3]], a1: [[0, 2.2], [1, 2.45]], y0: 1.36, y1: 1.625, thick: 0.03, crown: 0.008 }));
  sym('manopla_frontal_L', 'foreArm_L', 'main', limb(ax, az, { R: RF, a0: [[0, -0.85], [1, -1.0]], a1: [[0, 0.36], [1, 0.22]], y0: 1.38, y1: 1.61, thick: 0.028, crown: 0.008 }));
  sym('manopla_frontal_topo_L', 'foreArm_L', 'main', limb(ax, az, { R: 0.083, a0: -0.3, a1: 1.6, y0: 1.585, y1: 1.64, thick: 0.03, crown: 0.004, zOff: 0.004 }));
  limbGlow('manopla_luz1', 'foreArm_L', ax, az, RF, 0.95, 1.07, 1.40, 1.56, 0.032);
  limbGlow('manopla_luz2', 'foreArm_L', ax, az, RF, 1.45, 1.57, 1.42, 1.58, 0.032);
  sym('manopla_interna_L', 'foreArm_L', 'gray', limb(ax, az, { R: 0.066, a0: -2.5, a1: -1.15, y0: 1.40, y1: 1.58, thick: 0.022, crown: 0.005 }));
  sym('punho_anel_L', 'foreArm_L', 'joint', H.stack([[0.05, 0.01], [0.057, 0.012], [0.047, 0.008], [0.054, 0.01]], 24), [ax, 1.33, az]);
  piston('punho_pistao_L', 'foreArm_L', [-0.05, -0.2, 0.02], 'hand_L', [-0.034, -0.02, 0.022], 0.008);
  piston('punho_pistao_t_L', 'foreArm_L', [-0.048, -0.2, -0.035], 'hand_L', [-0.032, -0.02, -0.038], 0.008);
  // mão: palma, dorso com luz, falanges individuais
  const hx = 0.36, hz = -0.01;
  sym('palma_L', 'hand_L', 'struct', H.cbox(0.045, 0.1, 0.1, 0.01), [hx, 1.258, hz]);
  const dorso = sym('mao_dorso_L', 'hand_L', 'main', pan(0.1, 0.09, 0.02, { crown: 0.006, bevel: 0.006, l: [[0, -0.05], [1, -0.045]], r: [[0, 0.05], [1, 0.045]] }), [hx + 0.021, 1.262, hz], [0, PI / 2, 0]);
  flatGlow(dorso, 'mao_dorso_luz', 0.03, 0.03, [0, 0.005, 0.022]);
  sym('mao_juntas_L', 'hand_L', 'joint', H.disc(0.014, 0.1, 0.004, 12, 'z'), [hx + 0.004, 1.214, hz]);
  sym('mao_polegar_base_L', 'hand_L', 'gray', H.cbox(0.03, 0.05, 0.035, 0.007), [hx - 0.02, 1.272, 0.035]);
  for (let i = 0; i < 4; i++) {
    const b0 = `f_L_${i}_0`, b1 = `f_L_${i}_1`, p0 = rig.rest[b0], p1 = rig.rest[b1];
    const len0 = p0.y - p1.y, len1 = 0.044 - i * 0.003;
    sym(`dedo${i}_junta1_L`, b0, 'joint', H.disc(0.0105, 0.02, 0.003, 12, 'z'), [p0.x, p0.y, p0.z]);
    sym(`dedo${i}_falange1_L`, b0, 'main', H.cbox(0.025, len0 - 0.006, 0.019, 0.005), [p0.x + 0.002, p0.y - len0 / 2, p0.z]);
    sym(`dedo${i}_falange1_palma_L`, b0, 'struct', H.cbox(0.01, len0 - 0.012, 0.016, 0.003), [p0.x - 0.012, p0.y - len0 / 2, p0.z]);
    sym(`dedo${i}_junta2_L`, b1, 'joint', H.disc(0.0095, 0.018, 0.003, 12, 'z'), [p1.x, p1.y, p1.z]);
    sym(`dedo${i}_falange2_L`, b1, 'main', H.cbox(0.023, len1 * 0.7, 0.018, 0.005), [p1.x + 0.002, p1.y - len1 * 0.38, p1.z]);
    sym(`dedo${i}_ponta_L`, b1, 'gray', H.trap(0.018, 0.022, len1 * 0.3, 0.016, 0.004), [p1.x + 0.001, p1.y - len1 * 0.85, p1.z], [0, PI / 2, 0]);
  }
  {
    const t0 = rig.rest.t_L_0, t1 = rig.rest.t_L_1;
    const d0 = t1.clone().sub(t0), l0 = d0.length(); d0.normalize();
    const d1 = d0.clone(), l1 = 0.042;
    const q0 = new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), d0);
    sym('polegar_junta1_L', 't_L_0', 'joint', H.disc(0.012, 0.022, 0.003, 12, 'z'), [t0.x, t0.y, t0.z], null, { q: q0 });
    sym('polegar_falange1_L', 't_L_0', 'main', H.cbox(0.026, l0 - 0.006, 0.022, 0.006), t0.clone().addScaledVector(d0, l0 / 2).toArray(), null, { q: q0 });
    sym('polegar_junta2_L', 't_L_1', 'joint', H.disc(0.0105, 0.02, 0.003, 12, 'z'), [t1.x, t1.y, t1.z], null, { q: q0 });
    sym('polegar_falange2_L', 't_L_1', 'main', H.cbox(0.024, l1 * 0.7, 0.02, 0.005), t1.clone().addScaledVector(d1, l1 * 0.38).toArray(), null, { q: q0 });
    sym('polegar_ponta_L', 't_L_1', 'gray', H.cbox(0.02, l1 * 0.28, 0.018, 0.004), t1.clone().addScaledVector(d1, l1 * 0.86).toArray(), null, { q: q0 });
  }

  // =============================================================================================
  // PERNAS (thigh 0.185/1.40, shin 0.78, foot 0.17, toe 0.068/z0.198)
  // =============================================================================================
  const lx = 0.185, lz = 0;
  sym('coxa_nucleo_L', 'thigh_L', 'struct', H.loft([{ y: 1.43, w: 0.1, d: [0.105, 0.1], x: lx }, { y: 1.3, w: 0.104, d: [0.112, 0.104], x: lx }, { y: 1.05, w: 0.086, d: [0.095, 0.09], x: lx }, { y: 0.85, w: 0.07, d: [0.08, 0.075], x: lx }], { n: 2.8 }));
  sym('quadril_tampa_L', 'thigh_L', 'joint', H.disc(0.062, 0.04, 0.01, 22, 'x'), [lx + 0.115, 1.40, 0]);
  sym('quadril_tampa_anel_L', 'thigh_L', 'gray', H.lathe([[0.03, 0], [0.066, 0], [0.068, 0.005], [0.068, 0.012], [0.03, 0.012]], 22, 'x'), [lx + 0.134, 1.40, 0]);
  const RT = [[0, 0.112], [0.6, 0.13], [1, 0.124]];
  sym('coxa_frontal_sup_L', 'thigh_L', 'main', limb(lx, lz, { R: RT, a0: [[0, -0.6], [0.8, -0.78], [1, -0.5]], a1: [[0, 0.6], [0.85, 0.82], [1, 0.55]], y0: 1.07, y1: 1.36, thick: 0.036, crown: 0.012 }));
  sym('coxa_frontal_inf_L', 'thigh_L', 'main', limb(lx, lz, { R: [[0, 0.094], [1, 0.11]], a0: [[0, -0.5], [1, -0.65]], a1: [[0, 0.52], [1, 0.68]], y0: 0.875, y1: 1.05, thick: 0.033, crown: 0.01 }));
  sym('coxa_externa_L', 'thigh_L', 'main', limb(lx, lz, { R: [[0, 0.104], [0.7, 0.124], [1, 0.12]], a0: [[0, 0.9], [1, 0.92]], a1: [[0, 1.95], [1, 2.05]], y0: 0.96, y1: 1.34, thick: 0.031, crown: 0.01 }));
  sym('coxa_externa_friso_L', 'thigh_L', 'sec', limb(lx, lz, { R: [[0, 0.104], [0.7, 0.124], [1, 0.12]], a0: 1.12, a1: 1.42, y0: 0.99, y1: 1.29, thick: 0.01, zOff: 0.031, crown: 0, bevel: 0.003 }));
  sym('coxa_externa_friso2_L', 'thigh_L', 'sec', limb(lx, lz, { R: [[0, 0.104], [0.7, 0.124], [1, 0.12]], a0: 1.5, a1: 1.62, y0: 1.03, y1: 1.22, thick: 0.01, zOff: 0.031, crown: 0, bevel: 0.003 }));
  limbGlow('coxa_fenda', 'thigh_L', lx, lz, RT, -0.44, -0.33, 1.11, 1.30, 0.036);
  sym('coxa_interna_L', 'thigh_L', 'gray', limb(lx, lz, { R: [[0, 0.092], [1, 0.106]], a0: -2.05, a1: -0.92, y0: 0.95, y1: 1.27, thick: 0.024, crown: 0.006 }));
  sym('coxa_traseira_L', 'thigh_L', 'main', limb(lx, lz, { R: [[0, 0.098], [0.6, 0.118], [1, 0.112]], a0: 2.2, a1: 3.95, y0: 0.9, y1: 1.3, thick: 0.03, crown: 0.01 }));
  sym('coxa_traseira_friso_L', 'thigh_L', 'sec', limb(lx, lz, { R: [[0, 0.098], [0.6, 0.118], [1, 0.112]], a0: 2.9, a1: 3.25, y0: 1.24, y1: 1.29, thick: 0.009, zOff: 0.03, crown: 0, bevel: 0.003 }));
  piston('posterior_pistao_a_L', 'thigh_L', [0.035, -0.3, -0.1], 'shin_L', [0.03, -0.065, -0.085], 0.013);
  piston('posterior_pistao_b_L', 'thigh_L', [-0.035, -0.3, -0.1], 'shin_L', [-0.03, -0.065, -0.085], 0.013);
  // joelho
  sym('joelho_eixo_L', 'shin_L', 'joint', H.disc(0.058, 0.15, 0.01, 22, 'x'), [lx, 0.78, 0]);
  sym('joelho_tampa_ext_L', 'shin_L', 'gray', H.disc(0.052, 0.026, 0.007, 22, 'x'), [lx + 0.088, 0.78, 0]);
  sym('joelho_tampa_int_L', 'shin_L', 'gray', H.disc(0.046, 0.022, 0.006, 22, 'x'), [lx - 0.085, 0.78, 0]);
  sym('joelho_parafuso_L', 'shin_L', 'chrome', H.disc(0.016, 0.01, 0.003, 6, 'x'), [lx + 0.104, 0.78, 0]);
  midLR('joelheira', 'thigh_L', 'shin_L', 0.5, 'shin_L', (P) => {
    const k = P('joelheira_L', 'main', H.panel({ y0: -0.07, y1: 0.07, l: [[0, -0.05], [0.65, -0.062], [1, -0.03]], r: [[0, 0.05], [0.65, 0.062], [1, 0.03]], thick: 0.036, bevel: 0.011, crown: 0.014, wrap: 0.085, bend: 0.13, nu: 8, nv: 8 }), [lx, 0.785, 0.078]);
    child(k, 'joelheira_moldura', 'sec', H.panel({ y0: -0.045, y1: 0.045, l: -0.042, r: 0.042, thick: 0.012, bevel: 0.004, nu: 6, nv: 6, wrap: 0.085, bend: 0.13, zOff: 0.044 }), [0, -0.005, 0]);
    child(k, 'joelheira_luz', 'emis', H.panel({ y0: -0.022, y1: 0.022, l: -0.017, r: 0.017, thick: 0.008, bevel: 0.003, nu: 4, nv: 4, wrap: 0.085, bend: 0.13, zOff: 0.055 }), [0, -0.005, 0], null, { shadow: false });
  });
  sym('joelho_trava_tras_L', 'shin_L', 'gray', limb(lx, lz, { R: 0.07, a0: 2.4, a1: 3.9, y0: 0.745, y1: 0.83, thick: 0.02, crown: 0.004 }));
  // canela
  sym('canela_nucleo_L', 'shin_L', 'struct', H.loft([{ y: 0.76, w: 0.075, d: [0.08, 0.085], x: lx }, { y: 0.6, w: 0.08, d: [0.075, 0.1], x: lx }, { y: 0.38, w: 0.064, d: [0.068, 0.075], x: lx }, { y: 0.21, w: 0.054, d: [0.058, 0.06], x: lx }], { n: 2.8 }));
  const RS = [[0, 0.084], [0.6, 0.1], [1, 0.098]];
  sym('canela_frontal_sup_L', 'shin_L', 'main', limb(lx, lz, { R: [[0, 0.095], [1, 0.1]], a0: [[0, -0.62], [1, -0.52]], a1: [[0, 0.62], [1, 0.52]], y0: 0.5, y1: 0.7, thick: 0.035, crown: 0.012 }));
  sym('canela_frontal_inf_L', 'shin_L', 'main', limb(lx, lz, { R: [[0, 0.082], [1, 0.094]], a0: [[0, -0.5], [1, -0.6]], a1: [[0, 0.5], [1, 0.6]], y0: 0.29, y1: 0.485, thick: 0.034, crown: 0.012 }));
  limbGlow('canela_luz', 'shin_L', lx, lz, [[0, 0.082], [1, 0.094]], -0.09, 0.09, 0.33, 0.44, 0.034);
  sym('canela_lateral_ext_L', 'shin_L', 'sec', limb(lx, lz, { R: RS, a0: [[0, 0.68], [1, 0.62]], a1: [[0, 1.7], [1, 1.8]], y0: 0.31, y1: 0.67, thick: 0.03, crown: 0.01 }));
  sym('canela_lateral_int_L', 'shin_L', 'sec', limb(lx, lz, { R: RS, a0: [[0, -1.6], [1, -1.7]], a1: [[0, -0.66], [1, -0.6]], y0: 0.35, y1: 0.64, thick: 0.028, crown: 0.008 }));
  limbGlow('canela_lateral_luz', 'shin_L', lx, lz, RS, 1.12, 1.22, 0.42, 0.6, 0.03);
  const RC = [[0, 0.08], [0.55, 0.116], [1, 0.1]];
  sym('panturrilha_ext_L', 'shin_L', 'main', limb(lx, lz, { R: RC, a0: 1.85, a1: 3.12, y0: 0.36, y1: 0.745, thick: 0.034, crown: 0.012 }));
  sym('panturrilha_int_L', 'shin_L', 'main', limb(lx, lz, { R: RC, a0: 3.18, a1: 4.42, y0: 0.38, y1: 0.71, thick: 0.032, crown: 0.01 }));
  sym('panturrilha_friso_L', 'shin_L', 'sec', limb(lx, lz, { R: RC, a0: 2.2, a1: 2.55, y0: 0.4, y1: 0.68, thick: 0.01, zOff: 0.034, crown: 0, bevel: 0.003 }));
  piston('aquiles_pistao_a_L', 'shin_L', [0.032, -0.35, -0.075], 'foot_L', [0.03, 0.025, -0.07], 0.011);
  piston('aquiles_pistao_b_L', 'shin_L', [-0.032, -0.35, -0.075], 'foot_L', [-0.03, 0.025, -0.07], 0.011);
  sym('tornozelo_protecao_L', 'shin_L', 'main', limb(lx, lz, { R: 0.074, a0: -1.25, a1: 1.25, y0: 0.19, y1: 0.28, thick: 0.026, crown: 0.006 }));
  sym('tornozelo_protecao_tras_L', 'shin_L', 'gray', limb(lx, lz, { R: 0.07, a0: 1.45, a1: 4.85, y0: 0.2, y1: 0.27, thick: 0.02, crown: 0.004 }));
  // pé: calcanhar + peito do pé no osso foot, biqueira no osso toe
  sym('tornozelo_eixo_L', 'foot_L', 'joint', H.disc(0.05, 0.135, 0.01, 20, 'x'), [lx, 0.17, 0]);
  sym('tornozelo_tampa_ext_L', 'foot_L', 'gray', H.disc(0.046, 0.022, 0.006, 20, 'x'), [lx + 0.075, 0.17, 0]);
  sym('tornozelo_tampa_int_L', 'foot_L', 'gray', H.disc(0.042, 0.02, 0.006, 20, 'x'), [lx - 0.073, 0.17, 0]);
  sym('calcanhar_L', 'foot_L', 'main', H.cbox(0.16, 0.13, 0.14, 0.02), [lx, 0.09, -0.06]);
  sym('calcanhar_friso_L', 'foot_L', 'sec', H.cbox(0.164, 0.022, 0.12, 0.005), [lx, 0.135, -0.06]);
  sym('calcanhar_espora_L', 'foot_L', 'gray', H.trap(0.1, 0.07, 0.06, 0.04, 0.008), [lx, 0.06, -0.135], [0.3, 0, 0]);
  const instep = sym('peito_pe_L', 'foot_L', 'main', pan(0.155, 0.17, 0.034, { l: [[0, -0.078], [1, -0.065]], r: [[0, 0.078], [1, 0.065]], crown: 0.014, wrap: 0.12, bevel: 0.01 }), [lx, 0.135, 0.08], [-1.0, 0, 0]);
  child(instep, 'peito_pe_vermelho', 'sec', pan(0.06, 0.08, 0.01, { wrap: 0.12, zOff: 0.033, bevel: 0.003, l: [[0, -0.03], [1, -0.02]], r: [[0, 0.03], [1, 0.02]] }), [0, -0.02, 0]);
  sym('pe_entressola_L', 'foot_L', 'struct', H.cbox(0.168, 0.045, 0.32, 0.01), [lx, 0.045, 0.03]);
  sym('pe_sola_L', 'foot_L', 'rubber', H.cbox(0.172, 0.024, 0.33, 0.006), [lx, 0.012, 0.03]);
  sym('pe_friso_ext_L', 'foot_L', 'sec', H.cbox(0.01, 0.026, 0.27, 0.003), [lx + 0.085, 0.052, 0.03]);
  sym('pe_friso_int_L', 'foot_L', 'sec', H.cbox(0.01, 0.026, 0.25, 0.003), [lx - 0.085, 0.052, 0.03]);
  for (const z of [-0.07, 0.04, 0.13]) sym(`pe_luz_${z}_L`, 'foot_L', 'emis', H.cbox(0.006, 0.012, 0.045, 0.002), [lx + 0.087, 0.034, z], null, { shadow: false });
  sym('pe_luz_tras_L', 'foot_L', 'emis', H.cbox(0.06, 0.012, 0.006, 0.002), [lx, 0.045, -0.142], null, { shadow: false });
  sym('biqueira_L', 'toe_L', 'main', H.cbox(0.16, 0.07, 0.115, 0.024), [lx, 0.052, 0.25]);
  sym('biqueira_topo_L', 'toe_L', 'main', pan(0.145, 0.085, 0.026, { crown: 0.01, wrap: 0.12, bevel: 0.009, l: [[0, -0.072], [1, -0.065]], r: [[0, 0.072], [1, 0.065]] }), [lx, 0.09, 0.235], [-1.15, 0, 0]);
  sym('biqueira_friso_L', 'toe_L', 'sec', H.cbox(0.164, 0.014, 0.1, 0.004), [lx, 0.032, 0.25]);
  sym('biqueira_sola_L', 'toe_L', 'rubber', H.cbox(0.168, 0.024, 0.12, 0.006), [lx, 0.012, 0.25]);
  sym('biqueira_para_choque_L', 'toe_L', 'gray', H.cbox(0.12, 0.03, 0.02, 0.006), [lx, 0.04, 0.308]);
  sym('biqueira_dobradica_L', 'toe_L', 'joint', H.disc(0.02, 0.15, 0.005, 14, 'x'), [lx, 0.068, 0.198]);

  // =============================================================================================
  // soquetes (núcleo, armas guardadas, olhos)
  // =============================================================================================
  const S = rig.sockets, R = rig.rest;
  const setSock = (name, bone, w, rot) => { const s = S[name]; if (!s) return; s.position.set(w[0], w[1], w[2]).sub(R[bone]); if (rot) s.rotation.set(...rot); };
  setSock('core', 'chest', [0, 1.93, 0.17]);
  setSock('backCore', 'chest', [0, 1.95, -0.172], [0, PI, 0]);
  // armas guardadas fora do volume do corpo (medido pela autocolisão): fuzil e canhão cruzados em
  // camadas distintas nas costas; lâmina inclinada para trás, por fora da perna direita
  setSock('stowBack', 'chest', [-0.1, 1.95, -0.30], [0, 0, 0]);
  setSock('stowBack2', 'chest', [0.12, 1.88, -0.44], [0, 0, 0]);
  setSock('stowHip', 'pelvis', [-0.43, 1.43, -0.05], [0, 0, 0]);
  setSock('eye', 'head', [0, 2.368, 0.125]);
  rig.bones.head.scale.setScalar(1.08);
  return { coreScale: 0.9, backCoreScale: 1.5 };
}
