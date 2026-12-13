// BRAÇO do Vanguard v2 (autorado no esquerdo, espelhado no direito). Segmentos: ombro (clavícula +
// ombreira), braço (upperArm), antebraço (foreArm), mão (hand + falanges). Coordenadas locais de cada
// osso: x positivo = para fora do corpo, z positivo = frente. Comprimentos lidos do esqueleto, então o
// mesmo membro serve para chassis com braços mais longos ou curtos (troca de membros).
import * as THREE from 'three';
import { blk, slab, rect, shell, box, wedge, disc, ring, stack, lathe } from './kit.js';
import { V3 } from '../../core/math.js';

const PI = Math.PI;

export function buildArm(K) {
  const { s, sa, c, glow, bolt, bolts, vent, R } = K;
  const UA = R.upperArm_L.y - R.foreArm_L.y, FA = R.foreArm_L.y - R.hand_L.y;
  // fenda luminosa em casca: moldura escura + lâmina emissiva (sobre outra casca de raio Rr)
  const shellGlow = (name, bone, Rr, a0, a1, y0, y1, zOff) => {
    const da = 0.01 / 0.09;
    sa(name + '_moldura_L', bone, 'dark', shell({ R: Rr, a0: a0 - da, a1: a1 + da, y0: y0 - 0.008, y1: y1 + 0.008, thick: 0.006, zOff, bevel: 0.002, facets: 1 }));
    sa(name + '_L', bone, 'emis', shell({ R: Rr, a0, a1, y0, y1, thick: 0.007, zOff: zOff + 0.002, bevel: 0.0025, facets: 1 }), { shadow: false });
  };

  // =========================== OMBRO (ombreira em placa intermediária) ===========================
  K.mid('ombreira', 'clavicle_L', 'upperArm_L', 0.68, 'upperArm_L', (P) => {
    P('ombreira_volume_L', 'main', blk([
      { y: -0.085, w: [0.12, 0.06], d: 0.115, x: 0.05 }, { y: 0.0, w: [0.15, 0.08], d: 0.135, x: 0.05 },
      { y: 0.08, w: [0.145, 0.08], d: 0.128, x: 0.05 }, { y: 0.132, w: [0.11, 0.065], d: 0.1, x: 0.05 }], { c: 0.32, cap: 0.012 }));
    const face = P('ombreira_face_L', 'main', slab([[-0.1, 0.075], [0.06, 0.09], [0.115, 0.03], [0.1, -0.07], [0.0, -0.1], [-0.1, -0.075], [-0.12, 0.0]], 0.03, 0.01), [0.2, 0.012, 0], [0, PI / 2, 0.16], { order: 'ZXY' });
    c(face, 'ombreira_face_borda', 'gray', slab([[-0.09, 0.07], [0.05, 0.083], [0.1, 0.03], [0.09, -0.06], [0.0, -0.088], [-0.09, -0.068], [-0.105, 0.0]], 0.012, 0.003), [0, 0, 0.012]);
    c(face, 'ombreira_emblema', 'sec', slab([[0, 0.055], [0.045, 0.02], [0.03, -0.05], [0, -0.03], [-0.03, -0.05], [-0.045, 0.02]], 0.01, 0.003), [0, 0, 0.022]);
    c(face, 'ombreira_emblema_asa_a', 'sec', slab([[-0.004, 0.012], [-0.04, 0.03], [-0.05, 0.016], [-0.004, -0.004]], 0.008, 0.002), [-0.04, 0.03, 0.022]);
    c(face, 'ombreira_emblema_asa_b', 'sec', slab([[0.004, 0.012], [0.04, 0.03], [0.05, 0.016], [0.004, -0.004]], 0.008, 0.002), [0.04, 0.03, 0.022]);
    bolts(face, 'ombreira_face_parafuso', [[-0.085, 0.055, 0.02], [0.05, 0.07, 0.02], [0.085, -0.05, 0.02], [-0.085, -0.055, 0.02]]);
    const top = P('ombreira_topo_L', 'main', slab([[-0.075, 0.1], [0.09, 0.1], [0.11, 0.0], [0.09, -0.1], [-0.075, -0.1], [-0.095, 0.0]], 0.03, 0.01), [0.08, 0.148, 0], [-PI / 2 + 0.05, 0, -0.32], { order: 'ZXY' });
    c(top, 'ombreira_topo_aresta', 'gray', rect(0.014, 0.19, 0.012, 0.003), [0.02, 0, 0.018]);
    c(top, 'ombreira_topo_vermelho', 'sec', slab([[-0.05, 0.07], [0.02, 0.07], [0.04, 0.0], [0.02, -0.07], [-0.05, -0.07]], 0.01, 0.003), [-0.03, 0, 0.018]);
    P('ombreira_frente_L', 'sec', slab([[-0.065, 0.075], [0.065, 0.075], [0.07, -0.06], [0.0, -0.08], [-0.065, -0.07]], 0.026, 0.008), [0.08, 0.01, 0.142], [0, 0.3, 0]);
    P('ombreira_tras_L', 'gray', slab([[-0.06, 0.07], [0.06, 0.07], [0.065, -0.07], [-0.06, -0.07]], 0.024, 0.007), [0.08, 0.01, -0.14], [0, PI - 0.3, 0]);
    const bands = [[0.27, 0.055, -0.088, 0.16, 'sec', 0.28], [0.235, 0.05, -0.135, 0.15, 'sec', 0.33], [0.2, 0.045, -0.178, 0.14, 'gray', 0.38]];
    bands.forEach(([bw, bh, by, bx, mat, tilt], i) => {
      const b = P(`ombreira_camada${i}_L`, mat, slab([[-bw / 2, bh / 2], [bw / 2, bh / 2], [bw / 2 - 0.012, -bh / 2], [-bw / 2 + 0.012, -bh / 2]], 0.024, 0.007), [bx, by, 0], [tilt, PI / 2, 0]);
      c(b, `ombreira_camada${i}_friso`, 'dark', rect(bw * 0.85, 0.006, 0.01, 0.002), [0, -bh / 2 + 0.008, 0.012]);
    });
    const v = P('ombreira_ventilacao_L', 'dark', box(0.065, 0.055, 0.012, 0.003), [0.1, 0.03, -0.155]);
    for (let i = 0; i < 3; i++) c(v, 'ombreira_ventilacao_luz' + i, 'emis', box(0.05, 0.006, 0.006, 0.0015), [0, -0.016 + i * 0.016, -0.005], null, { shadow: false });
  });

  // =========================== BRAÇO ===========================
  s('ombro_esfera_L', 'upperArm_L', 'joint', lathe([[0, -0.078], [0.045, -0.068], [0.072, -0.04], [0.082, 0], [0.072, 0.04], [0.045, 0.068], [0, 0.078]], 10, 'x'), [0, 0, 0]);
  sa('braco_nucleo_L', 'upperArm_L', 'struct', blk([{ y: -0.03, w: 0.07, d: 0.07 }, { y: -0.13, w: 0.078, d: 0.078 }, { y: -0.26, w: 0.066, d: 0.066 }, { y: -UA + 0.02, w: 0.058, d: 0.06 }], { c: 0.35 }));
  sa('braco_anel_L', 'upperArm_L', 'joint', stack([[0.076, 0.01], [0.084, 0.012], [0.074, 0.01]], 10).translate(0, -0.075, 0));
  const RU = [[0, 0.084], [0.6, 0.096], [1, 0.092]];
  sa('biceps_frontal_L', 'upperArm_L', 'main', shell({ R: RU, a0: [[0, -0.6], [1, -0.45]], a1: [[0, 0.65], [1, 0.78]], y0: -UA + 0.06, y1: -0.1, thick: 0.03, facets: 3 }));
  sa('biceps_frontal_friso_L', 'upperArm_L', 'gray', shell({ R: RU, a0: -0.35, a1: 0.45, y0: -UA + 0.075, y1: -UA + 0.09, thick: 0.008, zOff: 0.03, facets: 2, bevel: 0.002 }));
  sa('biceps_externo_L', 'upperArm_L', 'main', shell({ R: RU, a0: [[0, 0.78], [1, 0.88]], a1: [[0, 1.98], [1, 2.06]], y0: -UA + 0.05, y1: -0.09, thick: 0.03, facets: 3 }));
  sa('biceps_faixa_L', 'upperArm_L', 'sec', shell({ R: RU, a0: 1.15, a1: 1.45, y0: -UA + 0.07, y1: -0.11, thick: 0.01, zOff: 0.03, facets: 1, bevel: 0.003 }));
  shellGlow('biceps_luz', 'upperArm_L', RU, 1.6, 1.7, -0.27, -0.16, 0.03);
  sa('triceps_L', 'upperArm_L', 'gray', shell({ R: 0.088, a0: 2.15, a1: 3.9, y0: -UA + 0.07, y1: -0.1, thick: 0.026, facets: 3 }));
  sa('triceps_placa_L', 'upperArm_L', 'main', shell({ R: 0.088, a0: 2.5, a1: 3.4, y0: -0.2, y1: -0.11, thick: 0.012, zOff: 0.026, facets: 2, bevel: 0.003 }));
  sa('braco_interno_L', 'upperArm_L', 'struct', shell({ R: 0.08, a0: -2.2, a1: -0.65, y0: -UA + 0.08, y1: -0.12, thick: 0.02, facets: 3 }));
  K.piston('biceps_pistao_L', 'upperArm_L', [-0.038, -0.12, 0.066], 'foreArm_L', [-0.032, -0.07, 0.058], 0.011);
  K.cable('braco_cabo_L', 'upperArm_L', [-0.05, -0.1, -0.06], 'foreArm_L', [-0.045, -0.06, -0.05], 0.006, 5, 1.12);

  // =========================== COTOVELO + ANTEBRAÇO ===========================
  s('cotovelo_eixo_L', 'foreArm_L', 'joint', disc(0.054, 0.14, 0.01, 12, 'x'), [0, 0, 0]);
  s('cotovelo_tampa_ext_L', 'foreArm_L', 'gray', disc(0.05, 0.024, 0.006, 8, 'x'), [0.076, 0, 0]);
  s('cotovelo_tampa_int_L', 'foreArm_L', 'gray', disc(0.042, 0.02, 0.005, 8, 'x'), [-0.074, 0, 0]);
  s('cotovelo_parafuso_L', 'foreArm_L', 'chrome', disc(0.016, 0.01, 0.003, 6, 'x'), [0.092, 0, 0]);
  K.mid('cotoveleira', 'upperArm_L', 'foreArm_L', 0.5, 'foreArm_L', (P) => {
    const e = P('cotoveleira_L', 'sec', shell({ R: 0.074, a0: 2.3, a1: 4.0, y0: -0.055, y1: 0.06, thick: 0.028, facets: 3 }));
    c(e, 'cotoveleira_crista', 'gray', wedge(0.016, 0.008, 0.09, 0.02, 0.004), [0, 0, -0.035]);
  });
  sa('antebraco_nucleo_L', 'foreArm_L', 'struct', blk([{ y: -0.02, w: 0.058, d: 0.062 }, { y: -0.1, w: 0.072, d: 0.074 }, { y: -0.24, w: 0.062, d: 0.064 }, { y: -FA + 0.03, w: 0.048, d: 0.052 }], { c: 0.35 }));
  const RF = [[0, 0.068], [0.7, 0.092], [1, 0.088]];
  sa('manopla_externa_L', 'foreArm_L', 'sec', shell({ R: RF, a0: [[0, 0.45], [1, 0.3]], a1: [[0, 2.2], [1, 2.45]], y0: -FA + 0.03, y1: -0.04, thick: 0.032, facets: 4 }));
  sa('manopla_frontal_L', 'foreArm_L', 'main', shell({ R: RF, a0: [[0, -0.9], [1, -1.05]], a1: [[0, 0.36], [1, 0.22]], y0: -FA + 0.05, y1: -0.055, thick: 0.03, facets: 3 }));
  sa('manopla_frontal_topo_L', 'foreArm_L', 'main', shell({ R: 0.091, a0: -0.3, a1: 1.6, y0: -0.08, y1: -0.02, thick: 0.032, zOff: 0.004, facets: 3 }));
  shellGlow('manopla_luz1', 'foreArm_L', RF, 0.95, 1.07, -0.3, -0.14, 0.034);
  shellGlow('manopla_luz2', 'foreArm_L', RF, 1.45, 1.57, -0.28, -0.12, 0.034);
  sa('manopla_interna_L', 'foreArm_L', 'gray', shell({ R: 0.07, a0: -2.5, a1: -1.15, y0: -0.29, y1: -0.07, thick: 0.024, facets: 3 }));
  // bloco hidráulico externo com grade
  const blo = s('manopla_bloco_L', 'foreArm_L', 'graphite', box(0.03, 0.13, 0.07, 0.006), [0.118, -0.19, -0.03], [0, 0, 0]);
  vent(blo, 'manopla_bloco_grade', 0.05, 0.1, 5, [0.016, 0, 0], [0, PI / 2, 0], false);
  bolts(blo, 'manopla_bloco_parafuso', [[0.016, 0.058, 0.026], [0.016, -0.058, 0.026], [0.016, 0.058, -0.026], [0.016, -0.058, -0.026]], [0, 0, -PI / 2], 0.005);
  sa('punho_anel_L', 'foreArm_L', 'joint', stack([[0.054, 0.01], [0.06, 0.012], [0.05, 0.008], [0.058, 0.01]], 10).translate(0, -FA + 0.024, 0));
  K.piston('punho_pistao_L', 'foreArm_L', [-0.052, -0.2, 0.022], 'hand_L', [-0.036, -0.02, 0.024], 0.008);
  K.piston('punho_pistao_t_L', 'foreArm_L', [-0.05, -0.2, -0.037], 'hand_L', [-0.034, -0.02, -0.04], 0.008);

  // =========================== MÃO ===========================
  s('palma_L', 'hand_L', 'struct', box(0.05, 0.1, 0.106, 0.01), [0, -0.048, 0]);
  const dorso = s('mao_dorso_L', 'hand_L', 'main', slab([[-0.05, 0.045], [0.05, 0.045], [0.055, -0.035], [0.035, -0.05], [-0.035, -0.05], [-0.055, -0.035]], 0.022, 0.006), [0.026, -0.044, 0], [0, PI / 2, 0]);
  glow(dorso, 'mao_dorso_luz', 0.03, 0.03, [0, 0.005, 0.012]);
  c(dorso, 'mao_dorso_friso', 'sec', rect(0.08, 0.012, 0.01, 0.003), [0, 0.034, 0.012]);
  s('mao_juntas_L', 'hand_L', 'joint', disc(0.015, 0.104, 0.004, 8, 'z'), [0.004, -0.093, 0]);
  s('mao_guarda_juntas_L', 'hand_L', 'gray', box(0.03, 0.02, 0.11, 0.005), [0.018, -0.088, 0]);
  s('mao_polegar_base_L', 'hand_L', 'gray', box(0.032, 0.054, 0.038, 0.007), [-0.022, -0.034, 0.046]);
  s('mao_palma_placa_L', 'hand_L', 'graphite', rect(0.085, 0.07, 0.012, 0.003, 0.01), [-0.027, -0.05, 0], [0, -PI / 2, 0]);
  for (let i = 0; i < 4; i++) {
    const b0 = `f_L_${i}_0`, b1 = `f_L_${i}_1`, p0 = R[b0], p1 = R[b1];
    const len0 = p0.y - p1.y, len1 = 0.046 - i * 0.003;
    s(`dedo${i}_junta1_L`, b0, 'joint', disc(0.011, 0.021, 0.003, 8, 'z'), [0, 0, 0]);
    s(`dedo${i}_falange1_L`, b0, 'struct', box(0.022, len0 - 0.006, 0.019, 0.005), [0, -len0 / 2, 0]);
    s(`dedo${i}_falange1_placa_L`, b0, 'main', box(0.01, len0 - 0.01, 0.021, 0.003), [0.012, -len0 / 2, 0]);
    s(`dedo${i}_junta2_L`, b1, 'joint', disc(0.01, 0.019, 0.003, 8, 'z'), [0, 0, 0]);
    s(`dedo${i}_falange2_L`, b1, 'struct', box(0.02, len1 * 0.7, 0.018, 0.005), [0, -len1 * 0.38, 0]);
    s(`dedo${i}_falange2_placa_L`, b1, 'main', box(0.009, len1 * 0.62, 0.02, 0.003), [0.011, -len1 * 0.38, 0]);
    s(`dedo${i}_ponta_L`, b1, 'gray', wedge(0.018, 0.024, len1 * 0.3, 0.017, 0.004), [0.001, -len1 * 0.85, 0], [0, PI / 2, 0]);
  }
  {
    const t0 = R.t_L_0, t1 = R.t_L_1;
    const d0 = t1.clone().sub(t0), l0 = d0.length(); d0.normalize();
    const l1 = 0.044;
    const q0 = new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), d0);
    const at = (l) => d0.clone().multiplyScalar(l).toArray();
    s('polegar_junta1_L', 't_L_0', 'joint', disc(0.012, 0.022, 0.003, 8, 'z'), [0, 0, 0], null, { q: q0 });
    s('polegar_falange1_L', 't_L_0', 'struct', box(0.025, l0 - 0.006, 0.022, 0.006), at(l0 / 2), null, { q: q0 });
    s('polegar_falange1_placa_L', 't_L_0', 'main', box(0.012, l0 - 0.012, 0.024, 0.003), at(l0 / 2), null, { q: q0 });
    s('polegar_junta2_L', 't_L_1', 'joint', disc(0.0105, 0.02, 0.003, 8, 'z'), [0, 0, 0], null, { q: q0 });
    s('polegar_falange2_L', 't_L_1', 'main', box(0.023, l1 * 0.7, 0.02, 0.005), at(l1 * 0.38), null, { q: q0 });
    s('polegar_ponta_L', 't_L_1', 'gray', box(0.02, l1 * 0.28, 0.018, 0.004), at(l1 * 0.86), null, { q: q0 });
  }
}
