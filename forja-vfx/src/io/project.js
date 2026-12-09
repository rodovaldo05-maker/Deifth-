// Formato de projeto (JSON versionado), criação de camadas e validação de
// importação. Puro: funciona no navegador e no Node (testes).

import { LAYER_TYPES, ANCHOR_IDS, defaultParams, sanitizeParam } from '../engine/layer-types.js';
import { ANIMATION_IDS } from '../engine/animations.js';
import { isGameAnim } from '../engine/game-anim-ids.js';

export const SCHEMA_VERSION = 1;
export const LIMITS = {
  fileBytes: 2 * 1024 * 1024,
  layers: 32,
  name: 80,
  durationMin: 0.1,
  durationMax: 60,
  keyframes: 512,
};

let idCounter = 0;
export function newLayerId(type, existing = []) {
  const used = new Set(existing.map(l => l.id));
  let id;
  do { id = `${type}_${(Date.now() % 1e6).toString(36)}${(idCounter++).toString(36)}`; } while (used.has(id));
  return id;
}

export function createProject(name = 'Novo efeito') {
  return { schemaVersion: SCHEMA_VERSION, name, duration: 5, seed: 42, loop: true, animation: 'parado', gameFx: true, layers: [] };
}

export function createLayer(type, { id, name, params, ...rest } = {}, existing = []) {
  const def = LAYER_TYPES[type];
  if (!def) throw new Error(`Tipo de camada desconhecido: ${type}`);
  return {
    id: id || newLayerId(type, existing),
    type,
    name: name || def.label,
    visible: true,
    start: 0,
    end: 5,
    anchor: def.defaultAnchor || 'mundo',
    offset: [0, 0, 0],
    ...rest,
    params: { ...defaultParams(type), ...(params || {}) },
    keyframes: [],
  };
}

export function cloneProject(p) {
  return JSON.parse(JSON.stringify(p));
}

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const str = (v, def, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : def);

// Valida e normaliza um projeto vindo de arquivo. Nunca lança: retorna
// { ok, project, errors[], warnings[] } com mensagens em português.
export function validateProject(input) {
  const errors = [], warnings = [];
  let data = input;
  if (typeof input === 'string') {
    if (input.length > LIMITS.fileBytes) return { ok: false, errors: [`Arquivo grande demais (limite de ${LIMITS.fileBytes / 1024 / 1024} MB).`], warnings };
    try { data = JSON.parse(input); } catch (e) {
      return { ok: false, errors: ['O arquivo não é um JSON válido: ' + e.message], warnings };
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, errors: ['O conteúdo não é um projeto do Forja VFX.'], warnings };
  if (data.schemaVersion === undefined) return { ok: false, errors: ['Campo "schemaVersion" ausente: o arquivo não parece ser um efeito do Forja VFX.'], warnings };
  if (data.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, errors: [`Versão de esquema ${data.schemaVersion} não suportada (esta versão lê a ${SCHEMA_VERSION}).`], warnings };
  }
  if (!Array.isArray(data.layers)) return { ok: false, errors: ['Campo "layers" ausente ou inválido.'], warnings };

  const project = {
    schemaVersion: SCHEMA_VERSION,
    name: str(data.name, 'Efeito sem nome', LIMITS.name),
    duration: num(data.duration, 5, LIMITS.durationMin, LIMITS.durationMax),
    seed: Math.floor(num(data.seed, 42, 0, 4294967295)),
    loop: data.loop !== false,
    animation: ANIMATION_IDS.includes(data.animation) || isGameAnim(data.animation) ? data.animation : 'parado',
    gameFx: data.gameFx !== false,
    layers: [],
  };
  if (data.animation !== undefined && data.animation !== project.animation) warnings.push(`Animação "${data.animation}" desconhecida; usando "parado".`);
  if (data.duration !== project.duration) warnings.push('Duração ajustada para o intervalo permitido.');

  if (data.layers.length > LIMITS.layers) warnings.push(`Só as primeiras ${LIMITS.layers} camadas foram importadas.`);
  const ids = new Set();
  data.layers.slice(0, LIMITS.layers).forEach((raw, i) => {
    const where = `Camada ${i + 1}`;
    if (!raw || typeof raw !== 'object') { warnings.push(`${where}: ignorada (formato inválido).`); return; }
    const def = LAYER_TYPES[raw.type];
    if (!def) { warnings.push(`${where}: tipo "${raw.type}" ainda não é suportado; camada ignorada.`); return; }
    let id = typeof raw.id === 'string' && /^[\w-]{1,40}$/.test(raw.id) ? raw.id : null;
    if (!id || ids.has(id)) { id = newLayerId(raw.type, [...ids].map(x => ({ id: x }))); }
    ids.add(id);
    const start = num(raw.start, 0, 0, project.duration);
    let end = num(raw.end, project.duration, 0, project.duration);
    if (end <= start) { end = Math.min(project.duration, start + 0.1); warnings.push(`${where}: fim ajustado para depois do início.`); }
    const params = {};
    const rawParams = raw.params && typeof raw.params === 'object' ? raw.params : {};
    for (const spec of def.params) {
      const v = rawParams[spec.key];
      params[spec.key] = v === undefined ? spec.default : sanitizeParam(spec, v);
      if (v !== undefined && params[spec.key] !== v) warnings.push(`${where}: "${spec.label}" ajustado para um valor válido.`);
    }
    const off = Array.isArray(raw.offset) ? raw.offset : [0, 0, 0];
    project.layers.push({
      id,
      type: raw.type,
      name: str(raw.name, def.label, LIMITS.name),
      visible: raw.visible !== false,
      start, end,
      anchor: ANCHOR_IDS.includes(raw.anchor) ? raw.anchor : 'mundo',
      offset: [0, 1, 2].map(k => num(off[k], 0, -50, 50)),
      params,
      keyframes: Array.isArray(raw.keyframes) ? raw.keyframes.slice(0, LIMITS.keyframes) : [],
    });
  });
  return { ok: errors.length === 0, project, errors, warnings };
}

export function serializeProject(project) {
  return JSON.stringify(project, null, 2);
}

export function fileNameFor(project) {
  const base = (project.name || 'efeito')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'efeito';
  return `${base}.forja.json`;
}
