// Animações do FrutoPerdido Arena aplicadas ao manequim do Forja.
//
// As coreografias do jogo (src/jogo) geram, para cada tick, rotações por osso de um esqueleto
// completo (quadril, coluna, peito, pescoço, cabeça, clavículas, braços, pernas, pés, dedos...).
// Aqui elas são avaliadas como função do tempo e redirecionadas para as articulações que o
// manequim tem: pelve, tronco (coluna + peito), pescoço (pescoço + cabeça), braço (clavícula +
// braço), antebraço, coxa e canela. Dedos, pés, mandíbula, cabelo, cauda e aura são ignorados.
// O IK das pernas do jogo é resolvido com as medidas do manequim, então os pés plantados
// continuam no chão mesmo com as proporções diferentes.

import * as THREE from 'three';
import { Pose, bipedClips, CLIP_LABELS } from '../jogo/characters/anim.js';
import { bipedAnims, solveBipedLegs } from '../jogo/combat/poses-biped.js';
import { bestaBipedAnims } from '../jogo/combat/poses-besta.js';
import { tigreBipedAnims } from '../jogo/combat/poses-tigre.js';
import { guideCatalog, rootMotion } from '../jogo/combat/guide.js';
import { MANNEQUIN_LEGS as M } from './mannequin.js';
import { parseGameAnim, gameAnimId, GAME_SETS } from './game-anim-ids.js';

const GAME_LEG = 0.87; // quadril → tornozelo do esqueleto bípede do jogo (m)
// metros do jogo → metros do manequim
export const GAME_SCALE = (M.hipY - M.ankleY) / GAME_LEG;
const S = GAME_SCALE;
// pernas do manequim na escala do jogo (o IK do jogo trabalha nessa escala)
const DIMS = { hipY: M.hipY / S, hipZ: 0, L1: M.thigh / S, L2: M.shin / S, footZ: 0, ankleY: M.ankleY / S };
// as coreografias só usam o esqueleto de repouso para medir as pernas (substituído por DIMS)
const ANY_REST = { has: () => true, get: () => ({ x: 0, y: 0, z: 0 }) };

const EXTRA_LABELS = {
  T_out: 'Transformação · saída da forma', T_in: 'Transformação · chegada na forma',
  fatal: 'Golpe fatal (completo)', fatalPre: 'Golpe fatal · parte desta forma',
};

const cache = new Map();
function loadSet(set) {
  if (cache.has(set)) return cache.get(set);
  const [char, form] = set.split(':');
  const groups = [], byKey = new Map();
  const add = (title, list) => { if (list.length) groups.push({ title, items: list }); for (const e of list) byKey.set(e.key, e); };
  if (char === 'vitrine') {
    const list = bipedClips(ANY_REST, form).map(clip => ({
      key: clip.name, animName: clip.name, label: CLIP_LABELS[clip.name] || clip.name, kind: 'clip', clip,
      duration: clip.duration, loop: clip.userData?.loop !== false, tracks: null,
    }));
    add('Clipes de exibição', list);
  } else {
    const anims = char === 'besta' ? bestaBipedAnims(ANY_REST, form) : char === 'tigre' ? tigreBipedAnims(ANY_REST, form) : bipedAnims(ANY_REST, form);
    const used = new Set();
    for (const g of guideCatalog(char, form, anims)) {
      const list = [];
      for (const it of g.items) {
        if (it.seq || !anims[it.anim]) continue; // sequências trocam de forma: as partes entram abaixo
        used.add(it.anim);
        list.push({ key: it.key, animName: it.anim, label: it.label, sub: it.sub, kind: 'combat', anim: anims[it.anim], item: it, duration: anims[it.anim].ticks / 60, loop: !!anims[it.anim].loop });
      }
      add(g.title, list);
    }
    const extra = Object.keys(anims).filter(k => !used.has(k)).map(k => ({
      key: k, animName: k, label: EXTRA_LABELS[k] || k, kind: 'combat', anim: anims[k], item: null, duration: anims[k].ticks / 60, loop: !!anims[k].loop,
    }));
    add('Partes da transformação e do golpe fatal', extra);
  }
  const entry = { set, label: GAME_SETS.find(s => s[0] === set)?.[1] || set, groups, byKey };
  cache.set(set, entry);
  return entry;
}

// Grupos de animações de um conjunto: [{ title, items: [[id, rótulo]] }]
export function gameAnimGroups(set) {
  const s = loadSet(set);
  return s.groups.map(g => ({ title: g.title, items: g.items.map(e => [gameAnimId(set, e.key), e.label]) }));
}

function entryOf(id) {
  const p = parseGameAnim(id);
  if (!p) return null;
  return loadSet(p.set).byKey.get(p.key) || null;
}

// Informações para a interface: rótulo, duração (s), laço, fases e eventos do golpe.
export function gameAnimInfo(id) {
  const e = entryOf(id);
  if (!e) return null;
  const m = e.item?.move;
  return {
    label: e.label, sub: e.sub || '', duration: e.duration, loop: e.loop,
    phases: m?.ph || e.item?.ph || null,
    events: (m?.events || []).map(v => ({ type: v.type, from: (v.from ?? v.tick) / 60, to: (v.until ?? v.to ?? (v.tick != null ? v.tick + 1 : v.from + 1)) / 60 })),
  };
}

export const gameAnimExists = id => !!entryOf(id);

