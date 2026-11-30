// OVERDRIVE — Efeitos com pooling e orçamento: fumaça por roda (emissão por potência de escorregamento),
// poeira por superfície, faíscas em impactos, marcas de pneu em buffer circular, linhas de velocidade, chuva.
import * as THREE from 'three';

const smokeVS = `
attribute float size; attribute float alpha; attribute vec3 tint; varying float vA; varying vec3 vT;
uniform float scale;
void main(){ vA = alpha; vT = tint; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`;
const smokeFS = `
varying float vA; varying vec3 vT;
void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;
  float n = 0.75 + 0.25 * sin(gl_PointCoord.x * 9.0 + gl_PointCoord.y * 7.0);
  float a = smoothstep(0.5, 0.0, d) * vA * n; gl_FragColor = vec4(vT, a); }`;

export class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.n = 0; this.cursor = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.size = new Float32Array(max); this.grow = new Float32Array(max);
    this.alpha = new Float32Array(max); this.a0 = new Float32Array(max);
    this.tint = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({ uniforms: { scale: { value: 600 } }, vertexShader: smokeVS, fragmentShader: smokeFS, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    scene.add(this.points);
    this.budget = 1;
  }
  emit(x, y, z, vx, vy, vz, life, size, grow, alpha, r, gg, b) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size; this.grow[i] = grow; this.a0[i] = alpha; this.alpha[i] = alpha;
    this.tint[i * 3] = r; this.tint[i * 3 + 1] = gg; this.tint[i * 3 + 2] = b;
  }
  update(dt, drag = 1.2, buoy = 0.6, gravity = 0) {
    const k = Math.exp(-drag * dt);
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const t = 1 - this.life[i] / this.maxLife[i];
      this.vel[i * 3] *= k; this.vel[i * 3 + 2] *= k; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k + (buoy - gravity) * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      this.alpha[i] = this.a0[i] * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9);
    }
    const a = this.geo.attributes;
    a.position.needsUpdate = true; a.size.needsUpdate = true; a.alpha.needsUpdate = true; a.tint.needsUpdate = true;
  }
  clear() { this.life.fill(0); this.alpha.fill(0); }
}

export class Skidmarks {
  constructor(scene, max = 3000) {
    this.max = max; this.i = 0;
    this.pos = new Float32Array(max * 4 * 3); this.alpha = new Float32Array(max * 4);
    const idx = [];
    for (let q = 0; q < max; q++) { const b = q * 4; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.02,0.02,0.025, vA); }',
    });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.last = new Map();
    this.dirty = false;
  }
  // adiciona segmento para a roda (key) no ponto p com direção lateral (sx,sz), largura w e intensidade a
  add(key, x, y, z, sx, sz, w, a) {
    const prev = this.last.get(key);
    const l = { x, y: y + 0.015, z, sx: sx * w / 2, sz: sz * w / 2 };
    if (prev && a > 0.02) {
      const d2 = (prev.x - x) ** 2 + (prev.z - z) ** 2;
      if (d2 < 0.09) return; // espaçamento mínimo
      if (d2 < 9) {
        const q = this.i; this.i = (this.i + 1) % this.max;
        const P = this.pos, o = q * 12;
        P[o] = prev.x - prev.sx; P[o + 1] = prev.y; P[o + 2] = prev.z - prev.sz;
        P[o + 3] = prev.x + prev.sx; P[o + 4] = prev.y; P[o + 5] = prev.z + prev.sz;
        P[o + 6] = x - l.sx; P[o + 7] = l.y; P[o + 8] = z - l.sz;
        P[o + 9] = x + l.sx; P[o + 10] = l.y; P[o + 11] = z + l.sz;
        const al = Math.min(0.85, a);
        this.alpha[q * 4] = this.alpha[q * 4 + 1] = prev.a ?? al; this.alpha[q * 4 + 2] = this.alpha[q * 4 + 3] = al;
        this.dirty = true;
      }
    }
    l.a = a;
    this.last.set(key, a > 0.02 ? l : null);
  }
  update() { if (this.dirty) { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.alpha.needsUpdate = true; this.dirty = false; } }
  clear() { this.alpha.fill(0); this.pos.fill(0); this.dirty = true; this.last.clear(); }
}

