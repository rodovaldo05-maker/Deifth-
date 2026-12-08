// Simulação de luta da arena (60 Hz fixos, 2,5D: os lutadores andam no eixo X e se encaram).
// Golpes, tempos, dano, recargas, vigor, fúria, poder, transformação, despertar e golpe fatal vêm das
// fichas V5.1 (moves.js, moves-besta.js, moves-tigre.js, rules.js). As hitboxes saem dos ossos animados e são varridas
// entre o tick anterior e o atual (não atravessam alvos rápidos); os volumes de dano do alvo são cápsulas
// presas ao esqueleto. Efeitos e sons só desenham o que a simulação já decidiu.
import * as THREE from 'three';
import { createCharacter } from '../characters/index.js';
import { GuideAnims, GUIDE_CHARS, GRAVITY } from './guide.js';
import { HZ, INPUT, DEFENSE, VIGOR, FURIA, PODER, FORM_RULES, AWAKEN, FATAL, DAMAGE, IMPETO, MARKS, Resources, canFatal, effectiveDamage, capSpecial, indexOf } from './rules.js';
import { FxTrack } from './fx.js';
import { moveCues, animCues, hitSound, stepSound } from './fx-cues.js';

export const ARENA = { wall: 9.2, round: 99, rounds: 2, box: { x: 14.9, z: 8.0 } }; // box: limites da arena livre (terceira pessoa)
export const FORM_ID = (ch, f) => (ch === 'cavalo' ? f : ch + '_' + f);
/** modelo + biblioteca de animações de uma forma (sombras ligadas) */
export function makeForm(ch, form) {
  const c = createCharacter(FORM_ID(ch, form), { clips: false });
  c.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  return { c, lib: new GuideAnims(c), quad: c.built.kind === 'quad', bones: new Map() };
}
const ZK = 0.35; // profundidade conta pouco (2,5D)
const HURT_B = [['hips', 'chest', 0.25], ['chest', 'head', 0.2], ['head', null, 0.2, [0, 0.12, 0.02]], ['thigh_L', 'shin_L', 0.14], ['shin_L', 'foot_L', 0.12], ['thigh_R', 'shin_R', 0.14], ['shin_R', 'foot_R', 0.12], ['upperArm_L', 'hand_L', 0.1], ['upperArm_R', 'hand_R', 0.1]];
const HURT_Q = [['hips', 'chest', 0.46], ['neck1', 'head', 0.25], ['head', null, 0.26, [0, 0, 0.2]], ['fUpper_L', 'fPaw_L', 0.13], ['fUpper_R', 'fPaw_R', 0.13], ['hThigh_L', 'hPaw_L', 0.15], ['hThigh_R', 'hPaw_R', 0.15]];
const BODY = { biped: { r: 0.32, h: 1.9, walk: 2.1, back: 1.6, jump: 7.6 }, quad: { r: 0.85, h: 2.1, walk: 2.7, back: 1.9, jump: 7.8 } };
const STUN = { leve: 14, pesado: 24 };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

/** distância² entre segmentos p1q1 e p2q2 (Ericson); devolve também o ponto médio de contato */
function segSeg(p1, q1, p2, q2, out) {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = (q1.z - p1.z) * ZK, d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = (q2.z - p2.z) * ZK;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = (p1.z - p2.z) * ZK;
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz;
  let s, t;
  if (a <= 1e-9 && e <= 1e-9) { s = t = 0; }
  else if (a <= 1e-9) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= 1e-9) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b;
      s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const c1x = p1.x + (q1.x - p1.x) * s, c1y = p1.y + (q1.y - p1.y) * s, c1z = p1.z + (q1.z - p1.z) * s;
  const c2x = p2.x + (q2.x - p2.x) * t, c2y = p2.y + (q2.y - p2.y) * t, c2z = p2.z + (q2.z - p2.z) * t;
  if (out) out.set((c1x + c2x) / 2, (c1y + c2y) / 2, (c1z + c2z) / 2);
  const dx = c1x - c2x, dy = c1y - c2y, dz = (c1z - c2z) * ZK;
  return dx * dx + dy * dy + dz * dz;
}

/** controle virtual: botões com buffer de 120 ms, tempo segurado e eixo (teclado, toque ou IA) */
export class Pad {
  constructor() { this.b = {}; this.x = 0; this.y = 0; this.z = 0; } // z: passo lateral (+ = direita) na arena livre
  set(n, down) { const s = (this.b[n] ||= { down: false, held: 0, buf: 99 }); if (down && !s.down) s.buf = 0; s.down = down; }
  tick() { for (const k in this.b) { const s = this.b[k]; s.held = s.down ? s.held + 1 : 0; s.buf++; } }
  take(n, win = INPUT.bufferTicks) { const s = this.b[n]; if (s && s.buf <= win) { s.buf = 99; return true; } return false; }
  peek(n, win = INPUT.bufferTicks) { const s = this.b[n]; return !!s && s.buf <= win; }
  down(n) { return !!this.b[n]?.down; }
  held(n) { return this.b[n]?.held || 0; }
  clear() { for (const k in this.b) this.b[k] = { down: false, held: 0, buf: 99 }; this.x = this.y = this.z = 0; }
}

