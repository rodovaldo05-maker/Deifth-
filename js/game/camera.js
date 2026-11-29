// OVERDRIVE — Câmera de perseguição amortecida por eixo, FOV por velocidade (tabela da seção 03),
// antecipação de curva, enquadramento combinado carroceria/velocidade no drift, tremor por eventos físicos.
import * as THREE from 'three';
import { clamp, lerp, interpTable } from '../physics/math.js';

// v0.12.2: abre mais cedo (sensação de velocidade já em 80–150 km/h) e continua abrindo até ~400 km/h
export const FOV_TABLE = [[0, 64], [50, 72], [100, 81], [150, 89], [200, 96], [260, 102], [330, 108], [420, 114]];
export const CAM_MODES = ['Perseguição próxima', 'Perseguição distante', 'Capô', 'Para-choque', 'Cockpit'];

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();

export class ChaseCamera {
  constructor(camera, settings) {
    this.cam = camera; this.settings = settings;
    this.mode = 0;
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.dir = new THREE.Vector3(0, 0, 1);
    this.fovH = 65; this.shake = 0; this.roll = 0; this.dist = 0;
    this.t = 0; this.inited = false;
  }

  cycle() { this.mode = (this.mode + 1) % CAM_MODES.length; this.inited = false; return CAM_MODES[this.mode]; }

  addShake(a) { if (!this.settings.reduceMotion) this.shake = Math.min(1.2, this.shake + a); }

