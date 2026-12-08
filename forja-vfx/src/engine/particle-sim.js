// Simulação de partículas determinística com pool fixo (Particle Engine).
// Pura: não depende de Three.js nem do DOM. As partículas vivas ficam
// compactadas no início dos arrays (remoção por troca com a última), o que
// permite desenhar com drawRange = count sem alocar nada por quadro.

import { createRng } from './rng.js';

export const SIM_STEP = 1 / 60;
const DEG = Math.PI / 180;

export class ParticleSim {
  constructor(capacity = 1500) {
    this.allocate(capacity);
    this.params = null;
    this.seed = 1;
    this.reset();
  }

  allocate(capacity) {
    this.capacity = capacity;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.age = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.rnd = new Float32Array(capacity);
    this.t = new Float32Array(capacity); // idade normalizada 0..1 (vai para o shader)
    this.center = new Float32Array(capacity * 3); // centro do emissor no nascimento (para o giro)
    this.count = 0;
  }

  configure(params, seed, start = 0, end = Infinity) {
    this.params = params;
    this.seed = seed >>> 0;
    this.start = start;
    this.end = end;
    const cap = Math.max(10, Math.min(5000, Math.round(params.maxParticles || 1500)));
    if (cap !== this.capacity) this.allocate(cap);
    this.reset();
  }

  reset() {
    this.count = 0;
    this.time = 0;
    this.emitAcc = 0;
    this.nextBurst = this.start ?? 0;
    this.rng = createRng(this.seed);
    this.spawned = 0;
  }

  // Avança a simulação de this.time até this.time + dt.
  // emitter: [x, y, z] posição do emissor no mundo neste passo.
  step(dt, emitter) {
    const p = this.params;
    if (!p) return;
    const t0 = this.time;
    const t1 = t0 + dt;
    const active = t1 > this.start && t0 < this.end;

    // 1) integra as partículas existentes
    const g = p.gravity;
    const dragK = Math.max(0, 1 - p.drag * dt);
    const swirl = p.swirl;
    const pos = this.pos, vel = this.vel, age = this.age, life = this.life;
    let i = 0;
    while (i < this.count) {
      age[i] += dt;
      if (age[i] >= life[i]) { this.kill(i); continue; }
      const k = i * 3;
      vel[k + 1] -= g * dt;
      if (swirl !== 0) {
        const dx = pos[k] - this.center[k], dz = pos[k + 2] - this.center[k + 2];
        vel[k] += -dz * swirl * dt;
        vel[k + 2] += dx * swirl * dt;
      }
      vel[k] *= dragK; vel[k + 1] *= dragK; vel[k + 2] *= dragK;
      pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
      this.t[i] = age[i] / life[i];
      i++;
    }

    // 2) emissão
    if (active) {
      if (p.mode === 'burst') {
        while (this.nextBurst !== null && t1 >= this.nextBurst && this.nextBurst < this.end) {
          const n = Math.round(p.burstCount);
          for (let b = 0; b < n; b++) this.spawn(emitter, 0);
          this.nextBurst = p.burstInterval > 0 ? this.nextBurst + p.burstInterval : null;
        }
      } else {
        this.emitAcc += p.rate * dt;
        let n = Math.floor(this.emitAcc);
        this.emitAcc -= n;
        // distribui o nascimento dentro do passo para evitar "camadas" visíveis
        for (let b = 0; b < n; b++) this.spawn(emitter, dt * (1 - (b + 0.5) / n));
      }
    }
    this.time = t1;
  }

  kill(i) {
    const last = this.count - 1;
    if (i !== last) {
      const a = i * 3, b = last * 3;
      this.pos[a] = this.pos[b]; this.pos[a + 1] = this.pos[b + 1]; this.pos[a + 2] = this.pos[b + 2];
      this.vel[a] = this.vel[b]; this.vel[a + 1] = this.vel[b + 1]; this.vel[a + 2] = this.vel[b + 2];
      this.center[a] = this.center[b]; this.center[a + 1] = this.center[b + 1]; this.center[a + 2] = this.center[b + 2];
      this.age[i] = this.age[last]; this.life[i] = this.life[last]; this.rnd[i] = this.rnd[last]; this.t[i] = this.t[last];
    }
    this.count = last;
  }

  spawn(emitter, preAge) {
    const p = this.params, r = this.rng;
    // O sorteio acontece mesmo com o pool cheio, para que a sequência aleatória
    // (e portanto o resultado) não dependa do limite de partículas.
    const sx = 0, sy = 0, sz = 0;
    let ox = sx, oy = sy, oz = sz;
    const R = p.shapeSize;
    const u1 = r(), u2 = r(), u3 = r();
    if (p.shape === 'sphere') {
      const cosT = u1 * 2 - 1, sinT = Math.sqrt(1 - cosT * cosT), ph = u2 * Math.PI * 2, rad = R * Math.cbrt(0.35 + 0.65 * u3);
      ox = Math.cos(ph) * sinT * rad; oy = cosT * rad; oz = Math.sin(ph) * sinT * rad;
    } else if (p.shape === 'cone') {
      const ph = u1 * Math.PI * 2, rad = R * Math.sqrt(u2);
      ox = Math.cos(ph) * rad; oz = Math.sin(ph) * rad;
    } else if (p.shape === 'box') {
      ox = (u1 * 2 - 1) * R; oy = (u2 * 2 - 1) * R; oz = (u3 * 2 - 1) * R;
    }

    // direção
    let dx, dy, dz;
    const u4 = r(), u5 = r();
    if (p.direction === 'radial' || p.direction === 'inward') {
      const len = Math.hypot(ox, oy, oz);
      if (len > 1e-5) { dx = ox / len; dy = oy / len; dz = oz / len; }
      else { const c = u4 * 2 - 1, s = Math.sqrt(1 - c * c), ph = u5 * Math.PI * 2; dx = Math.cos(ph) * s; dy = c; dz = Math.sin(ph) * s; }
      if (p.direction === 'inward') { dx = -dx; dy = -dy; dz = -dz; }
    } else {
      const ang = Math.min(180, p.spread) * DEG;
      const cosT = 1 - u4 * (1 - Math.cos(ang)), sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT)), ph = u5 * Math.PI * 2;
      const a = Math.cos(ph) * sinT, b = Math.sin(ph) * sinT;
      if (p.direction === 'down') { dx = a; dy = -cosT; dz = b; }
      else if (p.direction === 'forward') { dx = a; dy = b; dz = cosT; }
      else { dx = a; dy = cosT; dz = b; }
    }
    const speed = p.speed * (1 + (r() * 2 - 1) * p.speedVar);
    const life = Math.max(0.02, p.lifetime * (1 + (r() * 2 - 1) * p.lifeVar));
    const rnd = r();
    this.spawned++;
    if (this.count >= this.capacity) return;

    const i = this.count++, k = i * 3;
    this.pos[k] = emitter[0] + ox + dx * speed * preAge;
    this.pos[k + 1] = emitter[1] + oy + dy * speed * preAge;
    this.pos[k + 2] = emitter[2] + oz + dz * speed * preAge;
    this.vel[k] = dx * speed; this.vel[k + 1] = dy * speed; this.vel[k + 2] = dz * speed;
    this.center[k] = emitter[0]; this.center[k + 1] = emitter[1]; this.center[k + 2] = emitter[2];
    this.age[i] = preAge; this.life[i] = life; this.rnd[i] = rnd; this.t[i] = preAge / life;
  }
}
