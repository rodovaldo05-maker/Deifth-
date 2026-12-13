// Efeitos visuais (guia 12) acionados por eventos reais de contato: faíscas em metal, poeira conforme material,
// marcas de impacto, vapor térmico, emissivos, distorção de energia limitada. Tudo em pools (sem alocação por quadro).
// Telegráficos de ataque do boss legíveis; efeitos não escondem garras, telegráficos nem o jogador.
import * as THREE from 'three';
import { V3, Q, clamp, lerp, rng } from '../core/math.js';
import { MATERIALS } from '../physics/world.js';

const _v = Array.from({ length: 8 }, () => new V3());
const _c = new THREE.Color();
const UP = new V3(0, 1, 0);

// ---------- partículas (pontos) ----------
class Particles {
  constructor(max, blending) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grow = new Float32Array(max);
    this.drag = new Float32Array(max); this.grav = new Float32Array(max); this.a0 = new Float32Array(max); this.s0 = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const additive = blending === 'add';
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, vertexColors: true, fog: true,
      uniforms: { uScale: { value: 400 }, ...THREE.UniformsLib.fog },
      vertexShader: `attribute float aSize; attribute float aAlpha; varying vec3 vC; varying float vA; uniform float uScale;
        #include <fog_pars_vertex>
        void main(){ vC = color; vA = aAlpha; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * uScale / max(-mvPosition.z, 0.1); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        #include <fog_pars_fragment>
        void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;
          float a = ${additive ? 'pow(1.0 - r*2.0, 1.6)' : 'smoothstep(0.5, 0.15, r)'} * vA;
          gl_FragColor = vec4(vC${additive ? ' * a' : ''}, ${additive ? 'a' : 'a'});
          #include <fog_fragment>
        }`,
    });
    this.points = new THREE.Points(g, mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 5 : 4;
    this.geo = g; this.mat = mat;
  }
  emit(pos, vel, color, size, life, o = {}) {
    let i;
    if (this.n < this.max) i = this.n++;
    else { i = (Math.random() * this.max) | 0; }
    this.p[i * 3] = pos.x; this.p[i * 3 + 1] = pos.y; this.p[i * 3 + 2] = pos.z;
    this.v[i * 3] = vel.x; this.v[i * 3 + 1] = vel.y; this.v[i * 3 + 2] = vel.z;
    _c.set(color); this.col[i * 3] = _c.r * (o.bright || 1); this.col[i * 3 + 1] = _c.g * (o.bright || 1); this.col[i * 3 + 2] = _c.b * (o.bright || 1);
    this.s0[i] = size; this.size[i] = size; this.life[i] = life; this.maxLife[i] = life;
    this.grow[i] = o.grow ?? 0; this.drag[i] = o.drag ?? 1; this.grav[i] = o.grav ?? 0; this.a0[i] = o.alpha ?? 1; this.alpha[i] = this.a0[i];
  }
  update(dt) {
    let n = this.n;
    for (let i = 0; i < n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { // remove trocando com o último
        n--; this._copy(n, i); i--; continue;
      }
      const k = this.life[i] / this.maxLife[i];
      const dr = Math.exp(-this.drag[i] * dt);
      this.v[i * 3] *= dr; this.v[i * 3 + 1] = this.v[i * 3 + 1] * dr - this.grav[i] * dt; this.v[i * 3 + 2] *= dr;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      if (this.p[i * 3 + 1] < -1.5) this.life[i] = 0;
      this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - k));
      this.alpha[i] = this.a0[i] * Math.min(1, k * 2.5) * (k > 0.9 ? (1 - k) * 10 : 1);
    }
    this.n = n;
    this.geo.setDrawRange(0, n);
    for (const k of ['position', 'color', 'aSize', 'aAlpha']) this.geo.attributes[k].needsUpdate = true;
  }
  _copy(from, to) {
    for (let j = 0; j < 3; j++) { this.p[to * 3 + j] = this.p[from * 3 + j]; this.v[to * 3 + j] = this.v[from * 3 + j]; this.col[to * 3 + j] = this.col[from * 3 + j]; }
    for (const a of [this.size, this.alpha, this.life, this.maxLife, this.grow, this.drag, this.grav, this.a0, this.s0]) a[to] = a[from];
  }
}

