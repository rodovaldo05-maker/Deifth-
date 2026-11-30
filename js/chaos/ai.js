// OVERDRIVE — Rally Chaos: IA de combate. Estados: explorar, perseguir, atacar, esquivar, recuperar (drift/preso),
// reparar, fugir e disputar objetivo. Decisões a ~5–10 Hz (conforme a dificuldade); a pilotagem roda a cada passo.
// Usa as MESMAS regras do jogador: munição, calor, aderência, dano e visibilidade (linha de visada pelo relevo e rochas).
// A dificuldade muda tempo de reação, precisão da mira e agressividade — nunca teleporte nem bônus de física.
import { clamp } from '../physics/math.js';

const DIFF = [
  { react: 0.2, aimErr: 0.06, aggr: 0.6, fireDisc: 0.55, view: 160 },
  { react: 0.15, aimErr: 0.04, aggr: 0.8, fireDisc: 0.75, view: 200 },
  { react: 0.12, aimErr: 0.025, aggr: 1.0, fireDisc: 0.9, view: 240 },
  { react: 0.1, aimErr: 0.015, aggr: 1.15, fireDisc: 1, view: 280 },
];
const ROLES = ['leve', 'interceptador', 'pesado', 'atirador'];

export class ChaosAI {
  constructor(c, S, difficulty, rnd = Math.random) {
    this.c = c; this.S = S; this.d = DIFF[difficulty] ?? DIFF[1]; this.rnd = rnd;
    this.state = 'explore'; this.t = rnd() * 0.2; this.target = null; this.wp = null; this.stuckT = 0; this.revT = 0;
    this.role = c.boss ? 'chefe' : ROLES[c.idx % ROLES.length];
    this.prefDist = this.role === 'atirador' ? 70 : this.role === 'pesado' ? 25 : this.role === 'interceptador' ? 18 : 35;
    this.fire = [false, false]; this.aim = null; this.orbit = rnd() < 0.5 ? 1 : -1;
  }
  enemiesOf() { return this.S.cars.filter((o) => o !== this.c && o.alive && !this.S.allies(o, this.c)); }
  visible(o) {
    const v = this.c.v, ov = o.v, d = Math.hypot(ov.pos.x - v.pos.x, ov.pos.z - v.pos.z);
    if (d > this.d.view * (this.S.storm ? 0.45 : 1)) return false;
    if (d < 45) return true;
    return this.S.arena.lineOfSight(v.pos.x, v.pos.y + 1, v.pos.z, ov.pos.x, ov.pos.y + 1, ov.pos.z);
  }
  decide() {
    const c = this.c, v = c.v, S = this.S;
    const hpR = c.hp / c.maxHp, ammo = c.weapons[0].ammo + (c.weapons[0].reloadT > 0 ? c.weapons[0].def.cap : 0);
    // alvo: inimigo visível mais próximo (pesando o líder em "caça ao líder" e o chefe)
    let best = null, bd = Infinity;
    for (const o of this.enemiesOf()) {
      if (!this.visible(o)) continue;
      let d = Math.hypot(o.v.pos.x - v.pos.x, o.v.pos.z - v.pos.z);
      if (o.boss) d *= 0.6; if (S.event?.kind === 'leader' && S.event.leader === o) d *= 0.7; if (o.isPlayer) d *= 0.9;
      if (d < bd) { bd = d; best = o; }
    }
    this.target = best;
    const hitRecently = S.time - (c.lastHurt ?? -99) < 1.5;
    if (v.flipTime > 0.5 || Math.abs(v.beta) > 0.9) this.state = 'recover';
    else if (hpR < 0.22 && best && bd < 80) this.state = 'flee';
    else if (hpR < 0.4 && S.nearestSupply(c, 'repair')) this.state = 'repair';
    else if (best && bd < this.prefDist * 2.4 && ammo > 0) this.state = hitRecently && hpR < 0.6 && this.rnd() < 0.35 ? 'evade' : 'attack';
    else if (best) this.state = 'pursue';
    else if (S.event?.kind === 'zone' && this.rnd() < 0.5 * this.d.aggr) this.state = 'objective';
    else this.state = 'explore';
    if (ammo <= 0 && c.weapons[0].reloadT <= 0) c.weapons[0].reload();
    // ponto de navegação
    // comboio: segue a rota; só desvia para atacar quem chega perto (torreta)
    if (c.convoy) { if (best && bd < 70) this.state = 'attack'; else { this.state = 'explore'; this.wp = c.convoy.to; } this.prefDist = 30; return; }
    if (this.state === 'explore') {
      // rival detectado no radar (até ~700 m, sem precisar de visada): ruma para a região dele (grupos móveis)
      if (!this.hunt || this.rnd() < 0.08) {
        let nb = null, nd = 700 * this.d.aggr;
        for (const o of this.enemiesOf()) { const d = Math.hypot(o.v.pos.x - v.pos.x, o.v.pos.z - v.pos.z); if (d < nd) { nd = d; nb = o; } }
        this.hunt = nb;
      }
      if (this.hunt && this.hunt.alive) this.wp = { x: this.hunt.v.pos.x + (this.rnd() - 0.5) * 60, z: this.hunt.v.pos.z + (this.rnd() - 0.5) * 60 };
      else if (!this.wp || Math.hypot(this.wp.x - v.pos.x, this.wp.z - v.pos.z) < 30) this.wp = S.director.waypoint(c, this.rnd);
    } else if (this.state === 'repair') { const s = S.nearestSupply(c, 'repair'); this.wp = { x: s.x, z: s.z }; }
    else if (this.state === 'objective') this.wp = { x: S.event.x, z: S.event.z };
    else if (this.state === 'flee' && best) { const dx = v.pos.x - best.v.pos.x, dz = v.pos.z - best.v.pos.z, l = Math.hypot(dx, dz) || 1; this.wp = { x: v.pos.x + dx / l * 120, z: v.pos.z + dz / l * 120 }; }
  }
  // pilotagem + disparo (a cada passo físico)
  update(dt) {
    const c = this.c, v = c.v, S = this.S, I = v.input;
    this.t -= dt; if (this.t <= 0) { this.t = this.d.react * (0.8 + this.rnd() * 0.5); this.decide(); }
    let tx, tz, speed = 30;
    const T = this.target && this.target.alive ? this.target : null;
    if ((this.state === 'attack' || this.state === 'pursue' || this.state === 'evade') && T) {
      const dx = T.v.pos.x - v.pos.x, dz = T.v.pos.z - v.pos.z, d = Math.hypot(dx, dz) || 1;
      if (this.state === 'pursue' || d > this.prefDist * 1.3) { tx = T.v.pos.x + T.v.vel.x * 0.6; tz = T.v.pos.z + T.v.vel.z * 0.6; speed = 45; }
      else if (this.state === 'evade') { const a = Math.atan2(dz, dx) + this.orbit * 1.9; tx = v.pos.x + Math.cos(a) * 40; tz = v.pos.z + Math.sin(a) * 40; speed = 34; }
      else { // ataque: orbita na distância preferida mantendo a frente (armas fixas) apontada
        const a = Math.atan2(-dz, -dx) + this.orbit * 0.55; tx = T.v.pos.x + Math.cos(a) * this.prefDist; tz = T.v.pos.z + Math.sin(a) * this.prefDist; speed = 26 + (this.role === 'interceptador' ? 12 : 0);
        if (this.rnd() < dt * 0.15) this.orbit *= -1;
      }
    } else if (this.wp) { tx = this.wp.x; tz = this.wp.z; speed = this.state === 'flee' ? 50 : this.state === 'repair' ? 35 : 32; }
    else { tx = v.pos.x + v.fwd.x * 50; tz = v.pos.z + v.fwd.z * 50; }
    // limite do mapa: volta para dentro antes da borda
    if (S.arena.edgeDist(v.pos.x, v.pos.z) < 120) { tx = v.pos.x * 0.5; tz = v.pos.z * 0.5; }
    // desvio de rochas sólidas à frente e separação de outros carros
    let avoid = 0;
    const fx = v.fwd.x, fz = v.fwd.z, look = 12 + Math.max(0, v.speedFwd) * 0.9;
    for (const r of S.arena.rocksNear(v.pos.x + fx * look * 0.5, v.pos.z + fz * look * 0.5, look * 0.6 + 6)) {
      if (!r.solid) continue;
      const rx = r.x - v.pos.x, rz = r.z - v.pos.z, ahead = rx * fx + rz * fz; if (ahead < 0 || ahead > look) continue;
      const lat = rx * v.right.x + rz * v.right.z; // +x do corpo = esquerda
      if (Math.abs(lat) < r.r + 2.8) avoid += (lat > 0 ? 1 : -1) * (1 - ahead / look) * 1.6; // rocha à esquerda → vira à direita (+steer)
    }
    for (const o of S.cars) {
      if (o === c || !o.alive) continue;
      const ox = o.v.pos.x - v.pos.x, oz = o.v.pos.z - v.pos.z, d2 = ox * ox + oz * oz;
      if (d2 > 144 || (T && o === T && this.state === 'attack')) continue;
      const lat = ox * v.right.x + oz * v.right.z, ahead = ox * fx + oz * fz;
      if (ahead > 0) avoid += (lat > 0 ? 0.5 : -0.5) * (1 - Math.sqrt(d2) / 12);
    }
    const lx = (tx - v.pos.x) * v.right.x + (tz - v.pos.z) * v.right.z, lz = (tx - v.pos.x) * fx + (tz - v.pos.z) * fz;
    const ang = Math.atan2(lx, Math.max(lz, -20));
    let steer = clamp(-ang * 2.0 + avoid, -1, 1);
    // recuperar: contraesterço contra a deriva e menos acelerador
    if (this.state === 'recover') { steer = clamp(-v.beta * 1.6, -1, 1); }
    const sharp = Math.abs(ang) > 1.2;
    let thr = v.speedFwd < speed ? (sharp ? 0.55 : 1) : 0.15, brk = v.speedFwd > speed + 8 || (sharp && v.speedFwd > 22) ? 0.6 : 0;
    if (this.state === 'recover') thr = Math.min(thr, 0.4);
    // preso: ré com volante invertido
    if (Math.abs(v.speedFwd) < 1.5 && thr > 0.5) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt);
    if (this.stuckT > 1.8) { this.revT = 1.4; this.stuckT = 0; }
    if (this.revT > 0) { this.revT -= dt; thr = 0; brk = 1; steer = -steer; }
    I.steer = steer; I.throttle = thr; I.brake = brk; I.handbrake = 0; I.nitro = this.state === 'flee' || (this.state === 'pursue' && this.rnd() < 0.02) ? 1 : 0;
    // disparo: alvo no cone da arma, com linha de visada e no alcance; erro de mira pela dificuldade
    this.fire[0] = this.fire[1] = false; this.aim = null;
    if (T && (this.state === 'attack' || this.state === 'pursue' || this.state === 'evade' || this.state === 'flee')) {
      const dx = T.v.pos.x - v.pos.x, dz = T.v.pos.z - v.pos.z, d = Math.hypot(dx, dz);
      const front = (dx * fx + dz * fz) / (d || 1);
      for (let k = 0; k < 2; k++) {
        const w = c.weapons[k]; if (!w) continue;
        const D = w.def, cone = D.turret || D.kind === 'emp' ? -1 : D.kind === 'mine' ? -2 : 0.93;
        let ok = d < D.range * 0.95 && (cone === -1 || front > cone) && this.rnd() < this.d.fireDisc;
        if (D.kind === 'mine') ok = d < 30 && front < -0.5;           // mina: inimigo atrás e perto
        if (D.kind === 'emp') ok = d < D.range * 0.9;
        if (w.locked || w.heat > 0.85) ok = false;                      // respeita o calor
        this.fire[k] = ok;
      }
      this.aim = { target: T, err: this.d.aimErr };
    }
  }
}
