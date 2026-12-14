// Efeitos visuais das habilidades (guias V5.1, seção 07). Tudo em pool e reciclado por TTL:
// partículas (chama, brilho, faísca, poeira, detrito, fio de energia, onda), fitas que seguem os ossos
// (arcos reais, não saem de ponto fixo), anéis e avisos de área no piso, decals de pegadas e fissuras,
// colunas, cones, cúpulas, feixes com hélices, luzes curtas e tremor de câmera.
//  Cavalo Demônio: chamas em fitas/quads com ruído animado — núcleo #B4F7FF, corpo #38E5FF, borda #2473BF,
//                  sombra #101C40. Sobem em repouso, inclinam contra o avanço.
//  Besta: energia branca (#FFFFFF) com fluxo vermelho #FF1737, borda carmesim #880D20 e transição rosa
//         #FFC4CA. Sem fogo, sem raio, sem magma: núcleo, fitas, anéis, poeira e fissuras.
//  Tigre Branco: metal celestial — branco perolado #F5F5F0, prata #C6D0DF, ouro #D7B650, clarão #FFF8D6,
//         grafismo #242733. Crescentes finos de corte, lâminas facetadas de solo, frentes de onda curvas,
//         selos e constelações (pontos e linhas só visuais). Sem fogo, sem raio, sem esfera genérica.
// Nenhum efeito decide dano: só desenha eventos que a animação ou a simulação já resolveram.
import * as THREE from 'three';

export const PALETTES = {
  cavalo: { core: 0xb4f7ff, body: 0x38e5ff, edge: 0x2473bf, shadow: 0x101c40, flash: 0xe8fdff, dust: 0x5d6680, fire: true },
  besta: { core: 0xffffff, body: 0xff1737, edge: 0x880d20, shadow: 0x1c0409, flash: 0xffc4ca, dust: 0x80736c, fire: false },
  tigre: { core: 0xf5f5f0, body: 0xc6d0df, edge: 0xd7b650, shadow: 0x242733, flash: 0xfff8d6, dust: 0x8a8578, fire: false, gain: 0.55 }, // gain: as cores claras somam luz; reduz para não estourar sobre o corpo branco
};
const PAL = {};
/** paleta em cores lineares (THREE.Color), por personagem */
export function palette(ch) {
  const src = PALETTES[ch] || PALETTES.cavalo, g = src.gain ?? 1, lit = new Set(['core', 'body', 'edge', 'flash']);
  return (PAL[ch] ||= Object.fromEntries(Object.entries(src).map(([k, v]) => [k, typeof v === 'number' && k !== 'gain' ? new THREE.Color(v).multiplyScalar(lit.has(k) ? g : 1) : v])));
}
/** escala visual de cada forma (efeitos acompanham o volume do corpo) */
export const FX_SCALE = { humano: 1, hibrido: 1.1, fera: 1.25, besta_humano: 1, besta_hibrido: 1.15, besta_fera: 1.45, tigre_humano: 1, tigre_hibrido: 1.1, tigre_fera: 1.3 };

const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
vec3 ramp(vec3 e, vec3 b, vec3 c, float h){ vec3 col = mix(e, b, smoothstep(0.0, 0.5, h)); return mix(col, c, smoothstep(0.5, 1.0, h)); }
`;
const ADD = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation };
const rnd = (a, b) => a + Math.random() * (b - a);
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// =============================================================================================
// partículas: quads instanciados, simulação na CPU (vida, arrasto, gravidade/empuxo, turbulência, quique)
const PV = `
attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iEdge; attribute vec3 iBody; attribute vec3 iCore; attribute vec4 iMisc; attribute vec2 iLife;
varying vec2 vUv; varying vec4 vEdge; varying vec3 vBody; varying vec3 vCore; varying vec3 vK;
void main() {
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float size = iMisc.x; vec2 c = position.xy;
  if (iLife.y > 0.0) { // alonga na direção da velocidade projetada
    vec2 d = (modelViewMatrix * vec4(iVel, 0.0)).xy; float L = length(d);
    vec2 ay = L > 1e-4 ? d / L : vec2(0.0, 1.0); vec2 ax = vec2(ay.y, -ay.x);
    mv.xy += ax * (c.x * size) + ay * (c.y * size * (1.0 + L * iLife.y));
  } else {
    float cs = cos(iMisc.y), sn = sin(iMisc.y);
    mv.xy += vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) * size;
  }
  gl_Position = projectionMatrix * mv;
  vUv = c + 0.5; vEdge = iEdge; vBody = iBody; vCore = iCore; vK = vec3(iMisc.z, iMisc.w, iLife.x);
}`;
const PF = `
uniform float uTime, uBright;
varying vec2 vUv; varying vec4 vEdge; varying vec3 vBody; varying vec3 vCore; varying vec3 vK;
${NOISE}
void main() {
  vec2 uv = vUv; vec2 q = uv * 2.0 - 1.0; float r = length(q);
  float kind = vK.x, seed = vK.y, life = vK.z, a = 0.0, heat = 0.0;
  if (kind < 0.5) { // brilho
    a = exp(-r * r * 5.0) * smoothstep(1.0, 0.75, r); heat = exp(-r * r * 14.0);
  } else if (kind < 1.5) { // língua de chama: base embaixo, ponta em cima
    float y = uv.y;
    float n = fbm(vec2(q.x * 1.7 + seed * 13.0, y * 2.4 - uTime * 3.4 - seed * 5.0));
    float w = mix(0.62, 0.05, pow(y, 0.85));
    float dx = abs(q.x + (n - 0.5) * 0.75 * y);
    float m = smoothstep(w, w * 0.2, dx) * smoothstep(0.0, 0.2, y) * smoothstep(1.0, 0.4 + 0.3 * n, y + 0.2 * (1.0 - n));
    a = m; heat = m * smoothstep(w * 0.85, 0.0, dx) * (1.0 - y * 0.65) * (1.2 - life * 0.7);
  } else if (kind < 2.5) { // faísca / estria
    a = smoothstep(1.0, 0.0, abs(q.x)) * smoothstep(1.0, 0.25, abs(q.y)); a *= a; heat = a;
  } else if (kind < 3.5) { // poeira
    float n = fbm(q * 1.6 + seed * 7.0 + uTime * 0.2);
    a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.7); heat = 0.0;
  } else if (kind < 4.5) { // detrito: polígono irregular com borda quente
    float ang = atan(q.y, q.x);
    float rr = 0.62 + 0.2 * sin(ang * 3.0 + seed * 20.0) + 0.12 * sin(ang * 5.0 + seed * 9.0);
    a = smoothstep(rr, rr - 0.1, r); heat = smoothstep(rr - 0.22, rr - 0.04, r) * a * 0.8;
  } else if (kind < 5.5) { // fio de energia: traço liso e curvo (sem zigue-zague elétrico)
    float x = abs(q.x + sin(q.y * 1.6 + seed * 6.28) * 0.18);
    a = smoothstep(0.55, 0.0, x) * smoothstep(1.0, 0.15, abs(q.y)); heat = smoothstep(0.25, 0.0, x) * a;
  } else { // onda (anel pequeno)
    a = smoothstep(0.16, 0.0, abs(r - 0.78)) + exp(-r * r * 6.0) * 0.15; heat = a * 0.6;
  }
  vec3 col = ramp(vEdge.rgb, vBody, vCore, heat);
  float al = a * vEdge.a;
  if (al < 0.002) discard;
#ifdef ADDITIVE
  gl_FragColor = vec4(col * al * uBright, 1.0);
#else
  gl_FragColor = vec4(col, clamp(al, 0.0, 1.0));
