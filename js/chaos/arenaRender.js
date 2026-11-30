// OVERDRIVE — Rally Chaos: visual do Território do Caos com streaming por setores (20 × 20 setores de 250 m).
// Só os setores perto do jogador ganham malha detalhada (raio 3 setores; 2 no modo Mínimo), com pré-carga na direção
// do movimento; no máximo 2 setores montados por quadro. Um terreno inteiro de baixa resolução fica ao fundo (LOD
// distante, inclui as montanhas). Rochas em InstancedMesh por setor. A física não depende disto (altura analítica).
import * as THREE from 'three';
import { HALF, SURF } from './arena.js';

const SECTOR = 250, NS = (HALF * 2) / SECTOR;
const COL = {
  [SURF.dirt]: new THREE.Color('#8b6b4a'), [SURF.sand]: new THREE.Color('#d6bd86'), [SURF.gravel]: new THREE.Color('#8f8a82'),
  [SURF.rock]: new THREE.Color('#6e655b'), [SURF.grass]: new THREE.Color('#a39d5c'),
};
function detailTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) { const v = 200 + (Math.random() * 55) | 0; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function rockGeometry(seed) {
  // rocha mais orgânica: mais subdivisão e deslocamento suave por ruído (vértices coincidentes deslocam igual: sem rachaduras)
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
  const n3 = (x, y, z) => Math.sin(x * 3.1 + seed) * Math.cos(y * 2.7 - seed) * Math.sin(z * 3.7 + seed * 0.5);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.82 + 0.22 * n3(x, y, z) + 0.08 * n3(x * 3, y * 3, z * 3);
    p.setXYZ(i, x * k * (1 + 0.15 * Math.sin(seed)), Math.max(-0.2, y) * k * 0.82, z * k);
  }
  g.computeVertexNormals();
  return g;
}

