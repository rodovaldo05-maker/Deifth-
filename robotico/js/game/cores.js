// Núcleos tecnológicos (BÍBLIA cap. 09, reformulação mais recente: sem magia nem poderes elementais).
// Uma habilidade ativa e uma passiva por núcleo. Custos, recarga, calor e limites ficam no gameplay; a animação
// do núcleo tem fases de ENTRADA / SUSTENTAÇÃO / SAÍDA em quadros (60 Hz) que alimentam os mecanismos do corpo
// em canais (anéis, válvulas, ventilação, placas, capacitores, bobinas, bocais, emissores, radiadores, base).
// Um núcleo equipado por vez; não altera a massa do solver nem a gravidade global.
import { V3, clamp, lerp, smooth } from '../core/math.js';
import { newHitId } from './combat.js';

const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const win = (f, a, b) => smooth(clamp((f - a) / Math.max(1, b - a), 0, 1));

// quadros de entrada e saída por núcleo (cap. 09)
export const CORE_PHASES = {
  ignis: { entry: 30, exit: 20 },     // 1–8 anéis aceleram; 9–18 válvulas/circuitos alimentam atuadores; 19–30 placas de ventilação abrem
  cryon: { entry: 36, exit: 30 },     // 1–10 válvulas abrem; 11–22 bombas/turbinas aceleram; 23–36 radiadores expandem, fluxo chega à arma
  voltrix: { entry: 24, exit: 18 },   // 1–8 capacitores acendem em sequência; 9–16 bobinas conduzem; 17–24 bocais se orientam
  aegiron: { entry: 30, exit: 24 },   // 1–8 destravar placas; 9–20 sobrepor armadura; 21–30 ampliar base e ajustar amortecedores
  nexoris: { entry: 30, exit: 30 },   // 1–12 três emissores se expandem; 13–30 anéis giram; 150 ticks de atração; inversão; 1–30 dissipa
};
// materiais suscetíveis ao campo do Nexoris (ferromagnéticos)
const FERRO = new Set(['metal']);

