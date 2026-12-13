// TRONCO do Vanguard v2 (pelve, abdômen, tórax, mochila dorsal) — peças retas facetadas, autoradas em
// coordenadas locais de cada osso. Segmentos: pelve (pelvis), abdomen (spine1/2), torax (chest).
import { blk, slab, rect, shell, box, wedge, disc, ring, stack, lathe } from './kit.js';
import { Louvers } from '../mechanisms.js';
import { V3 } from '../../core/math.js';

const PI = Math.PI, AX = new V3(1, 0, 0);

export function buildTorso(K) {
  const { p, s, c, glow, bolt, bolts, vent, R } = K;
  const hipX = R.thigh_L.x, hipY = R.thigh_L.y - R.pelvis.y;

  // =========================== PELVE ===========================
  p('pelve_nucleo', 'pelvis', 'struct', blk([
    { y: -0.17, w: 0.09, d: 0.08 }, { y: -0.11, w: 0.18, d: [0.115, 0.11] }, { y: -0.02, w: 0.215, d: [0.13, 0.125] },
    { y: 0.06, w: 0.2, d: [0.125, 0.12] }, { y: 0.12, w: 0.165, d: [0.11, 0.105] }], { c: 0.35 }), [0, 0, 0]);
  // eixo transversal do quadril e esferas
  p('quadril_eixo', 'pelvis', 'joint', disc(0.05, hipX * 2 - 0.05, 0.008, 10, 'x'), [0, hipY, 0]);
  s('quadril_esfera_L', 'pelvis', 'joint', lathe([[0, -0.075], [0.045, -0.066], [0.074, -0.035], [0.08, 0], [0.074, 0.035], [0.045, 0.066], [0, 0.075]], 10, 'x'), [hipX - 0.02, hipY, 0]);
  s('quadril_suporte_L', 'pelvis', 'struct', blk([{ y: -0.09, w: 0.045, d: 0.07 }, { y: 0.03, w: 0.04, d: 0.075 }], { c: 0.3 }), [hipX - 0.085, 0.0, 0]);
  // cinto de placas facetadas
  p('cinto', 'pelvis', 'graphite', blk([{ y: 0.07, w: 0.21, d: [0.138, 0.128] }, { y: 0.09, w: 0.215, d: [0.142, 0.132] }, { y: 0.12, w: 0.2, d: [0.13, 0.12] }], { c: 0.42, cap: 0.004 }), [0, 0, 0]);
  const fivela = p('cinto_fivela', 'pelvis', 'gray', slab([[-0.06, 0.03], [0.06, 0.03], [0.075, 0], [0.06, -0.03], [-0.06, -0.03], [-0.075, 0]], 0.03, 0.006), [0, 0.095, 0.15]);
  glow(fivela, 'cinto_fivela_luz', 0.07, 0.01, [0, 0, 0.016]);
  bolts(fivela, 'cinto_fivela_parafuso', [[-0.05, 0.016, 0.016], [0.05, 0.016, 0.016], [-0.05, -0.016, 0.016], [0.05, -0.016, 0.016]], [PI / 2, 0, 0], 0.005);
  for (let i = 0; i < 3; i++) {
    const a = 0.5 + i * 0.32;
    s(`cinto_placa_${i}_L`, 'pelvis', i === 1 ? 'sec' : 'main', rect(0.06, 0.042, 0.016, 0.004, 0.008), [Math.sin(a) * 0.205, 0.095, Math.cos(a) * 0.14], [0, a, 0]);
  }
  s('cinto_trava_L', 'pelvis', 'gray', box(0.04, 0.05, 0.05, 0.006), [0.21, 0.095, -0.05]);
  p('cinto_trava_traseira', 'pelvis', 'gray', box(0.09, 0.05, 0.03, 0.006), [0, 0.095, -0.14]);
  // placa frontal em V (duas camadas) e virilha
  const cod = p('pelve_frontal', 'pelvis', 'main', slab([[-0.115, 0.06], [0.115, 0.06], [0.1, -0.02], [0.05, -0.17], [-0.05, -0.17], [-0.1, -0.02]], 0.04, 0.01), [0, -0.08, 0.13], [0.14, 0, 0]);
  c(cod, 'pelve_frontal_vermelho', 'sec', slab([[-0.055, 0.035], [0.055, 0.035], [0.03, -0.1], [-0.03, -0.1]], 0.014, 0.004), [0, -0.025, 0.024]);
  glow(cod, 'pelve_frontal_fenda', 0.08, 0.009, [0, 0.042, 0.022]);
  bolts(cod, 'pelve_frontal_parafuso', [[-0.09, 0.045, 0.021], [0.09, 0.045, 0.021]]);
  p('pelve_virilha', 'pelvis', 'struct', box(0.11, 0.08, 0.16, 0.012), [0, -0.15, -0.01]);
  p('pelve_virilha_junta', 'pelvis', 'joint', disc(0.032, 0.075, 0.008, 10, 'z'), [0, -0.16, 0.07]);
  p('pelve_traseira', 'pelvis', 'main', slab([[-0.12, 0.05], [0.12, 0.05], [0.1, -0.06], [-0.1, -0.06]], 0.032, 0.008), [0, 0.0, -0.135], [0.08, PI, 0]);
  // saias laterais (dobradiça acionada pela coxa)
  K.driven('saia', 'pelvis', [hipX + 0.06, 0.075, 0.005], 'thigh_L', AX, 0.55, -1.0, 0.3, (P) => {
    const t = P('saia_lateral_L', 'main', slab([[-0.11, 0.03], [0.1, 0.03], [0.115, -0.1], [0.06, -0.2], [-0.08, -0.2], [-0.115, -0.08]], 0.032, 0.009), [0.035, -0.09, 0], [0, PI / 2, 0]);
    t.rotation.x = -0.14;
    c(t, 'saia_lateral_camada_L', 'main', slab([[-0.08, 0.02], [0.08, 0.02], [0.07, -0.06], [-0.07, -0.06]], 0.014, 0.004), [0, -0.015, 0.022]);
    c(t, 'saia_lateral_friso_L', 'sec', slab([[-0.09, 0.012], [0.09, 0.012], [0.08, -0.012], [-0.08, -0.012]], 0.012, 0.003), [0, -0.14, 0.02]);
    c(t, 'saia_lateral_risca_L', 'sec', rect(0.018, 0.11, 0.01, 0.003), [0.045, -0.07, 0.02], [0, 0, 0.45]);
    glow(t, 'saia_lateral_luz_L', 0.008, 0.06, [-0.06, -0.08, 0.02], [0, 0, 0.1]);
    bolts(t, 'saia_parafuso_L', [[-0.08, 0.012, 0.018], [0.08, 0.012, 0.018]]);
    P('saia_dobradica_L', 'joint', disc(0.024, 0.13, 0.005, 10, 'z'), [0, 0, 0], [0, PI / 2, 0]);
  });
  // tassets frontais (dobradiça acionada pela coxa)
  K.driven('tasset', 'pelvis', [hipX * 0.55, -0.01, 0.135], 'thigh_L', AX, -0.75, -1.25, 0.2, (P) => {
    const t = P('tasset_L', 'main', slab([[-0.055, 0.01], [0.055, 0.01], [0.05, -0.12], [0.0, -0.15], [-0.045, -0.12]], 0.026, 0.007), [0.01, -0.07, 0.012], [-0.12, 0.18, 0]);
    c(t, 'tasset_vermelho_L', 'sec', slab([[-0.03, 0.0], [0.03, 0.0], [0.025, -0.07], [0, -0.09], [-0.025, -0.07]], 0.01, 0.003), [0, -0.025, 0.016]);
    P('tasset_dobradica_L', 'joint', disc(0.014, 0.1, 0.004, 8, 'x'), [0, 0, 0]);
  });
  K.driven('gluteo', 'pelvis', [hipX * 0.5, 0.045, -0.125], 'thigh_L', AX, -0.6, -0.25, 0.9, (P) => {
    const g = P('gluteo_placa_L', 'main', slab([[-0.075, 0.02], [0.075, 0.02], [0.08, -0.1], [0.04, -0.16], [-0.07, -0.14]], 0.032, 0.008), [0.01, -0.08, -0.012], [-0.15, PI, 0]);
    c(g, 'gluteo_friso_L', 'sec', rect(0.12, 0.022, 0.012, 0.003), [0, -0.07, 0.02]);
    c(g, 'gluteo_aleta_L', 'gray', rect(0.1, 0.012, 0.01, 0.002), [0, -0.035, 0.02]);
  });

  // =========================== ABDÔMEN ===========================
  // cintura: anéis empilhados facetados + coluna
  const cin = p('cintura_nucleo', 'spine1', 'joint', stack([[0.12, 0.012], [0.134, 0.016], [0.115, 0.01], [0.134, 0.016], [0.115, 0.01], [0.13, 0.016], [0.118, 0.01]], 10), [0, 0.045, -0.01]);
  cin.scale.set(1.08, 1, 0.85);
  p('cintura_coluna', 'spine1', 'struct', blk([{ y: -0.01, w: 0.15, d: 0.1 }, { y: 0.1, w: 0.14, d: 0.095 }], { c: 0.35 }), [0, 0, 0]);
  const abRows = [['spine1', 0.045, 0.098, 0.074], ['spine2', 0.0, 0.104, 0.08], ['spine2', 0.062, 0.112, 0.088]];
  abRows.forEach(([bone, y, z, wd], i) => {
    const pl = s(`abdomen_placa_${i}_L`, bone, 'graphite', slab([[-wd / 2, 0.026], [wd / 2, 0.026], [wd / 2 + 0.006, -0.02], [-wd / 2 + 0.004, -0.026]], 0.026, 0.006), [0.047 + i * 0.003, y, z], [0.05, 0.22, 0]);
    c(pl, `abdomen_placa_${i}_aresta_L`, 'gray', rect(wd * 0.8, 0.006, 0.008, 0.002), [0, -0.022, 0.014]);
  });
  p('abdomen_sulco', 'spine2', 'dark', box(0.014, 0.16, 0.024, 0.003), [0, 0.02, 0.11]);
  s('obliquo_L', 'spine1', 'main', slab([[-0.045, 0.04], [0.045, 0.04], [0.04, -0.035], [-0.035, -0.04]], 0.028, 0.008), [0.125, 0.048, 0.025], [0, 1.15, 0]);
  s('obliquo_luz_L', 'spine1', 'emis', box(0.008, 0.045, 0.008, 0.002), [0.094, 0.05, 0.086], [0, 0.65, 0], { shadow: false });
  p('abdomen_nucleo', 'spine2', 'struct', blk([{ y: -0.04, w: 0.15, d: [0.11, 0.105], z: -0.012 }, { y: 0.03, w: 0.17, d: [0.12, 0.11], z: -0.012 }, { y: 0.1, w: 0.2, d: [0.13, 0.12], z: -0.012 }], { c: 0.35 }), [0, 0, 0]);
  const cost = s('costela_lateral_L', 'spine2', 'main', slab([[-0.05, 0.055], [0.05, 0.05], [0.045, -0.05], [-0.04, -0.05]], 0.03, 0.008), [0.142, 0.04, 0.03], [0, 1.0, 0]);
  glow(cost, 'costela_luz_L', 0.008, 0.07, [-0.03, 0, 0.018]);
  for (const [bone, y, n] of [['spine1', 0.05, 1], ['spine2', 0.04, 2]]) {
    p(`coluna_seg${n}`, bone, 'struct', box(0.085, 0.055, 0.045, 0.008), [0, y, -0.125]);
    p(`coluna_seg${n}_crista`, bone, 'gray', wedge(0.03, 0.022, 0.06, 0.026, 0.005), [0, y, -0.15]);
  }
  K.piston('abdomen_pistao_L', 'pelvis', [0.135, 0.06, -0.035], 'chest', [0.145, 0.07, -0.03], 0.012);

  // =========================== TÓRAX ===========================
  p('torax_nucleo', 'chest', 'struct', blk([
    { y: -0.02, w: 0.2, d: [0.13, 0.12], z: -0.01 }, { y: 0.06, w: 0.27, d: [0.155, 0.14], z: -0.01 }, { y: 0.18, w: 0.305, d: [0.168, 0.15], z: -0.01 },
    { y: 0.28, w: 0.3, d: [0.162, 0.145], z: -0.01 }, { y: 0.36, w: 0.22, d: [0.13, 0.122], z: -0.012 }, { y: 0.41, w: 0.12, d: 0.09, z: -0.015 }], { c: 0.3 }), [0, 0, 0]);
  // moldura octogonal do núcleo frontal (soquete em 0, 0.19, ~0.18)
  const cy = 0.19, cz = 0.156;
  const coreFrame = p('nucleo_moldura', 'chest', 'gray', lathe([[0.072, 0], [0.114, 0], [0.122, 0.008], [0.122, 0.026], [0.111, 0.034], [0.078, 0.034], [0.072, 0.028]], 8, 'z', { phi0: PI / 8, crease: 0.3 }), [0, cy, cz]);
  p('nucleo_anel_interno', 'chest', 'joint', lathe([[0.064, 0], [0.076, 0], [0.076, 0.03], [0.068, 0.034], [0.064, 0.034]], 16, 'z'), [0, cy, cz]);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + PI / 8; bolt(coreFrame, 'nucleo_parafuso_' + i, [Math.cos(a) * 0.097, Math.sin(a) * 0.097, 0.034], [PI / 2, 0, 0]); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; p('nucleo_garra_' + i, 'chest', 'graphite', wedge(0.04, 0.026, 0.04, 0.03, 0.005), [Math.cos(a) * 0.136, cy + Math.sin(a) * 0.136, cz + 0.006], [0, 0, a - PI / 2]); }
  // esterno e placas centrais
  p('esterno_superior', 'chest', 'gray', wedge(0.14, 0.085, 0.065, 0.032, 0.007), [0, 0.31, 0.135], [-0.4, 0, 0]);
  const estInf = p('esterno_inferior', 'chest', 'main', slab([[-0.11, 0.045], [0.11, 0.045], [0.05, -0.05], [-0.05, -0.05]], 0.032, 0.009), [0, 0.07, 0.136], [0.18, 0, 0]);
  c(estInf, 'esterno_inferior_vermelho', 'sec', slab([[-0.045, 0.03], [0.045, 0.03], [0.02, -0.025], [-0.02, -0.025]], 0.01, 0.003), [0, 0.008, 0.02]);
  s('esterno_luz_L', 'chest', 'emis', box(0.05, 0.008, 0.008, 0.002), [0.068, 0.06, 0.16], [0.18, 0.25, -0.6], { shadow: false });
  // peitorais vermelhos em camadas
  const pec = s('peitoral_L', 'chest', 'sec', slab([[-0.085, 0.07], [0.09, 0.09], [0.13, 0.03], [0.12, -0.06], [0.02, -0.095], [-0.085, -0.05]], 0.042, 0.011), [0.2, 0.245, 0.142], [-0.12, 0.42, 0]);
  c(pec, 'peitoral_base', 'graphite', slab([[-0.09, 0.075], [0.1, 0.095], [0.14, 0.03], [0.13, -0.07], [0.02, -0.105], [-0.095, -0.055]], 0.02, 0.005), [0, 0, -0.022]);
  c(pec, 'peitoral_placa_branca', 'main', slab([[-0.02, 0.06], [0.08, 0.075], [0.11, 0.03], [0.1, 0.0], [-0.02, 0.02]], 0.014, 0.004), [0, 0, 0.026]);
  glow(pec, 'peitoral_fenda1', 0.08, 0.011, [0.0, -0.02, 0.024], [0, 0, 0.14]);
  glow(pec, 'peitoral_fenda2', 0.06, 0.011, [0.015, -0.045, 0.024], [0, 0, 0.14]);
  bolts(pec, 'peitoral_parafuso', [[0.09, 0.065, 0.034], [-0.06, 0.055, 0.024], [0.1, -0.04, 0.024]]);
  const sub = s('subpeitoral_L', 'chest', 'sec', slab([[-0.055, 0.035], [0.06, 0.035], [0.065, -0.02], [0.01, -0.04], [-0.05, -0.03]], 0.03, 0.008), [0.165, 0.11, 0.134], [0.18, 0.5, 0]);
  glow(sub, 'subpeitoral_fenda', 0.055, 0.009, [0.005, 0.0, 0.017], [0, 0, -0.25]);
  s('peito_deltoide_L', 'chest', 'main', slab([[-0.05, 0.05], [0.05, 0.05], [0.055, -0.045], [-0.045, -0.05]], 0.03, 0.009), [0.29, 0.3, 0.09], [-0.35, 0.95, 0]);
  s('colar_L', 'chest', 'main', slab([[-0.07, 0.028], [0.07, 0.028], [0.06, -0.028], [-0.055, -0.028]], 0.028, 0.008), [0.13, 0.35, 0.09], [-0.75, 0.3, 0]);
  const trap = s('trapezio_L', 'chest', 'sec', blk([{ y: -0.035, w: 0.07, d: 0.06 }, { y: 0.03, w: 0.06, d: 0.05 }], { c: 0.4 }), [0.17, 0.37, -0.02], [0, 0, -0.32]);
  c(trap, 'trapezio_friso', 'gray', box(0.11, 0.012, 0.03, 0.004), [0, -0.01, 0.055]);
  c(trap, 'trapezio_aleta', 'graphite', rect(0.09, 0.012, 0.05, 0.003), [0, 0.03, 0]);
  // flancos: lamelas sob o braço
  for (let i = 0; i < 5; i++) s(`flanco_lamela_${i}_L`, 'chest', 'gray', rect(0.12, 0.028, 0.014, 0.004, 0.006), [0.27, 0.04 + i * 0.036, -0.005], [-0.25, PI / 2, 0]);
  const fl = s('flanco_placa_L', 'chest', 'main', slab([[-0.07, 0.05], [0.07, 0.05], [0.06, -0.05], [-0.07, -0.04]], 0.03, 0.008), [0.27, 0.24, -0.005], [0, PI / 2, 0]);
  vent(fl, 'flanco_ventilacao_L', 0.06, 0.04, 3, [0, 0, 0.018], [0, 0, 0], true);
  // soquete do ombro
  const shX = R.upperArm_L.x - R.chest.x, shY = R.upperArm_L.y - R.chest.y;
  s('ombro_soquete_L', 'chest', 'struct', disc(0.095, 0.05, 0.012, 10, 'x'), [shX - 0.125, shY, 0]);
  s('ombro_soquete_anel_L', 'chest', 'joint', ring(0.1, 0.06, 0.016, 10, 'x'), [shX - 0.1, shY, 0]);
  const claX = R.clavicle_L.x - R.chest.x;
  s('clavicula_barra_L', 'clavicle_L', 'joint', disc(0.026, shX - 0.2, 0.006, 8, 'x'), [(shX - 0.02) / 2 - claX, 0, 0]);
  // ===== costas: mochila (reator dorsal), escápulas, lombar, aletas
  p('mochila_carcaca', 'chest', 'struct', blk([{ y: 0.02, w: 0.2, d: [0.02, 0.1], z: -0.16 }, { y: 0.32, w: 0.22, d: [0.02, 0.1], z: -0.16 }], { c: 0.3 }), [0, 0, 0]);
  p('reator_moldura', 'chest', 'gray', lathe([[0.122, 0], [0.16, 0], [0.168, 0.01], [0.168, 0.032], [0.155, 0.042], [0.126, 0.042], [0.122, 0.034]], 8, 'z', { phi0: PI / 8, crease: 0.3 }), [0, 0.21, -0.262], [0, PI, 0]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    p('reator_garra_' + i, 'chest', 'graphite', box(0.034, 0.026, 0.024, 0.004), [Math.sin(a) * 0.176, 0.21 + Math.cos(a) * 0.176, -0.29], [0, 0, -a]);
  }
  p('reator_luz_externa', 'chest', 'emis', lathe([[0.162, 0], [0.168, 0], [0.168, 0.004], [0.162, 0.004]], 32, 'z'), [0, 0.21, -0.305], [0, PI, 0], { shadow: false });
  s('mochila_lateral_L', 'chest', 'main', slab([[-0.08, 0.16], [0.06, 0.16], [0.08, 0.1], [0.08, -0.12], [0.04, -0.16], [-0.08, -0.16]], 0.03, 0.009), [0.205, 0.17, -0.225], [0, PI / 2 + 0.25, 0]);
  s('mochila_lateral_friso_L', 'chest', 'sec', rect(0.014, 0.22, 0.034, 0.003), [0.21, 0.17, -0.2], [0, PI / 2 + 0.25, 0]);
  for (let i = 0; i < 2; i++) {
    const ex = s(`mochila_escape_${i}_L`, 'chest', 'graphite', blk([{ y: -0.05, w: 0.03, d: 0.03 }, { y: 0.05, w: 0.034, d: 0.034 }], { c: 0.3 }), [0.13 + i * 0.045, 0.37, -0.25]);
    c(ex, `mochila_escape_${i}_bocal`, 'dark', disc(0.022, 0.02, 0.003, 8, 'y'), [0, 0.055, 0]);
    c(ex, `mochila_escape_${i}_brilho`, 'emis', disc(0.014, 0.006, 0.002, 8, 'y'), [0, 0.064, 0], null, { shadow: false });
  }
  const esc = s('escapula_L', 'chest', 'main', slab([[-0.06, 0.09], [0.06, 0.08], [0.065, -0.06], [0.0, -0.095], [-0.06, -0.07]], 0.034, 0.009), [0.24, 0.235, -0.145], [0.05, PI - 0.6, 0]);
  c(esc, 'escapula_friso', 'sec', rect(0.09, 0.03, 0.012, 0.003, 0.006), [0, 0.05, 0.02]);
  glow(esc, 'escapula_fenda', 0.008, 0.07, [0.035, -0.02, 0.02]);
  s('lombar_L', 'chest', 'main', slab([[-0.06, 0.04], [0.06, 0.04], [0.065, -0.04], [-0.055, -0.04]], 0.03, 0.009), [0.105, 0.035, -0.135], [0.1, PI - 0.35, 0]);
  s('lombar_vermelho_L', 'chest', 'sec', box(0.05, 0.02, 0.012, 0.004), [0.14, 0.07, -0.152], [0.1, PI - 0.35, 0]);
  const fins = [];
  for (let i = 0; i < 4; i++) { const f = p('aleta_dorsal_' + i, 'chest', 'gray', rect(0.08, 0.02, 0.006, 0.002), [0, 0.025 + i * 0.024, -0.165], [0, PI, 0]); f.userData.dir = 1; fins.push(f); }
  K.rig.louvers.push(new Louvers(fins, 'x', 0.9));
  p('aleta_dorsal_moldura', 'chest', 'dark', box(0.095, 0.11, 0.012, 0.003), [0, 0.06, -0.156]);
  p('pescoco_colar', 'chest', 'gray', blk([{ y: 0.375, w: 0.105, d: 0.085, z: -0.02 }, { y: 0.41, w: 0.09, d: 0.075, z: -0.02 }], { c: 0.4 }), [0, 0, 0]);
  return { core: [0, cy, cz + 0.014], backCore: [0, 0.21, -0.285] };
}
