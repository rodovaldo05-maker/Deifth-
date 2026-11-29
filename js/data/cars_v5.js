// OVERDRIVE — V5: quatro carros novos (ficha OVERDRIVE_V5_Implementacao_4_Novos_Carros).
//  • DESORDEM Desintegração (3ª geração) — associado à marca DESORDEM existente;
//  • MINOGON Minotauro, Dragão e Brasa — fabricante inédita, registrada uma única vez em brands.js.
// Curvas de torque, relações, pneus, massas, distribuição, altura, curso, frequência, Cd e área são as da ficha
// (sementes de calibração). As curvas da ficha são o torque FINAL com pressão em regime; a curva-base do motor
// é derivada por baseTorque() para que a física (torque·(1+ganho·pressão)) reproduza a ficha em regime.
// Marcha final e Cd podem ser recalibrados por medição (tools/calibrate-catalog.mjs → catalog_cal.js),
// sempre registrando o desvio no relatório. Velocidades NÃO são impostas: nenhum destes carros tem limitador.
import { CAL } from './catalog_cal.js';
import { baseTorque, scaleTemplate, tplFrom, SUV } from './catalog.js';

// raio do pneu pela medida (largura/perfil R aro): R = aro·25,4/2 + largura·perfil
const tireR = (w, p, rim) => +((rim * 25.4 / 2 + w * p / 100) / 1000).toFixed(3);

function model(base, dims, extra) {
  const sc = scaleTemplate(base, dims);
  return { profile: sc.profile, cabin: sc.cabin, doors: sc.doors, hoodRear: sc.hoodRear, trunkFront: sc.trunkFront, mirrors: sc.mirrors, ...extra };
}
const cal = (id, final, cd) => ({ final: CAL[id]?.final ?? final, cd: CAL[id]?.cd ?? cd });

