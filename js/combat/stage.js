// Cenário da arena (dia): plataforma de pedra suspensa com o círculo dourado gravado no piso, balaustrada,
// pilares com estandartes rubros do fruto, braseiros acesos, falésias com ruínas de aquedutos, ilhas
// flutuantes com cachoeiras e, ao fundo, a árvore gigante com o anel de luz. Tudo procedural (sem
// imagens externas), em facetas como os personagens, e barato o bastante para celular.
import * as THREE from 'three';
import { PK } from './fx.js';

// ---------------------------------------------------------------- utilidades
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texOf(c, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = aniso; return t;
}
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
/** junta geometrias (não indexadas) com position/normal/color; uv opcional */
function merge(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    const k = g.attributes.position.count;
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
    if (g.attributes.color) C.set(g.attributes.color.array, o * 3); else C.fill(1, o * 3, (o + k) * 3);
    o += k;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  out.computeBoundingSphere();
  return out;
}
/** pinta cada triângulo (facetado) conforme a normal: topo → grama, lados → rocha */
function paintFaces(g, fn) {
  g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal, C = new Float32Array(P.count * 3), col = new THREE.Color();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
    nn.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    fn(col, nn, a.add(b).add(c).multiplyScalar(1 / 3));
    for (let k = 0; k < 3; k++) { C.set([col.r, col.g, col.b], (i + k) * 3); N.setXYZ(i + k, nn.x, nn.y, nn.z); }
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return g;
}
const tinted = (g, hex, j = 0, seed = 1) => { const r = rnd(seed), c = new THREE.Color(hex); return paintFaces(g, (col) => col.copy(c).offsetHSL(0, 0, (r() - 0.5) * j)); };
const at = (g, x, y, z, ry = 0, s = 1) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)); g.applyMatrix4(m); return g; };

