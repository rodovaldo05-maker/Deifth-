// Física própria (sem WASM, roda offline): colisores estáticos/cinemáticos OBB e cilindros verticais,
// corpos rígidos dinâmicos em caixa (impulsos com atrito), volumes de água e consultas (raycast,
// spherecast, sobreposição de esfera e cápsula). Unidades SI.
import * as THREE from 'three';
import { V3, Q, clamp, closestOnSegment } from '../core/math.js';

export const GRAVITY = 18.0; // m/s² (gravidade de jogo; alturas de salto derivam dela)

export const MATERIALS = {
  stone: { friction: 0.9, support: 1e9, name: 'pedra', dust: 0x9a8f80 },
  metal: { friction: 0.6, support: 1e9, name: 'metal', dust: 0x777a80, sparks: true },
  grass: { friction: 0.85, support: 1e9, name: 'grama', dust: 0x7a8a50 },
  wood: { friction: 0.75, support: 6000, name: 'madeira', dust: 0x8a6a48 },
  debris: { friction: 0.7, support: 4000, name: 'destroço', dust: 0x8c8478 },
  ice: { friction: 0.08, support: 1e9, name: 'piso liso', dust: 0xc0e0ff },
  water: { friction: 0.5, support: 0, name: 'água', dust: 0x9fd0ff },
};

let _cid = 1;
const _v1 = new V3(), _v2 = new V3(), _v3 = new V3(), _v4 = new V3(), _v5 = new V3(), _q1 = new Q(), _zero = new V3();
const _m = new THREE.Matrix4();