export function buildV5(baseCars) {
  const T = Object.fromEntries(baseCars.map((c) => [c.id, c]));
  const out = [];

  // ===================================================================== DESORDEM DESINTEGRAÇÃO
  {
    const id = 'desordem_desintegracao';
    const dims = { length: 4.8, width: 2.08, height: 1.12, wheelbase: 2.82, trackF: 1.72, trackR: 1.74, ohF: 0.98, clearance: 0.095 };
    const turbo = { maxBoost: 1.0, gain: 0.5, spoolStart: 1000, spoolFull: 3600, lagRate: 4.5 }; // Abyss Devourer: turbos sequenciais
    const k = cal(id, 3.5, 0.32);
    out.push({
      id, brand: 'desordem', v5: true, // Cd limitado a valores plausíveis (ver relatório): não entra na calibração automática
     
      name: 'Desintegração', maker: 'Desordem', year: 2027, origin: 'Brasil (fictícia)', category: 'Hipercarro abissal', rarity: 'Mítica', generation: '3ª geração',
      project: 'Explosão/Velocidade', price: 9800000, classTarget: 'X', targets: { top: 450, t100: 2.8, t200: 5.6, t300: 10.8, cv: 2000, nm: 2400 },
      blurb: 'Terceira geração da DESORDEM: V16 16.0 quadriturbo (Abyss Devourer), 2000 cv e 2400 N·m, monocoque de carbono e titânio, Void Aero (asa ativa e canais de ar) e Abyss Torque Guard. Feito para retomadas em alta, não para drift.',
      electronics: { tcs: { slip: 0.08, gain: 10, recover: 10 } }, // Abyss Torque Guard: limitação de torque por aderência na saída
      armor: 0.85, // resistência abaixo do Apocalipse e acima do Caçador (dano acumula a 85 %)
      dims, mass: 1950, weightFront: 0.44, cgHeight: 0.43,
      wheelF: { R: tireR(305, 30, 21), width: 0.305 }, wheelR: { R: tireR(385, 25, 22), width: 0.385 }, tire: 'slick', // slick de pista: paridade X com tração traseira // 305/30 R21 e 385/25 R22
      engine: {
        layout: 'Abyss Void V16 16.0 quadriturbo', cyl: 16, idle: 900, redline: 8500, limiter: 8700, inertia: 0.32, friction: 120,
        torque: baseTorque([[900, 560], [1000, 600], [2000, 1100], [3500, 2100], [4500, 2400], [5500, 2400], [6500, 2160], [7500, 1870], [8500, 1550], [8700, 1450]], turbo),
        turbo, sound: { base: 0.85, grit: 0.85, sub: 0.7, filter: 1.1, shiftPop: true },
      },
      gearbox: { ratios: [3.0, 2.15, 1.65, 1.32, 1.1, 0.94, 0.82, 0.73, 0.65], final: k.final, reverse: 3.2, eff: 0.91, shiftTime: 0.06, type: 'Sequencial 9' },
      drive: 'RWD', diff: { type: 'lsd', preload: 180, lock: 0.45 },
      brakes: { maxTorque: 19000, bias: 0.6, handbrake: 2400, thermalMass: 21000, fadeTemp: 1000, cooling: 1.9 },
      susp: {
        typeF: 'Duplo A ativa', typeR: 'Multilink ativa', freqF: 2.6, freqR: 2.8, zetaBump: 0.5, zetaReb: 0.8, // ficha: 2,7 Hz (média)
        Lstatic: 0.17, bumpRoomF: 0.045, bumpRoomR: 0.045, arbF: 36000, arbR: 22000, // curso total 90 mm
        camberF: -2.0, camberR: -1.4, toeF: 0, toeR: 0.12, caster: 7.5, camberGainF: -15, camberGainR: -11,
        rollCenterF: 0.06, rollCenterR: 0.1, motionRatioF: 0.7, motionRatioR: 0.75,
      },
      steer: { maxAngle: 36, ackermann: 0.4, rate: 3.4, returnRate: 5.5, highSpeedFrac: 0.22, refSpeed: 60 },
      // Void Aero: asa ativa elevada; arrasto e apoio calculados pela física
      aero: { Cd: k.cd, A: 2.1, ClAf: 0.28, ClAr: 0.46, groundEffect: 0.5,
        active: true, wingBase: 3, wingHigh: 9, wingLow: 0, wingBrake: 42, wingRate: 70, activeSpeed: 50, wingClPerDeg: 0.026, wingCdPerDeg: 0.006, drs: true },
      nitro: { power: 220000, duration: 4.5 },
      model: model(tplFrom(T.desordem_cacador), dims, {
        style: 'desordem', kit: 'desintegracao', livery: 'desintegracao',
        shoulder: 0.05, tumble: 1.0, flare: 0.045, archGap: 0.04, boxy: 0.7,
        paint: '#060607', finish: 'metallic', accent: '#1d1c22',
        lights: {
          head: { kind: 'predatorEye', y: 0.58, x: 0.63, w: 0.48, h: 0.09, color: 0xb04dff },
          tail: { kind: 'predatorTail', y: 0.76, x: 0.6, w: 0.5, h: 0.1 },
          grille: { kind: 'wolfMaw', y: 0.33, w: 1.25, h: 0.15, mat: { metalness: 0.2, roughness: 0.6 } },
          lowerIntake: null,
        },
        plateFront: 0, plateRear: 0, rearWordmark: true, wordmarkColor: 0x9b30ff, wordmarkHex: '#c77dff', headGlow: 0xc06bff, flameColor: 0x9b30ff, modeFlames: true,
        rim: { style: 'claw', color: '#0b0b0e', size: 0.8, glow: '#9b30ff', clawGlow: '#b04dff' }, caliper: '#9b30ff', disc: 0.78, carbonDisc: true,
        exhaust: [{ x: -0.62, r: 0.06, y: 0.3, kind: 'round' }, { x: -0.47, r: 0.06, y: 0.3, kind: 'round' }, { x: 0.47, r: 0.06, y: 0.3, kind: 'round' }, { x: 0.62, r: 0.06, y: 0.3, kind: 'round' }],
        spoiler: 'kit', bumpers: 'body', sideSkirt: true, stripe: 'livery', led: '#9b30ff',
      }),
    });
  }

  // ===================================================================== MINOGON (Forge Core)
  const forgeLook = (extra) => ({
    plateFront: 0, rearWordmark: true, wordmarkColor: 0xff7a1a, wordmarkHex: '#ffb347', headGlow: 0xffb347, flameColor: 0xff6a10, modeFlames: true,
    caliper: '#e23a14', carbonDisc: true, spoiler: 'kit', bumpers: 'body', stripe: 'livery', led: '#ff7a1a', ...extra,
  });

  // ---------------------------------------------------------------- MINOTAURO
  {
    const id = 'minogon_minotauro';
    const dims = { length: 5.15, width: 2.18, height: 1.86, wheelbase: 3.1, trackF: 1.84, trackR: 1.86, ohF: 0.98, clearance: 0.22 };
    const turbo = { maxBoost: 1.0, gain: 0.5, spoolStart: 900, spoolFull: 3000, lagRate: 3.5 };
    const k = cal(id, 3.5, 0.46);
    const R = tireR(325, 45, 22);
    out.push({
      id, brand: 'minogon', v5: true, // Cd limitado a valores plausíveis (ver relatório): não entra na calibração automática
     
      name: 'Minotauro', maker: 'Minogon', year: 2027, origin: 'Fictícia', category: 'SUV hiperesportivo', rarity: 'Lendária', generation: '1ª geração',
      project: 'Resistência/Força', price: 2800000, classTarget: 'S', targets: { top: 335, t100: 3.4, cv: 1950, nm: 3100 },
      blurb: 'SUV de quatro portas da MINOGON: V16 8.0 biturbo de 1950 cv e 3100 N·m, Bull Frame (absorção de energia), Forge AWD e Heavy Duty Cooling. O mais resistente da marca e o melhor em terreno irregular; paga em inércia e frenagem.',
      electronics: { tcs: { slip: 0.09, gain: 8, recover: 8 } },
      armor: 0.55, // Bull Frame: melhor resistência estrutural da MINOGON (não é invulnerável: dano acumula a 55 %)
      dims, mass: 3480, weightFront: 0.55, cgHeight: 0.72,
      wheelF: { R, width: 0.325 }, wheelR: { R, width: 0.325 }, tire: 'sport', // 325/45 R22 nas quatro
      engine: {
        layout: 'Forge Bull V16 8.0 biturbo', cyl: 16, idle: 800, redline: 6500, limiter: 6700, inertia: 0.38, friction: 130,
        torque: baseTorque([[800, 600], [900, 650], [1800, 1700], [3000, 3100], [4000, 3100], [5000, 2730], [6000, 2200], [6500, 1900], [6700, 1750]], turbo),
        turbo, sound: { base: 0.7, grit: 0.85, sub: 0.9, filter: 0.85, shiftPop: false },
      },
      gearbox: { ratios: [4.1, 2.8, 2.05, 1.55, 1.22, 1.0, 0.82, 0.68], final: k.final, reverse: 3.4, eff: 0.89, shiftTime: 0.18, type: 'Automática esportiva 8' },
      drive: 'AWD', awdFront: 0.45, diff: { type: 'lsd', preload: 220, lock: 0.5 },
      brakes: { maxTorque: 26000, bias: 0.62, handbrake: 3600, thermalMass: 34000, fadeTemp: 950, cooling: 1.8 }, // alta capacidade, mas massa enorme: pior frenagem da marca
      susp: {
        typeF: 'Duplo A reforçada', typeR: 'Multilink reforçada', freqF: 1.55, freqR: 1.65, zetaBump: 0.45, zetaReb: 0.75, // ficha: 1,6 Hz
        Lstatic: 0.3, bumpRoomF: 0.11, bumpRoomR: 0.11, arbF: 60000, arbR: 38000, // curso total 220 mm
        camberF: -1.0, camberR: -0.7, toeF: 0, toeR: 0.1, caster: 6, camberGainF: -11, camberGainR: -8,
        rollCenterF: 0.08, rollCenterR: 0.12, motionRatioF: 0.8, motionRatioR: 0.8,
      },
      steer: { maxAngle: 34, ackermann: 0.6, rate: 2.8, returnRate: 4.5, highSpeedFrac: 0.26, refSpeed: 45 },
      aero: { Cd: k.cd, A: 3.2, ClAf: 0.02, ClAr: 0.08 },
      nitro: { power: 200000, duration: 7 },
      model: model(SUV, dims, forgeLook({
        style: 'minogon', kit: 'minotauro', livery: 'minotauro',
        shoulder: 0.03, tumble: 1, flare: 0.05, archGap: 0.07, boxy: 0.92,
        paint: '#0c0c0e', finish: 'metallic', accent: '#141416',
        lights: {
          head: { kind: 'forgeEye', y: 1.08, x: 0.7, w: 0.42, h: 0.12, color: 0xffb347 },
          tail: { kind: 'forgeBar', y: 1.12, x: 0.7, w: 0.42, h: 0.12 },
          grille: { kind: 'hex', y: 0.78, w: 1.3, h: 0.24, mat: { metalness: 0.4, roughness: 0.45 } },
          lowerIntake: null,
        },
        plateRear: 0.62, sideSkirt: false,
        rim: { style: 'swirl', color: '#111114', size: 0.7, glow: '#ff7a1a' }, disc: 0.62,
        exhaust: [{ x: -0.7, r: 0.055, y: 0.44, kind: 'hex' }, { x: -0.56, r: 0.055, y: 0.44, kind: 'hex' }, { x: 0.56, r: 0.055, y: 0.44, kind: 'hex' }, { x: 0.7, r: 0.055, y: 0.44, kind: 'hex' }],
      })),
    });
  }

  // ---------------------------------------------------------------- DRAGÃO
  {
    const id = 'minogon_dragao';
    const dims = { length: 4.7, width: 2.05, height: 1.15, wheelbase: 2.74, trackF: 1.71, trackR: 1.72, ohF: 0.98, clearance: 0.105 };
    const turbo = { maxBoost: 1.0, gain: 0.5, spoolStart: 1000, spoolFull: 3600, lagRate: 4 };
    const k = cal(id, 3.6, 0.38);
    out.push({
      id, brand: 'minogon', v5: true, // Cd limitado a valores plausíveis (ver relatório): não entra na calibração automática
     
      name: 'Dragão', maker: 'Minogon', year: 2027, origin: 'Fictícia', category: 'Hipercarro', rarity: 'Lendária', generation: '1ª geração',
      project: 'Controle/Velocidade', price: 3500000, classTarget: 'S+', targets: { top: 395, t100: 2.5, cv: 1920, nm: 2780 },
      blurb: 'Cupê baixo da MINOGON: V12 6.6 biturbo de 1920 cv e 2780 N·m, Dragon Vector (vetorização de torque), Wing Control (asa ativa) e Scale Frame. O melhor controle e agilidade da marca, com estrutura mais resistente que a do Brasa. Classe S+ provisória.',
      electronics: { tcs: { slip: 0.085, gain: 9, recover: 10 } },
      armor: 0.8, // Scale Frame: proteção leve
      dims, mass: 1540, weightFront: 0.45, cgHeight: 0.42,
      wheelF: { R: tireR(295, 30, 20), width: 0.295 }, wheelR: { R: tireR(355, 25, 21), width: 0.355 }, tire: 'semislick', // 295/30 R20 e 355/25 R21
      engine: {
        layout: 'Forge Wyrm V12 6.6 biturbo', cyl: 12, idle: 900, redline: 8000, limiter: 8200, inertia: 0.24, friction: 100,
        torque: baseTorque([[900, 460], [1000, 500], [2000, 1100], [3500, 2200], [4500, 2780], [5000, 2690], [6000, 2240], [7000, 1920], [8000, 1550], [8200, 1450]], turbo),
        turbo, sound: { base: 1, grit: 0.6, sub: 0.55, filter: 1.15, shiftPop: true },
      },
      gearbox: { ratios: [3.2, 2.25, 1.72, 1.38, 1.14, 0.96, 0.82, 0.7], final: k.final, reverse: 3.2, eff: 0.91, shiftTime: 0.06, type: 'Sequencial 8' },
      drive: 'AWD', awdFront: 0.35, diff: { type: 'lsd', preload: 160, lock: 0.45 }, // AWD adaptativa (Dragon Vector)
      brakes: { maxTorque: 17000, bias: 0.6, handbrake: 2200, thermalMass: 16000, fadeTemp: 1000, cooling: 1.9 },
      susp: {
        typeF: 'Duplo A ativa', typeR: 'Multilink ativa', freqF: 2.5, freqR: 2.7, zetaBump: 0.5, zetaReb: 0.8, // ficha: 2,6 Hz
        Lstatic: 0.18, bumpRoomF: 0.05, bumpRoomR: 0.05, arbF: 30000, arbR: 18000, // curso 100 mm
        camberF: -2.1, camberR: -1.4, toeF: 0, toeR: 0.1, caster: 7.5, camberGainF: -15, camberGainR: -11,
        rollCenterF: 0.06, rollCenterR: 0.1, motionRatioF: 0.7, motionRatioR: 0.75,
      },
      steer: { maxAngle: 38, ackermann: 0.4, rate: 3.7, returnRate: 5.8, highSpeedFrac: 0.25, refSpeed: 55 },
      aero: { Cd: k.cd, A: 2.1, ClAf: 0.3, ClAr: 0.5, groundEffect: 0.5,
        active: true, wingBase: 4, wingHigh: 11, wingLow: 0, wingBrake: 44, wingRate: 70, activeSpeed: 45, wingClPerDeg: 0.028, wingCdPerDeg: 0.007, drs: true },
      nitro: { power: 180000, duration: 5 },
      model: model(tplFrom(T.desordem_cacador), dims, forgeLook({
        style: 'minogon', kit: 'dragao', livery: 'dragao',
        shoulder: 0.05, tumble: 1.0, flare: 0.045, archGap: 0.04, boxy: 0.72,
        paint: '#0b0b0d', finish: 'metallic', accent: '#16110f',
        lights: {
          head: { kind: 'forgeEye', y: 0.6, x: 0.62, w: 0.46, h: 0.1, color: 0xffa040 },
          tail: { kind: 'forgeBar', y: 0.78, x: 0.6, w: 0.5, h: 0.1 },
          grille: { kind: 'hex', y: 0.34, w: 1.2, h: 0.15, mat: { metalness: 0.3, roughness: 0.5 } },
          lowerIntake: null,
        },
        plateRear: 0, sideSkirt: true,
        rim: { style: 'blade', color: '#141416', size: 0.78, glow: '#ff4a14' }, disc: 0.76,
        exhaust: [{ x: -0.64, r: 0.052, y: 0.3, kind: 'hex' }, { x: -0.5, r: 0.052, y: 0.3, kind: 'hex' }, { x: 0.5, r: 0.052, y: 0.3, kind: 'hex' }, { x: 0.64, r: 0.052, y: 0.3, kind: 'hex' }],
      })),
    });
  }

  // ---------------------------------------------------------------- BRASA
  {
    const id = 'minogon_brasa';
    const dims = { length: 4.75, width: 2.08, height: 1.13, wheelbase: 2.8, trackF: 1.73, trackR: 1.75, ohF: 1.0, clearance: 0.1 };
    const turbo = { maxBoost: 1.0, gain: 0.5, spoolStart: 1000, spoolFull: 3400, lagRate: 4.5 };
    const k = cal(id, 3.5, 0.32);
    out.push({
      id, brand: 'minogon', v5: true, // Cd limitado a valores plausíveis (ver relatório): não entra na calibração automática
     
      name: 'Brasa', maker: 'Minogon', year: 2027, origin: 'Fictícia', category: 'Hipercarro de arrancada', rarity: 'Mítica', generation: '1ª geração',
      project: 'Explosão/Velocidade', price: 9800000, classTarget: 'X', targets: { top: 450, t100: 2.3, cv: 2150, nm: 3650 },
      blurb: 'Cupê de linhas retas da MINOGON: V10 6.8 biturbo de 2150 cv e 3650 N·m, Ember Launch (largada por aderência), Flame Flow (baixo arrasto) e Burst Cooling. Domina largada e explosão curta; é o menos resistente da marca e o que mais desgasta. Não confundir com o Grandal Brasa V8.',
      electronics: { tcs: { slip: 0.09, gain: 10, recover: 10 } }, // Ember Launch
      armor: 1.1, // menor resistência da MINOGON: dano acumula a 110 %
      dims, mass: 1980, weightFront: 0.51, cgHeight: 0.43,
      wheelF: { R: tireR(305, 30, 21), width: 0.305 }, wheelR: { R: tireR(375, 25, 22), width: 0.375 }, tire: 'semislick', // 305/30 R21 e 375/25 R22
      engine: {
        layout: 'Forge Ember V10 6.8 biturbo', cyl: 10, idle: 900, redline: 7800, limiter: 8000, inertia: 0.26, friction: 115,
        torque: baseTorque([[900, 640], [1000, 700], [2000, 1600], [3500, 3200], [4000, 3650], [4500, 3350], [5500, 2740], [6500, 2320], [7800, 1850], [8000, 1700]], turbo),
        turbo, sound: { base: 1, grit: 0.9, sub: 0.6, filter: 1.2, shiftPop: true },
      },
      gearbox: { ratios: [3.1, 2.2, 1.65, 1.3, 1.06, 0.88, 0.74, 0.63], final: k.final, reverse: 3.2, eff: 0.91, shiftTime: 0.06, type: 'Sequencial 8' },
      drive: 'AWD', awdFront: 0.4, diff: { type: 'lsd', preload: 180, lock: 0.4 },
      brakes: { maxTorque: 18500, bias: 0.6, handbrake: 2400, thermalMass: 15000, fadeTemp: 950, cooling: 1.5 }, // Burst Cooling: reserva curta, aquece mais
      susp: {
        typeF: 'Duplo A ativa', typeR: 'Multilink ativa', freqF: 2.7, freqR: 2.9, zetaBump: 0.5, zetaReb: 0.8, // ficha: 2,8 Hz
        Lstatic: 0.17, bumpRoomF: 0.045, bumpRoomR: 0.045, arbF: 34000, arbR: 20000, // curso 90 mm
        camberF: -2.0, camberR: -1.3, toeF: 0, toeR: 0.12, caster: 7, camberGainF: -15, camberGainR: -11,
        rollCenterF: 0.06, rollCenterR: 0.1, motionRatioF: 0.7, motionRatioR: 0.75,
      },
      steer: { maxAngle: 35, ackermann: 0.4, rate: 3.3, returnRate: 5.3, highSpeedFrac: 0.22, refSpeed: 60 },
      aero: { Cd: k.cd, A: 2.2, ClAf: 0.24, ClAr: 0.4, groundEffect: 0.45 },
      nitro: { power: 240000, duration: 4 },
      model: model(tplFrom(T.aurex_tempesta), dims, forgeLook({
        style: 'minogon', kit: 'brasa', livery: 'brasa',
        shoulder: 0.03, tumble: 1, flare: 0.04, archGap: 0.04, boxy: 0.88,
        paint: '#0a0a0b', finish: 'metallic', accent: '#141212',
        lights: {
          head: { kind: 'forgeEye', y: 0.6, x: 0.64, w: 0.44, h: 0.09, color: 0xffc060 },
          tail: { kind: 'forgeBar', y: 0.8, x: 0.58, w: 0.56, h: 0.09 },
          grille: { kind: 'mesh', y: 0.34, w: 1.25, h: 0.14, mat: { metalness: 0.3, roughness: 0.5 } },
          lowerIntake: null,
        },
        plateRear: 0, sideSkirt: true, rearWordmarkText: 'BRASA',
        rim: { style: 'disc', color: '#121214', size: 0.8, glow: '#ff8a1a' }, disc: 0.78,
        exhaust: [{ x: -0.6, r: 0.055, y: 0.31, kind: 'round' }, { x: -0.46, r: 0.055, y: 0.31, kind: 'round' }, { x: 0.46, r: 0.055, y: 0.31, kind: 'round' }, { x: 0.6, r: 0.055, y: 0.31, kind: 'round' }],
      })),
    });
  }
  return out;
}
