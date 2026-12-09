// Painel de propriedades: gerado a partir do esquema do tipo de camada.
// Mostra só os controles aplicáveis; os avançados ficam numa seção recolhida.

import { animDescription, gameAnimInfo } from './anim-picker.js';
import { GAME_SETS, parseGameAnim } from '../engine/game-anim-ids.js';
import { ANIMATIONS } from '../engine/animations.js';
import { LAYER_TYPES, GROUP_LABELS, ANCHORS } from '../engine/layer-types.js';
import { icon } from './icons.js';

const decimals = step => (step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step) - 1e-9)));
export const fmt = (v, d = 2) => Number(v).toFixed(d).replace('.', ',');
export const parseNum = s => Number(String(s).trim().replace(',', '.'));

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

let uid = 0;

function rangeField({ label, value, min, max, step, unit, hint, onInput }) {
  const id = 'f' + (++uid);
  const f = el('div', 'field');
  const d = decimals(step);
  f.innerHTML = `<div class="field-row"><label for="${id}"></label></div><div class="slider-row"><input type="range" id="${id}"><input class="num" type="text" inputmode="decimal" aria-label=""><span class="unit"></span></div>`;
  f.querySelector('label').textContent = label;
  const r = f.querySelector('input[type=range]'), n = f.querySelector('.num');
  n.setAttribute('aria-label', label);
  f.querySelector('.unit').textContent = unit || '';
  r.min = min; r.max = max; r.step = step;
  const paint = v => { r.style.setProperty('--p', ((v - min) / (max - min || 1)) * 100 + '%'); };
  const show = v => { r.value = v; n.value = fmt(v, d); paint(v); };
  show(value);
  r.addEventListener('input', () => { const v = Number(r.value); n.value = fmt(v, d); paint(v); onInput(v); });
  const commit = () => {
    let v = parseNum(n.value);
    if (!Number.isFinite(v)) v = Number(r.value);
    v = Math.min(max, Math.max(min, v));
    show(v); onInput(v);
  };
  n.addEventListener('change', commit);
  n.addEventListener('keydown', e => { if (e.key === 'Enter') { commit(); n.blur(); } });
  if (hint) f.appendChild(el('div', 'hint', '')).textContent = hint;
  return f;
}

function colorField({ label, value, onInput }) {
  const id = 'f' + (++uid);
  const f = el('div', 'field');
  f.innerHTML = `<div class="field-row"><label for="${id}"></label><span class="color-wrap"><code></code><input type="color" id="${id}"></span></div>`;
  f.querySelector('label').textContent = label;
  const c = f.querySelector('input'), code = f.querySelector('code');
  c.value = value; code.textContent = value.toUpperCase();
  c.addEventListener('input', () => { code.textContent = c.value.toUpperCase(); onInput(c.value); });
  return f;
}

function selectField({ label, value, options, hint, onInput }) {
  const id = 'f' + (++uid);
  const f = el('div', 'field');
  f.innerHTML = `<div class="field-row"><label for="${id}"></label><select class="sel" id="${id}"></select></div>`;
  f.querySelector('label').textContent = label;
  const s = f.querySelector('select');
  for (const [v, t] of options) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); }
  s.value = value;
  s.addEventListener('change', () => onInput(s.value));
  if (hint) f.appendChild(el('div', 'hint', '')).textContent = hint;
  return f;
}

function boolField({ label, value, onInput }) {
  const id = 'f' + (++uid);
  const f = el('div', 'field');
  f.innerHTML = `<div class="field-row"><label for="${id}"></label><span class="switch"><input type="checkbox" role="switch" id="${id}"><i></i></span></div>`;
  f.querySelector('label').textContent = label;
  const c = f.querySelector('input');
  c.checked = !!value;
  c.addEventListener('change', () => onInput(c.checked));
  return f;
}

function paramControl(spec, value, onInput) {
  const base = { label: spec.label, value, onInput, hint: spec.hint };
  if (spec.type === 'range') return rangeField({ ...base, min: spec.min, max: spec.max, step: spec.step, unit: spec.unit });
  if (spec.type === 'color') return colorField(base);
  if (spec.type === 'select') return selectField({ ...base, options: spec.options });
  return boolField(base);
}

export class PropertiesPanel {
  constructor(root, state) {
    this.root = root;
    this.state = state;
    this.advOpen = false;
    state.addEventListener('change', e => {
      const k = e.detail.kind;
      if (k === 'params' || k === 'timing') return; // os controles já mostram o valor novo
      this.render();
    });
    this.render();
  }

  render() {
    const keepScroll = this.root.parentElement.scrollTop;
    this.root.innerHTML = '';
    const layer = this.state.selected;
    if (!layer) this.renderProject();
    else this.renderLayer(layer);
    this.root.parentElement.scrollTop = keepScroll;
  }