export class CoreController {
  constructor(actor, def) {
    this.actor = actor; this.def = def; this.id = def.id; this.ab = def.ability;
    this.cd = 0;          // recarga restante (s)
    this.active = 0;      // duração restante do efeito
    this.charges = 0; this.window = 0;   // Voltrix: impulsos especiais e janela
    this.field = null;    // Nexoris
    this.after = 0;       // Voltrix: custo posterior de eficiência (s)
    this.cooled = 0;      // Cryon: graus já retirados nesta ativação
    this.kinPool = 0;     // Voltrix: energia gasta em movimento ainda recuperável
    this.thermoT = 0;     // Ignis: energia recuperada do calor (diagnóstico)
    this.used = 0;
    this.ph = null;       // { name: 'entry'|'sus'|'exit', f }
    this.mech = { rings: 0, valves: 0, vents: 0, plates: 0, caps: 0, coils: 0, nozzles: 0, emit: 0, radiators: 0, base: 0, pumps: 0, glow: 0, spin: 1 };
    this.barrier = 0; this.barrierMax = 0;   // sem barreira (cap. 09: nada de barreira mágica); mantidos para a HUD
  }
  get on() { return this.active > 0 || this.window > 0 || !!this.field; }
  get ready() { return this.cd <= 0 && !this.on && !(this.ph && this.ph.name === 'exit' && this.id === 'cryon'); }
  get cdFrac() { return this.cd > 0 ? this.cd / this.ab.cooldown : 0; }
  canActivate(sys) { return this.ready && sys.canSpend(this.ab.cost) && sys.actionsAllowed; }
  // custo cobrado no início da animação do corpo; efeito no quadro de evento
  begin(sys) { if (!this.canActivate(sys)) return false; sys.spend(this.ab.cost, 'habilidade'); this.cd = this.ab.cooldown; this.used++; return true; }
  trigger(ctx) {
    const a = this.actor, sys = a.sys, ab = this.ab;
    const pos = a.S.pos.clone();
    a.events.push({ type: 'ability', core: this.id, pos });
    this.ph = { name: 'entry', f: 0 };
    switch (this.id) {
      case 'ignis': this.active = ab.duration; break;
      case 'cryon': this.active = ab.duration; this.cooled = 0; break;
      case 'voltrix': this.charges = ab.charges; this.window = ab.duration; break;
      case 'aegiron': this.active = ab.duration; break;
      case 'nexoris': {
        const c = pos.clone().addScaledVector(a.forward(), 3.5); c.y = pos.y + 1.2;
        this.field = { center: c, t: 0, dur: ab.pull, released: false };
        sys.addHeat(ab.heat, 'core');
        break;
      }
    }
  }
  tick(dt, ctx) {
    const a = this.actor, sys = a.sys, ab = this.ab;
    const wasOn = this.on;
    // recarga começa após o término do efeito
    if (this.cd > 0 && !this.on) this.cd = Math.max(0, this.cd - dt);
    if (this.active > 0) {
      this.active = Math.max(0, this.active - dt);
      if (this.id === 'ignis') a.extraHeat += ab.heatPerSec;          // calor acelerado
      if (this.id === 'cryon') {
        // retira até 40 °C nos primeiros 2 s, respeitando o mínimo operacional; consome energia durante o efeito
        const want = Math.min(ab.cool - this.cooled, ab.cool / 2 * dt);
        if (want > 0) this.cooled += sys.coolBy(want) ?? want;
        if (!this._drain(ab.drain * dt)) this.active = 0;   // sem energia: encerra
      }
    }
    if (this.window > 0) {
      this.window = Math.max(0, this.window - dt);
      if (this.window <= 0) { this.charges = 0; this.after = ab.afterDur; }
    }
    if (this.after > 0) this.after = Math.max(0, this.after - dt);
    if (this.field) this._field(dt, ctx);
    // ganchos no sistema: dissipação, calor das armas, recuperação de energia
    sys.coreDissipMul = this.id === 'cryon' && this.active > 0 ? 1 + ab.dissip : 1;
    sys.weaponHeatMul = this.id === 'cryon' && this.active > 0 ? 1 - ab.weaponHeat : 1;
    sys.regenMul = this.id === 'voltrix' && this.after > 0 ? ab.afterRegen : 1;
    this._passive(dt, ctx);
    // fases da animação do núcleo
    if (this.ph) {
      const P = CORE_PHASES[this.id];
      this.ph.f += dt * 60;
      if (this.ph.name === 'entry' && this.ph.f >= P.entry) this.ph = { name: 'sus', f: 0 };
      if (this.ph.name !== 'exit' && wasOn && !this.on) this.ph = { name: 'exit', f: 0, from: { ...this.mech } };
      if (this.ph.name === 'exit') {
        // Cryon fecha só quando a temperatura permitir; Ignis mantém ventilação enquanto quente
        const hold = this.id === 'cryon' && sys.temperature > 70 ? 'cryon' : this.id === 'ignis' && sys.temperature > 58 ? 'ignis' : null;
        if (!hold && this.ph.f >= P.exit) this.ph = null;
        else if (hold === 'cryon') this.ph.f = Math.min(this.ph.f, P.exit * 0.5);
      }
    }
    this._mech(dt);
  }
  // consumo contínuo: debita direto (não reinicia o atraso de recuperação de energia como um gasto pontual)
  _drain(ue) { const sys = this.actor.sys; if (sys.energy < ue) { sys.energy = 0; return false; } sys.energy -= ue; this.drained = (this.drained || 0) + ue; return true; }
  // ---------- passivas ----------
  _passive(dt, ctx) {
    const a = this.actor, sys = a.sys;
    if (this.id === 'ignis') {
      // Recuperação Termoenergética: acima de 60 °C converte calor residual em energia. A conversão retira calor
      // (não gera), só enche até a energia máxima e não roda sem fonte de calor: sem ciclo infinito.
      const rate = 1.4 * ramp(sys.temperature, 60, 100);
      if (rate > 0 && sys.energy < sys.maxEnergy) {
        const ue = Math.min(rate * dt, sys.maxEnergy - sys.energy);
        const got = sys.coolBy(ue * 0.35) ?? ue * 0.35;
        if (got > 0) { sys.energy += ue; this.thermoT += ue; }
      }
    }
  }
  // Voltrix passiva: Recuperação Cinética — parte da energia gasta em movimento volta na frenagem/aterrissagem,
  // nunca mais do que foi gasto
  onSpentMove(ue) { if (this.id === 'voltrix') this.kinPool = Math.min(60, this.kinPool + ue); }
  onBrake(strength) {
    if (this.id !== 'voltrix' || this.kinPool <= 0) return 0;
    const sys = this.actor.sys;
    const ue = Math.min(this.kinPool, clamp(strength, 0, 1) * 6, sys.maxEnergy - sys.energy);
    if (ue <= 0) return 0;
    this.kinPool -= ue; sys.energy += ue;
    return ue;
  }
  // Nexoris passiva: Ancoragem Eletromagnética em piso metálico adequado
  anchored() { return this.id === 'nexoris' && this.actor.groundMat === 'metal' && this.actor.S.grounded; }
  _field(dt, ctx) {
    const f = this.field, ab = this.ab, a = this.actor;
    f.t += dt;
    const pull = f.t < f.dur;
    if (pull) this._drain(ab.drain * dt);
    // só objetos ferromagnéticos suscetíveis reagem, com força limitada; madeira e pedra não
    for (const b of ctx.world.bodies) {
      if (!FERRO.has(b.matName)) continue;
      const d = b.pos.distanceTo(f.center); if (d > ab.radius || d < 0.2) continue;
      const dir = new V3().subVectors(f.center, b.pos).normalize();
      if (pull) { b.wake(); b.vel.addScaledVector(dir, Math.min(26, 900 / b.mass) * dt * 3); b.vel.y += 6 * dt; b.vel.multiplyScalar(1 - 1.5 * dt); }
    }
    for (const e of ctx.combat.enemiesOf(a.team)) {
      const p = e.center; if (!p) continue;
      const d = p.distanceTo(f.center); if (d > ab.radius + (e.radius || 0)) continue;
      if (e.light && e.nudge) { if (pull) e.nudge(new V3().subVectors(f.center, p).normalize().multiplyScalar(Math.min(7, d * 2)), dt); }
      else if (e.isBoss && e.stabilityDamage) e.stabilityDamage((pull ? 4 : 0) * dt, 'nexoris');   // boss: efeito limitado, não é levantado
    }
    if (!pull && !f.released) {
      f.released = true;
      a.events.push({ type: 'nexorisRelease', pos: f.center.clone() });
      const id = newHitId('nx');
      for (const b of ctx.world.bodies) {
        if (!FERRO.has(b.matName)) continue;
        const d = b.pos.distanceTo(f.center); if (d > ab.radius) continue;
        const dir = new V3().subVectors(b.pos, f.center).setY(0.5).normalize();
        b.applyImpulse(dir.multiplyScalar(b.mass * Math.min(14, 1600 / b.mass + 4) * (1 - d / ab.radius * 0.5)), b.pos);
        ctx.world.damageBody(b, 30, id);
      }
      for (const e of ctx.combat.enemiesOf(a.team)) {
        const p = e.center; if (!p) continue;
        const d = p.distanceTo(f.center); if (d > ab.radius + (e.radius || 0)) continue;
        const dir = new V3().subVectors(p, f.center).setY(0.3).normalize();
        if (e.isBoss) { e.stabilityDamage && e.stabilityDamage(18, 'nexoris'); ctx.combat.deliver(e, { damage: 40, stab: 0, dir, point: p.clone(), hitId: id, team: a.team, kind: 'field', part: 'core', weakMul: 1 }); }
        else ctx.combat.deliver(e, { damage: 70, stab: 80, dir, point: p.clone(), hitId: id, team: a.team, kind: 'field', part: 'torso', weakMul: 1 });
      }
    }
    if (f.t > f.dur + 0.6) this.field = null;
  }
  // ---------- canais mecânicos da animação do núcleo ----------
  _mech(dt) {
    const M = this.mech, ph = this.ph, id = this.id;
    const tgt = { rings: 0, valves: 0, vents: 0, plates: 0, caps: 0, coils: 0, nozzles: 0, emit: 0, radiators: 0, base: 0, pumps: 0, glow: 0, spin: 1 };
    if (ph) {
      const f = ph.f;
      let full = ph.name === 'sus' ? 1 : 0;
      if (ph.name === 'entry') {
        if (id === 'ignis') { tgt.rings = win(f, 0, 8); tgt.valves = win(f, 8, 18); tgt.vents = win(f, 18, 30); tgt.glow = win(f, 0, 18); }
        if (id === 'cryon') { tgt.valves = win(f, 0, 10); tgt.pumps = win(f, 10, 22); tgt.radiators = win(f, 22, 36); tgt.vents = win(f, 22, 36); tgt.glow = win(f, 0, 22); }
        if (id === 'voltrix') { tgt.caps = win(f, 0, 8); tgt.coils = win(f, 8, 16); tgt.nozzles = win(f, 16, 24); tgt.glow = win(f, 0, 16); }
        if (id === 'aegiron') { tgt.valves = win(f, 0, 8); tgt.plates = win(f, 8, 20); tgt.base = win(f, 20, 30); tgt.glow = win(f, 0, 20); }
        if (id === 'nexoris') { tgt.emit = win(f, 0, 12); tgt.rings = win(f, 12, 30); tgt.glow = win(f, 0, 30); }
      } else if (full) {
        for (const k of Object.keys(tgt)) if (k !== 'spin') tgt[k] = 0;
        if (id === 'ignis') { tgt.rings = tgt.valves = tgt.vents = tgt.glow = 1; tgt.pumps = 0.4 + 0.4 * Math.max(0, Math.sin(performance.now() / 160)); }
        if (id === 'cryon') { tgt.valves = tgt.pumps = tgt.radiators = tgt.vents = tgt.glow = 1; }
        if (id === 'voltrix') { tgt.caps = tgt.coils = tgt.nozzles = 1; tgt.glow = 0.8; }
        if (id === 'aegiron') { tgt.valves = tgt.plates = tgt.base = tgt.glow = 1; }
        if (id === 'nexoris') { tgt.emit = tgt.rings = tgt.glow = 1; if (this.field && this.field.released) tgt.spin = -1; }
      } else if (ph.name === 'exit') {
        const P = CORE_PHASES[id], k = 1 - win(f, 0, P.exit);
        for (const key of Object.keys(tgt)) if (key !== 'spin') tgt[key] = (ph.from ? ph.from[key] : 1) * k;
        if (id === 'ignis') tgt.vents = Math.max(tgt.vents, ramp(this.actor.sys.temperature, 55, 90));   // ventilação continua enquanto quente
        if (id === 'nexoris') tgt.spin = -1;
      }
    }
    const rate = 1 - Math.exp(-28 * dt);
    for (const k of Object.keys(M)) M[k] += (tgt[k] - M[k]) * (k === 'spin' ? 1 : rate);
  }
  // ---------- modificadores de gameplay ----------
  // força dos atuadores (Ignis): vale para golpes físicos (desarmado, lâmina, contato), não para projéteis
  dmgMul(temp, physical = true) { return this.id === 'ignis' && this.active > 0 && physical ? 1 + this.ab.force : 1; }
  stabOutMul() { return this.id === 'ignis' && this.active > 0 ? 1 + this.ab.stab : 1; }
  atkSpeedMul() { return this.id === 'ignis' && this.active > 0 ? 1 + this.ab.atkSpeed : 1; }
  moveMul() {
    if (this.id === 'voltrix' && this.window > 0) return 1 + this.ab.speed;
    if (this.id === 'aegiron' && this.active > 0) return 1 - this.ab.slow;
    return 1;
  }
  accelMul() { return this.id === 'voltrix' && this.window > 0 ? 1 + this.ab.accel : 1; }
  dashCostMul() { return 1; }
  dashIntervalMul() { return this.id === 'voltrix' && this.window > 0 ? this.ab.dashInterval : 1; }
  jumpMul() { return 1; }
  dashDistMul() { return 1; }
  defendStabMul() { return this.anchored() ? 0.8 : 1; }
  impactMul(kind) { return this.id === 'aegiron' && (kind === 'impact' || kind === 'splash') ? 0.85 : 1; }
  reduction() { return this.id === 'aegiron' && this.active > 0 ? this.ab.reduction : 0; }
  stabResist() { return (this.id === 'aegiron' && this.active > 0 ? 1 + this.ab.stab : 1) * (this.anchored() ? 1.2 : 1); }
  knockMul() { return (this.id === 'aegiron' && this.active > 0 ? 1 - this.ab.knock : 1) * (this.anchored() ? 0.7 : 1); }
  stanceMul() { return 1 + 0.18 * this.mech.base; }
  absorb(dmg) { return dmg; }
  get boost() { return clamp(this.mech.glow, 0, 1) + (this.field ? 0.3 : 0); }
}
