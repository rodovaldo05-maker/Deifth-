// Mecanismos secundários que reagem à pose real: pistões entre âncoras, placas intermediárias,
// placas acionadas por ângulo articular, engrenagens com relação de transmissão, ventoinhas,
// aletas de radiador, bocais de propulsão, molas e cabos. Atualizados após a pose (render).
import * as THREE from 'three';
import { V3, Q, clamp, lerp } from '../core/math.js';

const _a = new V3(), _b = new V3(), _c = new V3(), _q = new Q(), _q2 = new Q(), _m = new THREE.Matrix4();
const Z = new V3(0, 0, 1), Y = new V3(0, 1, 0);

// Ângulo de torção de um quaternion local em torno de um eixo local
export function twistAngle(q, axis) {
  const d = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  return 2 * Math.atan2(d, q.w);
}

// Pistão: carcaça presa em A apontando para B; haste presa em B apontando para A. Telescópico.
export class Piston {
  constructor(rig, boneA, offA, boneB, offB, r, mats, opts = {}) {
    this.rig = rig; this.a = rig.bones[boneA]; this.b = rig.bones[boneB];
    this.offA = offA.clone(); this.offB = offB.clone();
    const rest = rig.restWorld(boneA, offA).distanceTo(rig.restWorld(boneB, offB));
    this.restLen = rest;
    const hl = rest * (opts.housing ?? 0.62), rl = rest * (opts.rod ?? 0.62);
    this.housing = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, hl, 10).translate(0, hl / 2, 0).rotateX(Math.PI / 2), mats[opts.housingMat || 'struct']);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.25, r * 1.2, 10).rotateX(Math.PI / 2), mats.joint);
    this.housing.add(cap);
    this.rod = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, rl, 8).translate(0, rl / 2, 0).rotateX(Math.PI / 2), mats.chrome);
    const cap2 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.9, r * 1.1, 8).rotateX(Math.PI / 2), mats.joint);
    this.rod.add(cap2);
    for (const m of [this.housing, this.rod]) { m.castShadow = true; rig.root.add(m); }
    this.compression = 0; this.prevLen = rest; this.speed = 0;
  }
  update(dt) {
    const pa = this.a.localToWorld(_a.copy(this.offA)), pb = this.b.localToWorld(_b.copy(this.offB));
    const len = pa.distanceTo(pb);
    this.speed = dt > 0 ? (len - this.prevLen) / dt : 0; this.prevLen = len;
    this.compression = clamp((this.restLen - len) / (this.restLen * 0.4), -1, 1);
    const root = this.rig.root;
    root.worldToLocal(pa); root.worldToLocal(pb);
    this.housing.position.copy(pa); this.housing.lookAt(_c.copy(pb).applyMatrix4(root.matrixWorld));
    this.rod.position.copy(pb); this.rod.lookAt(_c.copy(pa).applyMatrix4(root.matrixWorld));
  }
}

// Placa intermediária: orientação interpolada entre dois ossos, ancorada na articulação (joelho, cotovelo, ombro)
export class MidPlate {
  constructor(rig, boneA, boneB, t, mesh, jointBone = boneB) {
    this.rig = rig; this.a = rig.bones[boneA]; this.b = rig.bones[boneB]; this.j = rig.bones[jointBone]; this.t = t; this.mesh = mesh;
    // mesh já está em coordenadas relativas à articulação (repouso)
    rig.root.add(mesh);
  }
  update() {
    const qa = this.a.getWorldQuaternion(_q), qb = this.b.getWorldQuaternion(_q2);
    const qw = qa.slerp(qb, this.t);
    const p = this.j.getWorldPosition(_a);
    const root = this.rig.root;
    root.worldToLocal(p);
    this.mesh.position.copy(p);
    root.getWorldQuaternion(_q2).invert();
    this.mesh.quaternion.copy(_q2.multiply(qw));
  }
}

// Placa acionada: filho de um osso, gira em torno de uma dobradiça local em função do ângulo de outro osso
export class DrivenPlate {
  constructor(pivot, srcBone, srcAxis, hingeAxis, gain, min, max, bias = 0) {
    this.pivot = pivot; this.src = srcBone; this.srcAxis = srcAxis; this.hinge = hingeAxis; this.gain = gain; this.min = min; this.max = max; this.bias = bias; this.angle = 0;
    this.extra = 0; // abertura extra (calor, retração aerodinâmica)
  }
  update(dt) {
    const a = twistAngle(this.src.quaternion, this.srcAxis) * this.gain + this.bias + this.extra;
    this.angle = lerp(this.angle, clamp(a, this.min, this.max), 1 - Math.exp(-20 * dt));
    this.pivot.quaternion.setFromAxisAngle(this.hinge, this.angle);
  }
}

// Engrenagens: rotação proporcional ao ângulo articular; par engrenado gira oposto na razão dos dentes
export class GearPair {
  constructor(gearA, gearB, srcBone, srcAxis, ratio, teethA, teethB) {
    this.a = gearA; this.b = gearB; this.src = srcBone; this.axis = srcAxis; this.ratio = ratio; this.k = teethA / teethB;
  }
  update() {
    const ang = twistAngle(this.src.quaternion, this.axis) * this.ratio;
    this.a.rotation.z = ang; if (this.b) this.b.rotation.z = -ang * this.k + Math.PI / 12;
  }
}