  update(dt, car, vehicle, world, lookBack) {
    const s = this.settings;
    this.t += dt;
    const root = car.root;
    const fwd = v1.set(0, 0, 1).applyQuaternion(root.quaternion);
    const up = v2.set(0, 1, 0).applyQuaternion(root.quaternion);
    const speed = vehicle.speed, kmh = speed * 3.6;
    // FOV horizontal de referência -> vertical pelo aspecto
    let target = interpTable(FOV_TABLE, kmh) + (s.fovOffset || 0);
    if (vehicle.nitroActive) target += 8;
    // empurrão de aceleração: o FOV abre com a aceleração longitudinal (e fecha um pouco na frenagem)
    if (!s.reduceMotion) target += clamp(vehicle.lonAcc / 9.81, -0.8, 1.2) * 4;
    if (vehicle.rt?.mode?.fov && vehicle.modeRamp > 0) target += vehicle.rt.mode.fov * vehicle.modeRamp; // FOV gradual do modo especial (DESORDEM)
    if (this.mode >= 2) target = Math.min(target, 70 + kmh * 0.04 + (s.fovOffset || 0));
    if (s.reduceMotion) target = lerp(65 + (s.fovOffset || 0), target, 0.35);
    this.fovH += (target - this.fovH) * Math.min(1, dt * 2.5);
    const aspect = this.cam.aspect;
    const vfov = 2 * Math.atan(Math.tan(this.fovH * Math.PI / 360) / Math.max(aspect, 1.0)) * 180 / Math.PI;
    this.cam.fov = clamp(vfov, 30, 95);

    if (this.mode >= 2) {
      // câmeras internas presas ao corpo
      const L = car.rt;
      const off = this.mode === 2 ? [0, -L.cgHeight + car.car.dims.height * 0.82, L.bodyFrontZ - car.car.dims.length * 0.42]
        : this.mode === 3 ? [0, -L.cgHeight + 0.55, L.bodyFrontZ + 0.05]
          : [0.36, -L.cgHeight + car.car.dims.height * 0.78, L.a - car.car.dims.wheelbase * 0.62];
      v3.set(off[0], off[1], off[2]).applyQuaternion(root.quaternion).add(root.position);
      this.cam.position.copy(v3);
      const la = v3.clone().addScaledVector(fwd, lookBack ? -20 : 20).addScaledVector(up, this.mode === 4 ? -0.6 : -0.2);
      this.cam.up.copy(up);
      this.cam.lookAt(la);
      if (this.shake > 0 && !s.reduceMotion) { this.cam.rotation.z += (Math.random() - 0.5) * this.shake * 0.01; }
      this.shake = Math.max(0, this.shake - dt * 2);
      this.cam.updateProjectionMatrix();
      return;
    }
    // direção de enquadramento: mistura carroceria e vetor velocidade (drift)
    const vdir = v3.set(vehicle.vel.x, 0, vehicle.vel.z);
    const fwdFlat = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
    let frame = fwdFlat.clone();
    if (speed > 3 && vehicle.speedFwd > 0) {
      vdir.normalize();
      const blend = clamp(Math.abs(vehicle.beta) * 1.4, 0, 0.62);
      frame.lerp(vdir, blend).normalize();
    }
    if (lookBack) frame.negate();
    if (!this.inited) this.dir.copy(frame);
    // amortecimento angular do enquadramento (antecipa a curva pela taxa de guinada)
    const k = 1 - Math.exp(-dt * (s.reduceMotion ? 4 : 6));
    this.dir.lerp(frame, k).normalize();
    const far = this.mode === 1;
    const baseDist = (far ? 8.6 : 6.1) + car.car.dims.length * 0.35;
    const accelLag = clamp(vehicle.lonAcc / 9.81, -1.2, 1.5);
    // em alta a câmera desce e se aproxima (o FOV aberto compensa): mais chão passando perto da lente
    const sp = clamp(kmh / 300, 0, 1);
    const distT = baseDist + accelLag * 0.75 - sp * 0.9;
    this.dist += (distT - this.dist) * Math.min(1, dt * 3);
    if (!this.inited) this.dist = distT;
    const height = (far ? 2.6 : 1.85) + car.car.dims.height * 0.25 - sp * 0.35;
    const desired = v1.copy(root.position).addScaledVector(this.dir, -this.dist);
    desired.y = root.position.y + height;
    // evita atravessar o solo
    if (world && world.groundAt) {
      const g = { h: 0, nx: 0, ny: 1, nz: 0, surf: 0 };
      world.groundAt(desired.x, desired.z, vehicle.trackHint, g);
      desired.y = Math.max(desired.y, g.h + 0.6);
    }
    if (!this.inited) { this.pos.copy(desired); this.inited = true; }
    // mola criticamente amortecida por eixo (lateral mais rápida, vertical suave)
    const kx = s.reduceMotion ? 6 : 9, ky = 6;
    const a = 1 - Math.exp(-dt * kx), b = 1 - Math.exp(-dt * ky);
    this.pos.x += (desired.x - this.pos.x) * a;
    this.pos.z += (desired.z - this.pos.z) * a;
    this.pos.y += (desired.y - this.pos.y) * b;
    // olha um pouco à frente, na direção do movimento
    const ahead = clamp(speed * 0.12, 0, 6);
    const look = v2.copy(root.position).addScaledVector(this.dir, ahead);
    look.y = root.position.y + 0.75;
    this.look.lerp(look, Math.min(1, dt * 12));
    if (this.look.lengthSq() === 0) this.look.copy(look);
    // tremor: ruído contínuo filtrado, apenas eventos físicos e velocidade alta
    let sx = 0, sy = 0;
    if (!s.reduceMotion && s.shake !== false) {
      const surf = vehicle.wheels.reduce((m, w) => Math.max(m, w.contact && w.surf >= 1 ? (w.surf === 1 ? 0.35 : 0.6) : 0), 0);
      const amp = this.shake * 0.25 + surf * clamp(kmh / 150, 0, 1) * 0.06 + clamp((kmh - 90) / 260, 0, 1) * 0.035 + (vehicle.nitroActive ? 0.02 : 0);
      sx = (Math.sin(this.t * 37.1) + Math.sin(this.t * 23.7)) * amp;
      sy = (Math.sin(this.t * 41.3) + Math.sin(this.t * 19.1)) * amp;
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);
    this.cam.position.set(this.pos.x + sx * 0.3, this.pos.y + sy * 0.2, this.pos.z);
    // inclinação lateral discreta pela aceleração lateral
    const rollT = s.reduceMotion ? 0 : clamp(-vehicle.latAcc / 9.81, -1.5, 1.5) * 0.025;
    this.roll += (rollT - this.roll) * Math.min(1, dt * 3);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(this.look);
    this.cam.rotateZ(this.roll);
    this.cam.updateProjectionMatrix();
  }
}
