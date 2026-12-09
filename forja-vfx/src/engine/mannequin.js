// Manequim de teste. Baseado no corpo articulado de corpo_base.html
// (buildPlayerInto + prepararEncaixes): mesmas proporções, pivôs de ombro,
// cotovelo, quadril e joelho, e mãos com dedos. Aqui com aparência neutra
// (sem cabelo, roupa ou acessórios) e escalado para ~1,8 m de altura.

import * as THREE from 'three';
import { BASE_POSE } from './animations.js';

const _up = new THREE.Vector3();

const BODYK = 0.76;
const WORLD_SCALE = 0.665; // corpo original ≈ 2,7 u → ≈ 1,8 m
const K = BODYK * WORLD_SCALE; // unidades do corpo → metros
// alturas dos pivôs em unidades do corpo
const HIP_Y = 1.55, PELVIS_Y = 1.6, WAIST_Y = 1.75, NECK_Y = 3.0;
const KNEE_DROP = 0.56, ANKLE_DROP = 0.77; // quadril → joelho; joelho → tornozelo (centro da bota)

// Medidas das pernas em metros (para o IK das animações do jogo).
export const MANNEQUIN_LEGS = {
  scale: K, pelvisY: PELVIS_Y,
  hipY: HIP_Y * K, kneeY: (HIP_Y - KNEE_DROP) * K, ankleY: (HIP_Y - KNEE_DROP - ANKLE_DROP) * K,
  thigh: KNEE_DROP * K, shin: ANKLE_DROP * K,
};

const PAL = {
  skin: 0x8d96a3,
  shirt: 0x2f343d,
  shirtHi: 0x3a404a,
  pants: 0x252930,
  belt: 0x16a3b8,
  boot: 0x1a1d22,
  sole: 0x111316,
  eye: 0xe9f6ff,
  iris: 0x1a1f26,
};

function pixelTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 8;
  const c = cv.getContext('2d');
  let sd = 7;
  const r = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const v = Math.round(218 + r() * 37);
    c.fillStyle = `rgb(${v},${v},${v})`;
    c.fillRect(x, y, 1, 1);
  }
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Mannequin {
  constructor() {
    this.box = new THREE.BoxGeometry(1, 1, 1);
    this.texture = pixelTexture();
    this.materials = new Map();
    this.root = new THREE.Group();
    this.root.name = 'manequim';
    this.body = new THREE.Group();
    this.body.scale.setScalar(BODYK * WORLD_SCALE);
    this.root.add(this.body);
    this.build();
    this.ownGeometries = [];
    this.mergeStatic(this.body);
    this.anchors = this.createAnchors();
    this.markers = this.createMarkers();
    this.pose();
    this.root.updateMatrixWorld(true);
  }

  mat(c) {
    if (!this.materials.has(c)) this.materials.set(c, new THREE.MeshLambertMaterial({ color: c, map: this.texture }));
    return this.materials.get(c);
  }

  add(parent, w, h, d, c, x, y, z) {
    const m = new THREE.Mesh(this.box, this.mat(c));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  build() {
    const add = this.add.bind(this);
    // pivôs: pelve (quadril), parte de cima (cintura) e pescoço, para as animações do jogo
    const pelvis = new THREE.Group(); pelvis.name = 'pelve'; pelvis.position.y = PELVIS_Y; this.body.add(pelvis);
    const upper = new THREE.Group(); upper.name = 'tronco'; upper.position.y = WAIST_Y - PELVIS_Y; pelvis.add(upper);
    const neck = new THREE.Group(); neck.name = 'pescoco'; neck.position.y = NECK_Y - WAIST_Y; upper.add(neck);
    this.pelvis = pelvis; this.upper = upper; this.neck = neck;
    const T = new THREE.Group(); T.position.y = 0.336 - WAIST_Y; T.scale.set(1.03, 1.325, 0.96); upper.add(T);
    const H = new THREE.Group(); H.position.y = 1.1775 - NECK_Y; H.scale.setScalar(0.93); neck.add(H);

    // pernas: coxa (quadril) e canela (joelho)
    const leg = s => {
      const p = new THREE.Group(); p.position.set(s * 0.32, HIP_Y - PELVIS_Y, 0); pelvis.add(p);
      add(p, 0.38, 0.62, 0.4, PAL.pants, 0, -0.3, 0);
      add(p, 0.4, 0.08, 0.42, PAL.pants, 0, -0.03, 0);
      const k = new THREE.Group(); k.position.set(0, -0.56, 0); p.add(k);
      add(k, 0.36, 0.16, 0.38, PAL.pants, 0, -0.04, 0.01);
      add(k, 0.34, 0.5, 0.36, PAL.pants, 0, -0.36, 0);
      add(k, 0.4, 0.32, 0.56, PAL.boot, 0, -0.77, 0.06);
      add(k, 0.38, 0.14, 0.2, PAL.boot, 0, -0.84, 0.32);
      add(k, 0.42, 0.07, 0.6, PAL.sole, 0, -0.955, 0.06);
      p.userData.knee = k;
      return p;
    };
    this.legL = leg(-1); this.legR = leg(1);

    // quadril, cintura e peito
    add(T, 0.76, 0.26, 0.46, PAL.pants, 0, 1.0, 0);
    add(T, 0.8, 0.1, 0.5, PAL.belt, 0, 1.12, 0);
    add(T, 0.72, 0.4, 0.44, PAL.shirt, 0, 1.36, 0);
    add(T, 0.92, 0.5, 0.52, PAL.shirt, 0, 1.72, 0);
    add(T, 1.02, 0.18, 0.5, PAL.shirtHi, 0, 1.92, 0);

    // pescoço e cabeça
    add(H, 0.26, 0.12, 0.26, PAL.skin, 0, 2.0, 0);
    add(H, 0.6, 0.6, 0.58, PAL.skin, 0, 2.25, 0);
    [-1, 1].forEach(s => {
      add(H, 0.12, 0.13, 0.04, PAL.eye, s * 0.14, 2.29, 0.3);
      add(H, 0.06, 0.1, 0.03, PAL.iris, s * 0.14, 2.29, 0.325);
      add(H, 0.16, 0.04, 0.05, 0x5d6570, s * 0.14, 2.42, 0.3);
      add(H, 0.06, 0.14, 0.1, PAL.skin, s * 0.33, 2.25, 0);
    });
    add(H, 0.08, 0.12, 0.09, 0x7a838f, 0, 2.2, 0.33);
    add(H, 0.2, 0.035, 0.04, 0x4c535c, 0, 2.07, 0.3);

    // braços: ombro, braço, cotovelo, antebraço e mão com dedos
    const arm = s => {
      const p = new THREE.Group(); p.position.set(s * 0.76, 2.8 - WAIST_Y, 0); const sd = -s;
      add(p, 0.4, 0.32, 0.4, PAL.shirtHi, 0, -0.04, 0);
      add(p, 0.3, 0.5, 0.33, PAL.shirt, 0, -0.36, 0);
      const fore = new THREE.Group(); fore.position.set(0, -0.72, 0); fore.rotation.x = -0.14; p.add(fore);
      add(fore, 0.3, 0.14, 0.32, PAL.skin, 0, 0, 0);
      add(fore, 0.28, 0.42, 0.3, PAL.skin, 0, -0.24, 0);
      add(fore, 0.27, 0.2, 0.29, PAL.skin, 0, -0.56, 0.01);
      add(fore, 0.09, 0.15, 0.1, PAL.skin, sd * 0.15, -0.53, 0.11);
      for (let f = 0; f < 4; f++) add(fore, 0.055, 0.14, 0.08, PAL.skin, (f - 1.5) * 0.062, -0.71, 0.07);
      upper.add(p);
      p.userData.fore = fore;
      return p;
    };
    this.armL = arm(-1); this.armR = arm(1);
    this.head = H; this.torso = T;
  }

  // Une as caixas imóveis de um mesmo osso que compartilham material
  // (mesma ideia de agruparPecas do corpo_base): os pivôs continuam livres
  // e as chamadas de desenho caem de ~60 para ~15.
  mergeStatic(parent) {
    for (const child of [...parent.children]) if (child.isGroup) this.mergeStatic(child);
    const byMat = new Map();
    for (const m of parent.children) if (m.isMesh) (byMat.get(m.material) || byMat.set(m.material, []).get(m.material)).push(m);
    for (const [material, items] of byMat) {
      if (items.length < 2) continue;
      const pos = [], nor = [], uv = [], idx = [];
      const v = new THREE.Vector3(), n = new THREE.Vector3();
      for (const m of items) {
        m.updateMatrix();
        const g = m.geometry, nm = new THREE.Matrix3().getNormalMatrix(m.matrix);
        const base = pos.length / 3;
        const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(m.matrix); pos.push(v.x, v.y, v.z);
          n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z);
          uv.push(U.getX(i), U.getY(i));
        }
        for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
        parent.remove(m);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeBoundingSphere();
      this.ownGeometries.push(geo);
      const merged = new THREE.Mesh(geo, material);
      merged.name = 'pecas_unidas';
      geo.computeBoundingBox();
      (this.solids ||= []).push(merged);
      parent.add(merged);
    }
  }

  createAnchors() {
    const fL = this.armL.userData.fore, fR = this.armR.userData.fore;
    const parts = {
      cabeca: [this.head, [0, 2.25, 0]],
      olhos: [this.head, [0, 2.29, 0.34]],
      boca: [this.head, [0, 2.07, 0.33]],
      peito: [this.torso, [0, 1.72, 0.27]],
      costas: [this.torso, [0, 1.72, -0.28]],
      cintura: [this.torso, [0, 1.1, 0]],
      maoE: [fL, [0, -0.61, 0.01]],
      maoD: [fR, [0, -0.61, 0.01]],
      peE: [this.legL.userData.knee, [0, -0.85, 0.08]],
      peD: [this.legR.userData.knee, [0, -0.85, 0.08]],
    };
    const out = {};
    for (const [name, [parent, pos]] of Object.entries(parts)) {
      const a = new THREE.Group();
      a.name = 'encaixe_' + name;
      a.position.set(...pos);
      parent.add(a);
      out[name] = a;
    }
    return out;
  }

  createMarkers() {
    // marcadores dos pontos de emissão (esferas ciano desenhadas por cima de tudo)
    this.markerGeo = new THREE.SphereGeometry(0.045, 10, 8);
    this.markerMat = new THREE.MeshBasicMaterial({ color: 0x35d6f0, depthTest: false, transparent: true, opacity: 0.9 });
    const list = [];
    for (const a of Object.values(this.anchors)) {
      const m = new THREE.Mesh(this.markerGeo, this.markerMat);
      m.renderOrder = 50;
      m.visible = false;
      m.scale.setScalar(1 / (BODYK * WORLD_SCALE)); // compensa a escala do corpo
      a.add(m);
      list.push(m);
    }
    return list;
  }

  setMarkersVisible(v) {
    for (const m of this.markers) m.visible = v;
  }

  // Pose de prontidão: pés afastados, braços levemente abertos.
  pose() {
    this.applyPose(BASE_POSE);
  }

  // Aplica uma pose (ver animations.js). Os pivôs são os do corpo_base.
  applyPose(P) {
    this.armL.rotation.set(...P.aL);
    this.armR.rotation.set(...P.aR);
    this.armL.userData.fore.rotation.set(...P.fL);
    this.armR.userData.fore.rotation.set(...P.fR);
    this.legL.rotation.set(...P.lL);
    this.legR.rotation.set(...P.lR);
    this.legL.userData.knee.rotation.set(...P.kL);
    this.legR.userData.knee.rotation.set(...P.kR);
    this.body.rotation.set(...P.body);
    this.body.position.set(0, P.bob, 0);
    this.root.rotation.y = P.spin;
    this.pelvis.quaternion.identity(); this.pelvis.position.set(0, PELVIS_Y, 0);
    this.upper.rotation.set(...(P.tor || BASE_POSE.tor)); this.neck.rotation.set(...(P.hd || BASE_POSE.hd));
    this.root.updateMatrixWorld(true);
  }

  // Pose vinda das animações do jogo (game-anims.js): quatérnios por articulação.
  // Lado _L do jogo fica em +x, que é o braço/perna "R" deste manequim.
  applyGamePose(G) {
    const q = G.q;
    this.body.quaternion.copy(q.root); this.body.position.set(G.bodyPos[0], G.bodyPos[1], G.bodyPos[2]);
    this.root.rotation.y = 0;
    this.pelvis.quaternion.copy(q.pelvis);
    this.pelvis.position.set(G.pelvisPos[0] / K, PELVIS_Y + G.pelvisPos[1] / K, G.pelvisPos[2] / K);
    this.upper.quaternion.copy(q.upper);
    this.neck.quaternion.copy(q.neck);
    this.armR.quaternion.copy(q.arm_L); this.armL.quaternion.copy(q.arm_R);
    this.armR.userData.fore.quaternion.copy(q.fore_L); this.armL.userData.fore.quaternion.copy(q.fore_R);
    this.legR.quaternion.copy(q.thigh_L); this.legL.quaternion.copy(q.thigh_R);
    this.legR.userData.knee.quaternion.copy(q.shin_L); this.legL.userData.knee.quaternion.copy(q.shin_R);
    this.root.updateMatrixWorld(true);
    // O corpo do jogo é mais fino que estes blocos: deitado ou caindo, o manequim afundaria no chão.
    // Com o tronco inclinado, sobe o corpo o quanto a peça mais baixa passar do chão.
    const tilt = 1 - _up.set(0, 1, 0).applyQuaternion(this.body.quaternion).y; // 0 em pé, 1 deitado
    const w = Math.min(1, Math.max(0, (tilt - 0.08) / 0.17));
    if (w > 0) {
      let minY = Infinity;
      for (const m of this.solids || []) {
        const b = m.geometry.boundingBox;
        for (let i = 0; i < 8; i++) {
          _up.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m.matrixWorld);
          if (_up.y < minY) minY = _up.y;
        }
      }
      const floor = this.root.position.y;
      if (minY < floor) { this.body.position.y += (floor - minY) * w * w * (3 - 2 * w); this.root.updateMatrixWorld(true); }
    }
  }

  // Posição de mundo de um ponto de ligação (funciona com o manequim oculto).
  // 'maos' é o ponto médio entre as duas mãos (rajadas com as duas mãos).
  anchorWorld(name, out) {
    if (name === 'maos') {
      const a = this.anchorWorld('maoE', out), x = a[0], y = a[1], z = a[2];
      this.anchorWorld('maoD', out);
      out[0] = (out[0] + x) / 2; out[1] = (out[1] + y) / 2; out[2] = (out[2] + z) / 2;
      return out;
    }
    const a = this.anchors[name];
    if (!a) { out[0] = out[1] = out[2] = 0; return out; }
    a.updateWorldMatrix(true, false);
    const e = a.matrixWorld.elements;
    out[0] = e[12]; out[1] = e[13]; out[2] = e[14];
    return out;
  }

  dispose() {
    this.box.dispose();
    for (const g of this.ownGeometries) g.dispose();
    this.texture.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.markerGeo.dispose();
    this.markerMat.dispose();
  }
}
