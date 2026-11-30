// OVERDRIVE — ECLIPSE (veículo 57). Ficha OVERDRIVE_ECLIPSE_Ficha_Balanceada_2 + manual de componentes (seção 12).
// Eclipse Chaos V8 6,8 L, 1920 cv, 3050 N·m, 1820 kg; sequencial de 8; tração 6x4 (dois eixos traseiros motrizes);
// seis rodas em três eixos com esterço nos três (70/15/30°, encolhendo com a velocidade); Chaos Balance
// (js/physics/eclipse.js); aerofólio retrátil; nitro +18 % por 8 s; teto de bônus somados +25 %.
// Dados mecânicos da arte; o resto são propostas de balanceamento ajustadas por medição (docs/eclipse_relatorio.md).

import { baseTorque, scaleTemplate, tplFrom } from './catalog.js';

const CV = 735.49875;
const tireR = (w, p, rim) => +((rim * 25.4 / 2 + w * p / 100) / 1000).toFixed(3);

// carroceria inspirada num sedã clássico de dois volumes arredondado, alongada e baixa (desenho próprio):
// [z a partir da traseira, topo, linha de cintura, soleira, meia-largura, meia-largura do teto]
const PROFILE = [
  [0, 0.62, 0.6, 0.27, 0.93, 0.6],
  [0.12, 0.72, 0.7, 0.22, 0.99, 0.66],
  [0.4, 0.86, 0.78, 0.2, 1.02, 0.66],
  [0.8, 1.02, 0.83, 0.2, 1.03, 0.64],
  [1.2, 1.2, 0.86, 0.2, 1.02, 0.6],
  [1.6, 1.31, 0.87, 0.2, 1.01, 0.58],
  [2.0, 1.35, 0.87, 0.2, 1.01, 0.57],
  [2.45, 1.33, 0.87, 0.2, 1.01, 0.58],
  [2.95, 1.17, 0.87, 0.2, 1.02, 0.62],
  [3.3, 0.96, 0.85, 0.2, 1.03, 0.7],
  [3.85, 0.86, 0.8, 0.2, 1.03, 0.76],
  [4.4, 0.74, 0.68, 0.21, 1.0, 0.76],
  [4.72, 0.6, 0.55, 0.24, 0.93, 0.68],
  [4.85, 0.47, 0.44, 0.28, 0.86, 0.58],
];

