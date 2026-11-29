// OVERDRIVE — Cena de garagem/vitrine 3D para menus: piso refletivo, plataforma giratória, neon e softboxes.
// Câmera orbitável (arrastar/toque), transições para pontos de inspeção.
import * as THREE from 'three';
import { buildCarModel } from './carModel.js';
import * as TX from './textures.js';

export class Showroom {
  constructor(renderer, envTex) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07090d);
    this.scene.environment = envTex;
    this.scene.fog = new THREE.Fog(0x07090d, 18, 42);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
    this.yaw = 0.7; this.pitch = 0.16; this.dist = 8.2; this.target = new THREE.Vector3(0, 0.6, 0);
    this.goal = { yaw: 0.7, pitch: 0.16, dist: 8.2, tx: 0, ty: 0.6, tz: 0 };
    this.auto = true; this.offsetX = 0;
    this.build();
    this.bindDrag(renderer.domElement);
  }

  build() {
    const s = this.scene;
    // piso refletivo escuro
    const c = TX.canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#14171c'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = '#1e232a'; g.lineWidth = 4; for (let x = 0; x <= 512; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(512, x); g.stroke(); }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ map: TX.tex(c, { repeat: [16, 16] }), roughness: 0.34, metalness: 0.35 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
    // plataforma giratória
    this.turntable = new THREE.Group(); s.add(this.turntable);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.5, 0.08, 64), new THREE.MeshStandardMaterial({ color: 0x1a1e25, roughness: 0.25, metalness: 0.8 }));
    disc.position.y = 0.04; disc.receiveShadow = true; s.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.025, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x00d9ff).multiplyScalar(2) }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.085; s.add(ring);
    // paredes com faixas neon e softboxes
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x101319, roughness: 0.8, side: THREE.BackSide });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 14, 48, 1, true), wallMat); wall.position.y = 7; s.add(wall);
    const neon = (col, y, a0, len) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(21.8, 21.8, 0.12, 48, 1, true, a0, len), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.2), side: THREE.BackSide }));
      m.position.y = y; s.add(m);
    };
    neon(0x00d9ff, 1.2, 0, Math.PI * 2); neon(0xa878ff, 4.2, 0.5, 2.5); neon(0xff6533, 4.2, 3.6, 2.2);
    for (let i = 0; i < 3; i++) {
      const sb = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(0.75) }));
      sb.position.set((i - 1) * 7.5, 8, 0); sb.rotation.x = Math.PI / 2; s.add(sb);
    }
    // luzes
    s.add(new THREE.HemisphereLight(0xa8c4ff, 0x15110d, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(4, 9, 5); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -5; key.shadow.camera.right = 5; key.shadow.camera.top = 5; key.shadow.camera.bottom = -5; key.shadow.bias = -0.0005;
    s.add(key);
    const rim = new THREE.DirectionalLight(0x7fd6ff, 1.2); rim.position.set(-6, 3, -6); s.add(rim);
    const spot = new THREE.SpotLight(0xffe2c4, 5, 30, 0.5, 0.6); spot.position.set(0, 10, 0); spot.target.position.set(0, 0, 0); s.add(spot, spot.target);
  }

  setCar(car, rt, paint, aeroLevel) {
    if (this.model) { this.turntable.remove(this.model.root); disposeTree(this.model.root); }
    this.model = buildCarModel(car, rt, paint, { aeroLevel });
    this.model.root.position.y = rt.cgHeight + 0.08;
    this.model.setLights(true);
    this.model.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.turntable.add(this.model.root);
    this.carLen = car.dims.length;
    return this.model;
  }

  focus(kind) {
    const L = this.carLen || 4.4;
    const presets = {
      wide: { yaw: 0.7, pitch: 0.16, dist: 5.4 + L * 0.95, tx: 0, ty: 0.6, tz: 0 },
      wheel: { yaw: 0.95, pitch: 0.08, dist: 3.2, tx: 0.6, ty: 0.4, tz: L * 0.3 },
      side: { yaw: Math.PI / 2, pitch: 0.05, dist: 5.5 + L * 0.4, tx: 0, ty: 0.55, tz: 0 },
      rear: { yaw: Math.PI - 0.6, pitch: 0.16, dist: 5.6 + L * 0.4, tx: 0, ty: 0.6, tz: 0 },
      front: { yaw: 0.35, pitch: 0.12, dist: 4.6 + L * 0.4, tx: 0, ty: 0.55, tz: 0.5 },
    };
    const p = presets[kind] || presets.wide;
    Object.assign(this.goal, p);
    this.auto = kind === 'wide';
  }

  bindDrag(el) {
    let down = false, lx = 0, ly = 0, id = null;
    el.addEventListener('pointerdown', (e) => { if (!this.active) return; down = true; id = e.pointerId; lx = e.clientX; ly = e.clientY; this.auto = false; });
    window.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== id) return;
      this.goal.yaw -= (e.clientX - lx) * 0.006; this.goal.pitch = THREE.MathUtils.clamp(this.goal.pitch + (e.clientY - ly) * 0.004, 0.02, 0.9);
      lx = e.clientX; ly = e.clientY;
    });
    window.addEventListener('pointerup', (e) => { if (e.pointerId === id) down = false; });
    el.addEventListener('wheel', (e) => { if (!this.active) return; this.goal.dist = THREE.MathUtils.clamp(this.goal.dist + e.deltaY * 0.004, 2.5, 14); }, { passive: true });
  }

  update(dt, aspect) {
    if (this.auto) this.goal.yaw += dt * 0.12;
    const k = 1 - Math.exp(-dt * 4);
    this.yaw += (this.goal.yaw - this.yaw) * k; this.pitch += (this.goal.pitch - this.pitch) * k; this.dist += (this.goal.dist - this.dist) * k;
    this.target.x += (this.goal.tx - this.target.x) * k; this.target.y += (this.goal.ty - this.target.y) * k; this.target.z += (this.goal.tz - this.target.z) * k;
    const c = this.camera;
    c.aspect = aspect;
    c.position.set(this.target.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist, this.target.y + Math.sin(this.pitch) * this.dist, this.target.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist);
    c.lookAt(this.target);
    // desloca o enquadramento para abrir espaço para painéis (offset de vista)
    if (this.offsetX) c.setViewOffset(1000, 1000, -this.offsetX * 1000, 0, 1000, 1000); else c.clearViewOffset();
    c.updateProjectionMatrix();
    if (this.model) this.model.update(null, dt, 0);
  }
}

export function disposeTree(root) {
  root.traverse((o) => {
    if (o.isMesh || o.isSprite) {
      o.geometry?.dispose();
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (!m) continue; for (const k of ['map', 'emissiveMap']) if (m[k] && m[k].isCanvasTexture) m[k].dispose(); m.dispose(); }
    }
  });
}