export class Fan {
  constructor(mesh, axis = 'z') { this.mesh = mesh; this.axis = axis; this.rpm = 400; this.target = 400; this.ang = 0; }
  update(dt) { this.rpm = lerp(this.rpm, this.target, 1 - Math.exp(-2 * dt)); this.ang += this.rpm / 60 * Math.PI * 2 * dt; this.mesh.rotation[this.axis] = this.ang; }
}

// Aletas (radiador/ventilação): abrem conforme calor
export class Louvers {
  constructor(fins, axis, maxAng) { this.fins = fins; this.axis = axis; this.max = maxAng; this.open = 0; this.target = 0; }
  update(dt) { this.open = lerp(this.open, this.target, 1 - Math.exp(-4 * dt)); for (const f of this.fins) f.rotation[this.axis] = this.open * this.max * (f.userData.dir || 1); }
}

// Bocal de propulsão com cardan e chama aditiva
export class Thruster {
  constructor(nozzle, flame, light) { this.nozzle = nozzle; this.flame = flame; this.thrust = 0; this.target = 0; this.gimbal = new V3(); this.t = 0; this.light = light; }
  update(dt) {
    this.thrust = lerp(this.thrust, this.target, 1 - Math.exp(-12 * dt)); this.t += dt;
    this.nozzle.rotation.x = lerp(this.nozzle.rotation.x, clamp(this.gimbal.x, -0.5, 0.5), 1 - Math.exp(-10 * dt));
    this.nozzle.rotation.z = lerp(this.nozzle.rotation.z, clamp(this.gimbal.z, -0.5, 0.5), 1 - Math.exp(-10 * dt));
    const s = this.thrust;
    this.flame.visible = s > 0.02;
    const flick = 1 + Math.sin(this.t * 61) * 0.08 + Math.sin(this.t * 37) * 0.06;
    this.flame.scale.set(0.6 + s * 0.4, (0.2 + s * 1.2) * flick, 0.6 + s * 0.4);
    this.flame.material.opacity = clamp(s * 1.2, 0, 0.95);
  }
}

// Mola de suspensão entre âncoras (escala ao longo do eixo)
export class SpringLink {
  constructor(rig, boneA, offA, boneB, offB, mesh, restLen) {
    this.rig = rig; this.a = rig.bones[boneA]; this.b = rig.bones[boneB]; this.offA = offA.clone(); this.offB = offB.clone(); this.mesh = mesh; this.restLen = restLen;
    rig.root.add(mesh);
  }
  update() {
    const pa = this.a.localToWorld(_a.copy(this.offA)), pb = this.b.localToWorld(_b.copy(this.offB));
    const len = pa.distanceTo(pb);
    const root = this.rig.root;
    const mid = _c.addVectors(pa, pb).multiplyScalar(0.5);
    this.mesh.position.copy(root.worldToLocal(mid.clone()));
    const dir = _b.sub(pa).normalize();
    root.getWorldQuaternion(_q2).invert();
    _q.setFromUnitVectors(Y, dir);
    this.mesh.quaternion.copy(_q2.multiply(_q));
    this.mesh.scale.set(1, len / this.restLen, 1);
  }
}

// Cabo flexível com comprimento limitado (curva com flecha), segmentos rígidos curtos
export class Cable {
  constructor(rig, boneA, offA, boneB, offB, r, mat, segs = 7, slack = 1.12) {
    this.rig = rig; this.a = rig.bones[boneA]; this.b = rig.bones[boneB]; this.offA = offA.clone(); this.offB = offB.clone();
    this.len = rig.restWorld(boneA, offA).distanceTo(rig.restWorld(boneB, offB)) * slack;
    this.segs = [];
    for (let i = 0; i < segs; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 6, 1, true), mat);
      rig.root.add(m); this.segs.push(m);
    }
    this.pts = Array.from({ length: segs + 1 }, () => new V3());
  }
  update() {
    const root = this.rig.root;
    const pa = root.worldToLocal(this.a.localToWorld(_a.copy(this.offA)));
    const pb = root.worldToLocal(this.b.localToWorld(_b.copy(this.offB)));
    const d = pa.distanceTo(pb);
    const sag = Math.sqrt(Math.max(0, this.len * this.len - d * d)) * 0.35;
    const n = this.segs.length;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      this.pts[i].lerpVectors(pa, pb, t); this.pts[i].y -= sag * 4 * t * (1 - t);
    }
    for (let i = 0; i < n; i++) {
      const m = this.segs[i], p0 = this.pts[i], p1 = this.pts[i + 1];
      m.position.addVectors(p0, p1).multiplyScalar(0.5);
      const l = p0.distanceTo(p1);
      _c.subVectors(p1, p0).normalize();
      m.quaternion.setFromUnitVectors(Y, _c);
      m.scale.set(1, l, 1);
    }
  }
}
