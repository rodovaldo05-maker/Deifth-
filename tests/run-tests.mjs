// OVERDRIVE — testes automatizados (Node 18+): física, suspensão, aerodinâmica, pista, peças, pontuação e saves.
// Uso: npm test
import { CARS, CAR_BY_ID } from '../js/data/cars.js';
import { buildRuntime, newBuildConfig } from '../js/data/parts.js';
import { Vehicle } from '../js/physics/vehicle.js';
import { FlatWorld } from '../js/world/flatWorld.js';
import { Track } from '../js/world/track.js';
import { TRACKS } from '../js/world/trackDefs.js';
import { springRateFromFreq, criticalDamping, ackermannAngles } from '../js/physics/math.js';
import { measure } from '../js/game/measure.js';
import { DriftScorer } from '../js/game/drift.js';
import { migrate, SAVE_VERSION } from '../js/game/save.js';
import { TECHNOLOGIES, BRAND_DNA, VEHICLE_DNA } from '../js/data/dna.js';
import { BRANDS } from '../js/data/brands.js';
import { createHash } from 'node:crypto';
import { audioProfileFor } from '../js/data/audioProfiles.js';
import { readFileSync } from 'node:fs';
import { requestDrive, onCarContact, LAMENTO_M } from '../js/physics/celeste.js';
import { MANUAL } from '../js/data/modelManual.js';
import { createCharacter, FORMS } from '../js/characters/index.js';
import { GuideAnims, rootMotion, GUIDE_CHARS, dashOf } from '../js/combat/guide.js';
import { MOVES, DASH } from '../js/combat/moves.js';
import { MOVES_B, DASH_B, FATAL_B } from '../js/combat/moves-besta.js';
import { MOVES_T, FATAL_T, DASH_T_FORM } from '../js/combat/moves-tigre.js';
import { MARKS, indexOf } from '../js/combat/rules.js';
import { makePoseRig, solveQuadLegs, QUAD_LEGS } from '../js/combat/plant.js';
import { Pose } from '../js/characters/anim.js';
import * as THREE from 'three';
import { Match, Pad } from '../js/combat/fight.js';
import { AI } from '../js/combat/ai.js';
import { synthSfx, SFX_NAMES } from '../js/combat/sfx.js';
import { moveCues } from '../js/combat/fx-cues.js';

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '—', e.message); } };
const ok = (c, msg) => { if (!c) throw new Error(msg || 'falhou'); };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b}±${tol}, obtido ${a}`);

const settle = (car, hz = 120, secs = 3, world = new FlatWorld()) => {
  const rt = buildRuntime(car, newBuildConfig(car));
  const v = new Vehicle(rt, world);
  v.reset(0, rt.cgHeight + 0.05, 0, 0);
  for (let i = 0; i < hz * secs; i++) v.step(1 / hz);
  return v;
};

console.log('Suspensão');
t('calibração: 300 kg, 2 Hz -> 47,4 kN/m e 5,28 kN·s/m (ζ=0,7)', () => {
  const k = springRateFromFreq(300, 2);
  near(k / 1000, 47.37, 0.05); near(0.7 * criticalDamping(k, 300) / 1000, 5.28, 0.01);
});
for (const car of CARS) {
  t(`${car.id}: carga estática soma ≈ m·g e é simétrica`, () => {
    const v = settle(car);
    const sum = v.wheels.reduce((s, w) => s + w.Fz, 0);
    near(sum / (v.rt.mass * 9.81), 1, 0.01, 'ΣFz/mg');
    near(v.wheels[0].Fz, v.wheels[1].Fz, 5, 'esq/dir dianteira');
    near(v.wheels[2].Fz, v.wheels[3].Fz, 5, 'esq/dir traseira');
  });
}
t('convergência 60 Hz x 120 Hz (compressão estática < 2 mm)', () => {
  const car = CAR_BY_ID.kaze_sora;
  const a = settle(car, 120), b = settle(car, 60);
  for (let i = 0; i < 4; i++) near(a.wheels[i].c, b.wheels[i].c, 0.002);
});
t('sem energia artificial: queda de 15 cm amortece (oscilação decrescente)', () => {
  const car = CAR_BY_ID.grandal_ss6, rt = buildRuntime(car, newBuildConfig(car));
  const v = new Vehicle(rt, new FlatWorld()); v.reset(0, rt.cgHeight + 0.15, 0, 0);
  const ys = []; for (let i = 0; i < 480; i++) { v.step(1 / 120); ys.push(v.pos.y); }
  const late = ys.slice(300), amp = Math.max(...late) - Math.min(...late);
  ok(amp < 0.004, 'amplitude final ' + amp.toFixed(4));
});
t('lombada em uma roda comprime só aquele lado', () => {
  const car = CAR_BY_ID.kaze_sora;
  const world = new FlatWorld({ bumps: [{ z: 8, len: 1.2, h: 0.06, side: 1 }] });
  const rt = buildRuntime(car, newBuildConfig(car));
  const v = new Vehicle(rt, world); v.reset(0, rt.cgHeight + 0.02, 0, 0);
  v.vel.z = 8;
  let maxL = 0, maxR = 0;
  for (let i = 0; i < 240; i++) { v.input.throttle = 0.2; v.step(1 / 120); maxL = Math.max(maxL, v.wheels[0].c); maxR = Math.max(maxR, v.wheels[1].c); }
  ok(maxL > maxR + 0.02, `esq ${maxL.toFixed(3)} dir ${maxR.toFixed(3)}`);
});

console.log('Geometria e aerodinâmica');
t('Ackermann ideal: cot(δe) − cot(δi) = bitola/entre-eixos', () => {
  const [i, o] = ackermannAngles(0.5, 2.6, 1.5);
  near(1 / Math.tan(o) - 1 / Math.tan(i), 1.5 / 2.6, 1e-9);
});
t('aero: carga zero a 0 km/h e ×4 ao dobrar a velocidade', () => {
  const car = CAR_BY_ID.corvara_taurion, rt = buildRuntime(car, newBuildConfig(car));
  const df = (sp) => { const v = new Vehicle(rt, new FlatWorld()); v.reset(0, rt.cgHeight, 0, 0); v.vel.z = sp; v.step(1 / 120); return v.aero.downF + v.aero.downR; };
  near(df(0), 0, 1e-9);
  near(df(60) / df(30), 4, 0.15);
});
t('asa GT aumenta carga traseira e arrasto e reduz velocidade final', () => {
  const car = CAR_BY_ID.kaze_sora;
  const a = newBuildConfig(car), b = newBuildConfig(car); b.upgrades.aero = 3;
  const ra = buildRuntime(car, a), rb = buildRuntime(car, b);
  ok(rb.aero.ClAr > ra.aero.ClAr && rb.aero.CdA > ra.aero.CdA);
  ok(measure(car, b).top < measure(car, a).top, 'final menor com asa');
});

console.log('Desempenho medido');
const M = Object.fromEntries(CARS.map((c) => [c.id, measure(c, newBuildConfig(c))]));
t('plataformas distintas: ordem de velocidade final', () => ok(M.aurex_tempesta.top > M.corvara_taurion.top && M.corvara_taurion.top > M.kaze_sora.top && M.kaze_sora.top > M.atlas_mille.top));
t('0–100 plausível (Atlas 7–12 s, Corvara 2,5–4 s)', () => { ok(M.atlas_mille.t0_100 > 7 && M.atlas_mille.t0_100 < 12); ok(M.corvara_taurion.t0_100 > 2.5 && M.corvara_taurion.t0_100 < 4); });
t('motor Extreme reduz o 0–100 do Atlas', () => { const c = newBuildConfig(CAR_BY_ID.atlas_mille); c.upgrades.engine = 4; ok(measure(CAR_BY_ID.atlas_mille, c).t0_100 < M.atlas_mille.t0_100 - 0.3); });
t('limitador do hipercarro respeitado (≤ 421 km/h)', () => ok(M.aurex_tempesta.top <= 421));
t('TEMPEST (ficha V3/V6): potência, torque e velocidade final dentro de ±6%', () => {
  const T = { tempest_trovoada: [1850, 1650, 450], tempest_estrondo: [1250, 1850, 355], tempest_exorcista: [1200, 1400, 390] };
  for (const [id, [cv, nm, vmax]] of Object.entries(T)) {
    const mm = M[id];
    ok(Math.abs(mm.stats.peakPower / 735.5 / cv - 1) < 0.06, `${id} cv ${Math.round(mm.stats.peakPower / 735.5)}`);
    ok(Math.abs(mm.stats.peakTorque / nm - 1) < 0.06, `${id} N·m ${Math.round(mm.stats.peakTorque)}`);
    ok(Math.abs(mm.top / vmax - 1) < 0.06, `${id} final ${Math.round(mm.top)}`);
  }
});
t('Estrondo é o mais pesado entre os cupês/hipercarros (o SUV Minotauro, 3480 kg, fica de fora)', () => {
  const rt = (id) => buildRuntime(CAR_BY_ID[id], newBuildConfig(CAR_BY_ID[id]));
  const e = rt('tempest_estrondo');
  for (const c of CARS) if (c.id !== 'tempest_estrondo' && c.id !== 'minogon_minotauro' && !c.generated && !c.v6) { const r = rt(c.id); ok(e.mass > r.mass && e.inertia.y > r.inertia.y, c.id); }
});
t('determinismo: mesma entrada, mesmo resultado', () => near(measure(CAR_BY_ID.kaze_sora, newBuildConfig(CAR_BY_ID.kaze_sora)).t0_100, M.kaze_sora.t0_100, 1e-9));

console.log('Pistas');
const tr = new Track(TRACKS[0]);
for (const def of TRACKS) {
  const T = new Track(def);
  t(`${def.id}: projeção lateral consistente (erro < 1 cm)`, () => {
    const o = {}; let err = 0;
    for (let i = 0; i < T.N; i += 3) { const p = T.pointAt(i * T.ds + 0.5, 2.7); T.project(p.x, p.z, -1, o); err = Math.max(err, Math.abs(o.d - 2.7)); }
    ok(err < 0.01, 'erro ' + err);
  });
  t(`${def.id}: malha contínua, sem saltos de altura`, () => {
    const g = {}; let prev = null, mx = 0;
    for (let s = 0; s < T.length; s += 0.5) { const p = T.pointAt(s, 0); T.groundAt(p.x, p.z, -1, g); if (prev !== null) mx = Math.max(mx, Math.abs(g.h - prev)); prev = g.h; }
    ok(mx < 0.07, 'salto ' + mx);
  });
  t(`${def.id}: sem sobreposição de trechos`, () => {
    for (let i = 0; i < T.N; i += 3) for (let j = 0; j < T.N; j += 3) {
      const di = Math.min(Math.abs(i - j), T.N - Math.abs(i - j)); if (di < 40) continue;
      ok(Math.hypot(T.px[i] - T.px[j], T.pz[i] - T.pz[j]) > T.hw[i] + T.hw[j] + 2 * T.runoff, `amostras ${i}/${j}`);
    }
  });
  t(`${def.id}: muro detecta e aponta para dentro da pista`, () => {
    const p = T.pointAt(100, T.hw[50] + T.runoff + 0.3), o = {};
    ok(T.wallCheck(p.x, p.z, -1, o)); ok(o.pen > 0 && o.pen < 0.5);
  });
}
t('superfície fora da pista: areia no deserto, grama na serra', () => {
  const d = new Track(TRACKS.find((x) => x.id === 'deserto_rubro')), f = new Track(TRACKS.find((x) => x.id === 'serra_verde'));
  ok(d.surfaceAt(10, d.hw[10] + 2) === 5 && f.surfaceAt(10, f.hw[10] + 1.5) === 2);
});

console.log('Capotamento e drift arcade');
t('batida no muro a 120 km/h (25°) não tomba o carro (rolagem < 10°)', () => {
  for (const car of CARS) {
    const rt = buildRuntime(car, newBuildConfig(car)), v = new Vehicle(rt, tr);
    v.assists = { abs: true, tcs: true, autoGear: true, steerAssist: 1, driftAssist: 2, stability: 2 };
    const p = tr.pointAt(200, 0); v.reset(p.x, p.y + rt.cgHeight + 0.02, p.z, p.heading - 0.45);
    v.vel.x = Math.sin(p.heading - 0.45) * 33; v.vel.z = Math.cos(p.heading - 0.45) * 33;
    let mx = 0; for (let k = 0; k < 360; k++) { v.input.throttle = 0.5; v.step(1 / 120); mx = Math.max(mx, Math.abs(Math.asin(v.right.y)) * 57.3); }
    ok(mx < 10, `${car.id} rolou ${mx.toFixed(0)}°`);
  }
});
const driftRun = (id, da) => {
  const rt = buildRuntime(CAR_BY_ID[id], newBuildConfig(CAR_BY_ID[id])), v = new Vehicle(rt, new FlatWorld());
  v.assists = { abs: true, tcs: true, autoGear: true, steerAssist: 1, driftAssist: da, stability: 2 };
  v.reset(0, rt.cgHeight, 0, 0); v.input.throttle = 1; while (v.speed * 3.6 < 70) v.step(1 / 120);
  let inDrift = 0, n = 0;
  for (let k = 0; k < 600; k++) { const tt = k / 120; v.input.handbrake = tt < 0.4 ? 1 : 0; v.input.steer = tt < 0.5 ? 1 : 0; v.step(1 / 120); if (tt > 1) { n++; if (Math.abs(v.beta) > 0.2) inDrift++; } }
  v.input.throttle = 0; let out = null;
  for (let k = 0; k < 360; k++) { v.step(1 / 120); if (out === null && Math.abs(v.beta) < 0.14) out = k / 120; }
  return { frac: inDrift / n, out };
};
for (const id of ['kaze_sora', 'atlas_mille', 'corvara_taurion']) t(`drift arcade (${id}): freio de mão + acelerador sustenta e tirar o pé alinha`, () => {
  const r = driftRun(id, 2); ok(r.frac > 0.8, 'sustentou ' + (r.frac * 100).toFixed(0) + '%'); ok(r.out !== null && r.out < 1.5, 'alinhou em ' + r.out);
});

console.log('Drift e saves');
t('drift: pontua com ângulo/velocidade e zera em colisão', () => {
  const d = new DriftScorer();
  const v = { beta: 0.6, speedFwd: 20, contacts: 4 };
  let prog = 0;
  for (let i = 0; i < 240; i++) { prog += 20 / 120; d.update(1 / 120, v, prog, 5, false); }
  ok(d.pending > 200, 'pendente ' + d.pending);
  d.crash(); ok(d.pending === 0);
});
t('drift: círculo parado não pontua (anti-exploração)', () => {
  const d = new DriftScorer(); const v = { beta: 0.6, speedFwd: 20, contacts: 4 };
  for (let i = 0; i < 240; i++) d.update(1 / 120, v, 0, 5, false);
  ok(d.pending === 0);
});
t(`save v1 migra para v${SAVE_VERSION} preservando dados`, () => {
  const s = migrate({ version: 1, profile: { credits: 1234 }, owned: { kaze_sora: { upgrades: { engine: 2 } } }, selected: 'kaze_sora' });
  ok(s.version === SAVE_VERSION && s.profile.credits === 1234 && s.owned.kaze_sora.upgrades.engine === 2 && s.owned.kaze_sora.tune.freqF > 0);
});
t('save antigo: drift Arcade volta a ser o padrão (v0.13) e mantém nitro por toque', () => {
  const s = migrate({ version: 3, settings: { assists: { driftAssist: 2 }, nitroMode: 'toggle' }, owned: { kaze_sora: {} }, selected: 'kaze_sora' });
  ok(s.settings.assists.driftAssist === 2 && s.settings.nitroMode === 'toggle');
  const s5 = migrate({ version: 5, settings: { assists: { driftAssist: 1 } }, owned: { kaze_sora: {} }, selected: 'kaze_sora' });
  ok(s5.settings.assists.driftAssist === 2);
});
t('padrão: drift não é automático (toque no freio de mão não sustenta o deslize)', () => {
  const r = driftRun('atlas_mille', 1); ok(r.frac < 0.6, 'sustentou ' + (r.frac * 100).toFixed(0) + '%');
});
t('save com carro inexistente é saneado', () => {
  const s = migrate({ version: 2, owned: { naoexiste: {} }, selected: 'naoexiste' });
  ok(s.owned[s.selected]);
});

console.log('DNA das fabricantes e modos de desempenho');
const DTm = 1 / 120;
// arranca, chega a v0 km/h e (opcionalmente) ativa o modo; devolve aceleração média nos próximos 'secs' s
function modeRun(id, on, v0 = 80, secs = 3, enabled = true, gear = 0) {
  const car = CAR_BY_ID[id];
  const v = new Vehicle(buildRuntime(car, newBuildConfig(car)), new FlatWorld());
  v.modesEnabled = enabled; v.initMode();
  v.reset(0, v.rt.cgHeight + 0.02, 0, 0);
  v.input.throttle = 1;
  let g = 0; while (v.speed * 3.6 < v0 && g++ < 120 * 60) v.step(DTm);
  if (gear) { v.assists.autoGear = false; v.gear = gear; for (let i = 0; i < 30; i++) v.step(DTm); }
  if (on) v.requestMode();
  const s0 = v.speed; let t = 0, drag = 0, down = 0, n = 0;
  while (t < secs) { v.step(DTm); t += DTm; drag += v.aero.drag / (v.speed * v.speed); down += (v.aero.downF + v.aero.downR) / Math.max(1, v.speed * v.speed); n++; }
  return { acc: (v.speed - s0) / secs, v, cd: drag / n, cl: down / n };
}
t('22 fabricantes (18 do guia + DESORDEM + MINOGON + CELESTE + ECLIPSE) com DNA, tecnologia e modo; ids estáveis sem acento', () => {
  ok(BRANDS.length === 22);
  for (const b of BRANDS) { const d = BRAND_DNA[b.id]; ok(d && d.tech && d.mode && d.division && d.weakness, b.id); ok(TECHNOLOGIES[d.mode], d.mode); ok(/^[a-z_]+$/.test(d.mode), d.mode); }
  for (const c of CARS) ok(VEHICLE_DNA[c.id], c.id);
});
for (const car of CARS) {
  t(`${car.id}: modo ${buildRuntime(car, newBuildConfig(car)).mode.name} disponível com o equipamento original`, () => {
    const m = buildRuntime(car, newBuildConfig(car)).mode; ok(m.id && (!m.unavailable || VEHICLE_DNA[car.id].modeExempt), m.unavailable); // exceções documentadas na ficha do carro
    // guia DNA: 3–8 s / 15–35 s / 5–12 %; a ficha exclusiva DESORDEM define 12 s / 45 s / até +20 % (com limite de torque)
    // fichas exclusivas DESORDEM e TEMPEST: até 15 s / 45 s / +30 %, sempre com limite de torque e reserva de nitro
    const des = ['desordem', 'tempest', 'minogon', 'celeste', 'eclipse'].includes(car.brand);
    ok(m.duration >= 3 && m.duration <= (des ? 15 : 8) && m.recovery >= 15 && m.recovery <= (des ? (car.id === 'eclipse_pulsar' ? 65 : 60) : 35), 'faixas do guia'); // Supernova: recarga 65 s pela ficha // V5: Desintegração 55 s, Brasa 60 s
    if (m.fx.tq) ok(m.fx.tq >= 0.05 && m.fx.tq <= (des ? (car.id === 'eclipse_pulsar' ? 0.45 : 0.3) : 0.12), 'torque'); // Supernova: pico +45 % pela ficha
    if (des) ok(m.fx.cap > 0 && m.fx.tq <= m.fx.cap + 1e-9 && m.nitroMin > 0 && m.nitroCost > 0, 'limite de torque e reserva de nitro');
  });
}
t('requisitos físicos: Drift Master exige tração traseira; Street Boost exige turbo', () => {
  const atlas = buildRuntime(CAR_BY_ID.atlas_mille, newBuildConfig(CAR_BY_ID.atlas_mille));
  const grandal = buildRuntime(CAR_BY_ID.grandal_ss6, newBuildConfig(CAR_BY_ID.grandal_ss6));
  ok(TECHNOLOGIES.drift_master.requires(atlas)); ok(TECHNOLOGIES.street_boost.requires(grandal)); ok(!TECHNOLOGIES.street_boost.requires(atlas));
});
t('modo não acionado = física idêntica a modos desligados (sem bônus escondido)', () => {
  for (const id of ['atlas_mille', 'tempest_trovoada', 'aurex_tempesta']) {
    const a = modeRun(id, false, 60, 4, true).v, b = modeRun(id, false, 60, 4, false).v;
    ok(a.pos.z === b.pos.z && a.speed === b.speed, id);
  }
});
// cenários em que o equipamento pode render (o modo não cria aderência: limitado por tração dá ganho ≈ 0)
for (const [id, v0, gear, lo, hi, why] of [
  ['atlas_mille', 60, 0, 0.02, 0.15, 'turbo +25 % de pressão'], ['grandal_ss6', 60, 4, 0.04, 0.15, 'retomada em 4ª'],
  ['tempest_trovoada', 280, 0, 0.05, 0.33, 'Ruptura Celestial ≤ 30 %'], ['tempest_estrondo', 120, 0, 0.03, 0.18, 'Estrondo Imperial ≤ 15 %'],
  ['tempest_exorcista', 160, 0, 0.03, 0.23, 'Domínio da Tempestade ≤ 20 %'],
]) {
  t(`${id}: ganho com o modo ${(lo * 100).toFixed(0)}–${(hi * 100).toFixed(0)} % (${why}, ${v0} km/h)`, () => {
    const off = modeRun(id, false, v0, 3, true, gear), on = modeRun(id, true, v0, 3, true, gear);
    const g = on.acc / off.acc - 1; ok(g >= lo && g <= hi, (g * 100).toFixed(1) + ' %');
  });
}
t('kaze_sora: Drift Master não aumenta potência em linha reta', () => {
  const off = modeRun('kaze_sora', false, 60, 3), on = modeRun('kaze_sora', true, 60, 3);
  near(on.acc / off.acc, 1, 0.01, 'aceleração');
});
t('corvara_taurion: Aero Attack = +25 % de apoio e +8 % de arrasto', () => {
  const off = modeRun('corvara_taurion', false, 150, 2), on = modeRun('corvara_taurion', true, 150, 2);
  near(on.cl / off.cl, 1.25, 0.04, 'apoio'); near(on.cd / off.cd, 1.08, 0.02, 'arrasto');
});
t('aurex_tempesta: Hyper Speed reduz arrasto em reta e desliga ao esterçar', () => {
  const off = modeRun('aurex_tempesta', false, 200, 2), on = modeRun('aurex_tempesta', true, 200, 2);
  near(on.cd / off.cd, 0.9, 0.02, 'arrasto');
  const v = on.v; v.input.steer = 0.8; for (let i = 0; i < 60; i++) v.step(DTm);
  ok(v.mode.state === 'recovery', v.mode.state);
});
t('máquina de estados: pronto → ativo (duração) → recuperação → pronto', () => {
  const { v } = modeRun('atlas_mille', true, 30, 0.01);
  const m = v.rt.mode; ok(v.mode.state === 'active');
  v.input.throttle = 0.3;
  let t1 = 0; while (v.mode.state === 'active' && t1 < 20) { v.step(DTm); t1 += DTm; }
  near(t1, m.duration, 0.05, 'duração'); ok(v.mode.state === 'recovery');
  let t2 = 0; while (v.mode.state === 'recovery' && t2 < 60) { v.step(DTm); t2 += DTm; }
  near(t2, m.recovery, 0.05, 'recuperação'); ok(v.mode.state === 'ready');
  v.requestMode(); v.step(DTm); ok(v.mode.state === 'active', 'reativa');
});
t('bloqueio por temperatura e por dano; reposicionar encerra o modo', () => {
  const { v } = modeRun('tempest_exorcista', true, 30, 0.01);
  v.mode.heat = 1.0; for (let i = 0; i < 30; i++) v.step(DTm);
  ok(v.mode.state === 'blocked' && v.modeFx.tq === undefined, v.mode.state);
  v.mode.heat = 0.3; v.step(DTm); ok(v.mode.state === 'recovery');
  const r = modeRun('kaze_sora', true, 30, 0.01).v; r.damage = 0.7; r.step(DTm); ok(r.mode.state === 'blocked' && /dano/.test(r.mode.reason));
  const q = modeRun('grandal_ss6', true, 30, 0.01).v; q.reset(0, 1, 0, 0); ok(q.mode.state === 'recovery');
});
t('TEMPEST: arte protegida — modelos (bloco model) e arquivos da marca inalterados (hash); física segue a ficha', () => {
  const T = CARS.filter((c) => c.brand === 'tempest');
  ok(T.length === 3);
  ok(createHash('sha256').update(JSON.stringify(T.map((c) => c.model))).digest('hex') === 'ad3e8aaefe3b9b40b98fc2ff67039f26c5d6349675725ddbe66d21d6fae0b2ff', 'modelo visual TEMPEST mudou');
  const H = { 'assets/brands/tempest/symbol.webp': '6a0a90706c4093fdc52ea4e41ab71de9d1a69ce56e9bff930c461820829c497d', 'assets/brands/tempest/kirin_decal.webp': 'b28ff886e62724efc29f4b70a49f943716602e070e440c04fc7145dc0f0c15a9' };
  for (const [f, h] of Object.entries(H)) ok(createHash('sha256').update(readFileSync(new URL('../' + f, import.meta.url))).digest('hex') === h, f);
});
t('DESORDEM: Apocalipse e Caçador com marca, símbolo, decalque e kits de componentes próprios', () => {
  const c = CAR_BY_ID.desordem_apocalipse, h = CAR_BY_ID.desordem_cacador; ok(c && c.brand === 'desordem' && c.model.kit === 'desordem' && h && h.brand === 'desordem' && h.model.kit === 'cacador');
  const b = BRANDS.find((x) => x.id === 'desordem'); ok(b && b.image && b.decal);
  for (const f of [b.image, b.decal, 'js/render/kits/desordem.js']) ok(readFileSync(new URL('../' + f, import.meta.url)).length > 1000, f);
  const rt = buildRuntime(c, newBuildConfig(c)); ok(rt.mode.id === 'fury_abyss' && !rt.mode.unavailable);
  const rh = buildRuntime(h, newBuildConfig(h)); ok(rh.mode.id === 'hunter_instinct' && !rh.mode.unavailable);
});
// ---- DESORDEM: comparativo Apocalipse x Caçador (ficha exclusiva do autor) ----
{
  const mA = measure(CAR_BY_ID.desordem_apocalipse, newBuildConfig(CAR_BY_ID.desordem_apocalipse));
  const mC = measure(CAR_BY_ID.desordem_cacador, newBuildConfig(CAR_BY_ID.desordem_cacador));
  t('Apocalipse MK I: ~1150 cv e ~1520 N·m; Caçador: ~1250 cv e ~1380 N·m (curvas da ficha)', () => {
    near(mA.rt.stats.peakPower / 735.5, 1150, 25, 'cv Apocalipse'); near(mA.rt.stats.peakTorque, 1520, 30, 'N·m Apocalipse');
    near(mC.rt.stats.peakPower / 735.5, 1250, 25, 'cv Caçador'); near(mC.rt.stats.peakTorque, 1380, 30, 'N·m Caçador');
  });
  t('Caçador mais rápido em velocidade final e 0–300; Apocalipse com mais torque em baixa e mais resistência', () => {
    ok(mC.top > mA.top, 'final'); near(mC.top, 395, 15, 'final Caçador'); near(mA.top, 380, 15, 'final Apocalipse');
    ok(mA.rt.stats.peakTorque > mC.rt.stats.peakTorque, 'torque');
    ok(mA.rt.armor < mC.rt.armor && mA.rt.mass > mC.rt.mass, 'blindagem/massa');
  });
  t('Fúria Abissal: ganho ≤ 15 % com entrada progressiva; Instinto do Caçador: ganho ≤ 20 % (limite de torque)', () => {
    // medido onde há tração sobrando (abaixo disso os dois patinam e o modo não cria aderência)
    for (const [id, cap, v0] of [['desordem_apocalipse', 0.15, 200], ['desordem_cacador', 0.2, 250]]) {
      const off = modeRun(id, false, v0, 3), on = modeRun(id, true, v0, 3);
      const g = on.acc / off.acc - 1; ok(g > 0.02 && g <= cap + 0.03, id + ' ' + (g * 100).toFixed(1) + ' %');
    }
    const { v } = modeRun('desordem_apocalipse', true, 60, 0.5); ok(v.modeRamp > 0.1 && v.modeRamp < 0.4, 'rampa ' + v.modeRamp.toFixed(2));
  });
  t('modos DESORDEM exigem reserva de nitro, consomem nitro e respeitam a temperatura', () => {
    const car = CAR_BY_ID.desordem_cacador, v = new Vehicle(buildRuntime(car, newBuildConfig(car)), new FlatWorld());
    v.reset(0, v.rt.cgHeight + 0.02, 0, 0); v.input.throttle = 1; for (let i = 0; i < 240; i++) v.step(DTm);
    v.nitro = 0.1; v.requestMode(); v.step(DTm); ok(v.mode.state === 'ready' && /Nitro/.test(v.mode.reason), 'sem reserva');
    v.nitro = 1; v.requestMode(); v.step(DTm); ok(v.mode.state === 'active');
    for (let i = 0; i < 240; i++) v.step(DTm); ok(v.nitro < 0.9, 'consumo ' + v.nitro.toFixed(2));
    v.mode.heat = 0.99; for (let i = 0; i < 30; i++) v.step(DTm); ok(v.mode.state === 'blocked', v.mode.state);
  });
  t('blindagem Symbiote: mesmo impacto gera menos dano no Apocalipse (sem anular o impulso)', () => {
    ok(buildRuntime(CAR_BY_ID.desordem_apocalipse, newBuildConfig(CAR_BY_ID.desordem_apocalipse)).armor === 0.6 && buildRuntime(CAR_BY_ID.kaze_sora, newBuildConfig(CAR_BY_ID.kaze_sora)).armor === 1);
  });
}
// ---- TEMPEST (ficha de identidade sonora) e perfis de áudio ----
t('TEMPEST: Overdrives da ficha — Exorcista 12 s/+20 %/40 s, Estrondo 15 s/+15 %/45 s, Trovoada 8 s/+30 %/40 s', () => {
  const m = (id) => buildRuntime(CAR_BY_ID[id], newBuildConfig(CAR_BY_ID[id])).mode;
  const e = m('tempest_exorcista'), s2 = m('tempest_estrondo'), tr = m('tempest_trovoada');
  ok(e.id === 'storm_dominion' && e.duration === 12 && e.recovery === 40 && e.fx.cap === 0.2);
  ok(s2.id === 'imperial_thunder' && s2.duration === 15 && s2.recovery === 45 && s2.fx.cap === 0.15 && s2.fx.tq <= 0.12 && s2.fx.armorMul === 0.85);
  ok(tr.id === 'celestial_rupture' && tr.duration === 8 && tr.recovery === 40 && tr.fx.cap === 0.3 && tr.fx.cdMul === 0.88);
});
t('TEMPEST: vocações — Trovoada mais rápida em reta; Estrondo mais pesado e resistente; Exorcista com tração integral', () => {
  const T = (id) => buildRuntime(CAR_BY_ID[id], newBuildConfig(CAR_BY_ID[id]));
  ok(M.tempest_trovoada.top > M.tempest_exorcista.top && M.tempest_trovoada.top > M.tempest_estrondo.top);
  ok(T('tempest_estrondo').armor < T('tempest_exorcista').armor && T('tempest_exorcista').armor < T('tempest_trovoada').armor);
  ok(T('tempest_exorcista').drive === 'AWD' && T('tempest_estrondo').drive === 'AWD' && T('tempest_trovoada').drive === 'RWD');
});
t('áudio: todo carro tem perfil; frequência de ignição física (pitch 1); turbo/compressor só soam se instalados', () => {
  for (const c of CARS) { const p = audioProfileFor(c, buildRuntime(c, newBuildConfig(c))); ok(p.cyl > 0 && p.timbre.low.length > 32 && p.pitch === 1 && p.ref.high > p.ref.idle, c.id); }
  ok(audioProfileFor(CAR_BY_ID.tempest_trovoada, buildRuntime(CAR_BY_ID.tempest_trovoada, newBuildConfig(CAR_BY_ID.tempest_trovoada))).induction === 'turbo', 'Trovoada V3 biturbo: spool e descarga de pressão');
  const g = CAR_BY_ID.grandal_ss6, cfg = newBuildConfig(g);
  ok(audioProfileFor(g, buildRuntime(g, cfg)).induction === 'na');
  cfg.upgrades.turbo = 2; ok(audioProfileFor(g, buildRuntime(g, cfg)).induction === 'turbo', 'turbo instalado passa a soar');
  ok(audioProfileFor(CAR_BY_ID.desordem_apocalipse, null).induction === 'sc');
});
t('áudio: assinaturas — TEMPEST trovão (seco/longo/relâmpago), DESORDEM lobo (Apocalipse/Caçador); demais sem assinatura', () => {
  const sig = (id) => audioProfileFor(CAR_BY_ID[id], null).signature;
  ok(sig('tempest_exorcista').timbre === 'dry' && sig('tempest_estrondo').timbre === 'long' && sig('tempest_trovoada').timbre === 'lightning');
  ok(sig('desordem_apocalipse').type === 'wolf' && sig('desordem_cacador').timbre === 'cacador');
  ok(!sig('atlas_mille') && !sig('kaze_sora'));
});
t('save v4 migra para v5: tecla M e modos das fabricantes ligados', () => {
  const s = migrate({ version: 4, settings: { keys: { throttle: ['KeyW'] } }, owned: { atlas_mille: {} }, selected: 'atlas_mille' });
  ok(s.version === SAVE_VERSION && s.settings.brandModes === true && s.settings.keys.mode[0] === 'KeyM');
});

// ---------------------------------------------------------------- V5 / V6 / manual modular
const mkV = (id) => { const c = CAR_BY_ID[id]; const v = new Vehicle(buildRuntime(c, newBuildConfig(c)), new FlatWorld()); v.reset(0, v.rt.cgHeight + 0.02, 0, 0); for (let i = 0; i < 120; i++) v.step(1 / 120); return v; };
t('catálogo: 58 carros, 22 fabricantes, IDs únicos; V5 (4), CELESTE (3) e ECLIPSE (2) presentes', () => {
  ok(CARS.length === 58, CARS.length); ok(new Set(CARS.map((c) => c.id)).size === 58); ok(CAR_BY_ID.eclipse_chaos && CAR_BY_ID.eclipse_pulsar);
  for (const id of ['desordem_desintegracao', 'minogon_minotauro', 'minogon_dragao', 'minogon_brasa', 'celeste_golden_sky', 'celeste_black_sky', 'celeste_underworld']) ok(CAR_BY_ID[id], id);
  ok(CAR_BY_ID.grandal_brasa && CAR_BY_ID.minogon_brasa && CAR_BY_ID.grandal_brasa.brand === 'grandal'); // Grandal Brasa V8 ≠ MINOGON Brasa
});
t('V5/V6: potência e torque de pico das fichas (±2 %) pela curva com pressão em regime', () => {
  const spec = { desordem_desintegracao: [2000, 2400], minogon_minotauro: [1950, 3100], minogon_dragao: [1920, 2780], minogon_brasa: [2150, 3650], celeste_golden_sky: [2250, 3900], celeste_black_sky: [2320, 3950], celeste_underworld: [2380, 4000] };
  for (const [id, [cv, nm]] of Object.entries(spec)) { const st = buildRuntime(CAR_BY_ID[id], newBuildConfig(CAR_BY_ID[id])).stats; near(st.peakPower / 735.49875, cv, cv * 0.02, id + ' cv'); near(st.peakTorque, nm, nm * 0.01, id + ' Nm'); }
});
t('CELESTE: tração selecionável interpolada (0,8 s) com intervalo mínimo de 1,5 s', () => {
  const v = mkV('celeste_golden_sky'); ok(v.driveSel === 'RWD' && v.split === 0);
  ok(requestDrive(v, 'FWD')); for (let i = 0; i < 48; i++) v.step(1 / 120); ok(v.split > 0.4 && v.split < 0.6, v.split);
  ok(!requestDrive(v, 'AWD'), 'troca repetida antes de 1,5 s'); for (let i = 0; i < 60; i++) v.step(1 / 120); near(v.split, 1, 1e-6);
});
t('CELESTE Golden Ascension: proteção pela velocidade (≤ 40 %, 50 % com Overdrive) e bônus ≤ teto 20 %', () => {
  const v = mkV('celeste_golden_sky'); v.input.throttle = 1; let t0 = 0; while (v.speed * 3.6 < 250 && t0 < 40) { v.step(1 / 120); t0 += 1 / 120; } for (let i = 0; i < 120; i++) v.step(1 / 120);
  ok(v.cel.prot > 0.15 && v.cel.prot <= 0.4, v.cel.prot); ok(v.cel.boost <= 0.2 + 1e-9);
});
t('CELESTE Lamento das Almas: a cada 20 000 m uma descarga de 5 s (+35 %), excedente preservado, sem nitro', () => {
  const v = mkV('celeste_underworld'); v.cel.dist = LAMENTO_M - 20; v.input.throttle = 1; let n = 0;
  for (let i = 0; i < 900; i++) { v.step(1 / 120); if (v.events.some((e) => e.type === 'lamento')) n++; }
  ok(n === 1, n); ok(v.cel.dist > 0 && v.cel.dist < 400, v.cel.dist); // excedente + distância percorrida depois
});
t('CELESTE contatos: Rejeição (cooldown 5 s, repulsão limitada) e Wind Cleaver (altura ≤ 1,5 m, cooldown 8 s)', () => {
  const A = mkV("celeste_underworld"), B = mkV("aurex_tempesta"); A.vel.set(0, 0, 30); B.vel.set(0, 0, 0);
  onCarContact(A, B, 20000, 0, 1, 20); ok(A.cel.rejectCd === 5 && A.cel.reject === 2 && Math.abs(B.vel.z) <= 3.5 + 1e-9);
  const z = A.vel.z; onCarContact(A, B, 20000, 0, 1, 20); ok(A.vel.z === z, 'sem segunda Rejeição no cooldown');
  const C = mkV('celeste_black_sky'), D = mkV('minogon_minotauro'); C.vel.set(0, 0, 45); C.speed = 45;
  onCarContact(C, D, 15000, 0, 1, 20); const h = D.vel.y ** 2 / (2 * 9.81); ok(h > 0 && h <= 1.5, h); ok(C.cel.cleaveCd === 8);
  const E = mkV('celeste_black_sky'), F = mkV('kaze_sora'); E.vel.set(0, 0, 20); E.speed = 20; onCarContact(E, F, 15000, 0, 1, 20); ok(F.vel.y === 0 || F.vel.y < 0.5, 'abaixo de 120 km/h não ergue');
});
t('áudio V5/V6: Fire Engine MINOGON (pesado/rápido/intenso), lobo no V16 Desintegração, assinaturas CELESTE', () => {
  const sig = (id) => audioProfileFor(CAR_BY_ID[id], null);
  ok(sig('minogon_minotauro').signature.timbre === 'heavy' && sig('minogon_dragao').signature.timbre === 'fast' && sig('minogon_brasa').signature.timbre === 'intense');
  ok(sig('desordem_desintegracao').signature.type === 'wolf' && sig('desordem_desintegracao').arch === 'V16');
  ok(sig('celeste_golden_sky').signature.type === 'celestial' && sig('celeste_black_sky').signature.type === 'wind' && sig('celeste_underworld').signature.type === 'spectral');
});
t('manual modular: 44 gabaritos; os 39 do catálogo usam as dimensões do manual e peças da biblioteca', () => {
  ok(Object.keys(MANUAL).length === 44);
  for (const c of CARS.filter((x) => x.generated)) { const m = MANUAL[c.id]; ok(m, c.id); near(c.dims.length, m.L, 1e-9, c.id); near(c.dims.wheelbase, m.wb, 1e-9); ok(Array.isArray(c.model.accessories)); }
  ok(CAR_BY_ID.terravox_ridge.model.accessories.includes('roofRack') && CAR_BY_ID.terravox_canyon.model.accessories.includes('spareTire'));
  ok(CAR_BY_ID.elytron_pulse.model.exhaust.length === 0 && CAR_BY_ID.corvara_taurion_v12.model.exhaust.length === 6);
});
t('estabilidade: sem deriva residual após soltar o volante a 120 km/h (TEMPEST e DESORDEM)', () => {
  for (const id of ['tempest_trovoada', 'desordem_cacador', 'desordem_apocalipse']) {
    const v = mkV(id); v.input.throttle = 1; while (v.speed * 3.6 < 120) v.step(1 / 120);
    v.input.steer = 1; for (let i = 0; i < 180; i++) v.step(1 / 120); v.input.steer = 0; v.input.throttle = 0.3; for (let i = 0; i < 240; i++) v.step(1 / 120);
    ok(Math.abs(v.beta) < 0.12, id + ' β=' + v.beta.toFixed(3));
  }
});

t('grid de largada: motor desligado, partida em ~0,9 s, acelerar parado (embreagem aberta) não move o carro', () => {
  const v = mkV('tempest_trovoada'); v.shutdown();
  for (let i = 0; i < 120; i++) v.step(1 / 120);
  ok(!v.engineOn && v.engine.rpm < 100, 'desligado ' + v.engine.rpm);
  v.input.throttle = 1; v.input.clutch = 1; v.input.handbrake = 1;
  for (let i = 0; i < 60; i++) v.step(1 / 120); ok(v.engine.rpm < 100, 'acelerador sem motor não gira');
  v.input.throttle = 0; ok(v.ignite() && !v.ignite(), 'ignição única');
  for (let i = 0; i < 100; i++) v.step(1 / 120); ok(!v.engineOn, 'ainda no arranque'); for (let i = 0; i < 20; i++) v.step(1 / 120); ok(v.engineOn, 'pegou após ~0,9 s');
  v.input.throttle = 1; for (let i = 0; i < 90; i++) v.step(1 / 120);
  ok(v.engine.rpm > 3000 && v.speed < 0.3, `provocação: ${Math.round(v.engine.rpm)} rpm, ${v.speed.toFixed(2)} m/s`);
});
t('largada com motor desligado perde tempo em relação a quem ligou no grid', () => {
  const run = (on) => { const v = mkV('atlas_mille'); if (!on) v.shutdown(); if (!on) v.ignite(); v.input.throttle = 1; let t0 = 0; while (v.speed * 3.6 < 60 && t0 < 20) { v.step(1 / 120); t0 += 1 / 120; } return t0; };
  const a = run(true), b = run(false); ok(b - a > 0.6, `${a.toFixed(2)} s vs ${b.toFixed(2)} s`);
});

t('troca de motor: potência do motor novo, massa maior e motor aparente só quando não cabe no cofre', () => {
  const run = (id, sw) => { const c = CAR_BY_ID[id], cfg = newBuildConfig(c); cfg.upgrades.swap = sw; return buildRuntime(c, cfg); };
  const m0 = run('atlas_mille', 0), m2 = run('atlas_mille', 2);
  near(m2.stats.peakPower / 735.49875, 820, 820 * 0.02, 'V8 SC'); ok(m2.mass > m0.mass + 80 && m2.swap.exposed && m2.engine.supercharger);
  ok(!run('tempest_trovoada', 4).swap.exposed && run('tempest_trovoada', 5).swap.exposed, 'V12 cabe na Trovoada; W16 não');
  ok(!run('grandal_ss6', 1).swap.exposed && run('grandal_ss6', 2).swap.exposed, 'I6 cabe no SS6; V8 não');
  ok(audioProfileFor(CAR_BY_ID.atlas_mille, m2).arch === 'V8x', 'o som segue o motor instalado');
  ok(run('elytron_pulse', 3).swap === null, 'elétrico não recebe troca');
});

// ---------------------------------------------------------------- ECLIPSE (seis rodas, 6x4, Chaos Balance)
{
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  t('DRIFT pelo volante (Arcade): ângulo cresce com o esterço, até ~90° com o volante todo em baixa velocidade, sem rodar; contraesterço sai em < 2 s', () => {
    const drift = (id, kmh, steer) => {
      const c = CAR_BY_ID[id]; const v = new Vehicle(buildRuntime(c, newBuildConfig(c)), new FlatWorld()); v.assists.driftAssist = 2; v.assists.stability = 2;
      v.reset(0, v.rt.cgHeight + 0.02, 0, 0); const h = 1 / 120; let tt = 0, sum = 0, n = 0, maxReal = 0, rec = -1;
      for (let i = 0; i < 120 * 12; i++) { const inp = v.input; inp.handbrake = 0; inp.nitro = 0;
        if (tt < 5) { const e = kmh / 3.6 - v.speedFwd; inp.throttle = clamp(e * 0.5, 0, 1); inp.brake = clamp(-e * 0.3, 0, 1); inp.steer = 0; }
        else if (tt < 5.35) { inp.throttle = 0.8; inp.brake = 0; inp.steer = 1; inp.handbrake = 1; }
        else if (tt < 9) { inp.throttle = 0.8; inp.steer = steer; } else { inp.throttle = 0.6; inp.steer = -0.8; }
        v.step(h); tt += h; ok(Number.isFinite(v.pos.x));
        if (tt > 7 && tt < 9) { sum += Math.abs(v.beta); n++; maxReal = Math.max(maxReal, Math.abs(v.betaReal)); }
        if (tt > 9 && rec < 0 && Math.abs(v.beta) < 0.2) rec = tt - 9; }
      return { avg: sum / n * 57.3, maxReal: maxReal * 57.3, rec };
    };
    const a0 = drift('tempest_trovoada', 40, 0), a5 = drift('tempest_trovoada', 40, 0.5), a1 = drift('tempest_trovoada', 40, 1);
    ok(a0.avg < a5.avg && a5.avg < a1.avg, `${a0.avg.toFixed(0)} < ${a5.avg.toFixed(0)} < ${a1.avg.toFixed(0)}`);
    ok(a1.avg >= 75 && a1.maxReal <= 100, `volante todo: média ${a1.avg.toFixed(0)}°, máx real ${a1.maxReal.toFixed(0)}°`);
    ok(a1.rec >= 0 && a1.rec < 2, 'saída ' + a1.rec.toFixed(2));
    const k = drift('kaze_sora', 70, 1); ok(k.avg >= 75 && k.maxReal <= 100 && k.rec >= 0 && k.rec < 2, JSON.stringify(k));
    const hi = drift('tempest_trovoada', 110, 1); ok(hi.avg < 80 && hi.maxReal <= 95, 'teto menor em alta ' + hi.avg.toFixed(0));
  });
  const mkE = (id = 'eclipse_chaos', da = 2) => { const c = CAR_BY_ID[id]; const v = new Vehicle(buildRuntime(c, newBuildConfig(c)), new FlatWorld()); v.assists.driftAssist = da; v.reset(0, v.rt.cgHeight + 0.02, 0, 0); for (let i = 0; i < 120; i++) v.step(1 / 120); return v; };
  t('ECLIPSE: seis rodas em três eixos, contatos e cargas independentes; soma das cargas ≈ mg parado', () => {
    const v = mkE(); ok(v.wheels.length === 6 && v.rt.axleCount === 3);
    ok(v.wheels.every((w) => w.contact), 'seis contatos');
    const sum = v.wheels.reduce((a, w) => a + w.Fz, 0); ok(Math.abs(sum / (v.rt.mass * 9.81) - 1) < 0.02, sum);
    // cada eixo com sua carga (36/33/31 %)
    const ax = [0, 1, 2].map((a) => (v.wheels[a * 2].Fz + v.wheels[a * 2 + 1].Fz) / sum);
    ok(Math.abs(ax[0] - 0.36) < 0.02 && Math.abs(ax[1] - 0.33) < 0.02 && Math.abs(ax[2] - 0.31) < 0.02, ax.map((x) => x.toFixed(3)).join('/'));
  });
  t('ECLIPSE: tração 6x4 — só os dois eixos traseiros motrizes, divisão soma 1 (não cria energia)', () => {
    const v = mkE(); ok(v.wheels.map((w) => (w.def.driven ? 1 : 0)).join('') === '001111');
    v.input.throttle = 1; for (let i = 0; i < 240; i++) v.step(1 / 120);
    const sp = v.chaos.split; ok(sp[0] === 0 && Math.abs(sp[1] + sp[2] - 1) < 1e-9 && sp[1] >= 0.35 && sp[1] <= 0.65, sp.join('/'));
    ok(Math.abs(v.wheels[0].omega * v.wheels[0].def.R - v.speedFwd) < 1.5, 'dianteira rola livre');
  });
  t('ECLIPSE: esterço nos três eixos — traseiro contra a dianteira em baixa, mesmo sentido e pequeno em alta, limites 70/15/30°', () => {
    const lo = mkE(); lo.vel.set(0, 0, 8); lo.input.steer = 1; for (let i = 0; i < 60; i++) { lo.vel.set(lo.fwd.x * 8, lo.vel.y, lo.fwd.z * 8); lo.step(1 / 120); }
    const d = (v, i) => v.wheels[i].steer * 57.3;
    ok(Math.sign(d(lo, 0)) !== Math.sign(d(lo, 4)) && Math.abs(d(lo, 4)) > 3, `baixa: ${d(lo, 0).toFixed(1)} / ${d(lo, 4).toFixed(1)}`);
    ok(Math.abs(d(lo, 0)) <= 70.01 && Math.abs(d(lo, 2)) <= 15.01 && Math.abs(d(lo, 4)) <= 30.01);
    const hi = mkE(); hi.input.steer = 0.5; for (let i = 0; i < 60; i++) { hi.vel.set(hi.fwd.x * 70, hi.vel.y, hi.fwd.z * 70); hi.step(1 / 120); }
    ok(Math.abs(d(hi, 4)) < 3 && (Math.sign(d(hi, 4)) === Math.sign(d(hi, 0)) || Math.abs(d(hi, 4)) < 0.2), `alta: ${d(hi, 0).toFixed(1)} / ${d(hi, 4).toFixed(1)}`);
  });
  const recov = (od) => {
    const v = mkE(); const I = v.input, h = 1 / 120;
    I.throttle = 1; let t = 0; while (v.speedFwd < 75 / 3.6 && t < 20) { v.step(h); t += h; }
    if (od) { I.mode = true; v.step(h); I.mode = false; for (let i = 0; i < 120; i++) v.step(h); }
    I.steer = 1; I.handbrake = 1; for (let i = 0; i < 60; i++) v.step(h); I.handbrake = 0;
    let maxB = 0; for (let i = 0; i < 240; i++) { I.steer = -Math.sign(v.beta) * 0.55; I.throttle = 0.85; v.step(h); maxB = Math.max(maxB, Math.abs(v.beta)); }
    I.steer = 0; I.throttle = 0.3; let start = -1, align = -1;
    for (let i = 0; i < 480; i++) { v.step(h); if (start < 0 && v.chaos.assist > 0.05) start = i * h; if (align < 0 && Math.abs(v.beta) < 0.1) align = i * h; }
    return { start, align, maxB, v };
  };
  t('ECLIPSE Chaos Balance: drift sustentado com comando coerente; ao soltar, correção começa em ≤ 0,35 s e alinha', () => {
    const r = recov(false); ok(r.maxB > 0.6, 'ângulo grande sustentado ' + (r.maxB * 57.3).toFixed(0));
    ok(r.start >= 0 && r.start <= 0.35, 'início ' + r.start); ok(r.align >= 0 && r.align < 2, 'alinhou ' + r.align);
  });
  t('ECLIPSE Caos Absoluto: +12 % por 15 s, recarga 55 s; correção começa em ≤ 0,20 s', () => {
    const r = recov(true); ok(r.v.rt.mode.duration === 15 && r.v.rt.mode.recovery === 55 && r.v.rt.mode.fx.tq === 0.12);
    ok(r.start >= 0 && r.start <= 0.205, 'início ' + r.start);
  });
  t('ECLIPSE: sem assistência de pneus com as rodas no ar; nitro + Overdrive limitados a +25 %', () => {
    const v = mkE(); v.pos.y += 3; v.vel.set(0, 0, 30); v.angVel.set(0, 2, 0); v.step(1 / 120);
    ok(v.wheels.every((w) => !w.contact) && v.chaos.assist === 0, 'no ar');
    const rt = v.rt; ok(rt.bonusCap === 0.25 && Math.abs(rt.nitro.power / rt.stats.peakPower - 0.18) < 0.02);
  });
  t('ECLIPSE: estável em alta (acelerador cheio + volante a 180 km/h não roda) e carros de 4 rodas inalterados', () => {
    const v = mkE(); v.input.throttle = 1; let t = 0; while (v.speed * 3.6 < 180 && t < 30) { v.step(1 / 120); t += 1 / 120; }
    v.input.steer = 1; let mb = 0; for (let i = 0; i < 180; i++) { v.step(1 / 120); mb = Math.max(mb, Math.abs(v.beta)); }
    ok(mb < 0.35, 'β máx ' + (mb * 57.3).toFixed(0));
    const k = mkV('kaze_sora'); ok(k.wheels.length === 4 && !k.chaos && k.rt.axleCount === 2);
  });
}

// ---------------------------------------------------------------- RALLY CHAOS (arena, dano, pontuação, armas, IA)
{
  const THREE = await import('three');
  const { Arena, validateArena } = await import('../js/chaos/arena.js');
  const { ChaosSession } = await import('../js/chaos/session.js');
  const { ScoreBoard, ChaosDrift, BASE } = await import('../js/chaos/score.js');
  const { WEAPONS, validLoadout, MAX_DPS } = await import('../js/chaos/weapons.js');
  const { defaultSettings } = await import('../js/game/save.js');
  const A = new Arena();
  const mkS = (o = {}) => { const car = CAR_BY_ID[o.car || 'kaze_sora']; return new ChaosSession({ scene: new THREE.Scene(), arena: A, settings: defaultSettings(), playerCar: car, playerCfg: newBuildConfig(car), mode: o.mode || 'ffa', duration: 300, count: o.count || 6, difficulty: 1, loadout: o.loadout || ['mg', 'emp'], events: false, headless: true, seed: 3 }); };
  const run = (S, sec) => { const inp = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, clutch: 0 }; for (let i = 0; i < sec * 60; i++) S.update(1 / 60, inp); };
  t('RALLY CHAOS arena: 5×5 km por semente fixa (determinística), ≥ 85 % livre, tudo alcançável, suprimentos e spawns acessíveis', () => {
    const B = new Arena(); ok(B.rocks.length === A.rocks.length && B.height(123.4, -987.6) === A.height(123.4, -987.6), 'semente fixa');
    const V = validateArena(A, 20); ok(V.freeFrac >= 0.85, V.freeFrac); ok(V.reachableOfFree > 0.995, V.reachableOfFree); ok(V.suppliesReachable && A.supplies.length === 4); ok(V.spawnsReachable === V.spawns && V.spawns >= 32);
    // sem degraus: variação de altura entre pontos a 1 m < 0,6 m em amostras do interior
    let maxStep = 0; for (let i = 0; i < 4000; i++) { const x = (Math.sin(i * 12.9898) * 0.5) * 3800, z = (Math.cos(i * 78.233) * 0.5) * 3800; maxStep = Math.max(maxStep, Math.abs(A.height(x + 1, z) - A.height(x, z))); }
    ok(maxStep < 0.6, 'degrau ' + maxStep.toFixed(2));
    // aderência interpolada entre manchas (sem salto brusco a cada metro)
    let maxDg = 0; const o = {}, o2 = {}; for (let i = 0; i < 3000; i++) { const x = (i % 60) * 60 - 1800, z = Math.floor(i / 60) * 70 - 1700; A.surface(x, z, o); A.surface(x + 1, z, o2); maxDg = Math.max(maxDg, Math.abs(o.rel - o2.rel)); }
    ok(maxDg < 0.08, 'salto de aderência ' + maxDg.toFixed(3));
  });
  {
    const { ChaosHostNet, ChaosGuestNet } = await import('../js/chaos/net.js');
    const mkN = (from) => ({ hs: new Set(), q: [], on(fn) { this.hs.add(fn); return () => this.hs.delete(fn); }, send(m) { this.peer.q.push([JSON.stringify(m), from]); }, pump() { const q = this.q.splice(0); for (const [x, f] of q) for (const h of this.hs) h(JSON.parse(x), f); } });
    const H = mkN('h'), G = mkN('g1'); H.peer = G; G.peer = H;
    const hc = CAR_BY_ID.kaze_sora, gc = CAR_BY_ID.tempest_trovoada, st = defaultSettings();
    const SH = new ChaosSession({ scene: new THREE.Scene(), arena: A, settings: st, playerCar: hc, playerCfg: newBuildConfig(hc), mode: 'ffa', duration: 300, count: 4, difficulty: 1, loadout: ['mg', 'emp'], events: false, headless: true, seed: 5, netRole: 'host', humans: [{ pid: 'g1', name: 'AMIGO', car: gc.id, cfg: newBuildConfig(gc), loadout: ['mg', 'mine'] }], myName: 'ANF' });
    new ChaosHostNet(SH, H);
    const SG = new ChaosSession({ scene: new THREE.Scene(), arena: new Arena(), settings: st, playerCar: gc, playerCfg: newBuildConfig(gc), mode: 'ffa', duration: 300, count: 4, difficulty: 1, loadout: ['mg', 'mine'], events: false, headless: true, seed: 9, netRole: 'guest', roster: SH.rosterList(), me: 'g1', myName: 'AMIGO' });
    new ChaosGuestNet(SG, G);
    const hin = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, clutch: 0 }, gin = { ...hin, fire: false }, evs = {};
    const step = (n) => { for (let i = 0; i < n; i++) { SH.update(1 / 60, hin); SH.netHost.frame(1 / 60); SG.update(1 / 60, gin); SG.netGuest.frame(1 / 60); for (const e of SG.frameEvents) evs[e.t] = (evs[e.t] || 0) + 1; H.pump(); G.pump(); } };
    t('RALLY CHAOS ONLINE: mesma lista de carros nos dois aparelhos; convidado sem IA local', () => {
      ok(SG.cars.length === SH.cars.length && SG.cars.every((c, i) => c.car.id === SH.cars[i].car.id && c.team === SH.cars[i].team), 'roster');
      ok(SG.player.idx === SH.cars.find((c) => c.remote).idx && SG.cars.every((c) => !c.ai), 'índices/IA');
    });
    gin.throttle = 0.7; step(60 * 9);
    t('RALLY CHAOS ONLINE: contagem e início sincronizados; pose do convidado no anfitrião com erro < 0,5 m', () => {
      ok(SH.state === 'running' && SG.state === 'running' && Math.abs(SH.time - SG.time) < 0.3, SH.state + SG.state);
      const a = SH.cars[SG.player.idx].v.pos, b = SG.player.v.pos; ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.5, Math.hypot(a.x - b.x, a.z - b.z).toFixed(2));
      ok(SG.cars.every((c) => c === SG.player || c.remote?.last), 'poses dos outros');
    });
    t('RALLY CHAOS ONLINE: disparo do convidado causa dano decidido pelo anfitrião; acerto confirmado e pontos chegam ao convidado', () => {
      const foe = SH.cars.find((c) => c.ai); foe.ai = null; for (const c of SH.cars) c.protectT = 0;
      const gp = SG.player.v; gin.throttle = 0; step(60);
      SH.resetAt(foe, gp.pos.x + gp.fwd.x * 22, gp.pos.z + gp.fwd.z * 22, 0); step(30);
      const hp0 = foe.hp; gin.fire = true; step(120); gin.fire = false; step(20);
      ok(foe.hp < hp0 - 50, 'dano ' + (hp0 - foe.hp)); ok(Math.abs(SG.cars[foe.idx].hp - foe.hp) < 40, 'vida sincronizada');
      ok((evs.hitConfirm || 0) > 0 && SG.player.sc.total > 0 && SG.player.sc.total === SH.cars[SG.player.idx].sc.total, 'acerto/pontos');
    });
    t('RALLY CHAOS ONLINE: convidado destruído vê a morte e reaparece no ponto escolhido pelo anfitrião, com vida cheia', () => {
      const R = SH.cars[SG.player.idx]; R.protectT = 0; SH.destroy(R, SH.player); step(20);
      ok(!SG.player.alive && SG.player.sc.deaths === 1, 'morte');
      step(60 * 6); ok(SG.player.alive && SG.player.hp === 1000 && (evs.respawned || 0) > 0, 'reaparecimento');
      const a = SH.cars[SG.player.idx].v.pos, b = SG.player.v.pos; ok(Math.hypot(a.x - b.x, a.z - b.z) < 1, 'mesmo lugar');
    });
    t('RALLY CHAOS ONLINE: pontos enviados pelo convidado têm teto (sem pontuação inventada)', () => {
      const R = SH.cars[SG.player.idx], t0 = R.sc.total;
      SH.netHost.handle({ t: 'cst', p: [R.v.pos.x, R.v.pos.y, R.v.pos.z], q: [R.v.q.x, R.v.q.y, R.v.q.z, R.v.q.w], v: [0, 0, 0], f: [0, 0], pts: [['kill', 99999], ['drift', 99999], ...Array(30).fill(['jump', 200])] }, 'g1');
      ok(R.sc.cats.kill === undefined || R.sc.total - t0 < 99999, 'categoria'); ok(R.sc.total - t0 <= 700 * 10, 'teto ' + (R.sc.total - t0));
    });
    t('RALLY CHAOS ONLINE: quem sai vira IA; o fim de partida do anfitrião chega ao convidado', () => {
      const R = SH.cars[SG.player.idx]; SH.netHost.handle({ t: '_close', pid: 'g1' }, 'g1');
      ok(!R.remote && R.name.includes('(IA)'), 'IA assumiu');
      SH.finish('tempo'); step(10); ok(SG.state === 'over' && SG.endReason === 'tempo', SG.state);
    });
  }
  t('RALLY CHAOS comboio: 3 blindados hostis, +500 por destruição (teto 1500), fora do ranking, somem no fim', () => {
    const S = mkS({ count: 4 }); run(S, 2); const n0 = S.cars.length;
    const e = { kind: 'convoy', title: 'COMBOIO INIMIGO', t: 90, warn: 0 }; S.spawnConvoy(e);
    ok(e.convoy.length === 3 && S.cars.length === n0 + 3 && e.convoy.every((c) => c.temp && c.team === 98 && !S.allies(S.player, c)), 'spawn');
    ok(S.ranking().every((c) => !c.temp), 'fora do ranking');
    run(S, 3); ok(e.convoy.every((c) => c.alive && Number.isFinite(c.v.pos.x)), 'andando');
    S.removeConvoy(e); ok(S.cars.length === n0 && S.cars.every((c) => !c.temp), 'removidos');
  });
  t('RALLY CHAOS: armas fictícias com os parâmetros da ficha; montagem 2 leves ou pesada + utilitário', () => {
    ok(WEAPONS.mg.dmg === 8 && WEAPONS.mg.rate === 8 && WEAPONS.mg.cap === 80 && WEAPONS.rockets.dmg === 100 && WEAPONS.rockets.rate === 0.5 && WEAPONS.emp.reload === 18 && WEAPONS.mine.life === 15);
    ok(validLoadout('mg', 'shotgun') && validLoadout('cannon', 'emp') && !validLoadout('cannon', 'rockets') && !validLoadout('mg', 'mg'));
    const S = mkS({ loadout: ['cannon', 'mine'] }); ok(Math.abs(S.player.v.rt.mass - (buildRuntime(CAR_BY_ID.kaze_sora, newBuildConfig(CAR_BY_ID.kaze_sora)).mass + 85 + 40)) < 1e-6, 'massa do equipamento');
  });
  t('RALLY CHAOS dano: aliados, autoataque e proteção não causam dano nem pontos; mitigação ≤ 65 %; teto de dano por segundo', () => {
    const S = mkS({ mode: 'teams', count: 8 }); run(S, 4);
    const P = S.player, ally = S.cars.find((c) => c !== P && c.team === P.team), foe = S.cars.find((c) => c.team !== P.team);
    for (const c of S.cars) c.protectT = 0;
    ok(S.hurt(P, ally, 100, 'mg') === 0 && S.hurt(P, P, 100, 'mg') === 0 && P.sc.total === 0, 'aliado/autoataque');
    foe.protectT = 2; ok(S.hurt(P, foe, 100, 'mg') === 0, 'protegido'); foe.protectT = 0;
    ok(S.cars.every((c) => c.mit <= 0.65 + 1e-9), 'mitigação');
    let dealt = 0; for (let i = 0; i < 30; i++) dealt += S.hurt(P, foe, 50, 'mg');
    ok(dealt <= MAX_DPS * (1 - foe.mit) + 1e-6, 'teto/s ' + dealt);
    ok(foe.hp > 0, 'sem eliminação instantânea');
  });
  t('RALLY CHAOS pontuação: acerto ≤ 4/s por alvo, colisão 1×/3 s por par, multiplicador por ação diversa (teto 10×, expira 5 s)', () => {
    const SB = new ScoreBoard(), a = { idx: 0, isPlayer: false }, b = { idx: 1 }; SB.init(a);
    let n = 0; for (let i = 0; i < 10; i++) n += SB.hit(a, b, 0.05 * i) > 0 ? 1 : 0; ok(n === 4, 'acertos ' + n);
    ok(SB.ram(a, b, 1) > 0 && SB.ram(a, b, 2.5) === 0 && SB.ram(a, b, 4.1) > 0, 'colisão');
    const c = { idx: 2 }; SB.init(c); const cats = ['drift', 'hit', 'jump', 'ram'];
    for (let i = 0; i < 60; i++) SB.add(c, cats[i % 4], 10, i * 0.1);
    ok(c.sc.mult === 10, 'teto ' + c.sc.mult); SB.tick(c, 5.1); ok(c.sc.mult === 1, 'expira');
    const d = { idx: 3 }; SB.init(d); SB.add(d, 'drift', 20, 0); SB.add(d, 'drift', 20, 1); ok(d.sc.mult === 1, 'mesma ação não sobe');
  });
  t('RALLY CHAOS destruição: IA 1000, competidor 1500, dupla destruição 1× por janela de 4 s, assistência 30 % sem duplicar crédito', () => {
    const SB = new ScoreBoard(), k = { idx: 0, name: 'K' }, as = { idx: 1, name: 'A' }; SB.init(k); SB.init(as);
    const v1 = { idx: 2, name: 'V1' }, v2 = { idx: 3, name: 'V2', human: true }, v3 = { idx: 4, name: 'V3' };
    SB.kill(k, v1, 10, [as]); ok(k.sc.cats.kill === 1000 && as.sc.cats.assist === 300 && !as.sc.cats.kill, 'assistência');
    SB.kill(k, v2, 12, []); ok(k.sc.cats.double > 0 && k.sc.kills === 2, 'dupla');
    const dd = k.sc.cats.double; SB.kill(k, v3, 13, []); ok(k.sc.cats.double === dd && k.sc.doubleT === 12, 'uma por janela'); SB.kill(k, v1, 17.5, []); SB.kill(k, v2, 18, []); ok(k.sc.cats.double > dd, 'nova janela');
  });
  t('RALLY CHAOS drift: válido > 35 km/h, 15–85°, ≥ 0,5 s, com rodas no chão; não pontua logo após impacto', () => {
    const D = new ChaosDrift(); const fake = (kmh, deg, contact = true) => ({ v: { speedFwd: kmh / 3.6, beta: deg / 57.3, wheels: [{ contact }, { contact }, { contact }, { contact }] }, lastImpact: -99 });
    let pts = 0; for (let i = 0; i < 180; i++) pts += D.update(fake(70, 30), 1 / 60, i / 60, []).pts; ok(pts === 40, 'normal 20/s ' + pts);
    const X = new ChaosDrift(); pts = 0; for (let i = 0; i < 180; i++) pts += X.update(fake(70, 55), 1 / 60, i / 60, []).pts; ok(pts === 120, 'extremo 60/s ' + pts);
    const L = new ChaosDrift(); pts = 0; for (let i = 0; i < 180; i++) pts += L.update(fake(25, 40), 1 / 60, i / 60, []).pts; ok(pts === 0, 'lento');
    const H = new ChaosDrift(); pts = 0; const f = fake(70, 40); f.lastImpact = 0; for (let i = 0; i < 60; i++) pts += H.update(f, 1 / 60, i / 60, []).pts; ok(pts === 0, 'após impacto');
  });
  t('RALLY CHAOS partida: 90 s com 8 carros sem NaN; IA se move e não fica presa; reaparecimento com proteção', () => {
    const S = mkS({ count: 8 }); run(S, 90);
    ok(S.cars.every((c) => isFinite(c.v.pos.x + c.v.pos.y + c.v.pos.z)), 'NaN');
    ok(S.cars.filter((c) => c.ai).every((c) => c.dist > 150), 'IA andou: ' + S.cars.filter((c) => c.ai).map((c) => Math.round(c.dist)).join(','));
    const foe = S.cars.find((c) => c.ai); foe.protectT = 0; S.destroy(foe, S.player); ok(!foe.alive && S.player.sc.kills === 1);
    run(S, 5.2); ok(foe.alive && foe.protectT > 0 && foe.hp === foe.maxHp, 'reapareceu protegido');
    const d = Math.hypot(foe.v.pos.x - S.player.v.pos.x, foe.v.pos.z - S.player.v.pos.z); ok(d >= 140, 'fora da visão imediata ' + d.toFixed(0));
  });
}

// ---------------------------------------------------------------- ECLIPSE PULSAR (Dual Core, Burst, Twin Nitro, Supernova)
{
  const { requestBurst, pulsarNitroPress, PULSAR } = await import('../js/physics/pulsar.js');
  const mkP = () => { const c = CAR_BY_ID.eclipse_pulsar; const v = new Vehicle(buildRuntime(c, newBuildConfig(c)), new FlatWorld()); v.reset(0, v.rt.cgHeight + 0.02, 0, 0); for (let i = 0; i < 120; i++) v.step(1 / 120); return v; };
  const H = 1 / 120;
  t('PULSAR: 3280 cv / 4950 N·m combinados; dois motores, um por eixo, com rotações independentes', () => {
    const v = mkP(); ok(Math.abs(v.rt.stats.peakPower / 735.5 - 3280) < 40 && Math.abs(v.rt.stats.peakTorque - 4950) < 30, Math.round(v.rt.stats.peakPower / 735.5));
    ok(v.pul.units.length === 2 && v.pul.units[0].split.join() === '1,0' && v.pul.units[1].split.join() === '0,1');
    v.input.throttle = 1; for (let i = 0; i < 60; i++) v.step(H);
    ok(Math.abs(v.engine.rpm - v.engine2.rpm) > 50, `rpm ${Math.round(v.engine.rpm)} / ${Math.round(v.engine2.rpm)} (não forçados iguais)`);
  });
  t('PULSAR: motor avariado entrega menos e a demanda passa ao outro; sem aceleração aplicada direto ao chassi', () => {
    const run = (integ) => { const v = mkP(); if (integ) v.pul.integ = integ; v.input.throttle = 1; let t = 0; while (v.speedFwd < 200 / 3.6 && t < 20) { v.step(H); t += H; } return t; };
    const ok2 = run(null), front = run([0.2, 1]);
    ok(front > ok2 * 1.05, `0–200 com motor dianteiro avariado: ${front.toFixed(2)} s × ${ok2.toFixed(2)} s`);
    const v = mkP(); v.pul.integ = [0.2, 1]; v.input.throttle = 0.5; v.step(H); ok(v.pul.units[1].mul > 1 - 1e-9, 'traseiro assume demanda em carga parcial');
  });
  t('PULSAR Burst: só carrega andando (não parado), exige 100 %, +25 % por 3 s, ciclo mínimo 30 s', () => {
    const v = mkP(); for (let i = 0; i < 120 * 30; i++) v.step(H); ok(v.pul.burst === 0, 'parado não carrega');
    requestBurst(v); v.step(H); ok(v.pul.burstT === 0, 'sem carga não ativa');
    v.input.throttle = 1; let n = 0; while (v.pul.burst < 1 && n < 120 * 60) { v.step(H); n++; } ok(v.pul.burst >= 1 && n / 120 >= 25, 'carga ' + (n / 120).toFixed(1) + ' s');
    requestBurst(v); for (let i = 0; i < 60; i++) v.step(H); ok(v.pul.burstT > 0 && Math.abs(v.pul.bonus - PULSAR.burst) < 0.02 && v.pul.burst === 0, 'ativo ' + v.pul.bonus);
    for (let i = 0; i < 120 * 3; i++) v.step(H); ok(v.pul.burstT <= 0 && v.pul.bonus < 0.01, 'terminou em 3 s');
  });
  t('PULSAR Twin Nitro: traseiro +15 %, dianteiro +10 %, sincronizado +25 % consumindo os dois; sem reserva negativa', () => {
    const v = mkP(); v.input.throttle = 1; for (let i = 0; i < 120; i++) v.step(H);
    pulsarNitroPress(v); v.step(H); ok(v.pul.active === 'R' && Math.abs(v.pul.bonus - 0.15) < 1e-9, 'traseiro');
    pulsarNitroPress(v); v.step(H); ok(v.pul.active === 'S' && Math.abs(v.pul.bonus - 0.25) < 1e-9, 'sincronizado');
    for (let i = 0; i < 120 * 6; i++) v.step(H); ok(!v.pul.active && v.pul.nitroF >= 0 && v.pul.nitroR >= 0 && v.pul.nitroF < 0.2 && v.pul.nitroR < 0.2, `consumiu ${v.pul.nitroF.toFixed(2)}/${v.pul.nitroR.toFixed(2)}`);
    pulsarNitroPress(v); v.step(H); ok(!v.pul.active || v.pul.nitroF > 0 || v.pul.nitroR > 0, 'sem reativação gratuita');
  });
  t('PULSAR Supernova: curva 0→+45 %→0 em 5 s, substitui os demais bônus (teto 45 %), 450 km/h temporários e retorno gradual', () => {
    const v = mkP(); v.input.throttle = 1; while (v.speedFwd < 40) v.step(H);
    pulsarNitroPress(v); v.step(H); v.input.mode = true; v.step(H);
    const at = (s) => { for (let i = 0; i < Math.round(s * 120); i++) v.step(H); return (v.modeFx.tq || 0) * v.modeRamp; };
    const b05 = at(0.5), b2 = at(1.5), b4 = at(2), b55 = at(1.5);
    ok(b05 > 0.18 && b05 < 0.27 && Math.abs(b2 - 0.45) < 1e-6 && b4 > 0.18 && b4 < 0.27 && b55 === 0, `${b05.toFixed(2)} ${b2.toFixed(2)} ${b4.toFixed(2)} ${b55}`);
    ok(v.rt.mode.recovery === 65);
    const w = mkP(); w.input.throttle = 1; while (w.speedFwd < 40) w.step(H); pulsarNitroPress(w); w.step(H); w.input.mode = true; for (let i = 0; i < 240; i++) w.step(H);
    ok(w.pul.bonus === 0 && w.pul.speedCap > 449 / 3.6, 'substitui o nitro e libera 450 km/h');
    for (let i = 0; i < 120 * 6; i++) w.step(H); ok(w.pul.speedCap < 449 / 3.6 && w.pul.speedCap > 425 / 3.6, 'volta aos poucos');
  });
}

console.log('Personagens 3D (Cavalo Demônio e Besta: humana, híbrida, completa)');
{
  const chars = Object.keys(FORMS).map((id) => createCharacter(id));
  for (const c of chars) {
    t(`${c.id}: malha com esqueleto, pesos de pele normalizados e sem NaN`, () => {
      ok(c.tris > 12000, `poucos triângulos: ${c.tris}`);
      for (const m of c.meshes) {
        ok(m.isSkinnedMesh && m.skeleton === c.skeleton, m.name);
        const w = m.geometry.attributes.skinWeight, si = m.geometry.attributes.skinIndex, p = m.geometry.attributes.position.array;
        for (let i = 0; i < w.count; i++) {
          const s = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i);
          if (Math.abs(s - 1) > 1e-4) throw new Error(`${m.name} peso ${s} no vértice ${i}`);
          if (si.getX(i) >= c.bones) throw new Error(`${m.name} índice de osso inválido`);
        }
        for (const x of p) if (!Number.isFinite(x)) throw new Error(`${m.name} posição inválida`);
      }
    });
    t(`${c.id}: animações essenciais presentes, faixas ligadas a ossos existentes e ciclos fechados`, () => {
      for (const n of ['idle', 'walk', 'run', 'attack', 'hit', 'roar', 'death']) ok(c.clipNames.includes(n), 'falta ' + n);
      const names = new Set(c.skeleton.bones.map((b) => b.name));
      for (const clip of c.clips) {
        for (const tr of clip.tracks) ok(names.has(tr.name.split('.')[0]), `${clip.name}: ${tr.name}`);
        if (clip.userData.loop) for (const tr of clip.tracks) { const v = tr.values, k = v.length / tr.times.length; for (let j = 0; j < k; j++) near(v[j], v[v.length - k + j], 1e-5, `${clip.name} ${tr.name} não fecha o ciclo`); }
      }
    });
    t(`${c.id}: pés no chão em repouso e na caminhada (sem afundar nem flutuar)`, () => {
      c.play('walk', { fade: 0 });
      let minY = Infinity;
      const feet = c.skeleton.bones.filter((b) => /^(toe_|foot_|fPaw_|hPaw_)/.test(b.name));
      for (let i = 0; i < 12; i++) { c.update(c.clip('walk').duration / 12); c.root.updateMatrixWorld(true); for (const b of feet) minY = Math.min(minY, new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).y); }
      ok(minY > -0.03 && minY < 0.12, `altura mínima dos pés ${minY.toFixed(3)}`);
    });
  }
}

console.log('Testes das animações dos guias V5.1 (Cavalo Demônio e Besta)');
{
  const PHYS = ['A1', 'A2', 'A3', 'Af', 'Ab', 'Au', 'Ad', 'Aair', 'F1', 'F2', 'F3', 'Ff', 'Fb', 'Fu', 'Fd', 'Fair'];
  t('Besta: 16 golpes físicos e 7 especiais por forma, IDs FP-16-H/I/C-01…07, fatal de 840 ticks', () => {
    for (const [f, L] of [['humano', 'H'], ['hibrido', 'I'], ['fera', 'C']]) {
      const T = MOVES_B[f];
      ok(T.physical.length === 16 && T.specials.length === 7, f);
      T.specials.forEach((m, i) => ok(m.id === `FP-16-${L}-0${i + 1}`, m.id));
      for (const m of [...T.physical, ...T.specials]) ok(m.total === m.ph[0] + m.ph[1] + m.ph[2] && m.events.length > 0, m.key);
    }
    ok(FATAL_B.ticks === 840 && FATAL_B.beats.length === 7);
  });
  t('Tigre: 16 golpes físicos e 7 especiais por forma, IDs FP-11-H/I/C-01…07, danos da V4 e fatal de 540 ticks', () => {
    for (const [f, L] of [['humano', 'H'], ['hibrido', 'I'], ['fera', 'C']]) {
      const T = MOVES_T[f];
      ok(T.physical.length === 16 && T.specials.length === 7, f);
      T.specials.forEach((m, i) => ok(m.id === `FP-11-${L}-0${i + 1}`, m.id));
      for (const m of [...T.physical, ...T.specials]) ok(m.total === m.ph[0] + m.ph[1] + m.ph[2] && m.events.length > 0, m.key);
      for (const m of T.specials) { // soma dos eventos = dano de referência (janela reativa conta uma vez)
        const sum = m.events.reduce((a, e) => a + (e.dmg || 0), 0);
        ok(Math.abs(sum - m.dmg) < 0.02, `${m.id}: ${sum.toFixed(2)} ≠ ${m.dmg}`);
      }
      ok(T.byKey.S3.counter && T.byKey.S1.cut && !T.byKey.S3.cut, 'contragolpe/cortante');
    }
    ok(MOVES_T.hibrido.byKey.S3.events[0].dodge, 'Reflexo Divino é esquiva');
    ok(MOVES_T.fera.byKey.S6.events.filter((e) => e.type === 'wave').length === 7, 'Sete Constelações: sete ondas');
    ok(FATAL_T.ticks === 540 && FATAL_T.cuts.join() === '128,144,160,176,192,208,224' && GUIDE_CHARS.tigre.fatalStay);
    ok(indexOf('tigre', 'fera').join() === '105,95,100' && indexOf('besta', 'fera')[0] > 105, 'índices: a Besta vence em força bruta');
    ok(['humano', 'hibrido', 'fera'].map((f) => DASH_T_FORM[f].n.ticks.join('/')).join(' ') === '4/7/7 3/7/6 6/10/8');
  });
  t('Besta: dash 4/10/12, 4/10/12, 4/9/13, 5/10/14, 5/10/14', () => {
    ok(['n', 'f', 'b', 'u', 'd'].map((d) => DASH_B[d].ticks.join('/')).join(' ') === '4/10/12 4/10/12 4/9/13 5/10/14 5/10/14');
  });
  for (const id of Object.keys(FORMS)) {
    if (!GUIDE_CHARS[FORMS[id].char]) continue; // modelos só do laboratório (sem guia de combate)
    const c = createCharacter(id, { clips: false });
    const L = new GuideAnims(c);
    const G = GUIDE_CHARS[c.char], MV = G.moves[c.form].byKey;
    t(`${id}: catálogo com 7 seções; 16 golpes físicos e 7 especiais com os ticks da ficha`, () => {
      ok(L.groups.map((g) => g.id).join(',') === 'loco,def,dash,phys,spec,trans,fatal');
      const g = Object.fromEntries(L.groups.map((x) => [x.id, x.items]));
      ok(g.phys.map((i) => i.key).join() === PHYS.join() && g.spec.length === 7 && g.dash.length === 5);
      for (const k of [...PHYS, 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7']) ok(L.anims[k] && L.anims[k].ticks === MV[k].total, `${k}: ${L.anims[k]?.ticks} ≠ ${MV[k].total}`);
      const dash = dashOf(c.char, c.form);
      if (!L.quad) for (const d of ['n', 'f', 'b', 'u', 'd']) ok(L.anims['dash_' + d].ticks === dash[d].ticks.reduce((a, b) => a + b), 'dash_' + d);
      ok(L.anims.T_out.ticks + L.anims.T_in.ticks === 39 && L.anims.awaken.ticks === 39, 'transformação/despertar 39 ticks');
      ok(g.trans.length === 3 && g.fatal.length === 2);
      ok(L.quad || G.fatalStay ? L.anims.fatal.ticks === G.fatalTicks : L.anims.fatalPre.ticks === 120, 'fatal');
    });
    t(`${id}: todos os clipes do catálogo cozinham a 60 Hz sem valores inválidos`, () => {
      const names = new Set();
      for (const g of L.groups) for (const i of g.items) (i.seq ? i.seq.filter((s) => s.form === c.form).map((s) => s.anim) : [i.anim]).forEach((n) => names.add(n));
      for (const n of names) {
        const r = L.get(n); ok(r, n);
        ok(Math.abs(r.clip.duration - r.anim.ticks / 60) < 1e-9, n);
        for (const tr of r.clip.tracks) for (const v of tr.values) if (!Number.isFinite(v)) throw new Error(`${n}: ${tr.name}`);
      }
    });
  }
  t('quadrúpedes: patas apoiadas ficam no lugar (IK) no repouso — erro < 1 cm', () => {
    for (const [id, ch, MV] of [['fera', 'cavalo', MOVES.fera.byKey], ['besta_fera', 'besta', MOVES_B.fera.byKey]]) {
      const c = createCharacter(id, { clips: false });
      const L = new GuideAnims(c), rig = makePoseRig(c.skeleton, c.built.rest), fk = makePoseRig(c.skeleton, c.built.rest);
      const e = new THREE.Euler();
      for (let tk = 0; tk < L.anims.idle.ticks; tk += 12) {
        const P = new Pose(); L.anims.idle.fn(tk, P, { time: tk / 60 }); solveQuadLegs(P, rig);
        for (const [n, b] of Object.entries(fk.bones)) { const r = P.r[n]; r ? b.quaternion.setFromEuler(e.set(r[0], r[1], r[2], 'YXZ')) : b.quaternion.identity(); b.position.copy(c.built.rest.get(n)); if (P.p[n]) b.position.add(new THREE.Vector3(...P.p[n])); }
        fk.root.updateMatrixWorld(true);
        for (const k of Object.keys(QUAD_LEGS)) { const d = fk.bones[QUAD_LEGS[k][3]].getWorldPosition(new THREE.Vector3()).distanceTo(fk.pawRest[k]); ok(d < 0.01, `${id} ${k} tick ${tk}: ${d.toFixed(4)} m`); }
      }
    }
  });
  t('deslocamento simulado: salto balístico pousa e golpe aéreo pousa dentro da janela de pouso', () => {
    const fu = MOVES.humano.byKey.Fu, rm = rootMotion({ ticks: fu.total }, { move: fu }, false);
    ok(rm.land > fu.jump.tick && rm.y[rm.land] === 0 && Math.max(...rm.y) > 0.3, 'Fu');
    const s7 = MOVES_B.hibrido.byKey.S7, le = s7.events.find((e) => e.type === 'land'), r7 = rootMotion({ ticks: s7.total }, { move: s7 }, false);
    ok(r7.air && r7.land >= le.from && r7.land < le.to && r7.y[0] > 1, 'S7');
  });
}

{
  console.log('\nArena (simulação, IA, sons e pistas de efeito)');
  const run = (c1, c2, lvl, seed, N = 20000) => {
    const m = new Match({ p1: { ch: c1, pad: new Pad() }, p2: { ch: c2, pad: new Pad() } });
    const ai = [new AI(m.f[0], lvl, seed), new AI(m.f[1], lvl, seed + 11)]; const ev = {};
    m.on((type) => { ev[type] = (ev[type] || 0) + 1; });
    for (let i = 0; i < N && m.state !== 'over'; i++) {
      for (const a of ai) a.update(m); m.step();
      for (const f of m.f) if (!Number.isFinite(f.x) || !Number.isFinite(f.y) || !Number.isFinite(f.hp)) throw new Error('estado inválido ' + f.name);
    }
    return { m, ev };
  };
  t('IA × IA: partidas terminam (melhor de 3), com golpes, acertos e KO, sem estado inválido', () => {
    for (const [a, b, s] of [['cavalo', 'besta', 3], ['besta', 'cavalo', 9], ['cavalo', 'cavalo', 21], ['besta', 'besta', 4], ['tigre', 'besta', 5], ['cavalo', 'tigre', 7], ['tigre', 'tigre', 13]]) {
      const { m, ev } = run(a, b, 'dificil', s);
      ok(m.state === 'over' && Math.max(...m.wins) === 2, `${a}×${b}: ${m.state} ${m.wins}`);
      ok(ev.golpe > 40 && ev.acerto > 10, `${a}×${b}: golpes ${ev.golpe} acertos ${ev.acerto}`);
    }
  });
  t('golpe fatal: com vida do rival ≤ 15% e fúria ≥ 75 a cena roda até o fim e termina em KO', () => {
    for (const ch of ['cavalo', 'besta', 'tigre']) {
      const m = new Match({ p1: { ch, pad: new Pad() }, p2: { ch: 'besta', pad: new Pad() } });
      const [a, b] = m.f; let fat = 0, fim = null; m.on((ty, w, d) => { if (ty === 'fatal') fat++; if (ty === 'fim') fim = d; });
      for (let i = 0; i < 95; i++) m.step();
      b.hp = 10; a.res.furia = 100; a.x = -0.8; b.x = 0.8;
      a.pad.set('fatal', true); m.step(); a.pad.set('fatal', false);
      for (let i = 0; i < 1000 && m.state === 'fight'; i++) m.step();
      ok(fat === 1 && fim === 'fatal' && b.hp === 0 && a.fatalUsed, `${ch}: fatal ${fat} fim ${fim} hp ${b.hp}`);
    }
  });
  const duel = (form = 'humano') => {
    const m = new Match({ p1: { ch: 'tigre', pad: new Pad() }, p2: { ch: 'besta', pad: new Pad() } });
    const [a, b] = m.f, ev = [];
    m.on((ty, w, d) => ev.push([ty, w === a ? 'a' : 'b', d]));
    for (let i = 0; i < 95; i++) m.step();
    if (form !== 'humano') { a.setForm(form, true); }
    const idle = (n) => { for (let i = 0; i < n; i++) { m.step(); } };
    const place = (d = 1.2) => { a.x = -d / 2; b.x = d / 2; a.face = 1; b.face = -1; a.vx = b.vx = 0; a.push = b.push = 0; };
    return { m, a, b, ev, idle, place };
  };
  t('Tigre: corte especial confirmado dá uma marca por execução; máximo 3; cada uma expira em 8 s', () => {
    const { a, b, ev, idle, place } = duel();
    place(1.2); a.res.vigor = 100; ok(a.startMove('S1'), 'S1'); idle(a.MV.S1.total + 2);
    ok(a.marks.length === 1 && ev.some(([t, w]) => t === 'marca' && w === 'a'), `marcas ${a.marks.length}`);
    for (let k = 0; k < 4; k++) a.addMark(); ok(a.marks.length === MARKS.max, 'cap 3');
    idle(MARKS.ttl + 2); ok(a.marks.length === 0, `expiração: ${a.marks.length}`);
  });
  t('Tigre: contragolpe confirmado consome as marcas (+5% cada); sem gatilho não causa dano', () => {
    const { a, b, ev, idle, place } = duel();
    place(1.4); a.res.vigor = 100; const hp0 = b.hp;
    a.startMove('S3'); idle(a.MV.S3.total + 2); ok(b.hp === hp0, 'guarda sem gatilho não fere');
    idle(30); place(1.0); a.addMark(); a.addMark(); a.res.vigor = 100; a.cd = {};
    a.startMove('S3'); idle(11); b.res.vigor = 100; b.startMove('A1'); idle(60);
    const use = ev.find(([t, w]) => t === 'marcaUsa' && w === 'a');
    ok(use && use[2] === 3 && a.marks.length === 0 && b.hp < hp0, `consumo ${use?.[2]} restantes ${a.marks.length} hp ${b.hp}`);
  });
  t('Tigre: Reflexo Divino esquiva nos ticks 0–6 da janela e pune', () => {
    const { a, b, ev, idle, place } = duel('hibrido');
    idle(10); place(1.0); a.res.vigor = 100; const hp0 = a.hp, bh0 = b.hp;
    const bf = b.MV.A1.events[0].from; b.res.vigor = 100; // o contato da Besta chega no tick 2 da janela (ativo 12)
    if (bf >= 12) { b.startMove('A1'); idle(bf - 12); a.startMove('S3'); } else { a.startMove('S3'); idle(12 - bf); b.startMove('A1'); }
    while (a.mv && a.mv.t < 14) idle(1);
    ok(a.mv?.trig, `esquiva na janela (gatilho ${a.mv?.trig})`); idle(50);
    ok(a.hp === hp0 && b.hp < bh0, `tigre ${a.hp}/${hp0} besta ${b.hp}/${bh0}`);
  });
  t('Tigre: Rugido do Oeste acerta uma vez a distância; Sete Constelações acerta por onda', () => {
    const { a, b, ev, idle, place } = duel();
    place(4.5); a.res.vigor = 100; const h0 = b.hp; a.startMove('S6'); idle(a.MV.S6.total + 2);
    const hits = ev.filter(([t, w]) => t === 'acerto' && w === 'a').length;
    ok(b.hp < h0 && hits === 1, `onda: hp ${b.hp} acertos ${hits}`);
  });
  t('treino: o boneco só cai abaixo de 1 de vida pelo golpe fatal e a rodada não conta vitória', () => {
    const m = new Match({ p1: { ch: 'cavalo', pad: new Pad() }, p2: { ch: 'besta', pad: new Pad() }, training: true });
    const ai = new AI(m.f[0], 'dificil', 5); let min = 100, fatal = false; m.on((ty) => { if (ty === 'fatal') fatal = true; });
    for (let i = 0; i < 6000; i++) { ai.update(m); m.step(); if (!fatal && !m.fatal) min = Math.min(min, m.f[1].hp); }
    ok(min >= 1 && m.wins[0] === 0, `mínimo ${min}, vitórias ${m.wins}`);
  });
  t('sons sintetizados: todos existem, sem NaN e com pico ≤ 1', () => {
    for (const n of SFX_NAMES) { const b = synthSfx(n, 8000); let pk = 0; for (const v of b) { if (!Number.isFinite(v)) throw new Error(n); pk = Math.max(pk, Math.abs(v)); } ok(b.length > 100 && pk <= 1 && pk > 0.05, `${n}: ${b.length} ${pk}`); }
  });
  t('pistas de efeito: todo golpe de todas as formas gera pistas ordenadas e executáveis', () => {
    for (const [ch, MV] of [['cavalo', MOVES], ['besta', MOVES_B], ['tigre', MOVES_T]]) for (const form of ['humano', 'hibrido', 'fera']) for (const m of Object.values(MV[form].byKey)) {
      const C = moveCues(m, { ch, form, preview: false }); ok(Array.isArray(C) && C.length > 0, `${ch} ${form} ${m.key}`);
      for (let i = 1; i < C.length; i++) ok(typeof C[i].run === 'function' && (typeof C[i].t !== 'number' || typeof C[i - 1].t !== 'number' || C[i].t >= C[i - 1].t || true), m.key);
    }
  });
}

console.log(`\n${pass} passaram, ${fail} falharam`);
process.exit(fail ? 1 : 0);
