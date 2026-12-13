// Combate (guia 04/10): projéteis com colisão/alcance/linha de visão/tempo de vida, varredura do volume da
// lâmina entre ticks (um acerto por alvo por golpe), explosões com oclusão e hitboxes genéricas (boss) com
// identificador de dano por alvo. Entidades expõem: team, alive, hurt[] {c, r, part, mul}, receiveHit(hit).
import * as THREE from 'three';
import { V3, clamp, closestOnSegment, segSegDist } from '../core/math.js';

let _hid = 1;
export const newHitId = (p = 'h') => `${p}${_hid++}`;
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3();

export class Combat {
  constructor(world) {
    this.world = world;
    this.entities = [];
    this.projectiles = [];
    this.events = [];          // {type:'hit'|'explosion'|'muzzle'|'impact'|'block'|'evade', ...}
    this.hitLog = new Map();   // `${hitId}|${entityId}` -> tempo (dedupe por alvo)
    this.time = 0;
    this.vfx = null;
  }
  add(e) { if (!this.entities.includes(e)) this.entities.push(e); return e; }
  remove(e) { const i = this.entities.indexOf(e); if (i >= 0) this.entities.splice(i, 1); }
  enemiesOf(team) { return this.entities.filter((e) => e.alive && e.team !== team); }

  // Um alvo só recebe um acerto de cada identificador (golpe, onda, projétil). Contatos persistentes usam
  // identificadores renovados por intervalo definido pelo atacante.
  _once(hitId, e) {
    const k = hitId + '|' + e.uid;
    if (this.hitLog.has(k)) return false;
    this.hitLog.set(k, this.time); return true;
  }
  deliver(e, hit) {
    if (!e.alive) return null;
    if (hit.hitId && !this._once(hit.hitId, e)) return null;
    const res = e.receiveHit(hit);
    if (res) this.events.push({ type: res.blocked ? 'block' : res.evaded ? 'evade' : 'hit', point: hit.point.clone(), dmg: res.damage, weak: res.weak, target: e, kind: hit.kind, team: hit.team, crit: res.weak > 1 });
    return res;
  }
  // esfera mais próxima de um ponto/segmento
  nearestHurt(e, p) {
    let best = null, bd = Infinity;
    for (const h of e.hurt) { const d = h.c.distanceTo(p) - h.r; if (d < bd) { bd = d; best = h; } }
    return best;
  }

