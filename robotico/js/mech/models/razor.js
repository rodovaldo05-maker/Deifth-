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
  // volumes da referência: coxas e canelas robustas, manoplas largas
  rig.bulk('coxa', 1.28, 1.18); rig.bulk('canela', 1.32, 1.2); rig.bulk('pe', 1.15, 1.08); rig.bulk('antebraco', 1.06, 1.05);
  const S = rig.sockets;
  const set = (name, l, rot) => { const s = S[name]; if (!s) return; s.position.set(l[0], l[1], l[2]); if (rot) s.rotation.set(...rot); };
  set('core', T.core);
  if (S.backCore) set('backCore', T.backCore, [0, PI, 0]);
  set('stowBack', [-0.1, 0.2, -0.33], [0, 0, 0]);
  set('stowBack2', [0.12, 0.13, -0.46], [0, 0, 0]);
  set('stowHip', [-(rig.rest.thigh_L.x + 0.27), -0.03, -0.05], [0, 0, 0]);
  set('eye', Hd.eye);
  rig.bones.head.scale.setScalar(1.05);
  rig.limbModules = { torso: 'razor_v2', cabeca: 'razor_v2', braco: 'razor_v2', perna: 'razor_v2' };
  return { coreScale: 0.55, backCoreScale: 1.2 };
}
