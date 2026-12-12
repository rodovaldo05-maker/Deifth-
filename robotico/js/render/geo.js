// Construtores de geometria hard-surface: placas chanfradas extrudadas, cascas facetadas,
// caixas com bisel, engrenagens, ventoinhas, aletas. Todas retornam BufferGeometry não indexada
// com position/normal/uv, prontas para mesclar por osso e material.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../../vendor/three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

export function clean(g) {
  let out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(k)) out.deleteAttribute(k);
  if (!out.attributes.uv) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  if (!out.attributes.normal) out.computeVertexNormals();
  out.clearGroups();
  return out;
}
// Posiciona: pos [x,y,z], rot [x,y,z] em radianos (ordem XYZ), escala [x,y,z]
export function place(g, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
  _q.setFromEuler(_e.set(rot[0], rot[1], rot[2]));
  _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(scl[0], scl[1], scl[2]));
  g.applyMatrix4(_m);
  return g;
}
export function merge(list) { const l = list.filter(Boolean).map(clean); return l.length ? mergeGeometries(l, false) : null; }

export function bevelBox(w, h, d, r = 0.015, seg = 2) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  return clean(new RoundedBoxGeometry(w, h, d, seg, Math.max(r, 0.001)));
}
export function box(w, h, d) { return clean(new THREE.BoxGeometry(w, h, d)); }
export function cyl(rt, rb, h, seg = 12, open = false) { return clean(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)); }
export function torus(R, r, seg = 20, tube = 6, arc = Math.PI * 2) { return clean(new THREE.TorusGeometry(R, r, tube, seg, arc)); }
export function sphere(r, w = 12, h = 8) { return clean(new THREE.SphereGeometry(r, w, h)); }
export function cone(r, h, seg = 10) { return clean(new THREE.ConeGeometry(r, h, seg)); }

// Polígono de retângulo com cantos chanfrados: c = número ou [tl,tr,br,bl]
export function chamferRect(w, h, c = 0.02) {
  const [tl, tr, br, bl] = Array.isArray(c) ? c : [c, c, c, c];
  const x = w / 2, y = h / 2;
  const pts = [];
  pts.push([-x + bl, -y]); pts.push([x - br, -y]);
  if (br > 0) pts.push([x, -y + br]);
  pts.push([x, y - tr]); if (tr > 0) pts.push([x - tr, y]);
  pts.push([-x + tl, y]); if (tl > 0) pts.push([-x, y - tl]);
  pts.push([-x, -y + bl]);
  return dedupe(pts);
}
function dedupe(pts) { const o = []; for (const p of pts) { const l = o[o.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 1e-5) o.push(p); } return o; }
// Polígono livre normalizado (pontos em [-1,1]) escalado para w x h
export function poly(pts, w, h) { return pts.map(([x, y]) => [x * w / 2, y * h / 2]); }

// Placa extrudada com bisel; eixo de espessura = Z (centrada). taper: escala do topo (y+) relativo à base.
export function plate(pts, depth = 0.03, opts = {}) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const bevel = opts.bevel ?? Math.min(0.012, depth * 0.35);
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-3, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 1, curveSegments: 4, steps: 1 });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  const out = clean(g);
  const pos = out.attributes.position;
  if (opts.taper !== undefined || opts.curve || opts.slant) {
    let minY = Infinity, maxY = -Infinity, maxX = 0;
    for (let i = 0; i < pos.count; i++) { minY = Math.min(minY, pos.getY(i)); maxY = Math.max(maxY, pos.getY(i)); maxX = Math.max(maxX, Math.abs(pos.getX(i))); }
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const t = (y - minY) / Math.max(1e-6, maxY - minY);
      if (opts.taper !== undefined) x *= 1 + (opts.taper - 1) * t;
      if (opts.curve) z -= opts.curve * (x / Math.max(maxX, 1e-6)) ** 2; // curva a placa (casca)
      if (opts.slant) z += opts.slant * (t - 0.5);
      pos.setXYZ(i, x, y, z);
    }
    out.computeVertexNormals();
  }
  return out;
}