export class Fighter {
  constructor(match, { ch, side, name, pad }) {
    this.m = match; this.ch = ch; this.side = side; this.name = name || GUIDE_CHARS[ch].nome; this.pad = pad;
    this.forms = {}; this.form = 'humano'; this.owner = null; this.hurtCache = [];
    this.reset();
  }
  // ------------------------------------------------------------------ formas, personagens e animação
  F(form = this.form) {
    if (!this.forms[form]) {
      const key = this.side + ':' + FORM_ID(this.ch, form), pool = this.m.pool;
      let F = pool?.get(key);
      if (!F) { F = makeForm(this.ch, form); pool?.set(key, F); }
      this.forms[form] = F;
    }
    return this.forms[form];
  }
  get c() { return this.F().c; }
  get quad() { return this.F().quad; }
  get body() { return this.quad ? BODY.quad : BODY.biped; }
  get MV() { return GUIDE_CHARS[this.ch].moves[this.form].byKey; }
  bone(n) { const F = this.F(); if (!F.bones.has(n)) F.bones.set(n, F.c.root.getObjectByName(n) || null); return F.bones.get(n); }
  wpos(n, off, out = new THREE.Vector3()) { const b = this.bone(n); if (!b) { const w = this.m.toWorld(this.x, this.z); return out.set(w.x, this.y + 1, w.z); } out.set(off ? off[0] : 0, off ? off[1] : 0, off ? off[2] : 0); return b.localToWorld(out); }
  reset() {
    this.x = this.side ? 2.4 : -2.4; this.y = 0; this.vx = 0; this.vy = 0; this.face = this.side ? -1 : 1; this.z = 0; this.latV = 0; this.vis = 0; this.visT = 0;
    this.hp = 100; this.dmgShown = 100; this.res = new Resources(); this.guardHp = DEFENSE.guardHp;
    this.cd = {}; this.formT = 0; this.awakeT = 0; this.fatalUsed = false; this.marks = []; this.jug = 0; this.combo = 0; this.comboT = 0;
    this.st = 'neutral'; this.t = 0; this.mv = null; this.cur = null; this.prev = null; this.holder = null; this.holding = null;
    this.invul = 0; this.stun = 0; this.jumpWait = 0; this.sWait = -1; this.guardEdge = -99; this.push = 0; this.track = null; this.lastStep = 0;
    if (this.forms.humano) this.setForm('humano', true);
  }
  /** troca o modelo visível mantendo posição; ao entrar na arena também */
  setForm(form, silent = false) {
    const old = this.forms[this.form]?.c;
    this.form = form; const F = this.F();
    if (old && old !== F.c) old.root.removeFromParent();
    this.m.scene?.add(F.c.root);
    this.cur = null; this.prev = null;
    if (this.owner) this.owner.setChar(F.c); else if (this.m.fx) this.owner = this.m.fx.owner(F.c, this.ch);
    if (!silent) this.place();
  }
  /** toca uma animação (pose por tick; mistura curta com a anterior) */
  play(name, { item, fade = 4, loop = false, from = 0, restart = true } = {}) {
    const F = this.F();
    let r = F.lib.get(name, item ?? F.lib.items.get(name));
    if (!r) { r = F.lib.get('idle'); name = 'idle'; }
    const a = F.c.mixer.clipAction(r.clip);
    if (this.cur && this.cur.a === a && !restart) return this.cur;
    if (this.prev && this.prev.a !== a) this.prev.a.stop();
    this.prev = this.cur && this.cur.a !== a && fade > 0 ? { ...this.cur, k: 0, fade } : null;
    if (this.cur && this.cur.a !== a && !this.prev) this.cur.a.stop();
    a.reset(); a.play(); a.paused = true; a.setEffectiveWeight(1);
    this.cur = { name, a, r, t: from, loop: loop || !!r.anim.loop, T: r.anim.ticks };
    return this.cur;
  }
  pose() {
    const c = this.cur; if (!c) return;
    const t = c.loop ? c.t % c.T : Math.min(c.t, c.T - 1e-3);
    c.a.time = t / 60;
    if (this.prev) {
      this.prev.k++; const w = Math.max(0, 1 - this.prev.k / this.prev.fade);
      if (w <= 0) { this.prev.a.stop(); this.prev = null; c.a.setEffectiveWeight(1); }
      else { this.prev.a.setEffectiveWeight(w); c.a.setEffectiveWeight(1 - w); }
    }
    this.F().c.mixer.update(0);
  }
  place() { const r = this.F().c.root, w = this.m.toWorld(this.x, this.z); r.position.set(w.x, this.y, w.z); r.rotation.set(0, this.m.yawOf(this.face) + this.vis, 0); r.updateMatrixWorld(true); }
  /** frente do lutador no mundo (para efeitos) */
  fwdW(y = 0) { const F = this.m.fr; return new THREE.Vector3(this.face * F.ux, y, this.face * F.uz); }
  /** distância lateral até o adversário (arena livre: quem passou de lado sai da linha do golpe) */
  dz(opp) { return Math.abs(opp.z - this.z); }

  // ------------------------------------------------------------------ consultas
  get opp() { return this.m.f[1 - this.side]; }
  get air() { return this.y > 0.02 || this.st === 'air' || this.st === 'launched'; }
  get awake() { return this.awakeT > 0; }
  get speedK() { return this.awake ? AWAKEN.speed : 1; }
  dirX() { return this.pad.x * this.face; }
  cmdDir() { const p = this.pad; if (p.y > 0.5) return 'u'; if (p.y < -0.5) return 'd'; const d = this.dirX(); return d > 0.5 ? 'f' : d < -0.5 ? 'b' : 'n'; }
  isGuarding() { return this.st === 'neutral' && this.sub === 'guard'; }
  canAct() { return this.st === 'neutral' || (this.st === 'land' && this.t > 3); }
  invulnerable() { return this.invul > 0 || ['transform', 'awaken', 'ko', 'victory', 'fatal', 'fatalVictim'].includes(this.st) || (this.st === 'knockdown' && this.t > 8); }
  hurt() { // cápsulas de dano no mundo
    const H = this.quad ? HURT_Q : HURT_B, out = this.hurtCache;
    H.forEach(([a, b, r, off], i) => { const o = (out[i] ||= { p: new THREE.Vector3(), q: new THREE.Vector3(), r }); o.r = r * (this.form === 'fera' && this.ch === 'besta' ? 1.1 : this.form === 'fera' && this.ch === 'tigre' ? 0.95 : 1); this.wpos(a, off, o.p); if (b) this.wpos(b, null, o.q); else o.q.copy(o.p); });
    out.length = H.length; return out;
  }

  // ------------------------------------------------------------------ máquina de estados
  set(st, o = {}) { this.st = st; this.t = 0; Object.assign(this, { sub: null, stun: 0 }, o); }
  toNeutral() { this.set(this.y > 0.02 ? 'air' : 'neutral'); this.mv = null; if (this.st === 'neutral') this.play('idle', { loop: true, fade: 6 }); else this.play(this.quad ? 'jump' : 'fall', { fade: 5, from: this.quad ? 30 : 0 }); }
  step() {
    const p = this.pad, opp = this.opp;
    this.t++; if (this.cur) this.cur.t++;
    if (this.invul > 0) this.invul--;
    for (const k in this.cd) if (this.cd[k] > 0) this.cd[k]--;
    if (this.comboT > 0 && --this.comboT === 0) this.combo = 0;
    // forma e despertar com tempo
    if (this.formT > 0 && --this.formT === 0 && this.form !== 'humano' && this.canAct()) this.startTransform('humano');
    if (this.awakeT > 0) this.awakeT--;
    if (this.marks.length && this.marks[0] <= this.m.tick) { this.marks = this.marks.filter((x) => x > this.m.tick); this.m.emit('marca', this, this.marks.length); }
    const blocked = this.isGuarding() || this.st === 'move';
    this.res.regen(this.m.tick, blocked);
    if (!this.isGuarding()) this.guardHp = Math.min(DEFENSE.guardHp, this.guardHp + DEFENSE.guardRegen / HZ);
    if (p.peek('g', 1)) this.guardEdge = this.m.tick;
    switch (this.st) {
      case 'neutral': this.neutral(p, opp); break;
      case 'land': if (this.t >= 6) this.toNeutral(); else if (this.t > 3) this.neutral(p, opp, true); break;
      case 'air': this.airStep(p); break;
      case 'move': this.moveStep(p, opp); break;
      case 'dash': this.dashStep(); break;
      case 'hit': case 'block': case 'recoil': this.slide(); if (this.y > 0.02) { this.set('launched', {}); this.vy = Math.max(this.vy, 2); } else if (this.t >= this.stun) this.toNeutral(); break;
      case 'guardBreak': this.slide(); if (this.t >= DEFENSE.breakTicks) this.toNeutral(); break;
      case 'launched': this.physics(); if (this.y <= 0 && this.vy <= 0 && this.t > 2) { this.y = 0; this.knockdown(true); } break;
      case 'knockdown': this.slide(); this.downStep(); break;
      case 'held': if (!this.holder || this.holder.st !== 'move') this.knockdown(); break;
      case 'transform': this.transformStep(); break;
      case 'awaken': if (this.t >= 39) this.toNeutral(); break;
      case 'fatalEntry': this.fatalEntryStep(opp); break;
      case 'fatal': this.fatalStep(opp); break;
      case 'fatalVictim': break;
      case 'ko': case 'victory': break;
    }
    // ímpeto (Cavalo): corrida ofensiva válida
    if (this.ch === 'cavalo') this.res.impetoTick(this.st === 'neutral' && this.sub === 'walk' && this.dirX() > 0.5 ? 'run' : this.st === 'neutral' && !this.sub ? 'still' : 'other', this.awake);
    if (this.st !== 'held' && this.st !== 'fatalVictim' && !this.m.free) this.x = Math.max(-ARENA.wall, Math.min(ARENA.wall, this.x));
    if (this.st !== 'neutral') { this.latV = 0; this.visT = 0; }
    if (this.track && this.mv) this.track.advance(this.mv.t);
  }
  physics() { this.vy -= GRAVITY / HZ; this.x += this.vx / HZ; this.y += this.vy / HZ; if (this.y < 0) this.y = 0; }
  slide() { if (Math.abs(this.push) > 0.01) { this.x += this.push / HZ; this.push *= 0.82; } else this.push = 0; }

