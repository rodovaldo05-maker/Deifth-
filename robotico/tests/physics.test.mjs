// node --import ./tests/three-loader.mjs --test tests/
// Corpos dinâmicos: repouso sem deriva, pilhas estáveis, atrito por material, tombamento e acordar dormentes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PhysicsWorld } from '../js/physics/world.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DT = 1 / 60;

function arena() {
  const w = new PhysicsWorld();
  w.addBox(V(0, -0.5, 0), V(40, 0.5, 40), { material: 'stone' });
  w.addBox(V(0, 0, 20), V(10, 0.06, 6), { material: 'ice' });
  return w;
}
const crate = (w, x, y, z, q) => w.addBody({ pos: V(x, y, z), quat: q, half: V(0.5, 0.5, 0.5), mass: 90, hp: 140, material: 'wood' });
const run = (w, n, each) => { for (let i = 0; i < n; i++) { w.step(DT); if (each) each(i); } };
const finite = (b) => [b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, b.ang.x, b.ang.y, b.ang.z].every(Number.isFinite);

test('caixa parada no chão não anda sozinha e dorme', () => {
  const w = arena(); const b = crate(w, 0, 0.52, 0);
  run(w, 600);
  assert.ok(Math.hypot(b.pos.x, b.pos.z) < 0.01, `derivou ${b.pos.x.toFixed(3)}, ${b.pos.z.toFixed(3)}`);
  assert.ok(Math.abs(b.pos.y - 0.5) < 0.02); assert.ok(b.sleeping);
});

test('pilha de 6 caixas da arena fica de pé por 10 s', () => {
  const w = arena(); const cs = [];
  for (let i = 0; i < 6; i++) cs.push(crate(w, -5 + (i % 3) * 1.15, 0.5 + Math.floor(i / 3) * 1.02, 3 + (i % 2) * 0.1));
  const start = cs.map((b) => b.pos.clone());
  run(w, 600);
  cs.forEach((b, i) => {
    assert.ok(Math.hypot(b.pos.x - start[i].x, b.pos.z - start[i].z) < 0.05, `caixa ${i} deslizou`);
    assert.ok(Math.abs(b.pos.y - (i < 3 ? 0.5 : 1.5)) < 0.04, `caixa ${i} y=${b.pos.y.toFixed(3)}`);
    assert.ok(b.sleeping, `caixa ${i} não dormiu`);
  });
});

test('caixa inclinada caindo assenta numa face e para', () => {
  const w = arena(); const b = crate(w, 0, 3, 0, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0.3, 0.7)));
  b.ang.set(1, -2, 0.5);
  let maxV = 0; run(w, 300, () => { maxV = Math.max(maxV, b.vel.length()); });
  assert.ok(finite(b)); assert.ok(maxV < 12, `velocidade explodiu: ${maxV}`);
  const up = V(0, 1, 0).applyQuaternion(b.quat.clone().invert());
  assert.ok(Math.max(Math.abs(up.x), Math.abs(up.y), Math.abs(up.z)) > 0.98, 'não assentou numa face');
  assert.ok(Math.abs(b.pos.y - 0.5) < 0.03, `y=${b.pos.y.toFixed(3)}`);
  assert.ok(b.vel.length() < 0.2);
});

test('atrito: desliza pouco na pedra e muito no gelo', () => {
  const w = arena(); const a = crate(w, -20, 0.5, -10), g = crate(w, -9, 0.56, 16);
  run(w, 10); a.vel.set(5, 0, 0); g.vel.set(5, 0, 0); a.wake(); g.wake();
  const ax = a.pos.x, gx = g.pos.x;
  run(w, 300);
  const da = a.pos.x - ax, dg = g.pos.x - gx;
  assert.ok(da > 0.5 && da < 3, `pedra ${da.toFixed(2)} m`);
  assert.ok(dg > 6, `gelo ${dg.toFixed(2)} m`);
  assert.ok(Math.abs(a.pos.z + 10) < 0.3 && Math.abs(g.pos.z - 16) < 0.5, 'desviou de lado');
});

test('tirar a caixa de baixo derruba a de cima (acorda e cai)', () => {
  const w = arena(); const lo = crate(w, 0, 0.5, 0), hi = crate(w, 0, 1.51, 0);
  run(w, 120); assert.ok(lo.sleeping && hi.sleeping);
  lo.applyImpulse(V(90 * 9, 0, 0), lo.pos.clone());
  run(w, 240);
  assert.ok(lo.pos.x > 1, `de baixo foi a ${lo.pos.x.toFixed(2)}`);
  assert.ok(hi.pos.y < 1.2, `a de cima ficou flutuando em y=${hi.pos.y.toFixed(2)}`);
  assert.ok(finite(lo) && finite(hi));
});

test('caixa arremessada contra a pilha a derruba sem explodir', () => {
  const w = arena(); const cs = [];
  for (let i = 0; i < 6; i++) cs.push(crate(w, -1.15 + (i % 3) * 1.15, 0.5 + Math.floor(i / 3) * 1.02, 0));
  run(w, 90);
  const p = crate(w, 0, 1.6, -6); p.vel.set(0, 1, 14);
  let maxV = 0; run(w, 400, () => { for (const b of [...cs, p]) maxV = Math.max(maxV, b.vel.length()); });
  assert.ok(maxV < 20, `velocidade explodiu: ${maxV.toFixed(1)}`);
  assert.ok(cs.some((b) => b.pos.distanceTo(V(-1.15 + (cs.indexOf(b) % 3) * 1.15, 0.5 + Math.floor(cs.indexOf(b) / 3) * 1.02, 0)) > 0.3), 'nada se moveu');
  for (const b of [...cs, p]) { assert.ok(finite(b)); assert.ok(b.pos.y > 0.4, `afundou no chão: ${b.pos.y.toFixed(2)}`); }
});

test('quebrar a caixa de baixo faz a de cima cair', () => {
  const w = arena(); const lo = crate(w, 0, 0.5, 0), hi = crate(w, 0, 1.51, 0);
  run(w, 120); assert.ok(hi.sleeping);
  assert.equal(w.damageBody(lo, 1000, 'h1'), true);
  run(w, 120);
  assert.ok(Math.abs(hi.pos.y - 0.5) < 0.03, `ficou em y=${hi.pos.y.toFixed(2)}`);
});
