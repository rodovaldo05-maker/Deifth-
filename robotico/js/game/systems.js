// Sistemas internos (guia 06): energia (UE), temperatura por zonas com condução, pressão hidráulica e
// condição de peças. Lógica pura (sem Three.js) para poder ser testada em Node.
// Equação por zona: C·dT/dt = P_gerada − k_amb·(T − T_amb) + Σ k_ij·(T_j − T_i). Tudo multiplicado por dt.

export const T_AMB = 28;          // °C (escala ficcional de operação)
export const THERMAL_BANDS = [
  { max: 59, id: 'normal', label: 'NORMAL' },
  { max: 79, id: 'ventilacao', label: 'VENTILAÇÃO' },
  { max: 99, id: 'alerta', label: 'ALERTA' },
  { max: 119, id: 'superaquecimento', label: 'SUPERAQUECIMENTO' },
  { max: Infinity, id: 'critico', label: 'PROTEÇÃO CRÍTICA' },
];
export const CRITICAL_ON = 120, CRITICAL_OFF = 90;   // histerese
export const PRESSURE_BANDS = [
  { min: 80, id: 'plena', label: 'POTÊNCIA PLENA', force: 1.0 },
  { min: 50, id: 'normal', label: 'NORMAL', force: 1.0 },
  { min: 25, id: 'reduzida', label: 'FORÇA REDUZIDA', force: 0.82 },
  { min: 0.0001, id: 'limitada', label: 'ESFORÇO LIMITADO', force: 0.65 },
  { min: -Infinity, id: 'bloqueada', label: 'SEM PRESSÃO', force: 0.5 },
];
export const CONDITION_BANDS = [
  { min: 76, id: 'normal', label: 'NORMAL' },
  { min: 51, id: 'desgaste', label: 'DESGASTE' },
  { min: 26, id: 'reduzida', label: 'EFICIÊNCIA REDUZIDA' },
  { min: 0.0001, id: 'falhas', label: 'FALHAS' },
  { min: -Infinity, id: 'desativada', label: 'DESATIVADA' },
];
export const PART_GROUPS = ['torso', 'cabeca', 'braco_L', 'braco_R', 'perna_L', 'perna_R'];
export const PART_LABELS = { torso: 'Tronco / radiadores', cabeca: 'Cabeça / sensores', braco_L: 'Braço esquerdo', braco_R: 'Braço direito', perna_L: 'Perna esquerda', perna_R: 'Perna direita' };

export const thermalBand = (T) => THERMAL_BANDS.find((b) => T <= b.max);
export const pressureBand = (p) => PRESSURE_BANDS.find((b) => p >= b.min);
export const conditionBand = (c) => CONDITION_BANDS.find((b) => c >= b.min);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

// Zonas térmicas: capacidade (J/°C ficcional), condutância ao ambiente e às vizinhas.
const ZONES = {
  core: { C: 1.0, kAmb: 0.05 },
  arma: { C: 0.6, kAmb: 0.09 },
  motores: { C: 0.9, kAmb: 0.07 },
  corpo: { C: 1.5, kAmb: 0.10 },
};
const LINKS = [['core', 'corpo', 0.35], ['arma', 'corpo', 0.18], ['motores', 'corpo', 0.3], ['core', 'motores', 0.1]];
const C_TOTAL = Object.values(ZONES).reduce((a, z) => a + z.C, 0);

export class InternalSystems {
  // stats: derive(ch); mods: moduleEffects(); core: CORE (passiva entra por flags)
  constructor(stats, mods = {}, coreId = null) {
    this.stats = stats; this.mods = mods; this.coreId = coreId;
    this.maxHp = stats.hp; this.hp = stats.hp;
    this.maxEnergy = stats.energy + (mods.energyCap || 0);
    this.energy = this.maxEnergy;
    this.pressure = 100;
    this.T = {}; for (const k of Object.keys(ZONES)) this.T[k] = T_AMB + 6;
    this.critical = false; this.criticalTime = 0;
    this.condition = Object.fromEntries(PART_GROUPS.map((g) => [g, 100]));
    this.lastSpend = -10; this.time = 0;
    this.fan = 0;            // 0..1 ventilação ativa
    this.coolingOn = false;
    this.events = [];        // {type:'band'|'critical'|'thermalDamage'|'partBand'|'denied', ...}
    this.prevBand = 'normal';
    this.prevPartBand = Object.fromEntries(PART_GROUPS.map((g) => [g, 'normal']));
    this.drains = {};        // drenos contínuos nomeados (UE/s), ligados/desligados a cada tick
    this.heatGenMul = 1 + (mods.heatGen || 0) - (coreId === 'cryon' ? 0.15 : 0);
    this.lastTemp = this.temperature;
  }

