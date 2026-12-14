// Evento da rota inferior: DESLIZAMENTO. Uma vez por entrada no treino, quando o jogador começa a descer a rampa
// do terraço para o leito do cânion, a encosta leste cede: rochas caem em sequência sobre a rampa — na posição
// prevista do jogador (uma em cada três) e em pontos à frente. Cada queda é anunciada por um anel no chão (tempo de reação), e o
// impacto atinge quem estiver dentro do raio (a esquiva do dash e a defesa valem). O evento termina ao chegar
// ao leito do cânion (ou ao voltar para o terraço). Descer sem ser atingido repara 15% da integridade.
import * as THREE from 'three';
import { V3 } from '../core/math.js';
import { RAMPS, rampLocal } from '../render/zones.js';
import { rockForm } from '../render/terrain.js';

export const ROCKFALL = {
  id: 'deslizamento', name: 'DESLIZAMENTO · ROTA INFERIOR',
  arm: 10, start: 12,          // arma no topo da rampa (até 10 m) e dispara a 12 m descendo
  every: [0.5, 0.75],          // intervalo entre quedas (s)
  warn: 1.25,                  // aviso no chão antes do impacto (s)
  aimEvery: 3, grace: 1.2,     // uma em cada 3 rochas mira o jogador; após um acerto, 1,2 s sem mira (sem atordoamento em cadeia)
  radius: 2.6, damage: 70, stab: 38,
  drop: 26, drift: 7, g: 30,   // altura e deslocamento lateral da queda (vem da encosta leste, +x)
  maxT: 16, rest: 4.5,         // duração máxima do evento; tempo da rocha caída antes de afundar
};
const _v = new V3(), _q = new THREE.Quaternion(), _up = new V3(0, 1, 0);
let SEQ = 0;   // identificador de acerto único por rocha (o registro de acertos do combate não se repete)

