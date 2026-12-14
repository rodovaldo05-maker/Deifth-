// node --import ./tests/three-loader.mjs --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { closestSegSeg, eigSym3, fitCapsules } from '../js/mech/selfcollide.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

test('segmento x segmento: paralelos, cruzados e degenerados', () => {
  const c1 = V(), c2 = V(), st = {};
  let d2 = closestSegSeg(V(0, 0, 0), V(1, 0, 0), V(0, 1, 0), V(1, 1, 0), c1, c2, st);
  assert.ok(Math.abs(d2 - 1) < 1e-9);
  d2 = closestSegSeg(V(-1, 0, 0), V(1, 0, 0), V(0, -1, 0.5), V(0, 1, 0.5), c1, c2, st);
  assert.ok(Math.abs(d2 - 0.25) < 1e-9); assert.ok(Math.abs(st.s - 0.5) < 1e-9 && Math.abs(st.t - 0.5) < 1e-9);
  d2 = closestSegSeg(V(0, 0, 0), V(0, 0, 0), V(2, 0, 0), V(3, 0, 0), c1, c2, st); // ponto x segmento
  assert.ok(Math.abs(d2 - 4) < 1e-9);
  d2 = closestSegSeg(V(0, 0, 0), V(1, 0, 0), V(2, 1, 0), V(3, 1, 0), c1, c2, st); // extremidades
  assert.ok(Math.abs(d2 - 2) < 1e-9); assert.equal(st.s, 1); assert.equal(st.t, 0);
});

test('PCA (Jacobi) recupera os eixos de uma nuvem alongada', () => {
  const pts = []; for (let i = 0; i < 400; i++) pts.push(V((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.1));
  const m = V(); for (const p of pts) m.add(p); m.divideScalar(pts.length);
  const c = [0, 0, 0, 0, 0, 0]; for (const p of pts) { const x = p.x - m.x, y = p.y - m.y, z = p.z - m.z; c[0] += x * x; c[1] += x * y; c[2] += x * z; c[3] += y * y; c[4] += y * z; c[5] += z * z; }
  const e = eigSym3(c.map((v) => v / pts.length));
  assert.ok(Math.abs(e[0].vec.x) > 0.99 && Math.abs(e[1].vec.y) > 0.99 && Math.abs(e[2].vec.z) > 0.99);
  assert.ok(e[0].val > e[1].val && e[1].val > e[2].val);
});

test('cápsula ajustada a um cilindro cobre o comprimento e o raio', () => {
  const pts = [];
  for (let i = 0; i <= 40; i++) for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; pts.push(V(Math.cos(a) * 0.1, -i * 0.015, Math.sin(a) * 0.1)); }
  const [cap] = fitCapsules(pts, { axis: V(0, -1, 0) });
  assert.ok(Math.abs(cap.r - 0.1) < 0.005, 'raio ' + cap.r);
  const top = Math.max(cap.a.y, cap.b.y) + cap.r, bot = Math.min(cap.a.y, cap.b.y) - cap.r;
  assert.ok(top > -0.01 && bot < -0.59, `extensão ${top} ${bot}`);
});

test('seção larga (tronco) vira várias cápsulas', () => {
  const pts = []; for (let i = 0; i < 3000; i++) pts.push(V((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.45, (Math.random() - 0.5) * 0.12));
  const caps = fitCapsules(pts);
  assert.ok(caps.length >= 2, 'fatias ' + caps.length);
  for (const c of caps) assert.ok(c.r < 0.2);
});
