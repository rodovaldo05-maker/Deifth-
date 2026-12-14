// Materiais PBR com detalhe procedural triplanar (linhas de painel, rebites, desgaste) em espaço de objeto.
// O relevo usa derivadas de tela da altura triplanar (funciona em qualquer geometria, sem UV dedicada).
import * as THREE from 'three';

let _panelTex = null, _grimeTex = null, _hexTex = null;

function makeCanvas(n) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }

// Textura de altura/aspereza tileável: canal R = altura (linhas de painel), G = aspereza, B = sujeira
export function panelTexture() {
  if (_panelTex) return _panelTex;
  const n = 512, c = makeCanvas(n), g = c.getContext('2d');
  const img = g.createImageData(n, n), d = img.data;
  // base
  const H = new Float32Array(n * n), R = new Float32Array(n * n), G = new Float32Array(n * n);
  H.fill(0.6); R.fill(0.5);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // linhas de painel: grade irregular recursiva
  const lines = [];
  function split(x0, y0, x1, y1, depth) {
    const w = x1 - x0, h = y1 - y0;
    if (depth > 4 || (w < 70 && h < 70) || (depth > 1 && rnd() < 0.25)) { lines.push([x0, y0, x1, y1]); return; }
    if (w > h) { const s = Math.round(x0 + w * (0.3 + rnd() * 0.4)); split(x0, y0, s, y1, depth + 1); split(s, y0, x1, y1, depth + 1); }
    else { const s = Math.round(y0 + h * (0.3 + rnd() * 0.4)); split(x0, y0, x1, s, depth + 1); split(x0, s, x1, y1, depth + 1); }
  }
  split(0, 0, n, n, 0);
  const set = (x, y, v, arr, mode) => { x = (x + n) % n; y = (y + n) % n; const i = y * n + x; arr[i] = mode === 'min' ? Math.min(arr[i], v) : mode === 'max' ? Math.max(arr[i], v) : v; };
  for (const [x0, y0, x1, y1] of lines) {
    // painel levemente elevado ou rebaixado
    const lift = (rnd() - 0.5) * 0.12, rough = 0.42 + rnd() * 0.2;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y % n) * n + (x % n); H[i] = 0.6 + lift; R[i] = rough; }
    // sulcos
    for (let x = x0; x < x1; x++) { set(x, y0, 0.08, H, 'min'); set(x, y0 + 1, 0.25, H, 'min'); }
    for (let y = y0; y < y1; y++) { set(x0, y, 0.08, H, 'min'); set(x0 + 1, y, 0.25, H, 'min'); }
    // rebites nos cantos
    if (x1 - x0 > 40 && y1 - y0 > 40 && rnd() < 0.6) for (const [cx, cy] of [[x0 + 7, y0 + 7], [x1 - 7, y0 + 7], [x0 + 7, y1 - 7], [x1 - 7, y1 - 7]])
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 4) set(cx + dx, cy + dy, 0.85 - (dx * dx + dy * dy) * 0.04, H, 'max');
    // ranhuras de ventilação ocasionais
    if (x1 - x0 > 90 && y1 - y0 > 50 && rnd() < 0.18) {
      const vx = x0 + 15, vy = y0 + 15;
      for (let k = 0; k < 5; k++) for (let x = vx; x < vx + 40; x++) { set(x, vy + k * 6, 0.2, H, 'min'); set(x, vy + k * 6 + 1, 0.3, H, 'min'); }
    }
  }
  // sujeira e arranhões
  for (let k = 0; k < 900; k++) {
    const x = (rnd() * n) | 0, y = (rnd() * n) | 0, len = 3 + rnd() * 18, a = rnd() * Math.PI;
    for (let t = 0; t < len; t++) set((x + Math.cos(a) * t) | 0, (y + Math.sin(a) * t) | 0, 0.25 + rnd() * 0.3, G, 'max');
  }
  for (let i = 0; i < n * n; i++) G[i] = Math.max(G[i], rnd() * 0.12);
  for (let i = 0; i < n * n; i++) { d[i * 4] = H[i] * 255; d[i * 4 + 1] = R[i] * 255; d[i * 4 + 2] = G[i] * 255; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  _panelTex = new THREE.CanvasTexture(c);
  _panelTex.wrapS = _panelTex.wrapT = THREE.RepeatWrapping;
  _panelTex.colorSpace = THREE.NoColorSpace;
  _panelTex.anisotropy = 4;
  return _panelTex;
}