export class Rockfall {
  // o: { scene, world, rockMat, hurt(hit) -> res|null, onEvent(ev), rnd() }
  constructor(o) {
    this.o = o; this.L = RAMPS.find((r) => r.lower);
    this.rnd = o.rnd || Math.random;
    this.geos = [0, 1, 2].map((i) => { const g = rockForm({ x: 0, z: 0, y0: -0.9, R: 1.15 + i * 0.2, H: 1.9, top: 0.5, bands: 2, segs: 9, peak: 0.25, skirt: 0.5, rough: 0.25, seed: 900 + i }); return g; });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4020, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
    this.pool = [];
    for (let i = 0; i < 12; i++) {
      const rock = new THREE.Mesh(this.geos[i % 3], o.rockMat); rock.visible = false; rock.castShadow = true; o.scene.add(rock);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 28), ringMat.clone()); ring.visible = false; ring.renderOrder = 3; o.scene.add(ring);
      const core = new THREE.Mesh(new THREE.CircleGeometry(1, 28), ringMat.clone()); core.material.opacity = 0.18; core.visible = false; core.renderOrder = 3; o.scene.add(core);
      this.pool.push({ rock, ring, core, state: 'free', t: 0, p0: new V3(), v0: new V3(), tgt: new V3(), n: new V3(0, 1, 0), spin: new V3() });
    }
    this.reset(false);
  }
  reset(enabled) {
    this.enabled = !!enabled; this.state = 'idle'; this.armed = false; this.t = 0; this.lastHit = -9; this.next = 0; this.hits = 0; this.falls = 0; this.left = 0;
    for (const s of this.pool) this._free(s);
  }
  _free(s) { s.state = 'free'; s.rock.visible = s.ring.visible = s.core.visible = false; }
  // posição na rampa: [lateral, ao longo, y do tabuleiro]
  _onRamp(p) { const L = this.L, [lx, lz] = rampLocal(L, p.x, p.z), y = L.y0 + (L.y1 - L.y0) * Math.min(1, Math.max(0, lz / L.len)); return { lx, lz, y, on: Math.abs(lx) <= L.w / 2 + 0.5 && lz >= -0.5 && lz <= L.len + 0.5 && Math.abs(p.y - y) < 3 }; }
  _rampPoint(lz, lx) { const L = this.L, fx = Math.sin(L.a), fz = Math.cos(L.a), sx = Math.cos(L.a), sz = -Math.sin(L.a); return new V3(L.x + sx * lx + fx * lz, 0, L.z + sz * lx + fz * lz); }

  update(dt, player) {
    if (!this.enabled || !player) return;
    const S = player.S, p = S.pos, r = this._onRamp(p);
    if (this.state === 'idle') {
      if (player.dead) return;
      if (r.on && r.lz < ROCKFALL.arm) this.armed = true;
      else if (!r.on) this.armed = false;
      if (this.armed && r.on && r.lz >= ROCKFALL.start) this._start(player);
    }
    if (this.state === 'active') {
      this.t += dt; this.left = Math.max(0, Math.ceil(this.L.len - Math.max(0, r.lz)));
      const floor = !r.on && p.y < this.L.y1 + 1.6, back = !r.on && p.y > this.L.y0 - 1.2 && r.lz < 2;
      if (floor || back || player.dead || this.t > ROCKFALL.maxT) {
        this.state = 'done';
        this.o.onEvent(floor && !player.dead ? { type: 'rockfallDone', hits: this.hits, falls: this.falls, pos: p.clone() } : { type: 'rockfallEnd', hits: this.hits, pos: p.clone() });
      } else {
        this.next -= dt;
        if (this.next <= 0) {
          this.next = ROCKFALL.every[0] + this.rnd() * (ROCKFALL.every[1] - ROCKFALL.every[0]);
          // alterna: onde o jogador estará (posição + velocidade × aviso) e um ponto mais abaixo da rampa
          const lead = this.falls % ROCKFALL.aimEvery === 0 && this.t - this.lastHit > ROCKFALL.grace;
          let lz, lx;
          if (lead) { const f = _v.copy(p).addScaledVector(S.vel, ROCKFALL.warn * 0.85); const q = rampLocal(this.L, f.x, f.z); lz = q[1] + (this.rnd() - 0.5) * 2.4; lx = q[0] + (this.rnd() - 0.5) * 2.4; }
          else { lz = r.lz + 5 + this.rnd() * 16; lx = (this.rnd() - 0.5) * (this.L.w - 1); }
          lz = Math.min(this.L.len + 6, Math.max(1, lz)); lx = Math.max(-this.L.w / 2 + 0.6, Math.min(this.L.w / 2 - 0.6, lx));
          this._spawn(this._rampPoint(lz, lx));
        }
      }
    }
    this._tickRocks(dt, player);
  }
  _start(player) {
    this.state = 'active'; this.t = 0; this.next = 0.35; this.hits = 0; this.falls = 0; this.lastHit = -9;
    this.o.onEvent({ type: 'rockfallStart', name: ROCKFALL.name, pos: player.S.pos.clone() });
  }
  _spawn(at) {
    const s = this.pool.find((q) => q.state === 'free'); if (!s) return;
    // chão no ponto (tabuleiro da rampa ou leito do cânion)
    const h = this.o.world.raycast(_v.set(at.x, this.L.y0 + 6, at.z), new V3(0, -1, 0), 30, { bodies: false, ignore: (c) => c.tag === 'actor' || c.tag === 'guard' || !!c.body });
    s.tgt.set(at.x, h ? h.point.y : this.L.y1, at.z); s.n.copy(h ? h.normal : _up);
    const T = ROCKFALL.warn, g = ROCKFALL.g;
    s.p0.set(at.x + ROCKFALL.drift + this.rnd() * 3, s.tgt.y + ROCKFALL.drop, at.z + (this.rnd() - 0.5) * 4);
    s.v0.set((s.tgt.x - s.p0.x) / T, (s.tgt.y + 0.9 - s.p0.y + 0.5 * g * T * T) / T, (s.tgt.z - s.p0.z) / T);
    s.spin.set((this.rnd() - 0.5) * 8, (this.rnd() - 0.5) * 8, (this.rnd() - 0.5) * 8);
    s.state = 'fall'; s.t = 0; s.hid = 'rock' + (++SEQ);
    s.rock.position.copy(s.p0); s.rock.visible = true; s.rock.scale.setScalar(1);
    _q.setFromUnitVectors(new V3(0, 0, 1), s.n);
    for (const m of [s.ring, s.core]) { m.position.copy(s.tgt).addScaledVector(s.n, 0.06); m.quaternion.copy(_q); m.visible = true; m.scale.setScalar(ROCKFALL.radius); }
    this.falls++;
    this.o.onEvent({ type: 'rockSpawn', from: s.p0.clone(), at: s.tgt.clone() });
  }
  _tickRocks(dt, player) {
    const T = ROCKFALL.warn, g = ROCKFALL.g;
    for (const s of this.pool) {
      if (s.state === 'free') continue;
      s.t += dt;
      if (s.state === 'fall') {
        const t = Math.min(s.t, T);
        s.rock.position.set(s.p0.x + s.v0.x * t, s.p0.y + s.v0.y * t - 0.5 * g * t * t, s.p0.z + s.v0.z * t);
        s.rock.rotation.x += s.spin.x * dt; s.rock.rotation.y += s.spin.y * dt; s.rock.rotation.z += s.spin.z * dt;
        const k = Math.min(1, s.t / T);
        s.ring.scale.setScalar(ROCKFALL.radius * (1.6 - 0.6 * k)); s.ring.material.opacity = 0.45 + 0.45 * Math.abs(Math.sin(s.t * (8 + k * 14)));
        s.core.scale.setScalar(ROCKFALL.radius * k); s.core.material.opacity = 0.1 + 0.2 * k;
        if (s.t >= T) this._impact(s, player);
      } else if (s.state === 'rest') {
        if (s.t > ROCKFALL.rest) { s.rock.position.y -= dt * 1.4; if (s.t > ROCKFALL.rest + 1.6) this._free(s); }
      }
    }
  }
  _impact(s, player) {
    s.state = 'rest'; s.t = 0; s.ring.visible = s.core.visible = false;
    s.rock.position.copy(s.tgt).addScaledVector(s.n, 0.75);
    let hit = false;
    if (player && !player.dead) {
      const c = player.center, d = Math.hypot(c.x - s.tgt.x, c.z - s.tgt.z);
      if (d < ROCKFALL.radius && Math.abs(c.y - s.tgt.y) < 3.2) {
        const dir = new V3(c.x - s.tgt.x, 0, c.z - s.tgt.z); if (dir.lengthSq() < 1e-4) dir.set(-1, 0, 0); dir.normalize();
        const res = this.o.hurt({ damage: ROCKFALL.damage, stab: ROCKFALL.stab, dir, point: c.clone().setY(c.y + 0.6), kind: 'impact', team: 'enemy', hitId: s.hid });
        if (res && !res.evaded && res.damage > 0) { hit = true; this.hits++; this.lastHit = this.t; }
      }
    }
    this.o.onEvent({ type: 'rockImpact', pos: s.tgt.clone(), hit, dist: player ? player.S.pos.distanceTo(s.tgt) : 99 });
  }
  get active() { return this.state === 'active'; }
}