  // ---------- temperatura ----------
  get temperature() { let s = 0; for (const [k, z] of Object.entries(ZONES)) s += this.T[k] * z.C; return s / C_TOTAL; }
  get band() { return this.critical ? THERMAL_BANDS[4] : thermalBand(this.temperature); }
  zoneTemp(k) { return this.T[k]; }
  // Adiciona calor equivalente a "dT graus" na média (valores do guia: +3 °C lâmina, +15 °C canhão...)
  addHeat(dT, zone = 'corpo') {
    if (dT <= 0) return;
    const Q = dT * C_TOTAL * this.heatGenMul * (zone === 'arma' ? this.weaponHeatMul || 1 : 1);
    this.T[zone] += Q / ZONES[zone].C;
  }
  // Resfriamento direto (Cryon), respeitando o limite operacional (não abaixo do ambiente)
  // Devolve quantos graus foram retirados de fato (0 quando já está no mínimo operacional).
  coolBy(dT) {
    const t = this.temperature, target = Math.max(T_AMB, t - dT);
    const k = t > T_AMB ? (target - T_AMB) / (t - T_AMB) : 1;
    for (const z of Object.keys(ZONES)) this.T[z] = T_AMB + (this.T[z] - T_AMB) * k;
    return Math.max(0, t - this.temperature);
  }
  dissipationMul() {
    const m = this.mods;
    let k = this.stats.cooling * (1 + (m.dissipation || 0) + (m.passiveDissipation || 0));
    if (this.coreId === 'cryon') k *= 1.35;          // passiva Eficiência Térmica
    k *= this.coreDissipMul || 1;                     // Resfriamento Forçado: +150% durante o efeito
    // radiadores no tronco: condição reduz dissipação (sem zerar)
    k *= lerp(0.55, 1, this.partEff('torso'));
    if (this.inWater) k *= 1 + 0.9 * (1 - (m.waterPenalty ? 0.5 : 0));
    return k;
  }

  // ---------- energia ----------
  canSpend(ue) { return this.energy >= ue - 1e-6; }
  spend(ue, tag = '') {
    if (ue <= 0) return true;
    if (!this.canSpend(ue)) { this.events.push({ type: 'denied', what: 'energia', tag }); return false; }
    this.energy -= ue; this.lastSpend = this.time; return true;
  }
  setDrain(name, ue) { this.drains[name] = ue; }

  // ---------- pressão ----------
  get pBand() { return pressureBand(this.pressure); }
  canPressure(p) { return this.pressure >= Math.min(p, 15) && !this.pressureLocked; }
  usePressure(p) {
    const k = 1 + (this.mods.hydraulicUse || 0);
    if (this.pressureLocked) { this.events.push({ type: 'denied', what: 'pressao' }); return false; }
    this.pressure = Math.max(0, this.pressure - p * k);
    if (this.pressure <= 0) this.pressureLocked = true;   // 0: bloqueia grandes esforços até recuperar
    return true;
  }

