// PERNA do Vanguard v2 (autorada na esquerda, espelhada na direita). Segmentos: coxa (thigh), canela
// (shin + joelheira), pé (foot + toe). Coordenadas locais de cada osso; comprimentos do esqueleto.
import { blk, slab, rect, shell, box, wedge, disc, ring, stack, lathe } from './kit.js';

const PI = Math.PI;

export function buildLeg(K) {
  const { s, sa, c, glow, bolts, vent, R } = K;
  const TL = R.thigh_L.y - R.shin_L.y, SL = R.shin_L.y - R.foot_L.y, AY = R.foot_L.y; // altura do tornozelo
  const toe = R.toe_L.clone().sub(R.foot_L);
  const shellGlow = (name, bone, Rr, a0, a1, y0, y1, zOff) => {
    const da = 0.01 / 0.11;
    sa(name + '_moldura_L', bone, 'dark', shell({ R: Rr, a0: a0 - da, a1: a1 + da, y0: y0 - 0.008, y1: y1 + 0.008, thick: 0.006, zOff, bevel: 0.002, facets: 1 }));
    sa(name + '_L', bone, 'emis', shell({ R: Rr, a0, a1, y0, y1, thick: 0.007, zOff: zOff + 0.002, bevel: 0.0025, facets: 1 }), { shadow: false });
  };

  // =========================== COXA ===========================
  sa('coxa_nucleo_L', 'thigh_L', 'struct', blk([{ y: 0.03, w: 0.105, d: [0.11, 0.105] }, { y: -0.1, w: 0.11, d: [0.118, 0.11] }, { y: -0.35, w: 0.092, d: [0.1, 0.095] }, { y: -TL + 0.07, w: 0.075, d: [0.085, 0.08] }], { c: 0.35 }));
  s('quadril_tampa_L', 'thigh_L', 'joint', disc(0.066, 0.042, 0.01, 10, 'x'), [0.12, 0, 0]);
  s('quadril_tampa_anel_L', 'thigh_L', 'gray', ring(0.072, 0.035, 0.012, 8, 'x'), [0.14, 0, 0]);
  s('quadril_tampa_centro_L', 'thigh_L', 'emis', disc(0.016, 0.006, 0.002, 8, 'x'), [0.147, 0, 0], null, { shadow: false });
  const RT = [[0, 0.118], [0.6, 0.138], [1, 0.132]];
  sa('coxa_frontal_sup_L', 'thigh_L', 'main', shell({ R: RT, a0: [[0, -0.62], [0.8, -0.8], [1, -0.52]], a1: [[0, 0.62], [0.85, 0.84], [1, 0.57]], y0: -0.33, y1: -0.04, thick: 0.038, facets: 4 }));
  sa('coxa_frontal_sup_placa_L', 'thigh_L', 'main', shell({ R: RT, a0: -0.42, a1: 0.42, y0: -0.2, y1: -0.07, thick: 0.012, zOff: 0.038, facets: 2, bevel: 0.003 }));
  sa('coxa_frontal_inf_L', 'thigh_L', 'main', shell({ R: [[0, 0.1], [1, 0.116]], a0: [[0, -0.52], [1, -0.66]], a1: [[0, 0.54], [1, 0.7]], y0: -TL + 0.095, y1: -0.35, thick: 0.035, facets: 3 }));
  sa('coxa_frontal_inf_friso_L', 'thigh_L', 'sec', shell({ R: [[0, 0.1], [1, 0.116]], a0: -0.4, a1: 0.4, y0: -0.375, y1: -0.36, thick: 0.01, zOff: 0.035, facets: 2, bevel: 0.002 }));
  sa('coxa_externa_L', 'thigh_L', 'main', shell({ R: [[0, 0.11], [0.7, 0.132], [1, 0.128]], a0: [[0, 0.9], [1, 0.92]], a1: [[0, 1.95], [1, 2.05]], y0: -0.44, y1: -0.06, thick: 0.033, facets: 3 }));
  sa('coxa_externa_friso_L', 'thigh_L', 'sec', shell({ R: [[0, 0.11], [0.7, 0.132], [1, 0.128]], a0: 1.12, a1: 1.42, y0: -0.41, y1: -0.11, thick: 0.01, zOff: 0.033, facets: 1, bevel: 0.003 }));
  sa('coxa_externa_friso2_L', 'thigh_L', 'sec', shell({ R: [[0, 0.11], [0.7, 0.132], [1, 0.128]], a0: 1.5, a1: 1.62, y0: -0.37, y1: -0.18, thick: 0.01, zOff: 0.033, facets: 1, bevel: 0.003 }));
  shellGlow('coxa_fenda', 'thigh_L', RT, -0.44, -0.33, -0.29, -0.1, 0.038);
  sa('coxa_interna_L', 'thigh_L', 'gray', shell({ R: [[0, 0.098], [1, 0.112]], a0: -2.05, a1: -0.92, y0: -0.45, y1: -0.13, thick: 0.026, facets: 3 }));
  sa('coxa_traseira_L', 'thigh_L', 'main', shell({ R: [[0, 0.104], [0.6, 0.126], [1, 0.12]], a0: 2.2, a1: 3.95, y0: -0.5, y1: -0.1, thick: 0.032, facets: 4 }));
  sa('coxa_traseira_friso_L', 'thigh_L', 'sec', shell({ R: [[0, 0.104], [0.6, 0.126], [1, 0.12]], a0: 2.9, a1: 3.25, y0: -0.16, y1: -0.11, thick: 0.009, zOff: 0.032, facets: 1, bevel: 0.003 }));
  const tb = s('coxa_bloco_L', 'thigh_L', 'graphite', box(0.03, 0.14, 0.08, 0.006), [0.15, -0.27, -0.02]);
  vent(tb, 'coxa_bloco_grade', 0.06, 0.11, 5, [0.016, 0, 0], [0, PI / 2, 0], false);
  K.piston('posterior_pistao_a_L', 'thigh_L', [0.038, -0.3, -0.105], 'shin_L', [0.032, -0.065, -0.09], 0.013);
  K.piston('posterior_pistao_b_L', 'thigh_L', [-0.038, -0.3, -0.105], 'shin_L', [-0.032, -0.065, -0.09], 0.013);
  K.piston('coxa_pistao_frontal_L', 'pelvis', [R.thigh_L.x - R.pelvis.x - 0.05, -0.05, 0.09], 'thigh_L', [-0.05, -0.22, 0.09], 0.01, { housing: 0.5, rod: 0.55 });

  // =========================== JOELHO + CANELA ===========================
  s('joelho_eixo_L', 'shin_L', 'joint', disc(0.062, 0.16, 0.01, 12, 'x'), [0, 0, 0]);
  s('joelho_tampa_ext_L', 'shin_L', 'gray', disc(0.056, 0.028, 0.007, 8, 'x'), [0.094, 0, 0]);
  s('joelho_tampa_int_L', 'shin_L', 'gray', disc(0.05, 0.024, 0.006, 8, 'x'), [-0.09, 0, 0]);
  s('joelho_parafuso_L', 'shin_L', 'chrome', disc(0.017, 0.01, 0.003, 6, 'x'), [0.111, 0, 0]);
  K.mid('joelheira', 'thigh_L', 'shin_L', 0.5, 'shin_L', (P) => {
    const k = P('joelheira_L', 'main', slab([[-0.06, 0.07], [0.06, 0.07], [0.068, 0.0], [0.04, -0.075], [-0.04, -0.075], [-0.068, 0.0]], 0.04, 0.011), [0, 0.005, 0.082], [0.05, 0, 0]);
    c(k, 'joelheira_moldura', 'sec', slab([[-0.045, 0.05], [0.045, 0.05], [0.05, 0.0], [0.03, -0.055], [-0.03, -0.055], [-0.05, 0.0]], 0.012, 0.004), [0, -0.003, 0.024]);
    c(k, 'joelheira_luz', 'emis', slab([[-0.018, 0.02], [0.018, 0.02], [0.02, 0], [0.012, -0.022], [-0.012, -0.022], [-0.02, 0]], 0.008, 0.002), [0, -0.003, 0.032], null, { shadow: false });
    bolts(k, 'joelheira_parafuso', [[-0.05, 0.055, 0.02], [0.05, 0.055, 0.02]]);
    P('joelheira_lateral_L', 'gray', slab([[-0.04, 0.04], [0.04, 0.04], [0.045, -0.04], [-0.04, -0.045]], 0.02, 0.005), [0.1, 0.0, 0.035], [0, PI / 2 - 0.5, 0]);
  });
  sa('joelho_trava_tras_L', 'shin_L', 'gray', shell({ R: 0.076, a0: 2.4, a1: 3.9, y0: -0.035, y1: 0.05, thick: 0.022, facets: 3 }));
  sa('canela_nucleo_L', 'shin_L', 'struct', blk([{ y: -0.02, w: 0.08, d: [0.085, 0.09] }, { y: -0.18, w: 0.086, d: [0.08, 0.105] }, { y: -0.4, w: 0.068, d: [0.072, 0.08] }, { y: -SL + 0.04, w: 0.058, d: [0.062, 0.064] }], { c: 0.35 }));
  const RS = [[0, 0.09], [0.6, 0.106], [1, 0.104]];
  sa('canela_frontal_sup_L', 'shin_L', 'main', shell({ R: [[0, 0.1], [1, 0.106]], a0: [[0, -0.62], [1, -0.52]], a1: [[0, 0.62], [1, 0.52]], y0: -0.28, y1: -0.08, thick: 0.037, facets: 3 }));
  sa('canela_frontal_sup_placa_L', 'shin_L', 'sec', shell({ R: [[0, 0.1], [1, 0.106]], a0: -0.3, a1: 0.3, y0: -0.14, y1: -0.1, thick: 0.01, zOff: 0.037, facets: 2, bevel: 0.003 }));
  sa('canela_frontal_inf_L', 'shin_L', 'main', shell({ R: [[0, 0.087], [1, 0.1]], a0: [[0, -0.5], [1, -0.6]], a1: [[0, 0.5], [1, 0.6]], y0: -SL + 0.12, y1: -0.295, thick: 0.036, facets: 3 }));
  shellGlow('canela_luz', 'shin_L', [[0, 0.087], [1, 0.1]], -0.09, 0.09, -0.45, -0.34, 0.036);
  sa('canela_lateral_ext_L', 'shin_L', 'sec', shell({ R: RS, a0: [[0, 0.68], [1, 0.62]], a1: [[0, 1.7], [1, 1.8]], y0: -SL + 0.14, y1: -0.11, thick: 0.032, facets: 3 }));
  sa('canela_lateral_int_L', 'shin_L', 'sec', shell({ R: RS, a0: [[0, -1.6], [1, -1.7]], a1: [[0, -0.66], [1, -0.6]], y0: -SL + 0.18, y1: -0.14, thick: 0.03, facets: 3 }));
  shellGlow('canela_lateral_luz', 'shin_L', RS, 1.12, 1.22, -0.36, -0.18, 0.032);
  const RC = [[0, 0.086], [0.55, 0.124], [1, 0.106]];
  sa('panturrilha_ext_L', 'shin_L', 'main', shell({ R: RC, a0: 1.85, a1: 3.12, y0: -SL + 0.19, y1: -0.035, thick: 0.036, facets: 3 }));
  sa('panturrilha_int_L', 'shin_L', 'main', shell({ R: RC, a0: 3.18, a1: 4.42, y0: -SL + 0.21, y1: -0.07, thick: 0.034, facets: 3 }));
  sa('panturrilha_friso_L', 'shin_L', 'sec', shell({ R: RC, a0: 2.2, a1: 2.55, y0: -SL + 0.23, y1: -0.1, thick: 0.01, zOff: 0.036, facets: 1, bevel: 0.003 }));
  const cv = s('panturrilha_grade_L', 'shin_L', 'dark', box(0.05, 0.09, 0.014, 0.003), [0.0, -0.24, -0.135], [0, PI, 0]);
  for (let i = 0; i < 4; i++) c(cv, 'panturrilha_grade_luz' + i, 'emis', box(0.04, 0.006, 0.006, 0.0015), [0, -0.03 + i * 0.02, 0.006], null, { shadow: false });
  K.piston('aquiles_pistao_a_L', 'shin_L', [0.034, -0.35, -0.08], 'foot_L', [0.032, 0.025, -0.075], 0.011);
  K.piston('aquiles_pistao_b_L', 'shin_L', [-0.034, -0.35, -0.08], 'foot_L', [-0.032, 0.025, -0.075], 0.011);
  sa('tornozelo_protecao_L', 'shin_L', 'main', shell({ R: 0.08, a0: -1.25, a1: 1.25, y0: -SL + 0.02, y1: -SL + 0.11, thick: 0.028, facets: 4 }));
  sa('tornozelo_protecao_tras_L', 'shin_L', 'gray', shell({ R: 0.075, a0: 1.45, a1: 4.85, y0: -SL + 0.03, y1: -SL + 0.1, thick: 0.022, facets: 5 }));

  // =========================== PÉ ===========================
  const g = -AY; // chão em coordenadas locais do pé
  s('tornozelo_eixo_L', 'foot_L', 'joint', disc(0.054, 0.145, 0.01, 12, 'x'), [0, 0, 0]);
  s('tornozelo_tampa_ext_L', 'foot_L', 'gray', disc(0.05, 0.024, 0.006, 8, 'x'), [0.08, 0, 0]);
  s('tornozelo_tampa_int_L', 'foot_L', 'gray', disc(0.045, 0.022, 0.006, 8, 'x'), [-0.078, 0, 0]);
  const heel = s('calcanhar_L', 'foot_L', 'main', blk([{ y: g + 0.04, w: 0.088, d: [0.075, 0.08] }, { y: g + 0.15, w: 0.08, d: [0.06, 0.065] }], { c: 0.3 }), [0, 0, -0.06]);
  s('calcanhar_friso_L', 'foot_L', 'sec', box(0.17, 0.022, 0.13, 0.005), [0, g + 0.135, -0.06]);
  s('calcanhar_espora_L', 'foot_L', 'gray', wedge(0.11, 0.075, 0.065, 0.045, 0.008), [0, g + 0.06, -0.145], [0.3, 0, 0]);
  const instep = s('peito_pe_L', 'foot_L', 'main', slab([[-0.08, 0.085], [0.08, 0.085], [0.07, -0.085], [-0.07, -0.085]], 0.036, 0.01), [0, g + 0.135, 0.085], [-1.0, 0, 0]);
  c(instep, 'peito_pe_vermelho', 'sec', slab([[-0.032, 0.04], [0.032, 0.04], [0.022, -0.04], [-0.022, -0.04]], 0.01, 0.003), [0, -0.02, 0.022]);
  c(instep, 'peito_pe_luz', 'emis', box(0.05, 0.006, 0.006, 0.0015), [0, 0.04, 0.02], null, { shadow: false });
  s('pe_entressola_L', 'foot_L', 'struct', box(0.176, 0.046, 0.33, 0.01), [0, g + 0.046, 0.03]);
  s('pe_sola_L', 'foot_L', 'rubber', box(0.18, 0.024, 0.34, 0.006), [0, g + 0.012, 0.03]);
  for (let i = 0; i < 5; i++) s(`pe_sola_cravo_${i}_L`, 'foot_L', 'rubber', box(0.16, 0.008, 0.024, 0.002), [0, g + 0.002, -0.1 + i * 0.05]);
  s('pe_friso_ext_L', 'foot_L', 'sec', box(0.01, 0.028, 0.28, 0.003), [0.089, g + 0.053, 0.03]);
  s('pe_friso_int_L', 'foot_L', 'sec', box(0.01, 0.028, 0.26, 0.003), [-0.089, g + 0.053, 0.03]);
  for (const z of [-0.07, 0.04, 0.13]) s(`pe_luz_${Math.round(z * 100)}_L`, 'foot_L', 'emis', box(0.006, 0.012, 0.045, 0.002), [0.091, g + 0.034, z], null, { shadow: false });
  s('pe_luz_tras_L', 'foot_L', 'emis', box(0.06, 0.012, 0.006, 0.002), [0, g + 0.045, -0.15], null, { shadow: false });
  s('pe_tornozelo_lateral_L', 'foot_L', 'gray', slab([[-0.05, 0.035], [0.05, 0.035], [0.06, -0.035], [-0.06, -0.035]], 0.02, 0.005), [0.085, g + 0.1, -0.02], [0, PI / 2, 0]);
  // biqueira (osso toe) em placas
  const tz = toe.z, ty = toe.y; // posição do osso toe relativa ao pé
  const tg = g - ty;           // chão em coordenadas locais do toe
  s('biqueira_L', 'toe_L', 'main', blk([{ y: tg + 0.02, w: 0.085, d: [0.12, 0.012] }, { y: tg + 0.085, w: 0.075, d: [0.09, 0.012] }], { c: 0.3 }), [0, 0, 0]);
  const tt = s('biqueira_topo_L', 'toe_L', 'main', slab([[-0.075, 0.045], [0.075, 0.045], [0.065, -0.045], [-0.065, -0.045]], 0.026, 0.008), [0, tg + 0.09, 0.04], [-1.15, 0, 0]);
  c(tt, 'biqueira_topo_vermelho', 'sec', rect(0.05, 0.05, 0.008, 0.002, 0.01), [0, 0, 0.016]);
  s('biqueira_friso_L', 'toe_L', 'sec', box(0.17, 0.014, 0.1, 0.004), [0, tg + 0.032, 0.055]);
  s('biqueira_sola_L', 'toe_L', 'rubber', box(0.176, 0.024, 0.125, 0.006), [0, tg + 0.012, 0.055]);
  s('biqueira_para_choque_L', 'toe_L', 'gray', box(0.13, 0.032, 0.022, 0.006), [0, tg + 0.042, 0.118]);
  s('biqueira_dobradica_L', 'toe_L', 'joint', disc(0.021, 0.16, 0.005, 8, 'x'), [0, 0, 0]);
  return { tz };
}
