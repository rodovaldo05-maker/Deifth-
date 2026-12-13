// CABEÇA do Vanguard v2: elmo vermelho em placas retas, rosto grafite, visor laranja, discos auriculares,
// chifres facetados. Segmento: cabeca (ossos neck e head). Coordenadas locais do osso head.
import { blk, slab, rect, box, wedge, disc, ring, stack, lathe } from './kit.js';

const PI = Math.PI;

export function buildHead(K) {
  const { p, s, c, glow, bolt, bolts } = K;
  // pescoço: anéis + pistões + cabos
  p('pescoco_nucleo', 'neck', 'joint', stack([[0.052, 0.014], [0.06, 0.012], [0.048, 0.012], [0.06, 0.012], [0.048, 0.012], [0.056, 0.014]], 10), [0, 0.05, 0]);
  p('pescoco_coluna', 'neck', 'struct', box(0.045, 0.1, 0.05, 0.008), [0, 0.05, -0.04]);
  K.piston('pescoco_pistao_L', 'chest', [0.045, 0.37, 0.035], 'head', [0.038, 0.02, 0.03], 0.008, { housing: 0.55, rod: 0.55 });
  K.cable('pescoco_cabo_L', 'chest', [0.055, 0.37, -0.075], 'head', [0.042, 0.03, -0.08], 0.007, 6, 1.1);

  // crânio (volume) — faceado
  p('cranio_nucleo', 'head', 'struct', blk([
    { y: -0.03, w: 0.06, d: 0.06 }, { y: 0.02, w: 0.088, d: [0.1, 0.09] }, { y: 0.11, w: 0.102, d: [0.112, 0.11] },
    { y: 0.21, w: 0.098, d: [0.108, 0.105] }, { y: 0.27, w: 0.07, d: [0.08, 0.08] }], { c: 0.35 }), [0, 0, 0]);
  // elmo: crista central em 3 placas, laterais, têmporas, testa
  const crista = p('elmo_crista_frente', 'head', 'sec', slab([[-0.04, 0.0], [0.04, 0.0], [0.03, 0.09], [-0.03, 0.09]], 0.03, 0.008), [0, 0.225, 0.075], [-0.75, 0, 0]);
  c(crista, 'elmo_crista_frente_aresta', 'gray', rect(0.012, 0.085, 0.01, 0.003), [0, 0.045, 0.018]);
  const cristaT = p('elmo_crista_topo', 'head', 'sec', slab([[-0.042, -0.06], [0.042, -0.06], [0.036, 0.06], [-0.036, 0.06]], 0.03, 0.008), [0, 0.288, 0.0], [-PI / 2, 0, 0]);
  c(cristaT, 'elmo_crista_topo_aresta', 'gray', rect(0.012, 0.11, 0.01, 0.003), [0, 0, 0.018]);
  p('elmo_crista_tras', 'head', 'sec', slab([[-0.04, -0.05], [0.04, -0.05], [0.03, 0.05], [-0.03, 0.05]], 0.03, 0.008), [0, 0.245, -0.085], [-2.3, 0, 0]);
  s('elmo_lateral_L', 'head', 'sec', slab([[-0.11, 0.035], [0.08, 0.05], [0.12, 0.0], [0.1, -0.045], [-0.1, -0.04]], 0.028, 0.008), [0.075, 0.225, 0.0], [-0.95, PI / 2, 0], { order: 'YXZ' });
  s('elmo_tempora_L', 'head', 'sec', slab([[-0.06, 0.035], [0.065, 0.03], [0.06, -0.035], [-0.05, -0.03]], 0.026, 0.007), [0.108, 0.17, 0.0], [-0.25, PI / 2, 0]);
  s('elmo_tempora_friso_L', 'head', 'gray', rect(0.1, 0.01, 0.012, 0.003), [0.122, 0.145, 0.0], [-0.25, PI / 2, 0]);
  const testa = s('elmo_testa_L', 'head', 'sec', slab([[-0.05, 0.028], [0.05, 0.03], [0.045, -0.03], [-0.045, -0.025]], 0.028, 0.008), [0.045, 0.185, 0.108], [-0.3, 0.38, 0.38]);
  c(testa, 'elmo_testa_aresta', 'dark', box(0.08, 0.008, 0.012, 0.002), [0, -0.024, 0.012]);
  s('elmo_guarda_face_L', 'head', 'sec', slab([[-0.022, 0.045], [0.022, 0.045], [0.02, -0.04], [-0.016, -0.045]], 0.024, 0.006), [0.088, 0.11, 0.068], [0.05, 1.05, 0]);
  // rosto e visor
  p('rosto_placa', 'head', 'graphite', slab([[-0.068, 0.06], [0.068, 0.06], [0.06, -0.02], [0.035, -0.06], [-0.035, -0.06], [-0.06, -0.02]], 0.026, 0.007), [0, 0.095, 0.092]);
  p('visor_moldura', 'head', 'dark', slab([[-0.074, 0.022], [0.074, 0.022], [0.07, -0.018], [-0.07, -0.018]], 0.014, 0.004), [0, 0.148, 0.104]);
  p('visor_vidro', 'head', 'glass', slab([[-0.068, 0.016], [0.068, 0.016], [0.064, -0.014], [-0.064, -0.014]], 0.012, 0.003), [0, 0.148, 0.11]);
  s('visor_olho_L', 'head', 'visor', slab([[-0.03, 0.006], [0.032, 0.01], [0.03, -0.007], [-0.028, -0.008]], 0.01, 0.003), [0.034, 0.146, 0.12], [0, 0.32, 0.22], { shadow: false });
  s('bochecha_L', 'head', 'gray', slab([[-0.03, 0.038], [0.03, 0.032], [0.028, -0.036], [-0.022, -0.038]], 0.022, 0.006), [0.068, 0.095, 0.083], [0.1, 0.75, -0.18]);
  s('rosto_vinco_L', 'head', 'gray', slab([[-0.016, 0.03], [0.018, 0.03], [0.016, -0.03], [-0.012, -0.03]], 0.012, 0.004), [0.034, 0.08, 0.115], [0.05, 0.32, 0]);
  s('rosto_nariz_L', 'head', 'gray', box(0.012, 0.045, 0.012, 0.003), [0.009, 0.105, 0.12], [0.1, 0.2, 0]);
  s('mandibula_lateral_L', 'head', 'graphite', slab([[-0.035, 0.03], [0.035, 0.025], [0.03, -0.03], [-0.03, -0.028]], 0.018, 0.005), [0.073, 0.045, 0.042], [0.15, 1.15, 0]);
  p('mandibula', 'head', 'struct', box(0.078, 0.044, 0.042, 0.008), [0, 0.035, 0.09]);
  const boca = p('boca_grade', 'head', 'joint', box(0.054, 0.032, 0.012, 0.003), [0, 0.042, 0.116]);
  for (let i = 0; i < 4; i++) c(boca, 'boca_lamela_' + i, 'gray', box(0.05, 0.004, 0.006, 0.0015), [0, -0.012 + i * 0.008, 0.007]);
  p('queixo', 'head', 'gray', wedge(0.04, 0.078, 0.03, 0.036, 0.007), [0, 0.006, 0.086], [0.35, 0, 0]);
  s('cabeca_lateral_L', 'head', 'struct', slab([[-0.075, 0.055], [0.075, 0.05], [0.07, -0.055], [-0.07, -0.05]], 0.022, 0.006), [0.096, 0.11, -0.01], [0, PI / 2, 0]);
  s('cabeca_lateral_inf_L', 'head', 'gray', rect(0.1, 0.035, 0.014, 0.004, 0.008), [0.104, 0.065, -0.015], [0, PI / 2, 0]);
  // discos auriculares octogonais com anel luminoso
  const ear = s('orelha_disco_L', 'head', 'gray', disc(0.048, 0.034, 0.008, 8, 'x'), [0.122, 0.115, 0.0]);
  c(ear, 'orelha_anel', 'emis', ring(0.041, 0.031, 0.006, 16, 'x'), [0.016, 0, 0], null, { shadow: false });
  c(ear, 'orelha_centro', 'dark', disc(0.026, 0.012, 0.003, 8, 'x'), [0.017, 0, 0]);
  c(ear, 'orelha_ponto', 'emis', disc(0.01, 0.008, 0.002, 8, 'x'), [0.022, 0, 0], null, { shadow: false });
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; bolt(ear, 'orelha_parafuso_' + i, [0.018, Math.cos(a) * 0.036, Math.sin(a) * 0.036], [0, 0, -PI / 2], 0.004); }
  // chifres: lâmina facetada + nervura luminosa + base
  const horn = s('chifre_L', 'head', 'sec', slab([[0, -0.04], [0.11, -0.03], [0.2, -0.014], [0.29, 0.0], [0.2, 0.012], [0.1, 0.022], [0, 0.03]], 0.026, 0.007), [0.09, 0.19, -0.02], [0, 0.6, 0.8]);
  c(horn, 'chifre_luz', 'emis', slab([[0.03, -0.004], [0.1, -0.003], [0.12, 0.0], [0.1, 0.003], [0.03, 0.004]], 0.006, 0.0015), [0, 0, 0.015], null, { shadow: false });
  c(horn, 'chifre_nervura', 'gray', slab([[0.12, -0.004], [0.24, -0.002], [0.26, 0.0], [0.24, 0.002], [0.12, 0.004]], 0.006, 0.0015), [0, 0, 0.015]);
  c(horn, 'chifre_aresta', 'gray', slab([[0, 0.018], [0.12, 0.012], [0.12, 0.024], [0, 0.032]], 0.03, 0.003), [0, 0, 0]);
  s('chifre_base_L', 'head', 'gray', box(0.032, 0.052, 0.062, 0.006), [0.1, 0.185, -0.012], [0, 0, -0.38]);
  // nuca
  const nuca = p('nuca_placa', 'head', 'sec', slab([[-0.08, 0.06], [0.08, 0.06], [0.075, -0.05], [-0.075, -0.05]], 0.026, 0.008), [0, 0.165, -0.102], [0.1, PI, 0]);
  K.vent(nuca, 'nuca_ventilacao', 0.07, 0.04, 3, [0, -0.005, 0.016]);
  p('nuca_protecao', 'head', 'struct', slab([[-0.06, 0.03], [0.06, 0.03], [0.05, -0.03], [-0.05, -0.03]], 0.02, 0.006), [0, 0.042, -0.096], [0.45, PI, 0]);
  return { eye: [0, 0.148, 0.128] };
}
