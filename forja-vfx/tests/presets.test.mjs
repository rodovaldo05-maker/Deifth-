// Todos os presets disponíveis geram projetos válidos, sem parâmetros
// desconhecidos nem valores fora dos limites do esquema.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../assets/presets/presets.js';
import { validateProject, serializeProject } from '../src/io/project.js';
import { LAYER_TYPES } from '../src/engine/layer-types.js';

test('presets disponíveis são válidos e distintos', () => {
  const available = PRESETS.filter(p => p.available);
  assert.ok(available.length >= 14);
  const signatures = new Set();
  for (const preset of available) {
    const project = preset.build();
    const res = validateProject(serializeProject(project));
    assert.ok(res.ok, preset.id);
    assert.deepEqual(res.warnings, [], `${preset.id}: ${res.warnings.join(' ')}`);
    for (const l of project.layers) {
      for (const k of Object.keys(l.params)) assert.ok(LAYER_TYPES[l.type].params.some(s => s.key === k), `${preset.id}.${l.id}.${k} desconhecido`);
    }
    signatures.add(project.layers.map(l => l.type + ':' + JSON.stringify(l.params)).join('|'));
  }
  assert.equal(signatures.size, available.length, 'cada preset tem composição própria');
});

test('todo tipo de camada é usado por pelo menos um preset', () => {
  const used = new Set(PRESETS.filter(p => p.available).flatMap(p => p.build().layers.map(l => l.type)));
  for (const type of Object.keys(LAYER_TYPES)) assert.ok(used.has(type), type);
});