export class Collider {
  constructor(type, o) {
    this.id = _cid++;
    this.type = type; // 'box' | 'cyl'
    this.center = (o.center || new V3()).clone();
    this.quat = (o.quat || new Q()).clone();
    this.half = (o.half || new V3(0.5, 0.5, 0.5)).clone();
    this.radius = o.radius || 0.5;
    this.height = o.height || 1;
    this.material = MATERIALS[o.material || 'stone'] || MATERIALS.stone;
    this.matName = o.material || 'stone';
    this.kinematic = !!o.kinematic;
    this.body = o.body || null;       // corpo dinâmico dono do colisor
    this.climbable = o.climbable !== false;
    this.tag = o.tag || '';
    this.userData = o.userData || {};
    this.vel = new V3(); this.angVelY = 0; // para plataformas móveis
    this.invQuat = new Q();
    this.matrix = new THREE.Matrix4(); this.inv = new THREE.Matrix4();
    this.aabbMin = new V3(); this.aabbMax = new V3();
    this.update();
  }
  update() {
    this.invQuat.copy(this.quat).invert();
    this.matrix.compose(this.center, this.quat, _v1.set(1, 1, 1));
    this.inv.copy(this.matrix).invert();
    if (this.type === 'box') {
      // AABB de OBB
      const m = _m.makeRotationFromQuaternion(this.quat).elements;
      const hx = this.half.x, hy = this.half.y, hz = this.half.z;
      const ex = Math.abs(m[0]) * hx + Math.abs(m[4]) * hy + Math.abs(m[8]) * hz;
      const ey = Math.abs(m[1]) * hx + Math.abs(m[5]) * hy + Math.abs(m[9]) * hz;
      const ez = Math.abs(m[2]) * hx + Math.abs(m[6]) * hy + Math.abs(m[10]) * hz;
      this.aabbMin.set(this.center.x - ex, this.center.y - ey, this.center.z - ez);
      this.aabbMax.set(this.center.x + ex, this.center.y + ey, this.center.z + ez);
    } else {
      const r = this.radius, h = this.height / 2;
      this.aabbMin.set(this.center.x - r, this.center.y - h, this.center.z - r);
      this.aabbMax.set(this.center.x + r, this.center.y + h, this.center.z + r);
    }
  }
  toLocal(p, out) { return out.copy(p).sub(this.center).applyQuaternion(this.invQuat); }
  toWorld(p, out) { return out.copy(p).applyQuaternion(this.quat).add(this.center); }
  dirToWorld(d, out) { return out.copy(d).applyQuaternion(this.quat); }
  // Ponto mais próximo da superfície/interior
  closestPoint(p, out) {
    if (this.type === 'box') {
      this.toLocal(p, out);
      out.x = clamp(out.x, -this.half.x, this.half.x);
      out.y = clamp(out.y, -this.half.y, this.half.y);
      out.z = clamp(out.z, -this.half.z, this.half.z);
      return this.toWorld(out, out);
    }
    const dx = p.x - this.center.x, dz = p.z - this.center.z, d = Math.hypot(dx, dz);
    const h = this.height / 2;
    const s = d > this.radius ? this.radius / d : 1;
    return out.set(this.center.x + dx * s, clamp(p.y, this.center.y - h, this.center.y + h), this.center.z + dz * s);
  }
  containsPoint(p, margin = 0) {
    if (this.type === 'box') {
      this.toLocal(p, _v4);
      return Math.abs(_v4.x) <= this.half.x + margin && Math.abs(_v4.y) <= this.half.y + margin && Math.abs(_v4.z) <= this.half.z + margin;
    }
    const h = this.height / 2;
    return Math.hypot(p.x - this.center.x, p.z - this.center.z) <= this.radius + margin && Math.abs(p.y - this.center.y) <= h + margin;
  }
  // Penetração de um ponto interno: normal e profundidade mínimas
  pointPenetration(p, out) {
    if (this.type === 'box') {
      this.toLocal(p, _v4);
      const dx = this.half.x - Math.abs(_v4.x), dy = this.half.y - Math.abs(_v4.y), dz = this.half.z - Math.abs(_v4.z);
      if (dx < 0 || dy < 0 || dz < 0) return 0;
      if (dx <= dy && dx <= dz) out.set(Math.sign(_v4.x) || 1, 0, 0);
      else if (dy <= dz) out.set(0, Math.sign(_v4.y) || 1, 0);
      else out.set(0, 0, Math.sign(_v4.z) || 1);
      out.applyQuaternion(this.quat);
      return Math.min(dx, dy, dz);
    }
    const dx = p.x - this.center.x, dz = p.z - this.center.z, d = Math.hypot(dx, dz), h = this.height / 2;
    const side = this.radius - d, top = this.center.y + h - p.y, bot = p.y - (this.center.y - h);
    if (side < 0 || top < 0 || bot < 0) return 0;
    if (top <= side && top <= bot) { out.set(0, 1, 0); return top; }
    if (bot <= side) { out.set(0, -1, 0); return bot; }
    if (d < 1e-6) out.set(1, 0, 0); else out.set(dx / d, 0, dz / d);
    return side;
  }
  topAt(x, z) { // altura do topo (para degraus)
    if (this.type === 'cyl') return this.center.y + this.height / 2;
    // aproxima pelo plano superior da OBB
    const up = _v3.set(0, 1, 0).applyQuaternion(this.quat);
    const top = _v2.copy(up).multiplyScalar(this.half.y).add(this.center);
    if (Math.abs(up.y) < 1e-3) return this.aabbMax.y;
    return top.y - ((x - top.x) * up.x + (z - top.z) * up.z) / up.y;
  }
}