// ---------------------------------------------------------------- amostragem
const _e = new THREE.Euler(), _q = new THREE.Quaternion();
const reactTrig = m => { const e = m?.events?.find(v => v.type === 'react'); return e ? e.from + 4 : null; };
const JOINTS = ['root', 'pelvis', 'upper', 'neck', 'arm_L', 'arm_R', 'fore_L', 'fore_R', 'thigh_L', 'thigh_R', 'shin_L', 'shin_R'];

function freshOut(out) {
  out.game = true;
  out.q ||= Object.fromEntries(JOINTS.map(j => [j, new THREE.Quaternion()]));
  out.pelvisPos ||= [0, 0, 0];
  out.bodyPos ||= [0, 0, 0];
  return out;
}

// Monta a pose do manequim a partir de rot(osso, quatérnio-destino) e pos(osso) → [x,y,z] ou null.
function retarget(out, rot, pos, rmX, rmY) {
  const q = out.q;
  rot('root', q.root);
  rot('hips', q.pelvis);
  rot('spine', q.upper); rot('spine1', _q); q.upper.multiply(_q); rot('chest', _q); q.upper.multiply(_q);
  rot('neck', q.neck); rot('head', _q); q.neck.multiply(_q);
  for (const S_ of ['L', 'R']) {
    rot('clavicle_' + S_, q['arm_' + S_]); rot('upperArm_' + S_, _q); q['arm_' + S_].multiply(_q);
    rot('foreArm_' + S_, q['fore_' + S_]);
    rot('thigh_' + S_, q['thigh_' + S_]);
    rot('shin_' + S_, q['shin_' + S_]);
  }
  const hp = pos('hips'), rp = pos('root');
  out.pelvisPos[0] = (hp?.[0] || 0) * S; out.pelvisPos[1] = (hp?.[1] || 0) * S; out.pelvisPos[2] = (hp?.[2] || 0) * S;
  out.bodyPos[0] = (rp?.[0] || 0) * S;
  out.bodyPos[1] = ((rp?.[1] || 0) + rmY) * S;
  out.bodyPos[2] = ((rp?.[2] || 0) + rmX) * S; // avanço do golpe vai para a frente (+z)
  return out;
}

function sampleCombat(e, tick, out) {
  if (!e.ctx) {
    e.rm ||= rootMotion(e.anim, e.item, false);
    e.ctx = { dims: DIMS, trig: reactTrig(e.item?.move), land: e.rm.land, air: e.rm.air, crouched: false, high: true, low: false };
  }
  const P = new Pose();
  e.anim.fn(tick, P, { ...e.ctx, time: tick / 60 });
  solveBipedLegs(P, DIMS);
  const rot = (name, target) => {
    const r = P.r[name];
    return r ? target.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')) : target.identity();
  };
  const ti = Math.max(0, Math.min(e.rm.x.length - 1, Math.round(tick)));
  return retarget(out, rot, n => P.p[n], e.rm.x[ti], e.rm.y[ti]);
}

function sampleClip(e, time, out) {
  if (!e.tracks) {
    e.tracks = new Map();
    for (const tr of e.clip.tracks) {
      const [bone, prop] = tr.name.split('.');
      e.tracks.set(bone + '.' + prop, tr.createInterpolant());
    }
  }
  const rot = (name, target) => {
    const it = e.tracks.get(name + '.quaternion');
    if (!it) return target.identity();
    const v = it.evaluate(time);
    return target.set(v[0], v[1], v[2], v[3]).normalize();
  };
  const pos = name => { const it = e.tracks.get(name + '.position'); return it ? Array.from(it.evaluate(time)) : null; };
  return retarget(out, rot, pos, 0, 0);
}

// Tempo local da animação no instante t do efeito: laços repetem um número inteiro de vezes
// na duração (cycle conta as voltas); golpes tocam uma vez e seguram o fim.
function localTime(e, t, duration) {
  const dur = e.duration;
  if (!e.loop) return { time: Math.max(0, Math.min(dur, t)), cycle: 0 };
  const reps = Math.max(1, Math.round(duration / dur)), per = duration / reps;
  const k = Math.floor(t / per);
  return { time: ((((t % per) + per) % per) / per) * dur, cycle: k };
}

// Relógio para os efeitos do jogo: personagem, forma, animação, item do catálogo e o tick atual.
export function gameAnimClock(id, t, duration) {
  const p = parseGameAnim(id), e = entryOf(id);
  if (!p || !e) return null;
  const lt = localTime(e, t, duration);
  if (e.kind === 'combat' && !e.rm) e.rm = rootMotion(e.anim, e.item, false);
  return {
    ch: p.char === 'vitrine' ? 'cavalo' : p.char, form: p.form, anim: e.animName, item: e.item || null,
    ticks: Math.round(e.duration * 60), land: e.rm?.land ?? null, tick: lt.time * 60, cycle: lt.cycle,
  };
}

// Pose do manequim no instante t de um efeito com a duração dada. Animações em laço repetem um
// número inteiro de vezes na duração (sem emenda no loop); golpes tocam uma vez e seguram o fim.
export function sampleGameAnimation(id, t, duration, out = {}) {
  freshOut(out);
  let e = entryOf(id);
  if (!e) { const p = parseGameAnim(id); e = p ? loadSet(p.set).byKey.get('idle') : null; }
  if (!e) e = loadSet('cavalo:humano').byKey.get('idle');
  const lt = localTime(e, t, duration).time;
  return e.kind === 'clip' ? sampleClip(e, lt, out) : sampleCombat(e, lt * 60, out);
}
