// TRONCO do Razor (ref_razor_v2: armadura prata clara em placas angulares, frisos amarelos, armação
// grafite). Peito largo com duas lâmpadas amarelas horizontais e placa central com sensor; abdômen
// escuro em V com tubos hidráulicos expostos; cinto com fivela amarela; placa frontal alta e saias
// laterais grandes acionadas pelas coxas. Costas não aparecem na referência: mochila e aletas
// dorsais seguem a folha de vistas (frente/3-4/lado/costas). Coordenadas locais de cada osso.
import { blk, slab, rect, shell, box, wedge, disc, ring, stack, lathe } from './kit.js';
import * as THREE from 'three';
import * as G from '../../render/geo.js';
import { glowMaterial } from '../../render/materials.js';
import { Louvers, Thruster } from '../mechanisms.js';
import { V3 } from '../../core/math.js';

const PI = Math.PI, AX = new V3(1, 0, 0);

export function buildRazorTorso(K) {
  const { p, s, c, glow, bolts, vent, R } = K;
  const hipX = R.thigh_L.x, hipY = R.thigh_L.y - R.pelvis.y;

  // =========================== PELVE ===========================
  p('pelve_nucleo', 'pelvis', 'struct', blk([
    { y: -0.16, w: 0.08, d: 0.075 }, { y: -0.1, w: 0.17, d: [0.11, 0.1] }, { y: -0.02, w: 0.2, d: [0.12, 0.115] },
    { y: 0.07, w: 0.18, d: [0.115, 0.11] }, { y: 0.12, w: 0.15, d: [0.1, 0.095] }], { c: 0.35 }), [0, 0, 0]);
  p('quadril_eixo', 'pelvis', 'joint', disc(0.048, hipX * 2 - 0.05, 0.008, 10, 'x'), [0, hipY, 0]);
  s('quadril_esfera_L', 'pelvis', 'joint', lathe([[0, -0.07], [0.042, -0.062], [0.07, -0.033], [0.076, 0], [0.07, 0.033], [0.042, 0.062], [0, 0.07]], 10, 'x'), [hipX - 0.02, hipY, 0]);
  // cinto grafite + fivela amarela (bloco chanfrado)
  p('cinto', 'pelvis', 'graphite', blk([{ y: 0.06, w: 0.2, d: [0.13, 0.122] }, { y: 0.085, w: 0.205, d: [0.135, 0.126] }, { y: 0.115, w: 0.19, d: [0.124, 0.115] }], { c: 0.42, cap: 0.004 }), [0, 0, 0]);
  const fiv = p('cinto_fivela', 'pelvis', 'sec', slab([[-0.06, 0.04], [0.06, 0.04], [0.07, 0.0], [0.055, -0.035], [-0.055, -0.035], [-0.07, 0.0]], 0.036, 0.009), [0, 0.07, 0.145], [0.1, 0, 0]);
  c(fiv, 'cinto_fivela_risco_a', 'dark', rect(0.004, 0.03, 0.01, 0.001), [-0.03, 0.006, 0.018]);
  c(fiv, 'cinto_fivela_risco_b', 'dark', rect(0.004, 0.03, 0.01, 0.001), [0.03, 0.006, 0.018]);
  // placa frontal alta (prata) que desce entre as coxas, com bloco escuro na ponta
  const cod = p('pelve_frontal', 'pelvis', 'main', slab([[-0.07, 0.03], [0.07, 0.03], [0.08, -0.05], [0.07, -0.2], [0.0, -0.235], [-0.07, -0.2], [-0.08, -0.05]], 0.04, 0.01), [0, -0.02, 0.15], [0.1, 0, 0]);
  c(cod, 'pelve_frontal_bloco', 'graphite', slab([[-0.04, 0.03], [0.04, 0.03], [0.03, -0.035], [-0.03, -0.035]], 0.02, 0.005), [0, -0.17, 0.024]);
  c(cod, 'pelve_frontal_friso', 'dark', rect(0.1, 0.006, 0.01, 0.002), [0, -0.05, 0.022]);
  bolts(cod, 'pelve_frontal_parafuso', [[-0.05, 0.01, 0.021], [0.05, 0.01, 0.021]]);
  // placas grafite junto à fivela (escalonadas)
  s('pelve_bloco_L', 'pelvis', 'graphite', slab([[-0.05, 0.035], [0.05, 0.035], [0.055, -0.03], [-0.045, -0.04]], 0.032, 0.008), [0.12, 0.06, 0.13], [0.05, 0.55, 0]);
  p('pelve_virilha', 'pelvis', 'struct', box(0.1, 0.08, 0.15, 0.012), [0, -0.15, -0.01]);
  p('pelve_traseira', 'pelvis', 'main', slab([[-0.12, 0.05], [0.12, 0.05], [0.1, -0.07], [-0.1, -0.07]], 0.032, 0.008), [0, 0.0, -0.13], [0.1, PI, 0]);
  // saias laterais grandes: placa prata em camadas, frisos amarelos (dobradiça acionada pela coxa)
  K.driven('saia', 'pelvis', [hipX + 0.07, 0.08, 0.01], 'thigh_L', AX, 0.55, -1.0, 0.3, (P) => {
    const t = P('saia_lateral_L', 'main', slab([[-0.12, 0.03], [0.11, 0.03], [0.13, -0.08], [0.1, -0.27], [0.03, -0.31], [-0.06, -0.27], [-0.13, -0.1]], 0.034, 0.01), [0.04, -0.12, 0], [0, PI / 2, 0]);
    t.rotation.x = -0.18;
    c(t, 'saia_lateral_camada_L', 'main', slab([[-0.09, 0.02], [0.08, 0.02], [0.09, -0.12], [0.03, -0.17], [-0.07, -0.12]], 0.016, 0.005), [0, -0.05, 0.024]);
    c(t, 'saia_lateral_friso_L', 'sec', slab([[-0.012, 0.06], [0.012, 0.06], [0.03, -0.06], [0.006, -0.06]], 0.012, 0.003), [-0.05, -0.12, 0.034]);
    c(t, 'saia_lateral_friso2_L', 'sec', rect(0.06, 0.012, 0.01, 0.003), [0.04, -0.235, 0.022], [0, 0, -0.5]);
    bolts(t, 'saia_parafuso_L', [[-0.09, 0.012, 0.02], [0.08, 0.012, 0.02]]);
    P('saia_dobradica_L', 'joint', disc(0.024, 0.13, 0.005, 10, 'z'), [0, 0, 0], [0, PI / 2, 0]);
  });
  // placas frontais das coxas (tassets) com moldura amarela
  K.driven('tasset', 'pelvis', [hipX * 0.62, 0.02, 0.13], 'thigh_L', AX, -0.75, -1.25, 0.2, (P) => {
    const t = P('tasset_L', 'main', slab([[-0.065, 0.02], [0.06, 0.02], [0.075, -0.1], [0.05, -0.22], [-0.02, -0.25], [-0.07, -0.18]], 0.03, 0.008), [0.015, -0.1, 0.014], [-0.1, 0.2, 0]);
    c(t, 'tasset_moldura_L', 'sec', slab([[-0.012, 0.035], [0.02, 0.035], [0.028, -0.03], [-0.004, -0.035]], 0.012, 0.003), [0.03, -0.12, 0.02], [0, 0, -0.2]);
    c(t, 'tasset_janela_L', 'dark', rect(0.008, 0.045, 0.01, 0.002), [0.03, -0.12, 0.026], [0, 0, -0.2]);
    for (let i = 0; i < 3; i++) c(t, `tasset_risco${i}_L`, 'dark', rect(0.012, 0.004, 0.008, 0.001), [-0.03 + i * 0.012, -0.03 - i * 0.04, 0.017]);
    P('tasset_dobradica_L', 'joint', disc(0.014, 0.1, 0.004, 8, 'x'), [0, 0, 0]);
  });
  K.driven('gluteo', 'pelvis', [hipX * 0.5, 0.045, -0.12], 'thigh_L', AX, -0.6, -0.25, 0.9, (P) => {
    const g = P('gluteo_placa_L', 'main', slab([[-0.085, 0.02], [0.085, 0.02], [0.095, -0.16], [0.05, -0.26], [-0.08, -0.22]], 0.03, 0.008), [0.015, -0.12, -0.02], [-0.15, PI, 0]);
    c(g, 'gluteo_fenda_L', 'sec', rect(0.014, 0.06, 0.012, 0.003), [-0.04, -0.16, 0.018], [0, 0, 0.3]);
    c(g, 'gluteo_friso_L', 'sec', rect(0.1, 0.018, 0.012, 0.003), [0, -0.07, 0.02]);
  });

  // =========================== ABDÔMEN (escuro, em V, tubos expostos) ===========================
  const cin = p('cintura_nucleo', 'spine1', 'joint', stack([[0.11, 0.012], [0.124, 0.016], [0.106, 0.01], [0.124, 0.016], [0.106, 0.01], [0.12, 0.016]], 10), [0, 0.04, -0.01]);
  cin.scale.set(1.05, 1, 0.85);
  p('cintura_coluna', 'spine1', 'struct', blk([{ y: -0.01, w: 0.13, d: 0.095 }, { y: 0.09, w: 0.13, d: 0.09 }], { c: 0.35 }), [0, 0, 0]);
  p('abdomen_nucleo', 'spine2', 'struct', blk([{ y: -0.05, w: 0.14, d: [0.1, 0.1], z: -0.012 }, { y: 0.04, w: 0.16, d: [0.11, 0.105], z: -0.012 }, { y: 0.1, w: 0.2, d: [0.125, 0.115], z: -0.012 }], { c: 0.35 }), [0, 0, 0]);
  // placas em V (graphite) — três fileiras, cada uma mais larga em cima
  const vRow = (bone, i, y, z, w, h) => {
    const pl = p(`abdomen_v_${i}`, bone, 'graphite', slab([[-w, h / 2], [w, h / 2], [w * 0.45, -h / 2], [-w * 0.45, -h / 2]], 0.028, 0.007), [0, y, z], [0.08, 0, 0]);
    c(pl, `abdomen_v_${i}_aresta`, 'gray', rect(w * 1.4, 0.006, 0.008, 0.002), [0, h / 2 - 0.008, 0.015]);
    return pl;
  };
  vRow('spine1', 0, 0.035, 0.1, 0.055, 0.05);
  vRow('spine2', 1, -0.01, 0.106, 0.068, 0.055);
  vRow('spine2', 2, 0.055, 0.114, 0.085, 0.06);
  s('abdomen_lateral_L', 'spine2', 'graphite', slab([[-0.04, 0.05], [0.04, 0.05], [0.045, -0.045], [-0.035, -0.05]], 0.026, 0.007), [0.12, 0.02, 0.04], [0, 0.95, 0]);
  s('obliquo_amarelo_L', 'spine2', 'sec', slab([[-0.03, 0.025], [0.03, 0.025], [0.028, -0.02], [-0.02, -0.025]], 0.02, 0.005), [0.13, 0.085, 0.075], [-0.1, 0.7, 0]);
  for (const [bone, y, n] of [['spine1', 0.05, 1], ['spine2', 0.04, 2]]) {
    p(`coluna_seg${n}`, bone, 'struct', box(0.08, 0.05, 0.045, 0.008), [0, y, -0.12]);
    p(`coluna_seg${n}_crista`, bone, 'gray', wedge(0.03, 0.022, 0.055, 0.026, 0.005), [0, y, -0.145]);
  }
  // tubos hidráulicos expostos do peito ao quadril (frente) + mangueira lateral
  K.piston('abdomen_tubo_L', 'pelvis', [0.075, 0.12, 0.09], 'chest', [0.085, 0.04, 0.11], 0.014, { housing: 0.5, rod: 0.6 });
  K.piston('abdomen_pistao_L', 'pelvis', [0.13, 0.07, -0.03], 'chest', [0.14, 0.06, -0.03], 0.012);
  K.cable('abdomen_mangueira_L', 'pelvis', [0.1, 0.13, 0.07], 'chest', [0.13, 0.06, 0.08], 0.008, 7, 1.18);

  // =========================== TÓRAX ===========================
  p('torax_nucleo', 'chest', 'struct', blk([
    { y: -0.02, w: 0.19, d: [0.12, 0.115], z: -0.01 }, { y: 0.07, w: 0.27, d: [0.15, 0.135], z: -0.01 }, { y: 0.18, w: 0.31, d: [0.165, 0.145], z: -0.01 },
    { y: 0.27, w: 0.3, d: [0.16, 0.14], z: -0.01 }, { y: 0.34, w: 0.22, d: [0.13, 0.12], z: -0.012 }, { y: 0.38, w: 0.12, d: 0.09, z: -0.015 }], { c: 0.3 }), [0, 0, 0]);
  // peitorais prata em blocos angulares, cada um com lâmpada amarela horizontal (moldura amarela)
  const pec = s('peitoral_L', 'chest', 'main', slab([[-0.1, 0.075], [0.08, 0.09], [0.15, 0.05], [0.16, -0.03], [0.12, -0.075], [-0.03, -0.085], [-0.1, -0.05]], 0.05, 0.012), [0.16, 0.215, 0.13], [-0.08, 0.3, 0]);
  c(pec, 'peitoral_base', 'graphite', slab([[-0.105, 0.08], [0.085, 0.095], [0.16, 0.05], [0.17, -0.035], [0.125, -0.085], [-0.035, -0.095], [-0.105, -0.055]], 0.02, 0.005), [0, 0, -0.026]);
  const lampF = c(pec, 'peitoral_lampada_moldura', 'sec', slab([[-0.085, 0.035], [0.07, 0.04], [0.095, 0.0], [0.07, -0.04], [-0.085, -0.035], [-0.1, 0.0]], 0.02, 0.005), [0.0, -0.028, 0.03]);
  c(lampF, 'peitoral_lampada', 'emis', slab([[-0.07, 0.022], [0.06, 0.026], [0.08, 0.0], [0.06, -0.026], [-0.07, -0.022], [-0.082, 0.0]], 0.01, 0.003), [0, 0, 0.008], null, { shadow: false });
  c(lampF, 'peitoral_lampada_barra', 'sec', rect(0.12, 0.008, 0.012, 0.002), [0.0, 0.0, 0.012]);
  c(pec, 'peitoral_topo', 'main', slab([[-0.08, 0.02], [0.07, 0.025], [0.11, 0.0], [-0.08, -0.015]], 0.02, 0.005), [0.0, 0.07, 0.016], [-0.6, 0, 0]);
  bolts(pec, 'peitoral_parafuso', [[0.13, 0.03, 0.026], [-0.08, 0.06, 0.026]]);
  // a referência mostra o peito quase todo em prata: peitorais maiores + placas superiores e inferiores
  for (const m of [pec, pec.userData.twin]) m.scale.set(1.28, 1.3, 1.1);
  const psup = s('peito_superior_L', 'chest', 'main', slab([[-0.11, 0.05], [0.1, 0.05], [0.13, -0.01], [0.11, -0.05], [-0.12, -0.05]], 0.034, 0.009), [0.15, 0.335, 0.1], [-0.75, 0.22, 0]);
  c(psup, 'peito_superior_friso', 'graphite', rect(0.16, 0.008, 0.01, 0.002), [0, -0.02, 0.018]);
  const pinf = s('peito_inferior_L', 'chest', 'main', slab([[-0.07, 0.045], [0.11, 0.045], [0.1, -0.02], [0.02, -0.065], [-0.06, -0.05]], 0.036, 0.009), [0.14, 0.085, 0.13], [0.2, 0.42, 0.12]);
  c(pinf, 'peito_inferior_janela', 'dark', rect(0.028, 0.016, 0.01, 0.002), [0.05, 0.0, 0.019]);
  // esterno: placa prata central larga + placa inferior com sensor amarelo ("rosto" do peito)
  const est = p('esterno', 'chest', 'main', slab([[-0.075, 0.075], [0.075, 0.075], [0.085, 0.0], [0.055, -0.07], [-0.055, -0.07], [-0.085, 0.0]], 0.05, 0.012), [0, 0.24, 0.165], [-0.1, 0, 0]);
  c(est, 'esterno_vinco', 'dark', rect(0.004, 0.11, 0.01, 0.001), [0, 0.0, 0.026]);
  const sens = p('esterno_sensor', 'chest', 'main', slab([[-0.06, 0.04], [0.06, 0.04], [0.065, -0.015], [0.03, -0.06], [-0.03, -0.06], [-0.065, -0.015]], 0.04, 0.01), [0, 0.12, 0.16], [0.12, 0, 0]);
  c(sens, 'esterno_sensor_olho', 'emis', slab([[-0.012, 0.01], [0.012, 0.01], [0.008, -0.012], [-0.008, -0.012]], 0.008, 0.002), [0, 0.012, 0.022], null, { shadow: false });
  c(sens, 'esterno_sensor_moldura', 'dark', slab([[-0.022, 0.018], [0.022, 0.018], [0.016, -0.02], [-0.016, -0.02]], 0.006, 0.0015), [0, 0.012, 0.02]);
  s('esterno_aba_amarela_L', 'chest', 'sec', slab([[-0.025, 0.025], [0.025, 0.02], [0.02, -0.025], [-0.02, -0.02]], 0.022, 0.006), [0.085, 0.07, 0.14], [0.2, 0.6, 0.3]);
  // flancos (sob os braços): placas prata com janela e grade
  const fl = s('flanco_placa_L', 'chest', 'main', slab([[-0.1, 0.08], [0.1, 0.08], [0.09, -0.08], [-0.095, -0.07]], 0.03, 0.008), [0.27, 0.13, 0.02], [0, PI / 2 - 0.25, 0]);
  c(fl, 'flanco_janela', 'dark', rect(0.03, 0.025, 0.01, 0.002), [0.02, 0.0, 0.016]);
  for (let i = 0; i < 4; i++) s(`flanco_lamela_${i}_L`, 'chest', 'gray', rect(0.11, 0.024, 0.014, 0.004, 0.006), [0.25, 0.0 + i * 0.03, -0.06], [-0.25, PI / 2, 0]);
  // colarinho: blocos prata com grade (topo do peito) e abas amarelas inclinadas junto ao pescoço
  const col = s('colar_bloco_L', 'chest', 'main', blk([{ y: -0.03, w: 0.06, d: 0.055 }, { y: 0.04, w: 0.05, d: 0.045 }], { c: 0.35 }), [0.17, 0.34, 0.04]);
  vent(col, 'colar_grade_L', 0.05, 0.035, 4, [0, 0.0, 0.05], [-0.2, 0, 0]);
  s('colar_aba_amarela_L', 'chest', 'sec', slab([[-0.02, 0.06], [0.02, 0.06], [0.025, -0.06], [-0.018, -0.055]], 0.02, 0.005), [0.095, 0.37, 0.06], [-0.35, 0.25, -0.35]);
  s('trapezio_L', 'chest', 'graphite', blk([{ y: -0.03, w: 0.07, d: 0.06 }, { y: 0.03, w: 0.06, d: 0.05 }], { c: 0.4 }), [0.2, 0.33, -0.03], [0, 0, -0.3]);
  // soquete do ombro (o ombro em si fica no módulo do braço)
  const shX = R.upperArm_L.x - R.chest.x, shY = R.upperArm_L.y - R.chest.y;
  s('ombro_soquete_L', 'chest', 'struct', disc(0.092, 0.05, 0.012, 10, 'x'), [shX - 0.12, shY, 0]);
  s('ombro_soquete_anel_L', 'chest', 'joint', ring(0.1, 0.06, 0.016, 10, 'x'), [shX - 0.095, shY, 0]);
  const claX = R.clavicle_L.x - R.chest.x;
  s('clavicula_barra_L', 'clavicle_L', 'joint', disc(0.026, shX - 0.2, 0.006, 8, 'x'), [(shX - 0.02) / 2 - claX, 0, 0]);
  // ===== costas (folha de vistas do usuário: frente / 3-4 / lado / costas) =====
  // mochila: bloco central prata alto (fenda escura embaixo, aba amarela em cima), caixas laterais com
  // sensores e dois propulsores redondos apontados para trás/baixo; duas aletas dorsais grandes em V
  // (moldura grafite, face prata, grade escura) que sobem atrás da cabeça; na vista lateral a asa longa
  // da ombreira segue para trás e para cima.
  p('mochila_carcaca', 'chest', 'struct', blk([{ y: 0.03, w: 0.2, d: [0.02, 0.09], z: -0.15 }, { y: 0.33, w: 0.22, d: [0.02, 0.09], z: -0.15 }], { c: 0.3 }), [0, 0, 0]);
  const mc = p('mochila_central', 'chest', 'main', blk([
    { y: 0.0, w: 0.075, d: [0.04, 0.05], z: -0.22 }, { y: 0.06, w: 0.09, d: [0.05, 0.075], z: -0.22 },
    { y: 0.3, w: 0.095, d: [0.05, 0.08], z: -0.22 }, { y: 0.37, w: 0.075, d: [0.04, 0.06], z: -0.22 }], { c: 0.32, cap: 0.01 }), [0, 0, 0]);
  vent(mc, 'mochila_fenda', 0.07, 0.06, 4, [0, -0.11, -0.083], [0, PI, 0]);
  c(mc, 'mochila_aba_amarela', 'sec', rect(0.05, 0.02, 0.012, 0.003, 0.005), [0, 0.15, -0.082], [0, PI, 0]);
  c(mc, 'mochila_vinco', 'dark', rect(0.004, 0.1, 0.008, 0.001), [0, 0.06, -0.082], [0, PI, 0]);
  c(mc, 'mochila_vinco_h', 'dark', rect(0.1, 0.004, 0.008, 0.001), [0, 0.0, -0.082], [0, PI, 0]);
  const ml = s('mochila_lateral_L', 'chest', 'graphite', blk([{ y: 0.08, w: 0.05, d: [0.05, 0.06], z: -0.2 }, { y: 0.32, w: 0.055, d: [0.05, 0.065], z: -0.2 }], { c: 0.3 }), [0.14, 0, 0]);
  c(ml, 'mochila_lateral_placa', 'main', rect(0.075, 0.11, 0.016, 0.004, 0.01), [0, 0.06, -0.068], [0, PI, 0]);
  c(ml, 'mochila_sensor', 'dark', rect(0.026, 0.03, 0.01, 0.002), [0, 0.08, -0.078], [0, PI, 0]);
  c(ml, 'mochila_sensor_lente', 'gray', rect(0.012, 0.012, 0.012, 0.002), [0, 0.08, -0.082], [0, PI, 0]);
  // propulsores: tubeira + anel + chama (acendem no dash/salto como os do kit genérico)
  for (const sd of [1, -1]) {
    const piv = K.rig.pivotAt('chest', new V3(R.chest.x + 0.13 * sd, R.chest.y + 0.06, R.chest.z - 0.25));
    const aim = new THREE.Object3D(); aim.rotation.x = 1.05; piv.add(aim);
    const mats = K.rig.mats;
    aim.add(new THREE.Mesh(G.place(G.cyl(0.05, 0.062, 0.09, 12, true), [0, -0.045, 0]), mats.graphite));
    aim.add(new THREE.Mesh(G.place(G.cyl(0.066, 0.066, 0.022, 12), [0, -0.012, 0]), mats.chrome));
    aim.add(new THREE.Mesh(G.place(G.cyl(0.058, 0.058, 0.016, 12), [0, -0.075, 0]), mats.joint));
    aim.add(new THREE.Mesh(G.place(G.cyl(0.042, 0.042, 0.01, 12), [0, -0.02, 0]), mats.emis));
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.55, 12, 1, true).rotateX(PI).translate(0, -0.3, 0), glowMaterial(K.rig.ch.colors.accent, 0.8));
    flame.position.y = -0.06; aim.add(flame);
    aim.traverse((o) => { if (o.isMesh && o !== flame) K.rig.parts.push({ name: 'propulsor_' + (sd > 0 ? 'L' : 'R'), bone: 'chest', group: 'torso', seg: 'torax', mesh: o, mat: 'graphite' }); });
    K.rig.thrusters.push(new Thruster(aim, flame));
  }
  s('escapula_L', 'chest', 'main', slab([[-0.06, 0.08], [0.06, 0.075], [0.065, -0.06], [0.0, -0.09], [-0.06, -0.07]], 0.032, 0.009), [0.22, 0.22, -0.14], [0.05, PI - 0.6, 0]);
  // aletas dorsais grandes em V (sobem para fora e para trás)
  const fin = s('aleta_dorsal_L', 'chest', 'graphite', slab([[-0.06, 0], [0.06, 0], [0.075, 0.3], [0.035, 0.4], [-0.04, 0.38], [-0.065, 0.3]], 0.04, 0.01), [0.1, 0.3, -0.21], [-0.32, 0, -0.36]);
  c(fin, 'aleta_dorsal_face', 'main', slab([[-0.045, 0.02], [0.045, 0.02], [0.058, 0.28], [0.03, 0.37], [-0.03, 0.355], [-0.05, 0.28]], 0.012, 0.003), [0, 0, -0.022], [0, PI, 0]);
  vent(fin, 'aleta_dorsal_grade', 0.05, 0.1, 5, [0, 0.2, -0.03], [0, PI, 0]);
  c(fin, 'aleta_dorsal_grade2', 'dark', rect(0.05, 0.06, 0.01, 0.002), [0, 0.07, -0.03], [0, PI, 0]);
  c(fin, 'aleta_dorsal_ponta', 'sec', slab([[-0.03, 0.36], [0.03, 0.375], [0.035, 0.4], [-0.035, 0.385]], 0.042, 0.004), [0, 0, 0]);
  s('aleta_dorsal_base_L', 'chest', 'graphite', box(0.07, 0.07, 0.07, 0.01), [0.1, 0.31, -0.2], [0, 0, -0.36]);
  // pelve traseira: aba amarela central (vista de costas)
  p('pelve_traseira_amarela', 'pelvis', 'sec', slab([[-0.04, 0.03], [0.04, 0.03], [0.045, -0.02], [0.0, -0.04], [-0.045, -0.02]], 0.03, 0.008), [0, 0.0, -0.155], [0.1, PI, 0]);
  const fins = [];
  for (let i = 0; i < 4; i++) { const f = p('lombar_aleta_' + i, 'chest', 'gray', rect(0.08, 0.02, 0.006, 0.002), [0, 0.02 + i * 0.024, -0.16], [0, PI, 0]); f.userData.dir = 1; fins.push(f); }
  K.rig.louvers.push(new Louvers(fins, 'x', 0.9));
  p('pescoco_colar', 'chest', 'gray', blk([{ y: 0.35, w: 0.1, d: 0.08, z: -0.02 }, { y: 0.39, w: 0.085, d: 0.07, z: -0.02 }], { c: 0.4 }), [0, 0, 0]);
  // núcleo intercambiável no sensor central do peito (a referência mostra só o ponto amarelo)
  return { core: [0, 0.132, 0.19], backCore: [0, 0.18, -0.29] };
}
