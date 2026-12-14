// BASTION v2 — montagem modular (ref_bastion_v2, folha frente / 3-4 / lado / costas enviada pelo usuário).
// Tanque pesado: blindagem verde em blocos largos, placas cinza claro (esterno, frente das coxas, face das
// ombreiras, panturrilhas), armação grafite e luzes verdes. Mesmo sistema do Vanguard e do Razor: cada
// membro é um módulo em js/mech/limbs (bastion_torso, bastion_head, bastion_arm, bastion_leg), peças
// rígidas separadas, registro por segmento (dano, arrancar, troca).
import { makeKit } from '../limbs/kit.js';
import { buildBastionTorso } from '../limbs/bastion_torso.js';
import { buildBastionHead } from '../limbs/bastion_head.js';
import { buildBastionArm } from '../limbs/bastion_arm.js';
import { buildBastionLeg } from '../limbs/bastion_leg.js';

const PI = Math.PI;

export function buildBastion(rig) {
  const K = makeKit(rig);
  const T = buildBastionTorso(K);
  const Hd = buildBastionHead(K);
  buildBastionArm(K);
  buildBastionLeg(K);
  // volumes da folha: pernas em blocos largos e fundos, tronco profundo (vista lateral), manoplas grandes
  rig.bulk('coxa', 1.3, 1.45); rig.bulk('canela', 1.3, 1.45); rig.bulk('pe', 1.15, 1.12);
  rig.bulk('torax', 1.08, 1.35); rig.bulk('abdomen', 1.05, 1.3); rig.bulk('pelve', 1.08, 1.3);
  rig.bulk('antebraco', 1.1, 1.2); rig.bulk('braco', 1.05, 1.1);
  const grow = { joelheira: [1.3, 1.2, 1.4] };
  rig.root.traverse((o) => {
    const k = o.name.replace(/_[LR]$/, '');
    if (grow[k] && o.name !== k) { const g = grow[k]; o.scale.set(o.scale.x * g[0], o.scale.y * g[1], o.scale.z * g[2]); }
  });
  const S = rig.sockets;
  const set = (name, l, rot) => { const s = S[name]; if (!s || !l) return; s.position.set(l[0], l[1], l[2]); if (rot) s.rotation.set(...rot); };
  set('core', T.core);
  if (S.backCore) set('backCore', T.backCore, [0, PI, 0]);
  set('stowBack', [-0.12, 0.22, -0.5], [0, 0, 0]);
  set('stowBack2', [0.02, 0.12, -0.6], [0, 0, 0]);
  set('stowHip', [-(rig.rest.thigh_L.x + 0.4), -0.03, -0.06], [0, 0, 0]);
  set('eye', Hd.eye);
  rig.limbModules = { torso: 'bastion_v2', cabeca: 'bastion_v2', braco: 'bastion_v2', perna: 'bastion_v2' };
  return { coreScale: 0.6, backCoreScale: 1.2 };
}
