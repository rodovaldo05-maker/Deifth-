// OVERDRIVE — Pilotos de IA: usam a MESMA física do jogador (sem teleporte, sem bônus de aderência).
// Linha ideal + velocidade-alvo por curvatura/aderência, frenagem antecipada, ultrapassagem, defesa, nitro e recuperação.
import { clamp, lerp, RHO_AIR } from '../physics/math.js';

export const AI_PROFILES = {
  agressivo: { name: 'Agressivo', pace: 1.0, brake: 0.95, overtake: 1.0, defend: 0.8, nitro: 0.9, wobble: 0.15 },
  tecnico: { name: 'Técnico', pace: 0.98, brake: 1.0, overtake: 0.6, defend: 0.5, nitro: 0.5, wobble: 0.05 },
  velocidade: { name: 'Velocista', pace: 1.0, brake: 0.92, overtake: 0.8, defend: 0.4, nitro: 1.0, wobble: 0.1 },
  defensivo: { name: 'Defensivo', pace: 0.96, brake: 1.0, overtake: 0.4, defend: 1.0, nitro: 0.6, wobble: 0.05 },
  imprevisivel: { name: 'Imprevisível', pace: 0.99, brake: 0.9, overtake: 0.9, defend: 0.6, nitro: 0.8, wobble: 0.35 },
  equilibrado: { name: 'Equilibrado', pace: 0.98, brake: 0.97, overtake: 0.7, defend: 0.6, nitro: 0.7, wobble: 0.1 },
};

export class AIDriver {
  constructor(vehicle, track, profileId, skill) {
    this.v = vehicle; this.track = track;
    this.p = AI_PROFILES[profileId] || AI_PROFILES.equilibrado;
    this.profileId = profileId;
    this.skill = skill; // 0.8..1.0 margem de erro
    this.paceMul = 1; this.throttleCap = 1; // dificuldade por decisão (velocidade-alvo e uso do acelerador), sem bônus de física
    const rt = vehicle.rt;
    const mu = rt.wheels[0].tire.mu * 0.93 * (rt.aiGrip || 1); // aiGrip: aderência efetiva do conjunto (ex.: 6 rodas com arrasto entre eixos)
    const df = 0.5 * RHO_AIR * (rt.aero.ClAf + rt.aero.ClAr) / rt.mass;
    this.speed = track.speedProfile(mu * skill * this.p.pace, 120, mu * 0.82 * this.p.brake * skill, Math.max(0, df) * 0.9);
    this.offset = 0; this.offsetT = 0;
    this.stuckT = 0; this.reverseT = 0;
    this.proj = { i: 0, f: 0, d: 0, s: 0 };
    this.wobble = Math.random() * 10;
    this.nitroCool = 0;
  }

  update(dt, cars) {
    const v = this.v, tr = this.track, N = tr.N;
    const pr = tr.project(v.pos.x, v.pos.z, v.trackHint, this.proj);
    if (pr.i < 0) return;
    const i = pr.i;
    const sp = v.speed;
    // recuperação: preso contra muro
    if (this.reverseT > 0) {
      this.reverseT -= dt;
      v.input.throttle = 0; v.input.brake = 1; v.input.handbrake = 0;
      v.input.steer = -this.revSteer;
      return;
    }
    if (sp < 1.5 && v.input.throttle > 0.5) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt);
    if (this.stuckT > 1.8) { this.stuckT = 0; this.reverseT = 1.4; this.revSteer = Math.sign(pr.d) || 1; return; }

