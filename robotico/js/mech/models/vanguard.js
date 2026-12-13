// VANGUARD v2 — montagem modular do robô do jogador (ref_jogador_folha_definitiva_v1).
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

export function buildVanguard(rig) {
  const K = makeKit(rig);
  const T = buildTorso(K);
  const Hd = buildHead(K);
  buildArm(K);
  buildLeg(K);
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
