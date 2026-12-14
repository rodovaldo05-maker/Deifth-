// PERNA do Razor (ref_razor_v2). Coxa em placas prata angulares (frisos amarelos pequenos, riscos de
// painel), joelho com disco lateral grande e joelheira alta com entalhe escuro; canela prata com faixa
// amarela em V, grades laterais e lâmina varrida atrás da panturrilha; tornozelo com disco lateral; pé
// prata com garras grafite na ponta e calcanhar grafite. Autorada na esquerda, espelhada na direita.
import { blk, slab, rect, shell, box, wedge, disc, ring, stack, lathe } from './kit.js';

const PI = Math.PI;

export function buildRazorLeg(K) {
  const { s, sa, c, bolts, vent, R } = K;
  const TL = R.thigh_L.y - R.shin_L.y, SL = R.shin_L.y - R.foot_L.y, AY = R.foot_L.y;
  const toe = R.toe_L.clone().sub(R.foot_L);

  // =========================== COXA ===========================
  sa('coxa_nucleo_L', 'thigh_L', 'struct', blk([{ y: 0.03, w: 0.1, d: [0.105, 0.1] }, { y: -0.1, w: 0.108, d: [0.115, 0.108] }, { y: -0.35, w: 0.09, d: [0.098, 0.092] }, { y: -TL + 0.07, w: 0.074, d: [0.082, 0.078] }], { c: 0.35 }));
  s('quadril_tampa_L', 'thigh_L', 'joint', disc(0.064, 0.042, 0.01, 10, 'x'), [0.118, 0, 0]);
  s('quadril_tampa_anel_L', 'thigh_L', 'gray', ring(0.07, 0.035, 0.012, 10, 'x'), [0.138, 0, 0]);
  const RT = [[0, 0.118], [0.6, 0.138], [1, 0.13]];
  // frente: placa superior larga (sob a tasset) e placa inferior em escudo
  sa('coxa_frontal_sup_L', 'thigh_L', 'main', shell({ R: RT, a0: [[0, -0.65], [0.8, -0.8], [1, -0.55]], a1: [[0, 0.65], [0.85, 0.85], [1, 0.6]], y0: -0.34, y1: -0.04, thick: 0.036, facets: 4 }));
  sa('coxa_frontal_inf_L', 'thigh_L', 'main', shell({ R: [[0, 0.104], [1, 0.12]], a0: [[0, -0.55], [1, -0.7]], a1: [[0, 0.55], [1, 0.72]], y0: -TL + 0.09, y1: -0.36, thick: 0.036, facets: 3 }));
  sa('coxa_friso_amarelo_L', 'thigh_L', 'sec', shell({ R: [[0, 0.104], [1, 0.12]], a0: -0.3, a1: 0.05, y0: -TL + 0.13, y1: -TL + 0.15, thick: 0.01, zOff: 0.036, facets: 1, bevel: 0.002 }));
  sa('coxa_externa_L', 'thigh_L', 'main', shell({ R: [[0, 0.11], [0.7, 0.13], [1, 0.126]], a0: [[0, 0.9], [1, 0.92]], a1: [[0, 1.95], [1, 2.05]], y0: -0.46, y1: -0.06, thick: 0.032, facets: 3 }));
  sa('coxa_externa_janela_L', 'thigh_L', 'sec', shell({ R: [[0, 0.11], [0.7, 0.13], [1, 0.126]], a0: 1.2, a1: 1.38, y0: -0.16, y1: -0.12, thick: 0.01, zOff: 0.032, facets: 1, bevel: 0.002 }));
  sa('coxa_interna_L', 'thigh_L', 'graphite', shell({ R: [[0, 0.098], [1, 0.11]], a0: -2.05, a1: -0.92, y0: -0.45, y1: -0.13, thick: 0.026, facets: 3 }));
  sa('coxa_traseira_L', 'thigh_L', 'main', shell({ R: [[0, 0.104], [0.6, 0.124], [1, 0.118]], a0: 2.2, a1: 3.95, y0: -0.5, y1: -0.1, thick: 0.03, facets: 4 }));
  s('coxa_traseira_friso_L', 'thigh_L', 'sec', box(0.012, 0.07, 0.012, 0.003), [0.05, -0.3, -0.15], [0.1, 0, 0.3]);
  // riscos de painel (pequenas fendas escuras)
  for (let i = 0; i < 3; i++) s(`coxa_risco${i}_L`, 'thigh_L', 'dark', box(0.016, 0.004, 0.006, 0.001), [0.02 - i * 0.03, -0.2 - i * 0.07, 0.165 - i * 0.004]);
  K.piston('posterior_pistao_a_L', 'thigh_L', [0.036, -0.3, -0.1], 'shin_L', [0.03, -0.065, -0.088], 0.013);
  K.piston('posterior_pistao_b_L', 'thigh_L', [-0.036, -0.3, -0.1], 'shin_L', [-0.03, -0.065, -0.088], 0.013);

  // =========================== JOELHO + CANELA ===========================
  s('joelho_eixo_L', 'shin_L', 'joint', disc(0.062, 0.17, 0.01, 12, 'x'), [0, 0, 0]);
  s('joelho_disco_ext_L', 'shin_L', 'struct', disc(0.07, 0.036, 0.009, 14, 'x'), [0.1, 0, -0.005]);
  s('joelho_disco_ext_aro_L', 'shin_L', 'joint', ring(0.07, 0.05, 0.012, 14, 'x'), [0.118, 0, -0.005]);
  s('joelho_disco_ext_fenda_L', 'shin_L', 'dark', box(0.006, 0.08, 0.012, 0.002), [0.126, 0, -0.005], [0.6, 0, 0]);
  s('joelho_tampa_int_L', 'shin_L', 'gray', disc(0.05, 0.024, 0.006, 8, 'x'), [-0.09, 0, 0]);
  // joelheira alta (pico para cima) com entalhe escuro, como na referência
  K.mid('joelheira', 'thigh_L', 'shin_L', 0.5, 'shin_L', (P) => {
    const k = P('joelheira_L', 'main', slab([[-0.065, 0.11], [0.0, 0.13], [0.065, 0.11], [0.07, -0.02], [0.045, -0.09], [-0.045, -0.09], [-0.07, -0.02]], 0.042, 0.011), [0, 0.03, 0.085], [0.08, 0, 0]);
    c(k, 'joelheira_entalhe', 'graphite', slab([[-0.03, 0.08], [0.0, 0.1], [0.03, 0.08], [0.025, 0.02], [-0.025, 0.02]], 0.012, 0.003), [0, -0.005, 0.024]);
    c(k, 'joelheira_janela', 'sec', rect(0.03, 0.01, 0.01, 0.002), [0, -0.05, 0.024]);
    bolts(k, 'joelheira_parafuso', [[-0.05, -0.06, 0.02], [0.05, -0.06, 0.02]]);
  });
  sa('joelho_trava_tras_L', 'shin_L', 'graphite', shell({ R: 0.076, a0: 2.4, a1: 3.9, y0: -0.035, y1: 0.05, thick: 0.022, facets: 3 }));
  sa('canela_nucleo_L', 'shin_L', 'struct', blk([{ y: -0.02, w: 0.08, d: [0.085, 0.09] }, { y: -0.18, w: 0.088, d: [0.082, 0.11] }, { y: -0.4, w: 0.07, d: [0.074, 0.082] }, { y: -SL + 0.04, w: 0.06, d: [0.064, 0.066] }], { c: 0.35 }));
  const RS = [[0, 0.1], [0.55, 0.118], [1, 0.11]];
  sa('canela_frontal_sup_L', 'shin_L', 'main', shell({ R: RS, a0: [[0, -0.7], [1, -0.6]], a1: [[0, 0.7], [1, 0.6]], y0: -0.3, y1: -0.09, thick: 0.038, facets: 3 }));
  sa('canela_frontal_inf_L', 'shin_L', 'main', shell({ R: [[0, 0.088], [1, 0.104]], a0: [[0, -0.55], [1, -0.65]], a1: [[0, 0.55], [1, 0.65]], y0: -SL + 0.1, y1: -0.34, thick: 0.037, facets: 3 }));
  // faixa amarela em V (duas metades inclinadas sobre a canela)
  for (const [sd, nm] of [[1, 'a'], [-1, 'b']]) {
    s(`canela_v_${nm}_L`, 'shin_L', 'sec', slab([[-0.062, 0.02], [0.062, 0.02], [0.062, -0.02], [-0.062, -0.02]], 0.018, 0.004), [0.046 * sd, -0.19, 0.163], [0.05, 0.3 * sd, 0.45 * sd]);
  }
  sa('canela_lateral_ext_L', 'shin_L', 'main', shell({ R: RS, a0: [[0, 0.72], [1, 0.66]], a1: [[0, 1.75], [1, 1.85]], y0: -SL + 0.14, y1: -0.1, thick: 0.03, facets: 3 }));
  sa('canela_lateral_int_L', 'shin_L', 'graphite', shell({ R: RS, a0: [[0, -1.65], [1, -1.75]], a1: [[0, -0.7], [1, -0.64]], y0: -SL + 0.18, y1: -0.14, thick: 0.03, facets: 3 }));
  for (const [a, nm] of [[1.0, 'ext'], [-1.0, 'int']]) {
    const g = s(`canela_grade_${nm}_L`, 'shin_L', 'dark', box(0.012, 0.06, 0.03, 0.003), [Math.sin(a) * 0.125, -0.34, Math.cos(a) * 0.125], [0, a, 0]);
    for (let i = 0; i < 4; i++) c(g, `canela_grade_${nm}_lamela${i}`, 'gray', box(0.006, 0.006, 0.024, 0.001), [0.004, -0.022 + i * 0.015, 0]);
  }
  // grade externa com moldura amarela (referência: lado de fora da canela)
  const gx = s('canela_grade_moldura_L', 'shin_L', 'sec', rect(0.05, 0.075, 0.012, 0.003, 0.008), [0.128, -0.24, 0.03], [0, PI / 2 - 0.3, 0]);
  vent(gx, 'canela_grade_amarela', 0.034, 0.055, 4, [0, 0, 0.006]);
  sa('panturrilha_L', 'shin_L', 'main', shell({ R: [[0, 0.09], [0.5, 0.125], [1, 0.108]], a0: 2.0, a1: 4.3, y0: -SL + 0.2, y1: -0.04, thick: 0.034, facets: 4 }));
  // lâmina varrida atrás da panturrilha (aleta de estabilização)
  const fin = s('panturrilha_lamina_L', 'shin_L', 'main', slab([[0, 0.06], [0.05, 0.08], [0.12, -0.12], [0.1, -0.26], [0.0, -0.1]], 0.024, 0.007), [0.07, -0.14, -0.13], [0, PI / 2 + 0.6, 0]);
  c(fin, 'panturrilha_lamina_borda', 'graphite', slab([[0.09, -0.12], [0.12, -0.12], [0.1, -0.26], [0.08, -0.2]], 0.026, 0.004), [0, 0, 0]);
  c(fin, 'panturrilha_lamina_friso', 'sec', rect(0.01, 0.06, 0.008, 0.002), [0.05, -0.04, 0.014], [0, 0, -0.3]);
  K.piston('aquiles_pistao_a_L', 'shin_L', [0.034, -0.35, -0.08], 'foot_L', [0.032, 0.025, -0.075], 0.011);
  K.piston('aquiles_pistao_b_L', 'shin_L', [-0.034, -0.35, -0.08], 'foot_L', [-0.032, 0.025, -0.075], 0.011);
  sa('tornozelo_protecao_L', 'shin_L', 'main', shell({ R: 0.086, a0: -1.3, a1: 1.3, y0: -SL + 0.03, y1: -SL + 0.12, thick: 0.03, facets: 4 }));
  sa('tornozelo_protecao_tras_L', 'shin_L', 'graphite', shell({ R: 0.078, a0: 1.45, a1: 4.85, y0: -SL + 0.03, y1: -SL + 0.1, thick: 0.022, facets: 5 }));

  // =========================== PÉ ===========================
  const g = -AY;
  s('tornozelo_eixo_L', 'foot_L', 'joint', disc(0.054, 0.15, 0.01, 12, 'x'), [0, 0, 0]);
  s('tornozelo_disco_ext_L', 'foot_L', 'struct', disc(0.058, 0.03, 0.008, 14, 'x'), [0.088, 0, 0]);
  s('tornozelo_disco_aro_L', 'foot_L', 'joint', ring(0.058, 0.04, 0.01, 14, 'x'), [0.103, 0, 0]);
  s('tornozelo_disco_fenda_L', 'foot_L', 'dark', box(0.006, 0.07, 0.01, 0.002), [0.11, 0, 0], [0.6, 0, 0]);
  s('tornozelo_disco_int_L', 'foot_L', 'gray', disc(0.045, 0.022, 0.006, 8, 'x'), [-0.08, 0, 0]);
  // calcanhar grafite e peito do pé prata em duas camadas (polaina sobre o tornozelo)
  s('calcanhar_L', 'foot_L', 'graphite', blk([{ y: g + 0.04, w: 0.09, d: [0.075, 0.085] }, { y: g + 0.15, w: 0.082, d: [0.06, 0.068] }], { c: 0.3 }), [0, 0, -0.06]);
  s('calcanhar_espora_L', 'foot_L', 'struct', wedge(0.11, 0.075, 0.06, 0.045, 0.008), [0, g + 0.055, -0.15], [0.3, 0, 0]);
  const pol = s('polaina_L', 'foot_L', 'main', slab([[-0.09, 0.05], [0.09, 0.05], [0.1, -0.04], [0.08, -0.06], [-0.08, -0.06], [-0.1, -0.04]], 0.04, 0.011), [0, g + 0.15, 0.07], [-0.6, 0, 0]);
  c(pol, 'polaina_risco', 'dark', rect(0.1, 0.006, 0.01, 0.002), [0, 0.02, 0.022]);
  const instep = s('peito_pe_L', 'foot_L', 'main', slab([[-0.08, 0.06], [0.08, 0.06], [0.075, -0.06], [-0.075, -0.06]], 0.036, 0.01), [0, g + 0.1, 0.13], [-1.05, 0, 0]);
  c(instep, 'peito_pe_janela', 'sec', rect(0.04, 0.012, 0.008, 0.002), [0, -0.03, 0.02]);
  s('pe_entressola_L', 'foot_L', 'graphite', box(0.18, 0.05, 0.33, 0.01), [0, g + 0.048, 0.03]);
  s('pe_sola_L', 'foot_L', 'rubber', box(0.184, 0.024, 0.34, 0.006), [0, g + 0.012, 0.03]);
  for (let i = 0; i < 5; i++) s(`pe_sola_cravo_${i}_L`, 'foot_L', 'rubber', box(0.16, 0.008, 0.024, 0.002), [0, g + 0.002, -0.1 + i * 0.05]);
  s('pe_lateral_ext_L', 'foot_L', 'main', slab([[-0.07, 0.03], [0.08, 0.03], [0.1, -0.03], [-0.08, -0.03]], 0.02, 0.005), [0.088, g + 0.07, 0.02], [0, PI / 2, 0]);
  // garras (osso toe): três blocos grafite separados + capa prata
  const tz = toe.z, ty = toe.y, tg = g - ty;
  s('biqueira_capa_L', 'toe_L', 'main', slab([[-0.075, 0.04], [0.075, 0.04], [0.07, -0.04], [-0.07, -0.04]], 0.026, 0.008), [0, tg + 0.085, 0.02], [-1.2, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.058;
    const claw = s(`garra_${i}_L`, 'toe_L', 'graphite', blk([{ y: tg + 0.005, w: 0.025, d: [0.13, 0.01] }, { y: tg + 0.07, w: 0.022, d: [0.08, 0.01] }], { c: 0.3 }), [x, 0, 0]);
    c(claw, `garra_${i}_ponta`, 'struct', wedge(0.04, 0.03, 0.03, 0.02, 0.004), [0, -0.02, 0.12], [0.3, 0, 0]);
  }
  s('biqueira_sola_L', 'toe_L', 'rubber', box(0.18, 0.022, 0.13, 0.006), [0, tg + 0.011, 0.06]);
  s('biqueira_dobradica_L', 'toe_L', 'joint', disc(0.021, 0.16, 0.005, 8, 'x'), [0, 0, 0]);
  return { tz };
}
