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
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < p.count; i++) { const k = 0.75 + r() * 0.45; p.setXYZ(i, p.getX(i) * k, Math.max(-0.25, p.getY(i)) * k * 0.85, p.getZ(i) * k); }
  g.computeVertexNormals();
  return g;
}

export class ArenaView {
  constructor(arena, scene, opts = {}) {
    this.A = arena; this.scene = scene; this.lite = !!opts.lite;
    this.root = new THREE.Group(); this.root.name = 'territorio_do_caos'; scene.add(this.root);
    this.radius = this.lite ? 2 : 3; this.res = this.lite ? 26 : 40;
    this.sectors = new Map(); this.queue = [];
    const tex = detailTexture(); tex.repeat.set(SECTOR / 9, SECTOR / 9);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.95, metalness: 0 });
    this.rockMat = new THREE.MeshStandardMaterial({ color: 0x8a7f72, roughness: 0.9, metalness: 0.02, flatShading: true });
    this.rockGeo = rockGeometry(7);
    this.buildFar();
    this.buildSupplies();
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
  sectorKey(i, j) { return i * 64 + j; }
  buildSector(i, j) {
    const x0 = -HALF + i * SECTOR, z0 = -HALF + j * SECTOR;
    const grp = new THREE.Group();
    const ter = new THREE.Mesh(this.grid(x0, z0, SECTOR, this.res), this.mat); ter.receiveShadow = true; grp.add(ter);
    // rochas do setor (instanciadas)
    const rocks = this.A.rocksNear(x0 + SECTOR / 2, z0 + SECTOR / 2, SECTOR * 0.72).filter((r) => r.x >= x0 && r.x < x0 + SECTOR && r.z >= z0 && r.z < z0 + SECTOR && (!this.lite || r.size > 0));
    if (rocks.length) {
      const im = new THREE.InstancedMesh(this.rockGeo, this.rockMat, rocks.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
      rocks.forEach((r, k) => { e.set(0, r.rot, 0); q.setFromEuler(e); sc.set(r.r * 1.05, r.h, r.r * 1.05); p.set(r.x, r.y - 0.15 * r.h, r.z); M.compose(p, q, sc); im.setMatrixAt(k, M); });
      im.castShadow = !this.lite; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im);
    }
    this.root.add(grp);
    return grp;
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
      this.root.remove(g); g.traverse((o) => { if (o.isMesh && o.geometry !== this.rockGeo) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.sectors.delete(k);
    }
    for (const m of this.supplyMeshes) { m.beam.visible = m.s.t <= 0; m.g.children.forEach((c, k) => { if (k < 3) c.visible = m.s.t <= 0; }); m.beam.rotation.y = t; }
  }
  d2(k, ci, cj) { const i = Math.floor(k / 64), j = k % 64; return (i - ci) ** 2 + (j - cj) ** 2; }
  loaded() { return this.sectors.size; }
  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } if (o.isInstancedMesh) o.dispose(); });
    this.mat.map?.dispose(); this.mat.dispose(); this.rockMat.dispose(); this.rockGeo.dispose();
  }
}