  neutral(p, opp, landing = false) {
    this.face = this.x <= opp.x ? 1 : -1;
    // comandos com prioridade: fatal, forma, despertar, especial, forte, ataque, dash, salto
    if (this.tryCommands(p, opp)) return;
    if (landing) return;
    const B = this.body, d = this.dirX(), down = p.y < -0.5;
    if (this.jumpWait > 0) { if (--this.jumpWait === 0) { this.jump(); return; } }
    else if (p.take('up', 2) && !down) { this.jumpWait = INPUT.jumpDelay; }
    let sub = null, anim = 'idle';
    if (p.down('g')) { sub = 'guard'; this.guardLow = down; anim = down ? 'guardLow' : 'guardHigh'; }
    else if (down) { sub = 'crouch'; anim = this.sub === 'crouch' && this.cur?.name !== 'crouchIdle' && this.cur?.t >= this.cur?.T ? 'crouchIdle' : this.sub === 'crouch' ? this.cur?.name : 'crouch'; }
    else if (d > 0.3) { sub = 'walk'; anim = 'walk'; this.x += B.walk * this.speedK * this.face / HZ; }
    else if (d < -0.3) { sub = 'back'; anim = 'back'; this.x -= B.back * this.speedK * this.face / HZ; }
    // arena livre: passo lateral circulando o adversário (o corpo gira para o lado do movimento)
    const lz = this.m.free && sub !== 'guard' && sub !== 'crouch' ? p.z || 0 : 0;
    if (Math.abs(lz) > 0.3) {
      this.latV = Math.sign(lz) * Math.min(1, Math.abs(lz)) * B.walk * 0.9 * this.speedK;
      if (!sub) { sub = 'walk'; anim = 'walk'; }
      this.visT = sub === 'back' ? Math.sign(lz) * 0.45 : -Math.atan2(lz, Math.max(0.0001, d)) * 0.85;
    } else { this.latV = 0; this.visT = 0; }
    if (sub !== this.sub || !this.cur || (this.cur.name !== anim && anim)) {
      const loop = anim === 'idle' || anim === 'walk' || anim === 'back' || anim === 'crouchIdle';
      if (this.cur?.name !== anim) this.play(anim, { loop, fade: 6, from: anim === 'guardHigh' || anim === 'guardLow' ? 4 : 0 });
    }
    if (sub !== this.sub && (sub === 'walk' || sub === 'back')) this.lastStep = 0;
    this.sub = sub;
    if (sub === 'walk' || sub === 'back') this.footsteps();
  }
  footsteps() { // som de passos sincronizado ao ciclo
    const c = this.cur; if (!c) return; const T = c.T, ph = c.t % T, n = this.quad ? 4 : 2;
    for (let i = 0; i < n; i++) { const at = Math.floor((i * T) / n); if (ph === at) this.m.sound(stepSound(this.owner || { quad: this.quad, ch: this.ch }), this, { vol: 0.45 }); }
  }
  tryCommands(p, opp, inAir = false) {
    const dir = this.cmdDir();
    if (p.take('fatal') || (p.peek('form') && dir === 'd' && p.take('form'))) { if (!inAir && this.startFatal(opp)) return true; }
    if (p.down('form') && p.held('form') >= INPUT.holdTicks && this.form !== 'humano' && !inAir) { p.take('form', 99); p.b.form.held = -999; this.startTransform('humano'); return true; }
    if (!p.down('form') && p.take('form', INPUT.bufferTicks + INPUT.holdTicks) && !inAir) { if (this.tryForm()) return true; }
    if (p.take('aw') && !inAir) { if (this.tryAwaken()) return true; }
    // especial: direção imediata; neutro espera soltar (S1) ou segurar 0,45 s (S6)
    if (this.sWait >= 0) {
      if (!p.down('s')) { this.sWait = -1; return this.startMove('S1'); }
      if (++this.sWait >= INPUT.holdTicks) { this.sWait = -1; return this.startMove('S6'); }
      return true;
    }
    if (p.take('s')) {
      if (inAir) return this.startMove('S7');
      const k = { f: 'S2', b: 'S3', u: 'S4', d: 'S5' }[dir];
      if (k) return this.startMove(k);
      this.sWait = 0; return true;
    }
    for (const [btn, L] of [['f', 'F'], ['a', 'A']]) {
      if (!p.take(btn)) continue;
      if (inAir) return this.startMove(L + 'air');
      const k = { f: L + 'f', b: L + 'b', u: L + 'u', d: L + 'd' }[this.jumpWait > 0 ? 'u' : dir] || L + '1';
      this.jumpWait = 0;
      return this.startMove(k);
    }
    if (p.take('dash')) return this.startDash(inAir ? (dir === 'd' ? 'd' : dir === 'b' ? 'b' : 'f') : dir);
    return false;
  }
  jump() {
    const B = this.body; this.set('air'); this.vy = B.jump; this.vx = this.pad.x * 2.6 * this.speedK; this.y = 0.01;
    this.play('jump', { fade: 3, from: this.quad ? 8 : 6 }); this.m.sound('salto', this); this.m.fx && this.m.fx.dust(this.owner, this.owner.at(0), 6, { ring: true, power: 0.5 });
  }
  airStep(p) {
    this.physics();
    if (this.tryCommands(p, this.opp, true)) return;
    if (!this.quad && this.vy < 0 && this.cur?.name === 'jump' && this.cur.t > 14) this.play('fall', { fade: 6, loop: true });
    if (this.y <= 0 && this.vy <= 0) { this.y = 0; this.vy = 0; this.vx = 0; this.set('land'); this.play('land', { fade: 2 }); this.m.sound('pouso', this, { vol: 0.6 }); this.m.fx?.dust(this.owner, this.owner.at(0), 6, { ring: true, power: 0.5 }); }
  }

