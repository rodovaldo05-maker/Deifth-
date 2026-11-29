// OVERDRIVE — Construção visual do mundo a partir da pista (malha contínua por setores para culling).
import * as THREE from 'three';
import * as TX from './textures.js';
import { rng } from '../physics/math.js';
import { buildNature, buildSky, runoffTexture } from './nature.js';

const SECTOR = 60; // amostras por setor (~120 m)

function asphaltTextures(theme = 'city') {
  const P = { city: ['#26282c', 40, '#8a8a8a'], desert: ['#45403b', 0, '#b8b8b8'], forest: ['#303236', 0, '#a4a4a4'], ice: ['#7d8794', 30, '#4a4a4a'], sandy: ['#6b5e50', 0, '#c0c0c0'] }[theme] || ['#26282c', 40, '#8a8a8a'];
  const S = 1024;
  const c = TX.canvas(S, S), g = c.getContext('2d');
  const r = TX.canvas(S, S), gr = r.getContext('2d');
  g.fillStyle = P[0]; g.fillRect(0, 0, S, S);
  const id = g.getImageData(0, 0, S, S);
  for (let i = 0; i < id.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 26 + (Math.random() < 0.02 ? 30 : 0);
    id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n + 2;
  }
  g.putImageData(id, 0, 0);
  // remendos e trilhas de pneu
  for (let k = 0; k < 18; k++) { g.fillStyle = `rgba(${k % 2 ? 20 : 50},${k % 2 ? 22 : 52},${k % 2 ? 26 : 56},0.25)`; g.fillRect(Math.random() * S, Math.random() * S, 60 + Math.random() * 200, 40 + Math.random() * 160); }
  g.fillStyle = 'rgba(10,10,12,0.25)'; g.fillRect(S * 0.18, 0, S * 0.12, S); g.fillRect(S * 0.70, 0, S * 0.12, S);
  // faixas: bordas contínuas, divisórias tracejadas (textura cobre 12 m em v)
  g.fillStyle = '#e9ecef';
  g.fillRect(S * 0.012, 0, S * 0.014, S); g.fillRect(S * 0.974, 0, S * 0.014, S);
  for (const u of [1 / 3, 2 / 3]) g.fillRect(S * u - 6, 0, 12, S * 0.32);
  // rugosidade: poças mais lisas (molhado)
  gr.fillStyle = P[2]; gr.fillRect(0, 0, S, S);
  for (let k = 0; k < P[1]; k++) {
    const x = Math.random() * S, y = Math.random() * S, rad = 30 + Math.random() * 120;
    const gg = gr.createRadialGradient(x, y, 0, x, y, rad); gg.addColorStop(0, '#141414'); gg.addColorStop(0.7, '#2a2a2a'); gg.addColorStop(1, 'rgba(138,138,138,0)');
    gr.fillStyle = gg; gr.beginPath(); gr.ellipse(x, y, rad, rad * 0.6, Math.random() * 3, 0, 7); gr.fill();
  }
  gr.fillStyle = '#5a5a5a'; gr.fillRect(S * 0.012, 0, S * 0.014, S); gr.fillRect(S * 0.974, 0, S * 0.014, S);
  const map = TX.tex(c, { repeat: [1, 1], aniso: 16 });
  const rough = TX.tex(r, { repeat: [1, 1], linear: true, aniso: 16 });
  return { map, rough };
}

function concreteTexture(stripes) {
  const S = 512, c = TX.canvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#8d9096'; g.fillRect(0, 0, S, S);
  const id = g.getImageData(0, 0, S, S);
  for (let i = 0; i < id.data.length; i += 4) { const n = (Math.random() - 0.5) * 30; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
  g.putImageData(id, 0, 0);
  g.fillStyle = 'rgba(0,0,0,0.25)'; for (let x = 0; x < S; x += 128) g.fillRect(x, 0, 3, S);
  if (stripes) { for (let x = 0; x < S; x += 128) { g.fillStyle = '#d63a3a'; g.fillRect(x, S * 0.62, 64, S * 0.12); g.fillStyle = '#eee'; g.fillRect(x + 64, S * 0.62, 64, S * 0.12); } }
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, S * 0.92, S, S * 0.08);
  return TX.tex(c, { repeat: [1, 1] });
}

function kerbTexture() {
  const c = TX.canvas(64, 256), g = c.getContext('2d');
  g.fillStyle = '#d8232a'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#f2f2f2'; g.fillRect(0, 128, 64, 128);
  g.fillStyle = 'rgba(0,0,0,0.15)'; for (let y = 0; y < 256; y += 8) g.fillRect(0, y, 64, 2);
  return TX.tex(c, { repeat: [1, 1] });
}

