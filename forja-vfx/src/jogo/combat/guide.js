// Catálogo de testes das animações dos guias V5.1 (Cavalo Demônio, Besta e Tigre Branco): para cada personagem e forma,
// locomoção, defesa e reações, dash, 16 golpes físicos, 7 especiais, transformação, despertar e golpe
// fatal. Cada item sabe o nome do clipe, os ticks, as fases [preparação, ativo, recuperação], os eventos
// de contato e o deslocamento do corpo (root motion simulado: avanço, salto balístico e pouso).
// GuideAnims cozinha os clipes sob demanda a 60 quadros por segundo (um quadro por tick), com o IK das
// pernas/patas resolvido em cada quadro.
import * as THREE from 'three';
import { Pose } from '../characters/anim.js';
import { bipedAnims, bipedDims, solveBipedLegs } from './poses-biped.js';
import { bestaBipedAnims } from './poses-besta.js';
import { tigreBipedAnims } from './poses-tigre.js';
import { quadAnims } from './poses-quad.js';
import { makePoseRig, solveQuadLegs } from './plant.js';
import { MOVES, DASH, FATAL_MOVE } from './moves.js';
import { MOVES_B, DASH_B, FATAL_B } from './moves-besta.js';
import { MOVES_T, DASH_T, DASH_T_FORM, FATAL_T } from './moves-tigre.js';

export const GRAVITY = 22; // m/s² no salto simulado
const _q = new THREE.Quaternion(), _e = new THREE.Euler();

/** dados por personagem */
export const GUIDE_CHARS = {
  cavalo: { nome: 'Cavalo Demônio', moves: MOVES, dash: DASH, fatal: FATAL_MOVE, prefix: 'FP-22', fatalTicks: 780 },
  besta: { nome: 'Besta', moves: MOVES_B, dash: DASH_B, fatal: FATAL_B, prefix: 'FP-16', fatalTicks: 840, awaken: 'Despertar — Predador Absoluto' },
  tigre: { nome: 'Tigre Branco', moves: MOVES_T, dash: DASH_T, dashForm: DASH_T_FORM, fatal: FATAL_T, prefix: 'FP-11', fatalTicks: 540, awaken: 'Despertar — Soberano Celestial do Oeste', fatalStay: true },
};
/** dash da forma (o Tigre tem tempos próprios por forma) */
export const dashOf = (ch, form) => GUIDE_CHARS[ch].dashForm?.[form] || GUIDE_CHARS[ch].dash;
const FORM_NAME = { cavalo: { humano: 'Humano', hibrido: 'Híbrido', fera: 'Completa' }, besta: { humano: 'Humana', hibrido: 'Híbrida', fera: 'Completa' }, tigre: { humano: 'Humana', hibrido: 'Híbrida', fera: 'Completa' } };
export const formName = (ch, f) => FORM_NAME[ch][f];

const LOCO_B = [['idle', 'Repouso / guarda'], ['walk', 'Andar'], ['back', 'Recuar'], ['run', 'Corrida'], ['sprint', 'Arrancada'], ['brake', 'Frenagem / giro'], ['jump', 'Salto / subida'], ['fall', 'Queda (no ar)'], ['land', 'Pouso'], ['crouch', 'Agachar'], ['crouchIdle', 'Agachado'], ['rise', 'Levantar'], ['swim', 'Nado']];
const LOCO_Q = [['idle', 'Repouso'], ['walk', 'Andar quadrúpede'], ['trot', 'Trote'], ['gallop', 'Galope'], ['back', 'Recuar'], ['sprint', 'Arrancada / bote'], ['brake', 'Frenagem'], ['turn', 'Giro'], ['jump', 'Salto / subida'], ['land', 'Queda / pouso'], ['crouch', 'Postura baixa'], ['crouchIdle', 'Postura baixa (manter)'], ['rise', 'Levantar da postura'], ['swim', 'Nado']];
const DEF = [['guardHigh', 'Guarda alta'], ['guardLow', 'Guarda baixa'], ['blockHit', 'Impacto na guarda'], ['parry', 'Aparada'], ['guardBreak', 'Quebra de guarda'], ['hitLight', 'Hit leve'], ['hitHeavy', 'Hit pesado'], ['launched', 'Hit aéreo / lançado'], ['knockdown', 'Derrubada'], ['getUp', 'Levantar'], ['ko', 'KO'], ['victory', 'Vitória']];
const DASHES = [['n', 'Dash neutro'], ['f', 'Dash para frente'], ['b', 'Dash para trás'], ['u', 'Dash para cima'], ['d', 'Dash para baixo']];
const PHYS_ORDER = ['A1', 'A2', 'A3', 'Af', 'Ab', 'Au', 'Ad', 'Aair', 'F1', 'F2', 'F3', 'Ff', 'Fb', 'Fu', 'Fd', 'Fair'];
const CMD = { A1: 'Ataque (1º)', A2: 'Ataque (2º)', A3: 'Ataque (3º)', Af: '→ + Ataque', Ab: '← + Ataque', Au: '↑ + Ataque', Ad: '↓ + Ataque', Aair: 'Ataque no ar', F1: 'Forte (1º)', F2: 'Forte (2º)', F3: 'Forte (3º)', Ff: '→ + Forte', Fb: '← + Forte', Fu: '↑ + Forte', Fd: '↓ + Forte', Fair: 'Forte no ar' };