// ---------- faíscas esticadas (linhas) ----------
class Streaks {
  constructor(max) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.col = new Float32Array(max * 3);
    this.pos = new Float32Array(max * 6); this.c2 = new Float32Array(max * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.c2, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.lines.frustumCulled = false; this.lines.renderOrder = 6; this.geo = g;
  }
  emit(pos, vel, color, life) {
    const i = this.n < this.max ? this.n++ : (Math.random() * this.max) | 0;
    this.p.set([pos.x, pos.y, pos.z], i * 3); this.v.set([vel.x, vel.y, vel.z], i * 3);
    _c.set(color); this.col.set([_c.r * 3, _c.g * 3, _c.b * 3], i * 3);
    this.life[i] = life; this.maxLife[i] = life;
  }
  update(dt, world) {
    let n = this.n;
    for (let i = 0; i < n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { n--; this.p.copyWithin(i * 3, n * 3, n * 3 + 3); this.v.copyWithin(i * 3, n * 3, n * 3 + 3); this.col.copyWithin(i * 3, n * 3, n * 3 + 3); this.life[i] = this.life[n]; this.maxLife[i] = this.maxLife[n]; i--; continue; }
      const o = i * 3;
      this.v[o + 1] -= 14 * dt;
      this.p[o] += this.v[o] * dt; this.p[o + 1] += this.v[o + 1] * dt; this.p[o + 2] += this.v[o + 2] * dt;
      if (this.p[o + 1] < 0.02 && this.v[o + 1] < 0) { this.p[o + 1] = 0.02; this.v[o + 1] *= -0.35; this.v[o] *= 0.6; this.v[o + 2] *= 0.6; }
      const k = this.life[i] / this.maxLife[i], L = 0.028;
      this.pos[i * 6] = this.p[o]; this.pos[i * 6 + 1] = this.p[o + 1]; this.pos[i * 6 + 2] = this.p[o + 2];
      this.pos[i * 6 + 3] = this.p[o] - this.v[o] * L; this.pos[i * 6 + 4] = this.p[o + 1] - this.v[o + 1] * L; this.pos[i * 6 + 5] = this.p[o + 2] - this.v[o + 2] * L;
      for (let j = 0; j < 3; j++) { this.c2[i * 6 + j] = this.col[o + j] * k; this.c2[i * 6 + 3 + j] = this.col[o + j] * k * 0.2; }
    }
    this.n = n; this.geo.setDrawRange(0, n * 2);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
}

// ---------- rastro em fita (lâmina, garras) ----------
class Ribbon {
  constructor(color, n = 14, width = 1) {
    this.n = n; this.a = []; this.b = []; this.t = []; this.active = false; this.fade = 0;
    this.pos = new Float32Array(n * 2 * 3); this.al = new Float32Array(n * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aA', new THREE.BufferAttribute(this.al, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC * 2.2 * vA, vA); }' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.geo = g;
  }
  push(a, b, t) { this.a.unshift(a.clone()); this.b.unshift(b.clone()); this.t.unshift(t); if (this.a.length > this.n) { this.a.pop(); this.b.pop(); this.t.pop(); } }
  update(now, life = 0.14) {
    const n = this.a.length;
    for (let i = 0; i < this.n; i++) {
      const j = Math.min(i, n - 1);
      const A = n ? this.a[j] : _v[0].set(0, -99, 0), B = n ? this.b[j] : _v[0];
      this.pos.set([A.x, A.y, A.z], i * 6); this.pos.set([B.x, B.y, B.z], i * 6 + 3);
      const age = n ? (now - this.t[j]) / life : 1;
      const k = clamp(1 - age, 0, 1) * (i < n ? 1 : 0) * (1 - i / this.n);
      this.al[i * 2] = k * 0.15; this.al[i * 2 + 1] = k * 0.9;
    }
    while (this.t.length && now - this.t[this.t.length - 1] > life) { this.a.pop(); this.b.pop(); this.t.pop(); }
    this.mesh.visible = this.a.length > 1;
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aA.needsUpdate = true;
  }
}

// ---------- texturas procedurais ----------
function radialTex(inner = '#ffffff', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, inner); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
function starTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.translate(64, 64);
  for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); const gr = g.createLinearGradient(0, 0, 60, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -5); g.lineTo(62, 0); g.lineTo(0, 5); g.fill(); }
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-64, -64, 128, 128);
  return new THREE.CanvasTexture(c);
}
function scorchTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(10,8,6,0.85)'); gr.addColorStop(0.6, 'rgba(20,16,12,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = 20 + Math.random() * 40; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); g.stroke(); }
  return new THREE.CanvasTexture(c);
}