// Casca facetada (setor de tubo grosso) ao longo de Y: raio inferior rb, superior rt, altura h.
// arc em radianos centrado em +Z (frente). sides = facetas no arco completo.
export function shell(rb, rt, h, arc = Math.PI, thick = 0.025, sides = 6, center = 0) {
  const segs = Math.max(2, Math.round(sides * arc / (Math.PI * 2)) + 1);
  const outer = [], inner = [];
  for (let i = 0; i <= segs; i++) {
    const a = center - arc / 2 + arc * (i / segs);
    outer.push([Math.sin(a), Math.cos(a)]);
  }
  const shape = new THREE.Shape();
  outer.forEach(([s, c], i) => { const x = s * 1, y = c * 1; if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y); });
  const k = 1 - thick / Math.max(rb, rt);
  for (let i = outer.length - 1; i >= 0; i--) shape.lineTo(outer[i][0] * k, outer[i][1] * k);
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, steps: 1, curveSegments: 1 });
  // extrusão ao longo de Z -> girar para Y; escala raio por altura
  g.rotateX(-Math.PI / 2); // z -> y
  const out = clean(g);
  const pos = out.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), t = y / h; const r = rb + (rt - rb) * t;
    pos.setXYZ(i, pos.getX(i) * r, y - h / 2, pos.getZ(i) * r);
  }
  // corrige o sentido do eixo Z após rotação (frente = +Z)
  for (let i = 0; i < pos.count; i++) pos.setZ(i, -pos.getZ(i));
  // inverte winding após espelhar
  const arr = pos.array; for (let i = 0; i < arr.length; i += 9) { for (let j = 0; j < 3; j++) { const t = arr[i + 3 + j]; arr[i + 3 + j] = arr[i + 6 + j]; arr[i + 6 + j] = t; } }
  out.computeVertexNormals();
  return out;
}

// Prisma facetado fechado (membro estrutural): seção poligonal de raio rb->rt
export function prism(rb, rt, h, sides = 6, rot = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, sides, 1, false, rot);
  return clean(g.toNonIndexed ? g : g);
}

export function gear(teeth = 12, rOut = 0.06, rIn = 0.05, depth = 0.02, hole = 0.015) {
  const shape = new THREE.Shape();
  const n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, r = (i % 4 < 2) ? rOut : rIn;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  if (hole > 0) { const h = new THREE.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); shape.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  return clean(g);
}

export function fan(blades = 7, r = 0.08, depth = 0.012) {
  const parts = [];
  for (let i = 0; i < blades; i++) {
    const b = plate(poly([[-0.15, -1], [0.25, -1], [0.45, 1], [-0.25, 1]], r * 0.45, r * 0.95), depth, { bevel: 0.002 });
    place(b, [0, r * 0.5, 0], [0.35, 0, 0]);
    const g = b.clone(); g.applyMatrix4(new THREE.Matrix4().makeRotationZ((i / blades) * Math.PI * 2));
    parts.push(g);
  }
  parts.push(place(cyl(r * 0.28, r * 0.28, depth * 2.2, 12), [0, 0, 0], [Math.PI / 2, 0, 0]));
  return merge(parts);
}

// Anel emissor de núcleo (camadas concêntricas)
export function ringDisc(rOut, rIn, depth = 0.01, seg = 32) {
  const s = new THREE.Shape(); s.absarc(0, 0, rOut, 0, Math.PI * 2, false);
  const h = new THREE.Path(); h.absarc(0, 0, rIn, 0, Math.PI * 2, true); s.holes.push(h);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: seg / 4 | 0 });
  g.translate(0, 0, -depth / 2); return clean(g);
}
export function ngon(n, r, depth, rot = 0) {
  const pts = []; for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return plate(pts, depth, { bevel: Math.min(0.004, depth * 0.3) });
}
// Mola helicoidal (suspensão)
export function coil(r = 0.04, h = 0.25, turns = 6, wire = 0.008) {
  const pts = []; const n = turns * 16;
  for (let i = 0; i <= n; i++) { const a = (i / 16) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, (i / n) * h - h / 2, Math.sin(a) * r)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  return clean(new THREE.TubeGeometry(curve, n, wire, 5, false));
}