  // ------------------------------------------------------------------ golpes
  startMove(key) {
    const m = this.MV[key]; if (!m) return false;
    if (m.kind === 'especial') { if ((this.cd[key] || 0) > 0 || !this.res.canSpend(m.vigor)) { this.m.emit('nega', this, key); return false; } this.cd[key] = m.cd; }
    else if (!this.res.canSpend(Math.min(m.vigor, this.res.vigor))) return false;
    this.res.spend(this.m.tick, Math.min(m.vigor, this.res.vigor));
    const F = this.F(), item = F.lib.items.get(key), r = F.lib.get(key, item);
    this.set('move'); this.jumpWait = 0; this.sWait = -1;
    this.mv = { m, key, r, t: 0, x0: this.x, y0: this.y, hit: new Set(), prev: new Map(), dealt: 0, connected: false, chain: null, trig: false, landT: null, stopX: null, impeto: m.investida && this.ch === 'cavalo' ? this.res.captureImpeto() : 0, airPhys: m.air && !m.events.some((e) => e.type === 'land') };
    if (m.air) { this.mv.y0 = Math.max(this.y, 0.3); this.vy = Math.min(this.vy, 1); }
    this.play(key, { item, fade: m.air ? 2 : 3 });
    if (this.m.fx) this.track = new FxTrack(this.m.fx, this.owner, moveCues(m, { ch: this.ch, form: this.form, preview: false }), { land: r.rm.land, sound: (n, o, op) => this.m.sound(n, this, op) });
    this.m.emit('golpe', this, key);
    return true;
  }
  moveStep(p, opp) {
    const mv = this.mv, m = mv.m, t = mv.t + 1, rm = mv.r.rm, k = Math.min(t, rm.x.length - 1);
    mv.t = t;
    // deslocamento: root motion da ficha (golpe no ar sem pouso usa física)
    const sp = 1;
    if (mv.airPhys) { this.vy -= GRAVITY / HZ * 0.75; this.y += this.vy / HZ; this.x += this.face * 1.2 / HZ; if (this.y <= 0) { this.y = 0; mv.landT ??= t; } }
    else if (m.air) { const h0 = rm.y[0] || 1; this.y = Math.max(0, mv.y0 * (rm.y[k] / h0)); const nx = mv.x0 + this.face * rm.x[k] * sp; this.x = mv.stopX ?? nx; if (this.y <= 0 && mv.landT == null && t > 1) mv.landT = t; }
    else { const nx = mv.x0 + this.face * rm.x[k] * sp; this.x = mv.stopX ?? nx; this.y = mv.y0 + rm.y[k]; if (rm.land != null && t === rm.land) mv.landT = t; }
    // corrente neutra A1→A2→A3 / F1→F2→F3
    if (m.chain && !mv.chain && t >= m.ph[0]) { const btn = m.key[0] === 'A' ? 'a' : 'f'; if (p.take(btn) && this.cmdDir() === 'n') mv.chain = m.chain; }
    const endA = m.ph[0] + m.ph[1];
    if (mv.chain && t >= endA + 1) { const nk = mv.chain; this.mv = null; if (this.startMove(nk)) return; }
    if (t >= m.total || (mv.airPhys && mv.landT != null && t > endA)) { this.endMove(); return; }
  }
  endMove() {
    const mv = this.mv;
    if (mv?.m.investida && this.ch === 'cavalo') this.res.finishInvestida(mv.connected, this.awake);
    if (this.holding) { const h = this.holding; this.holding = null; h.holder = null; if (h.st === 'held') h.knockdown(); }
    this.toNeutral(); if (this.y <= 0.02) { this.set('land'); this.t = 4; }
  }
  startDash(d) {
    if (!this.res.canSpend(VIGOR.dash)) return false;
    this.res.spend(this.m.tick, VIGOR.dash);
    const F = this.F(), item = F.lib.items.get('dash_' + d), r = F.lib.get('dash_' + d, item);
    this.set('dash'); this.mv = null; this.dash = { d, r, t: 0, x0: this.x, y0: this.y, T: r.anim.ticks };
    if (d === 'n' || d === 'b') this.invul = DEFENSE.dodgeTicks;
    this.play('dash_' + d, { item, fade: 2 });
    if (this.m.fx) this.track = null;
    this.m.sound('arrancada', this, { vol: 0.7 }); this.m.fx?.dust(this.owner, this.owner.at(-0.2), 8, { back: true });
    return true;
  }
  dashStep() {
    const D = this.dash, rm = D.r.rm; D.t++; const k = Math.min(D.t, rm.x.length - 1);
    this.x = D.x0 + this.face * rm.x[k] * this.speedK;
    this.y = D.d === 'd' && D.y0 > 0 ? Math.max(0, D.y0 * (1 - k / (D.T * 0.6))) : D.y0 + rm.y[k];
    if (D.t >= D.T) { this.y = Math.max(0, this.y); this.toNeutral(); }
  }

