// OVERDRIVE — Persistência local versionada com migrações, backup automático, exportação/importação e recuperação.
import { CARS, CAR_BY_ID } from '../data/cars.js';
import { newBuildConfig, sanitizeTune } from '../data/parts.js';
import { DEFAULT_KEYS } from './input.js';

export const SAVE_VERSION = 6;
const KEY = 'overdrive.save', BACKUP = 'overdrive.save.backup';

export function defaultSettings() {
  return {
    quality: 'alto', bloom: true, motionBlur: true, speedLines: true, shadows: true, resScale: 1, physicsHz: 120,
    volume: { master: 0.8, engine: 0.8, fx: 0.8, ambient: 0.6, music: 0.5, ui: 0.6 }, reduceBass: false,
    fovOffset: 0, reduceMotion: false, shake: true,
    assists: { abs: true, tcs: true, autoGear: true, steerAssist: 1, driftAssist: 2, stability: 2 },
    nitroMode: 'toggle', brandModes: true, overdriveArmor: true,
    keys: JSON.parse(JSON.stringify(DEFAULT_KEYS)), deadzone: 0.12, steerCurve: 1.4, padSens: 1, kbSteerRate: 6,
    touchMode: 'buttons', touchSteer: 'wheel', wheelRange: 120, touchScale: 1, touchOpacity: 0.6, leftHanded: false, vibration: true,
    hudScale: 1, hudMinimal: false, sandbox: false, showFps: false, lang: 'pt-BR',
  };
}

export function defaultSave() {
  const owned = {};
  owned[CARS[0].id] = newBuildConfig(CARS[0]);
  return {
    version: SAVE_VERSION,
    profile: { name: 'Piloto', credits: 30000, xp: 0, level: 1, rep: 0 },
    owned, selected: CARS[0].id,
    records: {}, presets: {},
    stats: { races: 0, wins: 0, driftBest: 0, distance: 0 },
    last: { mode: 'race', track: 'distrito_neon', laps: 3, opponents: 5, difficulty: 1, wet: false },
    settings: defaultSettings(),
  };
}

// migrações: cada função leva da versão n para n+1
const MIGRATIONS = {
  // v0.13: drift Arcade volta a ser o padrão (com a trajetória segurada para não escorregar até o muro)
  5: (s) => { const a = s.settings?.assists; if (a && (a.driftAssist ?? 1) === 1) a.driftAssist = 2; return s; },
  // v0.7: modos de desempenho das fabricantes (tecla M / botão MODO); ligados por padrão
  4: (s) => { if (s.settings) { if (s.settings.brandModes === undefined) s.settings.brandModes = true; if (s.settings.keys && !s.settings.keys.mode) s.settings.keys.mode = ['KeyM']; } return s; },
  // v0.4.1: drift volta ao comportamento anterior (Profissional); Arcade fica opcional
  3: (s) => { const a = s.settings?.assists; if (a && a.driftAssist === 2) a.driftAssist = 1; return s; },
  // v0.3: drift arcade passa a ser o padrão (antes 'Profissional') e nitro vira tocar-para-ligar
  2: (s) => { const a = s.settings?.assists; if (a && (a.driftAssist ?? 1) <= 1) a.driftAssist = 2; if (s.settings && !s.settings.nitroMode) s.settings.nitroMode = 'toggle'; return s; },
  1: (s) => { s.presets = s.presets || {}; s.stats = s.stats || { races: 0, wins: 0, driftBest: 0, distance: 0 }; return s; },
};

export function migrate(s) {
  if (!s || typeof s !== 'object') throw new Error('save inválido');
  let v = s.version | 0 || 1;
  while (v < SAVE_VERSION) { s = MIGRATIONS[v](s); v++; }
  s.version = SAVE_VERSION;
  // normaliza
  const d = defaultSave();
  s.profile = { ...d.profile, ...s.profile };
  s.settings = deepMerge(defaultSettings(), s.settings || {});
  s.last = { ...d.last, ...(s.last || {}) };
  s.records = s.records || {};
  s.owned = s.owned || {};
  for (const id of Object.keys(s.owned)) {
    const car = CAR_BY_ID[id];
    if (!car) { delete s.owned[id]; continue; }
    const base = newBuildConfig(car);
    const cfg = s.owned[id];
    cfg.upgrades = { ...base.upgrades, ...(cfg.upgrades || {}) };
    cfg.paint = { ...base.paint, ...(cfg.paint || {}) };
    sanitizeTune(car, cfg);
  }
  if (!Object.keys(s.owned).length) s.owned = d.owned;
  if (!s.owned[s.selected]) s.selected = Object.keys(s.owned)[0];
  return s;
}

function deepMerge(a, b) {
  for (const k of Object.keys(b)) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') a[k] = deepMerge(a[k], b[k]);
    else a[k] = b[k];
  }
  return a;
}

export function loadSave() {
  const read = (k) => { try { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : null; } catch (e) { return undefined; } };
  const main = read(KEY);
  if (main) { try { return { save: migrate(main), recovered: false }; } catch (e) { /* tenta backup */ } }
  const bak = read(BACKUP);
  if (bak) { try { return { save: migrate(bak), recovered: true }; } catch (e) { /* padrão */ } }
  return { save: defaultSave(), recovered: main === undefined ? false : !!main };
}

export function writeSave(s) {
  try {
    const prev = localStorage.getItem(KEY);
    if (prev) localStorage.setItem(BACKUP, prev);
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch (e) { return false; }
}

export function exportSave(s) {
  const blob = new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `overdrive-save-${new Date().toISOString().slice(0, 10)}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function importSave(text) { return migrate(JSON.parse(text)); }

// progressão
export function xpForLevel(l) { return Math.round(1000 * Math.pow(l, 1.35)); }
export function addXP(s, xp) {
  s.profile.xp += xp;
  let up = 0;
  while (s.profile.xp >= xpForLevel(s.profile.level)) { s.profile.xp -= xpForLevel(s.profile.level); s.profile.level++; up++; }
  return up;
}
