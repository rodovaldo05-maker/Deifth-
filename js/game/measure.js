// OVERDRIVE — Testes medidos pela física (mundo plano padronizado, 25 °C, sem vento):
// 0–100, 0–200, 100–200, 402 m, velocidade final, frenagem 100–0, aceleração lateral máxima (skidpad).
// Índices 0–100, PI, classe e especializações derivam desses números + componentes (fórmulas documentadas).
import { Vehicle } from '../physics/vehicle.js';
import { FlatWorld } from '../world/flatWorld.js';
import { buildRuntime } from '../data/parts.js';
import { clamp, interpTable } from '../physics/math.js';

const DT = 1 / 120;
const ASSISTS = { abs: true, tcs: true, autoGear: true, steerAssist: 1, driftAssist: 0, stability: 0 };

function fresh(rt) {
  const v = new Vehicle(rt, new FlatWorld());
  v.assists = { ...ASSISTS };
  v.reset(0, rt.cgHeight + 0.02, 0, 0);
  for (let i = 0; i < 120; i++) v.step(DT);
  for (const w of v.wheels) w.tTemp = w.def.tire.optTemp; // condição padronizada: pneus na temperatura ideal
  return v;
}

export function measure(car, cfg) {
  const rt = buildRuntime(car, JSON.parse(JSON.stringify(cfg)));
  const out = {};
  // aceleração
  {
    const v = fresh(rt);
    v.input.throttle = 1;
    let t = 0, dist = 0, prevV = 0, top = 0, stall = 0;
    let t100 = null, t200 = null, t100s = null, q = null;
    while (t < 90) {
      v.step(DT); t += DT; dist += v.speed * DT;
      const k = v.speed * 3.6;
      if (t100 === null && k >= 100) t100 = t;
      if (t200 === null && k >= 200) t200 = t;
      if (q === null && dist >= 402.3) q = { t, v: k };
      top = Math.max(top, k);
      if (k - prevV < 0.004 && t > 10) { stall += DT; if (stall > 4) break; } else stall = 0;
      prevV = k;
    }
    out.t0_100 = t100; out.t0_200 = t200; out.t100_200 = t100 !== null && t200 !== null ? t200 - t100 : null;
    out.quarter = q; out.top = top;
  }
  // frenagem 100–0
  {
    const v = fresh(rt);
    v.input.throttle = 1;
    let guard = 0;
    while (v.speed * 3.6 < 100 && guard++ < 6000) v.step(DT);
    v.input.throttle = 0; v.input.brake = 1;
    let d = 0, t = 0;
    while (v.speed > 0.3 && t < 15) { v.step(DT); d += v.speed * DT; t += DT; }
    out.brake100 = d;
  }
  // skidpad: esterço fixo, velocidade crescente; máx. aceleração lateral estável
  {
    const v = fresh(rt);
    v.assists.tcs = true;
    v.input.steer = 0.22;
    let maxLat = 0, t = 0;
    while (t < 40) {
      v.input.throttle = clamp(0.25 + t * 0.012, 0, 0.8);
      v.step(DT); t += DT;
      if (Math.abs(v.beta) < 0.14 && v.speed > 8) maxLat = Math.max(maxLat, Math.abs(v.speed * v.yawRate));
      if (Math.abs(v.beta) > 0.5) break;
    }
    out.latG = maxLat / 9.81;
  }
  out.stats = rt.stats;
  out.rt = rt;
  return out;
}

export const CLASSES = [['D', 0], ['C', 350], ['B', 450], ['A', 540], ['S', 660], ['S+', 760], ['X', 810]];