#endif
}`;
export const PK = { glow: 0, flame: 1, spark: 2, dust: 3, rock: 4, wisp: 5, wave: 6 };

class ParticleLayer {
  constructor(max, additive) {
    this.max = max; this.n = 0;
    this.P = new Float32Array(max * 3); this.V = new Float32Array(max * 3);
    this.L = new Float32Array(max * 4); // idade, ttl, semente, alfa
    this.S = new Float32Array(max * 4); // tamanho inicial, final, rotação, giro
    this.M = new Float32Array(max * 5); // tipo, arrasto, gravidade, alongamento, turbulência
    this.F = new Uint8Array(max); // 1 quica no piso, 2 mantém o brilho até o fim
    this.C = new Float32Array(max * 9);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const ia = (name, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.a = { pos: ia('iPos', 3), vel: ia('iVel', 3), edge: ia('iEdge', 4), body: ia('iBody', 3), core: ia('iCore', 3), misc: ia('iMisc', 4), life: ia('iLife', 2) };
    g.instanceCount = 0; this.geo = g;
    this.mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uBright: { value: 1 } }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, defines: additive ? { ADDITIVE: 1 } : {}, ...(additive ? ADD : { blending: THREE.NormalBlending }) });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 8 : 6; this.mesh.visible = false;
  }
  /** o: { p, v?, ttl, s, s1?, a?, k?, edge, body?, core?, drag?, g?, st?, turb?, rot?, rv?, floor?, hold? } */
  spawn(o) {
    if (this.n >= this.max) return -1;
    const i = this.n++, P = this.P, V = this.V;
    P[i * 3] = o.p.x; P[i * 3 + 1] = o.p.y; P[i * 3 + 2] = o.p.z;
    V[i * 3] = o.v ? o.v.x : 0; V[i * 3 + 1] = o.v ? o.v.y : 0; V[i * 3 + 2] = o.v ? o.v.z : 0;
    this.L.set([0, Math.max(0.016, o.ttl), Math.random(), o.a ?? 1], i * 4);
    this.S.set([o.s, o.s1 ?? o.s, o.rot === true ? Math.random() * 6.28 : o.rot || 0, o.rv || 0], i * 4);
    this.M.set([o.k ?? 0, o.drag || 0, o.g || 0, o.st || 0, o.turb || 0], i * 5);
    this.F[i] = (o.floor ? 1 : 0) | (o.hold ? 2 : 0);
    const e = o.edge, b = o.body || e, c = o.core || b;
    this.C.set([e.r, e.g, e.b, b.r, b.g, b.b, c.r, c.g, c.b], i * 9);
    return i;
  }
  copy(d, s) {
    this.P.copyWithin(d * 3, s * 3, s * 3 + 3); this.V.copyWithin(d * 3, s * 3, s * 3 + 3);
    this.L.copyWithin(d * 4, s * 4, s * 4 + 4); this.S.copyWithin(d * 4, s * 4, s * 4 + 4);
    this.M.copyWithin(d * 5, s * 5, s * 5 + 5); this.C.copyWithin(d * 9, s * 9, s * 9 + 9); this.F[d] = this.F[s];
  }
  clear() { this.n = 0; this.geo.instanceCount = 0; this.mesh.visible = false; }
  update(dt, time, bright) {
    const { P, V, L, S, M, F, C, a } = this;
    const ap = a.pos.array, av = a.vel.array, ae = a.edge.array, ab = a.body.array, ac = a.core.array, am = a.misc.array, al = a.life.array;
    let i = 0;
    while (i < this.n) {
      const age = (L[i * 4] += dt), ttl = L[i * 4 + 1];
      if (age >= ttl) { this.n--; if (i !== this.n) this.copy(i, this.n); continue; }
      const i3 = i * 3, i5 = i * 5;
      if (dt > 0) {
        const dr = Math.exp(-M[i5 + 1] * dt);
        V[i3] *= dr; V[i3 + 1] = V[i3 + 1] * dr - M[i5 + 2] * dt; V[i3 + 2] *= dr;
        const tb = M[i5 + 4];
        if (tb) { const sd = L[i * 4 + 2] * 40; V[i3] += Math.sin(time * 5.3 + sd) * tb * dt; V[i3 + 2] += Math.cos(time * 4.1 + sd * 1.3) * tb * dt; V[i3 + 1] += Math.sin(time * 3.7 + sd * 0.7) * tb * 0.3 * dt; }
        P[i3] += V[i3] * dt; P[i3 + 1] += V[i3 + 1] * dt; P[i3 + 2] += V[i3 + 2] * dt;
        if (F[i] & 1) { const r = S[i * 4] * 0.35; if (P[i3 + 1] < r) { P[i3 + 1] = r; V[i3 + 1] = Math.abs(V[i3 + 1]) * 0.3; V[i3] *= 0.6; V[i3 + 2] *= 0.6; S[i * 4 + 3] *= 0.6; } }
        S[i * 4 + 2] += S[i * 4 + 3] * dt;
      }
      const u = age / ttl;
      const fin = Math.min(1, u / 0.1), fout = F[i] & 2 ? (u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25) : (1 - u) * (1 - u * 0.5);
      const size = S[i * 4] + (S[i * 4 + 1] - S[i * 4]) * (1 - (1 - u) * (1 - u));
      ap[i3] = P[i3]; ap[i3 + 1] = P[i3 + 1]; ap[i3 + 2] = P[i3 + 2];
      av[i3] = V[i3]; av[i3 + 1] = V[i3 + 1]; av[i3 + 2] = V[i3 + 2];
      const i9 = i * 9;
      ae[i * 4] = C[i9]; ae[i * 4 + 1] = C[i9 + 1]; ae[i * 4 + 2] = C[i9 + 2]; ae[i * 4 + 3] = L[i * 4 + 3] * fin * fout;
      ab[i3] = C[i9 + 3]; ab[i3 + 1] = C[i9 + 4]; ab[i3 + 2] = C[i9 + 5];
      ac[i3] = C[i9 + 6]; ac[i3 + 1] = C[i9 + 7]; ac[i3 + 2] = C[i9 + 8];
      am[i * 4] = size; am[i * 4 + 1] = S[i * 4 + 2]; am[i * 4 + 2] = M[i5]; am[i * 4 + 3] = L[i * 4 + 2];
      al[i * 2] = u; al[i * 2 + 1] = M[i5 + 3];
      i++;
    }
    for (const k in a) a[k].needsUpdate = true;
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    this.mat.uniforms.uTime.value = time; this.mat.uniforms.uBright.value = bright;
  }
}

// =============================================================================================
// fitas: tira voltada para a câmera, largura decrescente, idade por ponto (TTL 0,12–0,30 s)
const RV = `attribute vec2 aUv; varying vec2 vUv; void main(){ vUv = aUv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RF = `
uniform float uTime, uFire, uA, uSeed, uBright; uniform vec3 uEdge, uBody, uCore; varying vec2 vUv;
${NOISE}
void main(){
  float al = vUv.x, ac = abs(vUv.y);
  float n = fbm(vec2(al * 5.0 - uTime * 5.0 + uSeed * 9.0, vUv.y * 1.6 + uTime * 0.8));
  float cut = mix(1.0, 0.5 + 0.55 * n, uFire);
  float m = smoothstep(cut, cut * 0.5, ac);
  float heat = smoothstep(0.75, 0.0, ac) * (1.0 - al * 0.85);
  vec3 col = ramp(uEdge, uBody, uCore, heat);
  float a = m * pow(1.0 - al, 1.1) * uA * mix(1.0, 0.7 + 0.6 * n, uFire);
  gl_FragColor = vec4(col * a * uBright, 1.0);
}`;
class Ribbon {
  constructor(max = 56) {
    this.max = max; this.pts = []; this.busy = false;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(max * 4), 2).setUsage(THREE.DynamicDrawUsage);
    const idx = []; for (let i = 0; i < max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx); g.setAttribute('position', this.pos); g.setAttribute('aUv', this.uv); this.geo = g;
    this.mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uFire: { value: 1 }, uA: { value: 1 }, uSeed: { value: 0 }, uBright: { value: 1 }, uEdge: { value: new THREE.Color() }, uBody: { value: new THREE.Color() }, uCore: { value: new THREE.Color() } }, vertexShader: RV, fragmentShader: RF, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...ADD });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 9;
    this.side = new THREE.Vector3(1, 0, 0);
  }
  start({ owner, pal, w, ttl, a = 1, fire, until, sample }) {
    Object.assign(this, { owner, w, ttl, until, sample, busy: true, emit: true }); this.pts.length = 0;
    const u = this.mat.uniforms; u.uEdge.value.copy(pal.edge); u.uBody.value.copy(pal.body); u.uCore.value.copy(pal.core); u.uFire.value = fire ? 1 : 0; u.uA.value = a; u.uSeed.value = Math.random();
  }
  push(p, t) {
    const P = this.pts, n = P.length;
    if (n && P[n - 1].p.distanceToSquared(p) < 1e-5) { P[n - 1].t = t; return; }
    if (n >= 2) { // subdivide arcos rápidos (Catmull-Rom com o ponto anterior)
      const a = P[n - 2].p, b = P[n - 1].p, d = b.distanceTo(p), k = Math.min(6, Math.floor(d / 0.07));
      for (let j = 1; j <= k; j++) {
        const s = j / (k + 1), s2 = s * s, s3 = s2 * s, c = _v1.copy(p).sub(b).add(p); // extrapola o próximo
        const q = new THREE.Vector3(
          0.5 * (2 * b.x + (-a.x + p.x) * s + (2 * a.x - 5 * b.x + 4 * p.x - c.x) * s2 + (-a.x + 3 * b.x - 3 * p.x + c.x) * s3),
          0.5 * (2 * b.y + (-a.y + p.y) * s + (2 * a.y - 5 * b.y + 4 * p.y - c.y) * s2 + (-a.y + 3 * b.y - 3 * p.y + c.y) * s3),
          0.5 * (2 * b.z + (-a.z + p.z) * s + (2 * a.z - 5 * b.z + 4 * p.z - c.z) * s2 + (-a.z + 3 * b.z - 3 * p.z + c.z) * s3));
        P.push({ p: q, t: P[n - 1].t + (t - P[n - 1].t) * s });
      }
    }
    P.push({ p: p.clone(), t });
    while (P.length > this.max) P.shift();
  }
  update(now, cam, time, bright) {
    if (!this.busy) return;
    if (this.emit && now <= this.until) { const p = this.sample(_v2); if (p) this.push(p, now); } else this.emit = false;
    const P = this.pts;
    while (P.length && now - P[0].t > this.ttl) P.shift();
    if (!this.emit && P.length < 2) { this.busy = false; this.mesh.visible = false; P.length = 0; return; }
    const n = P.length; this.mesh.visible = n >= 2;
    if (n < 2) return;
    const pa = this.pos.array, ua = this.uv.array;
    for (let k = 0; k < n; k++) { // k = 0 é a cabeça (ponto mais novo)
      const i = n - 1 - k, p = P[i].p;
      const prev = P[Math.min(n - 1, i + 1)].p, next = P[Math.max(0, i - 1)].p;
      const tan = _v1.copy(prev).sub(next), view = _v3.copy(cam).sub(p);
      const s = tan.cross(view); if (s.lengthSq() > 1e-10) this.side.copy(s.normalize());
      const age = Math.min(1, Math.max(0, (now - P[i].t) / this.ttl));
      const head = Math.min(1, 0.35 + k * 0.33);
      const w = this.w * 0.5 * Math.sqrt(1 - age) * head;
      pa[k * 6] = p.x + this.side.x * w; pa[k * 6 + 1] = p.y + this.side.y * w; pa[k * 6 + 2] = p.z + this.side.z * w;
      pa[k * 6 + 3] = p.x - this.side.x * w; pa[k * 6 + 4] = p.y - this.side.y * w; pa[k * 6 + 5] = p.z - this.side.z * w;
      ua[k * 4] = age; ua[k * 4 + 1] = 1; ua[k * 4 + 2] = age; ua[k * 4 + 3] = -1;
    }
    this.geo.setDrawRange(0, (n - 1) * 6);
    this.pos.needsUpdate = true; this.uv.needsUpdate = true;
    this.mat.uniforms.uTime.value = time; this.mat.uniforms.uBright.value = bright;
  }
  stop() { this.emit = false; }
  kill() { this.busy = false; this.emit = false; this.pts.length = 0; this.mesh.visible = false; }
}

