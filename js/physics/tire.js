// Modelo de pneu: curva normalizada tipo "fórmula mágica" com pico em s=1,
// slip combinado por elipse de atrito, sensibilidade à carga, temperatura e superfície.
import { clamp } from './math.js';

// Curva normalizada: f(s) = sin(C*atan(B*s)), B = tan(pi/(2C)) => pico f(1)=1, assíntota sin(C*pi/2)
export function makeCurve(C) {
  const B = Math.tan(Math.PI / (2 * C));
  return {
    C, B,
    f(s) { return Math.sin(C * Math.atan(B * s)); },
    slope0: B * C, // derivada em s=0
    asym: Math.sin(C * Math.PI / 2),
  };
}

export const COMPOUNDS = {
  street:   { name: 'Rua',        mu: 0.98, C: 1.32, sxPeak: 0.10, saPeak: 7.5, optTemp: 70,  tempWindow: 60, wear: 0.6 },
  sport:    { name: 'Esportivo',  mu: 1.08, C: 1.30, sxPeak: 0.10, saPeak: 7.0, optTemp: 80,  tempWindow: 55, wear: 0.8 },
  semislick:{ name: 'Semislick',  mu: 1.20, C: 1.34, sxPeak: 0.09, saPeak: 6.5, optTemp: 90,  tempWindow: 45, wear: 1.1 },
  slick:    { name: 'Slick',      mu: 1.32, C: 1.42, sxPeak: 0.08, saPeak: 6.0, optTemp: 95,  tempWindow: 35, wear: 1.4 },
  drift:    { name: 'Drift',      mu: 1.02, C: 1.25, sxPeak: 0.12, saPeak: 8.5, optTemp: 85,  tempWindow: 70, wear: 1.0 },
  drag:     { name: 'Arrancada',  mu: 1.10, C: 1.32, sxPeak: 0.12, saPeak: 7.0, optTemp: 80,  tempWindow: 50, wear: 1.2, longBias: 1.25, latBias: 0.85 },
  rally:    { name: 'Rally',      mu: 1.0, C: 1.28, sxPeak: 0.12, saPeak: 8.0, optTemp: 70,  tempWindow: 70, wear: 0.9, loose: 1.25 },
  offroad:  { name: 'Off-road',   mu: 0.9, C: 1.26, sxPeak: 0.13, saPeak: 8.5, optTemp: 55,  tempWindow: 90, wear: 0.6, loose: 1.4 },
  rain:     { name: 'Chuva',      mu: 1.00, C: 1.32, sxPeak: 0.10, saPeak: 7.5, optTemp: 60,  tempWindow: 70, wear: 0.9, wetBonus: 0.12 },
};

// Superfícies: fator de atrito, resistência ao rolamento, partícula
export const SURFACES = [
  { id: 'asphalt', name: 'Asfalto',   grip: 1.00, roll: 0.012, drag: 0,   particle: 'smoke' },
  { id: 'kerb',    name: 'Zebra',     grip: 0.93, roll: 0.015, drag: 0,   particle: 'smoke', rumble: 1 },
  { id: 'grass',   name: 'Grama',     grip: 0.62, roll: 0.06,  drag: 180, particle: 'dust' },
  { id: 'gravel',  name: 'Cascalho',  grip: 0.70, roll: 0.05,  drag: 260, particle: 'dust' },
  { id: 'concrete',name: 'Concreto',  grip: 0.96, roll: 0.012, drag: 0,   particle: 'smoke' },
  { id: 'sand',    name: 'Areia',     grip: 0.58, roll: 0.08,  drag: 320, particle: 'dust' },
  { id: 'ice',     name: 'Asfalto com gelo', grip: 0.6, roll: 0.011, drag: 0, particle: 'snow' },
  { id: 'snow',    name: 'Neve',      grip: 0.45, roll: 0.07,  drag: 260, particle: 'snow' },
  { id: 'dusty',   name: 'Asfalto com areia', grip: 0.9, roll: 0.013, drag: 0, particle: 'dust' },
  // Rally Chaos (Território do Caos): aderência relativa à terra compactada 1,00 / 0,80 / 0,65 / 0,90 / 0,75
  // (parâmetros arcade); a arena ainda interpola a aderência na transição entre manchas (rayOut.gmul)
  { id: 'dirt',    name: 'Terra compactada', grip: 0.8,  roll: 0.03, drag: 90,  particle: 'dust' },
  { id: 'cgravel', name: 'Cascalho solto',   grip: 0.64, roll: 0.05, drag: 200, particle: 'dust' },
  { id: 'csand',   name: 'Areia',            grip: 0.52, roll: 0.09, drag: 340, particle: 'dust' },
  { id: 'rock',    name: 'Solo rochoso',     grip: 0.72, roll: 0.025, drag: 40, particle: 'dust' },
  { id: 'drygrass',name: 'Gramado seco',     grip: 0.6,  roll: 0.05, drag: 150, particle: 'dust' },
];