export function buildEclipse() {
  const cv = 1920, nm = 3050;
  return {
    id: 'eclipse_chaos', brand: 'eclipse', v6: true, eclipse: true,
    name: 'Chaos', maker: 'Eclipse', year: 2027, origin: 'Fictícia', category: 'Drift / Controle', rarity: 'Mítica', generation: '1ª geração',
    project: 'Estabilidade dinâmica / Drift / Curvas fechadas', price: 9800000, classTarget: 'X', targets: { top: 385, t100: 2.8, cv, nm },
    blurb: 'ECLIPSE: V8 6,8 L de 1920 cv e 3050 N·m, seis rodas em três eixos e tração 6x4 (os dois eixos traseiros). Chaos Balance permite derrapagens de até 85° com comando coerente e corrige a guinada sozinho ao soltar o comando (início em até 0,35 s; 0,20 s no Overdrive). Lidera curvas fechadas, transições e recuperação; perde em reta para os hipercarros e em resistência para o Minotauro.',
    electronics: { tcs: { slip: 0.085, gain: 10, recover: 12 }, vector: 1.3, driftControl: 0 },
    // Chaos Balance: limite arcade 85°, tempo de reação 0,35 s (0,20 s no Overdrive), ganhos normalizados 85 %/80 %
    chaos: { maxBeta: 85 * Math.PI / 180, react: 0.35, reactOD: 0.2, overGain: 0.85, underGain: 0.8 },
    // atributos de apresentação da ficha usados só onde as fórmulas genéricas não modelam 3 eixos/Chaos Balance
    uiRatings: { controle: 100, drift: 100, agilidade: 98, estabilidade: 100 },
    bonusCap: 0.25, aiGrip: 0.96,
    armor: 1.0,
    dims: { length: 4.85, width: 2.05, height: 1.35, wheelbase: 3.55, trackF: 1.74, trackR: 1.76, ohF: 0.75, clearance: 0.11 },
    // três eixos: z relativo ao centro de massa (+ frente), carga estática por eixo (soma 1, momentos equilibrados no CG)
    axles: [
      { z: 1.975, load: 0.36, steerLimit: 70, driven: false, id: 'F' },
      { z: -0.675, load: 0.33, steerLimit: 15, driven: true, id: 'M' },
      { z: -1.575, load: 0.31, steerLimit: 30, driven: true, id: 'R' },
    ],
    mass: 1820, weightFront: 0.36, cgHeight: 0.43,
    wheelF: { R: tireR(275, 35, 19), width: 0.275 }, wheelR: { R: tireR(305, 30, 19), width: 0.305 }, tire: 'slick',
    engine: {
      layout: 'Eclipse Chaos V8 6.8', cyl: 8, idle: 1000, redline: 9200, limiter: 9400, inertia: 0.21, friction: 95,
      torque: [[800, 560], [1000, 700], [2500, 1800], [4000, 3050], [5000, 2500], [6500, 2050], [7250, 1850], [8000, 1686], [9200, 1350], [9400, 1290]],
      turbo: null, sound: { base: 0.82, grit: 0.7, sub: 0.75, filter: 0.95, shiftPop: true },
    },
    gearbox: { ratios: [3.1, 2.25, 1.72, 1.38, 1.13, 0.94, 0.79, 0.68], final: 3.0, reverse: 3.1, eff: 0.9, shiftTime: 0.055, type: 'Sequencial 8' },
    drive: 'AWD', awdFront: 0, diff: { type: 'lsd', preload: 160, lock: 0.45 },
    brakes: { maxTorque: 21000, bias: 0.52, handbrake: 2800, thermalMass: 19000, fadeTemp: 980, cooling: 1.9 },
    susp: {
      typeF: 'Independente ativa', typeR: 'Independente ativa (2 eixos)', freqF: 2.3, freqR: 2.5, zetaBump: 0.55, zetaReb: 0.85,
      Lstatic: 0.18, bumpRoomF: 0.06, bumpRoomR: 0.06, arbF: 26000, arbR: 16000,
      camberF: -2.2, camberR: -1.2, toeF: 0, toeR: 0.08, caster: 7, camberGainF: -15, camberGainR: -10,
      rollCenterF: 0.06, rollCenterR: 0.09, motionRatioF: 0.72, motionRatioR: 0.75,
    },
    steer: { maxAngle: 70, ackermann: 0.5, rate: 4.2, returnRate: 6.2, highSpeedFrac: 0.15, refSpeed: 45 },
    // aerofólio retrátil: recolhido em reta, elevado em curva/drift/frenagem
    aero: { Cd: 0.68, A: 2.25, ClAf: 0.3, ClAr: 0.5, groundEffect: 0.3,
      active: true, curveRaise: true, wingBase: 2, wingHigh: 14, wingLow: 0, wingBrake: 40, wingRate: 40, activeSpeed: 40, wingClPerDeg: 0.028, wingCdPerDeg: 0.008, drs: true },
    nitro: { power: Math.round(cv * CV * 0.18), duration: 8, ramp: 0 },
    model: {
      profile: PROFILE,
      cabin: { rwBase: 0.78, roofRear: 1.55, wsTop: 2.5, wsBase: 3.2, bPillar: 2.1, rearQuarterGlass: true, pillar: 'black' },
      doors: [[2.1, 3.15]], hoodRear: 3.28, trunkFront: 0.72, mirrors: { z: 3.0, y: 0.92 },
      engineHole: 9, engineBay: 5,                 // V8 parcialmente exposto: abertura real no capô (o bloco fica no cofre)
      style: 'eclipse', kit: 'eclipse', livery: 'eclipse',
      shoulder: 0.06, tumble: 1.0, flare: 0.07, archGap: 0.04, boxy: 0.6,
      paint: '#36c21a', finish: 'metallic', accent: '#0c0d0f', stripeHex: '#ff2aa8',
      lights: {
        head: { kind: 'eclipseEye', y: 0.62, x: 0.62, w: 0.42, h: 0.17, color: 0xff3cc8 },
        tail: { kind: 'eclipseTail', y: 0.72, x: 0.64, w: 0.4, h: 0.11 },
        grille: { kind: 'hex', y: 0.36, w: 1.1, h: 0.14, mat: { metalness: 0.3, roughness: 0.5 } },
        lowerIntake: null,
      },
      plateFront: 0, plateRear: 0, rearWordmark: true, wordmarkColor: 0xff2aa8, wordmarkHex: '#ff2aa8', headGlow: 0xff3cc8, flameColor: 0xff2aa8, modeFlames: true,
      rim: { style: 'yspoke', color: '#dfe3e8', size: 0.8 }, caliper: '#ff2aa8', disc: 0.78, carbonDisc: true,
      exhaust: [{ x: -0.7, r: 0.05, y: 0.3, kind: 'round' }, { x: -0.58, r: 0.05, y: 0.3, kind: 'round' }, { x: 0.58, r: 0.05, y: 0.3, kind: 'round' }, { x: 0.7, r: 0.05, y: 0.3, kind: 'round' }],
      spoiler: 'kit', bumpers: 'body', sideSkirt: true, stripe: 'livery', led: '#ff2aa8',
    },
  };
}