  // ---------- condição de peças ----------
  partEff(g) { // eficiência 0..1 a partir da condição (faixas do guia), com piso para não tornar irrecuperável
    const c = this.condition[g];
    if (c <= 0) return 0.35;
    if (c <= 25) return 0.55;
    if (c <= 50) return 0.75;
    if (c <= 75) return 0.93;
    return 1;
  }
  damagePart(g, amount) {
    if (!(g in this.condition)) g = 'torso';
    this.condition[g] = Math.max(0, this.condition[g] - amount);
    const b = conditionBand(this.condition[g]).id;
    if (b !== this.prevPartBand[g]) { this.events.push({ type: 'partBand', group: g, band: b }); this.prevPartBand[g] = b; }
  }
  repairPart(g, amount, allowRevive = false) {
    if (this.condition[g] <= 0 && !allowRevive) return;
    this.condition[g] = Math.min(100, this.condition[g] + amount);
    this.prevPartBand[g] = conditionBand(this.condition[g]).id;
  }
  // Modificadores derivados (sem multiplicar penalidades até o irrecuperável)
  get speedMul() {
    const legs = Math.min(this.partEff('perna_L'), this.partEff('perna_R')) * 0.6 + (this.partEff('perna_L') + this.partEff('perna_R')) * 0.2;
    const heat = this.band.id === 'critico' ? 0.75 : 1;
    return Math.max(0.55, legs * heat * (this.pressureLocked ? 0.85 : 1));
  }
  get forceMul() { return this.stats.force * (1 + (this.mods.force || 0)) * this.pBand.force * lerp(0.6, 1, this.partEff('braco_R')) * this.powerMul; }
  get powerMul() { // potência cai a partir de 80 °C
    const t = this.temperature;
    return 1 - 0.25 * ramp(t, 80, 120);
  }
  get stabilityMul() {
    let s = this.stats.stability * (1 + (this.mods.stability || 0));
    if (this.coreId === 'aegiron') s *= 1.25;
    s *= lerp(0.7, 1, Math.min(this.partEff('perna_L'), this.partEff('perna_R')));
    return s;
  }
  get aimMul() { return lerp(0.5, 1, this.partEff('cabeca')); }   // sensores: assistência e dispersão
  get highPowerAllowed() { return !this.critical && this.temperature < 100 && this.pBand.id !== 'bloqueada'; }
  get heavyAllowed() { return !this.critical && this.temperature < 100 && this.pressure > 0 && !this.pressureLocked; }
  get actionsAllowed() { return !this.critical; }   // crítico: interrompe ações de alta carga; preserva movimento

