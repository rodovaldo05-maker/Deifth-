// PERNA do Bastion (ref_bastion_v2). Coxa com placa frontal cinza grande e cascos verdes; joelho com disco
// lateral escuro e joelheira verde em bloco; canela verde muito larga em placas, atrás grafite com placa
// cinza na panturrilha; tornozelo de disco grande; pé em bloco grafite largo com peito verde e dedos
// em segmentos. Autorada na esquerda, espelhada na direita.
import { blk, slab, rect, shell, box, wedge, disc, ring, stack, lathe } from './kit.js';

const PI = Math.PI;
const hexPts = (w, h, k = 0.3) => [[-w * (1 - k), h], [w * (1 - k), h], [w, 0], [w * (1 - k), -h], [-w * (1 - k), -h], [-w, 0]];

export function buildBastionLeg(K) {
  const { s, sa, c, bolts, vent, R } = K;
  const TL = R.thigh_L.y - R.shin_L.y, SL = R.shin_L.y - R.foot_L.y, AY = R.foot_L.y;
  const toe = R.toe_L.clone().sub(R.foot_L);

  // =========================== COXA ===========================
  sa('coxa_nucleo_L', 'thigh_L', 'struct', blk([{ y: 0.03, w: 0.15, d: 0.15 }, { y: -0.15, w: 0.16, d: [0.17, 0.16] }, { y: -TL + 0.08, w: 0.12, d: 0.12 }], { c: 0.32 }));
  const RT = [[0, 0.18], [0.5, 0.2], [1, 0.18]];
  // frente cinza grande (escudo com cantos chanfrados) + riscos de painel
  sa('coxa_frente_L', 'thigh_L', 'sec', shell({ R: RT, a0: [[0, -0.75], [1, -0.7]], a1: [[0, 0.75], [1, 0.7]], y0: -TL + 0.12, y1: -0.06, thick: 0.05, facets: 4 }));
  for (let i = 0; i < 3; i++) s(`coxa_risco${i}_L`, 'thigh_L', 'dark', box(0.03, 0.005, 0.01, 0.001), [-0.05 + i * 0.05, -0.16 - i * 0.08, 0.232]);
  bolts(s('coxa_placa_parafusos_L', 'thigh_L', 'sec', box(0.01, 0.01, 0.01, 0.002), [0, -0.05, 0.2]), 'coxa_parafuso', [[-0.1, -0.02, 0.03], [0.1, -0.02, 0.03]]);
  sa('coxa_externa_L', 'thigh_L', 'main', shell({ R: RT, a0: 0.8, a1: 2.1, y0: -TL + 0.1, y1: -0.04, thick: 0.045, facets: 3 }));
  sa('coxa_interna_L', 'thigh_L', 'main', shell({ R: 0.17, a0: -2.1, a1: -0.8, y0: -TL + 0.12, y1: -0.1, thick: 0.04, facets: 3 }));
  sa('coxa_traseira_L', 'thigh_L', 'main', shell({ R: 0.17, a0: 2.15, a1: 4.15, y0: -TL + 0.1, y1: -0.06, thick: 0.035, facets: 4 }));
  for (let i = 0; i < 4; i++) s(`coxa_nervura${i}_L`, 'thigh_L', 'graphite', box(0.16, 0.014, 0.03, 0.004), [0, -0.18 - i * 0.07, -0.2]);
  K.piston('posterior_pistao_a_L', 'thigh_L', [0.05, -0.3, -0.15], 'shin_L', [0.045, -0.08, -0.14], 0.018);
  K.piston('posterior_pistao_b_L', 'thigh_L', [-0.05, -0.3, -0.15], 'shin_L', [-0.045, -0.08, -0.14], 0.018);

  // =========================== JOELHO ===========================
  s('joelho_eixo_L', 'shin_L', 'joint', disc(0.09, 0.26, 0.012, 14, 'x'), [0, 0, 0]);
  s('joelho_disco_ext_L', 'shin_L', 'graphite', disc(0.1, 0.05, 0.012, 16, 'x'), [0.15, 0, -0.01]);
  s('joelho_disco_aro_L', 'shin_L', 'joint', ring(0.1, 0.07, 0.016, 16, 'x'), [0.175, 0, -0.01]);
  s('joelho_disco_fenda_L', 'shin_L', 'dark', box(0.008, 0.11, 0.016, 0.002), [0.185, 0, -0.01], [0.6, 0, 0]);
  s('joelho_disco_int_L', 'shin_L', 'graphite', disc(0.08, 0.04, 0.01, 12, 'x'), [-0.14, 0, 0]);
  K.mid('joelheira', 'thigh_L', 'shin_L', 0.5, 'shin_L', (P) => {
    const k = P('joelheira_L', 'main', blk([{ y: -0.1, w: 0.12, d: [0.06, 0.02], c: 0.4 }, { y: 0.02, w: 0.13, d: [0.08, 0.02] }, { y: 0.1, w: 0.11, d: [0.06, 0.02], c: 0.4 }], { c: 0.3, cap: 0.012 }), [0, 0.02, 0.17]);
    c(k, 'joelheira_placa', 'graphite', rect(0.1, 0.07, 0.014, 0.004, 0.012), [0, 0.0, 0.085]);
    bolts(k, 'joelheira_parafuso', [[-0.08, 0.06, 0.07], [0.08, 0.06, 0.07]]);
  });
  sa('joelho_trava_tras_L', 'shin_L', 'graphite', shell({ R: 0.13, a0: 2.3, a1: 4.0, y0: -0.05, y1: 0.07, thick: 0.03, facets: 3 }));

  // =========================== CANELA ===========================
  sa('canela_nucleo_L', 'shin_L', 'struct', blk([{ y: -0.02, w: 0.13, d: [0.13, 0.14] }, { y: -0.22, w: 0.14, d: [0.14, 0.15] }, { y: -SL + 0.05, w: 0.1, d: 0.1 }], { c: 0.32 }));
  const RS = [[0, 0.17], [0.45, 0.2], [1, 0.17]];
  sa('canela_frente_sup_L', 'shin_L', 'main', shell({ R: RS, a0: -0.8, a1: 0.8, y0: -0.28, y1: -0.1, thick: 0.05, facets: 3 }));
  sa('canela_frente_inf_L', 'shin_L', 'main', shell({ R: [[0, 0.16], [1, 0.18]], a0: -0.75, a1: 0.75, y0: -SL + 0.12, y1: -0.3, thick: 0.05, facets: 3 }));
  s('canela_bloco_L', 'shin_L', 'graphite', rect(0.12, 0.08, 0.02, 0.005, 0.012), [0, -0.33, 0.235]);
  sa('canela_externa_L', 'shin_L', 'main', shell({ R: RS, a0: 0.85, a1: 2.0, y0: -SL + 0.1, y1: -0.08, thick: 0.048, facets: 3 }));
  sa('canela_interna_L', 'shin_L', 'main', shell({ R: RS, a0: -2.0, a1: -0.85, y0: -SL + 0.12, y1: -0.1, thick: 0.045, facets: 3 }));
  const gx = s('canela_hex_ext_L', 'shin_L', 'graphite', slab(hexPts(0.07, 0.07), 0.03, 0.008), [0.215, -0.22, 0.0], [0, PI / 2, 0]);
  vent(gx, 'canela_hex_grade', 0.07, 0.06, 4, [0, 0, 0.016]);
  sa('panturrilha_L', 'shin_L', 'main', shell({ R: [[0, 0.15], [0.5, 0.18], [1, 0.16]], a0: 2.05, a1: 4.25, y0: -SL + 0.12, y1: -0.06, thick: 0.04, facets: 4 }));
  s('panturrilha_placa_L', 'shin_L', 'sec', rect(0.16, 0.18, 0.03, 0.006, 0.02), [0, -0.24, -0.205], [0, PI, 0]);
  K.piston('aquiles_pistao_a_L', 'shin_L', [0.05, -0.36, -0.13], 'foot_L', [0.05, 0.03, -0.11], 0.016);
  K.piston('aquiles_pistao_b_L', 'shin_L', [-0.05, -0.36, -0.13], 'foot_L', [-0.05, 0.03, -0.11], 0.016);
  sa('tornozelo_guarda_L', 'shin_L', 'graphite', shell({ R: 0.15, a0: -PI, a1: PI, y0: -SL + 0.02, y1: -SL + 0.12, thick: 0.035, facets: 8 }));

  // =========================== PÉ (bloco grafite largo) ===========================
  const g = -AY;
  s('tornozelo_eixo_L', 'foot_L', 'joint', disc(0.075, 0.22, 0.012, 14, 'x'), [0, 0, 0]);
  s('tornozelo_disco_L', 'foot_L', 'graphite', disc(0.085, 0.04, 0.01, 16, 'x'), [0.13, 0, 0]);
  s('tornozelo_disco_aro_L', 'foot_L', 'joint', ring(0.085, 0.06, 0.012, 16, 'x'), [0.15, 0, 0]);
  s('tornozelo_disco_int_L', 'foot_L', 'graphite', disc(0.07, 0.03, 0.008, 12, 'x'), [-0.12, 0, 0]);
  s('pe_bloco_L', 'foot_L', 'graphite', blk([{ y: g + 0.02, w: 0.16, d: [0.2, 0.17] }, { y: g + 0.1, w: 0.155, d: [0.19, 0.16] }, { y: g + 0.16, w: 0.13, d: [0.12, 0.13] }], { c: 0.22 }), [0, 0, 0.0]);
  const pp = s('pe_peito_L', 'foot_L', 'main', slab([[-0.12, 0.07], [0.12, 0.07], [0.13, -0.06], [-0.13, -0.06]], 0.045, 0.012), [0, g + 0.15, 0.12], [-0.9, 0, 0]);
  c(pp, 'pe_peito_placa', 'graphite', rect(0.12, 0.03, 0.012, 0.003), [0, -0.02, 0.026]);
  s('calcanhar_L', 'foot_L', 'graphite', box(0.28, 0.12, 0.1, 0.016), [0, g + 0.07, -0.18]);
  s('pe_sola_L', 'foot_L', 'rubber', box(0.33, 0.03, 0.44, 0.008), [0, g + 0.015, -0.01]);
  for (let i = 0; i < 6; i++) s(`pe_sola_cravo_${i}_L`, 'foot_L', 'rubber', box(0.3, 0.01, 0.03, 0.002), [0, g + 0.002, -0.2 + i * 0.07]);
  s('pe_lateral_L', 'foot_L', 'main', slab([[-0.12, 0.04], [0.14, 0.04], [0.15, -0.04], [-0.13, -0.04]], 0.03, 0.008), [0.16, g + 0.08, 0.0], [0, PI / 2, 0]);
  // dedos: três blocos grafite segmentados com sola (osso toe)
  const tg = g - toe.y;
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.105;
    const t = s(`dedo_pe_${i}_L`, 'toe_L', 'graphite', blk([{ y: tg + 0.01, w: 0.045, d: [0.13, 0.01] }, { y: tg + 0.1, w: 0.04, d: [0.08, 0.01] }], { c: 0.3 }), [x, 0, 0]);
    c(t, `dedo_pe_${i}_ponta`, 'struct', box(0.085, 0.05, 0.04, 0.008), [0, -0.03, 0.12]);
  }
  s('biqueira_sola_L', 'toe_L', 'rubber', box(0.33, 0.026, 0.16, 0.006), [0, tg + 0.013, 0.07]);
  s('biqueira_dobradica_L', 'toe_L', 'joint', disc(0.028, 0.3, 0.006, 8, 'x'), [0, 0, 0]);
}
