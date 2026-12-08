// Testes de criação, validação e serialização de projetos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject, createLayer, validateProject, serializeProject, fileNameFor, LIMITS } from '../src/io/project.js';

test('projeto salvo e reaberto continua igual', () => {
  const p = createProject('Aura elétrica');
  p.layers.push(createLayer('lightning', { params: { color: '#55aaff', branches: 6 } }, p.layers));
  p.layers.push(createLayer('particles', { anchor: 'maoD', offset: [0, 0.2, 0] }, p.layers));
  const res = validateProject(serializeProject(p));
  assert.ok(res.ok, res.errors.join());
  assert.deepEqual(res.project, p);
  assert.equal(res.warnings.length, 0);
});

test('aceita o exemplo conceitual do documento do projeto', () => {
  const text = '{"schemaVersion":1,"name":"Aura elétrica","duration":5,"seed":42,"layers":[{"id":"aura1","type":"lightning","start":0,"end":5,"params":{"color":"#55aaff","intensity":1,"branches":6},"keyframes":[]}]}';
  const res = validateProject(text);
  assert.ok(res.ok);
  assert.equal(res.project.layers[0].params.branches, 6);
  assert.equal(res.project.layers[0].params.bolts, 6); // padrão preenchido
});

test('erros compreensíveis para conteúdo inválido', () => {
  assert.match(validateProject('{oops').errors[0], /JSON válido/);
  assert.match(validateProject('[]').errors[0], /não é um projeto/);
  assert.match(validateProject('{"layers":[]}').errors[0], /schemaVersion/);
  assert.match(validateProject('{"schemaVersion":99,"layers":[]}').errors[0], /não suportada/);
  assert.match(validateProject('x'.repeat(LIMITS.fileBytes + 1)).errors[0], /grande demais/);
});

test('normaliza valores fora do limite e ignora tipos desconhecidos com aviso', () => {
  const res = validateProject({
    schemaVersion: 1, name: '', duration: 999, seed: -5,
    layers: [
      { id: 'a', type: 'particles', start: 4, end: 1, anchor: 'cauda', offset: [1, 'x'], params: { rate: 1e9, shape: 'estrela', color: 'azul' } },
      { id: 'a', type: 'aura' },
      { type: 'tornado' },
    ],
  });
  assert.ok(res.ok);
  const [l0, l1] = res.project.layers;
  assert.equal(res.project.duration, LIMITS.durationMax);
  assert.equal(res.project.seed, 0);
  assert.equal(res.project.name, 'Efeito sem nome');
  assert.equal(res.project.layers.length, 2);
  assert.ok(l0.end > l0.start);
  assert.equal(l0.anchor, 'mundo');
  assert.deepEqual(l0.offset, [1, 0, 0]);
  assert.equal(l0.params.rate, 2000);
  assert.equal(l0.params.shape, 'point');
  assert.notEqual(l1.id, l0.id, 'ids duplicados recebem um novo id');
  assert.ok(res.warnings.some(w => w.includes('tornado')));
});

test('limite de camadas', () => {
  const layers = Array.from({ length: 40 }, (_, i) => ({ id: 'l' + i, type: 'aura' }));
  const res = validateProject({ schemaVersion: 1, layers });
  assert.equal(res.project.layers.length, LIMITS.layers);
});

test('nome de arquivo seguro', () => {
  assert.equal(fileNameFor({ name: 'Aura Elétrica / teste!' }), 'aura_eletrica_teste.forja.json');
  assert.equal(fileNameFor({ name: '***' }), 'efeito.forja.json');
});