export class SpeedLines {
  constructor(scene, count = 140) {
    this.count = count;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 2 * 3);
    this.seed = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 5;
      this.seed[i * 3] = Math.cos(a) * r; this.seed[i * 3 + 1] = Math.sin(a) * r * 0.6; this.seed[i * 3 + 2] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.LineBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.lines = new THREE.LineSegments(g, this.mat); this.lines.frustumCulled = false;
    scene.add(this.lines);
    this.t = 0;
  }
  update(dt, camera, speed, nitro, reduce) {
    const kmh = speed * 3.6;
    const target = reduce ? 0 : Math.max(0, Math.min(0.55, (kmh - 140) / 260)) + (nitro ? 0.25 : 0);
    this.mat.opacity += (target - this.mat.opacity) * Math.min(1, dt * 4);
    this.lines.visible = this.mat.opacity > 0.01;
    if (!this.lines.visible) return;
    this.t += dt * (speed * 0.08 + 0.5);
    const len = 1.5 + speed * 0.06;
    const m = camera.matrixWorld;
    const v = new THREE.Vector3();
    for (let i = 0; i < this.count; i++) {
      const z = -((this.seed[i * 3 + 2] + this.t) % 1) * 40 - 2;
      v.set(this.seed[i * 3], this.seed[i * 3 + 1], z).applyMatrix4(m);
      this.pos[i * 6] = v.x; this.pos[i * 6 + 1] = v.y; this.pos[i * 6 + 2] = v.z;
      v.set(this.seed[i * 3], this.seed[i * 3 + 1], z + len).applyMatrix4(m);
      this.pos[i * 6 + 3] = v.x; this.pos[i * 6 + 4] = v.y; this.pos[i * 6 + 5] = v.z;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}

export class Rain {
  constructor(scene, count = 2400) {
    this.count = count;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 6);
    this.p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { this.p[i * 3] = (Math.random() - 0.5) * 60; this.p[i * 3 + 1] = Math.random() * 30; this.p[i * 3 + 2] = (Math.random() - 0.5) * 60; }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.LineBasicMaterial({ color: 0x9fb4d0, transparent: true, opacity: 0.35, depthWrite: false });
    this.lines = new THREE.LineSegments(g, this.mat); this.lines.frustumCulled = false; this.lines.visible = false;
    scene.add(this.lines);
  }
  update(dt, cam, carVel, on) {
    this.lines.visible = on; if (!on) return;
    const c = cam.position;
    for (let i = 0; i < this.count; i++) {
      let y = this.p[i * 3 + 1] - dt * 22;
      if (y < 0) y += 30;
      this.p[i * 3 + 1] = y;
      const x = c.x + this.p[i * 3], z = c.z + this.p[i * 3 + 2], yy = c.y - 10 + y;
      this.pos[i * 6] = x; this.pos[i * 6 + 1] = yy; this.pos[i * 6 + 2] = z;
      this.pos[i * 6 + 3] = x - carVel.x * 0.02; this.pos[i * 6 + 4] = yy + 0.6; this.pos[i * 6 + 5] = z - carVel.z * 0.02;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}

// Emissão por roda baseada na física (potência de escorregamento, superfície)
export class CarFX {
  constructor(scene, quality) {
    const q = quality ?? 2;
    this.smoke = new Particles(scene, q >= 2 ? 1400 : 600, false);
    this.sparks = new Particles(scene, 300, true);
    this.skids = new Skidmarks(scene, q >= 2 ? 4000 : 1500);
    this.acc = new Map();
  }
  emitFor(id, v, dt, wet) {
    for (const w of v.wheels) {
      const key = id * 8 + w.index;
      if (!w.contact) { this.skids.add(key, 0, 0, 0, 0, 0, 0, 0); continue; }
      const p = w.cp;
      const sp = w.slipPower;
      const latSlide = Math.abs(w.vy), longSlip = Math.abs(w.omega * w.def.R - w.vx);
      const slideAmt = Math.max(latSlide, longSlip);
      // marcas
      const markA = w.surf <= 1 || w.surf === 4 ? Math.min(1, Math.max(0, (sp - 9000) / 30000)) : w.surf >= 9 && w.surf !== 12 ? Math.min(0.7, Math.max(0, (sp - 4000) / 20000)) : 0; // terra, areia, cascalho, gramado: marcas de sulco
      const sx = w.ws ? w.ws.x : 1, sz = w.ws ? w.ws.z : 0;
      this.skids.add(key, p.x, p.y, p.z, sx, sz, w.def.width * 0.9, markA);
      // fumaça
      let rate = Math.max(0, (sp - 12000) / 1600) * (wet ? 0.3 : 1);
      const dust = w.surf === 2 || w.surf === 3 || w.surf === 5 || w.surf >= 9;
      if (dust) rate = Math.max(rate, v.speed > 3 ? v.speed * 0.8 : 0);
      if (rate <= 0) continue;
      const a = (this.acc.get(key) || 0) + rate * dt;
      const n = Math.min(4, Math.floor(a));
      this.acc.set(key, a - n);
      for (let k = 0; k < n; k++) {
        const r = Math.random;
        if (dust) this.smoke.emit(p.x + (r() - .5) * .3, p.y + 0.15, p.z + (r() - .5) * .3, v.vel.x * 0.3 + (r() - .5), 0.6 + r(), v.vel.z * 0.3 + (r() - .5), 1.4 + r(), 1.2, 2.6, 0.35, 0.42, 0.36, 0.28);
        else this.smoke.emit(p.x + (r() - .5) * .3, p.y + 0.2, p.z + (r() - .5) * .3, v.vel.x * 0.25 + (r() - .5) * 1.5, 0.4 + r() * 0.6, v.vel.z * 0.25 + (r() - .5) * 1.5, 1.8 + r() * 1.6, 1.0 + slideAmt * 0.02, 3.2, 0.42, 0.78, 0.8, 0.86);
      }
    }
  }
  sparksAt(x, y, z, vx, vz, n) {
    for (let k = 0; k < n; k++) {
      const r = Math.random;
      this.sparks.emit(x, y, z, vx * 0.5 + (r() - .5) * 8, r() * 4, vz * 0.5 + (r() - .5) * 8, 0.3 + r() * 0.4, 0.25, -0.2, 1, 1.0, 0.7, 0.3);
    }
  }
  update(dt) { this.smoke.update(dt, 1.1, 0.5); this.sparks.update(dt, 0.4, 0, 9.81); this.skids.update(); }
  clear() { this.smoke.clear(); this.sparks.clear(); this.skids.clear(); }
}
