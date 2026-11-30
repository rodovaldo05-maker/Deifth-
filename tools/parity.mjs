// Paridade dos especiais por classe: voltas da IA (mesmas regras físicas, assistências do jogador, sem nitro/modo)
// em cada pista, N repetições com pequenas variações de agressividade; mediana do tempo de volta.
// Uso: node tools/parity.mjs [repetições]  →  docs/paridade.json
import fs from 'node:fs';
import { CAR_BY_ID } from '../js/data/cars.js';
import { buildRuntime, newBuildConfig } from '../js/data/parts.js';
import { Vehicle } from '../js/physics/vehicle.js';
import { Track } from '../js/world/track.js';
import { TRACKS } from '../js/world/trackDefs.js';
import { AIDriver } from '../js/game/ai.js';
import { defaultSettings } from '../js/game/save.js';
const N = +(process.argv[2] || 3), dt = 1 / 120, A = defaultSettings().assists;
const GROUPS = {
  S: ['tempest_estrondo', 'desordem_apocalipse', 'minogon_minotauro', 'celeste_golden_sky'],
  'S+': ['tempest_exorcista', 'desordem_cacador', 'minogon_dragao', 'celeste_black_sky'],
  X: ['tempest_trovoada', 'desordem_desintegracao', 'minogon_brasa', 'celeste_underworld', 'aurex_stratum', 'eclipse_chaos', 'eclipse_pulsar'],
};
function lap(id, def, aggr) {
  const tr = new Track(def), rt = buildRuntime(CAR_BY_ID[id], newBuildConfig(CAR_BY_ID[id]));
  const v = new Vehicle(rt, tr); Object.assign(v.assists, A); v.modesEnabled = false;
  const p = tr.pointAt(5, 0); v.reset(p.x, p.y + rt.cgHeight + 0.05, p.z, p.heading);
  const ai = new AIDriver(v, tr, 'equilibrado', aggr); ai.useNitro = false;
  let s = 0, last = null, t = 0, walls = 0; const o = {};
  while (t < 400 && s < tr.length) {
    ai.update(dt, [{ v, proj: ai.proj }]); v.input.nitro = 0; v.step(dt); t += dt;
    for (const e of v.events) if (e.type === 'wall') walls++;
    tr.project(v.pos.x, v.pos.z, v.trackHint, o);
    if (last !== null) { let d = o.s - last; if (d < -tr.length / 2) d += tr.length; if (d > tr.length / 2) d -= tr.length; s += d; }
    last = o.s;
  }
  return s >= tr.length ? { t, walls } : { t: null, walls };
}
const med = (a) => { const b = a.filter((x) => x != null).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
const out = {};
for (const [cls, ids] of Object.entries(GROUPS)) {
  out[cls] = {};
  for (const id of ids) {
    out[cls][id] = {};
    for (const def of TRACKS) {
      const runs = []; for (let r = 0; r < N; r++) runs.push(lap(id, def, 0.94 + r * 0.03));
      out[cls][id][def.id] = { median: med(runs.map((x) => x.t)), walls: runs.map((x) => x.walls) };
      console.log(cls.padEnd(3), id.padEnd(24), def.id.padEnd(16), out[cls][id][def.id].median?.toFixed(2) ?? 'DNF', 'batidas', runs.map((x) => x.walls).join('/'));
    }
  }
}
fs.writeFileSync(new URL('../docs/paridade.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
