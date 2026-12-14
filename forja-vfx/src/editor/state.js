// Estado do editor: projeto atual, camada selecionada e marcação de
// alterações. A interface escuta 'change' e o viewport recebe a definição.

import { createProject, createLayer, cloneProject } from '../io/project.js';
import { LAYER_TYPES, sanitizeParam, ANCHOR_IDS } from '../engine/layer-types.js';

export class EditorState extends EventTarget {
  constructor() {
    super();
    this.project = createProject();
    this.selectedId = null;
    this.dirty = false;
    this.presetId = null;
  }

  emit(kind) { this.dispatchEvent(new CustomEvent('change', { detail: { kind } })); }

  get selected() { return this.project.layers.find(l => l.id === this.selectedId) || null; }

  load(project, { presetId = null } = {}) {
    this.project = cloneProject(project);
    this.presetId = presetId;
    this.selectedId = this.project.layers[0]?.id ?? null;
    this.dirty = false;
    this.emit('load');
  }

  markDirty() { this.dirty = true; }

  select(id) {
    this.selectedId = id;
    this.emit('selection');
  }

  setProjectField(key, value) {
    const p = this.project;
    if (key === 'name') p.name = String(value).slice(0, 80) || 'Efeito sem nome';
    else if (key === 'duration') {
      const d = Math.min(60, Math.max(0.1, Number(value) || p.duration));
      p.duration = d;
      for (const l of p.layers) { l.start = Math.min(l.start, d - 0.05); l.end = Math.min(Math.max(l.end, l.start + 0.05), d); }
    } else if (key === 'seed') p.seed = Math.max(0, Math.min(4294967295, Math.floor(Number(value) || 0)));
    else if (key === 'loop') p.loop = !!value;
    else if (key === 'animation') p.animation = String(value);
    else if (key === 'gameFx') p.gameFx = !!value;
    this.markDirty();
    this.emit(key === 'duration' ? 'timing' : key === 'animation' ? 'structure' : 'params');
  }

  setLayerField(id, key, value) {
    const l = this.project.layers.find(x => x.id === id);
    if (!l) return;
    const d = this.project.duration;
    if (key === 'name') l.name = String(value).slice(0, 80) || LAYER_TYPES[l.type].label;
    else if (key === 'start') { l.start = Math.min(Math.max(0, Number(value) || 0), d - 0.05); if (l.end <= l.start) l.end = Math.min(d, l.start + 0.05); }
    else if (key === 'end') { l.end = Math.min(Math.max(0.05, Number(value) || 0), d); if (l.start >= l.end) l.start = Math.max(0, l.end - 0.05); }
    else if (key === 'anchor') l.anchor = ANCHOR_IDS.includes(value) ? value : 'mundo';
    else if (key.startsWith('offset')) { const i = Number(key.slice(6)); l.offset[i] = Math.max(-50, Math.min(50, Number(value) || 0)); }
    else if (key === 'visible') l.visible = !!value;
    this.markDirty();
    this.emit(key === 'name' || key === 'visible' ? 'structure' : key === 'start' || key === 'end' ? 'timing' : 'params');
  }

  setParam(id, key, value) {
    const l = this.project.layers.find(x => x.id === id);
    if (!l) return;
    const spec = LAYER_TYPES[l.type].params.find(p => p.key === key);
    if (!spec) return;
    const before = l.params[key];
    l.params[key] = sanitizeParam(spec, value);
    this.markDirty();
    // seleções podem mudar quais controles são aplicáveis
    this.emit(spec.type === 'select' || spec.type === 'bool' || before === undefined ? 'params-structure' : 'params');
  }

  addLayer(type) {
    const p = this.project;
    if (p.layers.length >= 32) return null;
    const l = createLayer(type, { end: p.duration }, p.layers);
    const same = p.layers.filter(x => x.type === type).length;
    if (same) l.name = `${l.name} ${same + 1}`;
    p.layers.push(l);
    this.selectedId = l.id;
    this.markDirty();
    this.emit('structure');
    return l;
  }

  removeLayer(id) {
    const p = this.project, i = p.layers.findIndex(l => l.id === id);
    if (i < 0) return;
    p.layers.splice(i, 1);
    if (this.selectedId === id) this.selectedId = p.layers[Math.min(i, p.layers.length - 1)]?.id ?? null;
    this.markDirty();
    this.emit('structure');
  }
}