// Armadura de placas hexagonais (folhas Vanguard v3): R = altura (placa / sulco), G = aspereza por placa,
// B = sujeira. Grade de hexágonos de topo plano, 8 colunas x 7 linhas, tileável (leve ajuste vertical).
export function hexTexture() {
  if (_hexTex) return _hexTex;
  const n = 512, c = makeCanvas(n), g = c.getContext('2d');
  const img = g.createImageData(n, n), d = img.data;
  const cols = 8, rows = 7, dx = n / cols, hy = n / rows, r = dx / 1.5, a = hy / 2;
  let seed = 19; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const lift = [], rough = [], bolt = [];
  for (let i = 0; i < cols * rows; i++) { lift.push((rnd() - 0.5) * 0.16); rough.push(0.35 + rnd() * 0.3); bolt.push(rnd() < 0.22); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let best = 1e9, bi = 0, bx = 0, by = 0;
    for (let ci = -1; ci <= cols; ci++) for (let rj = -1; rj <= rows; rj++) {
      const cx = ci * dx, cy = rj * hy + (((ci % 2) + 2) % 2 ? hy / 2 : 0);
      const ex = x - cx, ey = y - cy, e = ex * ex + ey * ey;
      if (e < best) { best = e; bi = ((ci + cols) % cols) * rows + ((rj + rows) % rows); bx = ex; by = ey; }
    }
    const ax = Math.abs(bx), ay = Math.abs(by);
    const hd = Math.max(ay, ax * 0.866 + ay * 0.5);  // distância hexagonal (topo plano)
    const edge = a - hd;                              // px até a borda
    let h = 0.6 + lift[bi];
    if (edge < 1.2) h = 0.06; else if (edge < 2.6) h = 0.22; else if (edge < 4.5) h = 0.6 + lift[bi] - 0.08; // chanfro
    if (bolt[bi] && bx * bx + by * by < 5) h = 0.85;
    const i = (y * n + x) * 4;
    d[i] = h * 255; d[i + 1] = rough[bi] * 255; d[i + 2] = (edge < 3 ? 0.35 : rnd() * 0.1) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  _hexTex = new THREE.CanvasTexture(c);
  _hexTex.wrapS = _hexTex.wrapT = THREE.RepeatWrapping;
  _hexTex.colorSpace = THREE.NoColorSpace; _hexTex.anisotropy = 4;
  return _hexTex;
}

// Injeta triplanar no MeshStandardMaterial
export function hardSurface(params, detail = {}) {
  const mat = detail.physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
  const tex = detail.tex || panelTexture();
  const scale = detail.scale ?? 2.2;     // repetições por metro
  const bump = detail.bump ?? 0.012;
  const grime = detail.grime ?? 0.35;
  const roughVar = detail.roughVar ?? 0.35;
  const lines = detail.lines ?? 1; // 0 = sem linhas de painel (peças com emendas geométricas reais)
  mat.userData.detail = { tex, scale, bump, grime };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPanel = { value: tex };
    sh.uniforms.uPanelScale = { value: scale };
    sh.uniforms.uBump = { value: bump };
    sh.uniforms.uGrime = { value: grime };
    sh.uniforms.uRoughVar = { value: roughVar };
    sh.uniforms.uLines = { value: lines };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;\nvarying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;\nvObjN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vObjPos; varying vec3 vObjN;
uniform sampler2D uPanel; uniform float uPanelScale; uniform float uBump; uniform float uGrime; uniform float uRoughVar; uniform float uLines;
vec3 triW(){ vec3 w = pow(abs(normalize(vObjN)), vec3(4.0)); return w / (w.x + w.y + w.z + 1e-5); }
vec4 triSample(){ vec3 w = triW(); vec3 p = vObjPos * uPanelScale;
  return texture2D(uPanel, p.yz) * w.x + texture2D(uPanel, p.xz) * w.y + texture2D(uPanel, p.xy) * w.z; }
vec3 hsPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
  vec3 vSigmaX = normalize(dFdx(surf_pos)); vec3 vSigmaY = normalize(dFdy(surf_pos)); vec3 vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN); vec3 R2 = cross(vN, vSigmaX); float fDet = dot(vSigmaX, R1) * faceDirection;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2); return normalize(abs(fDet) * surf_norm - vGrad); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
