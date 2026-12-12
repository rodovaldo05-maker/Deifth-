// Núcleos (guia 08): habilidade no botão HABILIDADE (custo único, recarga) e passiva automática.
// Um núcleo equipado por vez. Modificadores de força/inércia aplicados de forma estável (sem alterar a massa
// do solver abruptamente). Boss colossal recebe só pressão limitada/dano de estabilidade do Nexoris.
import { V3, clamp, lerp } from '../core/math.js';
import { newHitId } from './combat.js';

const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

export class CoreController {
  constructor(actor, def) {
    this.actor = actor; this.def = def; this.id = def.id; this.ab = def.ability;
    this.cd = 0;          // recarga restante (s)
    this.active = 0;      // duração restante do efeito
    this.barrier = 0; this.barrierMax = 0;
    this.charges = 0; this.window = 0;   // Voltrix
    this.field = null;    // Nexoris
    this.used = 0;
  }
  get ready() { return this.cd <= 0 && this.active <= 0 && this.window <= 0 && !this.field; }
  get cdFrac() { return this.cd > 0 ? this.cd / this.ab.cooldown : 0; }
  canActivate(sys) { return this.ready && sys.canSpend(this.ab.cost) && sys.actionsAllowed; }
  // custo cobrado no início da animação; efeito no quadro de evento
  begin(sys) { if (!this.canActivate(sys)) return false; sys.spend(this.ab.cost, 'habilidade'); this.cd = this.ab.cooldown; this.used++; return true; }
  trigger(ctx) {
    const a = this.actor, sys = a.sys, ab = this.ab;
    const pos = a.S.pos.clone();
    a.events.push({ type: 'ability', core: this.id, pos });
    switch (this.id) {
      case 'ignis': this.active = ab.duration; break;
      case 'cryon': {
        sys.coolBy(ab.cool);
        for (const e of ctx.combat.enemiesOf(a.team)) {
          const p = e.feet || e.center; if (!p) continue;
          if (p.distanceTo(pos) <= ab.radius + (e.radius || 0)) e.applySlow && e.applySlow(ab.slow, ab.slowDur);
        }
        break;
      }
      case 'voltrix': this.charges = ab.charges; this.window = ab.window; break;
      case 'aegiron': this.active = ab.duration; this.barrierMax = this.barrier = sys.maxHp * ab.barrier; break;
      case 'nexoris': {
        const c = pos.clone().addScaledVector(a.forward(), 3.5); c.y = pos.y + 1.2;
        this.field = { center: c, t: 0, dur: ab.pull, released: false };
        sys.addHeat(ab.heat, 'core');
        break;
      }
    }
  }
  tick(dt, ctx) {
    const a = this.actor, sys = a.sys;
    // recarga começa após o término do efeito
    if (this.cd > 0 && this.active <= 0 && this.window <= 0 && !this.field) this.cd = Math.max(0, this.cd - dt);
    if (this.active > 0) {
      this.active = Math.max(0, this.active - dt);
      if (this.id === 'ignis') a.extraHeat += this.ab.heatPerSec;
      if (this.active <= 0 && this.id === 'aegiron') this.barrier = 0;
    }
    if (this.window > 0) { this.window = Math.max(0, this.window - dt); if (this.window <= 0) this.charges = 0; }
    if (this.field) this._field(dt, ctx);
  }
  _field(dt, ctx) {
    const f = this.field, ab = this.ab, a = this.actor;
    f.t += dt;
    const pull = f.t < f.dur;
    for (const b of ctx.world.bodies) {
      const d = b.pos.distanceTo(f.center); if (d > ab.radius || d < 0.2) continue;
      const dir = new V3().subVectors(f.center, b.pos).normalize();
      if (pull) { b.wake(); b.vel.addScaledVector(dir, Math.min(26, 900 / b.mass) * dt * 3); b.vel.y += 6 * dt; b.vel.multiplyScalar(1 - 1.5 * dt); }
    }
    for (const e of ctx.combat.enemiesOf(a.team)) {
      const p = e.center; if (!p) continue;
      const d = p.distanceTo(f.center); if (d > ab.radius + (e.radius || 0)) continue;
      if (e.light && e.nudge) { if (pull) e.nudge(new V3().subVectors(f.center, p).normalize().multiplyScalar(Math.min(7, d * 2)), dt); }
      else if (e.isBoss && e.stabilityDamage) e.stabilityDamage((pull ? 4 : 0) * dt, 'nexoris');
    }
    if (!pull && !f.released) {
      f.released = true;
      a.events.push({ type: 'nexorisRelease', pos: f.center.clone() });
      const id = newHitId('nx');
      for (const b of ctx.world.bodies) {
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
  // ---------- modificadores ----------
  dmgMul(temp) {
    let m = 1;
    if (this.id === 'ignis') { m += 0.2 * ramp(temp, 50, 100); if (this.active > 0) m += this.ab.dmg; }
    return m;
  }
  atkSpeedMul() { return this.id === 'ignis' && this.active > 0 ? 1 + this.ab.atkSpeed : 1; }
  moveMul() { if (this.id === 'ignis' && this.active > 0) return 1 + this.ab.move; if (this.id === 'aegiron' && this.active > 0) return 1 - this.ab.slow; return 1; }
  dashCostMul() { return this.id === 'voltrix' ? 0.75 : 1; }
  dashIntervalMul() { return this.id === 'voltrix' ? 0.8 : 1; }
  jumpMul() { return this.id === 'nexoris' ? 1.08 : 1; }           // massa efetiva −15% no salto
  dashDistMul() { return this.id === 'nexoris' ? 1.06 : 1; }
  defendStabMul() { return this.id === 'nexoris' ? 0.8 : 1; }       // massa +25% na defesa
  impactMul(kind) { return this.id === 'aegiron' && (kind === 'impact' || kind === 'splash') ? 0.85 : 1; }
  reduction() { return this.id === 'aegiron' && this.active > 0 ? this.ab.reduction : 0; }
  stabResist() { return this.id === 'aegiron' && this.active > 0 ? 1 + this.ab.stab : 1; }
  // barreira absorve depois da mitigação, com teto por golpe (não invulnerável)
  absorb(dmg) {
    if (this.barrier <= 0) return dmg;
    const cap = dmg * 0.8;
    const take = Math.min(this.barrier, cap);
    this.barrier -= take;
    return dmg - take;
  }
  get boost() { return (this.active > 0 ? 1 : 0) + (this.window > 0 ? 0.8 : 0) + (this.field ? 1 : 0); }
}
