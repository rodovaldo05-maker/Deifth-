// OVERDRIVE — PartDefinition / BuildConfig -> RuntimeVehicle.
// Toda peça altera parâmetros físicos reais (massa, torque, rigidez, aero...). Sem bônus por etiqueta.
import { springRateFromFreq, criticalDamping, interpTable, G, DEG, clamp } from '../physics/math.js';
import { buildTire, COMPOUNDS } from '../physics/tire.js';
import { resolveMode } from './dna.js';
import { torqueCurve, baseTorque } from './catalog.js';

export const LEVELS = ['Original', 'Street', 'Sport', 'Racing', 'Extreme'];

export const UPGRADES = {
  // troca de motor: substitui o motor inteiro (curva, corte, cilindros, indução, massa). Se o motor for maior que o
  // cofre original (size > bay), o capô ganha uma abertura e o motor fica exposto (js/render/kits/mods.js).
  swap: {
    name: 'Troca de motor', icon: 'engine', desc: 'Substitui o motor. Motores maiores que o cofre saem pelo capô (abertura com o motor aparente), pesam mais e mudam o som.',
    levels: [
      { name: 'Original', price: 0 },
      { name: 'I6 3.0 biturbo', size: 2, cv: 520, nm: 650, redline: 7400, cyl: 6, layout: 'I6 3.0 biturbo (troca)', ind: 'turbo', kg: 175, price: 25000 },
      { name: 'V8 6.2 compressor', size: 3, cv: 820, nm: 950, redline: 6800, cyl: 8, layout: 'V8 6.2 com compressor (troca)', ind: 'sc', kg: 240, price: 60000 },
      { name: 'V10 5.2 aspirado', size: 3, cv: 640, nm: 600, redline: 8700, cyl: 10, layout: 'V10 5.2 aspirado (troca)', ind: 'na', kg: 230, price: 70000 },
      { name: 'V12 6.5 aspirado', size: 4, cv: 800, nm: 720, redline: 9000, cyl: 12, layout: 'V12 6.5 aspirado (troca)', ind: 'na', kg: 265, price: 120000 },
      { name: 'W16 8.0 quadriturbo', size: 5, cv: 1500, nm: 1600, redline: 7000, cyl: 16, layout: 'W16 8.0 quadriturbo (troca)', ind: 'turbo', kg: 420, price: 400000 },
    ],
  },
  engine: {
    name: 'Motor', icon: 'engine', desc: 'Comando, pistões forjados, cabeçote, admissão, escape e ECU.',
    levels: [
      { name: 'Original', torque: 1.0, rpm: 0, inertia: 1.0, mass: 0, price: 0 },
      { name: 'Street', torque: 1.06, rpm: 0, inertia: 0.95, mass: 0, price: 4000, note: 'Admissão + escape + ECU' },
      { name: 'Sport', torque: 1.14, rpm: 250, inertia: 0.9, mass: 4, price: 9500, note: 'Comando bravo, volante aliviado' },
      { name: 'Racing', torque: 1.26, rpm: 500, inertia: 0.8, mass: 8, price: 21000, note: 'Pistões forjados, cabeçote trabalhado' },
      { name: 'Extreme', torque: 1.40, rpm: 800, inertia: 0.72, mass: 12, price: 42000, note: 'Bloco reforçado, virabrequim de competição' },
    ],
  },
  turbo: {
    name: 'Indução', icon: 'turbo', desc: 'Turbo: mais pressão = mais torque, porém mais lag e entrada de potência mais tardia.',
    levels: [
      { name: 'Original', price: 0 },
      { name: 'Turbo pequeno', boost: 0.55, spool: [2000, 3300], lag: 3.2, mass: 14, price: 9000, scale: 1.2 },
      { name: 'Turbo médio', boost: 0.85, spool: [2600, 4000], lag: 2.5, mass: 18, price: 18000, scale: 1.45 },
      { name: 'Turbo grande', boost: 1.3, spool: [3400, 5000], lag: 1.7, mass: 24, price: 32000, scale: 1.75 },
      { name: 'Competição', boost: 1.8, spool: [3900, 5600], lag: 1.4, mass: 30, price: 55000, scale: 2.1 },
    ],
  },
  transmission: {
    name: 'Transmissão', icon: 'gearbox', desc: 'Trocas mais rápidas, menos perdas e relação final ajustável.',
    levels: [
      { name: 'Original', shift: 1.0, eff: 0, close: 0, price: 0 },
      { name: 'Sport', shift: 0.75, eff: 0.01, close: 0, price: 5000, note: 'Libera ajuste de relação final' },
      { name: 'Racing sequencial', shift: 0.45, eff: 0.02, close: 0.08, price: 16000 },
      { name: 'Competição', shift: 0.3, eff: 0.03, close: 0.12, price: 30000 },
    ],
  },
  brakes: {
    name: 'Freios', icon: 'brake', desc: 'Torque máximo, massa térmica e resistência a fadiga.',
    levels: [
      { name: 'Original', torque: 1.0, fade: 0, thermal: 1.0, mass: 0, price: 0 },
      { name: 'Sport ventilado', torque: 1.15, fade: 60, thermal: 1.15, mass: 2, price: 3500 },
      { name: 'Racing perfurado', torque: 1.32, fade: 150, thermal: 1.35, mass: 4, price: 9000 },
      { name: 'Carbono-cerâmica', torque: 1.48, fade: 380, thermal: 1.5, mass: -8, price: 26000 },
    ],
  },
  weight: {
    name: 'Redução de peso', icon: 'weight', desc: 'Bancos, acabamentos, vidros, compósitos. Reduz massa e baixa o CG.',
    levels: [
      { name: 'Original', mass: 0, cg: 0, price: 0 },
      { name: 'Street', mass: 0.03, cg: 0.004, price: 3000 },
      { name: 'Sport', mass: 0.06, cg: 0.008, price: 8000 },
      { name: 'Racing', mass: 0.10, cg: 0.012, price: 18000 },
      { name: 'Extreme', mass: 0.15, cg: 0.018, price: 36000 },
    ],
  },
  suspension: {
    name: 'Suspensão', icon: 'suspension', desc: 'Kits definem faixas de ajuste reais de altura, molas, amortecedores, barras e geometria.',
    levels: [
      { name: 'Original', price: 0 },
      { name: 'Esportiva', price: 4500, freqMul: 1.2, zeta: 1.1, ride: -25 },
      { name: 'Coilover regulável', price: 11000 },
      { name: 'Drift (esterçamento amplo)', price: 16000, steer: 58 },
      { name: 'Rally (curso longo)', price: 13000, travel: 0.05, ride: 35 },
      { name: 'Pneumática', price: 15000 },
    ],
  },
  aero: {
    name: 'Aerodinâmica', icon: 'aero', desc: 'Spoiler reduz sustentação; asa gera carga. Mais carga = mais arrasto.',
    levels: [
      { name: 'Original', price: 0 },
      { name: 'Spoiler traseiro', dClF: 0.0, dClR: 0.10, dCdA: 0.01, price: 2500 },
      { name: 'Kit Street (splitter + spoiler)', dClF: 0.08, dClR: 0.15, dCdA: 0.03, price: 6500 },
      { name: 'Asa GT regulável', dClF: 0.14, dClR: 0.40, dCdA: 0.08, wing: true, price: 14000 },
      { name: 'Time Attack', dClF: 0.30, dClR: 0.72, dCdA: 0.16, wing: true, price: 30000 },
    ],
  },
  nitro: {
    name: 'Nitro', icon: 'nitro', desc: 'Capacidade e potência do sistema de óxido nitroso.',
    levels: [
      { name: 'Original', dur: 1, pow: 1, price: 0 },
      { name: 'Street', dur: 1.3, pow: 1.15, price: 4000 },
      { name: 'Racing', dur: 1.6, pow: 1.3, price: 11000 },
      { name: 'Overdrive', dur: 2.0, pow: 1.5, price: 25000 },
    ],
  },
};

