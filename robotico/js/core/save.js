// Salvamento versionado com validação. Não salva referências de objetos físicos transitórios.
import { CHASSIS_BY_ID } from '../data/chassis.js';
import { CORE_BY_ID, WEAPON_BY_ID, validateModules } from '../data/equipment.js';

export const SAVE_KEY = 'robotico.save';
export const SAVE_VERSION = 1;

export const DEFAULT_SETTINGS = {
  quality: 'auto',          // auto | baixo | medio | alto | ultra
  resScale: 1.0,
  fps: 60,                  // 60 | 30
  shadows: true, bloom: true, haze: true, aa: true, grass: true, particles: 1.0,
  sensitivity: 1.0, invertY: false, aimAssist: true, parryAssist: false,
  dashButton: true, dashGesture: false, ctrlV: 0,   // gesto de dash desligado por padrão (tocar e empurrar disparava dash)
  buttonScale: 1.0, buttonOpacity: 0.95, hudScale: 1.0,
  camDistance: 1.0, shake: 0.7, fov: 62, cineCam: true,
  master: 0.8, sfx: 0.9, machine: 0.8, ui: 0.7,
  reduceFlash: false, trainingDrones: false, showFps: false, haptics: true, camFollow: true, hitboxes: false,
  layout: null,             // posições customizadas dos botões { id: {x,y} } em fração da tela
};
export const DEFAULT_LOADOUT = { chassis: 'vanguard', core: 'ignis', weapons: ['lamina', 'fuzil', 'canhao'], modules: ['criorradiador', 'capacitor'] };

function store() { try { return window.localStorage; } catch { return null; } }

export function validateLoadout(l) {
  const out = { ...DEFAULT_LOADOUT, ...(l || {}) };
  if (!CHASSIS_BY_ID[out.chassis]) out.chassis = DEFAULT_LOADOUT.chassis;
  if (!CORE_BY_ID[out.core]) out.core = DEFAULT_LOADOUT.core;
  let w = Array.isArray(out.weapons) ? out.weapons.filter((id) => WEAPON_BY_ID[id]) : [];
  w = [...new Set(w)];
  for (const id of DEFAULT_LOADOUT.weapons) if (w.length < 3 && !w.includes(id)) w.push(id);
  out.weapons = w.slice(0, 3);
  out.modules = validateModules(Array.isArray(out.modules) ? out.modules : []).modules;
  return out;
}
function validateSettings(s) {
  const out = { ...DEFAULT_SETTINGS };
  if (s && typeof s === 'object') for (const k of Object.keys(DEFAULT_SETTINGS)) {
    if (k in s && (typeof s[k] === typeof DEFAULT_SETTINGS[k] || DEFAULT_SETTINGS[k] === null)) out[k] = s[k];
  }
  out.resScale = Math.min(1.5, Math.max(0.5, +out.resScale || 1));
  out.fps = out.fps === 30 ? 30 : 60;
  return out;
}

const DEFAULT_PROGRESS = { wins: 0, losses: 0, bestTime: 0, sessions: 0, trainingKills: 0 };
function validateProgress(p) {
  const out = { ...DEFAULT_PROGRESS };
  if (p && typeof p === 'object') for (const k of Object.keys(DEFAULT_PROGRESS)) { const v = +p[k]; if (Number.isFinite(v) && v >= 0) out[k] = v; }
  return out;
}
export function loadSave() {
  const st = store();
  let raw = null;
  try { raw = st && JSON.parse(st.getItem(SAVE_KEY) || 'null'); } catch { raw = null; }
  const data = { version: SAVE_VERSION, loadout: validateLoadout(raw && raw.loadout), settings: validateSettings(raw && raw.settings), progress: validateProgress(raw && raw.progress) };
  return data;
}
export function writeSave(data) {
  const st = store(); if (!st) return false;
  try { st.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, loadout: data.loadout, settings: data.settings, progress: data.progress })); return true; } catch { return false; }
}
export function resetSave() { const st = store(); try { st && st.removeItem(SAVE_KEY); } catch { /* sem armazenamento */ } }
