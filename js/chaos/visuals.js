// OVERDRIVE — Rally Chaos: efeitos visuais de combate com objetos reaproveitados (pool): rastros de disparo, projéteis,
// minas, destroços, clarões de impacto/explosão, céu e marcador de evento. Orçamentos fixos (mobile) e opção de
// reduzir clarões (configuração "reduzir movimento"). Nada aqui interfere na física.
import * as THREE from 'three';

const WCOL = { mg: 0xffd27a, turret: 0x9fe8ff, shotgun: 0xffb060, cannon: 0xff8a3a, plasma: 0x5af0ff, rockets: 0xff5a2a, mine: 0xff2aa8 };

export class ChaosVisuals {
  constructor(scene, opts = {}) {
    this.scene = scene; this.lite = !!opts.lite; this.reduceFlash = !!opts.reduceFlash;
    this.root = new THREE.Group(); this.root.name = 'chaos_fx'; scene.add(this.root);
    // céu (gradiente) que acompanha a câmera
    const sg = new THREE.SphereGeometry(1, 24, 12), cols = [], top = new THREE.Color('#6f9fd0'), hor = new THREE.Color('#e7d3b0');
    for (let i = 0; i < sg.attributes.position.count; i++) { const y = sg.attributes.position.getY(i); const c = hor.clone().lerp(top, Math.max(0, Math.min(1, y * 1.6 + 0.05))); cols.push(c.r, c.g, c.b); }
    sg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.sky = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -10; this.root.add(this.sky);
    // rastros
    const MAXT = 160; this.maxT = MAXT;
    this.tGeo = new THREE.BufferGeometry(); this.tPos = new Float32Array(MAXT * 6); this.tCol = new Float32Array(MAXT * 6);
    this.tGeo.setAttribute('position', new THREE.BufferAttribute(this.tPos, 3)); this.tGeo.setAttribute('color', new THREE.BufferAttribute(this.tCol, 3));
    this.tLines = new THREE.LineSegments(this.tGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.tLines.frustumCulled = false; this.root.add(this.tLines);
    // projéteis
    this.pMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), 96);
    this.pMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(96 * 3), 3); this.pMesh.frustumCulled = false; this.root.add(this.pMesh);
    // minas
    this.mMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.4, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x1a1a1e, emissive: 0xff2aa8, emissiveIntensity: 1, metalness: 0.5, roughness: 0.4 }), 64);
    this.mMesh.frustumCulled = false; this.root.add(this.mMesh);
    // destroços
    this.dMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.5, 0.8), new THREE.MeshStandardMaterial({ color: 0x232325, roughness: 0.8, metalness: 0.4 }), 128);
    this.dMesh.frustumCulled = false; this.root.add(this.dMesh);
    // clarões (sprites aditivos)
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,200,120,0.8)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.flashTex = new THREE.CanvasTexture(c);
    this.flashes = []; for (let i = 0; i < 24; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); s.visible = false; this.root.add(s); this.flashes.push({ s, life: 0, max: 1, size: 1 }); }
    this.fi = 0;
    // marcador do evento (anel + coluna)
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffc64a, transparent: true, opacity: 0.8, depthWrite: false }));
    this.ring.rotation.x = Math.PI / 2; this.ring.visible = false; this.root.add(this.ring);
    this.col = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.5, 120, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc64a, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.col.visible = false; this.root.add(this.col);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3(); this._c = new THREE.Color();
  }
  flash(x, y, z, size = 2, life = 0.25) {
    if (this.reduceFlash) size *= 0.6;
    const f = this.flashes[this.fi++ % this.flashes.length];
    f.s.position.set(x, y, z); f.life = f.max = life; f.size = size; f.s.visible = true;
  }
  update(S, dt, cam) {
    this.sky.position.copy(cam.position); this.sky.scale.setScalar(cam.far * 0.92); // dentro do alcance da câmera
    // rastros (hitscan)
    let n = 0;
    for (const t of S.tracers) {
      if (n >= this.maxT) break;
      const o = n * 6, col = this._c.setHex(WCOL[t.w] || 0xffffff);
      this.tPos[o] = t.a.x; this.tPos[o + 1] = t.a.y; this.tPos[o + 2] = t.a.z; this.tPos[o + 3] = t.b.x; this.tPos[o + 4] = t.b.y; this.tPos[o + 5] = t.b.z;
      for (let k = 0; k < 2; k++) { this.tCol[o + k * 3] = col.r; this.tCol[o + k * 3 + 1] = col.g; this.tCol[o + k * 3 + 2] = col.b; }
      n++;
    }
    this.tGeo.setDrawRange(0, n * 2); this.tGeo.attributes.position.needsUpdate = true; this.tGeo.attributes.color.needsUpdate = true;
    // projéteis
    const P = this.pMesh; let k = 0;
    for (const p of S.proj) { if (k >= 96) break; this._p.set(p.x, p.y, p.z); this._s.setScalar(p.def.id === 'rockets' ? 1.6 : p.def.id === 'plasma' ? 1.9 : 1.1); this._m.compose(this._p, this._q, this._s); P.setMatrixAt(k, this._m); P.setColorAt(k, this._c.setHex(WCOL[p.def.id] || 0xffffff)); k++; }
    P.count = k; P.instanceMatrix.needsUpdate = true; if (P.instanceColor) P.instanceColor.needsUpdate = true;
    // minas (piscam)
    const M = this.mMesh; k = 0;
    for (const m of S.mines) { if (k >= 64) break; this._p.set(m.x, m.y, m.z); this._s.setScalar(1); this._m.compose(this._p, this._q, this._s); M.setMatrixAt(k++, this._m); }
    M.count = k; M.instanceMatrix.needsUpdate = true; M.material.emissiveIntensity = 0.6 + 0.6 * Math.sin(performance.now() / 120);
    // destroços
    const D = this.dMesh; k = 0;
    for (const d of S.debris) { if (k >= 128) break; this._p.set(d.x, d.y, d.z); this._s.setScalar(d.s * 2); this._q.setFromAxisAngle(this._p.clone().normalize(), d.life * 3); this._m.compose(this._p, this._q, this._s); D.setMatrixAt(k++, this._m); }
    this._q.identity(); D.count = k; D.instanceMatrix.needsUpdate = true;
    // clarões
    for (const f of this.flashes) { if (!f.s.visible) continue; f.life -= dt; if (f.life <= 0) { f.s.visible = false; continue; } const a = f.life / f.max; f.s.material.opacity = a; const sz = f.size * (1.4 - a * 0.4); f.s.scale.set(sz, sz, 1); }
    // evento
    const e = S.event;
    const show = e && (e.kind === 'zone' || e.kind === 'race');
    this.ring.visible = this.col.visible = !!show;
    if (show) { const y = S.arena.height(e.x, e.z); this.ring.position.set(e.x, y + 0.5, e.z); this.ring.scale.setScalar(e.kind === 'zone' ? e.r : 18); this.col.position.set(e.x, y + 60, e.z); this.ring.material.color.setHex(e.kind === 'race' ? 0x29d8ff : 0xffc64a); }
  }
  dispose() { this.scene.remove(this.root); this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); }); }
}