  renderProject() {
    const s = this.state, p = s.project;
    const intro = el('p', 'props-empty');
    intro.textContent = p.layers.length
      ? 'Nenhuma camada selecionada. Abaixo estão as opções do efeito inteiro.'
      : parseGameAnim(p.animation) && p.gameFx !== false
        ? 'Golpe do FrutoPerdido Arena: a animação e os efeitos vêm do jogo. Use “+ Camada” para somar efeitos do Forja por cima.'
        : 'Efeito vazio. Escolha um preset na biblioteca ou use “+ Camada”.';
    this.root.appendChild(intro);
    this.root.appendChild(el('div', 'group-title', 'Efeito'));
    this.root.appendChild(rangeField({ label: 'Duração do efeito', value: p.duration, min: 0.5, max: 60, step: 0.1, unit: 's',
      hint: 'Tempo total da linha do tempo (diferente da vida de cada partícula).', onInput: v => s.setProjectField('duration', v) }));
    this.root.appendChild(rangeField({ label: 'Semente aleatória', value: p.seed, min: 0, max: 9999, step: 1,
      hint: 'Mesma semente = mesmo resultado em toda reprodução.', onInput: v => s.setProjectField('seed', v) }));
    this.root.appendChild(boolField({ label: 'Repetir em loop', value: p.loop, onInput: v => s.setProjectField('loop', v) }));
    const id = p.animation || 'parado', g = parseGameAnim(id);
    if (g) {
      const info = gameAnimInfo(id);
      const setLabel = GAME_SETS.find(([k]) => k === g.set)?.[1] || g.set;
      const box = document.createElement('div');
      box.className = 'field anim-info';
      box.innerHTML = '<div class="field-row"><label>Animação do manequim</label><strong></strong></div><div class="hint"></div>';
      box.querySelector('strong').textContent = `${info?.label || g.key} · ${setLabel}`;
      box.querySelector('.hint').textContent = animDescription(id) + ' Troque no seletor ao lado do tempo.';
      this.root.appendChild(box);
      this.root.appendChild(boolField({ label: 'Efeitos das habilidades do jogo', value: p.gameFx !== false,
        onInput: v => s.setProjectField('gameFx', v) }));
      this.root.lastChild.appendChild(Object.assign(document.createElement('div'), { className: 'hint',
        textContent: 'Chamas, fitas nos membros, anéis, poeira e impactos do FrutoPerdido Arena, nos mesmos ticks do jogo. Ficam fora das camadas e não são editáveis.' }));
    } else {
      this.root.appendChild(selectField({ label: 'Animação do manequim', value: id, options: ANIMATIONS,
        hint: animDescription(id), onInput: v => s.setProjectField('animation', v) }));
    }
  }

  renderLayer(layer) {
    const s = this.state, def = LAYER_TYPES[layer.type];
    const head = el('div', 'props-head');
    const name = document.createElement('input');
    name.value = layer.name; name.maxLength = 80; name.setAttribute('aria-label', 'Nome da camada');
    name.addEventListener('change', () => s.setLayerField(layer.id, 'name', name.value));
    head.appendChild(name);
    head.appendChild(el('span', 'type-badge', def.label));
    this.root.appendChild(head);
    if (def.hint) this.root.appendChild(el('p', 'type-hint', '')).textContent = def.hint;

    const p = layer.params;
    const visible = def.params.filter(spec => !spec.when || spec.when(p));
    const set = key => v => s.setParam(layer.id, key, v);
    const groups = {};
    const adv = [];
    for (const spec of visible) {
      if (spec.advanced) { adv.push(spec); continue; }
      (groups[spec.group] ||= []).push(spec);
    }
    for (const g of Object.keys(GROUP_LABELS)) {
      if (!groups[g]) continue;
      this.root.appendChild(el('div', 'group-title', GROUP_LABELS[g]));
      for (const spec of groups[g]) this.root.appendChild(paramControl(spec, p[spec.key], set(spec.key)));
    }

    // camada: intervalo ativo, ponto de ligação e transformação local
    this.root.appendChild(el('div', 'group-title', 'Camada'));
    const d = s.project.duration;
    this.root.appendChild(rangeField({ label: 'Início', value: layer.start, min: 0, max: d, step: 0.05, unit: 's', onInput: v => s.setLayerField(layer.id, 'start', v) }));
    this.root.appendChild(rangeField({ label: 'Fim', value: layer.end, min: 0, max: d, step: 0.05, unit: 's', onInput: v => s.setLayerField(layer.id, 'end', v) }));
    this.root.appendChild(selectField({ label: 'Ponto de ligação', value: layer.anchor, options: ANCHORS, onInput: v => s.setLayerField(layer.id, 'anchor', v) }));
    const vf = el('div', 'field');
    vf.innerHTML = '<div class="lbl">Deslocamento (m)</div><div class="vec3"></div>';
    ['X', 'Y', 'Z'].forEach((axis, i) => {
      const lab = el('label', '', `<span>${axis}</span>`);
      const inp = document.createElement('input');
      inp.type = 'text'; inp.inputMode = 'decimal'; inp.value = fmt(layer.offset[i], 2);
      inp.setAttribute('aria-label', 'Deslocamento ' + axis);
      inp.addEventListener('change', () => {
        const v = parseNum(inp.value);
        s.setLayerField(layer.id, 'offset' + i, Number.isFinite(v) ? v : 0);
        inp.value = fmt(layer.offset[i], 2);
      });
      lab.appendChild(inp);
      vf.querySelector('.vec3').appendChild(lab);
    });
    this.root.appendChild(vf);

    if (adv.length) {
      const det = el('details', 'adv');
      det.open = this.advOpen;
      det.addEventListener('toggle', () => { this.advOpen = det.open; });
      det.appendChild(el('summary', '', `<span>Avançado</span>${icon('chevron')}`));
      for (const spec of adv) det.appendChild(paramControl(spec, p[spec.key], set(spec.key)));
      this.root.appendChild(det);
    }
  }
}