// ---------- Corpo rígido em caixa ----------
export class Body {
  constructor(o) {
    this.id = _cid++;
    this.half = o.half.clone();
    this.mass = o.mass || 100; this.invMass = 1 / this.mass;
    const hx = this.half.x * 2, hy = this.half.y * 2, hz = this.half.z * 2;
    this.invI = new V3(12 / (this.mass * (hy * hy + hz * hz)), 12 / (this.mass * (hx * hx + hz * hz)), 12 / (this.mass * (hx * hx + hy * hy)));
    this.pos = o.pos.clone(); this.quat = (o.quat || new Q()).clone();
    this.vel = new V3(); this.ang = new V3();
    this.restitution = o.restitution ?? 0.15; this.friction = o.friction ?? 0.6;
    this.sleep = 0; this.sleeping = false;
    this.hp = o.hp ?? Infinity; this.maxHp = this.hp;
    this.matName = o.material || 'wood';
    this.mesh = o.mesh || null;
    this.tag = o.tag || 'prop';
    this.collider = new Collider('box', { center: this.pos, quat: this.quat, half: this.half, material: this.matName, body: this, tag: this.tag });
    this.prevPos = this.pos.clone(); this.prevQuat = this.quat.clone();
    this.alive = true; this.lastHitId = null; this.onBreak = o.onBreak || null;
    this.waterDrag = 0;
  }
  wake() { this.sleeping = false; this.sleep = 0; }
  applyImpulse(J, point) {
    this.wake();
    this.vel.addScaledVector(J, this.invMass);
    if (point) {
      const r = _v1.subVectors(point, this.pos);
      const t = _v2.crossVectors(r, J);
      // inércia no espaço local
      _q1.copy(this.quat).invert();
      t.applyQuaternion(_q1); t.multiply(this.invI); t.applyQuaternion(this.quat);
      this.ang.add(t);
    }
  }
  velAt(point, out) { return out.subVectors(point, this.pos).cross(this.ang).negate().add(this.vel); }
  corners(out) {
    let i = 0;
    for (let x = -1; x <= 1; x += 2) for (let y = -1; y <= 1; y += 2) for (let z = -1; z <= 1; z += 2) {
      out[i].set(x * this.half.x, y * this.half.y, z * this.half.z).applyQuaternion(this.quat).add(this.pos); i++;
    }
    return out;
  }
}