  // ---------- passo de simulação ----------
  // inp: { running(0..1), defending, inCombat, gyroActive, aiming, airThrust }
  tick(dt, inp = {}) {
    this.time += dt;
    const m = this.mods;
    // 1) geração de calor contínua (sempre * dt)
    const gen = this.heatGenMul;
    this.T.motores += (0.55 * (inp.running || 0) * C_TOTAL * gen / ZONES.motores.C) * dt * 0.35;
    this.T.core += (0.12 * C_TOTAL * gen / ZONES.core.C) * dt * 0.35;      // núcleo em operação
    if (inp.extraHeat) this.T.core += inp.extraHeat * C_TOTAL * gen / ZONES.core.C * dt;
    if (inp.airThrust && m.airHeat) this.T.motores += m.airHeat * C_TOTAL * gen / ZONES.motores.C * dt;
    if (m.pumpHeat) this.T.corpo += m.pumpHeat * 0.3 * C_TOTAL / ZONES.corpo.C * dt * (this.pressure < 100 ? 1 : 0.2);
    // 2) ventilação ativa (refrigeração consome energia) acima de 60 °C; prioridade máxima de energia
    const t = this.temperature;
    const wantFan = clamp((t - 55) / 30, 0, 1);
    this.fan += (wantFan - this.fan) * Math.min(1, dt * 2.5);
    const fanCost = this.fan * 1.6 + (m.activeDissipation ? this.fan * (m.activeDrain || 3) : 0);
    const fanPowered = this.energy > 0.5 || this.fan < 0.05;
    this.coolingOn = fanPowered && this.fan > 0.05;
    // 3) dissipação para o ambiente e condução entre zonas
    const dm = this.dissipationMul();
    const active = this.coolingOn ? this.fan * (0.9 + (m.activeDissipation || 0) * 2) : 0;
    for (const [k, z] of Object.entries(ZONES)) {
      const kAmb = z.kAmb * dm * (1 + active);
      const dT = this.T[k] - T_AMB;
      // dissipação passiva limitada ao equilíbrio ambiental (não esfria abaixo do ambiente)
      const loss = Math.min(dT, kAmb * dT * dt * (1 + Math.max(0, dT) / 120));
      this.T[k] -= Math.max(0, loss);
    }
    for (const [a, b, k] of LINKS) {
      const flow = k * (this.T[a] - this.T[b]) * dt;
      this.T[a] -= flow / ZONES[a].C; this.T[b] += flow / ZONES[b].C;
    }
    // 4) histerese do estado crítico
    const T2 = this.temperature;
    if (!this.critical && T2 >= CRITICAL_ON) { this.critical = true; this.events.push({ type: 'critical', on: true }); }
    else if (this.critical && T2 < CRITICAL_OFF) { this.critical = false; this.criticalTime = 0; this.events.push({ type: 'critical', on: false }); }
    // dano térmico só com exposição crítica persistente
    if (this.critical && T2 >= CRITICAL_ON) {
      this.criticalTime += dt;
      if (this.criticalTime > 4) { const d = 6 * dt; this.hp = Math.max(1, this.hp - d); this.damagePart('torso', 1.5 * dt); this.events.push({ type: 'thermalDamage', amount: d }); }
    } else this.criticalTime = Math.max(0, this.criticalTime - dt);
    const band = this.band.id;
    if (band !== this.prevBand) { this.events.push({ type: 'band', band, from: this.prevBand }); this.prevBand = band; }
    // 5) energia: drenos contínuos (refrigeração tem prioridade, sensores, depois o resto)
    let drain = fanCost;
    const order = Object.entries(this.drains);
    for (const [, v] of order) drain += v;
    if (drain > 0) {
      // emergência: com pouca energia, desliga drenos não essenciais (mantém refrigeração e controle básico)
      if (this.energy < 8) drain = fanCost * 0.6;
      this.energy = Math.max(0, this.energy - drain * dt);
    }
    // recuperação: atraso curto após gasto, reduzida no alerta; reserva mínima passiva impede softlock
    const sinceSpend = this.time - this.lastSpend;
    let regen = (this.maxEnergy / 100) * 11 / (m.regenTime || 1);
    regen *= 1 - 0.45 * ramp(t, 80, 110);
    if (sinceSpend < 0.7) regen *= 0.15;
    if (inp.defending) regen *= 0.5;
    regen *= this.regenMul || 1;   // Voltrix: custo posterior de eficiência
    const floorRegen = this.energy < 10 ? 2.5 : 0;  // recuperação passiva mínima
    this.energy = Math.min(this.maxEnergy, this.energy + Math.max(regen, floorRegen) * dt);
    // 6) pressão hidráulica: bomba no tronco (condição reduz recuperação, sem zerar)
    const pumpEff = lerp(0.45, 1, this.partEff('torso'));
    const pRegen = 14 * (1 + (m.pressureRegen || 0)) * pumpEff * (inp.defending ? 0.6 : 1);
    this.pressure = Math.min(100, this.pressure + pRegen * dt);
    if (this.pressureLocked && this.pressure >= 20) this.pressureLocked = false;
    // 7) módulo de manutenção: restaura lentamente fora de combate (não ressuscita peças destruídas)
    if (m.repairRate && !inp.inCombat) {
      let any = false;
      for (const g of PART_GROUPS) if (this.condition[g] > 0 && this.condition[g] < 100) { this.repairPart(g, m.repairRate * dt); any = true; }
      this.setDrain('manutencao', any ? (m.repairDrain || 1.5) : 0);
    }
    this.lastTemp = T2;
  }
  // consome eventos
  drainEvents() { const e = this.events; this.events = []; return e; }
  // estação de manutenção: reparo completo (inclusive peças destruídas), recarga, pressão e resfriamento
  restoreAll() {
    this.hp = this.maxHp; this.energy = this.maxEnergy; this.pressure = 100;
    for (const k of Object.keys(this.T)) this.T[k] = T_AMB + 6;
    this.critical = false; this.criticalTime = 0; this.fan = 0;
    for (const g of PART_GROUPS) {
      this.condition[g] = 100;
      if (this.prevPartBand[g] !== 'normal') { this.prevPartBand[g] = 'normal'; this.events.push({ type: 'partBand', group: g, band: 'normal' }); }
    }
    if (this.prevBand !== 'normal') { this.events.push({ type: 'band', band: 'normal', from: this.prevBand }); this.prevBand = 'normal'; }
  }
  snapshot() {
    return { hp: this.hp, maxHp: this.maxHp, energy: this.energy, maxEnergy: this.maxEnergy, temp: this.temperature, band: this.band, pressure: this.pressure, pBand: this.pBand, critical: this.critical, condition: { ...this.condition }, fan: this.fan, zones: { ...this.T } };
  }
}