// ---------- telegráfico (área de ataque no chão) ----------
const TELE_VS = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const TELE_FS = `uniform vec3 uC; uniform float uP; uniform float uT; uniform float uShape; uniform float uIn; varying vec2 vU;
  void main(){
    float a = 0.0;
    if (uShape < 0.5) { // círculo / anel
      float r = length(vU - 0.5) * 2.0; if (r > 1.0 || r < uIn) discard;
      float edge = smoothstep(0.9, 1.0, r) + (uIn > 0.0 ? smoothstep(uIn + 0.08, uIn, r) : 0.0);
      float fill = step(r, mix(uIn, 1.0, uP)) * 0.35;
      float stripes = step(0.5, fract((vU.x + vU.y) * 14.0 - uT * 1.5)) * 0.08;
      a = edge * 0.9 + fill + stripes;
    } else { // retângulo (linha de raio / investida)
      float ex = min(vU.x, 1.0 - vU.x), ey = min(vU.y, 1.0 - vU.y);
      float edge = smoothstep(0.06, 0.0, ex) + smoothstep(0.02, 0.0, ey);
      float fill = step(vU.y, uP) * 0.3;
      float ch = step(0.5, fract(vU.y * 10.0 - uT * 2.0)) * 0.1;
      a = edge * 0.9 + fill + ch;
    }
    float pulse = 0.75 + 0.25 * sin(uT * 12.0);
    gl_FragColor = vec4(uC * 1.6 * pulse, clamp(a, 0.0, 1.0) * 0.85);
  }`;

