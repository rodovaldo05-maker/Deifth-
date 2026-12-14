// VANGUARD v2 — montagem modular do robô do jogador (ref_vanguard_v3; antes ref_jogador_folha_definitiva_v1).
// Cada membro é construído por um módulo próprio em js/mech/limbs (tronco, cabeça, braço, perna), em
// coordenadas locais dos ossos, com peças retas facetadas individuais (placa, junta, pistão, falange,
// luz). O registro por segmento (rig.parts[].seg) permite dano visual por parte, arrancar membros
// (rig.detachSegment) e trocar/reaproveitar membros em outros chassis. Frente = +Z, esquerda = +X.
// Versão anterior (peças curvas) preservada em vanguard_v1.js.
import { makeKit } from '../limbs/kit.js';
import { buildTorso } from '../limbs/torso.js';
import { buildHead } from '../limbs/head.js';
import { buildArm } from '../limbs/arm.js';
import { buildLeg } from '../limbs/leg.js';

const PI = Math.PI;

const V3_PAINT = [
  // tronco
  [/^(pelve_nucleo|cintura_coluna|abdomen_nucleo|torax_nucleo|mochila_carcaca|pescoco_coluna|coluna_seg\d)$/, null, 'hex'],
  [/^abdomen_placa_\d_[LR]$/, null, 'hex'], [/^(obliquo|costela_lateral|mochila_lateral|peito_deltoide|colar)_[LR]$/, null, 'hex'],
  [/^(peitoral_base|esterno_superior)$/, null, 'hex'], [/^flanco_lamela_/, null, 'hex'],
  // cabeça
  [/^(cranio_nucleo|cabeca_lateral_[LR]|queixo|nuca_protecao)$/, null, 'hex'], [/^orelha_disco_/, null, 'hex'],
  [/^(bochecha|mandibula_lateral)_[LR]$/, null, 'main'],
  // braço
  [/^(braco_nucleo|biceps_frontal|biceps_externo|triceps|braco_interno|antebraco_nucleo|manopla_interna|manopla_bloco|palma)_[LR]$/, null, 'hex'],
  [/^ombreira_(tras|camada2)_[LR]$/, null, 'hex'], [/^ombreira_(frente|camada0|camada1)_[LR]$/, null, 'main'],
  [/^dedo\d_falange\d_[LR]$|^polegar_falange1_[LR]$/, null, 'hex'], [/^(dedo\d|polegar)_ponta_[LR]$/, null, 'sec'],
  [/^mao_guarda_juntas_/, null, 'main'],
  // perna
  [/^(coxa_nucleo|coxa_frontal_sup|coxa_externa|coxa_traseira|coxa_interna|canela_nucleo|panturrilha_ext|joelho_trava_tras|tornozelo_protecao_tras|pe_tornozelo_lateral)_[LR]$/, null, 'hex'],
  [/^(pe_entressola|biqueira_para_choque)_[LR]$/, null, 'sec'],
];

export function buildVanguard(rig) {
  const K = makeKit(rig);
  const T = buildTorso(K);
  const Hd = buildHead(K);
  buildArm(K);
  buildLeg(K);
  // esquema de cores das folhas v3 (ref_vanguard_v3): armação/volumes internos em placas hexagonais
  // pretas, placas brancas angulares por cima, vermelho em peitorais/ombreiras/canelas/solas, faixas
  // laranja emissivas. Regras por nome: os módulos de membro ficam neutros e reaproveitáveis.
  rig.repaint(V3_PAINT);
  // volumes mais robustos (coxas e braços largos da folha v3)
  rig.bulk('coxa', 1.14, 1.1); rig.bulk('canela', 1.06, 1.04); rig.bulk('braco', 1.1, 1.08); rig.bulk('antebraco', 1.05, 1.04);
  // soquetes (núcleo, armas guardadas, olhos) em coordenadas locais dos ossos
  const S = rig.sockets;
  const set = (name, l, rot) => { const s = S[name]; if (!s) return; s.position.set(l[0], l[1], l[2]); if (rot) s.rotation.set(...rot); };
  set('core', T.core);
  set('backCore', T.backCore, [0, PI, 0]);
  // armas guardadas por fora da mochila dorsal: fuzil e canhão cruzados em camadas; lâmina na perna direita
  set('stowBack', [-0.1, 0.21, -0.36], [0, 0, 0]);
  set('stowBack2', [0.12, 0.14, -0.5], [0, 0, 0]);
  set('stowHip', [-(rig.rest.thigh_L.x + 0.26), -0.03, -0.05], [0, 0, 0]);
  set('eye', Hd.eye);
  rig.bones.head.scale.setScalar(1.08);
  rig.limbModules = { torso: 'vanguard_v2', cabeca: 'vanguard_v2', braco: 'vanguard_v2', perna: 'vanguard_v2' };
  return { coreScale: 0.95, backCoreScale: 1.5 };
}