function windowsTexture(seed, warm) {
  const R = rng(seed);
  const W = 512, H = 1024, c = TX.canvas(W, H), g = c.getContext('2d');
  const e = TX.canvas(W, H), ge = e.getContext('2d');
  g.fillStyle = warm ? '#2a2c33' : '#1a2230'; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const cols = 8, rows = 16, cw = W / cols, rh = H / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const lit = R() < 0.38;
    const col = lit ? (R() < 0.7 ? (warm ? '#ffd9a0' : '#cfe6ff') : (R() < 0.5 ? '#9ff0ff' : '#ffb0e8')) : '#0b0e14';
    g.fillStyle = lit ? col : '#10151d';
    g.fillRect(x * cw + cw * 0.12, y * rh + rh * 0.18, cw * 0.76, rh * 0.62);
    if (lit) { ge.fillStyle = col; ge.globalAlpha = 0.4 + R() * 0.6; ge.fillRect(x * cw + cw * 0.12, y * rh + rh * 0.18, cw * 0.76, rh * 0.62); ge.globalAlpha = 1; }
    // reflexo no vidro
    g.fillStyle = 'rgba(120,150,200,0.08)'; g.fillRect(x * cw + cw * 0.12, y * rh + rh * 0.18, cw * 0.3, rh * 0.62);
  }
  return { map: TX.tex(c, { repeat: [1, 1] }), emissive: TX.tex(e, { repeat: [1, 1] }) };
}