// ---------------------------------------------------------------- ECLIPSE PULSAR (veículo 58)
// Ficha OVERDRIVE_ECLIPSE_PULSAR_Ficha_Balanceada: dois V8 7.4 biturbo (Dual Core, um por eixo), 3280 cv / 4950 N·m
// combinados (1640 cv / 2475 N·m cada), 10 200 rpm, 1695 kg, AWD inteligente, duas transmissões sincronizadas de 9
// marchas, 8 escapes, dois reservatórios de nitro, estabilizadores traseiros retráteis. A curva abaixo é de UM motor;
// js/physics/pulsar.js coordena os dois (Burst, Twin Nitro, Supernova, temperatura e integridade por motor).
export function buildPulsar(baseCars) {
  const T = Object.fromEntries(baseCars.map((c) => [c.id, c]));
  const dims = { length: 4.78, width: 2.12, height: 1.12, wheelbase: 2.8, trackF: 1.76, trackR: 1.78, ohF: 1.02, clearance: 0.095 };
  const sc = scaleTemplate(tplFrom(T.desordem_cacador), dims);
  // compressores de alto fluxo em três estágios de resposta (curva de pressão rápida); potência por motor limitada a 1640 cv
  const turbo = { maxBoost: 1.0, gain: 0.5, spoolStart: 1300, spoolFull: 3400, lagRate: 9 };
  const curve = [[1000, 800], [2000, 1500], [3000, 2100], [4000, 2450], [4500, 2475], [5500, 2090], [6500, 1770], [7500, 1535], [8500, 1355], [9500, 1200], [10200, 1080], [10400, 1040]];
  return {
    id: 'eclipse_pulsar', brand: 'eclipse', v6: true, eclipse: true,
    name: 'Pulsar', maker: 'Eclipse', year: 2027, origin: 'Fictícia', category: 'Hipercarro de arrancada', rarity: 'Mítica', generation: '1ª geração',
    project: 'Aceleração explosiva / Arrancadas / Retomadas', price: 9800000, classTarget: 'X', targets: { top: 425, t100: 1.8, t200: 4.2, t300: 8.5, cv: 3280, nm: 4950 },
    blurb: 'ECLIPSE PULSAR: dois V8 7.4 biturbo sincronizados (Dual Core: um motor por eixo), 3280 cv e 4950 N·m combinados, AWD inteligente, 9 marchas. Pulsar Burst (+25 % por 3 s), Twin Nitro (dianteiro +10 %, traseiro +15 %, sincronizado +25 %) e Overdrive Supernova (pico +45 %, 450 km/h temporários). Domina a aceleração instantânea; cede em curvas fechadas, resistência e consumo.',
    electronics: { tcs: { slip: 0.08, gain: 11, recover: 12 }, vector: 1.3, driftControl: 0 },
    dual: { count: 2 },
    uiRatings: { controle: 90, drift: 86, agilidade: 89, estabilidade: 94 },
    armor: 1.12, aiGrip: 0.97,
    dims, mass: 1695, weightFront: 0.47, cgHeight: 0.4,
    wheelF: { R: tireR(285, 30, 20), width: 0.285 }, wheelR: { R: tireR(335, 30, 21), width: 0.335 }, tire: 'semislick',
    engine: {
      layout: 'Pulsar Dual Core 2× V8 7.4 biturbo', cyl: 8, idle: 1000, redline: 10200, limiter: 10400, inertia: 0.2, friction: 95,
      torque: baseTorque(curve, turbo), turbo, sound: { base: 0.85, grit: 0.75, sub: 0.7, filter: 1.05, shiftPop: true },
    },
    gearbox: { ratios: [3.3, 2.42, 1.9, 1.55, 1.29, 1.1, 0.95, 0.83, 0.73], final: 3.25, reverse: 3.3, eff: 0.9, shiftTime: 0.045, type: 'Dupla sequencial 9 (sincronizadas)' },
    drive: 'AWD', awdFront: 0.5, diff: { type: 'lsd', preload: 170, lock: 0.45 },
    brakes: { maxTorque: 20000, bias: 0.58, handbrake: 2400, thermalMass: 18000, fadeTemp: 1050, cooling: 2.0 },
    susp: {
      typeF: 'Independente adaptativa', typeR: 'Independente adaptativa', freqF: 2.5, freqR: 2.7, zetaBump: 0.55, zetaReb: 0.85,
      Lstatic: 0.17, bumpRoomF: 0.05, bumpRoomR: 0.05, arbF: 30000, arbR: 22000,
      camberF: -2.0, camberR: -1.4, toeF: 0, toeR: 0.12, caster: 7, camberGainF: -15, camberGainR: -11,
      rollCenterF: 0.06, rollCenterR: 0.1, motionRatioF: 0.7, motionRatioR: 0.75,
    },
    steer: { maxAngle: 38, ackermann: 0.4, rate: 3.8, returnRate: 5.8, highSpeedFrac: 0.24, refSpeed: 55 },
    aero: { Cd: 0.34, A: 2.05, ClAf: 0.32, ClAr: 0.5, groundEffect: 0.5,
      active: true, curveRaise: true, wingBase: 2, wingHigh: 14, wingLow: 0, wingBrake: 42, wingRate: 45, activeSpeed: 40, wingClPerDeg: 0.03, wingCdPerDeg: 0.008, drs: true },
    nitro: { power: Math.round(3280 * CV * 0.15), duration: 6, ramp: 0, dual: true },
    model: {
      profile: sc.profile, cabin: sc.cabin, doors: sc.doors, hoodRear: sc.hoodRear, trunkFront: sc.trunkFront, mirrors: sc.mirrors, template: 'desordem_cacador',
      engineHole: 9, engineBay: 5, engineKind: 'pulsar',
      style: 'pulsar', kit: 'pulsar', livery: 'pulsar',
      shoulder: 0.06, tumble: 1.0, flare: 0.07, archGap: 0.04, boxy: 0.78,
      paint: '#0f1013', finish: 'metallic', accent: '#0a0a0c', stripeHex: '#ff2aa8',
      lights: {
        head: { kind: 'pulsarEye', y: 0.58, x: 0.64, w: 0.5, h: 0.09, color: 0xff3cc8 },
        tail: { kind: 'pulsarTail', y: 0.72, x: 0.62, w: 0.48, h: 0.08 },
        grille: { kind: 'hex', y: 0.32, w: 1.2, h: 0.14, mat: { metalness: 0.3, roughness: 0.5 } },
        lowerIntake: null,
      },
      plateFront: 0, plateRear: 0, rearWordmark: true, wordmarkColor: 0xff2aa8, wordmarkHex: '#ff2aa8', headGlow: 0xff3cc8, flameColor: 0x9be22a, modeFlames: true,
      rim: { style: 'ten', color: '#dfe3e8', size: 0.82 }, caliper: '#9be22a', disc: 0.8, carbonDisc: true,
      // 8 escapes: 4 na traseira (aqui) + 4 laterais no kit (2 por lado, antes da roda traseira)
      exhaust: [{ x: -0.62, r: 0.055, y: 0.3, kind: 'round' }, { x: -0.5, r: 0.055, y: 0.3, kind: 'round' }, { x: 0.5, r: 0.055, y: 0.3, kind: 'round' }, { x: 0.62, r: 0.055, y: 0.3, kind: 'round' }],
      spoiler: 'kit', bumpers: 'body', sideSkirt: true, stripe: 'livery', led: '#ff2aa8',
    },
  };
}
