// Testes da simulação e do gerador de raios (puros, sem navegador).
// Rodar: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ParticleSim, SIM_STEP } from '../src/engine/particle-sim.js';
import { defaultParams, LAYER_TYPES, sanitizeParam } from '../src/engine/layer-types.js';
import { boltShape, boltTiming, maxPointsPerBolt } from '../src/engine/lightning-gen.js';
import { createRng, hashSeed } from '../src/engine/rng.js';

const run = (params, seed, seconds, emitter = [0, 0, 0]) => {
  const sim = new ParticleSim();
  sim.configure(params, seed, 0, 5);
  const steps = Math.round(seconds / SIM_STEP);
  for (let i = 0; i < steps; i++) sim.step(SIM_STEP, emitter);
  return sim;
};

test('rng é determinístico e fica em [0,1)', () => {
  const a = createRng(42), b = createRng(42);
  for (let i = 0; i < 1000; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
  assert.notEqual(hashSeed(1, 'a'), hashSeed(1, 'b'));
});

test('mesma semente → mesmas partículas; semente diferente → resultado diferente', () => {
  const p = defaultParams('particles');
  const s1 = run(p, 7, 2), s2 = run(p, 7, 2), s3 = run(p, 8, 2);
  assert.equal(s1.count, s2.count);
  assert.deepEqual(Array.from(s1.pos.slice(0, s1.count * 3)), Array.from(s2.pos.slice(0, s2.count * 3)));
  assert.notDeepEqual(Array.from(s1.pos.slice(0, 30)), Array.from(s3.pos.slice(0, 30)));
});

test('reset + nova simulação reproduz o mesmo estado (scrub previsível)', () => {
  const p = { ...defaultParams('particles'), swirl: 1.2 };
  const sim = run(p, 3, 1.5);
  const snapshot = Array.from(sim.pos.slice(0, sim.count * 3));
  sim.reset();
  for (let i = 0; i < Math.round(1.5 / SIM_STEP); i++) sim.step(SIM_STEP, [0, 0, 0]);
  assert.deepEqual(Array.from(sim.pos.slice(0, sim.count * 3)), snapshot);
});

test('emissão contínua respeita a taxa e a vida da partícula', () => {
  const p = { ...defaultParams('particles'), rate: 100, lifetime: 10, lifeVar: 0, maxParticles: 5000 };
  const sim = run(p, 1, 1);
  assert.ok(Math.abs(sim.count - 100) <= 1, `esperado ~100, veio ${sim.count}`);
  const p2 = { ...p, lifetime: 0.5 };
  const sim2 = run(p2, 1, 3);
  assert.ok(sim2.count <= 52 && sim2.count >= 48, `vida 0,5 s a 100/s → ~50 vivas, veio ${sim2.count}`);
});

test('pool nunca passa do máximo e não depende do limite para o sorteio', () => {
  const p = { ...defaultParams('particles'), rate: 2000, lifetime: 5, maxParticles: 100 };
  const sim = run(p, 1, 2);
  assert.equal(sim.count, 100);
  assert.equal(sim.pos.length, 300);
});

test('burst emite uma vez e repete pelo intervalo', () => {
  const p = { ...defaultParams('particles'), mode: 'burst', burstCount: 50, lifetime: 10, lifeVar: 0, maxParticles: 5000 };
  assert.equal(run(p, 1, 1).count, 50);
  assert.equal(run({ ...p, burstInterval: 1 }, 1, 2.5).count, 150);
});

test('sem emissão fora do intervalo ativo da camada', () => {
  const p = { ...defaultParams('particles'), rate: 100, lifetime: 10 };
  const sim = new ParticleSim();
  sim.configure(p, 1, 2, 3);
  for (let i = 0; i < 60; i++) sim.step(SIM_STEP, [0, 0, 0]);
  assert.equal(sim.count, 0);
});

test('gravidade puxa para baixo e gravidade negativa faz subir', () => {
  const base = { ...defaultParams('particles'), direction: 'up', spread: 0, speed: 0, speedVar: 0, drag: 0, rate: 10, lifetime: 5 };
  const down = run({ ...base, gravity: 9.8 }, 1, 1);
  const up = run({ ...base, gravity: -2 }, 1, 1);
  assert.ok(down.pos[1] < -0.1);
  assert.ok(up.pos[1] > 0.05);
});

test('sanitizeParam limita valores e rejeita opções inválidas', () => {
  const spec = LAYER_TYPES.particles.params.find(p => p.key === 'rate');
  assert.equal(sanitizeParam(spec, 99999), spec.max);
  assert.equal(sanitizeParam(spec, 'abc'), spec.default);
  const sel = LAYER_TYPES.particles.params.find(p => p.key === 'shape');
  assert.equal(sanitizeParam(sel, 'hexagono'), sel.default);
  const col = LAYER_TYPES.aura.params.find(p => p.key === 'color');
  assert.equal(sanitizeParam(col, 'red'), col.default);
  assert.equal(sanitizeParam(col, '#ABCDEF'), '#abcdef');
});

test('raios: forma determinística por janela de tempo e dentro da capacidade', () => {
  const p = defaultParams('lightning');
  const a = boltShape(5, 2, 10, p), b = boltShape(5, 2, 10, p), c = boltShape(5, 2, 11, p);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  const pts = a.reduce((s, x) => s + x.pts.length / 3, 0);
  assert.ok(pts <= maxPointsPerBolt(p.detail, p.branches));
  assert.equal(a.length, 1 + p.branches);
  for (const s of a) assert.equal(s.w.length, s.pts.length / 3);
});

test('raios: o tempo determina o estado (sem depender do histórico)', () => {
  const x = boltTiming(9, 1, 1.234, 10), y = boltTiming(9, 1, 1.234, 10);
  assert.deepEqual(x, y);
  assert.ok(x.alpha >= 0 && x.alpha <= 1);
});

test('direção "para dentro" aproxima as partículas do centro', () => {
  const p = { ...defaultParams('particles'), direction: 'inward', shape: 'sphere', shapeSize: 1, speed: 1, speedVar: 0, gravity: 0, drag: 0, rate: 50, lifetime: 5 };
  const sim = run(p, 2, 0.5);
  // partícula mais antiga: nasceu a ~1 m do centro e andou ~0,5 m para dentro
  let minDist = Infinity;
  for (let i = 0; i < sim.count; i++) minDist = Math.min(minDist, Math.hypot(sim.pos[i * 3], sim.pos[i * 3 + 1], sim.pos[i * 3 + 2]));
  assert.ok(minDist < 0.75, `esperado < 0,75 m, veio ${minDist}`);
});

test('animações: determinísticas, ciclo cabe na duração e emenda sem salto', async () => {
  const { sampleAnimation, cyclePeriod, ANIMATION_IDS } = await import('../src/engine/animations.js');
  for (const id of ANIMATION_IDS) {
    for (const dur of [1, 2.5, 5]) {
      const per = cyclePeriod(id, dur);
      const reps = dur / per;
      assert.ok(Math.abs(reps - Math.round(reps)) < 1e-9, `${id} ${dur}`);
      const a = sampleAnimation(id, 0, dur), b = sampleAnimation(id, dur - 1e-6, dur);
      for (const k of ['aL', 'aR', 'fL', 'fR', 'lL', 'lR', 'kL', 'kR', 'tor', 'hd', 'body']) for (let i = 0; i < 3; i++) assert.ok(Math.abs(a[k][i] - b[k][i]) < 1e-3, `${id}.${k} emenda`);
      assert.ok(Math.abs(a.bob - b.bob) < 1e-3, `${id}.bob emenda`);
      const ds = ((a.spin - b.spin) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
      assert.ok(Math.abs(ds) < 1e-3, `${id}.spin emenda`);
      assert.deepEqual(sampleAnimation(id, 0.37, dur), sampleAnimation(id, 0.37, dur));
    }
  }
  assert.ok(ANIMATION_IDS.length >= 22);
  // o giro faz uma volta completa por ciclo
  assert.ok(Math.abs(sampleAnimation('girar', 0.5, 1).spin - Math.PI) < 1e-9);
});

test('projeto guarda a animação e corrige valores desconhecidos', async () => {
  const { validateProject, createProject } = await import('../src/io/project.js');
  const p = createProject('x');
  assert.equal(p.animation, 'parado');
  assert.equal(validateProject({ ...p, animation: 'soco' }).project.animation, 'soco');
  const bad = validateProject({ ...p, animation: 'voar' });
  assert.equal(bad.project.animation, 'parado');
  assert.equal(bad.warnings.length, 1);
});

test('animações do jogo: identificadores aceitos e recusados', async () => {
  const { validateProject, createProject } = await import('../src/io/project.js');
  const { parseGameAnim, gameAnimId } = await import('../src/engine/game-anim-ids.js');
  const p = createProject('x');
  for (const id of ['jogo:cavalo:humano:A1', 'jogo:tigre:hibrido:dash_f', 'jogo:vitrine:humano:roar'])
    assert.equal(validateProject({ ...p, animation: id }).project.animation, id);
  for (const id of ['jogo:cavalo:fera:A1', 'jogo:lobo:humano:A1', 'jogo:cavalo:humano:', 'jogo:cavalo:humano:a-b', 'jogo:cavalo:humano:' + 'x'.repeat(40)])
    assert.equal(validateProject({ ...p, animation: id }).project.animation, 'parado', id);
  assert.deepEqual(parseGameAnim('jogo:besta:hibrido:S3'), { char: 'besta', form: 'hibrido', key: 'S3', set: 'besta:hibrido' });
  assert.equal(gameAnimId('besta:hibrido', 'S3'), 'jogo:besta:hibrido:S3');
  assert.equal(p.gameFx, true);
  assert.equal(validateProject({ ...p, gameFx: false }).project.gameFx, false);
  assert.equal(validateProject({ ...p, gameFx: undefined }).project.gameFx, true);
});