export const DIFFS = {
  stock: { name: 'Original do carro', price: 0 },
  open: { name: 'Aberto', type: 'open', preload: 0, lock: 0, price: 0 },
  lsd15: { name: 'Autoblocante 1.5 vias', type: 'lsd', preload: 100, lock: 0.4, price: 6000 },
  lsd2: { name: 'Autoblocante 2 vias', type: 'lsd', preload: 160, lock: 0.65, price: 9000 },
  welded: { name: 'Soldado (blocado)', type: 'locked', preload: 0, lock: 1, price: 1500 },
};

export const TIRE_PRICES = { street: 0, sport: 3000, semislick: 7000, slick: 12000, drift: 5000, drag: 6000, rain: 4000, rally: 5000, offroad: 4500 };

export function tierOf(car) { const p = car.priceOrig ?? car.price; return p >= 1e6 ? 6 : p >= 2e5 ? 3 : p >= 5e4 ? 1.5 : 1; }
export function partPrice(car, cat, level) {
  const L = UPGRADES[cat].levels[level];
  return Math.round((L?.price || 0) * tierOf(car) / 100) * 100;
}

// ---------- ajustes (tune) com unidades, faixas e efeito ----------
// Retorna o schema de ajustes disponível para a configuração atual
export function tuneSchema(car, cfg) {
  const kit = cfg.upgrades.suspension | 0;
  const coil = kit >= 2;
  const s = car.susp;
  const list = [];
  const add = (key, group, label, unit, min, max, step, def, desc) => list.push({ key, group, label, unit, min, max, step, def, desc, locked: min === max });
  // suspensão
  const rideMin = kit === 0 ? 0 : kit === 1 ? -25 : kit === 4 ? 0 : kit === 5 ? -90 : -70;
  const rideMax = kit === 0 ? 0 : kit === 1 ? -25 : kit === 4 ? 60 : kit === 5 ? 40 : 30;
  const rideDef = kit === 1 ? -25 : kit === 4 ? 35 : 0;
  add('rideF', 'Molas', 'Altura dianteira', 'mm', rideMin, rideMax, 1, rideDef, 'Desloca a altura de rodagem. Mais baixo reduz CG e curso de compressão disponível.');
  add('rideR', 'Molas', 'Altura traseira', 'mm', rideMin, rideMax, 1, rideDef, 'Rake (traseira mais alta) aumenta rotação em entrada de curva.');
  const fMul = kit === 1 ? 1.2 : 1;
  add('freqF', 'Molas', 'Frequência dianteira', 'Hz', coil ? 1.2 : s.freqF * fMul, coil ? 3.6 : s.freqF * fMul, 0.05, s.freqF * fMul, 'Rigidez na roda k=(2πf)²·m. Mais alto: menos rolagem, menos aderência em pisos irregulares.');
  add('freqR', 'Molas', 'Frequência traseira', 'Hz', coil ? 1.2 : s.freqR * fMul, coil ? 3.6 : s.freqR * fMul, 0.05, s.freqR * fMul, 'Traseira mais rígida que a dianteira solta a traseira (sobre-esterço).');
  add('preload', 'Molas', 'Pré-carga', 'N', 0, coil ? 2500 : 0, 50, 0, 'Força da mola na extensão máxima. Não muda a altura (compensada), limita o curso de extensão.');
  const zm = kit === 1 ? 1.1 : 1;
  add('bump', 'Amortecedores', 'Compressão (ζ)', 'ζ', coil ? 0.2 : s.zetaBump * zm, coil ? 1.0 : s.zetaBump * zm, 0.01, s.zetaBump * zm, 'Fração do amortecimento crítico na compressão (lenta). Rápida = 50% deste valor acima de 0,12 m/s.');
  add('reb', 'Amortecedores', 'Retorno (ζ)', 'ζ', coil ? 0.3 : s.zetaReb * zm, coil ? 1.3 : s.zetaReb * zm, 0.01, s.zetaReb * zm, 'Fração do amortecimento crítico no retorno. Controla oscilação após lombadas e transferência de carga.');
  add('arbF', 'Barras', 'Barra dianteira', 'N/mm', kit >= 1 ? 0 : s.arbF / 1000, kit >= 1 ? Math.max(40, s.arbF / 1000 * 2.5) : s.arbF / 1000, 0.5, s.arbF / 1000, 'Força proporcional à diferença de curso entre os lados. Mais rígida = mais subesterço.');
  add('arbR', 'Barras', 'Barra traseira', 'N/mm', kit >= 1 ? 0 : s.arbR / 1000, kit >= 1 ? Math.max(40, s.arbR / 1000 * 2.5) : s.arbR / 1000, 0.5, s.arbR / 1000, 'Mais rígida = traseira mais solta.');
  // geometria
  add('camberF', 'Geometria', 'Cambagem dianteira', '°', coil ? -6 : s.camberF - 0.5, coil ? 1 : s.camberF + 0.5, 0.1, s.camberF, 'Negativa melhora a lateral sob rolagem; excesso reduz frenagem/tração.');
  add('camberR', 'Geometria', 'Cambagem traseira', '°', coil ? -5 : s.camberR - 0.5, coil ? 1 : s.camberR + 0.5, 0.1, s.camberR, s.solidRear ? 'Eixo rígido: cambagem varia com a inclinação do eixo inteiro.' : 'Cambagem estática traseira.');
  add('toeF', 'Geometria', 'Convergência dianteira', '°', -1, 1, 0.05, s.toeF, 'Positivo = convergente (estável). Divergente melhora resposta de entrada.');
  add('toeR', 'Geometria', 'Convergência traseira', '°', -0.5, 1, 0.05, s.toeR, 'Convergente traseira estabiliza em alta; divergente solta a traseira.');
  add('caster', 'Geometria', 'Cáster', '°', coil ? 2 : s.caster, coil ? 10 : s.caster, 0.1, s.caster, 'Ganho de cambagem negativa na roda externa ao esterçar e retorno do volante.');
  add('ackermann', 'Geometria', 'Ackermann', '%', kit >= 3 ? 0 : car.steer.ackermann * 100, kit >= 2 ? 100 : car.steer.ackermann * 100, 1, car.steer.ackermann * 100, '100% = Ackermann ideal: cot(δe)-cot(δi)=bitola/entre-eixos. 0% = paralelo (bom para drift).');
  const sMax = kit === 3 ? 62 : car.steer.maxAngle;
  add('steerMax', 'Geometria', 'Esterçamento máximo', '°', kit >= 2 ? Math.min(28, car.steer.maxAngle) : car.steer.maxAngle, sMax, 0.5, kit === 3 ? 55 : car.steer.maxAngle, 'Ângulo máximo das rodas dianteiras. Kits de drift chegam a 60°+.');
  // freios / diferencial / transmissão
  add('brakeBias', 'Freios', 'Balanço de freio', '% diant.', 50, 80, 0.5, car.brakes.bias * 100, 'Mais traseira gira o carro na frenagem; travamento traseiro = instabilidade.');
  const d = resolveDiff(car, cfg);
  add('diffLock', 'Diferencial', 'Bloqueio (aceleração)', '%', d.type === 'lsd' ? 10 : d.lock * 100, d.type === 'lsd' ? 90 : d.lock * 100, 1, d.lock * 100, 'Torque transferido para a roda mais lenta proporcional ao torque de entrada.');
  add('diffPreload', 'Diferencial', 'Pré-carga', 'N·m', d.type === 'lsd' ? 0 : d.preload, d.type === 'lsd' ? 400 : d.preload, 5, d.preload, 'Bloqueio mínimo mesmo sem torque (desaceleração e transições).');
  const gl = cfg.upgrades.transmission | 0;
  add('finalDrive', 'Transmissão', 'Relação final', ':1', gl >= 1 ? car.gearbox.final * 0.75 : car.gearbox.final, gl >= 1 ? car.gearbox.final * 1.3 : car.gearbox.final, 0.01, car.gearbox.final, 'Maior = mais aceleração, menor velocidade final.');
  // pneus
  add('pressF', 'Pneus', 'Pressão dianteira', 'bar', 1.6, 2.9, 0.05, 2.2, 'Ótimo ~2,1–2,3 bar. Alta: resposta rápida e menos pico; baixa: aquece e deforma.');
  add('pressR', 'Pneus', 'Pressão traseira', 'bar', 1.6, 2.9, 0.05, car.drive === 'RWD' ? 2.3 : 2.2, 'Pressão traseira alta reduz aderência traseira (útil no drift).');
  // aero
  const aeroL = UPGRADES.aero.levels[cfg.upgrades.aero | 0];
  if (aeroL.wing) add('wingAngle', 'Aerodinâmica', 'Ângulo da asa', '°', 0, 15, 0.5, 6, 'Cada grau soma carga traseira e arrasto (curva calibrada, aproximação — não é CFD).');
  // turbo
  const hasTurbo = !!car.engine.turbo || (cfg.upgrades.turbo | 0) > 0;
  if (hasTurbo) {
    const mb = turboParams(car, cfg).maxBoost;
    add('boost', 'Motor', 'Pressão do turbo', 'bar', Math.round(mb * 0.5 * 100) / 100, Math.round(mb * 100) / 100, 0.05, Math.round(mb * 100) / 100, 'Pressão máxima pedida pela ECU.');
  }
  return list;
}

