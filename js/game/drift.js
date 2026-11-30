// OVERDRIVE — Pontuação de drift: ângulo, velocidade, duração, transições, proximidade controlada do muro,
// cadeia com multiplicador e anti-exploração (círculos sem progresso, contramão, colisões).
import { clamp } from '../physics/math.js';

export class DriftScorer {
  constructor() { this.reset(); }
  reset() {
    this.total = 0; this.chain = 0; this.mult = 1; this.active = false; this.idle = 0; this.time = 0;
    this.lastSign = 0; this.angle = 0; this.best = 0; this.events = []; this.transitions = 0; this.proximity = 0;
    this.lastProgress = null; this.progRate = 0;
  }
  // progress: distância ao longo da pista (m), wallDist: distância ao muro mais próximo
  update(dt, v, progress, wallDist, wrongWay) {
    this.events.length = 0;
    const deg = Math.abs(v.beta) * 57.3;
    this.angle = deg;
    const kmh = v.speedFwd * 3.6;
    if (this.lastProgress !== null) { const d = progress - this.lastProgress; this.progRate += ((d / dt) - this.progRate) * Math.min(1, dt * 2); }
    this.lastProgress = progress;
    // validade pela velocidade total (de lado a 90° a velocidade "para frente" é ~0 e a cadeia não deve quebrar);
    // os pontos continuam pela velocidade para frente e ângulo até 75°, então ficar de lado não infla a pontuação
    const valid = (v.speed ?? v.speedFwd) * 3.6 > 28 && kmh > -5 && deg > 11 && deg < 115 && v.contacts >= 2 && !wrongWay && this.progRate > 2.5;
    if (valid) {
      if (!this.active) { this.active = true; this.time = 0; this.events.push({ t: 'start' }); }
      this.idle = 0; this.time += dt;
      const sgn = Math.sign(v.beta);
      if (this.lastSign && sgn !== this.lastSign && this.time > 0.5) { this.mult = Math.min(8, this.mult + 0.5); this.transitions++; this.events.push({ t: 'transition' }); }
      this.lastSign = sgn;
      let rate = (Math.min(deg, 75) - 8) * Math.max(0, kmh) / 10;
      const prox = wallDist < 1.6 ? 1.5 : wallDist < 3 ? 1.2 : 1;
      if (prox > 1) { this.proximity += dt; if (this.proximity > 0.4 && !this._proxShown) { this._proxShown = true; this.events.push({ t: 'proximity' }); } } else this._proxShown = false;
      this.chain += rate * prox * dt;
      // duração aumenta multiplicador
      if (Math.floor((this.time - dt) / 2.5) < Math.floor(this.time / 2.5)) this.mult = Math.min(8, this.mult + 0.25);
    } else if (this.active) {
      this.idle += dt;
      if (this.idle > 1.3) this.bank();
    }
  }
  bank() {
    if (this.chain > 0) {
      const pts = Math.round(this.chain * this.mult);
      this.total += pts; this.best = Math.max(this.best, pts);
      this.events.push({ t: 'bank', pts });
    }
    this.chain = 0; this.mult = 1; this.active = false; this.lastSign = 0; this.time = 0; this.transitions = 0;
  }
  crash() {
    if (this.chain > 50) this.events.push({ t: 'lost', pts: Math.round(this.chain * this.mult) });
    this.chain = 0; this.mult = 1; this.active = false; this.lastSign = 0; this.time = 0;
  }
  get pending() { return Math.round(this.chain * this.mult); }
  get continuity() { return this.active ? clamp(1 - this.idle / 1.3, 0, 1) : 0; }
}