// junta geometrias (já transformadas) numa só, não indexada (posição + normal)
function merge(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g)); let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return m;
}
const T = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s))); return g; };
// vegetação e detalhes (só visuais): arbusto seco, tufo de capim, cacto, árvore seca, tronco caído
function vegGeos() {
  const bush = merge([T(new THREE.IcosahedronGeometry(0.7, 1), 0, 0.45, 0), T(new THREE.IcosahedronGeometry(0.55, 1), 0.5, 0.35, 0.2), T(new THREE.IcosahedronGeometry(0.5, 1), -0.45, 0.3, -0.15)]); // moita de três tufos
  const tuft = merge([0, 1, 2, 3, 4].map((k) => T(new THREE.ConeGeometry(0.05, 0.7, 3), Math.cos(k * 1.3) * 0.12, 0.35, Math.sin(k * 1.3) * 0.12, Math.cos(k) * 0.25, 0, Math.sin(k) * 0.25)));
  const cactus = merge([T(new THREE.CylinderGeometry(0.22, 0.26, 2.6, 7), 0, 1.3, 0), T(new THREE.CylinderGeometry(0.13, 0.15, 0.9, 6), 0.42, 1.55, 0, 0, 0, 0), T(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 6), 0.25, 1.15, 0, 0, 0, Math.PI / 2), T(new THREE.CylinderGeometry(0.12, 0.14, 0.7, 6), -0.4, 1.9, 0), T(new THREE.CylinderGeometry(0.12, 0.12, 0.45, 6), -0.24, 1.6, 0, 0, 0, Math.PI / 2)]);
  const tree = merge([T(new THREE.CylinderGeometry(0.12, 0.22, 3.2, 6), 0, 1.6, 0), T(new THREE.CylinderGeometry(0.05, 0.09, 1.6, 5), 0.45, 3.0, 0, 0, 0, -0.7), T(new THREE.CylinderGeometry(0.05, 0.08, 1.3, 5), -0.4, 2.6, 0.1, 0.2, 0, 0.8), T(new THREE.CylinderGeometry(0.04, 0.06, 1.0, 5), 0.1, 3.4, -0.35, -0.6, 0, 0.1)]);
  const log = T(new THREE.CylinderGeometry(0.25, 0.3, 4.5, 7), 0, 0.22, 0, 0, 0, Math.PI / 2);
  return { bush, tuft, cactus, tree, log };
}
const hash = (i, j, k) => { let h = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export class ArenaView {
  constructor(arena, scene, opts = {}) {
    this.A = arena; this.scene = scene; this.lite = !!opts.lite;
    this.root = new THREE.Group(); this.root.name = 'territorio_do_caos'; scene.add(this.root);
    this.radius = this.lite ? 2 : 3; this.res = this.lite ? 26 : 40;
    this.sectors = new Map(); this.queue = [];
    const tex = detailTexture(); tex.repeat.set(SECTOR / 9, SECTOR / 9);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.95, metalness: 0 });
    this.rockMat = new THREE.MeshStandardMaterial({ color: 0x8a7a68, roughness: 0.92, metalness: 0.02 });
    this.rockGeo = rockGeometry(7);
    this.veg = vegGeos();
    this.vegMat = {
      bush: new THREE.MeshStandardMaterial({ color: 0x6f6a3c, roughness: 1 }),
      tuft: new THREE.MeshStandardMaterial({ color: 0xb9a86a, roughness: 1 }),
      cactus: new THREE.MeshStandardMaterial({ color: 0x5f7a3a, roughness: 0.85, flatShading: true }),
      tree: new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 1, flatShading: true }),
      log: new THREE.MeshStandardMaterial({ color: 0x6b5340, roughness: 1, flatShading: true }),
    };
    this.buildFar();
    this.buildSupplies();
    this.buildLandmarks();
  }
  colorAt(x, z, out) {
    const A = this.A, s = A.surface(x, z, this._s || (this._s = {}));
    const c = out.copy(COL[SURF.dirt]);
    c.lerp(COL[SURF.sand], A.sandField(x, z)); c.lerp(COL[SURF.gravel], A.gravelField(x, z) * 0.9); c.lerp(COL[SURF.grass], A.grassField(x, z) * 0.85); c.lerp(COL[SURF.rock], A.rockField(x, z) * 0.9);
    // inclinação escurece; montanhas acinzentadas
    const n = A.normal(x, z, this._n || (this._n = {}));
    c.multiplyScalar(0.72 + 0.28 * Math.pow(n.ny, 4));
    if (s.surf === SURF.rock) c.offsetHSL(0, -0.05, 0);
    return c;
  }
  grid(x0, z0, size, res, hOff = 0) {
    const n = res + 1, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), tmp = new THREE.Color();
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = x0 + (i / res) * size, z = z0 + (j / res) * size, k = i * n + j;
      pos[k * 3] = x; pos[k * 3 + 1] = this.A.height(x, z) + hOff; pos[k * 3 + 2] = z;
      this.colorAt(x, z, tmp); col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
      uv[k * 2] = i / res; uv[k * 2 + 1] = j / res;
    }
    const idx = []; for (let i = 0; i < res; i++) for (let j = 0; j < res; j++) { const a = i * n + j, b = a + n; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
  buildFar() {
    const size = HALF * 2 + 1200, res = this.lite ? 64 : 96;
    const g = this.grid(-size / 2, -size / 2, size, res, -1.2);
    const m = this.mat.clone(); m.map = null; m.polygonOffset = true; m.polygonOffsetFactor = 2; m.polygonOffsetUnits = 4;
    this.far = new THREE.Mesh(g, m); this.far.receiveShadow = false; this.root.add(this.far);
  }
  buildSupplies() {
    this.supplyMeshes = [];
    const glow = new THREE.MeshBasicMaterial({ color: 0x29d8ff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const s of this.A.supplies) {
      const g = new THREE.Group(), y = this.A.height(s.x, s.z);
      const mat = new THREE.MeshStandardMaterial({ color: s.type === 'repair' ? 0x2fbf6a : 0xff8a2a, roughness: 0.6, metalness: 0.3, emissive: s.type === 'repair' ? 0x0d3a20 : 0x3a1a05 });
      for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.9), mat); b.position.set((k - 1) * 1.25, 0.4, 0); b.rotation.y = k * 0.3; g.add(b); }
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.4, 40, 12, 1, true), glow); beam.position.y = 20; g.add(beam);
      g.position.set(s.x, y, s.z); this.root.add(g); this.supplyMeshes.push({ s, g, beam, mat });
    }
  }
  // pontos de referência: sempre visíveis (orientação de longe)
  buildLandmarks() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x8c6f58, roughness: 0.92, flatShading: true });
    for (const L of this.A.landmarks) {
      if (!L.pillars) continue;
      for (const r of L.pillars) {
        const g = r.kind === 'spire' ? new THREE.CylinderGeometry(r.r * 0.35, r.r, 1, 7, 4) : new THREE.CylinderGeometry(r.r * 0.85, r.r * 1.05, 1, 8, 4);
        const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.85 + Math.sin(i * 12.9898) * 0.15; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat); m.scale.y = r.h; m.position.set(r.x, r.y + r.h / 2 - 0.5, r.z); m.rotation.y = r.rot; m.castShadow = true; this.root.add(m);
      }
      if (L.kind === 'arch') {
        // vão do arco ligando os topos dos pilares (passagem por baixo livre)
        const [a, b] = L.pillars, ya = a.y + a.h - 1.5, yb = b.y + b.h - 1.5, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, top = Math.max(ya, yb) + 4;
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a.x, ya, a.z), new THREE.Vector3(mx, top + 3, mz), new THREE.Vector3(b.x, yb, b.z));
        const span = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 3.2, 8), mat); span.castShadow = true; this.root.add(span);
      }
    }
  }
  sectorKey(i, j) { return i * 64 + j; }
  buildSector(i, j) {
    const x0 = -HALF + i * SECTOR, z0 = -HALF + j * SECTOR;
    const grp = new THREE.Group();
    const ter = new THREE.Mesh(this.grid(x0, z0, SECTOR, this.res), this.mat); ter.receiveShadow = true; grp.add(ter);
    // rochas do setor (instanciadas)
    const rocks = this.A.rocksNear(x0 + SECTOR / 2, z0 + SECTOR / 2, SECTOR * 0.72).filter((r) => !r.landmark && r.x >= x0 && r.x < x0 + SECTOR && r.z >= z0 && r.z < z0 + SECTOR && (!this.lite || r.size > 0));
    if (rocks.length) {
      const im = new THREE.InstancedMesh(this.rockGeo, this.rockMat, rocks.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
      rocks.forEach((r, k) => { e.set(0, r.rot, 0); q.setFromEuler(e); sc.set(r.r * 1.05, r.h, r.r * 1.05); p.set(r.x, r.y - 0.15 * r.h, r.z); M.compose(p, q, sc); im.setMatrixAt(k, M); });
      im.castShadow = !this.lite; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im);
    }
    this.buildVeg(grp, i, j, x0, z0);
    this.root.add(grp);
    return grp;
  }
  // vegetação do setor: posições determinísticas por setor; densidade pela superfície (capim/arbustos no gramado e na
  // terra, cactos na areia, árvores secas e troncos raros); nada sobre suprimentos e áreas de reaparecimento
  buildVeg(grp, i, j, x0, z0) {
    const A = this.A, dens = this.lite ? 0.35 : 1, out = { bush: [], tuft: [], cactus: [], tree: [], log: [] };
    const N = Math.round(260 * dens);
    for (let k = 0; k < N; k++) {
      const x = x0 + hash(i, j, k) * SECTOR, z = z0 + hash(j, i, k + 911) * SECTOR, r = hash(i + 7, j, k);
      if (Math.max(Math.abs(x), Math.abs(z)) > 2350) continue;
      if (A.supplies.some((s) => Math.hypot(s.x - x, s.z - z) < 25)) continue;
      if (A.rocksNear(x, z, 4).some((o) => o.solid && Math.hypot(o.x - x, o.z - z) < o.r + 1.5)) continue;
      const sand = A.sandField(x, z), grass = A.grassField(x, z), rock = A.rockField(x, z);
      let kind = null;
      if (grass > 0.5) kind = r < 0.7 ? 'tuft' : r < 0.95 ? 'bush' : 'tree';
      else if (sand > 0.5) kind = r < 0.08 ? 'cactus' : null;
      else if (rock > 0.5) kind = r < 0.05 ? 'bush' : null;
      else kind = r < 0.25 ? 'tuft' : r < 0.4 ? 'bush' : r < 0.415 ? 'tree' : r < 0.425 ? 'log' : null;
      if (!kind) continue;
      out[kind].push({ x, z, y: A.height(x, z), s: 0.6 + hash(k, i, j) * 0.8, rot: hash(k, j, i) * 6.28 });
    }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    for (const [kind, list] of Object.entries(out)) {
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(this.veg[kind], this.vegMat[kind], list.length);
      list.forEach((o, n) => { e.set(0, o.rot, 0); q.setFromEuler(e); const s = kind === 'bush' ? o.s * 0.9 : kind === 'tree' ? 0.8 + o.s * 0.4 : o.s; sc.set(s, kind === 'bush' ? s * 0.75 : s, s); p.set(o.x, o.y - 0.05, o.z); M.compose(p, q, sc); im.setMatrixAt(n, M); });
      im.castShadow = !this.lite && (kind === 'tree' || kind === 'cactus'); im.computeBoundingSphere(); grp.add(im);
    }
  }
  // chamado a cada quadro com a posição/velocidade do jogador
  update(px, pz, vx = 0, vz = 0, t = 0) {
    const ci = Math.floor((px + HALF) / SECTOR), cj = Math.floor((pz + HALF) / SECTOR);
    // pré-carga na direção do movimento (até 1,2 s à frente)
    const fi = Math.floor((px + vx * 1.2 + HALF) / SECTOR), fj = Math.floor((pz + vz * 1.2 + HALF) / SECTOR);
    const want = new Set(), R = this.radius;
    for (const [ai, aj] of [[ci, cj], [fi, fj]]) for (let i = ai - R; i <= ai + R; i++) for (let j = aj - R; j <= aj + R; j++) {
      if (i < 0 || j < 0 || i >= NS || j >= NS) continue;
      if ((i - ai) ** 2 + (j - aj) ** 2 > (R + 0.5) ** 2) continue;
      want.add(this.sectorKey(i, j));
    }
    // monta os que faltam (o setor sob o jogador primeiro), no máximo 2 por quadro
    const missing = [...want].filter((k) => !this.sectors.has(k)).sort((a, b) => this.d2(a, ci, cj) - this.d2(b, ci, cj));
    for (let n = 0; n < Math.min(2, missing.length); n++) { const k = missing[n]; this.sectors.set(k, this.buildSector(Math.floor(k / 64), k % 64)); }
    // descarrega os distantes (nunca o setor sob um veículo ativo: só sai do conjunto desejado com folga)
    for (const [k, g] of this.sectors) {
      if (want.has(k) || this.d2(k, ci, cj) <= (R + 1.5) ** 2) continue;
      this.root.remove(g); const shared = new Set([this.rockGeo, ...Object.values(this.veg)]); g.traverse((o) => { if (o.isMesh && !shared.has(o.geometry)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.sectors.delete(k);
    }
    for (const m of this.supplyMeshes) { m.beam.visible = m.s.t <= 0; m.g.children.forEach((c, k) => { if (k < 3) c.visible = m.s.t <= 0; }); m.beam.rotation.y = t; }
  }
  d2(k, ci, cj) { const i = Math.floor(k / 64), j = k % 64; return (i - ci) ** 2 + (j - cj) ** 2; }
  loaded() { return this.sectors.size; }
  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } if (o.isInstancedMesh) o.dispose(); });
    this.mat.map?.dispose(); this.mat.dispose(); this.rockMat.dispose(); this.rockGeo.dispose();
    for (const g of Object.values(this.veg)) g.dispose(); for (const m of Object.values(this.vegMat)) m.dispose();
  }
}