export class VFX {
  constructor(scene, settings = {}) {
    this.scene = scene; this.settings = settings;
    this.q = 1;
    this.add = new Particles(2600, 'add'); this.alpha = new Particles(1800, 'normal'); this.sparks = new Streaks(900);
    scene.add(this.add.points, this.alpha.points, this.sparks.lines);
    this.time = 0;
    this.tex = { glow: radialTex(), star: starTex(), scorch: scorchTex() };
    this.flashes = []; this.lights = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffaa66, 0, 14, 2); l.castShadow = false; scene.add(l); this.lights.push({ l, t: 0, dur: 0.1, I: 0 }); }
    this.meshFx = [];     // efeitos de malha temporários {mesh, t, dur, update}
    this.decals = []; this.decalI = 0;
    for (let i = 0; i < 36; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.tex.scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, opacity: 0 })); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2; scene.add(m); this.decals.push({ m, t: 0 }); }
    this.projs = new Map();
    this.trails = new Map();
    this.persist = new Set();
    this.hazes = [];      // fontes temporárias de distorção {pos, r, k, t, dur} (o renderizador usa as 4 mais fortes)
    this.r = rng(5);
  }
  setQuality(k) { this.q = k; }
  get pq() { return this.q * (this.settings.particles ?? 1); }
  n(k) { const v = k * this.pq; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); }

  // ---------- primitivas ----------
  light(pos, color, I = 6, dur = 0.1, dist = 14) {
    if (this.settings.reduceFlash) I *= 0.4;
    let s = this.lights.find((x) => x.t >= x.dur) || this.lights.reduce((a, b) => (a.I * (1 - a.t / a.dur) < b.I * (1 - b.t / b.dur) ? a : b));
    s.l.position.copy(pos); s.l.color.set(color); s.l.distance = dist; s.t = 0; s.dur = dur; s.I = I;
  }
  sprite(pos, color, size, dur, tex = 'glow', o = {}) {
    const mat = new THREE.SpriteMaterial({ map: this.tex[tex], color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, rotation: o.rot ?? Math.random() * 6.28 });
    const s = new THREE.Sprite(mat); s.position.copy(pos); s.scale.setScalar(size); s.renderOrder = 8; this.scene.add(s);
    const fx = { mesh: s, t: 0, dur, update: (k) => { mat.opacity = (1 - k) * (o.alpha ?? 1) * (this.settings.reduceFlash ? 0.5 : 1); s.scale.setScalar(size * (1 + k * (o.grow ?? 0.5))); } };
    this.meshFx.push(fx); return fx;
  }
  sparksAt(pos, normal, count, color = 0xffc070, speed = 7) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const d = _v[0].set(this.r() - 0.5, this.r() - 0.3, this.r() - 0.5).normalize();
      if (normal) d.addScaledVector(normal, 1.2).normalize();
      this.sparks.emit(pos, d.multiplyScalar(speed * (0.4 + this.r())), color, 0.25 + this.r() * 0.45);
    }
  }
  dust(pos, material = 'stone', count = 8, spread = 0.5, up = 1) {
    const col = (MATERIALS[material] || MATERIALS.stone).dust;
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const a = this.r() * Math.PI * 2, s = this.r();
      _v[1].set(pos.x + Math.cos(a) * spread * s, pos.y + 0.05, pos.z + Math.sin(a) * spread * s);
      _v[2].set(Math.cos(a) * (0.6 + s * 1.6), (0.3 + this.r() * 0.9) * up, Math.sin(a) * (0.6 + s * 1.6));
      this.alpha.emit(_v[1], _v[2], col, 0.35 + this.r() * 0.35, 0.7 + this.r() * 0.8, { grow: 2.2, drag: 2.2, grav: -0.15, alpha: 0.42 });
    }
  }
  splash(pos, count = 14, power = 1) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) { const a = this.r() * 6.28; _v[2].set(Math.cos(a) * 2 * power * this.r(), (2.5 + this.r() * 3) * power, Math.sin(a) * 2 * power * this.r()); this.alpha.emit(pos, _v[2], 0xd8f0ff, 0.12 + this.r() * 0.15, 0.6 + this.r() * 0.4, { grav: 9, drag: 0.5, alpha: 0.8, grow: 1 }); }
  }
  steam(pos, dir, rate = 1, color = 0xe8eef2) {
    const n = this.n(rate);
    for (let i = 0; i < n; i++) { _v[2].copy(dir).multiplyScalar(1.2 + this.r()).add(_v[3].set((this.r() - 0.5) * 0.4, 0.5 + this.r() * 0.4, (this.r() - 0.5) * 0.4)); this.alpha.emit(pos, _v[2], color, 0.12 + this.r() * 0.1, 0.8 + this.r() * 0.6, { grow: 4, drag: 1.4, grav: -0.6, alpha: 0.32 }); }
  }
  embers(pos, color, count = 6, spread = 0.3, up = 2) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) { _v[1].set(pos.x + (this.r() - 0.5) * spread, pos.y + (this.r() - 0.5) * spread, pos.z + (this.r() - 0.5) * spread); _v[2].set((this.r() - 0.5) * 1.5, this.r() * up, (this.r() - 0.5) * 1.5); this.add.emit(_v[1], _v[2], color, 0.05 + this.r() * 0.08, 0.4 + this.r() * 0.6, { drag: 1.2, grav: -0.5, bright: 2 }); }
  }
  decal(pos, size = 1.5, normal = UP) {
    const d = this.decals[this.decalI++ % this.decals.length];
    d.m.visible = true; d.m.position.copy(pos).addScaledVector(normal, 0.03); d.m.scale.setScalar(size); d.m.material.opacity = 0.85; d.t = 0;
    d.m.rotation.set(-Math.PI / 2, 0, this.r() * 6.28);
  }
  ring(pos, color, r0, r1, dur, o = {}) {
    const g = new THREE.RingGeometry(0.86, 1, 64); g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const m = new THREE.Mesh(g, mat); m.position.copy(pos); m.position.y += 0.06; m.renderOrder = 6; this.scene.add(m);
    if (o.height) { m.scale.y = 1; }
    const fx = { mesh: m, t: 0, dur, update: (k) => { const r = lerp(r0, r1, 1 - Math.pow(1 - k, 2)); m.scale.set(r, 1, r); mat.opacity = (1 - k) * (o.alpha ?? 1); } };
    this.meshFx.push(fx); return fx;
  }
  wall(pos, color, r0, r1, h, dur) { // onda vertical (altura legível: pode ser pulada)
    const g = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true); g.translate(0, 0.5, 0);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: 1 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uC; uniform float uA; varying vec2 vU; void main(){ float a = pow(1.0 - vU.y, 2.0) * uA; gl_FragColor = vec4(uC * 2.0 * a, a); }' });
    const m = new THREE.Mesh(g, mat); m.position.copy(pos); m.renderOrder = 6; this.scene.add(m);
    const fx = { mesh: m, t: 0, dur, update: (k) => { const r = lerp(r0, r1, k); m.scale.set(r, h, r); mat.uniforms.uA.value = (1 - k * k); } };
    this.meshFx.push(fx); return fx;
  }
  fireball(pos, color, size, dur = 0.5) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), mat); m.position.copy(pos); m.renderOrder = 7; this.scene.add(m);
    const fx = { mesh: m, t: 0, dur, update: (k) => { m.scale.setScalar(size * (0.3 + 0.9 * Math.sqrt(k))); mat.opacity = (1 - k) * 0.9; m.rotation.y += 0.05; } };
    this.meshFx.push(fx); return fx;
  }
  lightning(a, b, color, dur = 0.15, segs = 10, jitter = 0.4) {
    const pts = new Float32Array((segs) * 6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const m = new THREE.LineSegments(g, mat); m.frustumCulled = false; m.renderOrder = 8; this.scene.add(m);
    const regen = () => { let prev = a.clone(); for (let i = 0; i < segs; i++) { const t = (i + 1) / segs; const p = a.clone().lerp(b, t); if (i < segs - 1) p.add(_v[4].set(this.r() - 0.5, this.r() - 0.5, this.r() - 0.5).multiplyScalar(jitter * 2)); pts.set([prev.x, prev.y, prev.z, p.x, p.y, p.z], i * 6); prev = p; } g.attributes.position.needsUpdate = true; };
    regen();
    const fx = { mesh: m, t: 0, dur, update: (k) => { if (Math.random() < 0.5) regen(); mat.opacity = 1 - k; } };
    this.meshFx.push(fx); return fx;
  }
  // ---------- telegráficos ----------
  telegraph(o) {
    const shape = o.shape === 'rect' ? 1 : 0;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8,
      uniforms: { uC: { value: new THREE.Color(o.color ?? 0xff4020) }, uP: { value: 0 }, uT: { value: 0 }, uShape: { value: shape }, uIn: { value: o.inner ? o.inner / o.r : 0 } }, vertexShader: TELE_VS, fragmentShader: TELE_FS });
    let geo;
    if (shape) { geo = new THREE.PlaneGeometry(o.w, o.len); geo.translate(0, o.len / 2, 0); geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI); }
    else { geo = new THREE.PlaneGeometry(o.r * 2, o.r * 2); geo.rotateX(-Math.PI / 2); }
    const m = new THREE.Mesh(geo, mat); m.position.copy(o.pos); m.position.y = (o.pos.y || 0) + 0.07; m.renderOrder = 3;
    if (shape) m.rotation.y = o.yaw || 0;
    this.scene.add(m);
    const h = { mesh: m, mat, t: 0, dur: o.dur ?? 1, alive: true, set progress(p) { mat.uniforms.uP.value = p; }, kill: () => { h.alive = false; this.scene.remove(m); geo.dispose(); mat.dispose(); } };
    this.persist.add(h);
    return h;
  }
  // ---------- feixe (raio do núcleo) ----------
  beam(color) {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const glow = new THREE.Mesh(core.geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    core.add(glow); glow.scale.set(2.6, 2.6, 1); core.renderOrder = 8; glow.renderOrder = 8;
    core.visible = false; this.scene.add(core);
    const b = { mesh: core, set: (a, p, w) => { core.visible = true; core.position.copy(a); core.lookAt(p); const L = a.distanceTo(p); core.scale.set(w, w, L); glow.material.opacity = 0.35 + Math.random() * 0.2; }, hide: () => { core.visible = false; }, kill: () => this.scene.remove(core) };
    return b;
  }
  // ---------- projéteis ----------
  projectileSpawn(p) {
    const col = p.color ?? 0xffa030;
    const big = p.kind === 'canhao' || p.kind === 'missile' || p.kind === 'orb';
    const len = p.kind === 'fuzil' ? 1.6 : big ? 1.0 : 0.9, w = p.kind === 'canhao' ? 0.16 : p.kind === 'fuzil' ? 0.05 : 0.12;
    const g = new THREE.CylinderGeometry(w * 0.5, w, len, 8, 1, false).rotateX(Math.PI / 2).translate(0, 0, -len / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.material.color.multiplyScalar(2.5);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    halo.scale.setScalar(big ? 1.4 : 0.5); m.add(halo); m.renderOrder = 8;
    m.position.copy(p.pos); this.scene.add(m);
    this.projs.set(p, { m, col, big });
    // clarão de boca
    if (p.team === 'player' || p.kind !== 'missile') {
      this.sprite(p.pos, col, big ? 1.6 : 0.8, 0.07, 'star');
      this.light(p.pos, col, big ? 18 : 6, big ? 0.14 : 0.06, big ? 16 : 9);
      if (big) this.embers(p.pos, col, 10, 0.3, 2);
    }
  }
  projectileEnd(p, hitEntity) {
    const v = this.projs.get(p); if (!v) return;
    this.scene.remove(v.m); v.m.geometry.dispose(); v.m.material.dispose();
    this.projs.delete(p);
    if (!p.splash) { this.sprite(p.pos, v.col, 0.7, 0.08, 'star'); this.sparksAt(p.pos, p.dir.clone().negate(), hitEntity ? 10 : 6, v.col, 5); }
  }
  haze(pos, r, k, dur) { if (this.hazes.length > 12) this.hazes.shift(); this.hazes.push({ pos: pos.clone(), r, k0: k, k, t: 0, dur }); }
  explosion(pos, radius, color = 0xff8a30) {
    const k = clamp(radius / 3, 0.4, 3);
    this.haze(pos, radius * 1.6, 0.9, 0.7);
    this.fireball(pos, color, radius * 0.75, 0.45);
    this.fireball(pos, 0xffffff, radius * 0.35, 0.18);
    this.sprite(pos, color, radius * 2.2, 0.25, 'glow', { grow: 0.6 });
    this.light(pos, color, 28 * k, 0.3, radius * 6);
    this.ring(new V3(pos.x, Math.max(0.02, pos.y - radius * 0.5 > 0.3 ? pos.y : 0.02), pos.z), color, radius * 0.3, radius * 1.5, 0.45);
    this.sparksAt(pos, UP, 26 * k, 0xffd080, 11);
    this.embers(pos, color, 18 * k, radius * 0.5, 4);
    for (let i = 0; i < this.n(14 * k); i++) { const a = this.r() * 6.28; _v[2].set(Math.cos(a) * 3 * this.r(), 1 + this.r() * 3, Math.sin(a) * 3 * this.r()); this.alpha.emit(pos, _v[2], 0x3a3631, 0.7 + this.r() * 0.8, 1.6 + this.r() * 1.2, { grow: 3, drag: 1.6, grav: -0.4, alpha: 0.55 }); }
    if (pos.y < radius) this.decal(new V3(pos.x, 0.02, pos.z), radius * 1.4);
  }
  // ---------- rastros persistentes ----------
  trail(key, color) { if (!this.trails.has(key)) { const r = new Ribbon(color); this.scene.add(r.mesh); this.trails.set(key, r); } return this.trails.get(key); }

  update(dt, camera) {
    this.time += dt;
    this.add.mat.uniforms.uScale.value = this.alpha.mat.uniforms.uScale.value = (window.innerHeight * (camera ? 1 / Math.tan(camera.fov * Math.PI / 360) : 1)) * 0.5;
    this.add.update(dt); this.alpha.update(dt); this.sparks.update(dt);
    for (let i = this.hazes.length - 1; i >= 0; i--) { const h = this.hazes[i]; h.t += dt; const u = h.t / h.dur; if (u >= 1) { this.hazes.splice(i, 1); continue; } h.k = h.k0 * (1 - u) * (1 - u); h.pos.y += dt * 0.8; }
    for (const s of this.lights) { s.t += dt; s.l.intensity = s.t < s.dur ? s.I * (1 - s.t / s.dur) : 0; }
    for (let i = this.meshFx.length - 1; i >= 0; i--) {
      const f = this.meshFx[i]; f.t += dt; const k = clamp(f.t / f.dur, 0, 1);
      f.update(k, dt);
      if (k >= 1) { this.scene.remove(f.mesh); if (f.mesh.geometry && f.mesh.geometry !== this._shared) f.mesh.geometry.dispose?.(); f.mesh.material.dispose?.(); this.meshFx.splice(i, 1); }
    }
    for (const d of this.decals) if (d.m.visible) { d.t += dt; if (d.t > 18) { d.m.material.opacity -= dt * 0.3; if (d.m.material.opacity <= 0) d.m.visible = false; } }
    for (const [p, v] of this.projs) {
      v.m.position.copy(p.pos); _v[5].copy(p.pos).add(p.vel); v.m.lookAt(_v[5]);
      if (v.big && Math.random() < 0.6 * this.pq) this.add.emit(p.pos, _v[6].set(0, 0.3, 0), v.col, 0.25, 0.3, { grow: 1, bright: 1.5 });
      if (p.kind === 'missile' && Math.random() < 0.8 * this.pq) this.alpha.emit(p.pos, _v[6].set(0, 0.4, 0), 0x7a7570, 0.35, 0.9, { grow: 3, drag: 1, alpha: 0.5 });
    }
    for (const h of this.persist) { if (!h.alive) { this.persist.delete(h); continue; } h.mat.uniforms.uT.value = this.time; }
    for (const [, r] of this.trails) r.update(this.time);
  }
}
