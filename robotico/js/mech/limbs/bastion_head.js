// CABEÇA do Bastion (ref_bastion_v2): pequena e recolhida entre os ombros, elmo cinza claro em blocos,
// visor em fenda verde, máscara grafite com grade na boca e queixo largo. O colarinho em ferradura e o
// capuz verde atrás dela ficam no módulo do tronco. Segmento: cabeca (ossos neck e head).
import { blk, slab, rect, box, wedge, disc, stack } from './kit.js';

const PI = Math.PI;

export function buildBastionHead(K) {
  const { p, s, c, bolts } = K;
  p('pescoco_nucleo', 'neck', 'joint', stack([[0.06, 0.014], [0.07, 0.014], [0.058, 0.012], [0.07, 0.014]], 10), [0, 0.02, 0]);
  K.piston('pescoco_pistao_L', 'chest', [0.06, 0.44, 0.04], 'head', [0.05, 0.02, 0.03], 0.01, { housing: 0.55, rod: 0.55 });

  p('cranio_nucleo', 'head', 'struct', blk([
    { y: -0.03, w: 0.07, d: 0.07 }, { y: 0.03, w: 0.095, d: [0.1, 0.1] }, { y: 0.15, w: 0.1, d: [0.105, 0.1] }, { y: 0.21, w: 0.08, d: [0.08, 0.08] }], { c: 0.35 }), [0, 0, 0]);
  // elmo cinza: cúpula em blocos (topo, laterais, testa) — a fenda do visor fica entre testa e máscara
  p('elmo_topo', 'head', 'sec', blk([{ y: 0.0, w: 0.1, d: [0.11, 0.1] }, { y: 0.07, w: 0.095, d: [0.1, 0.095] }, { y: 0.1, w: 0.07, d: [0.075, 0.07] }], { c: 0.32, cap: 0.012 }), [0, 0.13, 0]);
  const testa = p('elmo_testa', 'head', 'sec', slab([[-0.09, 0.03], [0.09, 0.03], [0.095, -0.025], [-0.095, -0.025]], 0.04, 0.01), [0, 0.15, 0.1], [-0.15, 0, 0]);
  c(testa, 'elmo_testa_vinco', 'dark', rect(0.004, 0.035, 0.008, 0.001), [0, 0.0, 0.021]);
  s('elmo_lateral_L', 'head', 'sec', slab([[-0.08, 0.06], [0.07, 0.06], [0.08, -0.05], [-0.06, -0.07]], 0.03, 0.008), [0.1, 0.1, 0.0], [0, PI / 2, 0]);
  s('elmo_bochecha_L', 'head', 'graphite', box(0.03, 0.07, 0.08, 0.008), [0.085, 0.04, 0.05]);
  // visor: moldura escura + fenda verde emissiva
  p('visor_moldura', 'head', 'dark', box(0.15, 0.04, 0.03, 0.006), [0, 0.11, 0.105]);
  p('visor', 'head', 'emis', box(0.12, 0.02, 0.02, 0.004), [0, 0.11, 0.118], null, { shadow: false });
  // máscara grafite com grade na boca e queixo largo
  const msk = p('mascara', 'head', 'graphite', slab([[-0.08, 0.04], [0.08, 0.04], [0.07, -0.04], [0.04, -0.07], [-0.04, -0.07], [-0.07, -0.04]], 0.05, 0.012), [0, 0.04, 0.1], [0.1, 0, 0]);
  for (let i = 0; i < 4; i++) c(msk, `mascara_grade${i}`, 'struct', box(0.07, 0.008, 0.01, 0.002), [0, 0.02 - i * 0.016, 0.027]);
  p('queixo', 'head', 'struct', box(0.1, 0.035, 0.06, 0.01), [0, -0.02, 0.08]);
  p('nuca', 'head', 'graphite', blk([{ y: -0.02, w: 0.08, d: [0.02, 0.1] }, { y: 0.12, w: 0.085, d: [0.02, 0.1] }], { c: 0.3 }), [0, 0, -0.02]);
  bolts(testa, 'elmo_parafuso', [[-0.07, 0.0, 0.021], [0.07, 0.0, 0.021]]);
  return { eye: [0, 0.11, 0.12] };
}
