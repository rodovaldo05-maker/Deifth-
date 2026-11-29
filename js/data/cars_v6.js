// OVERDRIVE — V6: CELESTE (Golden Sky, Black Sky, Underworld). Ficha OVERDRIVE_V6_Balanceamento_56_Carros_Celeste.
// V12 6.8 biturbo, sequencial 9, carbono-cerâmica, suspensão ativa, tração selecionável FWD/RWD/AWD e nitro duplo
// (reserva única, dois cilindros só no visual). Curvas, relações, pneus, Cd e área são as sementes da ficha; a curva
// final (com pressão em regime) vira curva-base por baseTorque(). Nenhum limitador de velocidade: a final sai da física.
// Tecnologias exclusivas em js/physics/celeste.js; Overdrives em dna.js.
import { baseTorque, scaleTemplate, tplFrom } from './catalog.js';

const CV = 735.49875;
const tireR = (w, p, rim) => +((rim * 25.4 / 2 + w * p / 100) / 1000).toFixed(3);
const RATIOS = [3.2, 2.35, 1.8, 1.43, 1.17, 0.98, 0.83, 0.7, 0.6];

function celeste(o, T) {
  const turbo = { maxBoost: 1.0, gain: 0.5, spoolStart: 1000, spoolFull: 3500, lagRate: 4.5 };
  const dims = o.dims;
  const sc = scaleTemplate(tplFrom(T.desordem_cacador), dims);
  const susStroke = o.stroke / 2;
  return {
    id: o.id, brand: 'celeste', v6: true,
    name: o.name, maker: 'Celeste', year: 2027, origin: 'Fictícia', category: o.category, rarity: 'Mítica', generation: '1ª geração',
    project: o.voc, price: o.price, classTarget: o.cls, targets: { top: o.top, t100: o.t100, cv: o.cv, nm: o.nm },
    blurb: o.blurb,
    electronics: { tcs: { slip: 0.09, gain: 9, recover: 10 }, vector: o.vector, driftControl: o.driftControl },
    celeste: { kind: o.kind, boostCap: o.boostCap, driveDefault: o.drive, awdFront: 0.4 },
    armor: o.armor,
    dims, mass: o.mass, weightFront: o.wf, cgHeight: 0.42,
    wheelF: { R: tireR(...o.tF), width: o.tF[0] / 1000 }, wheelR: { R: tireR(...o.tR), width: o.tR[0] / 1000 }, tire: 'semislick',
    engine: {
      layout: 'Celestial V12 6.8 biturbo', cyl: 12, idle: 900, redline: o.redline, limiter: o.redline + 200, inertia: 0.24, friction: 110,
      torque: baseTorque(o.curve, turbo), turbo, sound: { base: 1, grit: o.grit, sub: 0.55, filter: 1.15, shiftPop: true },
    },
    gearbox: { ratios: RATIOS, final: o.final, reverse: 3.2, eff: 0.91, shiftTime: 0.06, type: 'Sequencial 9' },
    drive: o.drive, awdFront: 0.4, diff: { type: 'lsd', preload: 170, lock: o.lock },
    brakes: { maxTorque: 18000, bias: 0.6, handbrake: 2400, thermalMass: 17000, fadeTemp: 1000, cooling: 1.9 },
    susp: {
      typeF: 'Duplo A ativa', typeR: 'Multilink ativa', freqF: o.freq - 0.1, freqR: o.freq + 0.1, zetaBump: 0.5, zetaReb: 0.8,
      Lstatic: 0.18, bumpRoomF: susStroke, bumpRoomR: susStroke, arbF: 30000, arbR: 18000,
      camberF: -2.0, camberR: -1.4, toeF: 0, toeR: 0.1, caster: 7.5, camberGainF: -15, camberGainR: -11,
      rollCenterF: 0.06, rollCenterR: 0.1, motionRatioF: 0.7, motionRatioR: 0.75,
    },
    steer: { maxAngle: o.steer, ackermann: 0.35, rate: 3.8, returnRate: 5.8, highSpeedFrac: 0.25, refSpeed: 55 },
    // Celestial Wings: recolhe em reta, eleva em curva, frenagem e drift
    aero: { Cd: o.cd, A: o.A, ClAf: 0.28, ClAr: 0.46, groundEffect: 0.45,
      active: true, curveRaise: true, wingBase: 2, wingHigh: 12, wingLow: 0, wingBrake: 44, wingRate: 45, activeSpeed: 40, wingClPerDeg: 0.03, wingCdPerDeg: 0.008, drs: true },
    nitro: { power: Math.round(o.cv * CV * o.nitro[0]), duration: o.nitro[1], ramp: o.nitro[2] || 0, dual: true },
    model: {
      profile: sc.profile, cabin: sc.cabin, doors: sc.doors, hoodRear: sc.hoodRear, trunkFront: sc.trunkFront, mirrors: sc.mirrors, template: 'desordem_cacador',
      style: 'celeste', kit: 'celeste', livery: o.kind === 'golden' ? 'golden_sky' : o.kind === 'black' ? 'black_sky' : 'underworld',
      shoulder: 0.05, tumble: 1.0, flare: 0.05, archGap: 0.04, boxy: 0.74,
      paint: o.paint, finish: o.finish, accent: o.accent, stripeHex: o.trim,
      lights: {
        head: { kind: 'celesteBlade', y: 0.6, x: 0.62, w: 0.48, h: 0.09, color: o.headColor },
        tail: { kind: 'celesteTail', y: 0.78, x: 0.6, w: 0.5, h: 0.09 },
        grille: { kind: 'hex', y: 0.34, w: 1.2, h: 0.15, mat: { metalness: 0.3, roughness: 0.5 } },
        lowerIntake: null,
      },
      plateFront: 0, plateRear: 0, rearWordmark: true, wordmarkColor: o.glow, wordmarkHex: o.trim, headGlow: o.headColor, flameColor: o.glow, modeFlames: true,
      rim: { style: 'ten', color: o.rim, size: 0.8, glow: o.rimGlow || undefined }, caliper: o.caliper, disc: 0.78, carbonDisc: true,
      exhaust: [{ x: -0.62, r: 0.055, y: 0.3, kind: 'round' }, { x: -0.49, r: 0.055, y: 0.3, kind: 'round' }, { x: 0.49, r: 0.055, y: 0.3, kind: 'round' }, { x: 0.62, r: 0.055, y: 0.3, kind: 'round' }],
      spoiler: 'kit', bumpers: 'body', sideSkirt: true, stripe: 'livery', led: o.led,
    },
  };
}