const SIGNS = [
  ['OVERDRIVE', '#39d8ff'], ['KAZE', '#ff3db8'], ['NEON 24H', '#a56cff'], ['DRIFT CLUB', '#ffb547'], ['RAMEN', '#ff4659'],
  ['HOTEL ÓRBITA', '#48e39b'], ['TURBO', '#39d8ff'], ['VELOCE', '#ff6533'], ['GARAGEM 88', '#ffd43b'], ['BAR PISTÃO', '#ff3db8'],
  ['NITRO', '#a878ff'], ['APEX', '#00d9ff'], ['AUREX', '#4d7cff'], ['CORVARA', '#f2b705'], ['GRANDAL', '#ff4659'], ['ATLAS', '#48e39b'],
];
function signsAtlas() {
  const W = 1024, H = 1024, c = TX.canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const cw = W / 2, ch = H / 8;
  SIGNS.forEach(([t, col], i) => {
    const x = (i % 2) * cw, y = Math.floor(i / 2) * ch;
    g.save(); g.translate(x, y);
    g.strokeStyle = col; g.lineWidth = 6; g.shadowColor = col; g.shadowBlur = 18;
    g.strokeRect(10, 10, cw - 20, ch - 20);
    g.fillStyle = col; g.font = `900 ${Math.min(72, 760 / t.length)}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, cw / 2, ch / 2 + 2);
    g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.globalAlpha = 0.6; g.fillText(t, cw / 2, ch / 2 + 2);
    g.restore();
  });
  return TX.tex(c);
}

function glowTex(color = '255,210,150') {
  const c = TX.canvas(128, 128), g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${color},0.55)`); gr.addColorStop(0.5, `rgba(${color},0.18)`); gr.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return TX.tex(c);
}

// utilitário de geometria acumulada
class Builder {
  constructor(flip = false) { this.flip = flip; this.pos = []; this.uv = []; this.col = []; this.idx = []; this.n = 0; }
  quad(a, b, c, d, uva, uvb, uvc, uvd, col) {
    const base = this.n;
    for (const [p, t] of [[a, uva], [b, uvb], [c, uvc], [d, uvd]]) { this.pos.push(p[0], p[1], p[2]); this.uv.push(t[0], t[1]); if (col) this.col.push(col[0], col[1], col[2]); }
    if (this.flip) this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    else this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    this.n += 4;
  }
  build(normals = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    if (normals) g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

export function buildWorld(track, scene, opts = {}) {
  const root = new THREE.Group(); root.name = 'world';
  scene.add(root);
  const N = track.N, ds = track.ds;
  const R = rng(1337);
  const quality = opts.quality ?? 2;
  const theme = track.def.theme || 'city';
  const city = theme === 'city', guardrailTheme = theme === 'forest';
  const { map: aMap, rough: aRough } = asphaltTextures(theme);
  const asphalt = new THREE.MeshStandardMaterial({ map: aMap, roughnessMap: aRough, roughness: 1.0, metalness: 0.05, envMapIntensity: 0.9 });
  const concrete = new THREE.MeshStandardMaterial({ map: concreteTexture(false), roughness: 0.85, metalness: 0 });
  const runMat = city ? concrete : new THREE.MeshStandardMaterial({ map: runoffTexture(theme), roughness: 0.95, metalness: 0 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide });
  const posts = [];
  const wallMat = new THREE.MeshStandardMaterial({ map: concreteTexture(true), roughness: 0.8 });
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTexture(), roughness: 0.6 });
  const neonCols = [0x00d9ff, 0xff3db8, 0xa878ff];
  const neonMats = neonCols.map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2) }));

  const P = (i, d, dy = 0) => {
    const k = ((i % N) + N) % N;
    return [track.px[k] + (-track.tz[k]) * d, track.py[k] + d * track.slope[k] + dy, track.pz[k] + track.tx[k] * d];
  };
  // pistas de biomas (Tríplice): asfalto, escape e proteção por trecho
  const tri = theme === 'tri';
  const triMats = tri ? (() => {
    const mk = (t) => { const { map, rough } = asphaltTextures(t); return new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1.0, metalness: 0.05, envMapIntensity: t === 'ice' ? 1.4 : 0.9 }); };
    return { road: [asphalt, mk('sandy'), mk('ice'), mk('forest')], run: [runMat, new THREE.MeshStandardMaterial({ map: runoffTexture('desert'), roughness: 0.95 }), new THREE.MeshStandardMaterial({ map: runoffTexture('snow'), roughness: 0.7 }), new THREE.MeshStandardMaterial({ map: runoffTexture('forest'), roughness: 0.95 })] };
  })() : null;
  const tunnel = track.zones.find((z) => z.type === 'tunnel');
  const inTunnel = (i) => !!track.inZone(i, 'tunnel');

  // ---------- pista por setores ----------
  for (let s0 = 0; s0 < N; s0 += SECTOR) {
    const s1 = Math.min(N, s0 + SECTOR);
    const bio = tri ? track.biomeAt(Math.min(N - 1, s0 + (SECTOR >> 1))) : 0;
    const guardrail = tri ? bio === 3 : guardrailTheme;
    const road = new Builder(true), run = new Builder(true), kerb = new Builder(true), wall = new Builder(), neon = [new Builder(), new Builder(), new Builder()];
    const COLS = 6;
    for (let i = s0; i < s1; i++) {
      const j = i + 1;
      const hwA = track.hw[i % N], hwB = track.hw[j % N];
      const vA = i * ds / 12, vB = j * ds / 12;
      for (let c = 0; c < COLS; c++) {
        const fa = c / COLS, fb = (c + 1) / COLS;
        road.quad(P(i, -hwA + fa * 2 * hwA), P(j, -hwB + fa * 2 * hwB), P(j, -hwB + fb * 2 * hwB), P(i, -hwA + fb * 2 * hwA), [fa, vA], [fa, vB], [fb, vB], [fb, vA]);
      }
      const wA = hwA + track.runoff, wB = hwB + track.runoff;
      for (const sd of [-1, 1]) {
        // área de escape (concreto)
        const a0 = sd * hwA, a1 = sd * wA, b0 = sd * hwB, b1 = sd * wB;
        if (sd < 0) run.quad(P(i, a1), P(j, b1), P(j, b0), P(i, a0), [0, vA * 3], [0, vB * 3], [1, vB * 3], [1, vA * 3]);
        else run.quad(P(i, a0), P(j, b0), P(j, b1), P(i, a1), [0, vA * 3], [0, vB * 3], [1, vB * 3], [1, vA * 3]);
        if (guardrail) {
          // guard-rail (lâmina em W) + saia de terra até o terreno; muro físico continua no mesmo lugar
          const H0 = 0.42, H1 = 0.78;
          const rA0 = P(i, sd * wA, H0), rA1 = P(i, sd * wA, H1), rB0 = P(j, sd * wB, H0), rB1 = P(j, sd * wB, H1);
          wall.quad(rA0, rA1, rB1, rB0, [0, 0], [0, 1], [1, 1], [1, 0]);
          const eA = P(i, sd * wA), eB = P(j, sd * wB), dA = P(i, sd * wA, -1.6), dB = P(j, sd * wB, -1.6);
          if (sd > 0) run.quad(eA, dA, dB, eB, [0, 0], [0, 1], [1, 1], [1, 0]); else run.quad(eB, dB, dA, eA, [0, 0], [0, 1], [1, 1], [1, 0]);
          if (i % 2 === 0) posts.push(P(i, sd * (wA + 0.12)), track.heading[i % N]);
          continue;
        }
        // zebras
        if (track.kerb[i % N]) {
          const k0a = sd * (hwA - 0.9), k1a = sd * (hwA + 0.5), k0b = sd * (hwB - 0.9), k1b = sd * (hwB + 0.5);
          const lift = 0.035;
          if (sd < 0) kerb.quad(P(i, k1a, lift), P(j, k1b, lift), P(j, k0b, lift), P(i, k0a, lift), [0, i * ds / 2.4], [0, j * ds / 2.4], [1, j * ds / 2.4], [1, i * ds / 2.4]);
          else kerb.quad(P(i, k0a, lift), P(j, k0b, lift), P(j, k1b, lift), P(i, k1a, lift), [0, i * ds / 2.4], [0, j * ds / 2.4], [1, j * ds / 2.4], [1, i * ds / 2.4]);
        }
        // muro: face interna, topo e face externa (até o solo em trechos elevados)
        const H = track.wallH;
        const iA = P(i, sd * wA), iB = P(j, sd * wB);
        const tA = [iA[0], iA[1] + H, iA[2]], tB = [iB[0], iB[1] + H, iB[2]];
        const oA = P(i, sd * (wA + 0.35)), oB = P(j, sd * (wB + 0.35));
        const otA = [oA[0], oA[1] + H, oA[2]], otB = [oB[0], oB[1] + H, oB[2]];
        const gA = [oA[0], city ? Math.min(-0.1, oA[1] - 0.5) : oA[1] - 1.6, oA[2]], gB = [oB[0], city ? Math.min(-0.1, oB[1] - 0.5) : oB[1] - 1.6, oB[2]];
        const u0 = i * ds / 8, u1 = j * ds / 8;
        if (sd > 0) {
          wall.quad(iA, tA, tB, iB, [u0, 0], [u0, 1], [u1, 1], [u1, 0]);
          wall.quad(tA, otA, otB, tB, [u0, 0.95], [u0, 1], [u1, 1], [u1, 0.95]);
          wall.quad(otA, gA, gB, otB, [u0, 1], [u0, 0], [u1, 0], [u1, 1]);
        } else {
          wall.quad(iB, tB, tA, iA, [u1, 0], [u1, 1], [u0, 1], [u0, 0]);
          wall.quad(tB, otB, otA, tA, [u1, 0.95], [u1, 1], [u0, 1], [u0, 0.95]);
          wall.quad(otB, gB, gA, otA, [u1, 1], [u1, 0], [u0, 0], [u0, 1]);
        }
        // fita neon no topo do muro (cidade)
        if (city && !inTunnel(i)) {
          const nc = Math.floor(i / 140) % 3;
          const lA = [tA[0], tA[1] + 0.01, tA[2]], lB = [tB[0], tB[1] + 0.01, tB[2]];
          const off = sd * 0.08;
          const lA2 = P(i, sd * wA + off, H + 0.01), lB2 = P(j, sd * wB + off, H + 0.01);
          if (sd > 0) neon[nc].quad(lA, lA2, lB2, lB, [0, 0], [0, 1], [1, 1], [1, 0]);
          else neon[nc].quad(lB, lB2, lA2, lA, [0, 0], [0, 1], [1, 1], [1, 0]);
        }
      }
    }
    const add = (b, mat, receive = true) => { if (!b.n) return; const m = new THREE.Mesh(b.build(), mat); m.receiveShadow = receive; root.add(m); return m; };
    add(road, tri ? triMats.road[bio] : asphalt); add(run, tri ? triMats.run[bio] : runMat); add(kerb, kerbMat); add(wall, guardrail ? railMat : wallMat);
    neon.forEach((b, k) => add(b, neonMats[k], false));
  }

  // linha de largada (xadrez)
  {
    const c = TX.canvas(256, 64), g = c.getContext('2d');
    for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#eee'; g.fillRect(x * 16, y * 16, 16, 16); }
    const b = new Builder(true);
    const hw = track.hw[0];
    b.quad(P(0, -hw, 0.02), P(1, -hw, 0.02), P(1, hw, 0.02), P(0, hw, 0.02), [0, 0], [0, 1], [1, 1], [1, 0]);
    const m = new THREE.Mesh(b.build(), new THREE.MeshStandardMaterial({ map: TX.tex(c), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
    root.add(m);
  }

  // postes do guard-rail
  if (posts.length) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.1, 0.16), new THREE.MeshStandardMaterial({ color: 0x8a9098, metalness: 0.8, roughness: 0.4 }), posts.length / 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Yv = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < posts.length; k += 2) { const p = posts[k]; q.setFromAxisAngle(Yv, posts[k + 1]); m4.compose(new THREE.Vector3(p[0], p[1] + 0.25, p[2]), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(k / 2, m4); }
    root.add(im);
  }
  // balizadores refletivos na borda da pista (a cada 15 m, dois lados): referência visual próxima da câmera
  // que passa rápido pela tela e dá a sensação de velocidade (refletor âmbar à direita, branco à esquerda)
  {
    const step = 15, n = Math.floor(track.length / step), pt = {};
    const body = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.95, 6), new THREE.MeshStandardMaterial({ color: 0xe8eaee, roughness: 0.5 }), n * 2);
    const band = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.12, 6), new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.6 }), n * 2);
    const refl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.14, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), n * 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Yv = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
    let k = 0;
    for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
      const s0 = i * step + (sd > 0 ? 0 : step / 2);
      track.pointAt(s0, 0, pt); const hw = track.hw[pt.i] ?? 7;
      track.pointAt(s0, sd * (hw + 0.9), pt);
      q.setFromAxisAngle(Yv, pt.heading);
      m4.compose(new THREE.Vector3(pt.x, pt.y + 0.47, pt.z), q, one); body.setMatrixAt(k, m4);
      m4.compose(new THREE.Vector3(pt.x, pt.y + 0.72, pt.z), q, one); band.setMatrixAt(k, m4);
      m4.compose(new THREE.Vector3(pt.x - Math.sin(pt.heading) * 0.07, pt.y + 0.8, pt.z - Math.cos(pt.heading) * 0.07), q, one); refl.setMatrixAt(k, m4);
      refl.setColorAt(k, col.set(sd > 0 ? 0xff9a1a : 0xf4f6ff).multiplyScalar(1.6));
      k++;
    }
    for (const im of [body, band, refl]) { im.count = k; im.frustumCulled = false; root.add(im); }
  }
  let natureInfo = null;
  if (!city) natureInfo = buildNature(track, root, { quality });

  // ---------- solo da cidade ----------
  if (city) {
    const c = TX.canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#1b1d22'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = '#25282e'; g.lineWidth = 3;
    for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(512, x); g.stroke(); }
    const t = TX.tex(c, { repeat: [400, 400] });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, metalness: 0 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(370, -0.08, 0); ground.receiveShadow = true;
    root.add(ground);
  }

  // ---------- túnel ----------
  if (tunnel) {
    const tb = new Builder(), lights = new Builder();
    const tunMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, map: concreteTexture(false), roughness: 0.7, side: THREE.DoubleSide });
    const lightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe2b0).multiplyScalar(2.5) });
    const ARC = 12;
    let i = tunnel.i0;
    const end = tunnel.i1 >= tunnel.i0 ? tunnel.i1 : tunnel.i1 + N;
    for (; i < end; i++) {
      const j = i + 1;
      const wA = track.hw[i % N] + track.runoff + 0.4, wB = track.hw[j % N] + track.runoff + 0.4;
      for (let a = 0; a < ARC; a++) {
        const t0 = a / ARC * Math.PI, t1 = (a + 1) / ARC * Math.PI;
        const pt = (ii, w, t) => P(ii, -Math.cos(t) * w, track.wallH + Math.sin(t) * 5.5);
        tb.quad(pt(i, wA, t0), pt(i, wA, t1), pt(j, wB, t1), pt(j, wB, t0), [a / ARC, i * ds / 8], [(a + 1) / ARC, i * ds / 8], [(a + 1) / ARC, j * ds / 8], [a / ARC, j * ds / 8]);
      }
      if (i % 4 === 0) {
        for (const off of [-2.2, 2.2]) {
          const y = track.wallH + 5.35;
          const a0 = P(i, off - 0.25, y), a1 = P(i, off + 0.25, y), b0 = P(i + 2, off - 0.25, y), b1 = P(i + 2, off + 0.25, y);
          lights.quad(a0, b0, b1, a1, [0, 0], [0, 1], [1, 1], [1, 0]);
        }
      }
    }
    root.add(new THREE.Mesh(tb.build(), tunMat));
    root.add(new THREE.Mesh(lights.build(false), lightMat));
    // portais
    for (const ii of [tunnel.i0, tunnel.i1]) {
      const w = track.hw[ii] + track.runoff + 2;
      const c = P(ii, 0, 0);
      const portal = new THREE.Mesh(new THREE.BoxGeometry(2 * w + 6, 3, 2), wallMat);
      portal.position.set(c[0], c[1] + track.wallH + 6.5, c[2]); portal.rotation.y = track.heading[ii]; root.add(portal);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2 * w + 6, 0.25, 2.05), neonMats[0]);
      strip.position.copy(portal.position); strip.position.y -= 1.2; strip.rotation.y = portal.rotation.y; root.add(strip);
    }
  }

  // ---------- pilares do viaduto ----------
  {
    const pil = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 1, 2.2), concrete, Math.ceil(N / 8));
    let n = 0; const m4 = new THREE.Matrix4();
    for (let i = 0; i < N; i += 8) {
      const y = track.py[i];
      if (y < 3 || inTunnel(i)) continue;
      const c = P(i, 0, 0);
      m4.compose(new THREE.Vector3(c[0], (y - 0.6) / 2, c[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), track.heading[i]), new THREE.Vector3(1, y - 0.6, 1));
      pil.setMatrixAt(n++, m4);
    }
    pil.count = n; root.add(pil);
    // tabuleiro inferior
    const deck = new Builder(true);
    for (let i = 0; i < N; i++) {
      if (track.py[i] < 2.5 && track.py[(i + 1) % N] < 2.5) continue;
      const wA = track.hw[i] + track.runoff + 0.35, wB = track.hw[(i + 1) % N] + track.runoff + 0.35;
      deck.quad(P(i, wA, -0.6), P(i + 1, wB, -0.6), P(i + 1, -wB, -0.6), P(i, -wA, -0.6), [0, 0], [0, 1], [1, 1], [1, 0]);
    }
    if (deck.n) root.add(new THREE.Mesh(deck.build(), concrete));
  }

  const lampPositions = [];
  if (city) {
  // ---------- postes de luz + poças de luz ----------
  const poleGeo = new Builder(), headB = new Builder(), pools = new Builder();
  for (let i = 0; i < N; i += 20) {
    if (inTunnel(i)) continue;
    for (const sd of [-1, 1]) {
      if ((i / 20 + (sd > 0 ? 0 : 1)) % 2) continue;
      const w = track.hw[i] + track.runoff + 0.9;
      const base = P(i, sd * w, 0);
      const H = 9;
      const tx = track.tx[i], tz = track.tz[i];
      const rx = -tz * sd, rz = tx * sd; // aponta para fora
      const t = 0.12;
      const px = base[0], py = base[1], pz = base[2];
      // poste (caixa fina)
      const corners = [[-t, -t], [t, -t], [t, t], [-t, t]];
      for (let k = 0; k < 4; k++) {
        const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4];
        poleGeo.quad([px + ax, py, pz + az], [px + bx, py, pz + bz], [px + bx, py + H, pz + bz], [px + ax, py + H, pz + az], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
      // braço até sobre a pista
      const ex = px - rx * 3.2, ez = pz - rz * 3.2;
      poleGeo.quad([px, py + H, pz], [ex, py + H, ez], [ex, py + H - 0.15, ez], [px, py + H - 0.15, pz], [0, 0], [1, 0], [1, 1], [0, 1]);
      poleGeo.quad([px, py + H - 0.15, pz], [ex, py + H - 0.15, ez], [ex, py + H, ez], [px, py + H, pz], [0, 0], [1, 0], [1, 1], [0, 1]);
      // luminária
      const hx = ex, hz = ez, hy = py + H - 0.2;
      headB.quad([hx - 0.5 * tz, hy, hz + 0.5 * tx], [hx + 0.5 * tz, hy, hz - 0.5 * tx], [hx + 0.5 * tz - rx * 0.7, hy, hz - 0.5 * tx - rz * 0.7], [hx - 0.5 * tz - rx * 0.7, hy, hz + 0.5 * tx - rz * 0.7], [0, 0], [1, 0], [1, 1], [0, 1]);
      lampPositions.push([hx, hy, hz]);
      // poça de luz no asfalto
      const R0 = 9;
      const c = P(i, sd * (w - 4.5), 0.03);
      pools.quad([c[0] - R0, c[1], c[2] - R0], [c[0] - R0, c[1], c[2] + R0], [c[0] + R0, c[1], c[2] + R0], [c[0] + R0, c[1], c[2] - R0], [0, 0], [0, 1], [1, 1], [1, 0]);
    }
  }
  root.add(new THREE.Mesh(poleGeo.build(), new THREE.MeshStandardMaterial({ color: 0x3a3f47, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide })));
  root.add(new THREE.Mesh(headB.build(false), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe0b0).multiplyScalar(3), side: THREE.DoubleSide })));
  const poolMesh = new THREE.Mesh(pools.build(false), new THREE.MeshBasicMaterial({ map: glowTex('255,200,140'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  poolMesh.renderOrder = 1; root.add(poolMesh);

  // ---------- prédios ----------
  const wins = [windowsTexture(7, true), windowsTexture(19, false), windowsTexture(31, true)];
  const bMats = wins.map((w) => new THREE.MeshStandardMaterial({ map: w.map, emissiveMap: w.emissive, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 1.4, roughness: 0.5, metalness: 0.3, vertexColors: true }));
  const bBuilders = [new Builder(true), new Builder(true), new Builder(true)];
  const roofB = new Builder();
  const proj = { i: 0, f: 0, d: 0, s: 0 };
  const footprints = [];
  const box = (b, cx, cz, w, d, h, rot, y0, tint) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    const pt = (x, y, z) => [cx + x * c + z * s, y, cz - x * s + z * c];
    const hw = w / 2, hd = d / 2;
    const faces = [
      [[-hw, -hd], [hw, -hd], w], [[hw, -hd], [hw, hd], d], [[hw, hd], [-hw, hd], w], [[-hw, hd], [-hw, -hd], d],
    ];
    const uS = 32, vS = 56;
    for (const [[ax, az], [bx, bz], len] of faces) {
      const u1 = len / uS, v1 = h / vS;
      b.quad(pt(ax, y0, az), pt(bx, y0, bz), pt(bx, y0 + h, bz), pt(ax, y0 + h, az), [0, 0], [u1, 0], [u1, v1], [0, v1], tint);
    }
    roofB.quad(pt(-hw, y0 + h, -hd), pt(-hw, y0 + h, hd), pt(hw, y0 + h, hd), pt(hw, y0 + h, -hd), [0, 0], [0, 1], [1, 1], [1, 0]);
  };
  const free = (x, z, r) => {
    for (const [fx, fz, fr] of footprints) if ((fx - x) ** 2 + (fz - z) ** 2 < (fr + r) ** 2) return false;
    for (let a = 0; a < 8; a++) {
      const qx = x + Math.cos(a * 0.785) * r, qz = z + Math.sin(a * 0.785) * r;
      track.project(qx, qz, -1, proj);
      if (proj.i >= 0 && Math.abs(proj.d) < track.hw[proj.i] + track.runoff + 6) return false;
    }
    track.project(x, z, -1, proj);
    if (proj.i >= 0 && Math.abs(proj.d) < track.hw[proj.i] + track.runoff + 6 + r) return false;
    return true;
  };
  const density = quality >= 2 ? 1 : quality >= 1 ? 0.6 : 0.3;
  for (let i = 0; i < N; i += 6) {
    for (const sd of [-1, 1]) {
      if (R() > density) continue;
      const w = 12 + R() * 22, d = 12 + R() * 22, h = 12 + R() * R() * 110;
      const off = track.hw[i] + track.runoff + 8 + Math.max(w, d) / 2 + R() * 25;
      const c = P(i, sd * off, 0);
      const r = Math.hypot(w, d) / 2;
      if (!free(c[0], c[2], r)) continue;
      footprints.push([c[0], c[2], r]);
      const tintv = 0.7 + R() * 0.5;
      const k = Math.floor(R() * 3);
      box(bBuilders[k], c[0], c[2], w, d, h, track.heading[i] + (R() - 0.5) * 0.1, -0.1, [tintv, tintv * (0.9 + R() * 0.15), tintv * (0.95 + R() * 0.2)]);
    }
  }
  // horizonte distante
  for (let a = 0; a < 220; a++) {
    const ang = a / 220 * Math.PI * 2, rad = 1200 + R() * 700;
    const cx = 370 + Math.cos(ang) * rad, cz = Math.sin(ang) * rad;
    const w = 30 + R() * 60, h = 40 + R() * 220;
    box(bBuilders[a % 3], cx, cz, w, w * (0.6 + R()), h, R() * 3, -0.1, [0.6, 0.6, 0.7]);
  }
  bBuilders.forEach((b, k) => { const m = new THREE.Mesh(b.build(), bMats[k]); root.add(m); });
  root.add(new THREE.Mesh(roofB.build(), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.9 })));

  // ---------- letreiros neon ----------
  {
    const atlas = signsAtlas();
    const b = new Builder();
    let k = 0;
    for (let i = 13; i < N && k < 42; i += 43) {
      const sd = (k % 2) ? 1 : -1;
      const wDist = track.hw[i] + track.runoff + 7 + R() * 6;
      const c = P(i, sd * wDist, 0);
      const h = 6 + R() * 14, sw = 9 + R() * 6, sh = sw / 4;
      // painel encarando a pista
      const tx = track.tx[i], tz = track.tz[i];
      const ax = tx * sw / 2, az = tz * sw / 2;
      const si = k % SIGNS.length, u0 = (si % 2) * 0.5, v1 = 1 - Math.floor(si / 2) / 8, v0 = v1 - 1 / 8;
      const p0 = [c[0] - ax, c[1] + h, c[2] - az], p1 = [c[0] + ax, c[1] + h, c[2] + az];
      const p2 = [p1[0], p1[1] + sh, p1[2]], p3 = [p0[0], p0[1] + sh, p0[2]];
      if (sd > 0) b.quad(p1, p0, p3, p2, [u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v1], [u0, v1]);
      else b.quad(p0, p1, p2, p3, [u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v1], [u0, v1]);
      // suporte
      k++;
    }
    const sm = new THREE.Mesh(b.build(false), new THREE.MeshBasicMaterial({ map: atlas, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(1.6, 1.6, 1.6) }));
    root.add(sm);
  }
  } // fim dos elementos exclusivos da cidade

  // ---------- pórtico de largada ----------
  {
    const c = P(4, 0, 0), hw = track.hw[4] + track.runoff + 1;
    const g = new THREE.Group(); g.position.set(c[0], c[1], c[2]); g.rotation.y = track.heading[4];
    const leg = new THREE.BoxGeometry(0.8, 9, 0.8);
    for (const s of [-1, 1]) { const l = new THREE.Mesh(leg, wallMat); l.position.set(s * hw, 4.5, 0); g.add(l); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2 * hw + 1, 2.2, 1.2), new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.5, metalness: 0.5 }));
    beam.position.y = 8.6; g.add(beam);
    const cv = TX.canvas(1024, 128), gg = cv.getContext('2d');
    gg.fillStyle = '#0a0d12'; gg.fillRect(0, 0, 1024, 128);
    gg.font = 'italic 900 92px Arial'; gg.textAlign = 'center'; gg.fillStyle = '#00d9ff'; gg.shadowColor = '#00d9ff'; gg.shadowBlur = 20; gg.fillText('OVERDRIVE', 512, 100);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2 * hw - 2, 1.8), new THREE.MeshBasicMaterial({ map: TX.tex(cv), color: new THREE.Color(1.5, 1.5, 1.5) }));
    sign.position.set(0, 8.6, -0.62); sign.rotation.y = Math.PI; g.add(sign);
    const sign2 = sign.clone(); sign2.position.z = 0.62; sign2.rotation.y = 0; g.add(sign2);
    root.add(g);
  }

  // ---------- céu ----------
  if (!city) { const sky = buildSky(theme); root.add(sky); root.userData.sky = sky; }
  else {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vp;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
        void main(){
          float y = vp.y;
          vec3 top = vec3(0.012,0.016,0.045), mid = vec3(0.10,0.05,0.16), hor = vec3(0.32,0.12,0.30);
          vec3 c = mix(hor, mid, smoothstep(0.0, 0.12, y));
          c = mix(c, top, smoothstep(0.1, 0.6, y));
          vec3 cell = floor(vp*420.0);
          float st = step(0.9965, h(cell)) * smoothstep(0.08, 0.4, y);
          c += st * vec3(0.9);
          // lua
          vec3 md = normalize(vec3(-0.45, 0.42, -0.78));
          float m = smoothstep(0.9993, 0.9996, dot(vp, md));
          float halo = pow(max(dot(vp, md), 0.0), 600.0) * 0.6;
          c += m * vec3(1.6,1.55,1.4) + halo * vec3(0.5,0.55,0.8);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    sky.renderOrder = -10; sky.frustumCulled = false;
    root.add(sky);
    root.userData.sky = sky;
  }

  root.userData.lamps = lampPositions;
  root.userData.nature = natureInfo;
  return root;
}