export function defaultTune(car, cfg) {
  const t = {};
  for (const p of tuneSchema(car, cfg)) t[p.key] = p.def;
  return t;
}

export function sanitizeTune(car, cfg) {
  const schema = tuneSchema(car, cfg);
  const t = cfg.tune || {};
  for (const p of schema) {
    if (typeof t[p.key] !== 'number' || !isFinite(t[p.key])) t[p.key] = p.def;
    t[p.key] = clamp(t[p.key], p.min, p.max);
  }
  cfg.tune = t;
  return t;
}

export function resolveDiff(car, cfg) {
  const id = cfg.upgrades.diff || 'stock';
  if (id === 'stock' || !DIFFS[id]) return { ...car.diff };
  const d = DIFFS[id];
  return { type: d.type, preload: d.preload, lock: d.lock };
}

// tamanho do cofre pelo motor original (1 = 3–4 cilindros … 5 = V16/W16); elétrico = 2 (sem motor a combustão)
export function bayOf(e) { if (e.electric) return 2; const c = e.cyl || 4; return c <= 4 ? 1 : c <= 6 ? 2 : c <= 10 ? 3 : c <= 12 ? 4 : 5; }
const ENGINE_KG = [0, 130, 175, 230, 265, 400];

function turboParams(car, cfg) {
  if (car.engine.electric) return null; // elétrico: sem sobrealimentação
  const lv = cfg.upgrades.turbo | 0;
  const L = UPGRADES.turbo.levels[lv];
  if (car.engine.turbo) {
    const t = car.engine.turbo;
    if (lv === 0) return { ...t };
    return { ...t, maxBoost: t.maxBoost * L.scale, spoolStart: t.spoolStart + lv * 250, spoolFull: t.spoolFull + lv * 350, lagRate: t.lagRate * (1 - lv * 0.1) };
  }
  if (lv === 0) return null;
  return { maxBoost: L.boost, gain: 0.55, spoolStart: L.spool[0], spoolFull: L.spool[1], lagRate: L.lag };
}