export function buildV6(baseCars) {
  const T = Object.fromEntries(baseCars.map((c) => [c.id, c]));
  return [
    celeste({
      id: 'celeste_golden_sky', name: 'Golden Sky', kind: 'golden', category: 'Hipercarro de drift', voc: 'Drift/Controle/Resistência progressiva',
      cls: 'S', price: 2800000, cv: 2250, nm: 3900, mass: 1620, wf: 0.47, drive: 'RWD', top: 395, t100: 3.0,
      blurb: 'CELESTE Golden Sky: V12 6.8 biturbo de 2250 cv e 3900 N·m, tração padrão traseira (selecionável FWD/RWD/AWD), Golden Ascension (proteção e potência crescem com a velocidade), Celestial Wings e nitro duplo. Domina drift e resistência em velocidade; arrancada limitada em RWD e proteção baixa em baixa velocidade.',
      redline: 9500, final: 3.7, curve: [[900, 400], [1000, 450], [2000, 1200], [3000, 2600], [4000, 3900], [5000, 3160], [6000, 2630], [7500, 2100], [9500, 1500], [9700, 1400]],
      tF: [295, 30, 20], tR: [345, 30, 21], dims: { length: 4.8, width: 2.08, height: 1.16, wheelbase: 2.8, trackF: 1.72, trackR: 1.74, ohF: 1.0, clearance: 0.11 }, stroke: 0.11, freq: 2.3,
      cd: 0.46, A: 2.15, steer: 48, lock: 0.5, vector: 1.2, driftControl: 1.2, boostCap: 0.2, armor: 0.75, nitro: [0.2, 12, 1], grit: 0.6,
      paint: '#eef0f2', finish: 'matte', accent: '#1a1a1c', trim: '#e3b341', glow: 0xffc64a, headColor: 0xffd27a, rim: '#c9962c', rimGlow: '#ffc64a', caliper: '#e3b341', led: '#ffc64a',
    }, T),
    celeste({
      id: 'celeste_black_sky', name: 'Black Sky', kind: 'black', category: 'Hipercarro aerodinâmico', voc: 'Controle/Aerodinâmica',
      cls: 'S+', price: 3500000, cv: 2320, nm: 3950, mass: 1560, wf: 0.45, drive: 'AWD', top: 425, t100: 2.5,
      blurb: 'CELESTE Black Sky: V12 6.8 biturbo de 2320 cv e 3950 N·m, AWD padrão (selecionável), Black Wind Cleaver (−15 % de arrasto em reta; contato acima de 120 km/h ergue o rival de forma limitada) e Celestial Wings. Melhor em curvas e recuperação direcional; estrutura mais sensível a impactos e calor.',
      redline: 9800, final: 3.5, curve: [[900, 400], [1000, 450], [2000, 1300], [3000, 2700], [4000, 3950], [5000, 3250], [6000, 2710], [7500, 2170], [9800, 1500], [10000, 1400]],
      tF: [305, 30, 20], tR: [355, 25, 21], dims: { length: 4.82, width: 2.06, height: 1.1, wheelbase: 2.82, trackF: 1.72, trackR: 1.74, ohF: 1.0, clearance: 0.095 }, stroke: 0.09, freq: 2.7,
      cd: 0.37, A: 2.05, steer: 40, lock: 0.4, vector: 1.6, driftControl: 0.9, boostCap: 0.25, armor: 1.1, nitro: [0.25, 9], grit: 0.55,
      paint: '#0b0b0d', finish: 'matte', accent: '#141416', trim: '#e8ecf2', glow: 0xdfe8ff, headColor: 0xdfeaff, rim: '#111114', caliper: '#c9d0d8', led: '#dfe8ff',
    }, T),
    celeste({
      id: 'celeste_underworld', name: 'Underworld', kind: 'underworld', category: 'Hipercarro infernal', voc: 'Explosão/Velocidade',
      cls: 'X', price: 9800000, cv: 2380, nm: 4000, mass: 1620, wf: 0.46, drive: 'AWD', top: 450, t100: 2.6,
      blurb: 'CELESTE Underworld: V12 6.8 biturbo de 2380 cv e 4000 N·m, AWD padrão (selecionável), Lamento das Almas (a cada 20 km percorridos, descarga de +35 % por 5 s sem nitro) e Rejeição Infernal (contato com rival: menos dano e perda de velocidade, repulsão limitada e +10 % por 2 s). Domina retomadas e contato; sofre com calor, consumo e potência sustentada.',
      redline: 9600, final: 3.4, curve: [[900, 450], [1000, 500], [2000, 1500], [3000, 2900], [4000, 4000], [5000, 3340], [6000, 2780], [7500, 2220], [9600, 1550], [9800, 1450]],
      tF: [305, 30, 21], tR: [365, 25, 22], dims: { length: 4.85, width: 2.1, height: 1.12, wheelbase: 2.84, trackF: 1.74, trackR: 1.76, ohF: 1.0, clearance: 0.1 }, stroke: 0.1, freq: 2.5,
      cd: 0.41, A: 2.1, steer: 40, lock: 0.45, vector: 1.2, driftControl: 0.8, boostCap: 0.35, armor: 0.7, nitro: [0.3, 6], grit: 0.85,
      paint: '#5a0f1c', finish: 'metallic', accent: '#1c1416', trim: '#f2ece8', glow: 0xff2030, headColor: 0xff3040, rim: '#101012', rimGlow: '#ff2030', caliper: '#d01a24', led: '#ff2030',
    }, T),
  ];
}