  // ------------------------------------------------------------------ eventos de contato do golpe atual
  events(opp) {
    const mv = this.mv; if (!mv || this.st !== 'move') return;
    const t = mv.t, m = mv.m;
    for (let i = 0; i < m.events.length; i++) {
      const e = m.events[i], id = e.id + ':' + i;
      switch (e.type) {
        case 'sweep': case 'body': case 'grab': {
          if (t < e.from - 1 || t >= e.to) { mv.prev.delete(id); break; }
          const cur = e.boxes.map((b) => this.wpos(b.bone, b.off));
          const prev = mv.prev.get(id) || cur; mv.prev.set(id, cur.map((v) => v.clone()));
          if (t < e.from || mv.hit.has(id) || opp.invulnerable()) break;
          const hit = this.sweepHit(e.boxes, prev, cur, opp);
          if (!hit) break;
          mv.hit.add(id);
          if (e.type === 'grab') { if (!opp.air) this.grab(opp); break; }
          if (e.type === 'body' || e.stop) mv.stopX = this.x;
          this.m.hit(this, opp, e, hit);
          if (e.grab && opp.st !== 'ko' && this.m.f[1 - this.side].st !== 'block') this.grab(opp);
          break;
        }
        case 'area': {
          const t1 = e.until ?? e.tick;
          if (t < e.tick || t > t1 || mv.hit.has(id) || opp.invulnerable()) break;
          if (this.areaHit(e, opp)) { mv.hit.add(id); this.m.hit(this, opp, e, opp.wpos('chest', null)); }
          break;
        }
        case 'land': {
          if (mv.landT !== t || t < e.from - 2 || t > e.to + 2 || mv.hit.has(id) || opp.invulnerable()) break;
          if (this.areaHit({ ...e, h: e.h ?? 0.9 }, opp)) { mv.hit.add(id); this.m.hit(this, opp, e, opp.wpos('chest', null)); }
          break;
        }
        case 'wave': { // frente de onda: avança de 0 a len em [from, to); atinge uma vez na passagem
          if (t < e.from || t >= e.to || mv.hit.has(id) || opp.invulnerable()) break;
          const dur = e.to - e.from, d0 = e.len * (t - e.from) / dur, d1 = e.len * (t - e.from + 1) / dur;
          const dx = (opp.x - this.x) * this.face, r = opp.body.r, top = 1.1 + Math.max(0, dx) * Math.tan(e.half * Math.PI / 180);
          if (dx + r >= d0 && dx - r <= d1 && opp.y <= top && this.dz(opp) <= Math.max(0, dx) * Math.tan(e.half * Math.PI / 180) + 0.6 + r) { mv.hit.add(id); this.m.hit(this, opp, e, opp.wpos('chest', null)); }
          break;
        }
        case 'beam': {
          if (t < e.from || t >= e.to) break;
          const pi = (e.pulses || []).indexOf(t); if (pi < 0) break;
          const pid = id + '/' + pi; if (mv.hit.has(pid) || opp.invulnerable()) break;
          const src = this.wpos(e.bone, e.off), dx = (opp.x - src.x) * this.face, B = opp.body;
          if (dx > -B.r && dx < e.len + B.r && src.y + e.w / 2 > opp.y && src.y - e.w / 2 < opp.y + B.h && this.dz(opp) < e.w / 2 + B.r) { mv.hit.add(pid); this.m.hit(this, opp, { ...e, dmg: e.dmg / e.pulses.length, beamPulse: pi }, opp.wpos('chest', null)); }
          break;
        }
        case 'react': { // janela reativa: só dispara se o adversário atacar de perto (aparada física frontal ou esquiva)
          if (e.dodge && t >= e.from && t < e.from + 7) this.invul = Math.max(this.invul, 1); // esquiva: só os ticks 0–6
          // Tigre: o gatilho é o contato inimigo elegível (golpe físico já no ativo ou a 2 ticks dele), não qualquer golpe iniciado
          const live = this.ch === 'tigre' && opp.mv ? opp.mv.m.events.findIndex((v) => (v.type === 'sweep' || v.type === 'body') && opp.mv.t >= v.from - 2 && opp.mv.t < v.to) : 0;
          if (t >= e.from && t < e.to && !mv.trig && opp.st === 'move' && opp.mv && opp.mv.m.kind !== 'especial' && live >= 0 && Math.hypot(opp.x - this.x, this.dz(opp)) <= e.range + opp.body.r && (opp.x - this.x) * this.face > 0) {
            mv.trig = t;
            if (e.dodge) { // esquiva lateral: o contato interceptado erra; outros contatos depois do tick 6 ainda podem acertar
              opp.mv.hit.add(opp.mv.m.events[live].id + ':' + live);
              this.m.sound('esquiva', this); this.m.fx?.dodge?.(this.owner);
            }
            else {
              opp.recoil(18); this.m.sound('parry', this); this.m.fx?.impact(this.owner, this.wpos('chest', [0, 0, 0.3]), { power: 1, parry: true });
              if (this.ch === 'tigre') { this.m.fx?.seal?.(this.owner, this.wpos('chest', [0, 0, 0.45]), 0.7, 0.4); this.addMark(); } // a aparada concede a marca antes do contragolpe
            }
          }
          if (!mv.trig) break;
          const k0 = e.from + 4 + e.kick.delay;
          if (t < k0 || t >= k0 + e.kick.dur || mv.hit.has(id)) break;
          const cur = e.kick.boxes.map((b) => this.wpos(b.bone, b.off));
          const hit = this.sweepHit(e.kick.boxes, mv.prev.get(id) || cur, cur, opp); mv.prev.set(id, cur.map((v) => v.clone()));
          if (hit && !opp.invulnerable()) { mv.hit.add(id); this.m.hit(this, opp, e, hit); }
          break;
        }
      }
    }
  }
  sweepHit(boxes, prev, cur, opp) {
    const H = opp.hurt();
    for (let i = 0; i < boxes.length; i++) for (const h of H) { const R = boxes[i].r + h.r; if (segSeg(prev[i], cur[i], h.p, h.q, _c) <= R * R) return _c.clone(); }
    return null;
  }
  areaHit(e, opp) {
    const dx = (opp.x - this.x) * this.face, r = opp.body.r, dz = this.dz(opp);
    if (opp.y > (e.h ?? 0.7)) return false;
    if (e.ring) { const d = Math.hypot(dx, dz); return d <= Math.max(Math.abs(e.x0), Math.abs(e.x1)) + r && d >= (e.r0 ?? 0) - r; }
    return dz <= (e.w ?? 0.9) + r && dx >= Math.min(e.x0, e.x1) - r && dx <= Math.max(e.x0, e.x1) + r;
  }
  /** marca celestial (Tigre): prazo próprio de 8 s; com 3 ativas, a mais antiga dá lugar à nova */
  addMark() {
    if (this.ch !== 'tigre') return;
    if (this.marks.length >= MARKS.max) this.marks.shift();
    this.marks.push(this.m.tick + MARKS.ttl);
    this.m.emit('marca', this, this.marks.length); this.m.sound('sino', this, { vol: 0.7 });
    this.m.fx?.stars?.(this.owner, this.marks.length);
  }
  grab(opp) { if (opp.st === 'held' || opp.invulnerable()) return; this.holding = opp; opp.holder = this; opp.set('held'); opp.mv = null; opp.play('hitHeavy', { fade: 2, from: 6 }); this.m.sound('agarrar', this); }
  recoil(n) { this.mv = null; this.set('recoil', { stun: n }); this.play('blockHit', { fade: 2 }); }

  // ------------------------------------------------------------------ reações
  knockdown(fromAir = false) {
    this.mv = null; this.holder = null; this.set('knockdown'); this.jug = 0; this.vx = 0;
    this.play('knockdown', { fade: 3, from: fromAir ? 10 : 0 });
    if (fromAir) { this.m.sound('pouso', this); this.m.fx?.dust(this.owner, this.owner.at(-0.4), 12, { ring: true, power: 0.7 }); }
  }
  downStep() {
    const K = this.cur?.name === 'knockdown' ? this.cur.T : 30;
    if (this.t === K - 4 && !this.downDust) { this.downDust = true; this.m.fx?.dust(this.owner, this.owner.at(-0.4), 10, { ring: true, power: 0.6 }); this.m.sound('pouso', this, { vol: 0.7 }); }
    if (this.t === K + 22) { this.play('getUp', { fade: 3 }); this.downDust = false; }
    if (this.t >= K + 22 + 30) { this.invul = 10; this.toNeutral(); }
  }
  /** recebe um golpe (já validado pela guarda na partida) */
  react(e, from) {
    const stun = (STUN[e.react] || 18) + (e.hs || 0);
    this.push = from.face * (e.push ?? 0.4) * 7;
    if (this.holder) { if (e.react === 'queda' || e.react === 'lancar') { this.holder.holding = null; this.holder = null; } else { this.play('hitHeavy', { fade: 1, from: 4 }); return; } }
    if (this.air || e.react === 'lancar') {
      this.mv = null; this.set('launched'); this.vy = Math.max(e.launch || 4.5, this.air ? 3.5 : 0); this.vx = from.face * 1.6; this.y = Math.max(this.y, 0.05);
      this.play('launched', { fade: 1 }); return;
    }
    if (e.react === 'queda') { this.knockdown(); this.push = from.face * 3; return; }
    this.mv = null; this.set('hit', { stun }); this.play(e.react === 'pesado' ? 'hitHeavy' : 'hitLight', { fade: 1 });
  }