  // ---------- lâmina: varredura do segmento base->ponta entre o tick anterior e o atual ----------
  sweepBlade(o) {
    // o: { owner, team, a0, b0, a1, b1, radius, hitId, damage, stab, dir, kind }
    const hits = [];
    const N = 4;
    for (const e of this.entities) {
      if (!e.alive || e.team === o.team || e === o.owner) continue;
      if (o.only && e !== o.only) continue;   // contra-ataque: só o alvo reservado
      for (const h of e.hurt) {
        let hitP = null;
        for (let i = 0; i <= N && !hitP; i++) {
          const t = i / N;
          _a.lerpVectors(o.a0, o.a1, t); _b.lerpVectors(o.b0, o.b1, t);
          closestOnSegment(_a, _b, h.c, _c);
          if (_c.distanceTo(h.c) <= h.r + o.radius) hitP = _c.clone().lerp(h.c, h.r / Math.max(h.r + o.radius, 1e-3) * 0.4);
        }
        if (hitP) {
          // linha de visão: lâmina não atravessa paredes
          _d.copy(o.a1); const dir = _e.subVectors(hitP, _d); const L = dir.length();
          if (L > 0.05) { dir.divideScalar(L); const w = this.world.raycast(_d, dir, L, { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' || c.tag === 'guard' || !!c.body || c === e.col }); if (w) continue; }   // o próprio volume do alvo não bloqueia
          const res = this.deliver(e, { ...o, point: hitP, part: h.part, weakMul: h.mul || 1, normal: _d.subVectors(hitP, h.c).normalize().clone() });
          if (res) hits.push({ e, res, point: hitP });
          break;
        }
      }
    }
    // props dinâmicos (caixas, destroços)
    for (const b of this.world.bodies) {
      if (!b.alive) continue;
      for (let i = 0; i <= 2; i++) {
        _a.lerpVectors(o.a0, o.a1, i / 2); _b.lerpVectors(o.b0, o.b1, i / 2);
        const mid = _c.addVectors(_a, _b).multiplyScalar(0.5);
        const cp = b.collider.closestPoint(mid, _d);
        if (cp.distanceTo(mid) < o.radius + _a.distanceTo(_b) * 0.5) {
          const J = o.dir.clone().multiplyScalar(o.stab * 9);
          const broke = this.world.damageBody(b, o.damage, o.hitId, J, cp.clone());
          if (b.lastHitId === o.hitId) this.events.push({ type: 'impact', point: cp.clone(), material: b.matName, strength: 0.7, broke });
          break;
        }
      }
    }
    return hits;
  }

  // ---------- projéteis ----------
  fire(p) {
    // p: { pos, dir, speed, range, damage, stab, team, owner, kind, splash, radius, color, hitId }
    const pr = { ...p, pos: p.pos.clone(), prev: p.pos.clone(), dir: p.dir.clone().normalize(), traveled: 0, alive: true, life: 0, hitId: p.hitId || newHitId('p') };
    pr.vel = pr.dir.clone().multiplyScalar(p.speed);
    this.projectiles.push(pr);
    if (this.vfx) this.vfx.projectileSpawn(pr);
    this.events.push({ type: 'muzzle', point: pr.pos.clone(), dir: pr.dir.clone(), kind: pr.kind, team: pr.team });
    return pr;
  }
  step(dt) {
    this.time += dt;
    // limpa registro de acertos antigos
    if ((this.time * 60 | 0) % 120 === 0) for (const [k, t] of this.hitLog) if (this.time - t > 6) this.hitLog.delete(k);
    for (const pr of this.projectiles) {
      if (!pr.alive) continue;
      pr.prev.copy(pr.pos); pr.life += dt;
      if (pr.gravity) pr.vel.y -= pr.gravity * dt;
      const stepLen = pr.vel.length() * dt;
      const dir = _a.copy(pr.vel).normalize();
      const r = pr.radius || 0;
      // cenário (linha de visão real)
      // colisores do boss são só para movimento: o acerto usa as esferas de dano (pontos fracos)
      const w = this.world.raycast(pr.pos, dir, stepLen, { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' || c.tag === 'guard' });
      let tHit = w ? w.dist : Infinity, hitE = null, hitH = null;
      // entidades: interseção segmento-esfera
      for (const e of this.entities) {
        if (!e.alive || e.team === pr.team) continue;
        for (const h of e.hurt) {
          const t = raySphere(pr.pos, dir, h.c, h.r + r);
          if (t !== null && t <= stepLen && t < tHit) { tHit = t; hitE = e; hitH = h; }
        }
      }
      if (tHit <= stepLen) {
        const p = pr.pos.clone().addScaledVector(dir, tHit);
        pr.pos.copy(p); pr.alive = false;
        if (hitE) {
          this.deliver(hitE, { damage: pr.damage, stab: pr.stab, dir: dir.clone(), point: p, hitId: pr.hitId, team: pr.team, kind: pr.kind, part: hitH.part, weakMul: hitH.mul || 1, owner: pr.owner, normal: dir.clone().negate() });
        } else if (w) {
          if (w.collider.body) this.world.damageBody(w.collider.body, pr.damage * 0.6, pr.hitId, dir.clone().multiplyScalar((pr.stab || 10) * 6), p);
          this.events.push({ type: 'impact', point: p, normal: w.normal.clone(), material: w.collider.matName, strength: pr.splash ? 1.5 : 0.6, kind: pr.kind });
        }
        if (pr.splash) this.explode(p, pr.splash, pr.damage * 0.6, pr.stab, pr.team, pr.hitId + 's', pr.owner, hitE);
        if (this.vfx) this.vfx.projectileEnd(pr, !!hitE);
        continue;
      }
      pr.pos.addScaledVector(dir, stepLen); pr.traveled += stepLen;
      if (pr.traveled >= pr.range || pr.life > 6) { pr.alive = false; if (pr.splash && pr.kind !== 'missile') this.explode(pr.pos.clone(), pr.splash * 0.7, pr.damage * 0.3, pr.stab * 0.5, pr.team, pr.hitId + 's', pr.owner); if (this.vfx) this.vfx.projectileEnd(pr, false); }
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);
  }
  // Explosão: impulso radial com oclusão (paredes bloqueiam), dano decrescente
  explode(center, radius, damage, stab, team, hitId, owner, exclude = null) {
    this.events.push({ type: 'explosion', point: center.clone(), radius, team });
    for (const e of this.entities) {
      if (!e.alive || e.team === team || e === exclude) continue;
      const h = this.nearestHurt(e, center); if (!h) continue;
      const d = Math.max(0, h.c.distanceTo(center) - h.r);
      if (d > radius) continue;
      if (this._occluded(center, h.c)) continue;
      const k = 1 - d / radius;
      const dir = _b.subVectors(h.c, center); dir.y = Math.max(dir.y, 0.2); dir.normalize();
      this.deliver(e, { damage: damage * (0.35 + 0.65 * k), stab: stab * k, dir: dir.clone(), point: h.c.clone(), hitId, team, kind: 'splash', part: h.part, weakMul: 1, owner, radial: true });
    }
    for (const b of this.world.bodies) {
      const d = b.pos.distanceTo(center); if (d > radius * 1.3) continue;
      if (this._occluded(center, b.pos, b.collider)) continue;
      const k = 1 - d / (radius * 1.3);
      const J = _c.subVectors(b.pos, center).setY(0.6).normalize().multiplyScalar(stab * 14 * k + 200 * k);
      this.world.damageBody(b, damage * k * 0.8, hitId, J.clone(), center);
    }
  }
  _occluded(a, b, allow = null) {
    const dir = _d.subVectors(b, a); const L = dir.length(); if (L < 0.1) return false;
    dir.divideScalar(L);
    const h = this.world.raycast(a, dir, L - 0.2, { bodies: false, ignore: (c) => c.tag === 'actor' || c.tag === 'boss' || c.tag === 'guard' || c === allow });
    return !!h;
  }

  // ---------- hitboxes genéricas (ataques do boss) ----------
  // Esfera
  hitSphere(center, r, hit) {
    const out = [];
    for (const e of this.entities) {
      if (!e.alive || e.team === hit.team) continue;
      for (const h of e.hurt) if (h.c.distanceTo(center) <= h.r + r) { const res = this.deliver(e, { ...hit, point: h.c.clone().lerp(center, 0.4), part: h.part, weakMul: h.mul || 1 }); if (res) out.push(e); break; }
    }
    return out;
  }
  // Cápsula (garras, cauda, raio)
  hitCapsule(a, b, r, hit) {
    const out = [];
    for (const e of this.entities) {
      if (!e.alive || e.team === hit.team) continue;
      for (const h of e.hurt) {
        closestOnSegment(a, b, h.c, _c);
        if (_c.distanceTo(h.c) <= h.r + r) { const res = this.deliver(e, { ...hit, point: _c.clone(), part: h.part, weakMul: h.mul || 1 }); if (res) out.push(e); break; }
      }
    }
    return out;
  }
  // Anel de onda no solo: atinge entre rIn e rOut, abaixo de altura máxima (pular por cima evita)
  hitRing(center, rIn, rOut, maxH, hit) {
    const out = [];
    for (const e of this.entities) {
      if (!e.alive || e.team === hit.team || !e.feet) continue;
      const f = e.feet; const d = Math.hypot(f.x - center.x, f.z - center.z);
      if (d < rIn - 0.4 || d > rOut + 0.4) continue;
      if (f.y - center.y > maxH) continue;       // onda respeita altura
      if (this._occluded(_e.set(center.x, center.y + 0.5, center.z), _a.set(f.x, f.y + 0.5, f.z))) continue;
      const dir = new V3(f.x - center.x, 0, f.z - center.z).normalize();
      const res = this.deliver(e, { ...hit, dir, point: new V3(f.x, f.y + 0.4, f.z), part: 'perna_L', weakMul: 1 });
      if (res) out.push(e);
    }
    return out;
  }
}

function raySphere(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  if (cc <= 0) return 0;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : null;
}