// =============================================================================================
// malhas de efeito (um shader com modos): anel, aviso, clarão, decal, parede de onda, coluna, cúpula,
// cone, núcleo e hélices de feixe
const MV = `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`;
const MF = `
uniform float uMode, uProg, uA, uTime, uSeed, uThick, uFire, uGlow, uBright; uniform vec3 uEdge, uBody, uCore, uDark; uniform sampler2D uMap; uniform vec4 uRect;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
${NOISE}
void main(){
  float p = clamp(uProg, 0.0, 1.0); vec2 uv = vUv; float a = 0.0, heat = 0.0;
  int m = int(uMode + 0.5);
  if (m == 3) { // decal: R = linhas incandescentes, G = marca escura
    vec4 t = texture2D(uMap, uRect.xy + uv * uRect.zw);
    float fade = 1.0 - smoothstep(0.55, 1.0, p);
    float emis = uGlow * (1.0 - smoothstep(0.0, 0.8, p));
    vec3 hot = ramp(uEdge, uBody, uCore, t.r * t.r * (0.3 + 0.55 * emis)) * (0.4 + 2.4 * emis);
    vec3 col = mix(uDark, hot, clamp(t.r * (0.25 + emis * 1.5), 0.0, 1.0));
    a = max(t.g * 0.8, t.r * (0.5 + emis)) * fade * uA;
    if (a < 0.003) discard;
    gl_FragColor = vec4(col * mix(1.0, uBright, step(0.01, emis)), clamp(a, 0.0, 1.0)); return;
  }
  if (m == 0) { // anel expandindo no piso
    vec2 q = uv * 2.0 - 1.0; float d = length(q);
    float rr = (1.0 - pow(1.0 - p, 2.6)) * 0.96, th = uThick * (1.0 - 0.45 * p);
    float band = smoothstep(th, 0.0, abs(d - rr));
    float n = mix(1.0, 0.45 + 1.0 * fbm(vec2(atan(q.y, q.x) * 2.5 + uSeed * 10.0, d * 5.0 - uTime * 3.0)), uFire);
    a = (band * n + smoothstep(rr, 0.0, d) * 0.16 * (1.0 - p)) * pow(1.0 - p, 1.3) * smoothstep(1.0, 0.94, d);
    heat = band * (1.0 - p * 0.6);
  } else if (m == 1) { // aviso de área: borda pulsante e listras correndo
    float e = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    float st = smoothstep(0.4, 1.0, sin((uv.y * 6.0 + uv.x * 1.5) * 6.2832 / 1.5 + uTime * 9.0)) * 0.14;
    a = (smoothstep(0.07, 0.0, e) * 0.75 + st + 0.07) * smoothstep(0.0, 0.3, p) * (0.8 + 0.2 * sin(uTime * 28.0));
    heat = smoothstep(0.07, 0.0, e) * 0.55;
  } else if (m == 2) { // clarão no piso
    vec2 q = uv * 2.0 - 1.0; float d = length(q);
    a = exp(-d * d * 4.5) * pow(1.0 - p, 2.0); heat = a;
  } else if (m == 4) { // parede de onda (cilindro aberto)
    float n = fbm(vec2(uv.x * 24.0 + uSeed * 7.0, uv.y * 3.0 - uTime * 2.5));
    a = pow(1.0 - uv.y, 1.7) * pow(1.0 - p, 1.5) * (0.45 + 0.75 * n) * smoothstep(0.0, 0.05, p);
    heat = a * (1.0 - uv.y);
  } else if (m == 5) { // coluna vertical
    float n = fbm(vec2(uv.x * 6.0 + uSeed * 5.0, uv.y * 3.0 - uTime * 4.5));
    float f = 0.3 + 0.7 * pow(1.0 - abs(dot(vN, vV)), 1.4); // borda mais forte: o personagem continua visível dentro
    a = f * smoothstep(1.0, 0.4 + 0.45 * n, uv.y) * smoothstep(0.0, 0.06, uv.y) * mix(1.0, 0.5 + 0.9 * n, uFire) * (1.0 - smoothstep(0.55, 1.0, p)) * smoothstep(0.0, 0.06, p);
    heat = f * (1.0 - uv.y * 0.55);
  } else if (m == 6) { // cúpula / casca
    float fr = 1.0 - abs(dot(vN, vV));
    a = (pow(fr, 2.4) * 1.3 + 0.07) * pow(1.0 - p, 1.4); heat = pow(fr, 4.0) + 0.15 * (1.0 - p);
  } else if (m == 7) { // cone de impacto/velocidade (ponta na origem)
    float fr = 1.0 - abs(dot(vN, vV));
    float s = fbm(vec2(uv.x * 14.0 + uSeed * 4.0, uv.y * 2.0 + uTime * 7.0));
    a = (0.2 + fr) * (0.45 + 0.85 * s) * smoothstep(0.0, 0.35, 1.0 - uv.y) * smoothstep(1.0, 0.75, 1.0 - uv.y + 0.2) * pow(1.0 - p, 1.2) * smoothstep(0.0, 0.08, p);
    heat = fr * s;
  } else if (m == 8) { // núcleo do feixe
    float f = pow(abs(dot(vN, vV)), 1.4);
    float n = fbm(vec2(uv.x * 4.0, uv.y * 30.0 - uTime * 26.0));
    a = f * (0.7 + 0.6 * n) * smoothstep(0.0, 0.015, uv.y) * smoothstep(1.0, 0.88, uv.y);
    heat = f;
  } else if (m == 10) { // crescente de corte: lâmina fina facetada, borda emissiva estreita; corre da ponta esquerda à direita e afina ao dissipar
    vec2 q = uv * 2.0 - 1.0;
    float rA = 0.95, rB = 0.96 + 0.05 * p, d1 = length(q - vec2(0.0, -0.35)), d2 = length(q - vec2(0.0, -0.43));
    float body = smoothstep(rA + 0.006, rA - 0.012, d1) * smoothstep(rB - 0.006, rB + 0.012, d2);
    float s = 1.0 - atan(q.y + 0.35, q.x) / 3.14159, head = clamp(p * 4.5, 0.0, 1.05);
    float reveal = smoothstep(head + 0.02, head - 0.08, s) * (0.35 + 0.65 * smoothstep(head - 0.8, head, s));
    float fac = 0.86 + 0.14 * sin(s * 37.7), edge = smoothstep(0.03, 0.0, rA - d1);
    a = body * reveal * fac * pow(1.0 - p, 0.9) + edge * body * 0.6 * reveal;
    heat = clamp(0.45 + 0.55 * edge - 0.35 * smoothstep(0.02, 0.0, d2 - rB), 0.0, 1.0);
  } else if (m == 11) { // selo dourado de 6 pontas: anéis, seis marcas radiais e losango central girando devagar
    vec2 q = uv * 2.0 - 1.0; float d = length(q);
    float ap = smoothstep(0.0, 0.15, p), r0 = 0.8 * (0.82 + 0.18 * ap), an = atan(q.y, q.x) + uTime * 0.7 + uSeed * 6.28;
    float r1 = smoothstep(0.035, 0.0, abs(d - r0)), r2 = smoothstep(0.02, 0.0, abs(d - r0 * 0.74));
    float k = fract(an * 6.0 / 6.2832), mk = smoothstep(0.08, 0.0, abs(k - 0.5) - 0.02) * step(r0 * 0.77, d) * step(d, r0 * 0.97);
    float dia = smoothstep(0.03, 0.0, abs(abs(q.x) + abs(q.y) - 0.3 * ap));
    a = (r1 + r2 * 0.8 + mk * 0.8 + dia * 0.9 + exp(-d * d * 9.0) * 0.12) * ap * (1.0 - smoothstep(0.62, 1.0, p));
    heat = dia * 0.9 + r1 * 0.2;
  } else if (m == 12) { // frente de onda espiritual: arco curvo, núcleo prata, borda ouro, faixa translúcida
    float sx = abs(uv.x * 2.0 - 1.0), n = fbm(vec2(uv.x * 9.0 + uSeed * 5.0, uv.y * 2.5 - uTime * 2.2));
    float side = smoothstep(1.0, 0.72, sx), top = smoothstep(1.0, 0.7 + 0.14 * n, uv.y) * smoothstep(0.0, 0.06, uv.y);
    float band = 0.5 + 0.5 * sin(uv.y * 16.0 - uTime * 7.0 + n * 4.0);
    float rim = max(smoothstep(0.55, 0.95, sx), smoothstep(0.62, 0.95, uv.y));
    float fr = 0.4 + 0.6 * (1.0 - abs(dot(vN, vV)));
    float streak = smoothstep(0.45, 0.95, n) * (0.6 + 0.4 * band); // estrias de pressão em vez de um cartão cheio
    float lead = smoothstep(0.84, 0.98, uv.y) * (1.0 - smoothstep(0.98, 1.0, uv.y)); // crista luminosa
    a = side * top * (fr * (0.05 + 0.85 * streak) + lead * 0.9) * smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.72, 1.0, p));
    heat = clamp(0.75 - rim * 0.7 + lead * 0.3 + (1.0 - sx) * 0.15, 0.0, 1.0);
  } else if (m == 13) { // linha fina luminosa (constelação): desenha de A para B até uProg
    float d = abs(uv.y * 2.0 - 1.0);
    a = exp(-d * d * 12.0) * smoothstep(p + 0.003, p - 0.03, uv.x); heat = exp(-d * d * 40.0) * 0.85;
  } else if (m == 14) { // estrela: núcleo e quatro raios finos
    vec2 q = uv * 2.0 - 1.0; float d = length(q);
    float rays = exp(-abs(q.x) * 30.0) * exp(-abs(q.y) * 3.2) + exp(-abs(q.y) * 30.0) * exp(-abs(q.x) * 3.2), core = exp(-d * d * 40.0);
    a = core * 1.6 + rays * 0.75 + exp(-d * d * 7.0) * 0.3; heat = clamp(core + rays * 0.35, 0.0, 1.0);
  } else { // hélices do feixe
    float s = sin((uv.x * 2.0 + uv.y * uThick - uTime * 3.5) * 6.2832);
    float s2 = sin((uv.x * 2.0 - uv.y * uThick * 0.7 - uTime * 2.2 + 0.5) * 6.2832);
    float h = max(smoothstep(0.8, 1.0, s), smoothstep(0.9, 1.0, s2) * 0.55);
    a = h * smoothstep(0.0, 0.03, uv.y) * smoothstep(1.0, 0.85, uv.y); heat = h * 0.45;
  }
  vec3 col = ramp(uEdge, uBody, uCore, heat);
  a *= uA;
  if (a < 0.002) discard;
  gl_FragColor = vec4(col * a * uBright, 1.0);
}`;
export const MM = { ring: 0, warn: 1, flash: 2, decal: 3, wall: 4, column: 5, dome: 6, cone: 7, beamCore: 8, beamHelix: 9, crescent: 10, seal: 11, front: 12, line: 13, star: 14 };

/** atlas de decals 4×2 (256 px): 0–3 fissuras ramificadas, 4 casco, 5 pata com garras, 6 bota, 7 marca queimada */
function makeAtlas() {
  if (typeof document === 'undefined') return null;
  const S = 256, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2;
  const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const both = (draw, halo = 4, blur = 3) => { // marca escura (G, desfocada) + linha incandescente (R)
    g.save(); g.globalCompositeOperation = 'lighter'; g.filter = `blur(${blur}px)`; g.strokeStyle = g.fillStyle = 'rgb(0,255,0)'; draw(halo); g.restore();
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = g.fillStyle = 'rgb(255,0,0)'; draw(1); g.restore();
  };
  for (let c = 0; c < 4; c++) { // fissuras
    const cx = c * S + S / 2, cy = S / 2, segs = [];
    const grow = (x, y, ang, len, w, depth) => {
      let px = x, py = y;
      const n = 5 + Math.floor(R() * 4);
      for (let i = 0; i < n && len > 4; i++) {
        ang += (R() - 0.5) * 0.9; const l = len * (0.6 + R() * 0.5);
        const nx = px + Math.cos(ang) * l, ny = py + Math.sin(ang) * l;
        if (Math.hypot(nx - cx, ny - cy) > S * 0.47) break;
        segs.push([px, py, nx, ny, w]); px = nx; py = ny; w *= 0.84;
        if (depth < 2 && R() < 0.3) grow(px, py, ang + (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.6), len * 0.7, w * 0.8, depth + 1);
      }
    };
    const arms = 5 + Math.floor(R() * 3);
    for (let i = 0; i < arms; i++) grow(cx + (R() - 0.5) * 8, cy + (R() - 0.5) * 8, (i / arms) * Math.PI * 2 + R() * 0.6, 17, 4.5, 0);
    both((k) => { g.lineCap = 'round'; for (const [x0, y0, x1, y1, w] of segs) { g.lineWidth = w * k; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } }, 3.2, 3);
    g.save(); g.globalCompositeOperation = 'lighter'; const rg = g.createRadialGradient(cx, cy, 0, cx, cy, 34); rg.addColorStop(0, 'rgba(110,255,0,1)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(cx - 40, cy - 40, 80, 80); g.restore();
  }
  const cell = (i) => [(i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2];
  { // casco (ferradura demoníaca, ponta para cima)
    const [x, y] = cell(4);
    both((k) => { g.lineWidth = 9 * k; g.beginPath(); g.ellipse(x, y, 62, 74, 0, Math.PI * 0.72, Math.PI * 2.28); g.stroke(); if (k > 1) { g.beginPath(); g.ellipse(x, y, 60, 72, 0, 0, Math.PI * 2); g.fill(); } }, 2.2, 5);
    both((k) => { g.lineWidth = 5 * k; g.beginPath(); g.moveTo(x, y - 40); g.lineTo(x, y + 20); g.stroke(); }, 1.6, 3);
  }
  { // pata com garras
    const [x, y] = cell(5);
    both((k) => {
      if (k > 1) { g.beginPath(); g.ellipse(x, y + 32, 46, 38, 0, 0, Math.PI * 2); g.fill(); for (let i = 0; i < 4; i++) { const a = -2.4 + i * 0.53; g.beginPath(); g.ellipse(x + Math.cos(a) * 66, y + 22 + Math.sin(a) * 74, 16, 20, a + Math.PI / 2, 0, Math.PI * 2); g.fill(); } }
      g.lineWidth = 6 * k; g.lineCap = 'round';
      for (let i = 0; i < 4; i++) { const a = -2.4 + i * 0.53, bx = x + Math.cos(a) * 80, by = y + 22 + Math.sin(a) * 92; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a) * 26, by + Math.sin(a) * 26); g.stroke(); }
    }, 2.4, 4);
  }
  { // bota (planta + calcanhar, frisos incandescentes)
    const [x, y] = cell(6);
    both((k) => {
      if (k > 1) { g.beginPath(); g.ellipse(x, y - 34, 36, 58, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(x, y + 62, 28, 34, 0, 0, Math.PI * 2); g.fill(); }
      g.lineWidth = 4 * k; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x - 24, y - 70 + i * 20); g.lineTo(x + 24, y - 64 + i * 20); g.stroke(); }
      g.beginPath(); g.moveTo(x - 16, y + 56); g.lineTo(x + 16, y + 66); g.stroke();
    }, 2, 5);
  }
  { // marca queimada / pressão
    const [x, y] = cell(7);
    g.save(); g.globalCompositeOperation = 'lighter';
    const rg = g.createRadialGradient(x, y, 0, x, y, 120); rg.addColorStop(0, 'rgba(0,255,0,1)'); rg.addColorStop(0.6, 'rgba(0,150,0,1)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - 128, y - 128, 256, 256);
    for (let i = 0; i < 70; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 95; g.fillStyle = `rgba(255,0,0,${0.4 + R() * 0.6})`; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 1 + R() * 3, 0, 6.28); g.fill(); }
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}
const RECT = (i) => new THREE.Vector4((i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / 2, 1 / 4, 1 / 2);

class MeshFx {
  constructor(atlas) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMode: { value: 0 }, uProg: { value: 0 }, uA: { value: 1 }, uTime: { value: 0 }, uSeed: { value: 0 }, uThick: { value: 0.1 }, uFire: { value: 0 }, uGlow: { value: 1 }, uBright: { value: 1 },
        uEdge: { value: new THREE.Color() }, uBody: { value: new THREE.Color() }, uCore: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uMap: { value: atlas }, uRect: { value: new THREE.Vector4() } },
      vertexShader: MV, fragmentShader: MF, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...ADD,
    });
    this.mesh = new THREE.Mesh(undefined, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.busy = false;
  }
}

