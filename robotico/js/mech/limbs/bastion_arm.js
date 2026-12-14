// BRAÇO do Bastion (ref_bastion_v2). Ombreira em caixa grande: casco verde, face externa cinza com placa
// sextavada escura, tampa cinza no topo e aba escura embaixo; braço verde sobre núcleo grafite; cotovelo
// de cilindros escuros com pistões; manopla verde e cinza bem larga; mão grafite de dedos grossos.
// Autorado no lado esquerdo e espelhado.
import * as THREE from 'three';
import { blk, slab, rect, shell, box, wedge, disc, ring, stack, lathe } from './kit.js';
import { V3 } from '../../core/math.js';

const PI = Math.PI;
const hexPts = (w, h, k = 0.3) => [[-w * (1 - k), h], [w * (1 - k), h], [w, 0], [w * (1 - k), -h], [-w * (1 - k), -h], [-w, 0]];

export function buildBastionArm(K) {
  const { s, sa, c, bolts, vent, R } = K;
  const UA = R.upperArm_L.y - R.foreArm_L.y, FA = R.foreArm_L.y - R.hand_L.y;

  // =========================== OMBREIRA ===========================
  K.mid('ombreira', 'clavicle_L', 'upperArm_L', 0.7, 'upperArm_L', (P) => {
    P('ombreira_casco_L', 'main', blk([
      { y: -0.16, w: [0.2, 0.1], d: [0.2, 0.19], x: 0.05, c: 0.4 }, { y: -0.08, w: [0.24, 0.12], d: [0.23, 0.22], x: 0.05 },
      { y: 0.12, w: [0.24, 0.12], d: [0.23, 0.22], x: 0.05 }, { y: 0.2, w: [0.2, 0.1], d: [0.19, 0.18], x: 0.05, c: 0.4 }], { c: 0.25, cap: 0.016 }));
    // face externa cinza + placa sextavada escura com riscos (como na folha)
    const face = P('ombreira_face_L', 'sec', slab([[-0.17, 0.1], [0.12, 0.13], [0.18, 0.04], [0.18, -0.1], [0.08, -0.15], [-0.17, -0.12]], 0.04, 0.012), [0.3, 0.03, 0.0], [0, PI / 2, 0], { order: 'ZXY' });
    const hx = c(face, 'ombreira_hex', 'graphite', slab(hexPts(0.09, 0.09, 0.3), 0.03, 0.008), [0.04, -0.02, 0.03]);
    for (let i = 0; i < 4; i++) c(hx, `ombreira_hex_risco${i}`, 'dark', rect(0.03, 0.005, 0.008, 0.001), [Math.cos(i * PI / 2) * 0.055, Math.sin(i * PI / 2) * 0.055, 0.016], [0, 0, i * PI / 2]);
    bolts(face, 'ombreira_face_parafuso', [[-0.13, 0.08, 0.021], [0.1, 0.1, 0.021], [-0.13, -0.09, 0.021]]);
    // tampa cinza no topo (bloco elevado na frente) e placa verde superior
    P('ombreira_tampa_L', 'sec', blk([{ y: 0.0, w: 0.06, d: [0.07, 0.06] }, { y: 0.06, w: 0.055, d: [0.065, 0.055] }], { c: 0.3 }), [0.14, 0.23, 0.08]);
    const top = P('ombreira_topo_L', 'main', slab([[-0.2, 0.18], [0.16, 0.2], [0.2, 0.0], [0.16, -0.2], [-0.2, -0.18]], 0.035, 0.01), [0.08, 0.22, 0.0], [-PI / 2, 0, -0.08], { order: 'ZXY' });
    c(top, 'ombreira_topo_friso', 'graphite', rect(0.3, 0.01, 0.01, 0.002), [0, -0.12, 0.02]);
    // frente e trás verdes, aba escura embaixo
    P('ombreira_frente_L', 'main', slab(hexPts(0.17, 0.15, 0.2), 0.035, 0.01), [0.1, 0.03, 0.24], [0, 0, 0]);
    P('ombreira_tras_L', 'main', slab(hexPts(0.17, 0.15, 0.2), 0.035, 0.01), [0.1, 0.03, -0.24], [0, PI, 0]);
    P('ombreira_aba_L', 'graphite', slab([[-0.15, 0.04], [0.15, 0.04], [0.12, -0.06], [-0.12, -0.06]], 0.04, 0.01), [0.28, -0.17, 0.0], [0, PI / 2, 0.35], { order: 'ZXY' });
  });

  // =========================== BRAÇO ===========================
  s('ombro_esfera_L', 'upperArm_L', 'joint', lathe([[0, -0.1], [0.06, -0.09], [0.095, -0.05], [0.105, 0], [0.095, 0.05], [0.06, 0.09], [0, 0.1]], 12, 'x'), [0, 0, 0]);
  sa('braco_nucleo_L', 'upperArm_L', 'graphite', blk([{ y: -0.05, w: 0.1, d: 0.1 }, { y: -0.2, w: 0.11, d: 0.11 }, { y: -UA + 0.04, w: 0.09, d: 0.09 }], { c: 0.3 }));
  const RU = [[0, 0.12], [0.6, 0.13], [1, 0.125]];
  sa('braco_casco_frente_L', 'upperArm_L', 'main', shell({ R: RU, a0: -0.9, a1: 0.9, y0: -UA + 0.1, y1: -0.12, thick: 0.04, facets: 3 }));
  sa('braco_casco_externo_L', 'upperArm_L', 'main', shell({ R: RU, a0: 0.95, a1: 2.3, y0: -UA + 0.1, y1: -0.14, thick: 0.04, facets: 3 }));
  sa('braco_traseiro_L', 'upperArm_L', 'graphite', shell({ R: 0.115, a0: 2.35, a1: 4.0, y0: -UA + 0.1, y1: -0.14, thick: 0.03, facets: 3 }));
  s('braco_placa_L', 'upperArm_L', 'graphite', rect(0.1, 0.07, 0.016, 0.004, 0.01), [0.0, -0.22, 0.155]);
  K.piston('biceps_pistao_L', 'upperArm_L', [-0.06, -0.16, 0.1], 'foreArm_L', [-0.05, -0.08, 0.09], 0.016);
  K.piston('triceps_pistao_L', 'upperArm_L', [0.05, -0.16, -0.11], 'foreArm_L', [0.04, -0.08, -0.1], 0.014);

  // =========================== COTOVELO ===========================
  s('cotovelo_eixo_L', 'foreArm_L', 'joint', disc(0.08, 0.22, 0.012, 14, 'x'), [0, 0, 0]);
  for (let i = 0; i < 3; i++) s(`cotovelo_anel_${i}_L`, 'foreArm_L', i === 1 ? 'graphite' : 'struct', disc(0.09, 0.04, 0.008, 14, 'x'), [-0.07 + i * 0.07, 0, 0]);
  s('cotovelo_tampa_ext_L', 'foreArm_L', 'gray', disc(0.06, 0.024, 0.006, 10, 'x'), [0.125, 0, 0]);

  // =========================== MANOPLA ===========================
  sa('antebraco_nucleo_L', 'foreArm_L', 'struct', blk([{ y: -0.05, w: 0.1, d: 0.1 }, { y: -0.2, w: 0.12, d: 0.12 }, { y: -FA + 0.04, w: 0.085, d: 0.085 }], { c: 0.3 }));
  const RF = [[0, 0.13], [0.5, 0.16], [1, 0.145]];
  sa('manopla_externa_L', 'foreArm_L', 'main', shell({ R: RF, a0: 0.55, a1: 2.4, y0: -FA + 0.06, y1: -0.07, thick: 0.045, facets: 4 }));
  sa('manopla_interna_L', 'foreArm_L', 'main', shell({ R: RF, a0: -2.4, a1: -0.6, y0: -FA + 0.07, y1: -0.08, thick: 0.04, facets: 3 }));
  sa('manopla_frente_L', 'foreArm_L', 'sec', shell({ R: [[0, 0.14], [0.5, 0.17], [1, 0.155]], a0: -0.55, a1: 0.55, y0: -FA + 0.08, y1: -0.1, thick: 0.045, facets: 3 }));
  sa('manopla_traseira_L', 'foreArm_L', 'graphite', shell({ R: 0.14, a0: 2.45, a1: 3.85, y0: -FA + 0.07, y1: -0.08, thick: 0.035, facets: 3 }));
  const lat = s('manopla_placa_ext_L', 'foreArm_L', 'sec', rect(0.12, 0.16, 0.02, 0.005, 0.02), [0.17, -0.22, 0.0], [0, PI / 2, 0]);
  c(lat, 'manopla_placa_ext_janela', 'dark', rect(0.05, 0.03, 0.01, 0.002), [0, 0.04, 0.012]);
  sa('punho_escuro_L', 'foreArm_L', 'graphite', shell({ R: 0.14, a0: -PI, a1: PI, y0: -FA + 0.02, y1: -FA + 0.08, thick: 0.03, facets: 8 }));
  s('punho_anel_L', 'foreArm_L', 'joint', stack([[0.075, 0.012], [0.085, 0.014], [0.07, 0.01]], 12), [0, -FA + 0.02, 0]);

  // =========================== MÃO (dedos grossos grafite) ===========================
  s('palma_L', 'hand_L', 'struct', box(0.07, 0.13, 0.14, 0.012), [0, -0.06, 0]);
  const dorso = s('mao_dorso_L', 'hand_L', 'graphite', slab([[-0.07, 0.06], [0.07, 0.06], [0.075, -0.045], [0.05, -0.065], [-0.05, -0.065], [-0.075, -0.045]], 0.03, 0.008), [0.04, -0.06, 0], [0, PI / 2, 0]);
  c(dorso, 'mao_dorso_placa', 'main', rect(0.09, 0.06, 0.012, 0.003, 0.01), [0, 0.01, 0.018]);
  s('mao_juntas_L', 'hand_L', 'joint', disc(0.02, 0.14, 0.005, 8, 'z'), [0.006, -0.12, 0]);
  s('mao_polegar_base_L', 'hand_L', 'graphite', box(0.045, 0.07, 0.05, 0.009), [-0.03, -0.045, 0.06]);
  for (let i = 0; i < 4; i++) {
    const b0 = `f_L_${i}_0`, b1 = `f_L_${i}_1`, p0 = R[b0], p1 = R[b1];
    const len0 = p0.y - p1.y, len1 = 0.06 - i * 0.004;
    s(`dedo${i}_junta1_L`, b0, 'joint', disc(0.015, 0.028, 0.004, 8, 'z'), [0, 0, 0]);
    s(`dedo${i}_falange1_L`, b0, 'graphite', box(0.03, len0 - 0.006, 0.027, 0.006), [0, -len0 / 2, 0]);
    s(`dedo${i}_junta2_L`, b1, 'joint', disc(0.014, 0.026, 0.004, 8, 'z'), [0, 0, 0]);
    s(`dedo${i}_falange2_L`, b1, 'graphite', box(0.028, len1 * 0.7, 0.025, 0.006), [0, -len1 * 0.38, 0]);
    s(`dedo${i}_ponta_L`, b1, 'struct', wedge(0.026, 0.032, len1 * 0.3, 0.024, 0.005), [0.001, -len1 * 0.85, 0], [0, PI / 2, 0]);
  }
  {
    const t0 = R.t_L_0, t1 = R.t_L_1;
    const d0 = t1.clone().sub(t0), l0 = d0.length(); d0.normalize();
    const l1 = 0.058;
    const q0 = new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), d0);
    const at = (l) => d0.clone().multiplyScalar(l).toArray();
    s('polegar_junta1_L', 't_L_0', 'joint', disc(0.016, 0.03, 0.004, 8, 'z'), [0, 0, 0], null, { q: q0 });
    s('polegar_falange1_L', 't_L_0', 'graphite', box(0.034, l0 - 0.006, 0.03, 0.007), at(l0 / 2), null, { q: q0 });
    s('polegar_junta2_L', 't_L_1', 'joint', disc(0.014, 0.028, 0.004, 8, 'z'), [0, 0, 0], null, { q: q0 });
    s('polegar_falange2_L', 't_L_1', 'graphite', box(0.03, l1 * 0.7, 0.027, 0.006), at(l1 * 0.38), null, { q: q0 });
    s('polegar_ponta_L', 't_L_1', 'struct', box(0.027, l1 * 0.28, 0.024, 0.005), at(l1 * 0.86), null, { q: q0 });
  }
}