// ---------------------------------------------------------------- texturas
/** piso: lajes de pedra em fiadas desencontradas (cor + relevo), ladrilhável */
function floorTextures() {
  const S = 1024, rows = 8, rh = S / rows, c = cv(S, S), h = cv(S, S), g = c.getContext('2d'), gh = h.getContext('2d'), r = rnd(11);
  g.fillStyle = '#3c3f4b'; g.fillRect(0, 0, S, S); gh.fillStyle = '#000'; gh.fillRect(0, 0, S, S);
  for (let row = 0; row < rows; row++) {
    const y = row * rh; let x = -r() * 120; const x0 = x;
    while (x < x0 + S) {
      let w = 110 + r() * 110; if (x + w > x0 + S - 70) w = x0 + S - x;
      const L = 40 + r() * 16, hue = 222 + r() * 14, sat = 7 + r() * 8;
      for (const dx of [0, S, -S]) {
        const X = x + dx;
        const gr = g.createLinearGradient(X, y, X + w, y + rh);
        gr.addColorStop(0, `hsl(${hue},${sat}%,${L + 4}%)`); gr.addColorStop(1, `hsl(${hue},${sat}%,${L - 5}%)`);
        g.fillStyle = gr; g.fillRect(X + 4, y + 4, w - 8, rh - 8);
        gh.fillStyle = `rgb(${200 + r() * 40 | 0},${200},${200})`; gh.fillRect(X + 5, y + 5, w - 10, rh - 10);
        gh.fillStyle = '#fff'; gh.fillRect(X + 12, y + 12, w - 24, rh - 24);
      }
      x += w;
    }
  }
  // desgaste, manchas e fissuras finas
  for (let i = 0; i < 1600; i++) { const x = r() * S, y = r() * S, s = 1 + r() * 3; g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.05 + r() * 0.08})`; g.fillRect(x, y, s, s); }
  for (let i = 0; i < 26; i++) { const x = r() * S, y = r() * S, rr = 20 + r() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(20,22,30,0.18)'); gr.addColorStop(1, 'rgba(20,22,30,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  g.strokeStyle = 'rgba(25,26,34,0.55)'; gh.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = gh.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    let x = r() * S, y = r() * S; g.beginPath(); gh.beginPath(); g.moveTo(x, y); gh.moveTo(x, y);
    for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); gh.lineTo(x, y); }
    g.stroke(); gh.stroke();
  }
  return { map: texOf(c, { repeat: [5, 4] }), bump: texOf(h, { srgb: false, repeat: [5, 4] }) };
}
/** círculo dourado gravado: anéis, runas, volutas e a espiral do fruto no centro */
function sealTexture() {
  const S = 1024, c = cv(S, S), g = c.getContext('2d'), C = S / 2, R = S / 2 - 8;
  const gold = (w, a = 1) => { g.lineWidth = w; g.strokeStyle = `rgba(255,214,120,${a})`; };
  const groove = (draw, w) => { g.save(); g.lineCap = 'round'; g.lineWidth = w + 7; g.strokeStyle = 'rgba(40,26,8,0.55)'; draw(); g.stroke(); gold(w); draw(); g.stroke(); g.lineWidth = Math.max(1, w * 0.35); g.strokeStyle = 'rgba(255,248,214,0.9)'; draw(); g.stroke(); g.restore(); };
  const circle = (r) => () => { g.beginPath(); g.arc(C, C, r, 0, Math.PI * 2); };
  groove(circle(R * 0.97), 9); groove(circle(R * 0.9), 5); groove(circle(R * 0.6), 6); groove(circle(R * 0.55), 3);
  // runas entre os anéis externos
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2, r0 = R * 0.915, r1 = R * 0.955, k = i % 3;
    groove(() => { g.beginPath(); if (k === 0) { g.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0); g.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1); } else { g.arc(C + Math.cos(a) * (r0 + r1) / 2, C + Math.sin(a) * (r0 + r1) / 2, 5, 0, Math.PI * (k === 1 ? 2 : 1)); } }, 3);
  }
  // volutas: quatro ondas largas entre 0,6 e 0,9 (desenho do selo do fruto)
  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * Math.PI * 2 + 0.3;
    groove(() => {
      g.beginPath();
      for (let s = 0; s <= 40; s++) { const u = s / 40, a = a0 + u * 1.25, r = R * (0.74 + 0.11 * Math.sin(u * Math.PI * 2)); const x = C + Math.cos(a) * r, y = C + Math.sin(a) * r; if (!s) g.moveTo(x, y); else g.lineTo(x, y); }
      const ae = a0 + 1.25, re = R * 0.74; g.moveTo(C + Math.cos(ae) * re, C + Math.sin(ae) * re);
      for (let s = 0; s <= 24; s++) { const u = s / 24, rr = R * 0.07 * (1 - u * 0.8), a = ae + u * Math.PI * 2.2; g.lineTo(C + Math.cos(ae) * (re - R * 0.07) + Math.cos(a) * rr, C + Math.sin(ae) * (re - R * 0.07) + Math.sin(a) * rr); }
    }, 7);
  }
  // espiral do fruto no centro (três voltas) com folha
  groove(() => { g.beginPath(); for (let s = 0; s <= 160; s++) { const u = s / 160, a = u * Math.PI * 6, r = R * 0.04 + u * R * 0.36; const x = C + Math.cos(a) * r, y = C + Math.sin(a) * r * 0.92; if (!s) g.moveTo(x, y); else g.lineTo(x, y); } }, 9);
  groove(() => { g.beginPath(); g.ellipse(C + R * 0.06, C - R * 0.47, R * 0.07, R * 0.03, -0.5, 0, Math.PI * 2); }, 5);
  const t = texOf(c); t.anisotropy = 8; return t;
}
/** estandarte rubro com borda dourada, emblema do fruto e franja em V */
function bannerTexture() {
  const W = 256, H = 640, c = cv(W, H), g = c.getContext('2d');
  g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H - 70); g.lineTo(W / 2, H); g.lineTo(0, H - 70); g.closePath(); g.save(); g.clip();
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#5a0c12'); gr.addColorStop(0.5, '#9a1620'); gr.addColorStop(1, '#5a0c12');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.05})`; g.fillRect(Math.random() * W, 0, 2 + Math.random() * 5, H); }
  g.lineWidth = 12; g.strokeStyle = '#d9a640'; g.beginPath(); g.moveTo(12, 0); g.lineTo(12, H - 76); g.lineTo(W / 2, H - 12); g.lineTo(W - 12, H - 76); g.lineTo(W - 12, 0); g.stroke();
  g.lineWidth = 3; g.strokeStyle = '#ffe39a'; g.beginPath(); g.moveTo(28, 40); g.lineTo(W - 28, 40); g.stroke(); g.beginPath(); g.moveTo(28, H - 150); g.lineTo(W - 28, H - 150); g.stroke();
  // emblema: fruto redondo com espiral e folha
  const cx = W / 2, cy = H * 0.42, R = 78;
  g.lineWidth = 9; g.strokeStyle = '#e8b54c'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 8; g.beginPath(); for (let s = 0; s <= 120; s++) { const u = s / 120, a = u * Math.PI * 5, r = 6 + u * (R - 20); const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (!s) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
  g.fillStyle = '#e8b54c'; g.beginPath(); g.ellipse(cx + 22, cy - R - 14, 26, 10, -0.45, 0, Math.PI * 2); g.fill();
  g.lineWidth = 6; g.beginPath(); g.moveTo(cx, cy - R); g.lineTo(cx + 4, cy - R - 20); g.stroke();
  g.restore();
  return texOf(c);
}
/** nuvem cúmulo (sprite) */
function cloudTexture(seed) {
  const W = 512, H = 256, c = cv(W, H), g = c.getContext('2d'), r = rnd(seed);
  for (let i = 0; i < 26; i++) {
    const x = W * (0.15 + r() * 0.7), y = H * (0.45 + (r() - 0.5) * 0.35) - Math.sin((x / W) * Math.PI) * H * 0.18, rr = 40 + r() * 70;
    const gr = g.createRadialGradient(x, y - rr * 0.25, rr * 0.1, x, y, rr);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.55, 'rgba(236,242,252,0.75)'); gr.addColorStop(1, 'rgba(200,214,236,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
  }
  const sh = g.createLinearGradient(0, H * 0.4, 0, H); sh.addColorStop(0, 'rgba(150,170,205,0)'); sh.addColorStop(1, 'rgba(150,170,205,0.55)');
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(0, 0, W, H);
  return texOf(c);
}