vec4 hsT = triSample();
diffuseColor.rgb *= mix(1.0, 0.55 + 0.45 * smoothstep(0.05, 0.5, hsT.r), 0.85 * uLines);
diffuseColor.rgb *= 1.0 - hsT.b * uGrime;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * (1.0 + (hsT.g - 0.5) * uRoughVar * 2.0) + hsT.b * 0.25, 0.04, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float hH = mix(0.6, hsT.r, uLines) + hsT.b * 0.15; vec2 dH = vec2(dFdx(hH), dFdy(hH)) * uBump * 60.0; normal = hsPerturb(-vViewPosition, normal, dH, faceDirection); }`);
  };
  mat.customProgramCacheKey = () => (detail.tex ? 'hx_' : 'hs_') + scale + '_' + bump + '_' + grime + '_' + lines + (detail.physical ? '_ph' : '');
  return mat;
}

// Conjunto de materiais de um chassis
export function mechMaterials(colors, coreColor, opts = {}) {
  if (opts.hero) return heroMaterials(colors, coreColor);
  const m = {
    main: hardSurface({ color: colors.main, roughness: 0.4, metalness: 0.18 }, { grime: 0.28 }),
    sec: hardSurface({ color: colors.sec, roughness: 0.36, metalness: 0.3 }, { grime: 0.3 }),
    struct: hardSurface({ color: colors.struct, roughness: 0.48, metalness: 0.75 }, { grime: 0.4, scale: 3 }),
    joint: hardSurface({ color: 0x3b3e44, roughness: 0.32, metalness: 0.92 }, { grime: 0.25, scale: 4, bump: 0.006 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: 0.14, metalness: 1.0 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.7, metalness: 0.4 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.85, metalness: 0.05 }),
    extra: hardSurface({ color: colors.extra, roughness: 0.4, metalness: 0.3 }),
    emis: new THREE.MeshStandardMaterial({ color: 0x220800, emissive: coreColor, emissiveIntensity: 3.2, roughness: 0.4, metalness: 0.1 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x1a0a00, emissive: coreColor, emissiveIntensity: 4.0, roughness: 0.2, metalness: 0.1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.08, metalness: 0.9 }),
  };
  m.emisBase = 3.2; m.visorBase = 4.0;
  return m;
}

// Materiais dos modelos dedicados: pintura com verniz (clearcoat) nas armaduras, metal escovado
// nas estruturas, detalhe triplanar mais sutil (as peças já têm geometria real de painel).
function heroMaterials(colors, coreColor) {
  const paint = (color, rough, metal, extra = {}) => hardSurface({ color, roughness: rough, metalness: metal, clearcoat: 0.65, clearcoatRoughness: 0.22, ...extra }, { physical: true, scale: 1.4, bump: 0.004, grime: 0.12, roughVar: 0.3, lines: 0 });
  const m = {
    main: paint(colors.main, 0.34, 0.12),
    sec: paint(colors.sec, 0.32, 0.22),
    gray: hardSurface({ color: 0x7c828c, roughness: 0.36, metalness: 0.6 }, { scale: 2.2, bump: 0.005, grime: 0.18, lines: 0.25 }),
    graphite: hardSurface({ color: 0x4a4e57, roughness: 0.38, metalness: 0.72 }, { scale: 2.6, bump: 0.006, grime: 0.22, lines: 0.35 }),
    struct: hardSurface({ color: colors.struct, roughness: 0.44, metalness: 0.78 }, { grime: 0.28, scale: 3.2, bump: 0.008, lines: 0.6 }),
    joint: hardSurface({ color: 0x34373d, roughness: 0.28, metalness: 0.95 }, { grime: 0.2, scale: 5, bump: 0.004 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.12, metalness: 1.0 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.6, metalness: 0.5 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.85, metalness: 0.05 }),
    extra: paint(colors.extra, 0.36, 0.3),
    // armadura interna preta em placas hexagonais (folhas Vanguard v3)
    hex: hardSurface({ color: colors.hex ?? 0x2e3036, roughness: 0.34, metalness: 0.58 }, { tex: hexTexture(), scale: 2.7, bump: 0.02, grime: 0.12, roughVar: 0.5, lines: 1 }),
    emis: new THREE.MeshStandardMaterial({ color: 0x220800, emissive: coreColor, emissiveIntensity: 3.4, roughness: 0.4, metalness: 0.1 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x1a0a00, emissive: coreColor, emissiveIntensity: 4.2, roughness: 0.2, metalness: 0.1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x07080b, roughness: 0.05, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.05 }),
  };
  m.emisBase = 3.4; m.visorBase = 4.2;
  return m;
}

// Material emissivo aditivo para chamas, rastros, telegráficos
export function glowMaterial(color, opacity = 1, extra = {}) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, ...extra });
}

// ---------- texturas do cenário (procedurais, tileáveis, ruído fractal) ----------
// Famílias com leitura distinta (ref_mapa_invokar_v1): piso metálico frio com linhas de energia,
// rocha basáltica escura, blocos de ruína em arenito quente, grama verde saturada.
// O relevo é derivado da luminância no shader triplanar da arena (sulcos escuros = baixos).
function vnoise(n, cells, seed) {
  // ruído de valor periódico (cells x cells) amostrado em n x n, interpolação suave
  let sd = seed; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const G = new Float32Array(cells * cells); for (let i = 0; i < G.length; i++) G[i] = rnd();
  const out = new Float32Array(n * n), k = cells / n;
  for (let y = 0; y < n; y++) {
    const fy = y * k, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % cells;
    for (let x = 0; x < n; x++) {
      const fx = x * k, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cells;
      const a = G[y0 * cells + x0], b = G[y0 * cells + x1], c = G[y1 * cells + x0], d = G[y1 * cells + x1];
      out[y * n + x] = (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
    }
  }
  return out;
}
function fbm(n, base, oct, seed, gain = 0.5) {
  const out = new Float32Array(n * n); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) { const v = vnoise(n, base << o, seed + o * 101); for (let i = 0; i < out.length; i++) out[i] += v[i] * amp; tot += amp; amp *= gain; }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp1 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function terrainTexture(kind = 'stone', n = 512) {
  const c = makeCanvas(n), g = c.getContext('2d');
  const img = g.createImageData(n, n), d = img.data;
  let seed = { stone: 11, grass: 23, rock: 37, metal: 53, block: 71 }[kind] || 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const put = (i, col, h) => { d[i * 4] = clamp1(col[0]) * 255; d[i * 4 + 1] = clamp1(col[1]) * 255; d[i * 4 + 2] = clamp1(col[2]) * 255; d[i * 4 + 3] = 255; void h; }; // relevo = luminância no shader (alfa < 1 perderia cor no canvas)
  if (kind === 'metal') {
    // placas de aço da plataforma: grade 4x4 com subdivisões, sulcos, rebites, desgaste nas bordas
    const N = fbm(n, 4, 5, 3), S = fbm(n, 32, 2, 9);
    const cell = n / 4, plates = [];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const split = rnd() < 0.45;
      if (split && rnd() < 0.5) { plates.push([i * cell, j * cell, cell / 2, cell], [i * cell + cell / 2, j * cell, cell / 2, cell]); }
      else if (split) { plates.push([i * cell, j * cell, cell, cell / 2], [i * cell, j * cell + cell / 2, cell, cell / 2]); }
      else plates.push([i * cell, j * cell, cell, cell]);
    }
    const tone = new Float32Array(plates.length).map(() => (rnd() - 0.5) * 0.08);
    const pid = new Int16Array(n * n);
    plates.forEach(([x0, y0, w, h], k) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) pid[y * n + x] = k; });
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, k = pid[i], [x0, y0, w, ph] = plates[k];
      const ex = Math.min(x - x0, x0 + w - 1 - x), ey = Math.min(y - y0, y0 + ph - 1 - y), e = Math.min(ex, ey);
      let base = 0.36 + tone[k] + (N[i] - 0.5) * 0.12 + (S[i] - 0.5) * 0.05;
      let h = 0.62;
      if (e < 1.5) { base *= 0.25; h = 0.05; } else if (e < 3.5) { base *= 0.7; h = 0.35; } else if (e < 6) { base += 0.08; h = 0.66; } // sulco, chanfro, aresta gasta
      // rebites nos cantos
      for (const [cx, cy] of [[x0 + 10, y0 + 10], [x0 + w - 11, y0 + 10], [x0 + 10, y0 + ph - 11], [x0 + w - 11, y0 + ph - 11]]) { const r2 = (x - cx) ** 2 + (y - cy) ** 2; if (r2 < 10) { base = 0.55 - r2 * 0.02; h = 0.85; } }
      // padrão antiderrapante em algumas placas
      if (k % 5 === 2 && e > 8 && ((x + y) % 14 < 2 || (x - y + 1024) % 14 < 2)) { base += 0.05; h = 0.72; }
      const col = [base * 0.92, base * 0.96, base * 1.05];
      put(i, col, h);
    }
  } else if (kind === 'stone' || kind === 'block') {
    // lajes/blocos de ruína em arenito: juntas, manchas, lascas nas arestas
    const warm = kind === 'block';
    const N = fbm(n, 4, 6, warm ? 41 : 7), F = fbm(n, 64, 2, warm ? 5 : 77);
    const rows = warm ? 5 : 4, h0 = n / rows;
    const id = new Float32Array(n * n), edge = new Float32Array(n * n);
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -n / 8 : 0;
      const ws = []; while (x < n) { const w = n / (warm ? 3 : 4) * (0.7 + rnd() * 0.6); ws.push([x, w, rnd()]); x += w; }
      // fecha a última laje no início (tileável)
      for (const [x0, w, t] of ws) for (let y = r * h0; y < (r + 1) * h0; y++) for (let xx = Math.floor(x0); xx < x0 + w; xx++) {
        const X = ((xx % n) + n) % n, i = y * n + X;
        id[i] = t; edge[i] = Math.min(xx - x0, x0 + w - xx, y - r * h0, (r + 1) * h0 - y);
      }
    }
    const A = warm ? [0.72, 0.6, 0.45] : [0.5, 0.48, 0.45], B = warm ? [0.88, 0.77, 0.6] : [0.66, 0.63, 0.58];
    for (let i = 0; i < n * n; i++) {
      const t = clamp1(id[i] * 0.6 + (N[i] - 0.5) * 1.2 + 0.2);
      let col = mix3(A, B, t);
      const chip = F[i] > 0.62 ? (F[i] - 0.62) * 1.5 : 0;
      col = mix3(col, [0.28, 0.26, 0.24], chip * 0.6);
      let h = 0.55 + (N[i] - 0.5) * 0.3 - chip * 0.25;
      const e = edge[i] - (F[i] - 0.5) * 4;
      if (e < 2.5) { col = mix3(col, [0.18, 0.17, 0.15], 0.85); h = 0.08; } else if (e < 5) { col = mix3(col, [0.3, 0.28, 0.25], 0.35); h = 0.35; }
      put(i, col, h);
    }
  } else if (kind === 'grass') {
    const N = fbm(n, 4, 5, 13), F = fbm(n, 64, 3, 29);
    for (let i = 0; i < n * n; i++) {
      const t = N[i], f = F[i];
      let col = mix3([0.20, 0.33, 0.10], [0.38, 0.52, 0.16], clamp1(t * 1.4 - 0.2));
      col = mix3(col, [0.48, 0.58, 0.22], clamp1((f - 0.6) * 3) * 0.6);  // folhas claras
      col = mix3(col, [0.33, 0.27, 0.18], clamp1((0.32 - t) * 5) * 0.7); // terra exposta
      put(i, col, 0.4 + f * 0.4);
    }
  } else if (kind === 'rock') {
    // basalto escuro estratificado com fraturas e arestas claras (falésias do mapa)
    const N = fbm(n, 4, 6, 31), F = fbm(n, 16, 4, 61), V = fbm(n, 2, 3, 91);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const strata = 0.5 + 0.5 * Math.sin((y / n) * Math.PI * 2 * 9 + N[i] * 7);
      const crack = Math.abs(F[i] - 0.5) < 0.025 ? 1 : 0;
      let col = mix3([0.20, 0.19, 0.19], [0.40, 0.37, 0.34], clamp1(N[i] * 1.3 - 0.15 + strata * 0.18));
      col = mix3(col, [0.52, 0.48, 0.43], clamp1((F[i] - 0.66) * 4) * 0.7);
      col = mix3(col, [0.36, 0.30, 0.26], clamp1(V[i] - 0.45) * 0.6); // veios ferrosos
      if (crack) col = mix3(col, [0.08, 0.08, 0.08], 0.8);
      put(i, col, clamp1(0.35 + N[i] * 0.4 + strata * 0.15 - crack * 0.3));
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
