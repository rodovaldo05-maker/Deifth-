// OVERDRIVE — Balanceamento V6 dos carros originais (fichas V2 dos 5 primeiros, V3 dos 3 TEMPEST; Apocalipse e
// Caçador já seguem a ficha). Aplicado sobre os dados base SEM tocar no bloco `model` (arte protegida por hash).
// A forma de cada curva é preservada: o torque é escalado para o pico da ficha e a faixa de alta para a potência da
// ficha (P = T·ω), com transição suave entre o pico de torque e o pico de potência. Velocidade final, marcha final e
// arrasto foram ajustados por medição (tools/calibrate-catalog.mjs + bancada); limitadores eletrônicos removidos onde a
// ficha V3 pede velocidade livre. Nada impõe velocidade em corrida.
import { torqueCurve, baseTorque } from './catalog.js';

const CV = 735.49875;
const power = (t, r) => t * r * Math.PI / 30;

// escala a tabela (torque final, com pressão em regime) para pico de torque nm e potência cv
function reshape(table, nm, cv) {
  const P = cv * CV;
  let rT = table[0][0], tMax = 0, rP = table[0][0], pMax = 0;
  for (const [r, t] of table) { if (t > tMax) { tMax = t; rT = r; } if (power(t, r) > pMax) { pMax = power(t, r); rP = r; } }
  const kT = nm / tMax, kP = P / pMax;
  return table.map(([r, t]) => {
    const u = rP > rT ? Math.min(1, Math.max(0, (r - rT) / (rP - rT))) : r >= rP ? 1 : 0;
    const k = r <= rT ? kT : kT + (kP - kT) * u * u * (3 - 2 * u);
    return [r, Math.round(Math.min(t * k, nm))];
  });
}
// curva final do motor (com pressão em regime) a partir da tabela base e do turbo
function finalTable(e) {
  if (!e.turbo) return e.torque;
  const ss = (r) => { const x = Math.min(1, Math.max(0, (r - e.turbo.spoolStart) / Math.max(1, e.turbo.spoolFull - e.turbo.spoolStart))); return x * x * (3 - 2 * x); };
  return e.torque.map(([r, t]) => [r, t * (1 + e.turbo.gain * e.turbo.maxBoost * ss(r))]);
}

export const BALANCE_V6 = {
  atlas_mille: { cv: 135, nm: 174, note: 'V2: 135 cv / 174 N·m' },
  grandal_ss6: { cv: 165, nm: 305, note: 'V2: 165 cv / 305 N·m' },
  kaze_sora: { cv: 320, nm: 420, mass: 1320, layout: 'I6 2.5 turbo', cyl: 6, note: 'V2: I6 2.5 turbo, 320 cv / 420 N·m, 1320 kg' },
  corvara_taurion: { cv: 640, nm: 600, note: 'V2: 640 cv / 600 N·m' },
  aurex_tempesta: { cv: 1500, nm: 1600, mass: 1990, note: 'V2: 1500 cv / 1600 N·m, 1990 kg, 420 km/h' },
  tempest_trovoada: {
    cv: 1850, nm: 1650, tire: 'slick', price: 9800000, classTarget: 'X', top: 450, layout: 'Thunder Sovereign V12 8.0 biturbo',
    turbo: { maxBoost: 1.0, gain: 0.5, spoolStart: 1800, spoolFull: 4600, lagRate: 4 }, speedLimit: 0, final: 3.35, cd: 0.36,
    blurb: 'Cupê de capô longo e cabine recuada, seis faróis redondos e V12 8.0 biturbo de 1850 cv. Relâmpagos rápidos, tração traseira brutal; o mais rápido em velocidade sustentada da TEMPEST.',
    note: 'V3: V12 8.0 biturbo, 1850 cv / 1650 N·m, 1550 kg, RWD, 450 km/h, classe X, R$ 9,8 mi',
  },
  desordem_cacador: { cv: 1250, nm: 1380, tire: 'slick', note: 'V3 (ficha mantida); pneu slick de pista pela paridade S+ (tração traseira), pior na chuva' },
  tempest_estrondo: { cv: 1250, nm: 1850, price: 2800000, classTarget: 'S', top: 355, speedLimit: 0, final: null, cd: null, note: 'V3: 1250 cv / 1850 N·m, 2450 kg, AWD, 355 km/h, classe S, R$ 2,8 mi' },
  tempest_exorcista: { cv: 1200, nm: 1400, mass: 1750, price: 3500000, classTarget: 'S+', top: 390, speedLimit: 0, final: null, cd: null, note: 'V3: 1200 cv / 1400 N·m, 1750 kg, AWD adaptativa, 390 km/h, classe S+, R$ 3,5 mi' },
};

export function applyBalanceV6(cars, cal = {}) {
  for (const car of cars) {
    const b = BALANCE_V6[car.id]; if (!b) continue;
    const e = car.engine;
    if (b.turbo && !e.turbo) {
      // aspirado → biturbo (Trovoada V3): curva nova pela ficha, mantendo marcha lenta e corte
      const c = torqueCurve(b.nm, b.cv, e.redline, 'turbo', e.idle);
      e.turbo = { ...b.turbo }; e.torque = baseTorque(c.table, e.turbo);
      if (c.redline !== e.redline) { e.redline = c.redline; e.limiter = Math.round(c.redline * 1.03 / 50) * 50; }
    } else {
      e.torque = baseTorque(reshape(finalTable(e), b.nm, b.cv), e.turbo);
    }
    if (b.layout) e.layout = b.layout;
    if (b.cyl) e.cyl = b.cyl;
    if (b.mass) car.mass = b.mass;
    if (b.tire) car.tire = b.tire; // paridade: composto de pista nos especiais de tração traseira (contrapartida: chuva)
    if (b.price) car.price = b.price;
    if (b.classTarget) car.classTarget = b.classTarget;
    if (b.blurb) car.blurb = b.blurb;
    if (b.speedLimit === 0) delete car.speedLimit;
    const k = cal[car.id] || {};
    if (k.final ?? b.final) car.gearbox.final = k.final ?? b.final;
    if (k.cd ?? b.cd) car.aero.Cd = k.cd ?? b.cd;
    car.targets = { ...(car.targets || {}), cv: b.cv, nm: b.nm, ...(b.top ? { top: b.top } : {}) };
    car.balance = b.note;
    if (b.top) car.calibrate = true; // velocidade final da ficha: marcha final e Cd medidos (catalog_cal.js)
  }
  return cars;
}