// ---------------------------------------------------------------- céu
const SKY_V = 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; }';
const SKY_F = `uniform float uT; uniform vec3 uSun; varying vec3 vD;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
void main(){
  vec3 d = normalize(vD); float y = d.y;
  vec3 top = vec3(0.03,0.13,0.50), mid = vec3(0.10,0.34,0.80), hor = vec3(0.40,0.60,0.85), low = vec3(0.36,0.50,0.74);
  vec3 c = y > 0.0 ? mix(hor, mix(mid, top, smoothstep(0.15,0.75,y)), smoothstep(0.0,0.25,y)) : mix(hor, low, smoothstep(0.0,-0.25,y));
  float sun = max(0.0, dot(d, normalize(uSun))); c += vec3(1.0,0.92,0.75) * (pow(sun, 400.0)*3.0 + pow(sun, 12.0)*0.18);
  // nuvens: camada alta (projeção plana) e mar de nuvens abaixo do horizonte
  if (y > 0.02) {
    vec2 uv = d.xz / (y + 0.12) * 1.6 + vec2(uT*0.006, 0.0);
    float cl = smoothstep(0.52, 0.78, fbm(uv)); float sh = fbm(uv + vec2(0.06, 0.04));
    vec3 cc = mix(vec3(0.95), vec3(0.50,0.58,0.74), smoothstep(0.42, 0.85, sh));
    c = mix(c, cc, cl * smoothstep(0.02, 0.2, y) * 0.95);
  } else {
    vec2 uv = d.xz / (-y + 0.08) * 0.9 + vec2(uT*0.004, 0.0);
    float cl = smoothstep(0.35, 0.7, fbm(uv));
    c = mix(c, mix(vec3(0.62,0.72,0.86), vec3(0.92,0.94,0.98), cl), 0.45 + 0.5*cl);
  }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- água das cachoeiras
const FALL_V = 'varying vec2 vUv; varying float vFog; void main(){ vUv = uv; vec4 p = modelViewMatrix*vec4(position,1.0); vFog = -p.z; gl_Position = projectionMatrix*p; }';
const FALL_F = `uniform float uT; uniform vec3 uFog; uniform vec2 uFogR; varying vec2 vUv; varying float vFog;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  float s = n(vec2(vUv.x*18.0, vUv.y*3.0 + uT*2.4)) * 0.6 + n(vec2(vUv.x*40.0, vUv.y*6.0 + uT*3.6)) * 0.4;
  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
  float a = edge * mix(0.55, 0.95, s) * smoothstep(0.0, 0.35, vUv.y);
  vec3 c = mix(vec3(0.55,0.78,0.95), vec3(1.0), smoothstep(0.45, 0.8, s));
  c = mix(c, uFog, smoothstep(uFogR.x, uFogR.y, vFog));
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- peças
function rockMass({ rTop = 6, rBot = 1, h = 10, seg = 9, rows = 6, seed = 1, rough = 0.28, grass = 0x5f9a3a, rock = 0x8a8478 }) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, rows, false);
  const P = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); const top = v.y > h / 2 - 1e-3;
    const k = top ? 0.35 : 1, nn = noise3(v.x * 0.35 + seed, v.y * 0.35, v.z * 0.35) - 0.5;
    const rr = Math.hypot(v.x, v.z);
    if (rr > 1e-3) { const s = 1 + nn * rough * 2 * k; v.x *= s; v.z *= s; }
    if (!top) v.y += nn * h * 0.08; else v.y += nn * 0.5;
    P.setXYZ(i, v.x, v.y, v.z);
  }
  const r = rnd(seed), G = new THREE.Color(grass), R = new THREE.Color(rock);
  return paintFaces(g, (c, n, p) => {
    if (n.y > 0.55) c.copy(G).offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.08);
    else { const band = Math.sin(p.y * 1.7 + seed) * 0.04; c.copy(R).offsetHSL(0, 0, band + (r() - 0.5) * 0.08 - (p.y < 0 ? 0.04 : 0)); }
  });
}
function tree(x, y, z, s, seed, kind = 'round') {
  const r = rnd(seed), parts = [];
  parts.push(at(tinted(new THREE.CylinderGeometry(0.12, 0.2, 1.4, 5), 0x6b4a32, 0.1, seed), x, y + 0.7 * s, z, 0, s));
  if (kind === 'pine') for (let k = 0; k < 3; k++) parts.push(at(tinted(new THREE.ConeGeometry(1.0 - k * 0.22, 1.5, 7), 0x2f6e3a, 0.12, seed + k), x, y + (1.5 + k * 0.75) * s, z, r() * 3, s));
  else for (let k = 0; k < 3; k++) parts.push(at(tinted(new THREE.IcosahedronGeometry(0.85 - k * 0.12, 0), [0x4f8f3a, 0x5fa243, 0x3f7c34][k], 0.12, seed + k), x + (r() - 0.5) * 0.7 * s, y + (1.8 + k * 0.45) * s, z + (r() - 0.5) * 0.7 * s, r() * 3, s));
  return parts;
}
/** aqueduto: fileira de arcos em dois níveis, com trechos quebrados */
function aqueduct(n, span, H, depth, seed) {
  const r = rnd(seed), parts = [];
  const tier = (n, span, H, y0, broken) => {
    const shape = new THREE.Shape(); const W = n * span;
    shape.moveTo(0, 0);
    for (let i = 0; i < n; i++) { const x0 = i * span, pier = span * 0.22, rr = (span - pier * 2) / 2, spring = H * 0.55; shape.lineTo(x0 + pier, 0); shape.lineTo(x0 + pier, spring); shape.absarc(x0 + span / 2, spring, rr, Math.PI, 0, true); shape.lineTo(x0 + span - pier, 0); }
    shape.lineTo(W, 0);
    // topo quebrado
    let x = W; shape.lineTo(W, broken ? H * (0.6 + r() * 0.3) : H);
    while (x > 0) { x -= span * (0.25 + r() * 0.4); shape.lineTo(Math.max(0, x), broken && r() < 0.35 ? H * (0.7 + r() * 0.25) : H); }
    shape.lineTo(0, H);
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
    g.translate(-W / 2, y0, -depth / 2);
    return tinted(g, 0xb2a58f, 0.1, seed + y0);
  };
  parts.push(tier(n, span, H, 0, false));
  parts.push(tier(Math.max(2, n - 1), span * 0.75, H * 0.55, H, true));
  return merge(parts);
}
function column(h, r0, seed) {
  const g = new THREE.CylinderGeometry(r0 * 0.9, r0, h, 8, 3); const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) if (P.getY(i) > h / 2 - 1e-3) P.setY(i, h / 2 - noise3(P.getX(i) * 3 + seed, 0, P.getZ(i) * 3) * 0.6);
  return merge([tinted(g, 0xb8ab96, 0.08, seed), at(tinted(new THREE.BoxGeometry(r0 * 2.6, 0.35, r0 * 2.6), 0xa89b86, 0.05, seed), 0, -h / 2 + 0.17, 0)]);
}