export class PhysicsWorld {
  constructor() {
    this.colliders = []; // estáticos + cinemáticos
    this.bodies = [];
    this.volumes = [];   // { type:'water', collider, surfaceY }
    this.tick = 0;
    this._corners = Array.from({ length: 8 }, () => new V3());
    this.events = [];    // contatos para áudio/VFX
  }
  addBox(center, half, opts = {}) { const c = new Collider('box', { ...opts, center, half }); this.colliders.push(c); return c; }
  addCyl(center, radius, height, opts = {}) { const c = new Collider('cyl', { ...opts, center, radius, height }); this.colliders.push(c); return c; }
  addBody(o) { const b = new Body(o); this.bodies.push(b); return b; }
  removeCollider(c) { const i = this.colliders.indexOf(c); if (i >= 0) this.colliders.splice(i, 1); }
  removeBody(b) {
    b.alive = false; const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1);
    // quem estava apoiado nele (dormindo) precisa acordar para cair
    const lo = b.collider.aabbMin, hi = b.collider.aabbMax, m = 0.12;
    for (const o of this.bodies) { if (!o.sleeping) continue; const a = o.collider.aabbMin, z = o.collider.aabbMax; if (z.x > lo.x - m && a.x < hi.x + m && z.y > lo.y - m && a.y < hi.y + m && z.z > lo.z - m && a.z < hi.z + m) o.wake(); }
  }
  addWater(center, half, surfaceY) { const c = new Collider('box', { center, half, material: 'water' }); this.volumes.push({ type: 'water', collider: c, surfaceY }); return c; }
  allColliders(includeBodies = true) {
    if (!includeBodies) return this.colliders;
    const out = this.colliders.slice();
    for (const b of this.bodies) out.push(b.collider);
    return out;
  }
  waterAt(p) { for (const v of this.volumes) if (v.collider.containsPoint(p)) return v; return null; }

  // ---------- Raycast ----------
  raycast(origin, dir, maxDist, opts = {}) {
    let best = null;
    const list = opts.bodies === false ? this.colliders : this.allColliders();
    for (const c of list) {
      if (opts.ignore && opts.ignore(c)) continue;
      if (!rayAabb(origin, dir, c.aabbMin, c.aabbMax, best ? best.dist : maxDist, opts.radius || 0)) continue;
      const h = opts.radius ? sphereCastCollider(c, origin, dir, opts.radius, best ? best.dist : maxDist) : rayCollider(c, origin, dir, best ? best.dist : maxDist);
      if (h) { h.collider = c; best = h; }
    }
    return best;
  }
  sphereCast(origin, dir, radius, maxDist, opts = {}) { return this.raycast(origin, dir, maxDist, { ...opts, radius }); }

  // Contatos de esfera (para ragdoll, sondas, empurrões)
  sphereContacts(center, r, out = [], opts = {}) {
    out.length = 0;
    const list = opts.bodies === false ? this.colliders : this.allColliders();
    for (const c of list) {
      if (opts.ignore && opts.ignore(c)) continue;
      if (center.x + r < c.aabbMin.x || center.x - r > c.aabbMax.x || center.y + r < c.aabbMin.y || center.y - r > c.aabbMax.y || center.z + r < c.aabbMin.z || center.z - r > c.aabbMax.z) continue;
      const cp = c.closestPoint(center, new V3());
      const d = cp.distanceTo(center);
      if (d > r) continue;
      let n = new V3(), depth;
      if (d > 1e-6) { n.subVectors(center, cp).divideScalar(d); depth = r - d; }
      else { depth = c.pointPenetration(center, n) + r; }
      out.push({ collider: c, normal: n, depth, point: cp });
    }
    return out;
  }
  // Empurra esfera para fora; devolve normal média do chão (ou null)
  pushOutSphere(center, r, opts) {
    const cs = this.sphereContacts(center, r, this._tmpContacts || (this._tmpContacts = []), opts);
    let ground = null;
    for (const c of cs) { center.addScaledVector(c.normal, c.depth); if (c.normal.y > 0.6) ground = c; }
    return { contacts: cs, ground };
  }

  // Contatos de cápsula vertical (segmento a-b, raio r)
  capsuleContacts(a, b, r, out = [], opts = {}) {
    out.length = 0;
    const list = opts.bodies === false ? this.colliders : this.allColliders();
    const minx = Math.min(a.x, b.x) - r, maxx = Math.max(a.x, b.x) + r, miny = Math.min(a.y, b.y) - r, maxy = Math.max(a.y, b.y) + r, minz = Math.min(a.z, b.z) - r, maxz = Math.max(a.z, b.z) + r;
    for (const c of list) {
      if (opts.ignore && opts.ignore(c)) continue;
      if (maxx < c.aabbMin.x || minx > c.aabbMax.x || maxy < c.aabbMin.y || miny > c.aabbMax.y || maxz < c.aabbMin.z || minz > c.aabbMax.z) continue;
      // iterações alternadas segmento <-> forma
      const s = _v1.copy(a).add(b).multiplyScalar(0.5);
      const cp = new V3();
      for (let i = 0; i < 4; i++) { c.closestPoint(s, cp); closestOnSegment(a, b, cp, s); }
      c.closestPoint(s, cp);
      const d = cp.distanceTo(s);
      if (d > r) continue;
      const n = new V3(); let depth;
      if (d > 1e-6) { n.subVectors(s, cp).divideScalar(d); depth = r - d; }
      else { depth = c.pointPenetration(s, n) + r; }
      out.push({ collider: c, normal: n, depth, point: cp.clone(), segPoint: s.clone() });
    }
    return out;
  }

  // ---------- Passo dos corpos dinâmicos ----------
  step(dt) {
    this.tick++;
    // colisores cinemáticos atualizam a si mesmos externamente (plataformas)
    for (const b of this.bodies) {
      if (!b.alive || b.sleeping) continue;
      b.prevPos.copy(b.pos); b.prevQuat.copy(b.quat);
      b.vel.y -= GRAVITY * dt;
      const w = this.waterAt(b.pos);
      if (w) { const sub = clamp((w.surfaceY - (b.pos.y - b.half.y)) / (b.half.y * 2), 0, 1); b.vel.y += GRAVITY * 1.25 * sub * dt; b.vel.multiplyScalar(1 - 1.8 * dt); b.ang.multiplyScalar(1 - 2 * dt); }
      b.pos.addScaledVector(b.vel, dt);
      const al = b.ang.length();
      if (al > 1e-6) { _q1.setFromAxisAngle(_v1.copy(b.ang).divideScalar(al), al * dt); b.quat.premultiply(_q1).normalize(); }
      b.ang.multiplyScalar(1 - 0.4 * dt); b.vel.multiplyScalar(1 - 0.05 * dt);
    }
    // Colisões: coleta todos os contatos do passo (cantos × estáticos e caixa × caixa por SAT) e resolve tudo
    // junto com impulsos acumulados (normal ≥ 0, atrito limitado por μ·normal) em várias iterações, e depois
    // a correção de posição uma vez só. Resolver canto por canto em sequência empurrava a caixa para fora
    // várias vezes a profundidade e, pela ordem fixa dos cantos, dava giro sempre para o mesmo lado: caixas
    // paradas no chão andavam sozinhas e pilhas desmontavam.
    const C = this._gather(dt);
    this._solveVelocity(C, 10);
    this._solvePosition(C, 4);
    for (const b of this.bodies) {
      if (!b.alive || b.sleeping) continue;
      b.collider.center.copy(b.pos); b.collider.quat.copy(b.quat); b.collider.update();
      if (b.vel.lengthSq() < 0.02 && b.ang.lengthSq() < 0.03) { b.sleep += dt; if (b.sleep > 0.5) { b.sleeping = true; b.vel.set(0, 0, 0); b.ang.set(0, 0, 0); } } else b.sleep = 0;
    }
  }
  _contact(i) { const P = this._pool || (this._pool = []); return P[i] || (P[i] = { p: new V3(), n: new V3(), ra: new V3(), rb: new V3(), t1: new V3(), t2: new V3(), kv: new V3(), A: null, B: null, c: null, d: 0, jn: 0, j1: 0, j2: 0, kn: 0, k1: 0, k2: 0, mu: 0, bounce: 0 }); }
  _gather(dt) {
    const C = this._C || (this._C = []); C.length = 0; let ci = 0;
    for (const b of this.bodies) { b._dp = b._dp || new V3(); b._dp.set(0, 0, 0); if (!b.alive || b.sleeping) continue; b.collider.center.copy(b.pos); b.collider.quat.copy(b.quat); b.collider.update(); }
    for (const b of this.bodies) {
      if (!b.alive || b.sleeping) continue;
      let hard = null;
      for (const p of b.corners(this._corners)) {
        for (const c of this.colliders) {
          if (p.x < c.aabbMin.x || p.x > c.aabbMax.x || p.y < c.aabbMin.y || p.y > c.aabbMax.y || p.z < c.aabbMin.z || p.z > c.aabbMax.z) continue;
          const depth = c.pointPenetration(p, _v3);
          if (depth <= 0) continue;
          const k = this._contact(ci++); C.push(k);
          k.A = b; k.B = null; k.c = c; k.p.copy(p); k.n.copy(_v3); k.d = depth;
          k.kv.copy(c.kinematic ? c.vel : _zero); k.mu = b.friction * c.material.friction;
          if (!hard || depth > hard.d) hard = k;
        }
      }
      if (hard) { const vn = b.velAt(hard.p, _v2).sub(hard.kv).dot(hard.n); if (-vn > 2.5) this.events.push({ type: 'impact', point: hard.p.clone(), speed: -vn, material: hard.c.matName, mass: b.mass, body: b }); }
    }
    for (let i = 0; i < this.bodies.length; i++) for (let j = i + 1; j < this.bodies.length; j++) {
      const A = this.bodies[i], B = this.bodies[j];
      if (!A.alive || !B.alive || (A.sleeping && B.sleeping)) continue;
      if (A.collider.aabbMax.x < B.collider.aabbMin.x || A.collider.aabbMin.x > B.collider.aabbMax.x || A.collider.aabbMax.y < B.collider.aabbMin.y || A.collider.aabbMin.y > B.collider.aabbMax.y || A.collider.aabbMax.z < B.collider.aabbMin.z || A.collider.aabbMin.z > B.collider.aabbMax.z) continue;
      const r = this._boxBox(A, B); if (!r) continue;
      // um corpo dormindo funciona como apoio fixo; acorda se o vizinho chega rápido ou está sendo empurrado
      const sl = A.sleeping ? A : B.sleeping ? B : null;
      if (sl) { const o = sl === A ? B : A; if (o.vel.lengthSq() > 0.36 || o.ang.lengthSq() > 1 || r.depth > 0.08) sl.wake(); }
      for (const q of r.pts) {
        const k = this._contact(ci++); C.push(k);
        k.A = A; k.B = B; k.c = null; k.p.copy(q.p); k.n.copy(r.n); k.d = q.d; k.kv.set(0, 0, 0); k.mu = Math.sqrt(A.friction * B.friction) * 0.85;
      }
    }
    // pré-cálculo: braços, massas efetivas, base tangente e alvo de quique (só em impacto, nunca em repouso)
    for (const k of C) {
      const A = k.A, B = k.B && !k.B.sleeping ? k.B : null, aS = A.sleeping;
      k.ra.subVectors(k.p, A.pos); if (B) k.rb.subVectors(k.p, B.pos);
      if (Math.abs(k.n.y) < 0.9) k.t1.set(0, 1, 0).cross(k.n).normalize(); else k.t1.set(1, 0, 0).cross(k.n).normalize();
      k.t2.crossVectors(k.n, k.t1);
      const m = (dir) => (aS ? 0 : this._effMass(A, k.ra, dir)) + (B ? this._effMass(B, k.rb, dir) : 0);
      k.kn = m(k.n); k.k1 = m(k.t1); k.k2 = m(k.t2);
      k.jn = 0; k.j1 = 0; k.j2 = 0;
      const vn = this._relVel(k, _v2).dot(k.n);
      const e = k.B ? 0.1 : A.restitution;
      k.bounce = -vn > 1.2 ? -e * vn : 0;
    }
    return C;
  }
  _relVel(k, out) {
    const A = k.A, B = k.B && !k.B.sleeping ? k.B : null;
    if (A.sleeping) out.set(0, 0, 0); else A.velAt(k.p, out);
    if (B) out.sub(B.velAt(k.p, _v5)); else out.sub(k.kv);
    return out;
  }
  _push(k, J) { // aplica J em A e -J em B sem acordar dormentes (contato de repouso)
    const A = k.A, B = k.B && !k.B.sleeping ? k.B : null;
    if (!A.sleeping) this._imp(A, J, k.ra, 1);
    if (B) this._imp(B, J, k.rb, -1);
  }
  _imp(b, J, r, s) {
    b.vel.addScaledVector(J, b.invMass * s);
    const t = _v4.crossVectors(r, J).multiplyScalar(s);
    _q1.copy(b.quat).invert(); t.applyQuaternion(_q1); t.multiply(b.invI); t.applyQuaternion(b.quat);
    b.ang.add(t);
  }
  _solveVelocity(C, iters) {
    const J = _v1;
    for (let it = 0; it < iters; it++) {
      for (const k of C) {
        if (k.kn <= 0) continue;
        let rel = this._relVel(k, _v2);
        const vn = rel.dot(k.n);
        let nj = Math.max(0, k.jn + (k.bounce - vn) / k.kn), dj = nj - k.jn; k.jn = nj;
        if (dj) this._push(k, J.copy(k.n).multiplyScalar(dj));
        // atrito: impulso tangente acumulado em 2D, limitado ao cone de Coulomb
        rel = this._relVel(k, _v2);
        let j1 = k.j1 - rel.dot(k.t1) / k.k1, j2 = k.j2 - rel.dot(k.t2) / k.k2;
        const lim = k.mu * k.jn, l = Math.hypot(j1, j2);
        if (l > lim) { j1 *= lim / l; j2 *= lim / l; }
        const d1 = j1 - k.j1, d2 = j2 - k.j2; k.j1 = j1; k.j2 = j2;
        if (d1 || d2) this._push(k, J.copy(k.t1).multiplyScalar(d1).addScaledVector(k.t2, d2));
      }
    }
  }
  _solvePosition(C, iters) {
    // só translação, com folga: profundidade atual estimada pelo quanto cada corpo já foi deslocado
    for (let it = 0; it < iters; it++) {
      for (const k of C) {
        const A = k.A, B = k.B && !k.B.sleeping ? k.B : null;
        const ia = A.sleeping ? 0 : A.invMass, ib = B ? B.invMass : 0, tot = ia + ib; if (tot <= 0) continue;
        const cur = k.d - (A._dp.dot(k.n) - (k.B ? k.B._dp.dot(k.n) : 0));
        const corr = (cur - 0.005) * 0.5; if (corr <= 0) continue;
        if (ia) { A.pos.addScaledVector(k.n, corr * ia / tot); A._dp.addScaledVector(k.n, corr * ia / tot); }
        if (ib) { B.pos.addScaledVector(k.n, -corr * ib / tot); B._dp.addScaledVector(k.n, -corr * ib / tot); }
      }
    }
  }
  // Contato caixa × caixa (OBB) pelas 6 normais de face: a menor sobreposição dá a normal (de B para A) e a
  // profundidade; os pontos de contato (manifold) são os cantos de cada caixa que entram na face da outra,
  // para que uma caixa apoiada fora do centro não gire sobre um ponto só.
  _boxBox(A, B) {
    const axes = this._sat || (this._sat = Array.from({ length: 6 }, () => new V3()));
    for (let k = 0; k < 3; k++) {
      axes[k].set(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0).applyQuaternion(A.quat);
      axes[k + 3].set(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0).applyQuaternion(B.quat);
    }
    const d = _v4.subVectors(B.pos, A.pos);
    const ext = (h, i0, L) => Math.abs(L.dot(axes[i0])) * h.x + Math.abs(L.dot(axes[i0 + 1])) * h.y + Math.abs(L.dot(axes[i0 + 2])) * h.z;
    let best = Infinity, bi = -1;
    for (let k = 0; k < 6; k++) {
      const L = axes[k];
      const ov = ext(A.half, 0, L) + ext(B.half, 3, L) - Math.abs(d.dot(L));
      if (ov <= 0) return null;                       // eixo separador: sem contato
      const score = ov - (Math.abs(L.y) > 0.9 ? 1e-4 : 0); // empate: prefere o eixo vertical (pilhas)
      if (score < best) { best = score; bi = k; }
    }
    const L = axes[bi];
    const ra = ext(A.half, 0, L), rb = ext(B.half, 3, L);
    const ov = ra + rb - Math.abs(d.dot(L));
    const n = new V3().copy(L); if (d.dot(L) > 0) n.negate();   // de B para A
    const faceB = B.pos.dot(n) + rb;                     // face de B voltada para A
    const faceA = A.pos.dot(n) - ra;                     // face de A voltada para B
    const inside = (q, X, i0, tol) => {
      for (let k = 0; k < 3; k++) { const hk = k === 0 ? X.half.x : k === 1 ? X.half.y : X.half.z; if (Math.abs(_v5.subVectors(q, X.pos).dot(axes[i0 + k])) > hk + tol) return false; }
      return true;
    };
    const pts = [];
    for (const q of A.corners(this._cornA || (this._cornA = Array.from({ length: 8 }, () => new V3())))) {
      const dep = faceB - q.dot(n); if (dep > 0 && dep < ov + 0.05 && inside(q, B, 3, 0.03 + dep)) pts.push({ p: q.clone(), d: dep });
    }
    for (const q of B.corners(this._cornB || (this._cornB = Array.from({ length: 8 }, () => new V3())))) {
      const dep = q.dot(n) - faceA; if (dep > 0 && dep < ov + 0.05 && inside(q, A, 0, 0.03 + dep)) pts.push({ p: q.clone(), d: dep });
    }
    if (!pts.length) {                                  // aresta × aresta: ponto no meio da sobreposição
      const p = new V3().addVectors(A.pos, B.pos).multiplyScalar(0.5);
      p.addScaledVector(n, faceA + ov * 0.5 - p.dot(n));
      pts.push({ p, d: ov });
    }
    return { pts, n, depth: ov };
  }
  _effMass(b, r, n) {
    const t = new V3().crossVectors(r, n);
    _q1.copy(b.quat).invert(); t.applyQuaternion(_q1);
    const it = new V3(t.x * b.invI.x, t.y * b.invI.y, t.z * b.invI.z);
    return b.invMass + t.dot(it);
  }
  // Dano a props destrutíveis
  damageBody(b, amount, hitId, impulse, point) {
    if (!b.alive) return false;
    if (hitId && b.lastHitId === hitId) return false;
    b.lastHitId = hitId;
    if (impulse) b.applyImpulse(impulse, point || b.pos);
    if (b.hp !== Infinity) { b.hp -= amount; if (b.hp <= 0) { this.removeBody(b); if (b.onBreak) b.onBreak(b); return true; } }
    return false;
  }
}

