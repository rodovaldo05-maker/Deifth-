// RAZOR v2 — montagem modular (ref_razor_v2, enviada pelo usuário: 3/4 frontal, corpo inteiro).
// Armadura prata clara em placas angulares com frisos amarelos, armação grafite e lâmpadas amarelas.
// Mesmo sistema do Vanguard: cada membro é um módulo em js/mech/limbs (razor_torso, razor_head,
// razor_arm, razor_leg), peças rígidas separadas, registro por segmento (dano, arrancar, troca).
// Lacuna da referência: costas (mochila e aletas dorsais provisórias até chegar a vista traseira).
import { makeKit } from '../limbs/kit.js';
import { buildRazorTorso } from '../limbs/razor_torso.js';
import { buildRazorHead } from '../limbs/razor_head.js';
import { buildRazorArm } from '../limbs/razor_arm.js';
import { buildRazorLeg } from '../limbs/razor_leg.js';

const PI = Math.PI;

export function buildRazor(rig) {
  const K = makeKit(rig);
  const T = buildRazorTorso(K);
  const Hd = buildRazorHead(K);
  buildRazorArm(K);
  buildRazorLeg(K);
  // volumes da referência (folha frente/lado/costas): coxas e canelas largas, pés grandes, manoplas e
  // ombreiras grandes. Medido na comparação com a folha: coxas ~1,4×, canelas ~1,6×, antebraço ~1,25×.
  rig.bulk('coxa', 1.46, 1.62); rig.bulk('canela', 1.5, 1.6); rig.bulk('pe', 1.36, 1.2);
  rig.bulk('antebraco', 1.22, 1.15); rig.bulk('braco', 1.14, 1.1); rig.bulk('mao', 1.1, 1.08);
  rig.bulk('torax', 1.08, 1.1); rig.bulk('abdomen', 1.0, 1.05); rig.bulk('pelve', 1.0, 1.12);
  // placas articuladas (grupos próprios): saias e tassets maiores, ombreiras e joelheiras acompanham
  const grow = { saia: [1.35, 1.3, 1.45], tasset: [1.4, 1.35, 1.15], gluteo: [1.35, 1.3, 1.35], ombreira: [1.14, 1.14, 1.42], joelheira: [1.45, 1.3, 1.5], cotoveleira: [1.2, 1.1, 1.15] };
  rig.root.traverse((o) => {
    const k = o.name.replace(/_[LR]$/, '');
    if (grow[k] && o.name !== k) { const g = grow[k]; o.scale.set(o.scale.x * g[0], o.scale.y * g[1], o.scale.z * g[2]); }
  });
  const S = rig.sockets;
  const set = (name, l, rot) => { const s = S[name]; if (!s) return; s.position.set(l[0], l[1], l[2]); if (rot) s.rotation.set(...rot); };
  set('core', T.core);
  if (S.backCore) set('backCore', T.backCore, [0, PI, 0]);
  set('stowBack', [-0.1, 0.2, -0.43], [0, 0, 0]);
  set('stowBack2', [0.02, 0.13, -0.55], [0, 0, 0]);
  set('stowHip', [-(rig.rest.thigh_L.x + 0.34), -0.03, -0.05], [0, 0, 0]);
  set('eye', Hd.eye);
  rig.bones.head.scale.setScalar(1.05);
  rig.limbModules = { torso: 'razor_v2', cabeca: 'razor_v2', braco: 'razor_v2', perna: 'razor_v2' };
  return { coreScale: 0.55, backCoreScale: 1.2 };
}