// ---------------------------------------------------------------- cenário
export class Stage {
  constructor(scene, { renderer, fx = null, quality = 1, simple = false } = {}) {
    this.simple = simple; // mapa simples: plataforma, selo, borda baixa, céu e nuvens
    this.scene = scene; this.fx = fx; this.q = quality; this.t = 0; this.anim = [];
    const root = (this.root = new THREE.Group()); root.name = 'arena'; scene.add(root);
    const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0, ...o });
    this.mat = { rock: std({}), stone: std({ roughness: 0.85 }), leaf: std({ roughness: 0.8 }) };

    // céu e neblina de distância
    this.sunDir = new THREE.Vector3(-0.45, 0.75, 0.5).normalize();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { uT: { value: 0 }, uSun: { value: this.sunDir } } }));
    sky.renderOrder = -10; sky.frustumCulled = false; root.add(sky); this.sky = sky;
    scene.fog = new THREE.Fog(0xa9c8ec, 60, 340);
    scene.background = new THREE.Color(0xa9c8ec);

    // luzes: sol quente com sombra na plataforma, céu/chão
    const sun = (this.sun = new THREE.DirectionalLight(0xfff0d8, 3.0));
    sun.position.copy(this.sunDir).multiplyScalar(30); sun.target.position.set(0, 0, 0);
    sun.castShadow = true; sun.shadow.mapSize.set(quality >= 1 ? 2048 : 1024, quality >= 1 ? 2048 : 1024);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 5, far: 70 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
    root.add(sun, sun.target);
    root.add(new THREE.HemisphereLight(0xcfe4ff, 0x8a7c68, 1.25));

    this.buildPlatform();
    if (simple) this.buildClouds(10);
    else { this.buildBackdrop(); this.buildFar(); }
  }

  // ---------------------------------------------------------------- plataforma (simétrica: a câmera olha ao longo da linha da luta)
  buildPlatform() {
    const root = this.root, F = floorTextures(), PX = 16.2, PZ = 9.3;
    F.map.repeat.set((PX * 2) / 7, (PZ * 2) / 7); F.bump.repeat.copy(F.map.repeat);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(PX * 2, PZ * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: F.map, bumpMap: F.bump, bumpScale: 2.2, roughness: 0.88, metalness: 0.02, color: 0xd8dbe6 }));
    floor.receiveShadow = true; root.add(floor);
    // a arena é uma plataforma suspensa: laje grossa e rocha embaixo
    const under = [tinted(new THREE.BoxGeometry(PX * 2, 3, PZ * 2), 0x6e7280, 0.08, 6)]; under[0].translate(0, -1.51, 0);
    if (!this.simple) { const rk = rockMass({ rTop: 18, rBot: 2.5, h: 22, seed: 61, rough: 0.22 }); rk.scale(1, 1, 0.62); rk.translate(0, -14, 0); under.push(rk); }
    root.add(new THREE.Mesh(merge(under), this.mat.rock));
    // selo dourado gravado no centro
    const seal = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 9.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: sealTexture(), transparent: true, metalness: 0.85, roughness: 0.32, emissive: 0x7a5414, emissiveIntensity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    seal.material.emissiveMap = seal.material.map; seal.position.set(0, 0.004, 0); seal.receiveShadow = true; seal.renderOrder = 1; root.add(seal);
    this.seal = seal;

    this.banners = []; this.braziers = []; this.falls = [];
    this.fireCol = { edge: new THREE.Color(0xff3a08), body: new THREE.Color(0xff8c1e), core: new THREE.Color(0xfff0b8), ember: new THREE.Color(0xffb040) };
    if (this.simple) { // borda baixa contínua com friso dourado: limpa e leve
      const BX = 15.6, BZ = 8.7, parts = [];
      for (const [x, z, L, ry] of [[0, -BZ, BX * 2 + 0.6, 0], [0, BZ, BX * 2 + 0.6, 0], [-BX, 0, BZ * 2, Math.PI / 2], [BX, 0, BZ * 2, Math.PI / 2]]) {
        parts.push(at(tinted(new THREE.BoxGeometry(L, 0.42, 0.6), 0x8b8e98, 0.04, 1), x, 0.21, z, ry));
        parts.push(at(tinted(new THREE.BoxGeometry(L, 0.06, 0.64), 0xc8a050, 0.02, 2), x, 0.45, z, ry));
      }
      const m = new THREE.Mesh(merge(parts), this.mat.stone); m.castShadow = m.receiveShadow = true; root.add(m);
      return;
    }
    // balaustrada nos quatro lados
    const WX = 15.6, WZ = 8.7, parts = [], posts = [], inst = [];
    const wall = (x0, z0, x1, z1) => {
      const L = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      parts.push(at(tinted(new THREE.BoxGeometry(L, 0.32, 0.62), 0x8b8e98, 0.05, 1), cx, 0.16, cz, ang));
      parts.push(at(tinted(new THREE.BoxGeometry(L, 0.2, 0.5), 0x9a9da8, 0.05, 2), cx, 1.08, cz, ang));
      const n = Math.floor(L / 0.34);
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; inst.push([x0 + (x1 - x0) * u, z0 + (z1 - z0) * u, ang]); }
      const np = Math.max(2, Math.round(L / 3.4) + 1);
      for (let i = 0; i < np; i++) { const u = i / (np - 1); posts.push([x0 + (x1 - x0) * u, z0 + (z1 - z0) * u, ang]); }
    };
    wall(-WX, -WZ, WX, -WZ); wall(-WX, WZ, WX, WZ); wall(-WX, -WZ, -WX, WZ); wall(WX, -WZ, WX, WZ);
    for (const [x, z, a] of posts) { parts.push(at(tinted(new THREE.BoxGeometry(0.5, 1.25, 0.66), 0x858893, 0.06, 4), x, 0.62, z, a)); parts.push(at(tinted(new THREE.BoxGeometry(0.62, 0.14, 0.78), 0x9a9da8, 0.04, 5), x, 1.3, z, a)); }
    const wallMesh = new THREE.Mesh(merge(parts), this.mat.stone); wallMesh.castShadow = wallMesh.receiveShadow = true; root.add(wallMesh);
    const bal = new THREE.LatheGeometry([[0.0, 0], [0.11, 0], [0.11, 0.06], [0.07, 0.12], [0.1, 0.3], [0.13, 0.42], [0.07, 0.56], [0.09, 0.62], [0.11, 0.66], [0, 0.66]].map(([x, y]) => new THREE.Vector2(x, y)), 7);
    const bm = new THREE.InstancedMesh(tinted(bal, 0x979aa5, 0.05, 7), this.mat.stone, inst.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion();
    inst.forEach(([x, z, a], i) => { M.compose(new THREE.Vector3(x, 0.32, z), Q.setFromEuler(new THREE.Euler(0, a, 0)), new THREE.Vector3(1, 1, 1)); bm.setMatrixAt(i, M); });
    bm.castShadow = true; bm.receiveShadow = true; root.add(bm);

    // pilares com estandartes (virados para dentro) e braseiros
    const bannerTex = bannerTexture(), pil = [];
    this.banners = [];
    const pillar = (x, z, ry) => {
      const nx = Math.sin(ry), nz = Math.cos(ry);
      pil.push(at(tinted(new THREE.BoxGeometry(1.0, 6.2, 1.0), 0x8f8b84, 0.07, 9 + x + z), x, 3.1, z));
      pil.push(at(tinted(new THREE.BoxGeometry(1.3, 0.4, 1.3), 0x9e9a92, 0.05, 10 + x), x, 6.3, z));
      pil.push(at(tinted(new THREE.BoxGeometry(1.25, 0.5, 1.25), 0x7f7b74, 0.05, 11 + x), x, 0.25, z));
      pil.push(at(tinted(new THREE.BoxGeometry(1.6, 0.12, 0.12), 0x3a2a1c, 0.05, 12), x + nx * 0.6, 5.6, z + nz * 0.6, ry));
      const g = new THREE.PlaneGeometry(1.35, 3.4, 6, 14); g.translate(0, -1.7, 0);
      const b = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: bannerTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 }));
      b.position.set(x + nx * 0.62, 5.55, z + nz * 0.62); b.rotation.y = ry; b.castShadow = true; root.add(b);
      this.banners.push({ m: b, base: g.attributes.position.array.slice(), ph: x * 0.7 + z });
    };
    for (const s of [-1, 1]) { pillar(s * WX, -3.6, -s * Math.PI / 2); pillar(s * WX, 3.6, -s * Math.PI / 2); pillar(s * 7.6, -WZ, 0); pillar(s * 7.6, WZ, Math.PI); }
    const pm = new THREE.Mesh(merge(pil), this.mat.stone); pm.castShadow = pm.receiveShadow = true; root.add(pm);
    this.braziers = [];
    const bowl = new THREE.LatheGeometry([[0, 0], [0.18, 0], [0.22, 0.12], [0.16, 0.2], [0.45, 0.42], [0.55, 0.62], [0.5, 0.64], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
    const bronze = new THREE.MeshStandardMaterial({ color: 0x5a4632, metalness: 0.75, roughness: 0.45, flatShading: true });
    const coal = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a22).multiplyScalar(2.2) });
    const addBrazier = (x, y, z, s, tall) => {
      const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s);
      if (tall) { const ped = new THREE.Mesh(merge([tinted(new THREE.CylinderGeometry(0.28, 0.4, 1.5, 8), 0x8a8780, 0.05, 31), at(tinted(new THREE.BoxGeometry(1, 0.25, 1), 0x7c7972, 0.05, 32), 0, -0.75, 0)]), this.mat.stone); ped.position.y = 0.75; ped.castShadow = true; g.add(ped); }
      const b = new THREE.Mesh(bowl, bronze); b.position.y = tall ? 1.5 : 0; b.castShadow = true; g.add(b);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 10), coal); c.position.y = (tall ? 1.5 : 0) + 0.58; g.add(c);
      this.root.add(g);
      this.braziers.push({ p: new THREE.Vector3(x, y + ((tall ? 1.5 : 0) + 0.62) * s, z), s, acc: 0 });
    };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBrazier(sx * 13.4, 0, sz * 6.6, 1.15, true);
    for (const sx of [-1, 1]) { addBrazier(sx * WX, 1.37, 0, 0.6, false); addBrazier(sx * 3.2, 1.37, -WZ, 0.6, false); addBrazier(sx * 3.2, 1.37, WZ, 0.6, false); }
    this.fireCol = { edge: new THREE.Color(0xff3a08), body: new THREE.Color(0xff8c1e), core: new THREE.Color(0xfff0b8), ember: new THREE.Color(0xffb040) };
  }

  /** só nuvens em volta e abaixo (mapa simples) */
  buildClouds(n) {
    const r = rnd(505), ct = [cloudTexture(1), cloudTexture(2), cloudTexture(3)];
    this.clouds = [];
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct[i % 3], transparent: true, opacity: 0.85, depthWrite: false }));
      const a = (i / n) * 6.28 + r() * 0.4, d = 90 + r() * 120, y = i % 3 === 0 ? -18 - r() * 10 : 10 + r() * 30, w = 34 + r() * 40;
      s.position.set(Math.cos(a) * d, y, Math.sin(a) * d); s.scale.set(w, w * 0.45, 1); this.root.add(s); this.clouds.push(s);
    }
  }

  // ---------------------------------------------------------------- falésias, ruínas e cachoeiras em volta (360°)
  buildBackdrop() {
    const rocks = [], leaves = [], stones = [], r = rnd(77);
    const tops = [];
    const mass = (x, yTop, z, R, h, seed) => { const g = rockMass({ rTop: R, rBot: R * 0.6, h, seed }); g.translate(x, yTop - h / 2, z); rocks.push(g); tops.push([x, yTop, z, R]); };
    // anel de falésias abaixo do nível da arena (as pontas ±X ficam mais longe para abrir a vista)
    mass(44, -3, -34, 12, 24, 3); mass(46, -2, 34, 13, 26, 5); mass(-44, -3, 34, 12, 24, 7); mass(-46, -1, -36, 14, 28, 9);
    mass(6, -5, -44, 10, 24, 11); mass(-10, -4, 46, 11, 24, 13); mass(18, -6, 48, 9, 22, 15); mass(-20, -6, -48, 9, 22, 17);
    mass(78, 1, -14, 13, 30, 19); mass(-80, 0, 12, 14, 30, 21); mass(-74, -2, -22, 10, 26, 23);
    for (const [x, y, z, R] of tops) for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = R * (0.3 + r() * 0.55); leaves.push(...tree(x + Math.cos(a) * d, y, z + Math.sin(a) * d, 0.9 + r() * 0.9, i * 13 + x + z, r() < 0.4 ? 'pine' : 'round')); }
    // ruínas: aquedutos e colunas
    const aq = (n, span, H, d, seed, ry, x, y, z) => { const g = aqueduct(n, span, H, d, seed); g.rotateY(ry); g.translate(x, y, z); stones.push(g); };
    aq(5, 3.2, 6, 1.4, 21, 0.9, 44, -3, -30); aq(4, 3.6, 7, 1.6, 23, -0.6, -46, -1, -32); aq(6, 3.4, 7, 1.6, 25, Math.PI / 2 + 0.2, -80, 0, 8);
    aq(3, 3.0, 5, 1.2, 27, 0.3, 48, -2, 30); aq(4, 3.2, 6, 1.4, 29, Math.PI / 2 - 0.3, 78, 1, -18);
    for (const [x, y, z, h] of [[40, -3, -26, 6], [50, -3, -38, 8], [42, -2, 28, 7], [-40, -3, 30, 9], [-50, -1, -30, 5], [74, 1, -6, 7], [-76, 0, 18, 8], [-72, 0, 4, 5]]) { const g = column(h, 0.55, x * 7 + z); g.translate(x, y + h / 2, z); stones.push(g); }
    const rm = new THREE.Mesh(merge(rocks), this.mat.rock); rm.receiveShadow = true; this.root.add(rm);
    this.root.add(new THREE.Mesh(merge(leaves), this.mat.leaf));
    this.root.add(new THREE.Mesh(merge(stones), this.mat.stone));
    // cachoeiras das falésias
    this.falls = [];
    this.fall(66, 0.6, -8, 3, 30, -Math.PI / 2 + 0.3); this.fall(-68, -0.4, 14, 3.2, 30, Math.PI / 2 - 0.2); this.fall(36, -2.4, 26, 2.4, 26, 0.6 + Math.PI); this.fall(-36, -2.4, -28, 2.4, 26, 0.5);
  }
  fall(x, y, z, w, h, ry) {
    const g = new THREE.PlaneGeometry(w, h, 1, 8); g.translate(0, -h / 2, 0);
    const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const v = -P.getY(i) / h; P.setZ(i, Math.pow(v, 0.6) * 1.6); }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: FALL_V, fragmentShader: FALL_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uFog: { value: new THREE.Color(0xa9c8ec) }, uFogR: { value: new THREE.Vector2(60, 340) } } }));
    m.position.set(x, y, z); m.rotation.y = ry; this.root.add(m); this.falls.push(m.material);
    const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.mistTex ||= cloudTexture(99), transparent: true, opacity: 0.55, depthWrite: false }));
    mist.position.set(x, y - h * 0.75, z); mist.scale.set(w * 4, w * 2, 1); this.root.add(mist);
    return m;
  }

  // ---------------------------------------------------------------- ilhas flutuantes, árvore do anel (+X) e nuvens
  buildFar() {
    const rocks = [], leaves = [], r = rnd(303);
    const isl = (x, y, z, R, H, seed, trees = 6) => {
      const g = rockMass({ rTop: R, rBot: R * 0.08, h: H, seed, rough: 0.32 }); g.translate(x, y - H / 2, z); rocks.push(g);
      for (let i = 0; i < trees; i++) { const a = r() * 6.28, d = R * (0.2 + r() * 0.6); leaves.push(...tree(x + Math.cos(a) * d, y + 0.1, z + Math.sin(a) * d, 1 + r() * 1.3, seed * 9 + i, r() < 0.3 ? 'pine' : 'round')); }
    };
    isl(110, 10, -46, 9, 16, 31, 7); isl(104, 14, 44, 8, 14, 33, 6); isl(-110, 12, -40, 11, 18, 35, 8); isl(-118, 16, 46, 10, 16, 37, 8);
    isl(150, 22, -70, 7, 12, 39, 4); isl(-150, 24, 70, 8, 13, 41, 5); isl(-160, 8, -10, 14, 20, 43, 9); isl(20, 14, -120, 9, 14, 47, 6); isl(-30, 16, 120, 9, 14, 49, 6);
    // ilha da árvore gigante (+X)
    const cx = 175, cy = 6, cz = -6;
    isl(cx, cy, cz, 24, 28, 45, 10);
    const rm = new THREE.Mesh(merge(rocks), this.mat.rock); this.root.add(rm);
    this.fall(104, 9.8, -40, 2.4, 34, -Math.PI / 2); this.fall(-104, 11.8, -36, 2.4, 34, Math.PI / 2); this.fall(158, 5.8, -14, 3.6, 44, -Math.PI / 2); this.fall(160, 5.8, 6, 2.6, 40, -Math.PI / 2 + 0.2); this.fall(-150, 7.8, -4, 3, 36, Math.PI / 2);
    // árvore gigante: tronco torcido e copa violeta-azulada em cachos
    const tp = [];
    for (let k = 0; k < 5; k++) { const g = new THREE.CylinderGeometry(1.4 - k * 0.2, 2.2 - k * 0.25, 5, 7); g.rotateZ((r() - 0.5) * 0.25); g.translate(cx + (r() - 0.5) * 1, cy + 2.5 + k * 4.2, cz); tp.push(tinted(g, 0x5c4a5e, 0.1, k)); }
    for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.28, g = new THREE.CylinderGeometry(0.4, 0.9, 9, 5); g.translate(0, 4.5, 0); g.rotateZ(0.9 + r() * 0.4); g.rotateY(a); g.translate(cx, cy + 14 + r() * 4, cz); tp.push(tinted(g, 0x5c4a5e, 0.1, 9 + k)); }
    const cols = [0x6a6fd8, 0x8a68d0, 0x5a86d6, 0x7c5fc4, 0x9a7ae0];
    for (let k = 0; k < 22; k++) { const a = r() * 6.28, d = r() * 13, g = new THREE.IcosahedronGeometry(4 + r() * 3.5, 1); g.translate(cx + Math.cos(a) * d * 0.6, cy + 22 + r() * 6 - d * 0.25, cz + Math.sin(a) * d); tp.push(tinted(g, cols[k % cols.length], 0.14, 50 + k)); }
    this.root.add(new THREE.Mesh(merge(tp), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, emissive: 0x2a1f55, emissiveIntensity: 0.4, fog: false })));
    leaves.length && this.root.add(new THREE.Mesh(merge(leaves), this.mat.leaf));
    // anel de luz em volta da copa (de frente para a arena)
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc8f0).multiplyScalar(2.4), fog: false, transparent: true, opacity: 0.95 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(19, 0.22, 6, 96), ringMat); ring.position.set(cx, cy + 26, cz); ring.rotation.set(Math.PI / 2 - 0.16, 0, 0); ring.rotation.order = 'YXZ'; ring.rotation.y = -Math.PI / 2; this.root.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(21, 0.1, 4, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xa8d8ff).multiplyScalar(2), fog: false, transparent: true, opacity: 0.7 })); ring2.position.copy(ring.position); ring2.rotation.copy(ring.rotation); this.root.add(ring2);
    this.rings = [ring, ring2];
    // faíscas do anel
    const n = 160, pos = new Float32Array(n * 3); this.sparkA = new Float32Array(n);
    for (let i = 0; i < n; i++) this.sparkA[i] = r() * 6.28;
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: new THREE.Color(0xffe0ff).multiplyScalar(2.2), size: 0.9, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
    this.sparks.frustumCulled = false; this.root.add(this.sparks); this.sparkC = ring.position.clone();
    // nuvens em camadas (sprites), em volta e abaixo da plataforma
    const ct = [cloudTexture(1), cloudTexture(2), cloudTexture(3)];
    this.clouds = [];
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct[i % 3], transparent: true, opacity: 0.9, depthWrite: false }));
      const a = r() * 6.28, d = 70 + r() * 150, y = i < 10 ? -16 - r() * 12 : 8 + r() * 34, w = 30 + r() * 40;
      s.position.set(Math.cos(a) * d, y, Math.sin(a) * d); s.scale.set(w, w * 0.45, 1); this.root.add(s); this.clouds.push(s);
    }
  }

  /** animação do cenário: água, estandartes, anel, faíscas, nuvens e fogo dos braseiros */
  update(dt) {
    this.t += dt; const t = this.t;
    this.sky.material.uniforms.uT.value = t;
    for (const m of this.falls) m.uniforms.uT.value = t;
    for (const b of this.banners) {
      const P = b.m.geometry.attributes.position, B = b.base;
      for (let i = 0; i < P.count; i++) { const y = -B[i * 3 + 1] / 3.4; P.setZ(i, B[i * 3 + 2] + Math.sin(t * 1.8 + y * 3.2 + b.ph + B[i * 3] * 1.5) * 0.09 * y); }
      P.needsUpdate = true;
    }
    if (this.rings) { this.rings[0].rotation.z = t * 0.05; this.rings[1].rotation.z = -t * 0.03; }
    const sp = this.sparks?.geometry.attributes.position, C = this.sparkC;
    if (sp) for (let i = 0; i < this.sparkA.length; i++) { const a = this.sparkA[i] + t * (0.05 + (i % 7) * 0.008), R = 18.5 + Math.sin(i * 1.7 + t) * 1.6; const x = Math.cos(a) * R, z = Math.sin(a) * R; sp.setXYZ(i, C.x + x, C.y + Math.sin(i * 3.1 + t * 0.8) * 0.8 + x * 0.16, C.z + z); }
    if (sp) sp.needsUpdate = true;
    for (const c of this.clouds) { c.position.x += dt * 0.6; if (c.position.x > 220) c.position.x = -220; }
    // fogo: chamas e brasas no sistema de efeitos (aditivo, com bloom)
    const fx = this.fx; if (!fx || dt <= 0) return;
    const F = this.fireCol;
    for (const b of this.braziers) {
      b.acc += dt * 34 * this.q * b.s;
      while (b.acc >= 1) {
        b.acc--;
        const p = b.p.clone(); p.x += (Math.random() - 0.5) * 0.5 * b.s; p.z += (Math.random() - 0.5) * 0.5 * b.s;
        fx.part({ p, v: new THREE.Vector3((Math.random() - 0.5) * 0.3, 1.4 + Math.random() * 1.1, (Math.random() - 0.5) * 0.3), s: 0.42 * b.s, s1: 0.12 * b.s, ttl: 0.45 + Math.random() * 0.3, a: 1.6, k: PK.flame, edge: F.edge, body: F.body, core: F.core, drag: 1.5, g: -1.2, turb: 1.4 });
        if (Math.random() < 0.12) fx.part({ p: p.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.8 + Math.random() * 1.5, (Math.random() - 0.5) * 0.6), s: 0.035, ttl: 1 + Math.random() * 0.8, a: 2, k: PK.spark, edge: F.ember, body: F.ember, core: F.core, drag: 0.6, g: -0.4, turb: 2.4, st: 0.03 });
      }
      if (Math.random() < dt * 8) fx.part({ p: b.p.clone().setY(b.p.y + 0.25 * b.s), s: 1.3 * b.s, s1: 1.5 * b.s, ttl: 0.25, a: 0.35, k: PK.glow, edge: F.body, body: F.body, core: F.core });
    }
  }
}