    // ultrapassagem / defesa: ajusta deslocamento lateral alvo
    let desired = 0;
    const mySp = sp;
    for (const o of cars) {
      if (o.v === v) continue;
      const op = o.proj;
      if (!op || op.i < 0) continue;
      let ds = (op.s - pr.s); if (ds > tr.length / 2) ds -= tr.length; if (ds < -tr.length / 2) ds += tr.length;
      const lat = op.d - pr.d;
      if (ds > 0 && ds < 22 && Math.abs(lat) < 3.2 && mySp > o.v.speed - 2) {
        // carro à frente: escolhe o lado com mais espaço
        const room = tr.hw[i] - 1.2;
        const side = op.d > 0 ? -1 : 1;
        desired = clamp(op.d + side * 3.2, -room, room) - tr.lineOff[i];
        desired *= this.p.overtake;
      } else if (ds < 0 && ds > -15 && Math.abs(lat) < 4 && o.isPlayer && this.p.defend > 0.7) {
        desired = clamp(op.d - tr.lineOff[i], -2, 2) * 0.4 * this.p.defend;
      }
    }
    this.offsetT = desired;
    this.offset += clamp(this.offsetT - this.offset, -2.5 * dt, 2.5 * dt);
    this.wobble += dt;
    const wob = Math.sin(this.wobble * 0.7) * this.p.wobble * (1.2 - this.skill) * 3;

    // ponto alvo (pure pursuit) com antecipação proporcional à velocidade
    const look = 7 + sp * 0.5;
    const j = Math.floor((pr.s + look) / tr.ds) % N;
    const off = clamp(tr.lineOff[j] + this.offset + wob, -tr.hw[j] + 1.0, tr.hw[j] - 1.0);
    const tp = tr.pointAt(pr.s + look, off);
    const dx = tp.x - v.pos.x, dz = tp.z - v.pos.z;
    // para o referencial do carro (+x = esquerda)
    const lx = dx * v.right.x + dz * v.right.z, lz = dx * v.fwd.x + dz * v.fwd.z;
    const ang = Math.atan2(lx, Math.max(lz, 0.5));
    const maxA = v.rt.steer.maxAngle;
    let steer = -ang / maxA * 1.6;
    steer += v.yawRate * 0.04; // amortecimento
    // contraesterço natural se a traseira escapar
    if (Math.abs(v.beta) > 0.12 && v.speedFwd > 5) steer = clamp(steer - v.beta * 1.2 / maxA, -1, 1);
    v.input.steer = clamp(steer, -1, 1);

    // velocidade-alvo: mínimo do perfil um pouco à frente
    let vt = 999;
    const reach = Math.ceil((sp * 0.6 + 4) / tr.ds);
    for (let q = 0; q <= reach; q++) vt = Math.min(vt, this.speed[(i + q) % N]);
    vt *= this.paceMul;
    const err = vt - sp;
    let thr = Math.min(this.throttleCap, clamp(err * 0.35 + 0.6, 0, 1)), brk = clamp(-err * 0.25 - 0.05, 0, 1);
    if (err < -2.5) thr = 0;
    if (Math.abs(v.beta) > 0.18) thr *= 0.5;
    // largada: acelera
    v.input.throttle = thr; v.input.brake = brk; v.input.handbrake = 0;
    // nitro em retas
    this.nitroCool -= dt;
    let straight = true;
    for (let q = 0; q < 60; q += 6) if (tr.lineCurv[(i + q) % N] > 1 / 300) { straight = false; break; }
    v.input.nitro = straight && sp > 20 && v.nitro > 0.25 && this.nitroCool < 0 && Math.random() < this.p.nitro ? 1 : 0;
    if (!straight && v.input.nitro) this.nitroCool = 2;
    // modo da fabricante: mesmas condições e custos do jogador; a IA só decide quando usar
    const m = v.rt.mode, ms = v.mode;
    if (ms.state === 'ready' && m && m.fx) {
      const fx = m.fx;
      let want = false;
      if (fx.tq || fx.boostMul) want = (straight && sp > 15) || (fx.hi <= 0.65 && sp < 25 && thr > 0.9);
      if (fx.cdMul && fx.cdMul < 1) want = straight && sp > 40;
      else if (fx.clMul > 1) want = !straight && sp > 25;
      if (fx.lockAdd && !fx.tq) want = Math.abs(v.beta) > 0.15 || (sp < 20 && thr > 0.9);
      if (want && Math.random() < this.p.nitro * dt * 4) v.requestMode();
    }
  }
}