/** catálogo de botões: [{ id, title, items: [{ key, anim, label, sub, ticks, ph, move, kind, seq }] }] */
export function guideCatalog(ch, form, anims) {
  const G = GUIDE_CHARS[ch], quad = form === 'fera';
  const MV = G.moves[form].byKey, DS = dashOf(ch, form);
  const has = (n) => !!anims[n];
  const it = (anim, label, o = {}) => ({ key: o.key || anim, anim, label, ticks: anims[anim]?.ticks, loop: anims[anim]?.loop, ...o });
  const groups = [];
  groups.push({ id: 'loco', title: 'Locomoção', items: (quad ? LOCO_Q : LOCO_B).filter(([n]) => has(n)).map(([n, l]) => it(n, l)) });
  groups.push({ id: 'def', title: 'Defesa e reações', items: DEF.filter(([n]) => has(n)).map(([n, l]) => it(n, l)) });
  groups.push({ id: 'dash', title: 'Dash', items: DASHES.map(([d, l]) => it('dash_' + d, l, { ph: DS[d].ticks, dash: DS[d], sub: DS[d].ticks.join('/') })) });
  groups.push({ id: 'phys', title: 'Golpes físicos (12 famílias, 16 golpes)', items: PHYS_ORDER.map((k) => { const m = MV[k]; return it(k, `${k} · ${m.nome}`, { move: m, ph: m.ph, id: m.id, sub: `${CMD[k]} · ${m.ph.join('/')}` }); }) });
  groups.push({ id: 'spec', title: 'Especiais (7)', items: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7'].map((k) => { const m = MV[k]; return it(k, m.nome, { move: m, ph: m.ph, id: m.id, sub: `${m.id} · ${m.cmd}` }); }) });
  const tr = [];
  const target = (to, label) => tr.push({ key: 'T_' + to, label, seq: [{ form, anim: 'T_out' }, { form: to, anim: 'T_in' }], ticks: 39, sub: '39 ticks: 19 + 20' });
  if (form !== 'hibrido') target('hibrido', `${form === 'fera' ? 'Reverter' : 'Transformar'} → ${formName(ch, 'hibrido')}`);
  if (form !== 'fera') target('fera', `Transformar → ${formName(ch, 'fera')}`);
  if (form !== 'humano') target('humano', `Reverter → ${formName(ch, 'humano')}`);
  tr.push(it('awaken', G.awaken || 'Despertar', { sub: '39 ticks' }));
  groups.push({ id: 'trans', title: 'Transformação e despertar', items: tr });
  const F = G.fatal;
  const fatal = [it('fatalEntry', 'Entrada do golpe fatal', { sub: `${F.cmd} · golpe de entrada` })];
  fatal.push(quad || G.fatalStay
    ? quad ? { key: 'fatal', label: F.nome, sub: `${F.id} · ${G.fatalTicks} ticks (${G.fatalTicks / 60} s)`, seq: [{ form, anim: 'fatalEntry' }, { form, anim: 'fatal' }], ticks: G.fatalTicks, beats: F.beats }
      : { key: 'fatal', label: F.nome, sub: `${F.id} · ${G.fatalTicks} ticks (${G.fatalTicks / 60} s), sem troca de forma`, seq: [{ form, anim: 'fatal' }], ticks: G.fatalTicks, beats: F.beats }
    : { key: 'fatal', label: F.nome, sub: `${F.id} · ${G.fatalTicks} ticks; a forma completa entra no tick 120`, seq: [{ form, anim: 'fatalPre' }, { form: 'fera', anim: 'fatal', from: 120 }], ticks: G.fatalTicks, beats: F.beats });
  groups.push({ id: 'fatal', title: 'Golpe fatal', items: fatal });
  return groups;
}

// ---------------------------------------------------------------- deslocamento do corpo (root motion)
const easeF = { in: (u) => u * u, out: (u) => 1 - (1 - u) ** 2, io: (u) => u * u * (3 - 2 * u), lin: (u) => u };
/**
 * Simula o deslocamento do corpo por tick: x (avanço local, m) e y (altura, m). Para golpes no ar parte de
 * uma altura inicial e pousa no evento de pouso (ou no fim); para golpes com salto usa balística.
 * Retorna { x: Float32Array, y: Float32Array, land: tick do pouso | null, air: começa no ar }.
 */
export function rootMotion(anim, item, quad) {
  const T = anim.ticks, x = new Float32Array(T + 1), y = new Float32Array(T + 1);
  const m = item?.move, d = item?.dash;
  let land = null, air = false;
  const addMotion = (segs) => {
    for (const s of segs || []) {
      const f = easeF[s.ease] || easeF.io;
      for (let t = 0; t <= T; t++) x[t] += s.dx * f(Math.min(1, Math.max(0, (t - s.from) / Math.max(1, s.to - s.from))));
    }
  };
  if (d) { // dash: deslocamento no trecho ativo; para cima/baixo, arco vertical
    const [s0, a0] = d.ticks;
    addMotion([{ from: s0 * 0.6, to: s0 + a0 + 2, dx: d.dx, ease: 'out' }]);
    if (d.vy > 0) { const H = (d.vy * d.vy) / (2 * GRAVITY) * 0.6; for (let t = 0; t <= T; t++) y[t] = H * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - s0) / (T - s0 - 2)))); }
  } else if (m) {
    addMotion(m.motion);
    const le = m.events?.find((e) => e.type === 'land');
    if (m.air) { // começa no ar e pousa no evento (ou no fim do ativo/golpe)
      air = true;
      const L = le ? Math.min(le.to - 2, Math.max(le.from + 2, Math.round(le.from + (le.to - le.from) * 0.7))) : T;
      const h0 = quad ? 1.5 : 1.25;
      for (let t = 0; t <= T; t++) y[t] = t < L ? h0 * (1 - (t / L) ** 2) : 0;
      if (le) land = L;
      const vx = 2.4; for (let t = 0; t <= T; t++) x[t] += vx * Math.min(t, L) / 60 * (le ? 1 : 0.5);
    }
    if (m.jump) { // salto balístico a partir do tick
      const { tick, vy, vx = 0 } = m.jump;
      let jx = 0;
      for (let t = tick; t <= T; t++) {
        const s = (t - tick) / 60, h = vy * s - 0.5 * GRAVITY * s * s;
        if (land == null && h <= 0 && t > tick) land = t;
        if (land == null) { y[t] = h; jx = vx * s; }
        x[t] += jx;
      }
    }
  } else if (item?.key === 'jump') { // salto de locomoção: decola e sobe até o fim do clipe
    const TO = quad ? 12 : Math.round(T / 3);
    for (let t = TO; t <= T; t++) { const u = (t - TO) / (T - TO); y[t] = 1.0 * (1 - (1 - u) ** 2); }
  } else if (item?.key === 'land') { // pouso: cai da altura e toca o piso
    const C = quad ? 7 : 5;
    for (let t = 0; t < C; t++) y[t] = 1.0 * (1 - (t / C) ** 2);
    land = C;
  } else if (item?.key === 'fall') { for (let t = 0; t <= T; t++) y[t] = 1.0; air = true; }
  return { x, y, land, air };
}

