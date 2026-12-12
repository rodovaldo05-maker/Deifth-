// Materiais PBR com detalhe procedural triplanar (linhas de painel, rebites, desgaste) em espaço de objeto.
// O relevo usa derivadas de tela da altura triplanar (funciona em qualquer geometria, sem UV dedicada).
import * as THREE from 'three';

let _panelTex = null, _grimeTex = null;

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

// Injeta triplanar no MeshStandardMaterial
export function hardSurface(params, detail = {}) {
  const mat = detail.physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
  const tex = panelTexture();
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
  mat.customProgramCacheKey = () => 'hs_' + scale + '_' + bump + '_' + grime + '_' + lines + (detail.physical ? '_ph' : '');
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

// Textura de pedra/grama/terra tileável para cenário
export function terrainTexture(kind = 'stone', n = 512) {
  const c = makeCanvas(n), g = c.getContext('2d');
  let seed = kind === 'stone' ? 11 : kind === 'grass' ? 23 : 37; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (kind === 'stone') {
    g.fillStyle = '#7d776d'; g.fillRect(0, 0, n, n);
    // lajes
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      const h = n / rows; let x = r % 2 ? -n / 8 : 0;
      while (x < n) {
        const w = n / 4 * (0.7 + rnd() * 0.6);
        const v = 100 + rnd() * 40 | 0;
        g.fillStyle = `rgb(${v + 12},${v + 6},${v - 4})`;
        g.fillRect(x + 3, r * h + 3, w - 6, h - 6);
        for (let k = 0; k < 140; k++) { const s = rnd() * 4; g.fillStyle = `rgba(${rnd() < 0.5 ? '40,38,34' : '200,195,185'},${rnd() * 0.18})`; g.fillRect(x + rnd() * w, r * h + rnd() * h, s, s); }
        // musgo nas bordas
        g.fillStyle = 'rgba(70,95,40,0.35)'; for (let k = 0; k < 30; k++) g.fillRect(x + rnd() * w, r * h + (rnd() < 0.5 ? 2 : h - 6), 3 + rnd() * 8, 3);
        x += w;
      }
    }
    // rachaduras
    g.strokeStyle = 'rgba(30,28,25,0.55)'; g.lineWidth = 1.2;
    for (let k = 0; k < 14; k++) { g.beginPath(); let x = rnd() * n, y = rnd() * n; g.moveTo(x, y); for (let s = 0; s < 6; s++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  } else if (kind === 'grass') {
    g.fillStyle = '#4f6b2c'; g.fillRect(0, 0, n, n);
    for (let k = 0; k < 9000; k++) { const v = rnd(); g.fillStyle = `rgba(${60 + v * 70 | 0},${90 + v * 70 | 0},${30 + v * 30 | 0},0.5)`; g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2, 2 + rnd() * 5); }
    for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(110,95,70,0.25)'; g.beginPath(); g.arc(rnd() * n, rnd() * n, 6 + rnd() * 20, 0, 6.3); g.fill(); }
  } else if (kind === 'rock') {
    g.fillStyle = '#6a665e'; g.fillRect(0, 0, n, n);
    for (let k = 0; k < 2500; k++) { const v = 60 + rnd() * 90 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 10},0.35)`; const s = 2 + rnd() * 14; g.fillRect(rnd() * n, rnd() * n, s * 2, s); }
    for (let k = 0; k < 120; k++) { g.fillStyle = `rgba(80,110,50,${rnd() * 0.3})`; g.fillRect(rnd() * n, rnd() * n, 4 + rnd() * 20, 2 + rnd() * 6); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