export function newBuildConfig(car) {
  const cfg = {
    carId: car.id, version: 1,
    upgrades: { swap: 0, engine: 0, turbo: 0, transmission: 0, brakes: 0, weight: 0, suspension: 0, aero: 0, nitro: 0, diff: 'stock', tires: car.tire, tireWidth: 0 },
    tune: {},
    paint: { color: car.model.paint, finish: car.model.finish, rim: car.model.rim.color, caliper: car.model.caliper, stripe: car.model.stripe, stripeColor: '#111318', number: 0, underglow: 'none', tint: 0.55 },
  };
  cfg.tune = defaultTune(car, cfg);
  return cfg;
}

// ---------- RuntimeVehicle ----------
export function buildRuntime(car, cfg) {
  const up = cfg.upgrades;
  const tune = sanitizeTune(car, cfg);
  const eL = UPGRADES.engine.levels[up.engine | 0];
  const tL = UPGRADES.turbo.levels[up.turbo | 0];
  const gL = UPGRADES.transmission.levels[up.transmission | 0];
  const bL = UPGRADES.brakes.levels[up.brakes | 0];
  const wL = UPGRADES.weight.levels[up.weight | 0];
  const sL = UPGRADES.suspension.levels[up.suspension | 0];
  const aL = UPGRADES.aero.levels[up.aero | 0];
  const nL = UPGRADES.nitro.levels[up.nitro | 0];
  const dims = car.dims;

  // massa por componentes
  const swapKg = (up.swap | 0) > 0 && !car.engine.electric ? UPGRADES.swap.levels[up.swap | 0].kg - ENGINE_KG[bayOf(car.engine)] : 0;
  let mass = car.mass * (1 - wL.mass) + swapKg + eL.mass + (tL.mass || 0) + bL.mass + (aL.wing ? 9 : aL.price ? 4 : 0) + (up.tireWidth | 0) * 4;
  const cg = car.cgHeight - wL.cg;
  const wf = car.weightFront;
  const wb = dims.wheelbase;
  // eixos: padrão 2 (dianteiro/traseiro); carros de 3 eixos (Eclipse) trazem car.axles com z relativo ao CG e carga estática
  const AX = car.axles || null;
  const a = AX ? AX[0].z : wb * (1 - wf), b = AX ? -AX[AX.length - 1].z : wb * wf;
  const L = dims.length, W = dims.width, H = dims.height;
  const inertia = {
    x: mass * (L * L + H * H) / 12 * 0.78,
    y: mass * (L * L + W * W) / 12 * 0.82,
    z: mass * (W * W + H * H) / 12 * 0.72,
  };

  // motor (troca de motor primeiro: o restante da preparação age sobre o motor instalado)
  const swL = UPGRADES.swap.levels[up.swap | 0];
  let srcEngine = car.engine, swap = null;
  const bay = bayOf(car.engine);
  if ((up.swap | 0) > 0 && !car.engine.electric) {
    const idle = 850, kind = swL.ind === 'na' ? 'na' : 'turbo';
    const c = torqueCurve(swL.nm, swL.cv, swL.redline, kind, idle);
    const t = swL.ind === 'turbo' ? { maxBoost: 1.0, gain: 0.5, spoolStart: Math.round(c.redline * 0.24), spoolFull: Math.round(c.redline * 0.45), lagRate: 3.5 }
      : swL.ind === 'sc' ? { maxBoost: 1.0, gain: 0.5, spoolStart: idle, spoolFull: Math.round(c.redline * 0.32), lagRate: 13 } : null;
    srcEngine = { ...car.engine, layout: swL.layout, cyl: swL.cyl, arch: undefined, idle, redline: c.redline, limiter: Math.round(c.redline * 1.03 / 50) * 50,
      torque: baseTorque(c.table, t), turbo: t, supercharger: swL.ind === 'sc' || undefined, inertia: +(0.1 + swL.cv / 7000).toFixed(3), friction: Math.round(20 + swL.cv / 18) };
    swap = { name: swL.name, size: swL.size, bay, exposed: swL.size > bay, ind: swL.ind, cyl: swL.cyl };
  }
  const turbo = turboParams({ ...car, engine: srcEngine }, cfg);
  if (turbo && typeof tune.boost === 'number' && !swap) turbo.maxBoost = tune.boost; // ajuste de pressão vale para o motor original
  const rpmAdd = eL.rpm;
  const tq = srcEngine.torque.map(([r, t]) => [r + rpmAdd * (r / srcEngine.redline), t * eL.torque]);
  const engine = {
    ...srcEngine, torque: tq, turbo,
    redline: srcEngine.redline + rpmAdd, limiter: srcEngine.limiter + rpmAdd,
    inertia: srcEngine.inertia * eL.inertia,
  };
  engine.shiftUp = engine.redline * 0.985;
  let peakT = 0, peakP = 0, peakPrpm = 0;
  for (let r = engine.idle; r <= engine.limiter; r += 50) {
    // pressão em regime com acelerador pleno (mesma rampa de spool da física)
    const sp = turbo ? (() => { const x = Math.min(1, Math.max(0, (r - turbo.spoolStart) / Math.max(1, turbo.spoolFull - turbo.spoolStart))); return x * x * (3 - 2 * x); })() : 0;
    const t = interpTable(tq, r) * (turbo ? 1 + turbo.maxBoost * turbo.gain * sp : 1);
    peakT = Math.max(peakT, t);
    const p = t * r * Math.PI / 30;
    if (p > peakP) { peakP = p; peakPrpm = r; }
  }

  // câmbio
  const gm = Math.pow(car.gearbox.ratios.reduce((x, y) => x * y, 1), 1 / car.gearbox.ratios.length);
  const ratios = car.gearbox.ratios.map((r) => r + (gm - r) * gL.close);
  const gearbox = { ...car.gearbox, ratios, final: tune.finalDrive, eff: Math.min(0.96, car.gearbox.eff + gL.eff), shiftTime: car.gearbox.shiftTime * gL.shift };

  // pneus
  const nW = AX ? AX.length * 2 : 4;
  const Fz0 = mass * G / nW;
  const widthF = 1 + (up.tireWidth | 0) * 0.04;
  const tireF = buildTire(up.tires, { pressure: tune.pressF, Fz0, widthFactor: widthF });
  const tireR = buildTire(up.tires, { pressure: tune.pressR, Fz0, widthFactor: widthF });

  // suspensão
  const s = car.susp;
  const travelAdd = sL.travel || 0;
  const wheels = [];
  const nRearW = nW - 2;
  for (let i = 0; i < nW; i++) {
    const axle = i >> 1, ax = AX ? AX[axle] : null;
    const front = axle === 0, left = i % 2 === 0;
    const wdef = front ? car.wheelF : car.wheelR;
    const mc = mass * (ax ? ax.load : front ? wf : 1 - wf) / 2;
    const freq = front ? tune.freqF : tune.freqR;
    const k = springRateFromFreq(mc, freq);
    const cc = criticalDamping(k, mc);
    const preload = Math.min(tune.preload || 0, mc * G * 0.9);
    const cStatic = (mc * G - preload) / k;
    const Lst = s.Lstatic + travelAdd * 0.5;
    const ride = (front ? tune.rideF : tune.rideR) / 1000;
    const mountY = -cg + wdef.R + Lst;
    const Lmax = Lst + cStatic + ride;
    const Lmin = Lst - (front ? s.bumpRoomF : s.bumpRoomR) - travelAdd * 0.5;
    const track = front ? dims.trackF : dims.trackR;
    wheels.push({
      front, left, axle, x: (left ? 1 : -1) * track / 2, /* +x = lado esquerdo */ z: ax ? ax.z : front ? a : -b, mountY,
      brakeShare: front ? 0.5 : 1 / nRearW, axleLoad: ax ? ax.load : front ? wf : 1 - wf, // fração do freio do eixo dianteiro/traseiro(s) por roda
      steerLimit: ax?.steerLimit ? ax.steerLimit * DEG : 0,
      R: wdef.R, width: wdef.width * widthF, Lmax, Lmin, travel: Lmax - Lmin, Lstatic: Lst, k, preload, cStatic,
      cBump: tune.bump * cc, cReb: tune.reb * cc, cBumpHS: tune.bump * cc * 0.5, cRebHS: tune.reb * cc * 0.5, knee: 0.12,
      driven: ax ? !!ax.driven : car.drive === 'AWD' || !!car.celeste || (car.drive === 'FWD' ? front : !front),
      steer: ax ? !!ax.steerLimit : front,
      camberStatic: (front ? tune.camberF : tune.camberR) * DEG,
      camberGain: (front ? s.camberGainF : s.camberGainR) * DEG, // °/m -> rad/m
      toe: (front ? tune.toeF : tune.toeR) * DEG,
      tire: front ? tireF : tireR,
      rollCenterH: front ? s.rollCenterF : s.rollCenterR,
      solidAxle: !front && !!s.solidRear,
      motionRatio: front ? s.motionRatioF : s.motionRatioR,
    });
  }
  const Rm = (car.wheelF.R + car.wheelR.R) / 2, wm = (car.wheelF.width + car.wheelR.width) / 2;
  const wheelInertia = 0.6 * (15 + wm * widthF * 60) * Rm * Rm + 0.35;

  // aero
  const aero = {
    CdA: car.aero.Cd * car.aero.A + (aL.dCdA || 0) + (aL.wing ? (tune.wingAngle || 0) * 0.006 : 0),
    ClAf: car.aero.ClAf + (aL.dClF || 0),
    ClAr: car.aero.ClAr + (aL.dClR || 0) + (aL.wing ? (tune.wingAngle || 0) * 0.025 : 0),
    copY: 0.1, groundEffect: car.aero.groundEffect || 0,
    active: !!car.aero.active,
  };
  if (car.aero.active) Object.assign(aero, {
    wingBase: car.aero.wingBase, wingHigh: car.aero.wingHigh, wingLow: car.aero.wingLow, wingBrake: car.aero.wingBrake,
    wingRate: car.aero.wingRate, activeSpeed: car.aero.activeSpeed, wingClPerDeg: car.aero.wingClPerDeg, wingCdPerDeg: car.aero.wingCdPerDeg, drs: car.aero.drs,
  });

  const diff = resolveDiff(car, cfg);
  if (diff.type === 'lsd') { diff.lock = tune.diffLock / 100; diff.preload = tune.diffPreload; }

  const ohR = L - wb - dims.ohF;
  const front = a + dims.ohF, rear = -(b + ohR);
  const yb = -cg + dims.clearance, yt = -cg + H * 0.94;

  const out = {
    id: car.id, name: `${car.maker} ${car.name}`,
    mass, inertia, cgHeight: cg, wheelbase: wb, a, b, trackF: dims.trackF, trackR: dims.trackR,
    bodyRearZ: rear, bodyFrontZ: front,
    box: { x: W / 2 * 0.97, y: (yt - yb) / 2, y0: (yt + yb) / 2, z: (front - rear) / 2 * 0.98, z0: (front + rear) / 2 },
    wheels, wheelInertia, axleCount: nW / 2,
    axleDrive: AX ? (() => { const d = AX.map((x) => (x.driven ? 1 : 0)), n = d.reduce((p, q) => p + q, 0); return d.map((x) => x / n); })() : null,
    chaos: car.chaos || null, bonusCap: car.bonusCap || 0, dual: car.dual || null, aiGrip: car.aiGrip || 1,
    arbF: tune.arbF * 1000, arbR: tune.arbR * 1000,
    engine, gearbox, drive: car.drive, awdFront: car.awdFront ?? 0.35, diff,
    clutchMax: peakT * 1.7,
    brakes: { maxTorque: car.brakes.maxTorque * bL.torque, bias: tune.brakeBias / 100, handbrake: car.brakes.handbrake, thermalMass: car.brakes.thermalMass * bL.thermal, fadeTemp: car.brakes.fadeTemp + bL.fade, cooling: car.brakes.cooling },
    steer: { ...car.steer, maxAngle: tune.steerMax * DEG, ackermann: tune.ackermann / 100, caster: tune.caster * DEG },
    aero,
    nitro: { power: car.nitro.power * nL.pow * (1 + (eL.torque - 1) * 0.5), duration: car.nitro.duration * nL.dur, ramp: car.nitro.ramp || 0, dual: !!car.nitro.dual },
    speedLimit: car.speedLimit || 0,
    tcs: car.electronics?.tcs || null,
    celeste: car.celeste || null,
    vector: car.electronics?.vector || 1, driftControl: car.electronics?.driftControl || 0,
    swap,
    armor: car.armor ?? 1, // blindagem: fator de acúmulo de dano (1 = normal)
    stats: { peakTorque: peakT, peakPower: peakP, peakPowerRpm: peakPrpm, mass },
  };
  // Dual Core (Pulsar): a curva é de cada motor; potência e torque exibidos são os combinados
  if (car.dual) { out.stats.peakTorque *= car.dual.count; out.stats.peakPower *= car.dual.count; }
  // modo de desempenho da fabricante (só se o equipamento instalado suportar)
  out.mode = resolveMode(car, out);
  return out;
}