  // ------------------------------------------------------------------ transformação, despertar e fatal
  tryForm() {
    const f = this.res.furia;
    let to = null;
    if (this.form === 'humano' && f >= FORM_RULES.fera.minFuria) to = 'fera';
    else if (this.form === 'humano' && f >= FORM_RULES.hibrido.minFuria) to = 'hibrido';
    else if (this.form === 'hibrido' && f >= FORM_RULES.fera.minFuria) to = 'fera';
    if (!to) { this.m.emit('nega', this, 'forma'); return false; }
    this.res.furia -= FORM_RULES[to].cost; this.startTransform(to); return true;
  }
  startTransform(to) {
    this.mv = null; this.trTo = to; this.set('transform'); this.play('T_out', { fade: 3 });
    if (this.m.fx) { this.track = new FxTrack(this.m.fx, this.owner, animCues(this.ch, this.form, 'T_out', null, { ticks: 19 }), { sound: (n, o, op) => this.m.sound(n, this, op) }); this.mv = null; }
    this.m.emit('forma', this, to);
  }
  transformStep() {
    if (this.track) this.track.advance(this.t);
    if (this.t === 19) {
      const to = this.trTo; this.setForm(to); this.formT = to === 'humano' ? 0 : FORM_RULES[to].dur; this.place();
      this.play('T_in', { fade: 0 });
      if (this.m.fx) this.track = new FxTrack(this.m.fx, this.owner, animCues(this.ch, to, 'T_in', null, { ticks: 20 }), { sound: (n, o, op) => this.m.sound(n, this, op) });
      this.trT0 = this.t;
    }
    if (this.t > 19 && this.track) this.track.advance(this.t - 19);
    if (this.t >= 39) { this.track = null; this.toNeutral(); }
  }
  tryAwaken() {
    if (this.awake || this.res.poder < AWAKEN.cost) { this.m.emit('nega', this, 'despertar'); return false; }
    this.res.poder -= AWAKEN.cost; this.awakeT = AWAKEN.dur; this.mv = null; this.set('awaken'); this.play('awaken', { fade: 3 });
    if (this.m.fx) { const tr = new FxTrack(this.m.fx, this.owner, animCues(this.ch, this.form, 'awaken', null, { ticks: 39 }), { sound: (n, o, op) => this.m.sound(n, this, op) }); this.awTrack = tr; }
    this.m.emit('despertar', this);
    return true;
  }
  startFatal(opp) {
    if (!canFatal({ targetLifePct: opp.hp, furia: this.res.furia, used: this.fatalUsed })) { this.m.emit('nega', this, 'fatal'); return false; }
    this.mv = null; this.set('fatalEntry'); this.fatalHit = false;
    const stay = GUIDE_CHARS[this.ch].fatalStay, pre = this.quad ? 'fatalEntry' : stay ? 'fatal' : 'fatalPre';
    this.play(pre, { fade: 3 });
    if (this.m.fx) this.track = new FxTrack(this.m.fx, this.owner, animCues(this.ch, this.form, pre, null, { preview: false, ticks: 38 }).filter((c) => c.t < 30), { sound: (n, o, op) => this.m.sound(n, this, op) });
    return true;
  }
  fatalEntryStep(opp) {
    this.track?.advance(this.t);
    const E = GUIDE_CHARS[this.ch].fatal.entry[this.form], hitT = this.quad ? 17 : 13;
    if (this.t === hitT && !opp.invulnerable() && !opp.air && Math.abs(opp.x - this.x) <= E.range + opp.body.r && this.dz(opp) <= 0.7 + opp.body.r && (opp.x - this.x) * this.face > 0) {
      this.fatalHit = true; this.fatalUsed = true; this.res.furia = Math.max(0, this.res.furia - FATAL.furia);
      this.m.startFatal(this, opp);
    }
    if (this.t >= (this.quad ? 38 : 30) + (this.fatalHit ? 0 : FATAL.missRecovery)) this.toNeutral();
  }
  fatalStep(opp) {
    const F = this.fatalSeq; F.t++;
    if (F.biped && !F.stay && F.t === 120) { // forma completa entra no tick 120 (o Tigre mantém a forma)
      this.m.fx?.transform(this.owner, 'burst'); this.setForm('fera'); this.place(); this.play('fatal', { fade: 0, from: 120 });
      if (this.m.fx) { this.track = new FxTrack(this.m.fx, this.owner, animCues(this.ch, 'fera', 'fatal', null, { preview: true }), { sound: (n, o, op) => this.m.sound(n, this, op) }); this.track.advance(119.9, { fire: false }); }
    }
    this.track?.advance(F.t);
    this.m.fatalBeat(this, opp, F.t);
    if (F.t >= F.T) this.m.endFatal(this, opp);
  }
}