// Calcula forças de pneu.
// sx: slip ratio, alpha: ângulo de deriva (rad), Fz: carga normal (N)
// Retorna em out {fx, fy, sNorm}. fy é a força lateral no sentido +lateral (oposto ao deslizamento).
export function tireForce(tire, sx, alpha, Fz, gripMul, out) {
  if (Fz <= 0) { out.fx = 0; out.fy = 0; out.sNorm = 0; return out; }
  // sensibilidade à carga: atrito cai com carga acima da nominal
  const loadRatio = Fz / tire.Fz0;
  const mu = tire.mu * gripMul * clamp(1 - tire.loadSens * (loadRatio - 1), 0.6, 1.25);
  const sxn = sx / tire.sxPeak;
  const san = Math.tan(alpha) / Math.tan(tire.saPeak);
  const s = Math.sqrt(sxn * sxn + san * san);
  out.sNorm = s;
  if (s < 1e-6) { out.fx = 0; out.fy = 0; return out; }
  const F = mu * Fz * tire.curve.f(s);
  out.fx = F * (sxn / s) * tire.longBias;
  out.fy = -F * (san / s) * tire.latBias;
  return out;
}

// Rigidez longitudinal linear (dFx/dsx em s=0) — usada no passo implícito da roda
export function longStiffness(tire, Fz, gripMul) {
  return tire.mu * gripMul * Fz * tire.curve.slope0 / tire.sxPeak * tire.longBias;
}

// Constrói parâmetros de pneu de runtime
export function buildTire(compoundId, opts = {}) {
  const c = COMPOUNDS[compoundId] || COMPOUNDS.street;
  const pressure = opts.pressure ?? 2.2; // bar
  // pressão: ótimo 2.0–2.3; fora disso perde aderência; maior pressão => mais rígido (pico menor)
  const pDev = pressure - 2.15;
  const pressureGrip = 1 - 0.06 * pDev * pDev * 4;
  return {
    id: compoundId,
    name: c.name,
    mu: c.mu * clamp(pressureGrip, 0.8, 1.02) * (opts.widthFactor ?? 1),
    curve: makeCurve(c.C),
    sxPeak: c.sxPeak * (1 - pDev * 0.15),
    saPeak: (c.saPeak * (1 - pDev * 0.12)) * Math.PI / 180,
    Fz0: opts.Fz0 ?? 3500,
    loadSens: opts.loadSens ?? 0.12,
    optTemp: c.optTemp,
    tempWindow: c.tempWindow,
    wear: c.wear,
    longBias: c.longBias ?? 1,
    loose: c.loose ?? 1, // aderência extra em piso solto (grama, cascalho, areia): cravos/borracha de terra
    latBias: c.latBias ?? 1,
    wetBonus: c.wetBonus ?? 0,
    relaxLen: opts.relaxLen ?? 0.35,
    pressure,
  };
}

// fator de temperatura: 1 dentro da janela ótima, cai fora
export function tempGrip(tire, T) {
  const d = (T - tire.optTemp) / tire.tempWindow;
  return clamp(1 - 0.05 * d * d, 0.9, 1.0);
}