// =============================================================================================
/** lâminas de solo do Tigre: malha facetada instanciada (prata com arestas douradas), cresce em 4–6 ticks,
 *  segura durante a janela de contato e depois afina e afunda; a malha residual não tem colisão */
class BladeField {
  constructor(max = 96) {
    const g = new THREE.ConeGeometry(0.5, 1, 4, 1).translate(0, 0.5, 0); g.scale(0.36, 1, 1);
    this.mat = new THREE.MeshStandardMaterial({ color: 0xc6d0df, metalness: 0.6, roughness: 0.28, emissive: 0xd7b650, emissiveIntensity: 0.32, flatShading: true });
    this.edgeMat = new THREE.MeshBasicMaterial({ color: 0xe8cf7a, wireframe: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.InstancedMesh(g, this.mat, max); this.edge = new THREE.InstancedMesh(g, this.edgeMat, max);
    for (const m of [this.mesh, this.edge]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    this.mesh.castShadow = true; this.edge.renderOrder = 9;
    this.max = max; this.items = []; this._s = new THREE.Vector3(); this._p = new THREE.Vector3(); this._e = new THREE.Euler();
  }
  add(b) { if (this.items.length >= this.max) this.items.shift(); this.items.push(b); }
  clear(o) { this.items = o ? this.items.filter((b) => b.owner !== o) : []; if (!this.items.length) this.mesh.count = this.edge.count = 0; }
  update(now) {
    this.items = this.items.filter((b) => now < b.t0 + b.grow + b.hold + b.sink);
    let n = 0;
    for (const b of this.items) {
      const u = now - b.t0; if (u < 0) continue;
      const k = u < b.grow ? 1 - (1 - u / b.grow) ** 3 : 1, s = u > b.grow + b.hold ? Math.max(0, 1 - (u - b.grow - b.hold) / b.sink) : 1;
      if (k * s <= 0.001) continue;
      this._p.copy(b.pos); this._p.y -= (1 - s) * b.h * 0.45;
      _q.setFromEuler(this._e.set(b.tilt, b.yaw, b.roll, 'YXZ'));
      this._s.set(b.w * s, b.h * k * (0.55 + 0.45 * s), b.w * s);
      _m.compose(this._p, _q, this._s); this.mesh.setMatrixAt(n, _m); this.edge.setMatrixAt(n, _m); n++;
    }
    this.mesh.count = this.edge.count = n; this.mesh.visible = this.edge.visible = n > 0;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.edge.instanceMatrix.needsUpdate = true; }
  }
}

/** constelação de apresentação (fatal do Tigre): sete estrelas e linhas finas no céu, só visuais */
class Constellation {
  constructor(fx) {
    this.fx = fx; this.active = false; this.o = null;
    const mk = (mode) => { const m = new MeshFx(null); m.mesh.geometry = fx.geo.quad; m.mesh.renderOrder = 10; m.mat.uniforms.uMode.value = mode; fx.group.add(m.mesh); return m; };
    this.stars = Array.from({ length: 7 }, () => mk(MM.star)); this.lines = Array.from({ length: 8 }, () => mk(MM.line));
    this._x = new THREE.Vector3(); this._y = new THREE.Vector3(); this._z = new THREE.Vector3(); this._c = new THREE.Vector3();
  }
  start(o, pts, links, { size = 0.26 } = {}) {
    this.o = o; this.pts = pts; this.links = links.slice(0, this.lines.length); this.size = size; this.active = true;
    this.st = pts.map(() => ({ on: null, off: null, fd: 0.4, pulse: null, pk: 1 }));
    for (const m of [...this.stars, ...this.lines]) { const u = m.mat.uniforms; u.uEdge.value.copy(o.pal.edge); u.uBody.value.copy(o.pal.body); u.uCore.value.copy(o.pal.core); m.mesh.visible = false; }
    return this;
  }
  light(i) { if (this.st?.[i]) this.st[i].on = this.fx.now; }
  pulse(i, k = 1) { if (this.st?.[i]) { this.st[i].pulse = this.fx.now; this.st[i].pk = k; if (this.st[i].on == null) this.st[i].on = this.fx.now; } }
  fade(i, dur = 0.4) { if (this.st?.[i]) { this.st[i].off = this.fx.now; this.st[i].fd = dur; } }
  alpha(i, now) {
    const s = this.st[i]; if (s.on == null || now < s.on) return 0;
    let a = Math.min(1, (now - s.on) / 0.1);
    if (s.off != null) a *= Math.max(0, 1 - (now - s.off) / s.fd);
    return a;
  }
  kill() { this.active = false; for (const m of [...this.stars, ...this.lines]) m.mesh.visible = false; }
  update(now, time, camQ, camPos, bright) {
    let any = false;
    this.stars.forEach((m, i) => {
      if (i >= this.pts.length) { m.mesh.visible = false; return; }
      const a = this.alpha(i, now), s = this.st[i]; m.mesh.visible = a > 0.002; if (!m.mesh.visible) return; any = true;
      const pu = s.pulse != null ? Math.exp(-(now - s.pulse) / 0.16) * s.pk : 0, tw = 0.9 + 0.1 * Math.sin(time * 7 + i * 1.7);
      const sz = this.size * this.o.scale * (1 + 1.4 * pu) * tw;
      m.mesh.position.copy(this.pts[i]); m.mesh.quaternion.copy(camQ); m.mesh.scale.set(sz, sz, 1);
      const u = m.mat.uniforms; u.uA.value = a * (1.3 + 1.5 * pu); u.uTime.value = time; u.uBright.value = bright;
    });
    this.lines.forEach((m, j) => {
      const L = this.links[j]; if (!L) { m.mesh.visible = false; return; }
      const [ia, ib] = L, sa = this.st[ia], sb = this.st[ib];
      const t0 = Math.max(sa.on ?? Infinity, sb.on ?? Infinity), a = Math.min(this.alpha(ia, now), this.alpha(ib, now));
      m.mesh.visible = isFinite(t0) && now >= t0 && a > 0.002; if (!m.mesh.visible) return; any = true;
      const A = this.pts[ia], B = this.pts[ib], len = A.distanceTo(B);
      this._x.copy(B).sub(A).normalize(); this._c.copy(A).add(B).multiplyScalar(0.5);
      this._z.copy(camPos).sub(this._c); this._z.addScaledVector(this._x, -this._z.dot(this._x)).normalize(); this._y.crossVectors(this._z, this._x);
      _m.makeBasis(this._x, this._y, this._z); m.mesh.quaternion.setFromRotationMatrix(_m);
      m.mesh.position.copy(this._c); m.mesh.scale.set(len, 0.045 * this.o.scale, 1);
      const u = m.mat.uniforms; u.uProg.value = Math.min(1, (now - t0) / 0.16); u.uA.value = a * 0.9; u.uTime.value = time; u.uBright.value = bright;
    });
    if (!any && this.st.every((s) => s.off != null && now - s.off > s.fd)) this.kill();
  }
}

// =============================================================================================
/** dono dos efeitos: um lutador (personagem + paleta + escala) */
export class FxOwner {
  constructor(c, ch) {
    this.c = c; this.ch = ch || c.char || 'cavalo'; this.pal = palette(this.ch); this.fire = this.pal.fire;
    this.scale = FX_SCALE[c.id] ?? 1; this.quad = c.built?.kind === 'quad'; this.bones = new Map();
  }
  setChar(c) { if (c === this.c) return; this.c = c; this.bones.clear(); this.scale = FX_SCALE[c.id] ?? 1; this.quad = c.built?.kind === 'quad'; }
  bone(n) { if (!this.bones.has(n)) this.bones.set(n, this.c.root.getObjectByName(n) || null); return this.bones.get(n); }
  /** posição de mundo de um osso com deslocamento local */
  wpos(n, off, out = new THREE.Vector3()) {
    const b = n && this.bone(n);
    if (!b) { this.c.root.getWorldPosition(out); out.y += 1.0 * this.scale; return out; }
    out.set(off ? off[0] : 0, off ? off[1] : 0, off ? off[2] : 0); return b.localToWorld(out);
  }
  root(out = new THREE.Vector3()) { return this.c.root.getWorldPosition(out); }
  fwd(out = new THREE.Vector3()) { this.c.root.getWorldDirection(out); out.y = 0; if (out.lengthSq() < 1e-6) out.set(0, 0, 1); return out.normalize(); }
  yaw() { const f = this.fwd(_v3); return Math.atan2(f.x, f.z); }
  /** ponto no piso a x metros à frente do corpo */
  at(x, out = new THREE.Vector3()) { this.root(out); const f = this.fwd(_v3); out.addScaledVector(f, x); out.y = 0; return out; }
}

// =============================================================================================
export class FxSystem {
  constructor(scene, camera, { quality = 1 } = {}) {
    this.scene = scene; this.camera = camera; this.q = quality; this.bright = 1; this.shakeK = 1; this.flashK = 1;
    this.now = 0; this.time = 0; this.group = new THREE.Group(); this.group.name = 'fx'; scene.add(this.group);
    this.add = new ParticleLayer(quality >= 1 ? 2600 : 1200, true); this.norm = new ParticleLayer(quality >= 1 ? 700 : 350, false);
    this.group.add(this.add.mesh, this.norm.mesh);
    this.ribbons = Array.from({ length: 28 }, () => new Ribbon()); for (const r of this.ribbons) this.group.add(r.mesh);
    this.atlas = makeAtlas();
    this.meshes = Array.from({ length: 64 }, () => new MeshFx(this.atlas)); for (const m of this.meshes) this.group.add(m.mesh);
    this.geo = {
      plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      cylY: new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0),
      cylZ: new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
      cone: new THREE.ConeGeometry(1, 1, 28, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
      sphere: new THREE.SphereGeometry(1, 28, 18),
      quad: new THREE.PlaneGeometry(1, 1),
    };
    this.bladeField = new BladeField(quality >= 1 ? 96 : 48); this.group.add(this.bladeField.mesh, this.bladeField.edge);
    this.cons = null; this.camQ = new THREE.Quaternion();
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 7, 1.6); l.userData = { t: 0, ttl: 1, i0: 0 }; this.group.add(l); return l; });
    this.emitters = []; this.shakeA = 0; this.shakeT = 0; this.shakeDur = 1; this.offset = new THREE.Vector3(); this.timeScale = 1;
  }
  setQuality(q) { this.q = q; }
  /** opções de acessibilidade: brilho, tremor e clarões reduzidos (áreas e antecipação continuam visíveis) */
  setAccess({ bright = 1, shake = 1, flash = 1 } = {}) { this.bright = bright; this.shakeK = shake; this.flashK = flash; }
  owner(c, ch) { return new FxOwner(c, ch); }
  n(k) { return Math.max(1, Math.round(k * this.q)); }

  // ------------------------------------------------------------------ primitivas
  part(o, layer = 'add') { return (layer === 'add' ? this.add : this.norm).spawn(o); }
  mesh(geo, mode, pal, o = {}) {
    const m = this.meshes.find((x) => !x.busy) || this.meshes.reduce((a, b) => (a.t0 < b.t0 ? a : b));
    const u = m.mat.uniforms;
    m.busy = true; m.t0 = this.now; m.ttl = o.ttl || 0.4; m.owner = o.owner || null; m.follow = o.follow || null; m.hold = o.hold || 0;
    m.mesh.geometry = this.geo[geo]; m.mesh.visible = true; m.mesh.position.set(0, 0, 0); m.mesh.quaternion.identity(); m.mesh.scale.set(1, 1, 1);
    u.uMode.value = mode; u.uProg.value = 0; u.uA.value = o.a ?? 1; u.uSeed.value = Math.random(); u.uThick.value = o.thick ?? 0.1; u.uFire.value = o.fire ? 1 : 0; u.uGlow.value = o.glow ?? 1;
    u.uEdge.value.copy(o.edge || pal.edge); u.uBody.value.copy(o.body || pal.body); u.uCore.value.copy(o.core || pal.core); u.uDark.value.copy(o.dark || pal.shadow);
    if (o.rect) u.uRect.value.copy(o.rect);
    const decal = mode === MM.decal, ground = geo === 'plane';
    m.mat.blending = decal ? THREE.NormalBlending : THREE.CustomBlending;
    m.mat.polygonOffset = ground; m.mat.polygonOffsetFactor = -2; m.mat.polygonOffsetUnits = decal ? -2 : -4;
    m.mesh.renderOrder = decal ? 3 : ground ? 4 : 9;
    return m;
  }
  ribbon(o, sample, { w = 0.18, ttl = 0.22, dur = 0.2, a = 1, fire } = {}) {
    const r = this.ribbons.find((x) => !x.busy) || this.ribbons.reduce((a, b) => (a.until < b.until ? a : b));
    r.kill(); r.start({ owner: o, pal: o.pal, w: w * o.scale, ttl, a, fire: fire ?? o.fire, until: this.now + dur, sample });
    return r;
  }
  emitter(o, dur, step, end, kill) { const e = { owner: o, t0: this.now, end: this.now + dur, step, done: end, kill, acc: 0, alive: true }; this.emitters.push(e); return e; }
  light(pos, color, intensity, ttl = 0.12, dist = 7) {
    const l = this.lights.reduce((a, b) => (a.intensity <= b.intensity ? a : b));
    l.position.copy(pos); l.color.copy(color); l.distance = dist; l.userData = { t: 0, ttl, i0: intensity * this.flashK }; l.intensity = intensity * this.flashK;
  }
  shake(a, dur = 0.16) { if (a * this.shakeK > this.shakeA * Math.max(0, this.shakeT / this.shakeDur)) { this.shakeA = a * this.shakeK; this.shakeT = dur; this.shakeDur = dur; } }
  /** remove emissões de um dono (cancelamento, troca de forma, fim de round) */
  clear(o, hard = false) {
    for (const e of this.emitters) if (e.alive && (!o || e.owner === o)) { e.alive = false; e.kill?.(e); }
    if (this.cons?.active && (!o || this.cons.o === o)) this.cons.kill();
    if (hard || !o) this.bladeField.clear(o);
    for (const r of this.ribbons) if (r.busy && (!o || r.owner === o)) (hard ? r.kill() : r.stop());
    for (const m of this.meshes) if (m.busy && (!o || m.owner === o) && (hard || m.follow)) { m.busy = false; m.mesh.visible = false; }
    if (hard && !o) { this.add.clear(); this.norm.clear(); for (const l of this.lights) l.intensity = 0; this.shakeT = 0; }
  }

  update(dt) {
    dt *= this.timeScale;
    this.now += dt; this.time += dt;
    const camPos = this.camera.getWorldPosition(_v1).clone();
    for (const e of this.emitters) {
      if (!e.alive) continue;
      if (this.now >= e.end) { e.alive = false; e.done?.(e); continue; }
      if (dt > 0) e.step(dt, (this.now - e.t0) / Math.max(1e-6, e.end - e.t0), e);
    }
    this.emitters = this.emitters.filter((e) => e.alive);
    for (const r of this.ribbons) r.update(this.now, camPos, this.time, this.bright);
    this.camera.getWorldQuaternion(this.camQ);
    this.bladeField.update(this.now);
    if (this.cons?.active) this.cons.update(this.now, this.time, this.camQ, camPos, this.bright);
    for (const m of this.meshes) {
      if (!m.busy) continue;
      const p = (this.now - m.t0) / m.ttl;
      if (p >= 1) { m.busy = false; m.mesh.visible = false; continue; }
      m.mat.uniforms.uProg.value = p; m.mat.uniforms.uTime.value = this.time; m.mat.uniforms.uBright.value = this.bright;
      m.follow?.(m, p);
    }
    this.add.update(dt, this.time, this.bright); this.norm.update(dt, this.time, 1);
    for (const l of this.lights) { const d = l.userData; if (l.intensity > 0) { d.t += dt; const k = Math.max(0, 1 - d.t / d.ttl); l.intensity = d.i0 * k * k; } }
    if (this.shakeT > 0) {
      this.shakeT -= dt; const k = Math.max(0, this.shakeT / this.shakeDur) ** 2 * this.shakeA * 0.07, t = this.time * 47;
      this.offset.set(Math.sin(t) * 0.7 + Math.sin(t * 2.3) * 0.3, Math.sin(t * 1.3 + 1) * 0.6 + Math.sin(t * 3.1) * 0.4, 0).multiplyScalar(k);
    } else this.offset.set(0, 0, 0);
  }
  /** aplica/remove o tremor na câmera (chamar antes e depois de renderizar) */
  applyShake(cam) { if (this.offset.lengthSq()) { this._sh = this.offset.clone().applyQuaternion(cam.quaternion); cam.position.add(this._sh); } else this._sh = null; }
  unapplyShake(cam) { if (this._sh) cam.position.sub(this._sh); this._sh = null; }

  // ------------------------------------------------------------------ partículas de energia por paleta
  /** língua de chama (Cavalo) ou fio de energia branco/vermelho (Besta) */
  energy(o, p, v, s, ttl, a = 1, extra = {}) {
    const P = o.pal;
    if (o.fire) return this.part({ p, v, s: s * 1.25, s1: s * 0.5, ttl, a: a * 2.6, k: PK.flame, edge: P.edge, body: P.body, core: P.core, drag: 2.5, g: -2.5, turb: 1.2, ...extra });
    return this.part({ p, v, s: s * 0.7, s1: s * 0.3, ttl, a: a * 2.2, k: PK.wisp, st: 0.09, edge: P.edge, body: P.body, core: P.core, drag: 3, g: -0.6, turb: 0.8, ...extra });
  }
  glow(o, p, s, ttl, a = 1, col) { const P = o.pal; return this.part({ p, s, s1: s * 1.2, ttl, a, k: PK.glow, edge: col || P.body, body: col || P.body, core: P.core }); }

  // ------------------------------------------------------------------ efeitos de alto nível
  /** contato: clarão branco curto (2–4 ticks), faíscas na direção do golpe, onda e fragmentos de energia */
  impact(o, p, { power = 1, dir = null, block = false, parry = false } = {}) {
    const P = o.pal, s = o.scale * (0.7 + 0.5 * power);
    const d = (dir ? _v2.copy(dir) : o.fwd(_v2)).normalize();
    const wc = block ? new THREE.Color(0x9fc4ff) : parry ? new THREE.Color(0xffffff) : P.flash;
    this.part({ p, s: 0.5 * s, s1: 0.75 * s, ttl: parry ? 0.12 : 0.07, a: 2.2, k: PK.glow, edge: wc, body: wc, core: new THREE.Color(1, 1, 1) });
    this.part({ p, s: 0.25 * s, s1: (block ? 1.1 : 1.6) * s, ttl: 0.2, a: 2, k: PK.wave, edge: block ? wc : P.edge, body: block ? wc : P.body, core: P.core });
    const n = this.n((block ? 8 : 14) * power);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)).normalize().addScaledVector(d, 1.4).normalize().multiplyScalar(rnd(5, 12) * (0.7 + power * 0.3));
      this.part({ p, v, s: 0.035 * s, ttl: rnd(0.14, 0.32), a: 2.4, k: PK.spark, st: 0.045, drag: 5, g: 9, edge: block ? wc : P.body, body: block ? wc : P.body, core: P.core });
    }
    if (!block) for (let i = 0; i < this.n(6 * power); i++) {
      const v = new THREE.Vector3(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize().addScaledVector(d, 0.8).multiplyScalar(rnd(1.5, 4));
      this.energy(o, p.clone().addScaledVector(v, 0.03), v, 0.3 * s, rnd(0.18, 0.3), 1);
    }
    this.light(p, block ? wc : P.body, (block ? 6 : 10) * power, 0.1);
  }
  /** aviso de área no piso (retângulo à frente ou anel) antes do contato */
  warn(o, x0, x1, ttl, { w = 1.2, ring = false } = {}) {
    if (ring) { const r = Math.max(Math.abs(x0), Math.abs(x1)) * 2; const m = this.mesh('plane', MM.ring, o.pal, { owner: o, ttl, a: 0.55, thick: 0.05 }); m.mesh.position.copy(o.at(0)).setY(0.012); m.mesh.scale.set(r, 1, r); m.follow = (mm, p) => { mm.mat.uniforms.uProg.value = 0.85 + 0.1 * p; }; return m; }
    const m = this.mesh('plane', MM.warn, o.pal, { owner: o, ttl, a: 0.9 });
    const c = o.at((x0 + x1) / 2); m.mesh.position.copy(c).setY(0.014); m.mesh.rotation.set(0, o.yaw(), 0); m.mesh.scale.set(w * o.scale, 1, Math.abs(x1 - x0));
    return m;
  }
  ring(o, pos, r, ttl = 0.4, { thick = 0.12, a = 1.4, wall = false } = {}) {
    const m = this.mesh('plane', MM.ring, o.pal, { owner: null, ttl, a, thick, fire: o.fire });
    m.mesh.position.copy(pos).setY(0.016); m.mesh.scale.set(r * 2, 1, r * 2);
    if (wall) {
      const w = this.mesh('cylY', MM.wall, o.pal, { ttl: ttl * 0.9, a: 1.1 });
      w.mesh.position.copy(pos).setY(0); w.follow = (mm, p) => { const k = (1 - (1 - p) ** 2.6) * r * 0.96; mm.mesh.scale.set(k, 0.5 * o.scale * (1 - p * 0.4), k); };
    }
    return m;
  }
  groundFlash(o, pos, r, ttl = 0.18, a = 1.6) { const m = this.mesh('plane', MM.flash, o.pal, { ttl, a: a * this.flashK }); m.mesh.position.copy(pos).setY(0.02); m.mesh.scale.set(r * 2, 1, r * 2); return m; }
  decal(o, pos, cellIdx, size, ttl, { yaw = 0, glow = 1, a = 1 } = {}) {
    const m = this.mesh('plane', MM.decal, o.pal, { ttl, glow, a, rect: RECT(cellIdx) });
    m.mesh.position.copy(pos).setY(0.006 + Math.random() * 0.003); m.mesh.rotation.set(0, yaw + Math.PI, 0); m.mesh.scale.set(size, 1, size);
    return m;
  }
  fissure(o, pos, r, ttl = 1.3) { return this.decal(o, pos, Math.floor(Math.random() * 4), r * 2.2, ttl, { yaw: Math.random() * 6.28, glow: 1.2 }); }
  scorch(o, pos, r, ttl = 1.2) { return this.decal(o, pos, 7, r * 2, ttl, { yaw: Math.random() * 6.28, glow: o.fire ? 0.9 : 0.5, a: 0.8 }); }
  footprint(o, pos, kind, ttl = 0.6) {
    const cell = kind === 'foot' ? 6 : o.ch === 'cavalo' ? 4 : 5, size = (kind === 'foot' ? 0.36 : 0.42) * o.scale;
    this.decal(o, pos, cell, size, ttl, { yaw: o.yaw(), glow: 1 });
    if (o.fire) for (let i = 0; i < this.n(3); i++) this.energy(o, pos.clone().add(new THREE.Vector3(rnd(-0.08, 0.08), 0.04, rnd(-0.08, 0.08))), new THREE.Vector3(0, rnd(0.6, 1.4), 0), 0.16 * o.scale, rnd(0.2, 0.35), 0.8);
  }
  debris(o, pos, n = 8, power = 1) {
    const P = o.pal, rock = new THREE.Color(0x1a1d27);
    for (let i = 0; i < Math.min(12, this.n(n)); i++) {
      const a = Math.random() * 6.28, sp = rnd(1, 3) * power;
      this.part({ p: pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.15, 0.05, Math.sin(a) * 0.15)), v: new THREE.Vector3(Math.cos(a) * sp, rnd(3, 6.5) * power, Math.sin(a) * sp), s: rnd(0.05, 0.12) * o.scale, ttl: rnd(0.8, 1.5), a: 1, k: PK.rock, edge: rock, body: P.body, core: P.core, g: 15, drag: 0.4, rot: true, rv: rnd(-12, 12), floor: true, hold: true }, 'norm');
    }
  }
  dust(o, pos, n = 10, { back = false, ring = false, dir = null, power = 1 } = {}) {
    const col = o.pal.dust, f = o.fwd(_v2).clone();
    for (let i = 0; i < this.n(n); i++) {
      let v;
      if (ring) { const a = Math.random() * 6.28; v = new THREE.Vector3(Math.cos(a), 0.15, Math.sin(a)).multiplyScalar(rnd(2.5, 4.5) * power); }
      else if (back) v = f.clone().multiplyScalar(-rnd(1.5, 3.5)).add(new THREE.Vector3(rnd(-0.8, 0.8), rnd(0.2, 0.9), rnd(-0.8, 0.8)));
      else if (dir) v = dir.clone().multiplyScalar(rnd(1, 3)).add(new THREE.Vector3(rnd(-0.6, 0.6), rnd(0.2, 0.8), rnd(-0.6, 0.6)));
      else { const a = Math.random() * 6.28; v = new THREE.Vector3(Math.cos(a) * rnd(0.6, 2), rnd(0.3, 1.2), Math.sin(a) * rnd(0.6, 2)); }
      this.part({ p: pos.clone().add(new THREE.Vector3(rnd(-0.2, 0.2), 0.08, rnd(-0.2, 0.2))), v, s: rnd(0.25, 0.45) * o.scale, s1: rnd(0.8, 1.4) * o.scale, ttl: rnd(0.5, 1.2), a: 0.35, k: PK.dust, edge: col, drag: 3, g: -0.25, rot: true, rv: rnd(-1, 1) }, 'norm');
    }
  }
  /** erupção curta de x0 a x1 à frente: chamas (Cavalo) ou colunas de pressão (Besta), em onda do perto para o longe */
  eruption(o, x0, x1, h = 0.6, ttl = 0.4, { fan = false, wide = false } = {}) {
    const L = Math.abs(x1 - x0), steps = Math.max(3, Math.round(L / 0.13)), base = o.at(0), f = o.fwd().clone(), side = new THREE.Vector3(f.z, 0, -f.x), sp = Math.max(1 / 90, Math.min(0.03, L / 8 / steps));
    let k = 0;
    this.emitter(o, steps * sp + 0.05, (dt, u, e) => {
      e.acc += dt; if (k === 0) e.acc = Math.max(e.acc, sp);
      while (e.acc >= sp && k < steps) {
        e.acc -= sp;
        const x = x0 + (x1 - x0) * (k / (steps - 1)), lat = (wide ? 0.55 : 0.28) * o.scale * (fan ? 0.4 + (k / steps) * 1.6 : 1);
        const c = base.clone().addScaledVector(f, x);
        for (let j = 0; j < this.n(o.fire ? 4 : 3); j++) {
          const p = c.clone().addScaledVector(side, rnd(-lat, lat)); p.y = 0.05;
          const v = new THREE.Vector3(rnd(-0.4, 0.4), h * rnd(4, 6.5), rnd(-0.4, 0.4));
          this.energy(o, p, v, rnd(0.3, 0.5) * o.scale * (0.7 + h * 0.6), ttl * rnd(0.75, 1.2), 1.1);
        }
        if (k % 3 === 0) this.groundFlash(o, c, 0.4 * o.scale, 0.2, 0.45);
        if (!o.fire && k % 2 === 0) this.part({ p: c.clone().setY(0.1), s: 0.2, s1: 0.9 * o.scale, ttl: 0.25, a: 1.6, k: PK.wave, edge: o.pal.edge, body: o.pal.body, core: o.pal.core });
        k++;
      }
    });
    this.scorch(o, base.clone().addScaledVector(f, (x0 + x1) / 2), Math.max(0.5, L * 0.45), 1.2);
  }
  /** pisão: flash, anel baixo, poeira, detritos e fissura opcional */
  stomp(o, pos, { r = 1, power = 1, crack = false, debris = 0, dust = 10 } = {}) {
    this.groundFlash(o, pos, r * 0.7, 0.14, 0.9);
    this.ring(o, pos, r, 0.32 + 0.1 * power, { thick: 0.1, wall: power >= 1.2 });
    this.part({ p: pos.clone().setY(0.25), s: 0.6 * r, s1: 0.8 * r, ttl: 0.06, a: 1.4, k: PK.glow, edge: o.pal.body, body: o.pal.flash, core: o.pal.core });
    if (dust) this.dust(o, pos, dust, { ring: true, power: 0.6 + 0.3 * power });
    if (debris) this.debris(o, pos, debris, 0.8 + 0.3 * power);
    if (crack) this.fissure(o, pos, r * 0.75);
    this.light(pos.clone().setY(0.6), o.pal.body, 8 * power, 0.14);
  }
  column(o, pos, h = 2.4, r = 0.5, ttl = 0.5) {
    const m = this.mesh('cylY', MM.column, o.pal, { ttl, a: 0.8, fire: o.fire }); m.mesh.position.copy(pos).setY(0); m.mesh.scale.set(r * o.scale, h * o.scale, r * o.scale);
    const m2 = this.mesh('cylY', MM.column, o.pal, { ttl: ttl * 0.7, a: 0.75, fire: o.fire, edge: o.pal.body, body: o.pal.core }); m2.mesh.position.copy(pos).setY(0); m2.mesh.scale.set(r * 0.45 * o.scale, h * 1.05 * o.scale, r * 0.45 * o.scale);
    for (let i = 0; i < this.n(26); i++) { const a = Math.random() * 6.28, rr = Math.random() * r * o.scale; this.energy(o, pos.clone().add(new THREE.Vector3(Math.cos(a) * rr, rnd(0, h * 0.4), Math.sin(a) * rr)), new THREE.Vector3(0, rnd(4, 9) * h / 2.4, 0), rnd(0.35, 0.6) * o.scale, ttl * rnd(0.6, 1.1)); }
    this.light(pos.clone().setY(1.2), o.pal.body, 14, ttl * 0.8, 9);
  }
  jet(o, pos, dir, power = 1) {
    const d = dir.clone().normalize();
    for (let i = 0; i < this.n(12 * power); i++) { const v = d.clone().multiplyScalar(rnd(4, 8)).add(new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))); this.energy(o, pos.clone(), v, rnd(0.25, 0.4) * o.scale, rnd(0.18, 0.32), 1.2, { g: -1 }); }
    this.glow(o, pos, 0.6 * o.scale, 0.08, 2);
  }
  dome(o, pos, r = 2, ttl = 0.5) { const m = this.mesh('sphere', MM.dome, o.pal, { ttl, a: 1.4 }); m.mesh.position.copy(pos); m.follow = (mm, p) => mm.mesh.scale.setScalar(Math.max(0.01, (1 - (1 - p) ** 3) * r)); return m; }
  /** cone de velocidade/impacto preso a um osso (ponta no osso, abre para trás do movimento ou para a frente no contato) */
  cone(o, bone, off, dur, s = 1, { forward = false } = {}) {
    const m = this.mesh('cone', MM.cone, o.pal, { owner: o, ttl: dur, a: 1.3 });
    const prev = new THREE.Vector3(), dir = new THREE.Vector3(); let has = false;
    m.follow = (mm) => {
      const p = o.wpos(bone, off, _v1);
      if (has) dir.copy(p).sub(prev); prev.copy(p);
      if (!has || dir.lengthSq() < 1e-6) dir.copy(o.fwd(_v2)).add(_v3.set(0, forward ? 0 : -0.6, 0)); has = true;
      dir.normalize(); if (!forward) dir.negate();
      mm.mesh.position.copy(p); mm.mesh.quaternion.setFromUnitVectors(Z, dir);
      mm.mesh.scale.set(0.42 * s * o.scale, 0.42 * s * o.scale, 1.0 * s * o.scale);
    };
    m.follow(m); return m;
  }
  /** fita que segue um osso (arco real do membro) */
  trail(o, bone, off, dur, { w = 0.18, ttl = 0.22, a = 1, fire } = {}) {
    const offv = off ? off.slice() : null;
    return this.ribbon(o, (out) => o.wpos(bone, offv, out), { w, ttl, dur, a, fire });
  }
  /** chama presa ao osso: sobe em repouso, inclina contra o avanço */
  boneFlame(o, bone, off, dur, s = 0.4, { grow = false, rate = 70 } = {}) {
    const last = new THREE.Vector3(); let has = false;
    return this.emitter(o, dur, (dt, u, e) => {
      const p = o.wpos(bone, off, _v1).clone(), vel = has ? _v2.copy(p).sub(last).divideScalar(Math.max(dt, 1e-3)) : _v2.set(0, 0, 0); last.copy(p); has = true;
      const k = grow ? 0.4 + 0.6 * u : 1;
      e.acc += dt * rate * this.q;
      while (e.acc >= 1) {
        e.acc -= 1;
        const v = new THREE.Vector3(rnd(-0.2, 0.2), rnd(0.6, 1.2) * (0.5 + s), rnd(-0.2, 0.2)).addScaledVector(vel, -0.3);
        this.energy(o, p.clone().add(new THREE.Vector3(rnd(-0.05, 0.05), rnd(-0.05, 0.05), rnd(-0.05, 0.05))), v, s * k * rnd(0.6, 1) * o.scale, rnd(0.16, 0.3), 1);
      }
    });
  }
  embers(o, bone, off, dur) {
    return this.emitter(o, dur, (dt, u, e) => {
      e.acc += dt * 30 * this.q; const p = o.wpos(bone, off, _v1);
      while (e.acc >= 1) { e.acc -= 1; this.part({ p: p.clone(), v: new THREE.Vector3(rnd(-1, 1), rnd(0.5, 2.5), rnd(-1, 1)), s: rnd(0.025, 0.05), ttl: rnd(0.4, 0.9), a: 2.5, k: PK.glow, edge: o.pal.body, core: o.pal.core, drag: 1.5, g: -0.5, turb: 3 }); }
    });
  }
  /** antecipação: partículas convergindo para o soquete, com núcleo crescendo */
  converge(o, getPos, dur, { r = 0.9, rate = 70, core = true } = {}) {
    return this.emitter(o, dur, (dt, u, e) => {
      const c = getPos(_v1).clone();
      e.acc += dt * rate * this.q;
      while (e.acc >= 1) {
        e.acc -= 1; const d = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(r * o.scale * rnd(0.6, 1)), ttl = rnd(0.18, 0.3);
        this.part({ p: c.clone().add(d), v: d.clone().multiplyScalar(-1 / ttl), s: 0.04 * o.scale, ttl, a: 2, k: PK.spark, st: 0.05, edge: o.pal.edge, body: o.pal.body, core: o.pal.core });
      }
      if (core) { e.g = (e.g || 0) + dt; if (e.g > 0.03) { e.g = 0; this.part({ p: c, s: (0.1 + 0.28 * u) * o.scale, ttl: 0.06, a: 1 + u, k: PK.glow, edge: o.pal.body, body: o.pal.body, core: o.pal.core }); } }
    });
  }
  /** aura de despertar ou de transformação em curso */
  aura(o, dur, { rate = 60, bones } = {}) {
    const B = bones || (o.quad ? ['chest', 'spine', 'hips', 'neck2', 'head', 'fShin_L', 'fShin_R', 'hShin_L', 'hShin_R'] : ['chest', 'spine', 'head', 'upperArm_L', 'upperArm_R', 'foreArm_L', 'foreArm_R', 'thigh_L', 'thigh_R']);
    return this.emitter(o, dur, (dt, u, e) => {
      e.acc += dt * rate * this.q;
      while (e.acc >= 1) {
        e.acc -= 1; const p = o.wpos(B[Math.floor(Math.random() * B.length)], null, _v1).clone().add(new THREE.Vector3(rnd(-0.12, 0.12), rnd(-0.1, 0.1), rnd(-0.12, 0.12)).multiplyScalar(o.scale));
        if (o.fire) this.energy(o, p, new THREE.Vector3(rnd(-0.2, 0.2), rnd(1.5, 2.6), rnd(-0.2, 0.2)), rnd(0.18, 0.32) * o.scale, rnd(0.3, 0.5), 0.8);
        else { const a = Math.random() * 6.28; this.energy(o, p, new THREE.Vector3(Math.cos(a) * 0.8, rnd(1.2, 2.2), Math.sin(a) * 0.8), rnd(0.25, 0.4) * o.scale, rnd(0.3, 0.5), 0.8, { st: 0.12 }); }
      }
    });
  }
  /** esteira: fitas nas patas/pés e chamas rasteiras quando o membro passa perto do piso */
  wake(o, bones, dur, { grow = false } = {}) {
    for (const b of bones) this.trail(o, b, null, dur, { w: 0.16, ttl: 0.24, a: 0.9 });
    return this.emitter(o, dur, (dt, u, e) => {
      e.acc += dt * 40 * this.q; const k = grow ? 0.5 + 0.5 * u : 1;
      while (e.acc >= 1) { e.acc -= 1; const p = o.wpos(bones[Math.floor(Math.random() * bones.length)], null, _v1).clone(); if (p.y > 0.35) continue; p.y = 0.05; this.energy(o, p, new THREE.Vector3(rnd(-0.3, 0.3), rnd(0.8, 1.6), rnd(-0.3, 0.3)), 0.3 * k * o.scale, rnd(0.25, 0.45), 0.9); }
    });
  }
  /** linhas de velocidade ao redor do corpo, voltadas contra o avanço */
  speedLines(o, dur) {
    return this.emitter(o, dur, (dt, u, e) => {
      e.acc += dt * 45 * this.q; const f = o.fwd(_v2).clone(), c = o.root(_v1).clone();
      while (e.acc >= 1) {
        e.acc -= 1; const side = new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(rnd(-0.9, 0.9) * o.scale);
        this.part({ p: c.clone().add(side).add(new THREE.Vector3(0, rnd(0.2, 1.8) * o.scale, 0)).addScaledVector(f, rnd(-0.3, 1)), v: f.clone().multiplyScalar(-rnd(12, 18)), s: 0.03, ttl: rnd(0.1, 0.16), a: 1.2, k: PK.spark, st: 0.06, edge: o.pal.edge, body: o.pal.body, core: o.pal.core });
      }
    });
  }
  /** pegadas automáticas: marca o piso quando o pé/pata desce até o apoio */
  footprints(o, bones, dur, ttl = 0.6, onStep = null, { prints = true } = {}) {
    const st = bones.map(() => ({ down: true }));
    return this.emitter(o, dur, () => {
      bones.forEach((b, i) => {
        const p = o.wpos(b, null, _v1), h = p.y, s = st[i];
        if (s.down && h > 0.2 * o.scale) s.down = false;
        else if (!s.down && h < 0.13 * o.scale) { s.down = true; const q = p.clone(); q.y = 0; if (prints) this.footprint(o, q, b.startsWith('foot') ? 'foot' : 'paw', ttl); onStep?.(b, q); }
      });
    });
  }
  /** fios que orbitam um ponto (concentração da Besta, silhuetas do Cavalo) */
  orbit(o, getPos, dur, { n = 3, r = 0.6, speed = 7, w = 0.12, rise = 0 } = {}) {
    const ph = Array.from({ length: n }, (_, i) => (i / n) * 6.28), t0 = this.now;
    for (let i = 0; i < n; i++) this.ribbon(o, (out) => { const t = this.now - t0, a = ph[i] + t * speed, c = getPos(_v3); return out.set(c.x + Math.cos(a) * r * o.scale, c.y + Math.sin(a * 0.5 + i) * r * 0.35 + rise * t, c.z + Math.sin(a) * r * o.scale); }, { w, ttl: 0.3, dur });
  }
  /** pedrinhas flutuando (concentração / pressão) */
  floatRocks(o, pos, n, dur) {
    const rock = new THREE.Color(0x232633);
    for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.28, r = rnd(0.6, 2.2) * o.scale; this.part({ p: pos.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.05, Math.sin(a) * r)), v: new THREE.Vector3(0, rnd(0.4, 1.0), 0), s: rnd(0.04, 0.1), ttl: dur * rnd(0.8, 1), a: 1, k: PK.rock, edge: rock, body: o.pal.body, core: o.pal.core, drag: 1.2, g: -0.15, rot: true, rv: rnd(-2, 2), hold: true }, 'norm'); }
  }
  /** feixe contínuo: núcleo branco + hélices, origem segue o soquete, direção capturada na ativação */
  beam(o, bone, off, { len = 8, w = 0.9, dur = 0.4, pulses = [], fwd = null } = {}) {
    const dir = (fwd ? fwd.clone() : o.fwd().clone()).normalize(), q = new THREE.Quaternion().setFromUnitVectors(Z, dir), t0 = this.now;
    const core = this.mesh('cylZ', MM.beamCore, o.pal, { owner: o, ttl: dur, a: 1.9, edge: o.pal.body, body: o.pal.core, core: new THREE.Color(1.6, 1.6, 1.6) });
    const hel = this.mesh('cylZ', MM.beamHelix, o.pal, { owner: o, ttl: dur, a: 2, thick: len * 0.9 });
    const outer = this.mesh('cylZ', MM.beamCore, o.pal, { owner: o, ttl: dur, a: 0.38 });
    const set = (mm, k, p) => {
      const pulse = pulses.some((pt) => { const d = (this.now - t0) - pt; return d >= 0 && d < 0.06; }) ? 1.35 : 1;
      const open = Math.min(1, p * dur / 0.08), close = 1 - Math.max(0, (p - 0.85) / 0.15);
      const src = o.wpos(bone, off, _v1); mm.mesh.position.copy(src); mm.mesh.quaternion.copy(q);
      const r = w * 0.5 * k * pulse * open * close; mm.mesh.scale.set(r, r, len * Math.min(1, p * dur / 0.06));
    };
    core.follow = (mm, p) => set(mm, 0.45, p); hel.follow = (mm, p) => set(mm, 1.0, p); outer.follow = (mm, p) => set(mm, 1.35, p);
    this.emitter(o, dur, (dt, u, e) => { // brilho na boca/peito e respingo no fim
      e.acc += dt * 50 * this.q; const src = o.wpos(bone, off, _v1).clone(), end = src.clone().addScaledVector(dir, len);
      if (Math.random() < 0.5) this.glow(o, src, w * 1.1 * o.scale, 0.05, 1.2);
      while (e.acc >= 1) { e.acc -= 1; const v = new THREE.Vector3(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).multiplyScalar(4).addScaledVector(dir, -3); this.energy(o, end.clone(), v, 0.35 * o.scale, rnd(0.15, 0.3), 1); }
    });
    return { dir, end: () => o.wpos(bone, off, new THREE.Vector3()).addScaledVector(dir, len) };
  }
  // ------------------------------------------------------------------ metal celestial (Tigre Branco)
  /** malha voltada para a câmera (quad), girada no plano da tela */
  billboard(m, pos, sx, sy, rot = 0, follow = null) {
    const rq = new THREE.Quaternion().setFromAxisAngle(Z, rot), P = pos.clone();
    m.follow = (mm, p) => { if (follow) follow(P, p); mm.mesh.position.copy(P); mm.mesh.quaternion.copy(this.camQ).multiply(rq); mm.mesh.scale.set(sx, sy, 1); };
    this.camera.getWorldQuaternion(this.camQ); m.follow(m, 0); return m;
  }
  /** crescente de corte: lâmina fina na trajetória, faíscas metálicas tangenciais, clarão de 2–3 ticks e
   *  fragmentos de metal; x = cruzamento em X (dois crescentes) */
  crescent(o, p, { power = 1, x = false, ang = null, size = 1, ttl = 0.22, sparks = true, frags = 0 } = {}) {
    const P = o.pal, s = o.scale * (0.5 + 0.32 * power) * size, base = ang ?? rnd(-0.8, 0.8);
    const angs = x ? [Math.PI / 4, -Math.PI / 4] : [base];
    this.camera.getWorldQuaternion(this.camQ);
    const right = _v1.set(1, 0, 0).applyQuaternion(this.camQ).clone(), up = _v2.set(0, 1, 0).applyQuaternion(this.camQ).clone();
    for (const a of angs) {
      this.billboard(this.mesh('quad', MM.crescent, P, { ttl, a: 2.2 }), p, s * 1.8, s * 1.8, a);
      if (!sparks) continue;
      const tan = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      for (let i = 0; i < this.n(10 * power); i++) {
        const v = tan.clone().multiplyScalar((Math.random() < 0.5 ? -1 : 1) * rnd(5, 11)).add(new THREE.Vector3(rnd(-1, 1), rnd(-0.5, 1.2), rnd(-1, 1)));
        this.part({ p, v, s: 0.03 * o.scale, ttl: rnd(0.12, 0.3), a: 2.6, k: PK.spark, st: 0.06, drag: 4, g: 8, edge: P.edge, body: P.body, core: P.core });
      }
    }
    this.part({ p, s: 0.42 * s, s1: 0.6 * s, ttl: 0.045, a: 2.4, k: PK.glow, edge: P.flash, body: P.flash, core: P.core });
    const nf = frags || (x ? 8 : 0);
    for (let i = 0; i < Math.min(16, this.n(nf)); i++) { const a = Math.random() * 6.28, sp = rnd(1.5, 4.5); this.part({ p: p.clone(), v: new THREE.Vector3(Math.cos(a) * sp, rnd(1, 5), Math.sin(a) * sp), s: rnd(0.04, 0.08) * o.scale, ttl: rnd(0.45, 0.8), a: 1.6, k: PK.rock, edge: P.edge, body: P.body, core: P.core, g: 12, drag: 0.6, rot: true, rv: rnd(-14, 14), floor: true }); }
    this.light(p, P.flash, 7 * power, 0.07);
  }
  /** selo dourado: vertical voltado para a câmera (aparada, guarda) ou no piso (aviso de lâminas) */
  seal(o, pos, r = 0.7, ttl = 0.4, { ground = false, bone = null, off = null, a = 1.4 } = {}) {
    const d = r * 2 * o.scale;
    if (ground) { const m = this.mesh('plane', MM.seal, o.pal, { owner: o, ttl, a }); m.mesh.position.copy(pos).setY(0.018); m.mesh.scale.set(d, 1, d); return m; }
    const m = this.mesh('quad', MM.seal, o.pal, { owner: bone ? o : null, ttl, a });
    return this.billboard(m, pos, d, d, 0, bone ? (P) => o.wpos(bone, off, P) : null);
  }
  /** ganho de marca: estrelas acima da cabeça (acesas = marcas ativas) e pequena onda dourada */
  stars(o, n = 1) {
    const c = o.wpos('head', null).add(new THREE.Vector3(0, 0.42 * o.scale, 0)), side = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camQ);
    for (let i = 0; i < 3; i++) {
      const lit = i < n, p = c.clone().addScaledVector(side, (i - 1) * 0.22 * o.scale);
      this.billboard(this.mesh('quad', MM.star, o.pal, { ttl: lit ? 0.9 : 0.6, a: lit ? (i === n - 1 ? 2.4 : 1.4) : 0.35 }), p, (lit ? 0.3 : 0.16) * o.scale, (lit ? 0.3 : 0.16) * o.scale, 0, (P, pr) => { P.y += 0.004; });
    }
    this.part({ p: c, s: 0.1, s1: 0.7 * o.scale, ttl: 0.3, a: 1.6, k: PK.wave, edge: o.pal.edge, body: o.pal.edge, core: o.pal.core });
  }
  /** anel de estrelas em volta do corpo (despertar do Tigre) */
  starRing(o, { n = 7, r = 1.1, h = 1.2, ttl = 0.9 } = {}) {
    const c = o.root().setY(h * o.scale);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28, p = c.clone().add(new THREE.Vector3(Math.cos(a) * r * o.scale, Math.sin(i * 2.1) * 0.15 * o.scale, Math.sin(a) * r * o.scale)); this.billboard(this.mesh('quad', MM.star, o.pal, { ttl: ttl * (0.75 + i * 0.05), a: 1.9 }), p, 0.32 * o.scale, 0.32 * o.scale); }
    this.light(c, o.pal.edge, 10, 0.3, 8);
  }
  /** esquiva (Reflexo Divino): silhueta residual perolada ao longo dos ossos e linhas curtas */
  dodge(o) {
    const B = o.quad ? ['head', 'neck2', 'chest', 'spine', 'hips', 'fShin_L', 'fShin_R', 'hShin_L', 'hShin_R'] : ['head', 'chest', 'spine', 'hips', 'upperArm_L', 'upperArm_R', 'foreArm_L', 'foreArm_R', 'thigh_L', 'thigh_R', 'shin_L', 'shin_R'];
    const back = o.fwd(_v2).clone().multiplyScalar(-1.2);
    for (const b of B) for (let i = 0; i < this.n(2); i++) { const p = o.wpos(b, null).add(new THREE.Vector3(rnd(-0.06, 0.06), rnd(-0.06, 0.06), rnd(-0.06, 0.06))); this.part({ p, v: back.clone().multiplyScalar(rnd(0.4, 1)), s: 0.22 * o.scale, s1: 0.32 * o.scale, ttl: rnd(0.22, 0.32), a: 0.7, k: PK.glow, edge: o.pal.body, body: o.pal.body, core: o.pal.core, drag: 4, hold: true }); }
    this.speedLines(o, 0.12);
  }
  /** lâminas de solo: em linha à frente (x0–x1) ou em anel (r0–r), crescendo do perto para o longe */
  blades(o, { x0 = 0.3, x1 = 2.6, ring = false, r0 = 0, h = 0.9, hold = 0.08, n = 0 } = {}) {
    const base = o.at(0), f = o.fwd().clone(), side = new THREE.Vector3(f.z, 0, -f.x), now = this.now, S = o.scale, P = o.pal;
    const list = [];
    if (ring) {
      const R = Math.max(Math.abs(x0), Math.abs(x1)), m = n || Math.min(26, Math.max(10, Math.round((Math.PI * (R + r0)) / 0.32)));
      for (let i = 0; i < m; i++) { const a = (i / m) * 6.28 + rnd(-0.12, 0.12), r = rnd(r0 + 0.15, R); list.push({ p: base.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)), d: (r - r0) / Math.max(0.1, R - r0), out: Math.atan2(Math.cos(a), Math.sin(a)) }); }
    } else {
      const L = Math.abs(x1 - x0), m = n || Math.min(22, Math.max(5, Math.round(L / 0.24)));
      for (let i = 0; i < m; i++) { const x = x0 + (x1 - x0) * ((i + rnd(0, 0.6)) / m); list.push({ p: base.clone().addScaledVector(f, x).addScaledVector(side, rnd(-0.32, 0.32) * S), d: i / m, out: o.yaw() }); }
    }
    for (const b of list) {
      const delay = b.d * 0.09, hh = h * rnd(0.6, 1.1) * S;
      this.bladeField.add({ owner: o, pos: b.p, t0: now + delay, grow: rnd(0.066, 0.1), hold: hold + rnd(0, 0.05), sink: 0.35, h: hh, w: rnd(0.16, 0.24) * S, yaw: b.out + rnd(-0.5, 0.5), tilt: rnd(0.12, 0.35), roll: rnd(-0.15, 0.15) });
      const p = b.p.clone().setY(0.05);
      this.emitter(o, delay + 0.01, () => {}, () => {
        for (let i = 0; i < this.n(3); i++) this.part({ p: p.clone(), v: new THREE.Vector3(rnd(-1.2, 1.2), rnd(4, 8), rnd(-1.2, 1.2)), s: 0.03 * S, ttl: rnd(0.12, 0.25), a: 2.4, k: PK.spark, st: 0.05, drag: 3, g: 10, edge: P.edge, body: P.body, core: P.core });
        this.part({ p: p.clone().setY(0.2), s: 0.25 * S, s1: 0.4 * S, ttl: 0.08, a: 1.3, k: PK.glow, edge: P.edge, body: P.flash, core: P.core });
      });
    }
    this.dust(o, ring ? base : base.clone().addScaledVector(f, (x0 + x1) / 2), ring ? 12 : 8, { ring, power: 0.5 });
    this.light(base.clone().addScaledVector(f, ring ? 0 : (x0 + x1) / 2).setY(0.6), P.edge, 9, 0.2);
  }
  /** onda espiritual: frente curva que avança de 0 a len em dur s, com faixa de pressão translúcida atrás */
  wave(o, { len = 7, half = 22.5, dur = 0.33, h0 = 1.1, power = 1 } = {}) {
    const base = o.at(0), yaw = o.yaw(), f = o.fwd().clone(), th = (half * Math.PI) / 180, key = 'arc' + Math.round(half * 10);
    this.geo[key] ||= new THREE.CylinderGeometry(1, 1, 1, 36, 6, true, -th, th * 2).translate(0, 0.5, 0);
    const grow = (k) => (mm, p) => { const r = Math.max(0.15, len * p * k); mm.mesh.position.copy(base); mm.mesh.rotation.set(0, yaw, 0); mm.mesh.scale.set(r, (h0 + r * Math.tan(th)) * (0.55 + 0.45 * k), r); };
    const front = this.mesh(key, MM.front, o.pal, { ttl: dur, a: 1.25 * power }); front.follow = grow(1); front.follow(front, 0);
    const band = this.mesh(key, MM.front, o.pal, { ttl: dur, a: 0.6 * power, edge: o.pal.body, body: o.pal.body }); band.follow = grow(0.82); band.follow(band, 0);
    const side = new THREE.Vector3(f.z, 0, -f.x);
    this.emitter(o, dur, (dt, u, e) => { // poeira e faíscas na base da frente
      e.acc += dt * 60 * this.q; const r = len * u;
      while (e.acc >= 1) { e.acc -= 1; const a = rnd(-th, th), p = base.clone().addScaledVector(f, Math.cos(a) * r).addScaledVector(side, Math.sin(a) * r).setY(0.05);
        if (Math.random() < 0.5) this.part({ p, v: f.clone().multiplyScalar(rnd(2, 5)).add(new THREE.Vector3(0, rnd(0.3, 1), 0)), s: rnd(0.2, 0.35), s1: rnd(0.6, 1), ttl: rnd(0.4, 0.7), a: 0.3, k: PK.dust, edge: o.pal.dust, drag: 3, g: -0.2, rot: true }, 'norm');
        else this.part({ p: p.setY(rnd(0.1, h0)), v: f.clone().multiplyScalar(rnd(6, 10)), s: 0.03, ttl: rnd(0.12, 0.22), a: 2, k: PK.spark, st: 0.06, edge: o.pal.edge, body: o.pal.body, core: o.pal.core }); }
    });
    this.groundFlash(o, base.clone().addScaledVector(f, 0.6), 0.9 * o.scale, 0.2, 0.9);
    this.light(base.clone().addScaledVector(f, 1).setY(1), o.pal.body, 10 * power, 0.2, 9);
  }
  /** constelação no céu (fatal do Tigre): pts em coordenadas locais [lado, altura, frente] do atacante */
  constellation(o, pts, links, opts = {}) {
    this.cons ||= new Constellation(this);
    const base = o.root().setY(0), f = o.fwd().clone(), side = new THREE.Vector3(f.z, 0, -f.x);
    const W = pts.map(([s, h, z]) => base.clone().addScaledVector(side, s * o.scale).addScaledVector(f, z * o.scale).setY(h * o.scale));
    return this.cons.start(o, W, links, opts);
  }

  /** transformação: carga (convergência, anel encolhendo, aura) ou explosão (onda, parede, fissuras, detritos) */
  transform(o, phase, dur = 0.32) {
    const pos = o.root().setY(0);
    if (phase === 'charge') {
      this.converge(o, (out) => o.wpos('chest', null, out), dur, { r: 1.3, rate: 120 });
      this.aura(o, dur, { rate: 90 });
      const m = this.mesh('plane', MM.ring, o.pal, { owner: o, ttl: dur, a: 1.2, thick: 0.08, fire: o.fire }); m.mesh.position.copy(pos).setY(0.015); m.follow = (mm, p) => { mm.mat.uniforms.uProg.value = 0.9; const r = (2.4 - 1.6 * p) * o.scale; mm.mesh.scale.set(r, 1, r); };
      this.column(o, pos, 2.2, 0.55, dur);
    } else {
      this.groundFlash(o, pos, 2.2 * o.scale, 0.3, 2.5);
      this.ring(o, pos, 2.6 * o.scale, 0.55, { thick: 0.12, wall: true });
      this.part({ p: pos.clone().setY(1.1 * o.scale), s: 1.7 * o.scale, s1: 2.2 * o.scale, ttl: 0.1, a: 1.5, k: PK.glow, edge: o.pal.flash, body: o.pal.flash, core: o.pal.core });
      for (let i = 0; i < this.n(40); i++) { const a = Math.random() * 6.28, v = new THREE.Vector3(Math.cos(a) * rnd(2, 6), rnd(1, 5), Math.sin(a) * rnd(2, 6)); this.energy(o, pos.clone().setY(rnd(0.2, 1.6) * o.scale), v, rnd(0.3, 0.5) * o.scale, rnd(0.25, 0.5), 1.1); }
      this.fissure(o, pos, 1.3 * o.scale, 1.4); this.debris(o, pos, 10, 1.2); this.dust(o, pos, 16, { ring: true, power: 1.1 });
      this.light(pos.clone().setY(1.2), o.pal.body, 24, 0.35, 10); this.shake(0.5, 0.2);
    }
  }
}

/**
 * Faixa de pistas sincronizada a um relógio de ticks (animação no visualizador ou golpe na arena).
 * cues: [{ t, run(fx, owner, track) }]. advance(tick) dispara as pistas com último < t ≤ tick.
 */
export class FxTrack {
  constructor(fx, owner, cues, { land = null, sound = null } = {}) {
    this.fx = fx; this.o = owner; this.land = land; this.last = -1; this.sound = sound || (() => {});
    this.cues = cues.map((c) => ({ ...c, t: c.t === 'land' ? land : c.t })).filter((c) => c.t != null && isFinite(c.t)).sort((a, b) => a.t - b.t);
  }
  advance(tick, { fire = true } = {}) {
    if (tick < this.last) this.reset();
    if (fire) for (const c of this.cues) if (c.t > this.last && c.t <= tick) c.run(this.fx, this.o, this);
    this.last = tick;
  }
  reset() { this.fx.clear(this.o); this.last = -1; }
}