/** gatilho padrão de golpes reativos: início da janela + 4 ticks */
const reactTrig = (m) => { const e = m?.events?.find((v) => v.type === 'react'); return e ? e.from + 4 : null; };

// ---------------------------------------------------------------- coreografias e cozimento
export class GuideAnims {
  /** c: Character (createCharacter) */
  constructor(c) {
    this.c = c; this.ch = c.char; this.form = c.form; this.quad = c.built.kind === 'quad';
    const rest = c.built.rest;
    if (this.quad) {
      this.anims = quadAnims(rest, this.ch, GUIDE_CHARS[this.ch].moves.fera.byKey);
      this.rig = makePoseRig(c.skeleton, rest);
      this.solve = (P) => solveQuadLegs(P, this.rig);
    } else {
      this.anims = this.ch === 'besta' ? bestaBipedAnims(rest, this.form) : this.ch === 'tigre' ? tigreBipedAnims(rest, this.form) : bipedAnims(rest, this.form);
      this.dims = bipedDims(rest);
      this.solve = (P) => solveBipedLegs(P, this.dims);
    }
    this.groups = guideCatalog(this.ch, this.form, this.anims);
    this.items = new Map(this.groups.flatMap((g) => g.items.map((i) => [i.key, i])));
    this.cache = new Map();
  }
  /** contexto de um item: gatilho reativo, pouso simulado, começo no ar */
  context(item, rm) {
    const m = item?.move;
    return { dims: this.dims, trig: reactTrig(m), land: rm?.land ?? null, air: !!rm?.air, crouched: false, high: true, low: false };
  }
  /** clipe cozido + root motion de uma animação do catálogo (por nome de animação) */
  get(animName, item = this.items.get(animName)) {
    const ck = animName + '|' + (item?.key || '');
    if (this.cache.has(ck)) return this.cache.get(ck);
    const a = this.anims[animName]; if (!a) return null;
    const rm = rootMotion(a, item?.anim === animName || !item?.seq ? item : null, this.quad);
    const ctx = this.context(item?.anim === animName ? item : null, rm);
    const clip = this.bake(a, ctx);
    const out = { clip, anim: a, rm, ctx };
    this.cache.set(ck, out);
    return out;
  }
  /** cozinha um quadro por tick (60 fps) com IK; laço fechado repete o primeiro quadro no fim */
  bake(a, ctx) {
    const T = a.ticks, rest = this.c.built.rest, frames = [], times = [];
    for (let i = 0; i <= T; i++) {
      const t = a.loop && i === T ? 0 : i, P = new Pose();
      a.fn(t, P, { ...ctx, time: t / 60 });
      this.solve(P);
      frames.push(P); times.push(i / 60);
    }
    const rb = new Set(), pb = new Set();
    for (const f of frames) { for (const k in f.r) rb.add(k); for (const k in f.p) pb.add(k); }
    const tracks = [];
    for (const b of rb) {
      if (!rest.has(b)) continue;
      const v = new Float32Array(frames.length * 4);
      frames.forEach((f, i) => { const r = f.r[b] || [0, 0, 0]; _q.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')); v.set([_q.x, _q.y, _q.z, _q.w], i * 4); });
      tracks.push(new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, v));
    }
    // ossos sem rotação no clipe voltam ao repouso (evita herdar pose do clipe anterior)
    for (const b of rest.keys()) if (!rb.has(b)) tracks.push(new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, [0], [0, 0, 0, 1]));
    for (const b of pb) {
      if (!rest.has(b)) continue;
      const r0 = rest.get(b), v = new Float32Array(frames.length * 3);
      frames.forEach((f, i) => { const p = f.p[b] || [0, 0, 0]; v.set([r0.x + p[0], r0.y + p[1], r0.z + p[2]], i * 3); });
      tracks.push(new THREE.VectorKeyframeTrack(`${b}.position`, times, v));
    }
    for (const [b, r0] of rest) if (!pb.has(b)) tracks.push(new THREE.VectorKeyframeTrack(`${b}.position`, [0], [r0.x, r0.y, r0.z]));
    const clip = new THREE.AnimationClip('guia:' + a.name, T / 60, tracks);
    clip.userData = { loop: a.loop, ticks: T };
    return clip;
  }
}

/** marcadores de eventos de um golpe para a linha do tempo: [{ from, to, label, kind }] */
export function eventMarks(m) {
  if (!m?.events) return [];
  const L = { sweep: 'contato', area: 'área', body: 'investida', land: 'pouso', react: 'reação', beam: 'rajada', grab: 'captura', wave: 'onda' };
  return m.events.map((e) => {
    const from = e.from ?? e.tick, to = e.until ?? e.to ?? (e.tick != null ? e.tick + 1 : from + 1);
    return { from, to, kind: e.type, label: e.blades ? 'lâminas' : L[e.type] || e.type, pulses: e.pulses };
  });
}