// ---------- Interseções de raio ----------
function rayAabb(o, d, mn, mx, maxT, inflate) {
  let t0 = 0, t1 = maxT;
  for (let i = 0; i < 3; i++) {
    const oi = i === 0 ? o.x : i === 1 ? o.y : o.z, di = i === 0 ? d.x : i === 1 ? d.y : d.z;
    const a = (i === 0 ? mn.x : i === 1 ? mn.y : mn.z) - inflate, b = (i === 0 ? mx.x : i === 1 ? mx.y : mx.z) + inflate;
    if (Math.abs(di) < 1e-9) { if (oi < a || oi > b) return false; continue; }
    let ta = (a - oi) / di, tb = (b - oi) / di; if (ta > tb) { const t = ta; ta = tb; tb = t; }
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return false;
  }
  return true;
}
const _lo = new V3(), _ld = new V3();
function rayBoxLocal(o, d, h, maxT) {
  let t0 = -Infinity, t1 = Infinity, axis0 = -1, sign0 = 0;
  for (let i = 0; i < 3; i++) {
    const oi = i === 0 ? o.x : i === 1 ? o.y : o.z, di = i === 0 ? d.x : i === 1 ? d.y : d.z, hi = i === 0 ? h.x : i === 1 ? h.y : h.z;
    if (Math.abs(di) < 1e-9) { if (oi < -hi || oi > hi) return null; continue; }
    let ta = (-hi - oi) / di, tb = (hi - oi) / di, s = -1;
    if (ta > tb) { const t = ta; ta = tb; tb = t; s = 1; }
    if (ta > t0) { t0 = ta; axis0 = i; sign0 = s; }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  if (t0 < 0) { if (t1 < 0) return null; return null; } // origem dentro: ignorado
  if (t0 > maxT) return null;
  const n = new V3(); if (axis0 === 0) n.x = sign0; else if (axis0 === 1) n.y = sign0; else n.z = sign0;
  return { dist: t0, nLocal: n };
}
function rayCollider(c, o, d, maxT) {
  if (c.type === 'box') {
    c.toLocal(o, _lo); _ld.copy(d).applyQuaternion(c.invQuat);
    const h = rayBoxLocal(_lo, _ld, c.half, maxT);
    if (!h) return null;
    return { dist: h.dist, point: o.clone().addScaledVector(d, h.dist), normal: h.nLocal.applyQuaternion(c.quat) };
  }
  return rayCyl(c, o, d, maxT, 0);
}
function rayCyl(c, o, d, maxT, inflate) {
  const r = c.radius + inflate, hh = c.height / 2 + inflate;
  const ox = o.x - c.center.x, oz = o.z - c.center.z;
  let best = null;
  const a = d.x * d.x + d.z * d.z;
  if (a > 1e-9) {
    const b = 2 * (ox * d.x + oz * d.z), cc = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * cc;
    if (disc >= 0) {
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t >= 0 && t <= maxT) { const y = o.y + d.y * t; if (Math.abs(y - c.center.y) <= hh) best = { dist: t, normal: new V3((ox + d.x * t) / r, 0, (oz + d.z * t) / r) }; }
    }
  }
  if (Math.abs(d.y) > 1e-9) {
    for (const s of [1, -1]) {
      const py = c.center.y + s * hh, t = (py - o.y) / d.y;
      if (t >= 0 && t <= maxT && (!best || t < best.dist)) { const x = ox + d.x * t, z = oz + d.z * t; if (x * x + z * z <= r * r && s * d.y < 0) best = { dist: t, normal: new V3(0, s, 0) }; }
    }
  }
  if (best) best.point = o.clone().addScaledVector(d, best.dist);
  return best;
}
function sphereCastCollider(c, o, d, r, maxT) {
  if (c.type === 'cyl') return rayCyl(c, o, d, maxT, r);
  c.toLocal(o, _lo); _ld.copy(d).applyQuaternion(c.invQuat);
  const h = rayBoxLocal(_lo, _ld, _v4.copy(c.half).addScalar(r), maxT);
  if (!h) return null;
  // normal exata pela posição do centro no impacto
  const center = o.clone().addScaledVector(d, h.dist);
  const cp = c.closestPoint(center, new V3());
  const n = center.clone().sub(cp); const l = n.length();
  if (l > 1e-6) n.divideScalar(l); else n.copy(h.nLocal.applyQuaternion(c.quat));
  return { dist: h.dist, point: cp, normal: n, center };
}