/** partida: dois lutadores, rounds, hitstop, eventos para HUD, som e efeitos */
export class Match {
  constructor({ scene = null, fx = null, sfx = null, p1, p2, mode = 'ia', training = false, pool = null, free = false } = {}) {
    this.scene = scene; this.fx = fx; this.sfx = sfx; this.mode = mode; this.training = training; this.pool = pool;
    this.free = free; this.fr = { ox: 0, oz: 0, ux: 1, uz: 0 }; // linha da luta no mundo: x do lutador → o + x·u (+ z·n na arena livre)
    this.tick = 0; this.hitstop = 0; this.listeners = []; this.round = 1; this.wins = [0, 0]; this.state = 'intro'; this.stateT = 0; this.timer = ARENA.round * HZ; this.slow = 0;
    this.f = [new Fighter(this, { ...p1, side: 0 }), new Fighter(this, { ...p2, side: 1 })];
    for (const f of this.f) f.setForm('humano', true);
    this.resetRound();
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, who, data) { for (const l of this.listeners) l(type, who, data); }
  sound(name, who, op = {}) { if (!this.sfx) return; const pan = who && !this.free ? Math.max(-0.8, Math.min(0.8, (who.x - (this.camX || 0)) / 7)) : 0; this.sfx.play(name, { pan, ...op }); }
  /** coordenadas da linha (x ao longo, z de lado) → mundo */
  toWorld(x, z = 0, out = { x: 0, z: 0 }) { const F = this.fr; out.x = F.ox + x * F.ux - z * F.uz; out.z = F.oz + x * F.uz + z * F.ux; return out; }
  yawOf(face) { const F = this.fr; return Math.atan2(face * F.ux, face * F.uz); }
  /** arena livre: passos laterais, linha da luta girando em torno de quem está parado, limites da plataforma */
  freeStep() {
    const [a, b] = this.f, F = this.fr;
    for (const f of this.f) f.vis += (f.visT - f.vis) * 0.18;
    const frozen = this.fatal || this.f.some((f) => f.st === 'move' || f.st === 'dash' || f.st === 'held' || f.st === 'fatalEntry' || f.holding);
    const W = this.f.map((f) => this.toWorld(f.x, f.z));
    for (const f of this.f) { // passo lateral: gira em volta do adversário mantendo a distância
      if (!f.latV) continue;
      const me = W[f.side], o = W[1 - f.side], R = Math.max(0.6, Math.hypot(me.x - o.x, me.z - o.z));
      const nx = -F.uz * f.face, nz = F.ux * f.face, s = f.latV / HZ; // direita do lutador
      let px = me.x + nx * s - o.x, pz = me.z + nz * s - o.z; const L = Math.hypot(px, pz) || 1;
      me.x = o.x + (px / L) * R; me.z = o.z + (pz / L) * R;
    }
    for (const w of W) { w.x = Math.max(-ARENA.box.x, Math.min(ARENA.box.x, w.x)); w.z = Math.max(-ARENA.box.z, Math.min(ARENA.box.z, w.z)); }
    if (!frozen) { // a linha passa pelos dois; mantém o sentido para não inverter de repente
      let ux = W[1].x - W[0].x, uz = W[1].z - W[0].z; const L = Math.hypot(ux, uz);
      if (L > 1e-3) { ux /= L; uz /= L; if (ux * F.ux + uz * F.uz < 0) { ux = -ux; uz = -uz; } F.ux = ux; F.uz = uz; }
      const t = W[0].x * F.ux + W[0].z * F.uz; F.ox = W[0].x - t * F.ux; F.oz = W[0].z - t * F.uz;
    }
    for (const f of this.f) { // volta às coordenadas da linha; âncoras do golpe/dash acompanham
      const w = W[f.side], dx = w.x - F.ox, dz = w.z - F.oz, nx = dx * F.ux + dz * F.uz, nz = -dx * F.uz + dz * F.ux, D = nx - f.x;
      f.x = nx; f.z = frozen ? nz : 0;
      if (Math.abs(D) > 1e-6) { if (f.mv) { f.mv.x0 += D; if (f.mv.stopX != null) f.mv.stopX += D; } if (f.dash) f.dash.x0 += D; }
    }
    if (!frozen) for (const f of this.f) if (f.st === 'neutral' || f.st === 'land') f.face = f.x <= f.opp.x ? 1 : -1;
  }
  /** prepara as animações de todas as formas (chamado em partes pela tela de carregamento) */
  *warm() {
    for (const f of this.f) for (const form of ['humano', 'hibrido', 'fera']) {
      const F = f.F(form);
      for (const g of F.lib.groups) for (const it of g.items) { if (it.seq) continue; F.lib.get(it.anim, it); yield; }
      if (F.quad || GUIDE_CHARS[f.ch].fatalStay) { F.lib.get('fatal'); yield; } else { F.lib.get('fatalPre'); yield; }
    }
  }
  resetRound() {
    for (const f of this.f) {
      if (f.form !== 'humano') f.setForm('humano', true);
      f.reset(); f.setForm('humano', true);
      if (this.training) { f.res.furia = 100; f.res.poder = 100; }
      f.play('idle', { loop: true, fade: 0 }); f.place();
    }
    this.fr.ox = this.fr.oz = this.fr.uz = 0; this.fr.ux = 1; for (const f of this.f) f.place();
    this.fx?.clear(null, true); this.timer = ARENA.round * HZ; this.hitstop = 0; this.fatal = null; this.slow = 0;
    this.state = 'intro'; this.stateT = 0; this.emit('round', null, this.round);
  }
  /** um tick de 60 Hz */
  step() {
    this.tick++; this.stateT++;
    const [a, b] = this.f;
    for (const f of this.f) f.pad.tick();
    if (this.state === 'intro') { if (this.stateT === 70) this.emit('lute'); if (this.stateT >= 90) { this.state = 'fight'; this.stateT = 0; } this.idleStep(); return; }
    if (this.state === 'end') { this.idleStep(true); if (this.stateT >= 200) this.nextRound(); return; }
    if (this.hitstop > 0) { this.hitstop--; for (const f of this.f) { f.pose(); f.place(); } return; }
    if (this.state === 'fight' && !this.fatal && !this.training) { this.timer--; if (this.timer <= 0) return this.finishRound(a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1, 'tempo'); }
    for (const f of this.f) f.step();
    // agarrado acompanha quem segura
    for (const f of this.f) if (f.st === 'held' && f.holder) { const h = f.holder; f.x = h.x + h.face * (h.body.r + f.body.r + 0.15); f.z = h.z; f.y = h.y; f.face = -h.face; }
    this.separate();
    if (this.free) this.freeStep();
    for (const f of this.f) { f.pose(); f.place(); }
    if (!this.fatal) { a.events(b); b.events(a); }
    for (const f of this.f) { if (f.awTrack) { f.awTrack.advance(f.st === 'awaken' ? f.t : 99); if (f.st !== 'awaken') f.awTrack = null; } }
    if (this.training) for (const f of this.f) { if (f.st === 'neutral' && f.t > 90) f.hp = Math.min(100, f.hp + 0.5); f.res.vigor = Math.max(f.res.vigor, 40); }
    for (const f of this.f) f.dmgShown += (f.hp - f.dmgShown) * (f.dmgShown > f.hp && this.tick % 2 ? 0.06 : 0) + (f.dmgShown < f.hp ? f.hp - f.dmgShown : 0);
  }
  idleStep(end = false) { for (const f of this.f) { if (!end || f.st !== 'ko') { if (f.cur) f.cur.t++; } else if (f.cur) f.cur.t++; f.pose(); f.place(); } }
  /** empurra os corpos para não se atravessarem */
  separate() {
    const [a, b] = this.f; if (a.st === 'held' || b.st === 'held' || this.fatal) return;
    const minD = a.body.r + b.body.r, d = b.x - a.x;
    if (Math.abs(d) < minD && Math.abs(a.y - b.y) < 1.2 && a.dz(b) < minD) {
      const s = d === 0 ? (a.side ? -1 : 1) : Math.sign(d), over = minD - Math.abs(d);
      a.x -= (s * over) / 2; b.x += (s * over) / 2;
      if (!this.free) for (const f of this.f) if (Math.abs(f.x) > ARENA.wall) { const e = Math.abs(f.x) - ARENA.wall; f.x = Math.sign(f.x) * ARENA.wall; f.opp.x -= Math.sign(f.x) * e; }
    }
  }
  /** aplica um evento de contato: guarda, aparada, dano, reação, hitstop, recursos, efeitos e som */
  hit(A, T, e, point) {
    const m = A.mv?.m, special = m?.kind === 'especial', P = Math.min(1.9, 0.55 + e.dmg / 5);
    const front = (A.x - T.x) * T.face > 0;
    if (T.isGuarding() && front) {
      const lvl = e.level || 'medio', ok = lvl === 'medio' || (lvl === 'baixo' ? T.guardLow : !T.guardLow);
      if (ok) {
        if (this.tick - T.guardEdge <= DEFENSE.parryTicks && !special) { // aparada
          T.play('parry', { fade: 1 }); T.res.addFuria(this.tick, FURIA.parry); A.recoil(22); T.addMark();
          this.fx?.impact(T.owner, point, { power: 1, parry: true }); this.sound('parry', T); this.hitstop = 6; this.emit('aparada', T); return;
        }
        const chip = special ? e.dmg * DAMAGE.chipSpecial : 0;
        T.hp = Math.max(T.hp > 1 || (this.training && T.side === 1) ? 1 : 0, T.hp - chip); T.guardHp -= e.dmg * 7;
        if (T.guardHp <= 0) { T.guardHp = DEFENSE.guardHp * 0.5; T.mv = null; T.set('guardBreak'); T.play('guardBreak', { fade: 1 }); this.sound('quebraGuarda', T); this.fx?.impact(T.owner, point, { power: 1.4, block: true }); this.fx?.shake(0.3, 0.15); this.emit('quebra', T); }
        else { T.set('block', { stun: DEFENSE.blockstun + Math.round(e.dmg) }); T.play('blockHit', { fade: 1 }); T.push = A.face * (e.push ?? 0.4) * 5; this.sound('guarda', T); this.fx?.impact(T.owner, point, { power: 0.8, block: true }); }
        this.hitstop = Math.max(this.hitstop, Math.round((e.hs || 5) * 0.6)); return;
      }
    }
    // dano: físico por força/resistência, energético direto; despertar +10% em especial; ímpeto na investida
    let budget = e.dmg;
    if (m?.counter && A.ch === 'tigre' && A.marks.length && e.type === 'react') { // contragolpe confirmado consome as marcas: +5% cada
      const n = A.marks.length; budget *= 1 + MARKS.bonus * n; A.marks.length = 0; this.emit('marca', A, 0); this.emit('marcaUsa', A, n);
      this.sound('sinoDesce', A, { vol: 0.8 }); this.fx?.converge(A.owner, (out) => out.copy(point), 0.18, { r: 0.9, rate: 50 });
    }
    let d = effectiveDamage({ budget, split: e.split, force: indexOf(A.ch, A.form)[0], resist: indexOf(T.ch, T.form)[1], special, awake: A.awake, investida: !!m?.investida, impeto: A.mv?.impeto || 0 });
    if (special) { d = capSpecial(A.mv.dealt, d); A.mv.dealt += d; }
    if (T.air || T.st === 'launched') { T.jug += e.jug ?? 25; if (T.jug > DAMAGE.juggleMax) d *= 0.3; }
    if (this.training && T.side === 1) d = Math.min(d, Math.max(0, T.hp - 1)); // boneco do treino fica em 1
    T.hp = Math.max(0, T.hp - d);
    if (A.mv) A.mv.connected = true;
    if (A.ch === 'tigre' && m?.cut && A.mv && !A.mv.marked) { A.mv.marked = true; A.addMark(); } // especial cortante confirmado: uma marca por execução
    T.react(e, A);
    this.hitstop = Math.max(this.hitstop, e.hs || 5);
    A.combo = A.comboT > 0 ? A.combo + 1 : 1; A.comboT = 50;
    A.res.addFuria(this.tick, FURIA.hitDone); T.res.addFuria(this.tick, FURIA.hitTaken);
    A.res.addPoder(this.tick, special ? PODER.special : A.combo > 1 ? PODER.combo : 1, A.awake);
    const cutFx = A.ch === 'tigre' && (e.claw || m?.claw || e.blades); // metal celestial: o crescente carrega o contato; o clarão genérico fica pequeno
    if (this.fx) { this.fx.impact(A.owner, point, { power: cutFx ? P * 0.4 : P, dir: A.fwdW(0.15) }); if (e.dmg >= 4 || e.shake) this.fx.shake(e.shake || Math.min(0.45, e.dmg / 14), 0.14); }
    const box = e.boxes?.[0] || e.kick?.boxes?.[0];
    this.sound(e.type === 'beam' ? 'pulso' : e.type === 'wave' ? 'ondaHit' : e.blades ? 'corte' : box ? hitSound(A.ch, A.form, box, e.dmg, e.claw || m?.claw) : e.dmg >= 4 ? 'hitPesado' : 'hitLeve', T);
    if (cutFx) this.fx?.crescent?.(A.owner, point, { power: P, x: !!e.x });
    this.emit('acerto', A, { dmg: d, combo: A.combo });
    if (T.hp <= 0) this.ko(T, A);
  }
  ko(T, A) {
    T.mv = null; T.holder = null; if (T.holding) { T.holding.holder = null; T.holding = null; }
    T.set('ko'); T.play('ko', { fade: 2 }); this.sound('ko', T); this.slow = 50; this.fx?.shake(0.5, 0.25);
    this.finishRound(A.side, 'ko');
  }
  finishRound(winner, why) {
    if (this.state === 'end') return;
    this.state = 'end'; this.stateT = 0; if (winner >= 0) this.wins[winner]++;
    this.emit('fim', winner >= 0 ? this.f[winner] : null, why);
    for (const f of this.f) if (f.side === winner && f.st !== 'fatal') { f.mv = null; f.set('victory'); f.play('victory', { fade: 6 }); }
  }
  nextRound() {
    if (this.training) { this.wins = [0, 0]; this.resetRound(); return; }
    if (this.wins[0] >= ARENA.rounds || this.wins[1] >= ARENA.rounds) { this.state = 'over'; this.emit('partida', this.f[this.wins[0] > this.wins[1] ? 0 : 1]); return; }
    this.round++; this.resetRound();
  }
  // ------------------------------------------------------------------ golpe fatal (cena)
  startFatal(A, T) {
    T.mv = null; T.holder = null; T.set('fatalVictim'); T.play('hitHeavy', { fade: 1 });
    const G = GUIDE_CHARS[A.ch], ft = G.fatalTicks, biped = !A.quad, stay = !!G.fatalStay;
    const t0 = A.cur?.t ?? 0; // a cena continua do tick do golpe de entrada
    A.fatalSeq = { t: t0, T: ft, biped, stay };
    A.set('fatal');
    if (!biped) A.play('fatal', { fade: 0, from: t0 });
    const anim = biped && !stay ? 'fatalPre' : 'fatal';
    A.track = this.fx ? new FxTrack(this.fx, A.owner, animCues(A.ch, biped ? A.form : 'fera', anim, null, { preview: true }), { sound: (n, o, op) => this.sound(n, A, op) }) : null;
    A.track?.advance(t0 - 0.5, { fire: false });
    T.x = A.x + A.face * (A.body.r + T.body.r + 0.9); T.z = A.z; T.face = -A.face;
    this.fatal = { A, T }; this.emit('fatal', A);
    this.sound('grave', A, { vol: 0.8 });
  }
  fatalBeat(A, T, t) {
    const cav = A.ch === 'cavalo', tig = A.ch === 'tigre';
    const knock = cav ? 482 : tig ? 420 : 300, kof = cav ? 650 : tig ? 470 : 672;
    if (tig) { const i = GUIDE_CHARS.tigre.fatal.cuts.indexOf(t); if (i >= 0) { T.play(i === 6 ? 'hitHeavy' : 'hitLight', { fade: 1 }); T.cur && (T.cur.t = 0); } }
    if (t === knock) { T.knockdown(); T.set('fatalVictim'); T.cur && (T.cur.t = 0); }
    if (t === kof) { T.hp = 0; T.play('ko', { fade: 2 }); }
    if (T.cur?.name === 'knockdown' && T.cur.t > T.cur.T) T.cur.t = T.cur.T;
    T.cur && T.cur.t++;
  }
  endFatal(A, T) {
    this.fatal = null; T.hp = 0; T.set('ko'); if (T.cur?.name !== 'ko') T.play('ko', { fade: 2, from: 60 });
    A.toNeutral(); this.finishRound(A.side, 'fatal');
  }
  /** remove os modelos da cena (troca de partida) */
  dispose() { for (const f of this.f) for (const k in f.forms) f.forms[k].c.root.removeFromParent(); this.fx?.clear(null, true); this.listeners = []; }
  skipFatal() { const F = this.fatal; if (!F) return; F.A.fatalSeq.t = F.A.fatalSeq.T - 1; this.fx?.clear(null); }
}
