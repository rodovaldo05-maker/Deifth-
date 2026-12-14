// CABEÇA do Razor (ref_razor_v2): elmo prata angular com crista central e janela amarela na testa,
// visor amarelo em V, máscara grafite com queixo pontudo, disco auricular cinza e aletas varridas para
// trás (duas por lado, friso amarelo). Segmento: cabeca (ossos neck e head).
import { blk, slab, rect, box, wedge, disc, ring, stack, lathe } from './kit.js';

const PI = Math.PI;

export function buildRazorHead(K) {
  const { p, s, c, glow, bolt, bolts } = K;
  // pescoço: anéis expostos + pistões + cabos (tubos visíveis na referência)
  p('pescoco_nucleo', 'neck', 'joint', stack([[0.046, 0.014], [0.054, 0.012], [0.044, 0.012], [0.054, 0.012], [0.044, 0.012], [0.05, 0.014]], 10), [0, 0.045, 0]);
  p('pescoco_coluna', 'neck', 'struct', box(0.04, 0.09, 0.045, 0.008), [0, 0.045, -0.035]);
  K.piston('pescoco_pistao_L', 'chest', [0.04, 0.35, 0.03], 'head', [0.034, 0.02, 0.025], 0.008, { housing: 0.55, rod: 0.55 });
  K.cable('pescoco_cabo_L', 'chest', [0.05, 0.35, -0.07], 'head', [0.04, 0.03, -0.07], 0.007, 6, 1.1);

  // crânio (volume interno)
  p('cranio_nucleo', 'head', 'struct', blk([
    { y: -0.03, w: 0.055, d: 0.055 }, { y: 0.02, w: 0.08, d: [0.095, 0.085] }, { y: 0.11, w: 0.092, d: [0.105, 0.1] },
    { y: 0.2, w: 0.088, d: [0.1, 0.098] }, { y: 0.255, w: 0.06, d: [0.07, 0.07] }], { c: 0.35 }), [0, 0, 0]);
  // crista central: lâmina prata em quilha com janela amarela (sensor de testa)
  const cr = p('elmo_crista', 'head', 'main', slab([[-0.035, -0.05], [0.035, -0.05], [0.045, 0.03], [0.0, 0.1], [-0.045, 0.03]], 0.05, 0.01), [0, 0.2, 0.082], [-0.45, 0, 0]);
  c(cr, 'elmo_crista_janela_moldura', 'dark', slab([[-0.02, 0.02], [0.02, 0.02], [0.016, -0.018], [-0.016, -0.018]], 0.008, 0.002), [0, 0.012, 0.026]);
  c(cr, 'elmo_crista_janela', 'emis', slab([[-0.014, 0.014], [0.014, 0.014], [0.011, -0.012], [-0.011, -0.012]], 0.008, 0.002), [0, 0.012, 0.03], null, { shadow: false });
  p('elmo_topo', 'head', 'main', slab([[-0.05, -0.07], [0.05, -0.07], [0.04, 0.07], [-0.04, 0.07]], 0.03, 0.008), [0, 0.272, -0.005], [-PI / 2 + 0.15, 0, 0]);
  p('elmo_crista_tras', 'head', 'main', slab([[-0.045, -0.05], [0.045, -0.05], [0.03, 0.05], [-0.03, 0.05]], 0.03, 0.008), [0, 0.235, -0.09], [-2.3, 0, 0]);
  // laterais do elmo em placas angulares + têmporas
  s('elmo_lateral_L', 'head', 'main', slab([[-0.11, 0.04], [0.07, 0.05], [0.115, 0.0], [0.095, -0.05], [-0.1, -0.045]], 0.028, 0.008), [0.072, 0.21, -0.005], [-0.9, PI / 2, 0], { order: 'YXZ' });
  s('elmo_tempora_L', 'head', 'main', slab([[-0.055, 0.04], [0.06, 0.03], [0.055, -0.04], [-0.05, -0.035]], 0.026, 0.007), [0.1, 0.16, 0.01], [-0.2, PI / 2, 0]);
  s('elmo_tempora_friso_L', 'head', 'graphite', rect(0.09, 0.01, 0.012, 0.003), [0.114, 0.135, 0.01], [-0.2, PI / 2, 0]);
  // sobrancelha em V sobre o visor
  s('elmo_sobrancelha_L', 'head', 'main', slab([[-0.05, 0.02], [0.05, 0.03], [0.05, -0.012], [-0.05, -0.02]], 0.026, 0.007), [0.045, 0.168, 0.105], [-0.25, 0.35, 0.3]);
  // máscara: placas laterais prata descendo até o queixo, centro grafite, queixo em ponta
  s('mascara_lateral_L', 'head', 'main', slab([[-0.03, 0.045], [0.03, 0.04], [0.025, -0.04], [-0.01, -0.06]], 0.024, 0.006), [0.058, 0.09, 0.09], [0.12, 0.6, -0.1]);
  p('rosto_placa', 'head', 'graphite', slab([[-0.055, 0.05], [0.055, 0.05], [0.045, -0.02], [0.0, -0.075], [-0.045, -0.02]], 0.026, 0.007), [0, 0.09, 0.1]);
  p('visor_moldura', 'head', 'dark', slab([[-0.07, 0.024], [0.0, 0.0], [0.07, 0.024], [0.068, 0.006], [0.0, -0.022], [-0.068, 0.006]], 0.014, 0.004), [0, 0.142, 0.108]);
  const vis = p('visor_v', 'head', 'visor', slab([[-0.062, 0.017], [0.0, -0.004], [0.062, 0.017], [0.06, 0.006], [0.0, -0.017], [-0.06, 0.006]], 0.012, 0.003), [0, 0.142, 0.114], null, { shadow: false });
  vis.userData.visor = true;
  p('mascara_nariz', 'head', 'gray', wedge(0.014, 0.03, 0.05, 0.014, 0.003), [0, 0.1, 0.122], [0.15, 0, 0]);
  s('mascara_grade_L', 'head', 'dark', rect(0.012, 0.03, 0.01, 0.002), [0.022, 0.07, 0.122], [0.1, 0.3, 0]);
  p('queixo', 'head', 'main', slab([[-0.035, 0.02], [0.035, 0.02], [0.0, -0.04]], 0.03, 0.007), [0, 0.03, 0.105], [0.2, 0, 0]);
  p('mandibula', 'head', 'struct', box(0.072, 0.04, 0.04, 0.008), [0, 0.04, 0.08]);
  s('cabeca_lateral_L', 'head', 'struct', slab([[-0.07, 0.05], [0.07, 0.045], [0.065, -0.05], [-0.065, -0.045]], 0.02, 0.006), [0.09, 0.11, -0.01], [0, PI / 2, 0]);
  // disco auricular (cinza, anel e centro), com suporte da aleta
  const ear = s('orelha_disco_L', 'head', 'gray', disc(0.046, 0.034, 0.008, 12, 'x'), [0.112, 0.13, -0.01]);
  c(ear, 'orelha_anel', 'joint', ring(0.04, 0.028, 0.008, 16, 'x'), [0.016, 0, 0]);
  c(ear, 'orelha_centro', 'main', disc(0.024, 0.014, 0.003, 12, 'x'), [0.018, 0, 0]);
  c(ear, 'orelha_ponto', 'emis', disc(0.007, 0.008, 0.002, 8, 'x'), [0.024, 0, 0], null, { shadow: false });
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; bolt(ear, 'orelha_parafuso_' + i, [0.018, Math.cos(a) * 0.034, Math.sin(a) * 0.034], [0, 0, -PI / 2], 0.0035); }
  // aletas varridas para trás e para cima (duas por lado), friso amarelo
  const fin = (name, pos, rot, len, h, mat = 'main') => {
    const f = s(name + '_L', 'head', mat, slab([[0, -h * 0.5], [len * 0.55, -h * 0.35], [len, 0.0], [len * 0.62, h * 0.32], [0, h * 0.5]], 0.018, 0.005), pos, rot);
    c(f, name + '_friso', 'sec', slab([[len * 0.12, -h * 0.08], [len * 0.7, -h * 0.02], [len * 0.72, h * 0.08], [len * 0.12, h * 0.12]], 0.006, 0.0015), [0, 0, 0.011]);
    return f;
  };
  fin('aleta_superior', [0.1, 0.2, -0.04], [0.0, 0.35, 1.2], 0.2, 0.05);
  fin('aleta_inferior', [0.12, 0.15, -0.06], [0.0, 0.55, 0.75], 0.15, 0.04);
  s('aleta_base_L', 'head', 'graphite', box(0.03, 0.06, 0.06, 0.006), [0.115, 0.17, -0.04], [0, 0, -0.38]);
  // nuca
  const nuca = p('nuca_placa', 'head', 'main', slab([[-0.075, 0.055], [0.075, 0.055], [0.07, -0.05], [-0.07, -0.05]], 0.026, 0.008), [0, 0.16, -0.098], [0.1, PI, 0]);
  K.vent(nuca, 'nuca_ventilacao', 0.065, 0.04, 3, [0, -0.005, 0.016]);
  p('nuca_protecao', 'head', 'struct', slab([[-0.055, 0.03], [0.055, 0.03], [0.045, -0.03], [-0.045, -0.03]], 0.02, 0.006), [0, 0.04, -0.09], [0.45, PI, 0]);
  return { eye: [0, 0.142, 0.125] };
}
