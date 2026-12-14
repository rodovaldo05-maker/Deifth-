// BRAÇO do Razor (ref_razor_v2). Ombreira grande em camadas angulares prata com bordas amarelas, ponta
// para fora/frente e aleta superior; braço grafite com bloco prata; cotovelo de cilindros expostos;
// manopla prata larga com pistões à mostra na frente, lâmina lateral e friso amarelo no punho; mão
// grafite com dorso prata. Autorado no lado esquerdo e espelhado.
import * as THREE from 'three';
import { blk, slab, rect, shell, box, wedge, disc, ring, stack, lathe } from './kit.js';
import { V3 } from '../../core/math.js';

const PI = Math.PI;

export function buildRazorArm(K) {
  const { s, sa, c, bolt, bolts, vent, R } = K;
  const UA = R.upperArm_L.y - R.foreArm_L.y, FA = R.foreArm_L.y - R.hand_L.y;

  // =========================== OMBREIRA (placa intermediária clavícula/braço) ===========================
  K.mid('ombreira', 'clavicle_L', 'upperArm_L', 0.68, 'upperArm_L', (P) => {
    P('ombreira_volume_L', 'main', blk([
      { y: -0.09, w: [0.12, 0.06], d: 0.11, x: 0.05 }, { y: 0.0, w: [0.15, 0.08], d: 0.13, x: 0.05 },
      { y: 0.08, w: [0.14, 0.08], d: 0.12, x: 0.05 }, { y: 0.13, w: [0.1, 0.06], d: 0.09, x: 0.05 }], { c: 0.32, cap: 0.012 }));
    // camada superior (topo) — placa larga inclinada para fora com borda amarela e ponta frontal
    const top = P('ombreira_topo_L', 'main', slab([[-0.1, 0.12], [0.08, 0.13], [0.15, 0.03], [0.14, -0.1], [0.04, -0.13], [-0.1, -0.11], [-0.13, 0.0]], 0.04, 0.011), [0.1, 0.15, 0.0], [-PI / 2 + 0.1, 0, -0.38], { order: 'ZXY' });
    c(top, 'ombreira_topo_borda', 'sec', slab([[0.12, 0.05], [0.16, 0.03], [0.15, -0.1], [0.05, -0.135], [0.04, -0.11], [0.125, -0.085], [0.13, 0.03]], 0.012, 0.003), [0, 0, 0.022]);
    c(top, 'ombreira_topo_placa', 'main', slab([[-0.07, 0.08], [0.06, 0.09], [0.1, 0.0], [0.05, -0.07], [-0.07, -0.06]], 0.016, 0.004), [-0.01, 0.01, 0.026]);
    c(top, 'ombreira_topo_janela', 'dark', rect(0.03, 0.012, 0.01, 0.002), [0.07, -0.05, 0.03]);
    // face externa em duas camadas, a de baixo com moldura amarela grossa (forma de escudo)
    const face = P('ombreira_face_L', 'main', slab([[-0.12, 0.07], [0.09, 0.09], [0.14, 0.02], [0.12, -0.07], [0.02, -0.12], [-0.11, -0.09], [-0.14, 0.0]], 0.035, 0.01), [0.21, 0.03, 0.0], [0, PI / 2, 0.22], { order: 'ZXY' });
    c(face, 'ombreira_face_moldura', 'sec', slab([[-0.11, -0.03], [0.12, -0.03], [0.12, -0.065], [0.02, -0.115], [-0.1, -0.085]], 0.014, 0.004), [0, 0, 0.016]);
    c(face, 'ombreira_face_superior', 'main', slab([[-0.09, 0.06], [0.07, 0.075], [0.11, 0.02], [0.08, -0.02], [-0.09, -0.02]], 0.014, 0.004), [0, 0.0, 0.022]);
    c(face, 'ombreira_face_janela', 'dark', rect(0.02, 0.01, 0.01, 0.002), [0.08, 0.0, 0.03]);
    bolts(face, 'ombreira_face_parafuso', [[-0.09, 0.05, 0.02], [0.09, 0.05, 0.02]]);
    // asas da ombreira (vistas de frente na referência): duas lâminas planas que sobem para fora atrás
    // do ombro, prata com friso amarelo; a de trás é mais longa. Placa inferior em ponta para baixo/fora.
    const wing = (nm, len, wd, pos, rz, ry = 0.6) => {
      const w = P(nm, 'main', slab([[-wd, 0], [wd, 0], [wd * 0.7, len * 0.82], [0.0, len], [-wd * 0.6, len * 0.78]], 0.03, 0.008), pos, [0.05, ry, rz]);
      c(w, nm + '_friso', 'sec', slab([[wd * 0.25, len * 0.12], [wd * 0.62, len * 0.12], [wd * 0.45, len * 0.75], [wd * 0.2, len * 0.72]], 0.008, 0.002), [0, 0, 0.017]);
      c(w, nm + '_aresta', 'graphite', slab([[-wd, 0], [-wd * 0.55, 0], [-wd * 0.3, len * 0.7], [-wd * 0.6, len * 0.78]], 0.034, 0.004), [0, 0, 0]);
      return w;
    };
    wing('ombreira_asa_L', 0.36, 0.055, [0.1, 0.12, -0.09], -0.85, 0.7);
    wing('ombreira_asa2_L', 0.24, 0.042, [0.04, 0.12, -0.12], -0.45, 0.45);
    const low = P('ombreira_ponta_L', 'main', slab([[-0.08, 0.04], [0.08, 0.04], [0.1, -0.02], [0.03, -0.12], [-0.06, -0.03]], 0.034, 0.009), [0.19, -0.1, 0.03], [0, PI / 2 - 0.3, 0.25], { order: 'ZXY' });
    c(low, 'ombreira_ponta_friso', 'sec', slab([[0.05, -0.0], [0.09, -0.02], [0.03, -0.11], [0.015, -0.08]], 0.01, 0.003), [0, 0, 0.018]);
    P('ombreira_tras_L', 'graphite', slab([[-0.06, 0.07], [0.06, 0.07], [0.065, -0.07], [-0.06, -0.07]], 0.024, 0.007), [0.09, 0.02, -0.14], [0, PI - 0.3, 0]);
    const v = P('ombreira_ventilacao_L', 'dark', box(0.06, 0.05, 0.012, 0.003), [0.11, 0.03, -0.15]);
    for (let i = 0; i < 3; i++) c(v, 'ombreira_ventilacao_lamela' + i, 'gray', box(0.05, 0.006, 0.006, 0.0015), [0, -0.016 + i * 0.016, -0.005], null, { shadow: false });
  });

  // =========================== BRAÇO ===========================
  s('ombro_esfera_L', 'upperArm_L', 'joint', lathe([[0, -0.075], [0.044, -0.066], [0.07, -0.038], [0.08, 0], [0.07, 0.038], [0.044, 0.066], [0, 0.075]], 10, 'x'), [0, 0, 0]);
  sa('braco_nucleo_L', 'upperArm_L', 'graphite', blk([{ y: -0.03, w: 0.075, d: 0.075 }, { y: -0.13, w: 0.082, d: 0.08 }, { y: -0.25, w: 0.072, d: 0.07 }, { y: -UA + 0.03, w: 0.062, d: 0.062 }], { c: 0.3 }));
  const RU = [[0, 0.088], [0.6, 0.096], [1, 0.092]];
  sa('braco_bloco_frontal_L', 'upperArm_L', 'main', shell({ R: RU, a0: -0.7, a1: 0.7, y0: -0.2, y1: -0.09, thick: 0.03, facets: 3 }));
  sa('braco_bloco_externo_L', 'upperArm_L', 'graphite', shell({ R: RU, a0: 0.8, a1: 2.0, y0: -UA + 0.07, y1: -0.09, thick: 0.03, facets: 3 }));
  s('braco_janela_L', 'upperArm_L', 'sec', box(0.008, 0.012, 0.03, 0.002), [0.122, -0.2, 0.0]);
  sa('triceps_L', 'upperArm_L', 'gray', shell({ R: 0.088, a0: 2.15, a1: 3.9, y0: -UA + 0.07, y1: -0.1, thick: 0.026, facets: 3 }));
  K.piston('biceps_pistao_L', 'upperArm_L', [-0.04, -0.12, 0.066], 'foreArm_L', [-0.034, -0.07, 0.06], 0.011);
  K.cable('braco_cabo_L', 'upperArm_L', [-0.05, -0.1, -0.06], 'foreArm_L', [-0.045, -0.06, -0.05], 0.006, 5, 1.12);

  // =========================== COTOVELO (cilindros expostos) ===========================
  s('cotovelo_eixo_L', 'foreArm_L', 'joint', disc(0.058, 0.16, 0.01, 12, 'x'), [0, 0, 0]);
  for (let i = 0; i < 3; i++) s(`cotovelo_anel_${i}_L`, 'foreArm_L', i === 1 ? 'chrome' : 'struct', disc(0.064, 0.026, 0.006, 12, 'x'), [-0.05 + i * 0.05, 0, 0]);
  s('cotovelo_tampa_ext_L', 'foreArm_L', 'gray', disc(0.05, 0.02, 0.006, 10, 'x'), [0.092, 0, 0]);
  K.mid('cotoveleira', 'upperArm_L', 'foreArm_L', 0.5, 'foreArm_L', (P) => {
    P('cotoveleira_L', 'graphite', shell({ R: 0.076, a0: 2.4, a1: 3.9, y0: -0.05, y1: 0.06, thick: 0.026, facets: 3 }));
  });

  // =========================== MANOPLA (antebraço) ===========================
  sa('antebraco_nucleo_L', 'foreArm_L', 'struct', blk([{ y: -0.03, w: 0.066, d: 0.07 }, { y: -0.12, w: 0.08, d: 0.084 }, { y: -0.25, w: 0.074, d: 0.076 }, { y: -FA + 0.03, w: 0.056, d: 0.058 }], { c: 0.3 }));
  const RF = [[0, 0.082], [0.55, 0.112], [1, 0.106]];
  // placas laterais grandes (externa e interna) deixam a frente aberta para os pistões
  sa('manopla_externa_L', 'foreArm_L', 'main', shell({ R: RF, a0: [[0, 0.55], [1, 0.45]], a1: [[0, 2.3], [1, 2.5]], y0: -FA + 0.04, y1: -0.05, thick: 0.036, facets: 4 }));
  sa('manopla_interna_L', 'foreArm_L', 'main', shell({ R: RF, a0: [[0, -2.4], [1, -2.5]], a1: [[0, -0.6], [1, -0.5]], y0: -FA + 0.05, y1: -0.06, thick: 0.034, facets: 4 }));
  sa('manopla_topo_L', 'foreArm_L', 'main', shell({ R: 0.11, a0: -0.75, a1: 0.75, y0: -0.12, y1: -0.05, thick: 0.034, facets: 3 }));
  sa('manopla_topo_amarelo_L', 'foreArm_L', 'sec', shell({ R: 0.11, a0: -0.25, a1: 0.25, y0: -0.1, y1: -0.07, thick: 0.01, zOff: 0.034, facets: 2, bevel: 0.002 }));
  sa('manopla_traseira_L', 'foreArm_L', 'graphite', shell({ R: 0.1, a0: 2.55, a1: 3.75, y0: -FA + 0.06, y1: -0.06, thick: 0.028, facets: 3 }));
  sa('manopla_punho_amarelo_L', 'foreArm_L', 'sec', shell({ R: [[0, 0.1], [1, 0.106]], a0: 0.7, a1: 2.2, y0: -FA + 0.04, y1: -FA + 0.075, thick: 0.014, zOff: 0.036, facets: 3, bevel: 0.003 }));
  // pistões frontais à mostra (dois cilindros paralelos)
  for (const x of [-0.022, 0.022]) {
    s(`manopla_cilindro_${x > 0 ? 'a' : 'b'}_L`, 'foreArm_L', 'struct', disc(0.016, 0.12, 0.004, 10, 'y'), [x, -0.15, 0.075]);
    s(`manopla_haste_${x > 0 ? 'a' : 'b'}_L`, 'foreArm_L', 'chrome', disc(0.009, 0.08, 0.002, 8, 'y'), [x, -0.24, 0.075]);
  }
  s('manopla_cilindro_tampa_L', 'foreArm_L', 'gray', box(0.07, 0.016, 0.03, 0.004), [0, -0.085, 0.078]);
  // lâmina lateral externa (placa alongada paralela ao antebraço)
  const bl = s('manopla_lamina_L', 'foreArm_L', 'main', slab([[-0.03, 0.12], [0.03, 0.1], [0.025, -0.14], [-0.01, -0.17], [-0.03, -0.12]], 0.022, 0.006), [0.14, -0.17, -0.02], [0, PI / 2, 0.08]);
  c(bl, 'manopla_lamina_friso', 'graphite', rect(0.012, 0.2, 0.01, 0.003), [-0.012, -0.02, 0.014]);
  c(bl, 'manopla_lamina_ponta', 'sec', slab([[-0.03, -0.12], [-0.01, -0.17], [0.0, -0.13]], 0.024, 0.004), [0, 0, 0]);
  s('punho_anel_L', 'foreArm_L', 'joint', stack([[0.054, 0.01], [0.06, 0.012], [0.05, 0.008], [0.058, 0.01]], 10), [0, -FA + 0.024, 0]);
  K.piston('punho_pistao_L', 'foreArm_L', [-0.05, -0.2, 0.024], 'hand_L', [-0.034, -0.02, 0.024], 0.008);

  // =========================== MÃO ===========================
  s('palma_L', 'hand_L', 'struct', box(0.05, 0.1, 0.104, 0.01), [0, -0.048, 0]);
  const dorso = s('mao_dorso_L', 'hand_L', 'main', slab([[-0.05, 0.045], [0.05, 0.045], [0.055, -0.035], [0.035, -0.05], [-0.035, -0.05], [-0.055, -0.035]], 0.022, 0.006), [0.026, -0.044, 0], [0, PI / 2, 0]);
  c(dorso, 'mao_dorso_friso', 'graphite', rect(0.08, 0.012, 0.01, 0.003), [0, 0.03, 0.012]);
  s('mao_juntas_L', 'hand_L', 'joint', disc(0.015, 0.104, 0.004, 8, 'z'), [0.004, -0.093, 0]);
  s('mao_guarda_juntas_L', 'hand_L', 'graphite', box(0.03, 0.02, 0.11, 0.005), [0.018, -0.088, 0]);
  s('mao_polegar_base_L', 'hand_L', 'graphite', box(0.032, 0.054, 0.038, 0.007), [-0.022, -0.034, 0.046]);
  for (let i = 0; i < 4; i++) {
    const b0 = `f_L_${i}_0`, b1 = `f_L_${i}_1`, p0 = R[b0], p1 = R[b1];
    const len0 = p0.y - p1.y, len1 = 0.046 - i * 0.003;
    s(`dedo${i}_junta1_L`, b0, 'joint', disc(0.011, 0.021, 0.003, 8, 'z'), [0, 0, 0]);
    s(`dedo${i}_falange1_L`, b0, 'graphite', box(0.022, len0 - 0.006, 0.019, 0.005), [0, -len0 / 2, 0]);
    s(`dedo${i}_junta2_L`, b1, 'joint', disc(0.01, 0.019, 0.003, 8, 'z'), [0, 0, 0]);
    s(`dedo${i}_falange2_L`, b1, 'graphite', box(0.02, len1 * 0.7, 0.018, 0.005), [0, -len1 * 0.38, 0]);
    s(`dedo${i}_ponta_L`, b1, 'struct', wedge(0.018, 0.024, len1 * 0.3, 0.017, 0.004), [0.001, -len1 * 0.85, 0], [0, PI / 2, 0]);
  }
  {
    const t0 = R.t_L_0, t1 = R.t_L_1;
    const d0 = t1.clone().sub(t0), l0 = d0.length(); d0.normalize();
    const l1 = 0.044;
    const q0 = new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), d0);
    const at = (l) => d0.clone().multiplyScalar(l).toArray();
    s('polegar_junta1_L', 't_L_0', 'joint', disc(0.012, 0.022, 0.003, 8, 'z'), [0, 0, 0], null, { q: q0 });
    s('polegar_falange1_L', 't_L_0', 'graphite', box(0.025, l0 - 0.006, 0.022, 0.006), at(l0 / 2), null, { q: q0 });
    s('polegar_junta2_L', 't_L_1', 'joint', disc(0.0105, 0.02, 0.003, 8, 'z'), [0, 0, 0], null, { q: q0 });
    s('polegar_falange2_L', 't_L_1', 'graphite', box(0.023, l1 * 0.7, 0.02, 0.005), at(l1 * 0.38), null, { q: q0 });
    s('polegar_ponta_L', 't_L_1', 'struct', box(0.02, l1 * 0.28, 0.018, 0.004), at(l1 * 0.86), null, { q: q0 });
  }
}