export function ratings(car, cfg, m) {
  const rt = m.rt;
  const sc = (x) => Math.round(clamp(x, 0, 1) * 100);
  const accel = sc((13 - (m.t0_100 ?? 13)) / (13 - 2.4));
  const speed = sc((m.top - 150) / (430 - 150));
  const braking = sc((48 - m.brake100) / (48 - 28));
  const grip = sc((m.latG - 0.7) / (1.45 - 0.7));
  const wheelT = interpTable(rt.engine.torque, rt.engine.redline * 0.55) * (rt.engine.turbo ? 1 + rt.engine.turbo.maxBoost * rt.engine.turbo.gain : 1) * rt.gearbox.ratios[0] * rt.gearbox.final / rt.wheels[2].R;
  const explosion = sc(0.6 * accel / 100 + 0.4 * clamp(wheelT / (rt.mass * 9.81) / 1.6, 0, 1));
  const driveF = rt.drive === 'RWD' ? 1 : rt.drive === 'AWD' ? 0.75 * (1 - rt.awdFront) + 0.1 : 0.15;
  const p2w = rt.stats.peakPower / 745.7 / (rt.mass / 1000);
  const lock = rt.diff.type === 'locked' ? 1 : rt.diff.type === 'lsd' ? rt.diff.lock : 0;
  // valores de apresentação da ficha (car.uiRatings) só para atributos que as fórmulas genéricas de 4 rodas não
  // enxergam (ex.: três eixos com esterço traseiro e Chaos Balance); medidas físicas nunca são substituídas
  const ov = (k, v) => (car.uiRatings && car.uiRatings[k] != null ? car.uiRatings[k] : v);
  const drift = ov('drift', 0) || sc(driveF * (0.4 * clamp(rt.steer.maxAngle * 57.3 / 60, 0, 1) + 0.35 * clamp(p2w / 320, 0, 1) + 0.25 * lock + 0.1));
  const wf = car.weightFront;
  const control = ov('controle', 0) || sc(0.45 * (1 - Math.abs(wf - 0.47) * 3) + 0.3 * (1 - clamp((rt.cgHeight - 0.4) / 0.2, 0, 1)) + 0.25 * grip / 100);
  const agility = ov('agilidade', 0) || sc(0.6 * clamp((1900 - rt.mass) / 1000, 0, 1) + 0.4 * clamp((2.95 - rt.wheelbase) / 0.6, 0, 1));
  const endurance = sc(0.5 * clamp(rt.brakes.thermalMass / 22000, 0, 1) + 0.5 * clamp((rt.brakes.fadeTemp - 400) / 600, 0, 1));
  const nitro = sc(rt.nitro.power * rt.nitro.duration / rt.mass / 450);
  const stability = ov('estabilidade', 0) || sc(0.4 * speed / 100 + 0.3 * clamp((rt.aero.ClAf + rt.aero.ClAr + 0.2) / 1.2, 0, 1) + 0.3 * control / 100);
  const offroad = sc(clamp((rt.wheels[0].travel - 0.12) / 0.15, 0, 1) * 0.6 + clamp((car.dims.clearance - 0.08) / 0.12, 0, 1) * 0.4);
  const idx = { velocidade: speed, aceleracao: accel, explosao: explosion, controle: control, drift, aderencia: grip, frenagem: braking, resistencia: endurance, agilidade: agility, estabilidade: stability, nitro };
  const PI = Math.round(100 + 9 * (0.3 * accel + 0.25 * speed + 0.2 * braking + 0.25 * grip));
  let cls = 'D'; for (const [c, min] of CLASSES) if (PI >= min) cls = c;
  const spec = {
    Controle: 0.6 * control + 0.4 * stability,
    Explosão: explosion,
    Drift: drift,
    Velocidade: 0.7 * speed + 0.3 * stability,
    Aderência: 0.6 * grip + 0.4 * braking,
    Resistência: endurance * 0.9,
    'Off-road': offroad * 0.55,
    Impulso: nitro * 0.85,
    Técnico: 0.7 * agility + 0.3 * control,
  };
  const vals = Object.values(spec);
  spec.Equilíbrio = (vals.reduce((a, b) => a + b, 0) / vals.length) * 1.15 - (Math.max(...vals) - Math.min(...vals)) * 0.15;
  const sorted = Object.entries(spec).sort((a, b) => b[1] - a[1]);
  return { idx, PI, cls, primary: sorted[0][0], secondary: sorted[1][0], spec };
}

// cache por hash da configuração
const cache = new Map();
export function measureCached(car, cfg) {
  const key = car.id + JSON.stringify(cfg.upgrades) + JSON.stringify(cfg.tune);
  if (cache.has(key)) return cache.get(key);
  const m = measure(car, cfg);
  const r = { m, r: ratings(car, cfg, m) };
  cache.set(key, r);
  return r;
}

// curva do dinamômetro (motor; rodas = motor × eficiência da transmissão)
export function dynoCurve(rt) {
  const e = rt.engine, pts = [];
  for (let r = e.idle; r <= e.limiter; r += 100) {
    const t = interpTable(e.torque, r) * (e.turbo ? 1 + e.turbo.maxBoost * e.turbo.gain * clamp((r - e.turbo.spoolStart) / (e.turbo.spoolFull - e.turbo.spoolStart), 0, 1) : 1);
    pts.push({ rpm: r, torque: t, power: t * r * Math.PI / 30, wheelPower: t * r * Math.PI / 30 * rt.gearbox.eff });
  }
  return pts;
}

// Modo da fabricante: mesma prova com o modo desligado e ligado (3 s a partir de v0, condição padronizada).
// Retorna a variação medida de aceleração, apoio e arrasto — o que o equipamento realmente entrega.
const modeCache = new Map();
export function measureMode(car, cfg, v0 = 60) {
  const key = car.id + v0 + JSON.stringify(cfg.upgrades) + JSON.stringify(cfg.tune);
  if (modeCache.has(key)) return modeCache.get(key);
  const rt = buildRuntime(car, JSON.parse(JSON.stringify(cfg)));
  if (!rt.mode.id || rt.mode.unavailable) return null;
  const run = (on) => {
    const v = fresh(rt);
    v.input.throttle = 1;
    let g = 0; while (v.speed * 3.6 < v0 && g++ < 120 * 60) v.step(DT);
    if (on) v.requestMode();
    const s0 = v.speed; let t = 0, cd = 0, cl = 0, n = 0;
    while (t < 3) { v.step(DT); t += DT; const q = Math.max(1, v.speed * v.speed); cd += v.aero.drag / q; cl += (v.aero.downF + v.aero.downR) / q; n++; }
    return { acc: (v.speed - s0) / 3, cd: cd / n, cl: cl / n };
  };
  const off = run(false), on = run(true);
  const r = { v0, acc: on.acc / off.acc - 1, cd: on.cd / off.cd - 1, cl: off.cl > 1e-6 ? on.cl / off.cl - 1 : 0 };
  modeCache.set(key, r);
  return r;
}