// Verificações da oficina: interferência e curso
export function buildWarnings(car, cfg) {
  const rt = buildRuntime(car, cfg);
  const out = [];
  for (const w of [rt.wheels[0], rt.wheels[2]]) {
    const bumpRoom = (w.Lmax - w.cStatic) - w.Lmin;
    const axle = w.front ? 'dianteiro' : 'traseiro';
    if (bumpRoom < 0.03) out.push({ level: 'error', text: `Curso de compressão insuficiente no eixo ${axle} (${(bumpRoom * 1000).toFixed(0)} mm): batente constante.` });
    else if (bumpRoom < 0.05) out.push({ level: 'warn', text: `Pouco curso de compressão no eixo ${axle} (${(bumpRoom * 1000).toFixed(0)} mm). Pode bater em zebras.` });
    const ride = w.front ? cfg.tune.rideF : cfg.tune.rideR;
    if (ride < -45) out.push({ level: 'warn', text: `Pneu ${axle} próximo do paralama (altura ${ride} mm): risco de interferência em compressão.` });
    if (w.cStatic > (w.Lmax - w.Lmin) * 0.8) out.push({ level: 'warn', text: `Mola ${axle} muito macia para o curso disponível.` });
  }
  const groundClear = car.dims.clearance + Math.min(cfg.tune.rideF, cfg.tune.rideR) / 1000;
  if (groundClear < 0.07) out.push({ level: 'warn', text: `Altura livre do solo ${(groundClear * 1000).toFixed(0)} mm: o assoalho pode raspar em lombadas.` });
  return out;
}

export { COMPOUNDS };
