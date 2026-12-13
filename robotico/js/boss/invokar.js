// TITÃ INVOKAR — entidade de combate (guia 11). Simulação no passo fixo de 60 Hz; render interpolado.
// Locomoção quadrúpede procedural (sequência lateral ao andar, trote diagonal na investida, contato individual
// de cada pata com poeira/som/tremor no apoio real), coluna e cauda como contrapeso, cabeça acompanha o alvo.
// IA: distância, linha de visão, ângulo, temperatura, estabilidade, energia e histórico de ataques (nunca lê a
// entrada futura do jogador). Dez ataques da folha com quadros-chave a 60 FPS escalados pela fase, telegráficos
// no chão, rotas de fuga e identificadores de dano próprios. Três fases com transição sinalizada sem dano.
// Sistemas: temperatura (superaquecimento abre radiadores), estabilidade (desestabilização expõe o núcleo),
// energia por ataque. Pontos fracos: núcleo (fechado ×0,45 · exposto ×2), radiadores, cabeça; armadura nas patas
// e na cauda. Massa colossal: não é deslocado pelo Nexoris (light = false), empurra caixas e o jogador.
import * as THREE from 'three';
import { V3, Q, TAU, clamp, clamp01, lerp, damp, smooth, easeInCubic, angleDiff, moveTowards, moveTowardsAngle, rng, Spring, uid } from '../core/math.js';
import { buildInvokar, invokarMaterials, REST, FOOT, TAIL_N } from './invokar_model.js';
import { InvokarRig, LEGS, LEG_BONES, FOOT_REST } from './invokar_rig.js';
import { newHitId } from '../game/combat.js';

const _v = Array.from({ length: 20 }, () => new V3());
const UPV = new V3(0, 1, 0);
export const ARENA = { c: new V3(0, 0, -2), r: 27, plaza: 43 };
const GROUND = 0.01;
const SIDE = { FL: 1, FR: -1, HL: 1, HR: -1 };
const SEQ = ['HL', 'FL', 'HR', 'FR'];
const DIAG = [['FL', 'HR'], ['FR', 'HL']];
const C_DANGER = 0xff3a14, C_WAVE = 0xffa020, C_SAFE = 0x3ad8ff, C_ENERGY = 0xff2a10;

export const PHASES = [
  null,
  { label: 'FASE 1 · CONTENÇÃO', rate: 1, regen: 6, eMax: 60, cool: 3.2, gap: 1.25, armor: 0.9, dm: 1 },
  { label: 'FASE 2 · SOBRECARGA', rate: 1.12, regen: 7, eMax: 100, cool: 2.7, gap: 0.95, armor: 1, dm: 1.08 },
  { label: 'FASE 3 · LIBERAÇÃO TOTAL', rate: 1.25, regen: 9, eMax: 100, cool: 2.3, gap: 0.78, armor: 1.05, dm: 1.15 },
];
// custo de energia, calor gerado, recarga (s), alcance (m, da raiz), linha de visão, arco frontal (rad)
export const ATTACKS = {
  charge: { name: 'Investida demolidora', phase: 1, cost: 10, heat: 9, cd: 8, range: [13, 42], los: true, front: 0.5, w: 1.0 },
  claw: { name: 'Golpe de garras', phase: 1, cost: 0, heat: 3, cd: 2.4, range: [0, 10.5], front: 0.85, w: 1.5 },
  slam: { name: 'Martelada sísmica', phase: 1, cost: 8, heat: 7, cd: 6.5, range: [0, 15], front: 0.6, w: 1.1 },
  waves: { name: 'Ondas de impacto', phase: 1, cost: 25, heat: 15, cd: 12, range: [0, 26], w: 0.8 },
  roar: { name: 'Rugido de dominância', phase: 1, cost: 15, heat: 4, cd: 24, range: [0, 45], w: 0.35 },
  beam: { name: 'Raio do núcleo', phase: 2, cost: 45, heat: 32, cd: 14, range: [9, 48], los: true, front: 0.9, w: 1.1 },
  missiles: { name: 'Chuva de mísseis', phase: 2, cost: 35, heat: 12, cd: 12, range: [8, 55], w: 1.0 },
  suppress: { name: 'Área de supressão', phase: 2, cost: 30, heat: 18, cd: 15, range: [0, 17], w: 0.9 },
  pillars: { name: 'Pilares de energia', phase: 3, cost: 40, heat: 20, cd: 13, range: [0, 48], w: 1.0 },
  nova: { name: 'Explosão do núcleo', phase: 3, cost: 60, heat: 40, cd: 26, range: [0, 13], w: 0.75 },
  leap: { name: 'Salto', phase: 1, cost: 0, heat: 5, cd: 9, range: [24, 60], move: true, w: 0 },
};
export const ATTACK_IDS = Object.keys(ATTACKS).filter((k) => !ATTACKS[k].move);

// canais de pose com molas de 2ª ordem (Hz, amortecimento): peso mecânico com leve sobressinal
const CH = {
  h: [1.9, 0.72], pitch: [1.8, 0.75], roll: [1.8, 0.75], shiftZ: [1.6, 0.8], rear: [1.6, 0.78], flex: [2.2, 0.7], bend: [1.7, 0.78], twist: [1.8, 0.75],
  neckYaw: [1.4, 0.82], neckPitch: [1.6, 0.78], raise: [1.9, 0.74], headPitch: [2.2, 0.72], jaw: [4.5, 0.6], claws: [4, 0.7],
  plates: [1.3, 1], radiators: [1.0, 1], hatches: [1.4, 1], petals: [1.2, 1],
};
// ponta da garra central (para hitbox e arco luminoso), no referencial de repouso do osso da pata
const TIP = {};
for (const [n, s] of [['L', 1], ['R', -1]]) { const F = FOOT['F' + n]; TIP['F' + n] = new V3(F.x - s * 0.02, 0.25, F.z + 1.55).sub(REST['paw_' + n]); }

const WALL_VS = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const WALL_FS = 'uniform vec3 uC; uniform float uA; varying vec2 vU; void main(){ float a = pow(1.0 - vU.y, 1.6) * uA; gl_FragColor = vec4(uC * 2.2 * a, a); }';
const PILLAR_FS = 'uniform vec3 uC; uniform float uA; uniform float uT; varying vec2 vU; void main(){ float band = 0.65 + 0.35 * sin(vU.y * 40.0 - uT * 18.0); float a = (0.35 + 0.65 * pow(1.0 - vU.y, 1.2)) * band * uA; gl_FragColor = vec4(uC * 2.4 * a, a); }';

export class Invokar {
  constructor(scene, world, pos, yaw = 0, o = {}) {
    this.scene = scene; this.world = world;
    this.uid = uid('invokar'); this.team = 'enemy'; this.alive = true; this.isBoss = true; this.light = false;
    this.name = 'TITÃ INVOKAR'; this.maxHp = o.hp ?? 9000; this.hp = this.maxHp; this.radius = 5.5; this.barOffset = 8.5;
    this.phaseMarks = [0.35, 0.7]; this.events = []; this.remove = false;
    this.pos = pos.clone(); this.pos.y = GROUND; this.prevPos = this.pos.clone();
    this.yaw = yaw; this.prevYaw = yaw; this.yawRate = 0; this.vel = new V3(); this.lift = 0; this.prevLift = 0;
    this.want = { vel: new V3(), yaw, turn: 0, acc: 4 }; this.drive = false; this.hitEdge = false;
    this.t = 0; this.r = rng(o.seed ?? 11);
    // modelo + rig
    this.B = buildInvokar(invokarMaterials()); this.A = this.B.A; this.M = this.B.M;
    this.rig = new InvokarRig(this.B); this.P = this.rig.pose;
    scene.add(this.B.root);
    this.sp = {}; for (const k in CH) this.sp[k] = new Spring(0, CH[k][0], CH[k][1]);
    this.T = {}; this.fast = {};
    this.legs = {}; this.ov = {}; this.feetPrev = {}; this.feetCur = {};
    for (const k of LEGS) {
      const p = this._l2w(FOOT_REST[k].x, GROUND, FOOT_REST[k].z, new V3());
      this.legs[k] = { planted: p.clone(), foot: p.clone(), swing: null };
      this.ov[k] = { w: 0, p: new V3() }; this.feetPrev[k] = p.clone();
    }
    this.seq = 0; this.gaitPh = 0;
    this.tailY = new Float32Array(TAIL_N); this.tailX = new Float32Array(TAIL_N); this.tailLift = 0;
    // sistemas
    this.phase = 1; this.temp = 25; this.energy = 40; this.poiseMax = 420; this.poise = 420; this.poiseT = 9;
    this.slow = 0; this.slowT = 0; this.rage = 0; this.shockGate = 0;
    this.state = o.skipIntro ? 'idle' : 'intro'; this.st = 0; this.atk = null; this.queue = null; this.gap = 1.5; this.cds = {}; this.hist = [];
    this.pendingPhase = 0; this.pendingStagger = false; this.defeatedT = 0; this.transitioning = false;
    // finalização especial (cap. 22): evento de vulnerabilidade final, reserva, pata atingida e alavanca da pétala
    this.finisherKind = 'titan'; this.finisherBy = null; this.pendingFinal = false; this.finalDone = false; this.finLeg = 'L';
    this.leverK = 0; this.finKill = false; this.legLift = 0;
    this.log = []; this.weakHits = 0; this.dealt = 0;
    this.eyes = o.skipIntro ? 1 : 0; this.coreK = o.skipIntro ? 1 : 0; this.charge = 0; this.emitK = 0; this.glowK = 1;
    // perigos e efeitos
    this.fx = null; this.teles = []; this.waves = []; this.missiles = []; this.pillars = [];
    this.beam = null; this.beamOn = false; this.beamA = new V3(); this.beamB = new V3(); this.trailOn = { FL: false, FR: false };
    // combate: esferas de dano dinâmicas (ordem: pontos fracos primeiro)
    const b = this.B.bones, Hs = (part, obj, off, r, kind) => ({ c: new V3(), r, part, mul: 1, obj, off: new V3(...off), kind });
    const half = (a, c) => REST[c].clone().sub(REST[a]).multiplyScalar(0.5).toArray();
    this.hurt = [
      Hs('nucleo', b.core, [0, 0, -0.15], 0.95, 'core'),
      Hs('cabeca', b.head, [0, 0.15, 1.05], 1.15, 'head'),
      ...this.A.radiators.map((g) => Hs('radiador', g, [g.userData.s * 0.12, 0, 0], 0.85, 'rad')),
      Hs('pescoco', b.neck2, [0, 0, 0], 0.95, 'body'),
      Hs('torax', b.chest, [0, 0.45, -0.1], 2.0, 'body'),
      Hs('dorso', b.spine2, [0, 0.3, 0], 1.75, 'body'),
      Hs('dorso', b.spine1, [0, 0.3, 0], 1.7, 'body'),
      Hs('quadril', b.hips, [0, 0.3, -0.4], 1.85, 'body'),
    ];
    for (const n of ['L', 'R']) {
      this.hurt.push(Hs('pata_d', b['upper_' + n], half('upper_' + n, 'fore_' + n), 1.05, 'leg'), Hs('pata_d', b['fore_' + n], half('fore_' + n, 'paw_' + n), 0.85, 'leg'), Hs('pata_d', b['paw_' + n], [0, -0.5, 0.3], 0.85, 'leg'));
      this.hurt.push(Hs('pata_t', b['thigh_' + n], half('thigh_' + n, 'shin_' + n), 1.15, 'leg'), Hs('pata_t', b['shin_' + n], half('shin_' + n, 'meta_' + n), 0.85, 'leg'), Hs('pata_t', b['meta_' + n], [0, -0.6, 0.35], 0.75, 'leg'));
    }
    for (const [i, r] of [[2, 0.62], [5, 0.52], [8, 0.42]]) this.hurt.push(Hs('cauda', b['tail' + i], [0, 0, -0.4], r, 'tail'));
    this.center = new V3(); this.lockPoint = new V3(); this.feet = this.pos;
    // colisores cinemáticos (tronco + 4 patas): bloqueiam o jogador e empurram caixas; ignorados por tiros
    const co = { kinematic: true, tag: 'boss', material: 'metal', climbable: false };
    this.cols = { body: world.addBox(this.pos.clone().setY(4.4), new V3(1.95, 1.15, 3.7), co), legs: LEGS.map(() => world.addCyl(this.pos.clone().setY(1.6), 0.8, 3.2, co)) };
    this.tgt = { pos: new V3(), center: new V3(), vel: new V3(), dist: 99, ang: 0, yaw: 0, los: false, alive: false, air: false, down: false };
    this._pose(1 / 60, true);
    for (const k of LEGS) { this.feetPrev[k].copy(this.P.feet[k]); this.feetCur[k] = this.P.feet[k].clone(); }
    if (this.state === 'intro') { this.sp.h.reset(-1.2); this.sp.neckPitch.reset(0.6); this.sp.headPitch.reset(0.2); }
  }

  // ---------- utilidades ----------
  get rate() { return PHASES[this.phase].rate * (1 + (this.rage > 0 ? 0.08 : 0)) * (1 - this.slow * 0.3); }
  get dm() { return PHASES[this.phase].dm; }
  get phaseLabel() {
    const L = PHASES[this.phase].label;
    if (this.state === 'dead') return 'DESTRUÍDO';
    if (this.state === 'stagger') return L + ' · DESESTABILIZADO';
    if (this.state === 'final') return L + ' · NÚCLEO VULNERÁVEL';
    if (this.state === 'held') return L + ' · PROTOCOLO COLOSSAL';
    if (this.state === 'vent') return L + ' · SUPERAQUECIDO';
    return L;
  }
  _l2w(x, y, z, out) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return out.set(this.pos.x + x * c + z * s, y, this.pos.z - x * s + z * c); }
  _w2l(p, out) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), X = p.x - this.pos.x, Z = p.z - this.pos.z; return out.set(X * c - Z * s, p.y, X * s + Z * c); }
  _fwd(out) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  _corePos(out) { return this.A.coreSphere.getWorldPosition(out); }
  _hit(dmg, stab, kind, hitId, dir, extra) { return { damage: dmg * this.dm, stab, kind, hitId, dir: dir.clone().normalize(), team: this.team, owner: this, ...extra }; }
  _shake(k, pos) { if (this.fx) this.fx.shake(k, pos || this.center); }
  _warn(id, text, kind = '', dur = 2) { if (this.fx) this.fx.warn(id, text, kind, dur); }
  _tele(o, dur, hold = 0) {
    if (!this.fx) return null;
    const h = this.fx.vfx.telegraph({ ...o, dur }); const e = { h, t: 0, dur, hold, follow: o.follow || null };
    this.teles.push(e); return e;
  }
  _killTele(e) { if (e && e.h.alive) e.h.kill(); }
  _ov(k, p, w = 1) { this.ov[k].p.copy(p); this.ov[k].w = w; if (this.legs[k].swing) this.legs[k].swing = null; }
  _ovLocal(k, l, w = 1) { this._ov(k, this._l2w(l.x, l.y, l.z, _v[19]), w); }
  _release(k) {
    const o = this.ov[k]; if (o.w <= 0) return;
    const L = this.legs[k]; L.planted.copy(o.p).lerp(L.foot, 1 - o.w); L.planted.y = GROUND; L.foot.copy(L.planted); L.swing = null; o.w = 0;
  }
  _turnTo(yaw, rate) { this.want.yaw = yaw; this.want.turn = rate; }

  // ---------- interface de combate ----------
  receiveHit(hit) {
    if (!this.alive) return null;
    if (this.state === 'intro') return { damage: 0, blocked: true, weak: 1 };
    const mul = hit.weakMul || 1;
    const kind = this.hurt.find((h) => h.part === hit.part)?.kind || 'body';
    const fin = hit.finisher && this.finisherBy && this.finisherBy === hit.owner ? hit.finisher : null;
    let dmg = hit.damage * mul;
    if (this.state === 'transition') dmg *= 0.15;
    // calor: golpes do Ignis aquecem a blindagem
    const oc = hit.owner && hit.owner.coreCtl;
    if (oc && oc.id === 'ignis') this.temp += dmg * (oc.active > 0 ? 0.035 : 0.012);
    // limiar de fase: o dano não atravessa uma fase de uma vez
    const thr = this.phase === 1 ? 0.7 : this.phase === 2 ? 0.35 : 0;
    let hp = this.hp - dmg;
    if (thr > 0 && hp <= thr * this.maxHp) { hp = thr * this.maxHp; if (!this.pendingPhase && this.state !== 'transition') this.pendingPhase = this.phase + 1; }
    // reservado pela finalização: só o commit destrói (HP mínimo 1); o commit derruba a potência de uma vez
    if (this.finisherBy) hp = fin && fin.commit ? 0 : Math.max(Math.min(this.hp, 1), hp);
    const applied = this.hp - Math.max(0, hp);
    this.hp = Math.max(0, hp); this.dealt += applied;
    if (fin) this._finReact(fin);
    // evento de vulnerabilidade final: fase 3 com integridade crítica (uma vez; depois só ao desestabilizar)
    if (this.phase === 3 && this.hp > 0 && this.hp <= this.maxHp * 0.12 && !this.finalDone && !this.finisherBy) this.pendingFinal = true;
    // estabilidade
    const stabMul = { core: 1.5, head: 1.3, leg: 1.4, rad: 1.0, body: 0.8, tail: 0.5 }[kind] ?? 1;
    this.stabilityDamage((hit.stab || 0) * stabMul, hit.kind);
    if (mul > 1.2) this.weakHits++;
    if (this.hp <= 0 && this.phase === 3) { if (fin) this.finKill = true; this._die(); }
    return { damage: applied, blocked: false, weak: mul };
  }
  // defesa perfeita do jogador (cap. 19): só o golpe de garras tem recuperação real perto do alvo (quadros 35–55);
  // investida e pisão podem ser aparados (mitigados), mas não abrem contra-ataque
  counterWindow(hit) {
    const a = this.atk; if (!a || a.id !== 'claw' || hit.atkRef !== a) return null;
    return { t: (55 - Math.max(a.f, 35)) / 60 / this.rate, ref: a };
  }
  counterOpen(tok) { return this.alive && ((this.atk === tok.ref && this.atk.f < 55) || this.state === 'stagger'); }
  onParried(by, hit) { if (hit.parry === 'melee') this.stabilityDamage(30, 'aparo'); }
  stabilityDamage(amount, src) {
    if (!this.alive || this.state === 'stagger' || this.state === 'intro' || this.state === 'transition' || this.state === 'final' || this.state === 'held') return;
    this.poise -= amount; this.poiseT = 0;
    if (this.poise <= 0) { this.poise = 0; this.pendingStagger = true; }
    void src;
  }
  applySlow(k, t) {
    this.slow = Math.max(this.slow, k * 0.5); this.slowT = Math.max(this.slowT, t * 0.6);
    // choque térmico: resfriamento brusco com radiadores abertos desestabiliza
    if ((this.state === 'vent' || this.temp > 80) && this.shockGate <= 0) { this.shockGate = 1.5; this.stabilityDamage(90, 'choque'); this.temp -= 15; this._warn('shock', 'CHOQUE TÉRMICO', 'ok', 1.4); }
  }
  _die() {
    this.alive = false; this.state = 'dead'; this.st = 0; this.defeatedT = 0;
    if (this.atk) this._endAttack(true);
    this.beamOn = false; if (this.fx) this.fx.audio.beamLoop(false);
    for (const e of this.teles) this._killTele(e);
    this.events.push({ type: 'bossDefeated', pos: this.center.clone() });
    this._warn('boss', 'TITÃ INVOKAR NEUTRALIZADO', 'ok', 4);
  }
  // depuração/testes
  forceAttack(id) { if (!this.alive || !ATTACKS[id]) return false; if (this.atk) this._endAttack(true); this.state = 'idle'; this._start(id, true); return true; }
  teleport(p, yaw = this.yaw) {
    this.pos.copy(p).setY(GROUND); this.prevPos.copy(this.pos); this.yaw = this.prevYaw = yaw; this.vel.set(0, 0, 0); this.lift = 0;
    for (const k of LEGS) { const L = this.legs[k]; this._l2w(FOOT_REST[k].x, GROUND, FOOT_REST[k].z, L.planted); L.foot.copy(L.planted); L.swing = null; this.ov[k].w = 0; }
  }
  setPhase(n) { this.phase = clamp(n, 1, 3); this.hp = Math.min(this.hp, [0, 1, 0.7, 0.35][this.phase] * this.maxHp); }

  // ---------- passo fixo ----------
  tick(dt, ctx) {
    this.ctx = ctx; this.fx = ctx.fx || this.fx;
    this.t += dt; this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.prevLift = this.lift;
    for (const k of LEGS) this.feetPrev[k].copy(this.feetCur[k]);
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    this.shockGate -= dt; if (this.rage > 0) this.rage -= dt;
    for (const k in this.cds) this.cds[k] -= dt;
    this._sense(ctx.player);
    // alvos de pose padrão (estado de fase)
    const T = this.T, ph = this.phase;
    for (const k in CH) T[k] = 0;
    T.radiators = ph >= 2 ? 0.45 : 0; T.plates = ph >= 2 ? 0.12 : 0; T.petals = ph >= 3 ? 0.8 : 0;
    this.fast = {}; this.tailLift = 0; this.charge = Math.max(0, this.charge - dt * 2); this.emitK = Math.max(0, this.emitK - dt * 2);
    this.want.vel.set(0, 0, 0); this.want.turn = 0; this.want.acc = 4; this.drive = false;
    if (this.state !== 'dead') {
      // energia, calor e estabilidade
      const P0 = PHASES[ph];
      this.energy = Math.min(P0.eMax, this.energy + P0.regen * dt);
      this.temp = Math.max(15, this.temp - P0.cool * dt * (this.state === 'vent' ? 0 : 1));
      this.poiseT += dt; if (this.poiseT > 2.5 && this.state !== 'stagger') this.poise = Math.min(this.poiseMax, this.poise + 30 * dt);
      // transições pendentes (fora de estados de controle)
      if (this.pendingFinal && this.state !== 'transition' && this.state !== 'intro' && this.state !== 'held' && this.state !== 'final' && !this.pendingPhase) { this.pendingFinal = false; this.finalDone = true; this.pendingStagger = false; if (this.atk) this._endAttack(true); this.state = 'final'; this.st = 0; this._onFinal(); }
      else if (this.pendingPhase && this.state !== 'transition' && this.state !== 'intro' && this.state !== 'held') { if (this.atk) this._endAttack(true); this.phase = this.pendingPhase; this.pendingPhase = 0; this.state = 'transition'; this.st = 0; this._onPhase(); }
      else if (this.pendingStagger && (this.state === 'idle' || this.state === 'attack' || this.state === 'vent')) { this.pendingStagger = false; if (this.atk) this._endAttack(true); this.state = 'stagger'; this.st = 0; this._onStagger(); }
    }
    switch (this.state) {
      case 'intro': this._intro(dt); break;
      case 'transition': this._transition(dt); break;
      case 'stagger': this._stagger(dt); break;
      case 'final': this._final(dt); break;
      case 'held': this._held(dt); break;
      case 'vent': this._vent(dt); break;
      case 'attack': this._attackTick(dt); break;
      case 'dead': this._dead(dt); break;
      default: this._idle(dt); break;
    }
    this._locomote(dt);
    if (this.state !== 'dead') this._lookAt(dt);
    this._tail(dt);
    this._pose(dt);
    this._hazards(dt);
  }

  _sense(player) {
    const T = this.tgt;
    T.alive = !!(player && player.alive && !player.dead);
    if (!player) return;
    T.pos.copy(player.S.pos); T.center.copy(player.center); T.vel.copy(player.S.vel); T.vel.y = 0;
    const dx = T.pos.x - this.pos.x, dz = T.pos.z - this.pos.z;
    T.dist = Math.hypot(dx, dz); T.yaw = Math.atan2(dx, dz); T.ang = angleDiff(this.yaw, T.yaw);
    T.air = !player.S.grounded; T.down = player.S.mode === 'ragdoll' || player.S.mode === 'recover';
    // linha de visão a partir da cabeça (colunas bloqueiam)
    const hp = this.B.bones.head.getWorldPosition(_v[0]);
    const d = _v[1].subVectors(T.center, hp); const L = d.length(); d.divideScalar(L);
    T.los = !this.world.raycast(hp, d, L - 0.5, { bodies: false, ignore: (c) => c.tag === 'actor' || c.tag === 'boss' });
  }

  // ---------- IA ----------
  _idle(dt) {
    const T = this.tgt, rate = this.rate;
    if (this.temp >= 100) { this.state = 'vent'; this.st = 0; this._onVent(); return; }
    this.gap -= dt;
    // reposicionamento: encara e mantém distância preferida
    if (T.alive) {
      const pref = this.phase === 1 ? 8.5 : 11;
      this._turnTo(T.yaw, (Math.abs(T.ang) > 1.2 ? 1.15 : 0.8) * rate);
      let sp = 0;
      if (Math.abs(T.ang) < 0.9) { if (T.dist > pref + 2) sp = (T.dist > 22 ? 5.6 : 3.4) * rate; else if (T.dist < 4.5) sp = -1.5; }
      this._fwd(this.want.vel).multiplyScalar(sp); this.want.acc = 3.2;
    }
    // vigília: respiração mecânica e varredura de sensores
    this.T.h += Math.sin(this.t * 1.3) * 0.04;
    if (this.queue) { const q = this.queue; this.queue = null; this._start(q.id, true, q); return; }
    if (this.gap > 0 || !T.alive || this.aiOff) return;
    const id = this._decide();
    if (id) this._start(id);
    else this.gap = 0.25;
  }
  _decide() {
    const T = this.tgt; let total = 0; const cands = [];
    for (const [id, a] of Object.entries(ATTACKS)) {
      if (a.phase > this.phase || (this.cds[id] || 0) > 0 || this.energy < a.cost) continue;
      if (T.dist < a.range[0] || T.dist > a.range[1]) continue;
      if (a.los && !T.los) continue;
      if (a.front && Math.abs(T.ang) > a.front) continue;
      let w = a.move ? 0 : a.w;
      // deslocamento: salto quando o alvo está longe ou escondido
      if (id === 'leap') w = T.dist > 30 || (!T.los && T.dist > 24) ? 1.6 : 0;
      // faixa preferida (centro do alcance)
      const mid = (a.range[0] + Math.min(a.range[1], 30)) / 2, span = Math.max(4, (Math.min(a.range[1], 30) - a.range[0]) / 2);
      w *= 0.6 + 0.4 * clamp01(1 - Math.abs(T.dist - mid) / span);
      if (this.temp + a.heat > 100 && this.phase < 3) w *= 0.3;   // evita superaquecer (fase 3 arrisca)
      if (this.hist[0] === id) w *= 0.1; else if (this.hist.includes(id)) w *= 0.55;
      if (T.down && !a.move) w *= id === 'roar' ? 3 : 0.25;          // janela justa: não pune quem está caído
      if (T.air && id === 'waves') w *= 0.4;
      if (this.poise < this.poiseMax * 0.35 && (id === 'roar' || id === 'waves' || id === 'suppress')) w *= 1.6;
      if (this.phase === 3 && (id === 'pillars' || id === 'nova')) w *= 1.25;
      if (w > 0.001) { cands.push([id, w]); total += w; }
    }
    if (!total) return null;
    let x = this.r() * total;
    for (const [id, w] of cands) { x -= w; if (x <= 0) return id; }
    return cands[cands.length - 1][0];
  }
  _start(id, forced = false, opt = null) {
    const def = ATTACKS[id];
    this.atk = { id, def, f: 0, pf: -1, opt: opt || {} };
    this.state = 'attack';
    if (!opt || !opt.combo) { this.energy = Math.max(0, this.energy - def.cost); this.temp += def.heat; this.cds[id] = def.cd / this.rate; this.hist.unshift(id); this.hist.length = Math.min(this.hist.length, 4); }
    this.log.push({ t: +this.t.toFixed(2), id, phase: this.phase, forced });
    this.events.push({ type: 'bossAttack', id, name: def.name });
    const s = this['_s_' + id]; if (s) s.call(this, this.atk);
  }
  _attackTick(dt) {
    const a = this.atk; a.pf = a.f; a.f += dt * 60 * (a.fixedRate ? 1 : this.rate);
    if (this['_a_' + a.id](a, a.f, dt)) this._endAttack(false);
  }
  _endAttack(cancel) {
    const a = this.atk; if (!a) return;
    for (const k of LEGS) this._release(k);
    if (a.tele) this._killTele(a.tele);
    if (a.teles) for (const e of a.teles) this._killTele(e);
    if (this.beamOn || a.id === 'beam') { this.beamOn = false; if (this.fx) this.fx.audio.beamLoop(false); }
    this.trailOn.FL = this.trailOn.FR = false; this.lift = 0;
    this.atk = null; if (this.state === 'attack') this.state = 'idle';
    if (!cancel) this.gap = (0.9 + this.r() * 0.8) * PHASES[this.phase].gap;
  }

  // ---------- locomoção ----------
  _locomote(dt) {
    const w = this.want;
    if (!this.drive) {
      const dv = _v[0].subVectors(w.vel, this.vel); dv.y = 0; const L = dv.length(), step = w.acc * dt;
      if (L > step) dv.multiplyScalar(step / L);
      this.vel.add(dv);
    }
    if (w.turn > 0) this.yaw = moveTowardsAngle(this.yaw, w.yaw, w.turn * dt);
    this.yawRate = angleDiff(this.prevYaw, this.yaw) / dt;
    this.pos.addScaledVector(this.vel, dt); this.pos.y = GROUND;
    // limite da arena (praça): colunas internas ficam fora do alcance do corpo
    const dx = this.pos.x - ARENA.c.x, dz = this.pos.z - ARENA.c.z, d = Math.hypot(dx, dz);
    this.hitEdge = false;
    if (d > ARENA.r) {
      const nx = dx / d, nz = dz / d; this.pos.x = ARENA.c.x + nx * ARENA.r; this.pos.z = ARENA.c.z + nz * ARENA.r;
      const vn = this.vel.x * nx + this.vel.z * nz; if (vn > 0) { this.vel.x -= vn * nx; this.vel.z -= vn * nz; this.hitEdge = vn > 2; }
    }
  }
  // marcha: pés plantados até a necessidade de passo; sequência lateral (andar) ou pares diagonais (trote)
  _gait(dt) {
    const spd = Math.hypot(this.vel.x, this.vel.z), turn = Math.abs(this.yawRate);
    const trot = spd > 7.5;
    const dur = (trot ? clamp(0.42 - (spd - 7.5) * 0.012, 0.27, 0.42) : clamp(0.72 - spd * 0.05, 0.46, 0.72)) / Math.max(0.6, this.rate * 0.9);
    const lead = dur * 0.6;
    const thr = trot ? 0.55 : spd > 0.5 || turn > 0.12 ? 0.8 : 0.42;
    const ideal = (k, out) => { const r = FOOT_REST[k]; this._l2w(r.x, GROUND, r.z, out); out.addScaledVector(this.vel, lead); out.y = GROUND; return out; };
    let swinging = 0; let maxT = 0;
    for (const k of LEGS) {
      const L = this.legs[k], s = L.swing; if (!s) continue;
      s.t += dt / s.dur;
      if (s.t < 0.7) s.to.lerp(ideal(k, _v[2]), Math.min(1, dt * 6));
      const u = smooth(s.t);
      L.foot.lerpVectors(s.from, s.to, u); L.foot.y = GROUND + Math.pow(Math.sin(Math.PI * Math.min(1, s.t)), 0.8) * s.h;
      if (s.t >= 1) { L.planted.copy(s.to); L.foot.copy(s.to); L.swing = null; this._stepFx(k, L.planted, s.str); }
      else { swinging++; maxT = Math.max(maxT, s.t); }
    }
    if (this.lift > 0) return;
    const need = {};
    for (const k of LEGS) need[k] = this.ov[k].w > 0 || this.legs[k].swing ? 0 : Math.hypot(this.legs[k].planted.x - ideal(k, _v[3]).x, this.legs[k].planted.z - _v[3].z);
    const start = (k) => {
      const L = this.legs[k]; const to = ideal(k, new V3()); const d = L.planted.distanceTo(to);
      L.swing = { from: L.planted.clone(), to, t: 0, dur, h: (k[0] === 'F' ? 0.85 : 0.7) * clamp(0.45 + d * 0.35, 0.45, 1.3) + (trot ? 0.25 : 0), str: clamp(0.55 + spd * 0.09, 0.55, 2.3) * (k[0] === 'F' ? 1.1 : 1) };
    };
    if (trot) {
      if (swinging === 0) {
        const [a, b] = need[DIAG[0][0]] + need[DIAG[0][1]] >= need[DIAG[1][0]] + need[DIAG[1][1]] ? DIAG[0] : DIAG[1];
        if (need[a] + need[b] > thr) { start(a); start(b); }
      }
    } else if (swinging === 0 || (swinging === 1 && maxT > 0.5)) {
      for (let i = 0; i < 4; i++) {
        const k = SEQ[(this.seq + i) % 4];
        if (need[k] > thr * (i === 0 ? 1 : 1.5)) { start(k); this.seq = (SEQ.indexOf(k) + 1) % 4; break; }
      }
    }
    // espinha: flexão no trote/corrida, balanço de peso com patas no ar
    this.gaitPh += dt / (dur * 2);
    this.T.flex += Math.sin(this.gaitPh * TAU) * 0.09 * clamp01((spd - 4) / 12);
    let roll = 0, hb = 0;
    for (const k of LEGS) if (this.legs[k].swing) { roll += SIDE[k] * 0.022; hb -= 0.05; }
    this.T.roll += roll; this.T.h += hb; this.T.pitch += clamp(spd / 18, 0, 1) * 0.04;
  }
  _stepFx(k, p, str) {
    if (!this.fx) return;
    const V = this.fx.vfx, A = this.fx.audio;
    A.step(p, 'stone', str, 9000, true);
    V.dust(p, 'stone', Math.round(5 + str * 6), 1.1, 0.5 + str * 0.2);
    if (str > 1.4) V.ring(p, 0xc8b8a0, 0.4, 2.4 * Math.min(2, str * 0.7), 0.35, { alpha: 0.5 });
    this._shake(0.05 + str * 0.06, p);
    // pisão: pata que desce sobre o jogador
    const C = this.ctx && this.ctx.combat; if (!C || !this.tgt.alive) return;
    for (const e of C.entities) {
      if (!e.alive || e.team === this.team || !e.feet) continue;
      const d = Math.hypot(e.feet.x - p.x, e.feet.z - p.z);
      if (d < 1.9 && e.feet.y < p.y + 1.2) C.deliver(e, { ...this._hit(70, 60, 'impacto', newHitId('pisao'), _v[4].set(e.feet.x - p.x, 0.4, e.feet.z - p.z), { parry: 'heavy' }), point: e.center.clone() });
    }
  }
  _lookAt(dt) {
    const T = this.T, tg = this.tgt;
    if (!tg.alive) return;
    const a = this.atk && this.atk.noLook;
    if (!a && (this.state === 'idle' || this.state === 'attack')) {
      T.neckYaw += clamp(tg.ang * 0.8, -0.75, 0.75);
      T.neckPitch += clamp(Math.atan2(4.6, Math.max(2, tg.dist)) * 0.55 - 0.05, 0, 0.45);
    }
    void dt;
  }
  _tail(dt) {
    const tY = clamp(-this.yawRate * 0.35 - this.P.bend * 0.8, -0.6, 0.6) / TAIL_N * 3.2;
    const tX = this.tailLift / TAIL_N * 2.4 + Math.min(0, -this.P.rear * 0.35) / TAIL_N * 4;
    this.tailY[0] = damp(this.tailY[0], tY, 4, dt); this.tailX[0] = damp(this.tailX[0], tX, 4, dt);
    for (let i = 1; i < TAIL_N; i++) { this.tailY[i] = damp(this.tailY[i], this.tailY[i - 1], 6, dt); this.tailX[i] = damp(this.tailX[i], this.tailX[i - 1], 6, dt); }
    const sw = this.state === 'dead' ? 0 : 1;
    for (let i = 0; i < TAIL_N; i++) {
      this.P.tail[i].y = this.tailY[i] + Math.sin(this.t * 0.9 - i * 0.55) * 0.035 * sw;
      this.P.tail[i].x = this.tailX[i] + Math.sin(this.t * 0.7 - i * 0.4) * 0.012 * sw;
    }
  }
  // integra molas, marcha, sobreposições de pata, aplica rig, atualiza hitboxes e colisores
  _pose(dt, init = false) {
    const P = this.P, T = this.T;
    if (!init) this._gait(dt);
    for (const k in CH) { const s = this.sp[k]; if (this.fast[k]) s.set(this.fast[k], 0.8); else s.set(CH[k][0], CH[k][1]); P[k] = init ? (s.reset(T[k] || 0), T[k] || 0) : s.step(dt, T[k] || 0); }
    for (const k of LEGS) {
      const o = this.ov[k], f = this.legs[k].foot;
      if (o.w > 0) P.feet[k].copy(f).lerp(o.p, o.w); else P.feet[k].copy(f);
    }
    P.pos.copy(this.pos); P.pos.y += this.lift; P.yaw = this.yaw;
    this.rig.apply(P); this._lever();
    if (this.feetCur.FL) for (const k of LEGS) this.feetCur[k].copy(P.feet[k]);
    // hitboxes
    const ph = this.phase, stg = this.state === 'stagger';
    for (const h of this.hurt) {
      h.obj.localToWorld(h.c.copy(h.off));
      switch (h.kind) {
        case 'core': h.mul = lerp(0.45, 2.0, clamp01(P.petals)) * (stg ? 1.25 : 1); break;
        case 'head': h.mul = stg ? 1.6 : 1.15; break;
        case 'rad': h.mul = lerp(0.55, 1.8, clamp01(P.radiators)); break;
        case 'leg': h.mul = 0.85; break;
        case 'tail': h.mul = 0.7; break;
        default: h.mul = 0.9 * PHASES[ph].armor;
      }
    }
    this.B.bones.chest.getWorldPosition(this.center);
    if (P.petals > 0.5) this.lockPoint.copy(this.hurt[0].c); else this.lockPoint.copy(this.center).add(_v[0].set(0, 0.3, 0));
    // colisores cinemáticos
    if (!init && dt > 0) {
      const b = this.B.bones, c = this.cols.body, prev = _v[1].copy(c.center);
      c.center.addVectors(b.hips.getWorldPosition(_v[2]), b.chest.getWorldPosition(_v[3])).multiplyScalar(0.5); c.center.y -= 0.15;
      c.quat.setFromAxisAngle(UPV, this.yaw); c.vel.subVectors(c.center, prev).divideScalar(dt); c.update();
      LEGS.forEach((k, i) => {
        const cy = this.cols.legs[i], pv = _v[4].copy(cy.center);
        const e = b[LEG_BONES[k][1]].getWorldPosition(_v[5]), f = P.feet[k];
        const top = Math.max(e.y, f.y + 1.2), bot = Math.max(0, f.y - 0.2);
        cy.center.set((e.x + f.x) / 2, (top + bot) / 2, (e.z + f.z) / 2); cy.height = top - bot + 0.3; cy.radius = 0.8;
        cy.vel.subVectors(cy.center, pv).divideScalar(dt); cy.update();
      });
      // acorda caixas próximas (o corpo cinemático as empurra)
      for (const bd of this.world.bodies) if (bd.sleeping && bd.pos.distanceTo(c.center) < 9) { bd.sleeping = false; bd.sleep = 0; }
    }
  }

  // ---------- estados ----------
  _intro(dt) {
    this.st += dt; const s = this.st, T = this.T;
    this.eyes = clamp01((s - 0.6) / 0.6); this.coreK = clamp01((s - 0.3) / 1.0);
    if (s < 1.2) { T.h = -1.2; T.neckPitch = 0.6; T.headPitch = 0.2; }
    else if (s < 2.0) { const u = smooth((s - 1.2) / 0.8); T.h = lerp(-1.2, 0.15, u); T.neckPitch = lerp(0.6, -0.2, u); this.tailLift = u * 0.4; }
    else if (s < 3.4) {
      T.raise = 0.85; T.jaw = 1 + Math.sin(this.t * 70) * 0.05; T.neckPitch = -0.35; T.h = 0.2; T.rear = 0.1; T.plates = 0.6; this.tailLift = 0.6;
      if (s - dt < 2.05 && s >= 2.05) { this._roarFx(0, 0); this._warn('boss', 'TITÃ INVOKAR · ' + PHASES[1].label, '', 3.2); }
    } else if (s >= 4.0) { this.state = 'idle'; this.gap = 1.2; }
  }
  _onPhase() {
    this._warn('phase', PHASES[this.phase].label, '', 3.4);
    this.events.push({ type: 'bossPhase', phase: this.phase });
    if (this.fx) { this.fx.audio.ui('critical'); this.fx.audio.hydraulic(this.center, 2); }
    this.poise = this.poiseMax;
  }
  _transition(dt) {
    this.st += dt; const f = this.st * 60, T = this.T;
    if (f < 40) { const u = smooth(f / 40); T.h = -0.7 * u; T.neckPitch = 0.45 * u; T.roll = Math.sin(this.t * 14) * 0.03 * (1 - u); if (this.fx && Math.random() < 0.3) this.fx.vfx.sparksAt(this.hurt[(Math.random() * this.hurt.length) | 0].c, UPV, 6, 0xffc070, 8); }
    else if (f < 62) { const u = smooth((f - 40) / 22); T.h = lerp(-0.7, 0.2, u); T.neckPitch = lerp(0.45, -0.3, u); T.raise = 0.85 * u; T.jaw = u; }
    else if (f < 130) {
      T.raise = 0.85; T.jaw = 1 + Math.sin(this.t * 70) * 0.06; T.neckPitch = -0.35; T.h = 0.2; T.rear = 0.12; T.plates = 0.8; this.tailLift = 0.7;
      if (f - dt * 60 < 62) this._roarFx(0, 30);   // sem dano: só empurra (fase anunciada)
      this.glowK = 1 + 0.6 * Math.sin(this.t * 20);
    } else { const u = smooth((f - 130) / 20); T.raise = 0.85 * (1 - u); T.jaw = 1 - u; this.glowK = 1; }
    if (this.phase >= 2) T.radiators = Math.max(T.radiators, f > 80 ? 1 : 0);
    if (this.phase >= 3) T.petals = Math.max(T.petals, f > 80 ? 1 : 0);
    if (f >= 150) { this.state = 'idle'; this.gap = 1.0; this.glowK = 1; }
  }
  _onStagger() {
    this._warn('stg', 'INVOKAR DESESTABILIZADO · NÚCLEO EXPOSTO', 'ok', 3);
    this.events.push({ type: 'bossStagger' });
    if (this.fx) { this.fx.audio.hydraulic(this.center, 2.2); this.fx.audio.impact(this.center, 'metal', 2); }
    this._shake(0.5);
  }
  _stagger(dt) {
    this.st += dt; const s = this.st, T = this.T;
    const k = s < 0.45 ? smooth(s / 0.45) : s < 3.2 ? 1 : 1 - smooth((s - 3.2) / 0.8);
    T.h = -1.45 * k; T.neckPitch = 0.6 * k; T.headPitch = 0.25 * k; T.petals = 1; T.jaw = 0.25 * k; T.plates = 0.3;
    T.roll = Math.sin(s * 3.1) * 0.03 * k; this.tailLift = -0.3 * k;
    this.fast.h = s < 0.45 ? 3 : 0;
    if (s < 0.45 && s + dt >= 0.45) { this._shake(0.45); if (this.fx) { this.fx.vfx.dust(this.legs.FL.planted, 'stone', 20, 2, 0.8); this.fx.vfx.dust(this.legs.FR.planted, 'stone', 20, 2, 0.8); this.fx.audio.step(this.center, 'stone', 2.5, 9000, true); } }
    if (this.fx && Math.random() < dt * 4) { const h = this.hurt[(Math.random() * 8) | 0]; this.fx.vfx.sparksAt(h.c, UPV, 10, 0xffc070, 7); this.fx.vfx.light(h.c, 0xffa040, 8, 0.1); }
    if (s >= 4.0) { this.state = 'idle'; this.poiseMax = Math.min(800, this.poiseMax * 1.2); this.poise = this.poiseMax; this.gap = 0.8; }
  }
  _onVent() {
    this._warn('vent', 'SUPERAQUECIMENTO · RADIADORES EXPOSTOS', 'ok', 2.6);
    this.events.push({ type: 'bossVent' });
    if (this.fx) this.fx.audio.hydraulic(this.center, 1.8);
  }
  _vent(dt) {
    this.st += dt; const s = this.st, T = this.T;
    const k = s < 3.1 ? 1 : 1 - smooth((s - 3.1) / 0.4);
    T.radiators = 1; T.plates = 1 * k; T.h = -0.55 * k; T.neckPitch = 0.35 * k; T.jaw = 0.35 * k;
    this.temp = Math.max(30, this.temp - 22 * dt);
    if (this.fx) for (const g of this.A.radiators) if (Math.random() < 0.7) { const p = g.getWorldPosition(_v[6]); const d = _v[7].set(Math.cos(this.yaw) * g.userData.s, 0.5, -Math.sin(this.yaw) * g.userData.s); this.fx.vfx.steam(p, d, 2.4, 0xf2e8e0); }
    if (this.fx && Math.random() < dt * 3) this.fx.audio.hydraulic(this.center, 0.6);
    if (s >= 3.5) { this.state = 'idle'; this.temp = 30; this.gap = 0.6; }
  }
  _dead(dt) {
    this.st += dt; this.defeatedT = this.st; const T = this.T;
    // finalização: primeiro a perda de potência (olhos, núcleo e linhas de energia, da frente para o dorso), depois o colapso
    const D = this.finKill ? 1.4 : 0, s = Math.max(0, this.st - D), u = smooth(s / 2.6);
    if (this.finKill) {
      const p = this.st; this.eyes = Math.max(0, 1 - p / 0.6); this.coreK = Math.max(0, 1 - Math.max(0, p - 0.3) / 0.9); this.glowK = Math.max(0, 1 - Math.max(0, p - 0.8) / 1.4);
      for (const k of LEGS) this.ov[k].w = Math.max(0, this.ov[k].w - dt * 1.5);
      if (p < D) { T.h = -2.05; T.neckPitch = 0.7; T.headPitch = 0.3; T.petals = 1; T.radiators = 1; return; }
    }
    T.h = this.finKill ? -2.05 - 0.3 * u : -1.9 * u; T.neckPitch = 0.7 * u; T.headPitch = 0.3 * u; T.jaw = 0.4 * u; T.petals = 1; T.radiators = 1; T.plates = 0.6;
    T.roll = s < 2.6 ? Math.sin(s * 9) * 0.04 * (1 - u) : 0.05; this.tailLift = -0.4 * u;
    if (!this.finKill) { this.eyes = Math.max(0, 1 - s / 3.5); this.coreK = Math.max(0, 1 - s / 4.2); }
    const V = this.fx && this.fx.vfx, A = this.fx && this.fx.audio;
    for (const tt of [0.3, 0.8, 1.3, 1.7, 2.1, 2.5]) if (s - dt < tt && s >= tt && V) { const h = this.hurt[(this.r() * this.hurt.length) | 0]; V.explosion(h.c, 1.6, 0xff6a20); A.explosion(h.c, 0.7); this._shake(0.3); }
    if (s - dt < 3.2 && s >= 3.2 && V) { const c = this._corePos(_v[8]); V.explosion(c, 5, 0xff3010); V.ring(_v[9].set(c.x, GROUND, c.z), 0xff5020, 1, 14, 0.8); A.explosion(c, 2.2); this._shake(0.8); }
  }

  // ---------- vulnerabilidade final e Protocolo Colossal (cap. 22) ----------
  _onFinal() {
    this._warn('stg', 'TITÃ INVOKAR · NÚCLEO VULNERÁVEL · FINALIZAR', 'ok', 3.4);
    this.events.push({ type: 'bossFinal' });
    if (this.fx) { this.fx.audio.hydraulic(this.center, 2.4); this.fx.audio.impact(this.center, 'metal', 2.2); }
    this._shake(0.55);
  }
  _kneel(T, k) { T.h = -1.45 * k; T.neckPitch = 0.6 * k; T.headPitch = 0.25 * k; T.petals = 1; T.jaw = 0.25 * k; T.plates = 0.3; this.tailLift = -0.3 * k; }
  _final(dt) {   // ajoelhado com o núcleo exposto por até 10 s; depois se reergue
    this.st += dt; const s = this.st, T = this.T;
    const k = s < 0.5 ? smooth(s / 0.5) : s < 9.2 ? 1 : 1 - smooth((s - 9.2) / 0.8);
    this._kneel(T, k); T.roll = Math.sin(s * 2.3) * 0.025 * k; this.fast.h = s < 0.5 ? 3 : 0;
    if (s < 0.5 && s + dt >= 0.5) { this._shake(0.45); if (this.fx) { this.fx.vfx.dust(this.legs.FL.planted, 'stone', 20, 2, 0.8); this.fx.vfx.dust(this.legs.FR.planted, 'stone', 20, 2, 0.8); } }
    if (this.fx && Math.random() < dt * 5) { const h = this.hurt[(Math.random() * 8) | 0]; this.fx.vfx.sparksAt(h.c, UPV, 8, 0xffc070, 6); }
    if (s >= 10) { this.state = 'idle'; this.poise = this.poiseMax; this.gap = 0.8; }
  }
  // reservado: a pose segue o quadro da coreografia do atacante (sem ataques, sem IA)
  _held(dt) {
    const by = this.finisherBy, a = by && by.act;
    if (!a || a.kind !== 'finisher' || a.target !== this) { this.finisherRelease(by, true); return; }
    const f = a.frame, T = this.T, s = this.finLeg === 'L' ? 1 : -1, leg = 'F' + this.finLeg;
    this._kneel(T, 1);
    // pata atingida perde apoio: o peso passa às outras três (pata sobe um pouco, tronco inclina para o outro lado)
    const lift = this.legLift = damp(this.legLift, f >= 118 ? 1 : 0, 3, dt);
    if (lift > 0.01) { const L = this.legs[leg]; this._ov(leg, _v[10].copy(L.planted).add(_v[11].set(0, 0.38 * lift, 0)), lift); T.roll = -s * 0.05 * lift; }
    // recuo da compressão: o peito desce
    const low = smooth(clamp01((f - 161) / 60)); T.h = lerp(-1.45, -2.05, low); T.neckPitch = lerp(0.6, 0.72, low);
    // alavanca limitada da pétala destravada (com as duas mãos do atacante)
    this.leverK = smooth(clamp01((f - 280) / 45));
    if (f > 344 && f < 400) this.glowK = 1 + 0.35 * Math.sin(this.t * 40);   // conexão do núcleo instável sob a carga
    else this.glowK = 1;
  }
  _finReact(fin) {
    const P = this.B.bones['paw_' + this.finLeg].getWorldPosition(_v[12]);
    if (fin.react === 'junta' || fin.react === 'juntaDupla') {
      this.events.push({ type: 'hydraulic', pos: P.clone() });
      if (this.fx) { this.fx.vfx.sparksAt(P, UPV, fin.react === 'juntaDupla' ? 22 : 10, 0xffc070, 7); this.fx.audio.impact(P, 'metal', fin.react === 'juntaDupla' ? 1.8 : 1.1); }
      this._shake(fin.react === 'juntaDupla' ? 0.25 : 0.12, P);
    }
  }
  _lever() {
    const i = this._petalIdx(); if (i < 0 || this.leverK <= 0) return;
    this.A.petals[i].rotation.x -= this.leverK * 0.5;   // alavanca limitada (a dobradiça não arranca)
  }
  _petalIdx() { return this.A.petals.length >= 4 ? (this.finLeg === 'L' ? 3 : 2) : -1; }   // pétala inferior do lado do atacante
  _nearLeg(by) {
    const pL = this.B.bones.paw_L.getWorldPosition(_v[13]), pR = this.B.bones.paw_R.getWorldPosition(_v[14]);
    return Math.hypot(pL.x - by.S.pos.x, pL.z - by.S.pos.z) <= Math.hypot(pR.x - by.S.pos.x, pR.z - by.S.pos.z) ? 'L' : 'R';
  }
  finishable(by, frac = 0.12) {
    return this.alive && (this.state === 'final' || (this.state === 'stagger' && this.phase === 3)) && this.hp <= this.maxHp * frac + 1e-6 && (!this.finisherBy || this.finisherBy === by);
  }
  // distância até a posição de apoio da pata dianteira mais próxima; Infinity sem rota livre (corpo/patas no caminho)
  finisherDist(by) {
    if (!this.finisherBy) this.finLeg = this._nearLeg(by);
    const st = this.finisherStand('joint', by, _v[15]), o = _v[16].set(by.S.pos.x, by.S.pos.y + 1.0, by.S.pos.z);
    const d = _v[17].set(st.x - o.x, 0, st.z - o.z), L = d.length();
    if (L > 1.2 && this.world.raycast(o, d.divideScalar(L), L - 1.0, { bodies: false, ignore: (c) => c.tag === 'actor' })) return Infinity;   // o trecho final encosta na própria pata
    return L;
  }
  finisherReserve(by) {
    if (this.finisherBy && this.finisherBy !== by) return false;
    if (!this.finisherBy) this.finLeg = this._nearLeg(by);
    this.finisherBy = by; this.state = 'held'; this.st = 0; this.legLift = 0; this.leverK = 0; this.pendingStagger = false;
    if (this.atk) this._endAttack(true);
    return true;
  }
  finisherRelease(by, aborted) {
    if (!by || this.finisherBy !== by) return;
    this.finisherBy = null; this.leverK = 0; this.legLift = 0; this.ov['F' + this.finLeg].w = 0; this.glowK = 1;
    if (aborted && this.alive) { this.state = 'stagger'; this.st = 3.2; }   // levanta-se com o HP real
  }
  _side(out, k) { return out.set(Math.cos(this.yaw) * k, 0, -Math.sin(this.yaw) * k); }   // eixo lateral local (+X = esquerda)
  finisherStand(name, by, out) {
    const s = this.finLeg === 'L' ? 1 : -1, c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    const ofw = (lx, lz, k) => _v[18].set((lx * c + lz * sn) * k, 0, (-lx * sn + lz * c) * k);   // direção local -> mundo
    if (name === 'joint') {
      const J = this.B.bones['paw_' + this.finLeg].getWorldPosition(out);
      const n = Math.hypot(0.55, 0.84); return J.add(ofw(s * 0.55 / n, 0.84 / n, 1.3)).setY(GROUND);
    }
    // diante do peito, ao lado da cabeça baixa; back1: recuado (acompanha o abaixamento); back2: afastado da queda
    const cl = this._w2l(this.A.coreSphere.getWorldPosition(_v[19]), _v[19]);
    if (name === 'plate') return this._l2w(s * 0.9, GROUND, cl.z + 0.95, out);   // diante da pétala inferior
    this._l2w(s * 0.95, GROUND, cl.z + 0.55, out);
    if (name === 'back1') out.add(ofw(s * 0.6, 0.8, 0.9));
    if (name === 'back2') out.add(ofw(s * 0.6, 0.8, 1.6));
    return out;
  }
  finisherFace(name, out) {
    if (name === 'joint') return this.B.bones['paw_' + this.finLeg].getWorldPosition(out);
    if (name === 'plate') return this.finisherSocket('plateL', out).add(this.finisherSocket('plateR', _v[11])).multiplyScalar(0.5);
    return this.A.coreSphere.getWorldPosition(out);
  }
  finisherSocket(name, out) {
    const s = this.finLeg === 'L' ? 1 : -1, by = this.finisherBy;
    if (name === 'joint') return this.B.bones['paw_' + this.finLeg].getWorldPosition(out);
    if (name === 'core') return this.A.coreSphere.getWorldPosition(out);
    if (name === 'brace') return this.A.coreSphere.getWorldPosition(out).add(this._side(_v[12], s * 0.95)).add(_v[13].set(0, 0.35, 0));
    // pétala: dois pontos na borda; a mão esquerda do atacante fica com o ponto mais à esquerda dele
    const h = this.A.petals[Math.max(0, this._petalIdx())];
    h.updateMatrixWorld(true);
    const a = h.localToWorld(_v[12].set(0.19, -0.6, 0.1)), b = h.localToWorld(_v[13].set(-0.19, -0.6, 0.1));
    const lx = by ? Math.cos(by.S.yaw) : 1, lz = by ? -Math.sin(by.S.yaw) : 0;
    const aLeft = a.x * lx + a.z * lz > b.x * lx + b.z * lz;
    return out.copy((name === 'plateL') === aLeft ? a : b);
  }
  finisherEvent(ev, by) {
    if (this.finisherBy !== by) return;
    if ((ev === 'grip' || ev === 'tear') && this.fx) { const p = this.finisherSocket('plateL', _v[12]); this.fx.audio.impact(p, 'metal', ev === 'tear' ? 1.3 : 0.8); this.fx.vfx.sparksAt(p, UPV, ev === 'tear' ? 12 : 4, 0xffc070, 5); }
  }

  // ---------- efeitos compartilhados ----------
  _roarFx(dmg, stab) {
    const head = this.B.bones.head.getWorldPosition(_v[10]);
    if (this.fx) { this.fx.audio.roar(head); this.fx.vfx.light(head, 0xff4020, 30, 0.6, 30); }
    this._shake(0.55);
    this._wave({ c: _v[11].set(head.x, GROUND, head.z), r0: 2, r1: 13, speed: 17, h: 3.2, dmg, stab, kind: 'rugido', color: 0xff6a3a, alpha: 0.55 });
  }
  _wave(o) {
    const w = { ...o, c: o.c.clone(), t: 0, r: o.r0, hitId: newHitId('onda'), mesh: null };
    if (this.fx) {
      const gh = o.gaps ? o.gapHalf : 0;
      const parts = [];
      if (o.gaps) { const n = o.gaps.length, seg = TAU / n; for (let i = 0; i < n; i++) parts.push([o.gaps[i] + gh, seg - 2 * gh]); }
      else parts.push([0, TAU]);
      const g = new THREE.Group(); g.position.copy(w.c);
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(o.color ?? C_ENERGY) }, uA: { value: o.alpha ?? 1 } }, vertexShader: WALL_VS, fragmentShader: WALL_FS });
      for (const [a0, len] of parts) { const geo = new THREE.CylinderGeometry(1, 1, 1, Math.max(8, Math.round(64 * len / TAU)), 1, true, a0, len); geo.translate(0, 0.5, 0); const m = new THREE.Mesh(geo, mat); m.renderOrder = 6; g.add(m); }
      g.scale.set(w.r, o.h, w.r); this.scene.add(g); w.mesh = g; w.mat = mat;
    }
    this.waves.push(w); return w;
  }
  _ringHit(c, rIn, rOut, maxH, hit, gaps, gapHalf) {
    const C = this.ctx.combat;
    for (const e of C.entities) {
      if (!e.alive || e.team === this.team || !e.feet) continue;
      const f = e.feet, dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz);
      if (d < rIn - 0.5 || d > rOut + 0.5) continue;
      if (f.y - c.y > maxH) continue;                         // pulou por cima
      if (gaps) { const a = Math.atan2(dx, dz); if (gaps.some((g) => Math.abs(angleDiff(g, a)) < gapHalf * 0.85)) continue; }
      if (C._occluded(_v[12].set(c.x + dx / d * Math.max(0, d - 3), c.y + 0.6, c.z + dz / d * Math.max(0, d - 3)), _v[13].set(f.x, f.y + 0.6, f.z))) continue;   // obstáculo entre a frente da onda e o alvo
      C.deliver(e, { ...hit, dir: new V3(dx, 0.25, dz).normalize(), point: new V3(f.x, f.y + 0.8, f.z) });
    }
  }

  // ---------- perigos persistentes (ondas, mísseis, pilares, telegráficos) ----------
  _hazards(dt) {
    for (let i = this.teles.length - 1; i >= 0; i--) {
      const e = this.teles[i]; e.t += dt; if (e.h.alive) { e.h.progress = clamp01(e.t / e.dur); if (e.follow) e.follow(e); }
      if (e.t >= e.dur + e.hold || !e.h.alive) { this._killTele(e); this.teles.splice(i, 1); }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.t += dt; w.r = w.r0 + w.speed * w.t;
      if (w.mesh) { w.mesh.scale.set(w.r, w.h, w.r); w.mat.uniforms.uA.value = (w.alpha ?? 1) * (1 - Math.pow(clamp01((w.r - w.r0) / (w.r1 - w.r0)), 3)); }
      if ((w.dmg > 0 || w.stab > 0) && this.ctx) this._ringHit(w.c, w.r - 1.3, w.r + 0.2, w.h, this._hit(w.dmg, w.stab, w.kind || 'onda', w.hitId, UPV), w.gaps, w.gapHalf);
      if (w.r >= w.r1) { if (w.mesh) { this.scene.remove(w.mesh); w.mesh.children.forEach((m) => m.geometry.dispose()); w.mat.dispose(); } this.waves.splice(i, 1); }
    }
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i]; m.t += dt; const u = clamp01(m.t / m.dur);
      const p = bez(m.p0, m.p1, m.p2, u, _v[14]);
      if (m.mesh) { m.mesh.position.copy(p); m.mesh.lookAt(bez(m.p0, m.p1, m.p2, Math.min(1, u + 0.02), _v[15])); }
      if (this.fx && u > 0.02) { this.fx.vfx.alpha.emit(p, _v[16].set(0, 0.3, 0), 0x6e6a66, 0.4, 1.1, { grow: 3, drag: 1, alpha: 0.45 }); this.fx.vfx.add.emit(p, _v[16].set(0, 0, 0), 0xff7a30, 0.35, 0.12, { bright: 2 }); }
      if (u >= 1) {
        if (this.ctx) this.ctx.combat.explode(m.p2.clone().setY(0.6), 3.1, 85 * this.dm, 38, this.team, m.hitId, this);
        if (m.mesh) this.scene.remove(m.mesh);
        this._killTele(m.tele); this.missiles.splice(i, 1);
      }
    }
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i]; p.t += dt;
      const rise = clamp01(p.t / 0.12), fade = clamp01((p.t - p.hold) / p.fade);
      if (p.mesh) { p.mesh.scale.set(p.r * (1 - fade * 0.6), 16 * rise, p.r * (1 - fade * 0.6)); p.mat.uniforms.uA.value = (1 - fade) * (0.7 + 0.3 * Math.sin(this.t * 30)); p.mat.uniforms.uT.value = this.t; }
      if (this.ctx && fade < 0.6) {
        const C = this.ctx.combat;
        for (const e of C.entities) {
          if (!e.alive || e.team === this.team || !e.feet) continue;
          if (Math.hypot(e.feet.x - p.c.x, e.feet.z - p.c.z) > p.r + 0.4 || e.feet.y > 15) continue;
          const first = p.t < 0.2;
          if (!first && Math.floor(p.t / 0.33) !== p.k) { p.k = Math.floor(p.t / 0.33); p.cid = newHitId('pilar'); }
          C.deliver(e, { ...this._hit(first ? 120 : 18, first ? 100 : 8, 'energia', first ? p.hitId : p.cid, _v[17].set(e.feet.x - p.c.x, 1, e.feet.z - p.c.z), first ? { launch: 7 } : {}), point: e.center.clone() });
        }
      }
      if (this.fx && rise >= 1 && fade < 1 && Math.random() < 0.5) this.fx.vfx.embers(_v[18].set(p.c.x, 1 + Math.random() * 10, p.c.z), C_ENERGY, 2, p.r, 3);
      if (p.t >= p.hold + p.fade) { if (p.mesh) { this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mat.dispose(); } this.pillars.splice(i, 1); }
    }
  }

  // ===================== ATAQUES (quadros a 60 FPS; escala pela fase) =====================
  // 1. Investida demolidora: 0–24 baixa cabeça e comprime; 25–42 impulso; corre até o limite; frena com garras e cauda
  _s_charge(a) { a.hitId = newHitId('investida'); a.mode = 'wind'; a.v = 0; a.noLook = true; if (this.fx) this.fx.audio.charge(this.center, 0.45, 38); }
  _a_charge(a, f, dt) {
    const T = this.T, fwd = this._fwd(_v[0]);
    if (a.mode === 'wind') {
      if (f < 18) this._turnTo(this.tgt.yaw, 2.4 * this.rate);
      const u = smooth(f / 24);
      T.h = -0.55 * u; T.neckPitch = 0.55 * u; T.headPitch = -0.25 * u; T.flex = 0.15 * u; T.claws = 0.5 * u; T.jaw = 0.35 * u; this.tailLift = 0.5 * u; T.shiftZ = -0.3 * u;
      if (f >= 18 && !a.tele) {
        a.len = Math.min(clamp(this.tgt.dist + 9, 15, 36), rayCircle(this.pos, fwd, ARENA.c, ARENA.r) + 1);
        a.tele = this._tele({ shape: 'rect', w: 7, len: a.len + 6, pos: this._l2w(0, GROUND, 1.5, new V3()), yaw: this.yaw, color: C_DANGER }, (24 - 18) / 60 / this.rate + a.len / 15);
      }
      if (this.fx && Math.random() < 0.4) for (const k of ['HL', 'HR']) this.fx.vfx.dust(this.legs[k].planted, 'stone', 2, 0.6, 0.3);
      if (f >= 24) { a.mode = 'run'; a.dir = fwd.clone(); a.p0 = this.pos.clone(); this._shake(0.2); if (this.fx) this.fx.audio.hydraulic(this.center, 1.6); }
      return false;
    }
    if (a.mode === 'run') {
      const vmax = 17 * this.rate;
      a.v = Math.min(vmax, a.v + 40 * dt); this.vel.copy(a.dir).multiplyScalar(a.v); this.drive = true;
      this._turnTo(Math.atan2(a.dir.x, a.dir.z), 0.15);
      T.h = -0.25; T.neckPitch = 0.5; T.headPitch = -0.2; T.claws = 0.4; this.tailLift = 0.35; T.jaw = 0.3;
      if (a.v > 5) {
        const C = this.ctx.combat;
        C.hitCapsule(this._l2w(0, 1.5, 3.2, _v[1]), this._l2w(0, 1.8, 7.6, _v[2]), 2.4, this._hit(200, 120, 'impacto', a.hitId, _v[3].copy(a.dir).setY(0.3), { parry: 'heavy' }));
        const front = this._l2w(0, 1.2, 5.5, _v[4]);
        for (const b of this.world.bodies) if (b.alive && b.pos.distanceTo(front) < 4.2) this.world.damageBody(b, 600, a.hitId, _v[5].copy(a.dir).multiplyScalar(a.v * 60).setY(250), b.pos.clone());
      }
      const trav = this.pos.distanceTo(a.p0);
      if (trav >= a.len || this.hitEdge) { a.mode = 'brake'; a.crash = this.hitEdge && a.v > 9; if (this.fx) this.fx.audio.impact(this.center, 'metal', 1.6); if (a.crash) { this._shake(0.6); this.stabilityDamage(140, 'colisao'); if (this.fx) this.fx.vfx.dust(this._l2w(0, GROUND, 6, _v[6]), 'stone', 30, 3, 1.2); } }
      return f > 600;
    }
    if (a.mode === 'brake') {
      a.v = Math.max(0, a.v - 30 * dt); this.vel.copy(a.dir).multiplyScalar(a.v); this.drive = true;
      T.pitch = -0.12; T.h = -0.4; T.claws = 1; this.tailLift = 0.8; T.neckPitch = 0.2;
      if (this.fx) for (const k of ['FL', 'FR']) { const p = this.legs[k].foot; this.fx.vfx.dust(p, 'stone', 2, 0.5, 0.4); if (Math.random() < 0.4) this.fx.vfx.sparksAt(p, UPV, 3, 0xffc070, 4); }
      if (a.v <= 0) { a.mode = 'rec'; a.rf = f; }
      return false;
    }
    T.h = -0.3 * (1 - clamp01((f - a.rf) / 20));
    return f - a.rf > 20;
  }

  // 2. Golpe de garras: 0–20 eleva pata e transfere peso; 21–34 varredura; 35–55 recolhe (fase 2+: combo)
  _s_claw(a) {
    const s = a.opt.side ?? (this.tgt.ang >= 0 ? 1 : -1);
    a.s = s; a.k = s > 0 ? 'FL' : 'FR'; a.hitId = newHitId('garra'); a.prev = null;
    a.start = this._w2l(this.legs[a.k].foot, new V3());
    if (this.fx) this.fx.audio.servo(this.center, 1);
  }
  _a_claw(a, f) {
    const T = this.T, s = a.s, k = a.k;
    if (f < 18) this._turnTo(this.tgt.yaw, 0.7 * this.rate);
    const A0 = _v[8].set(s * 3.7, 2.7, 3.6), B0 = _v[9].set(s * 1.5, 1.4, 7.0), C0 = _v[10].set(-s * 1.8, 0.8, 5.6), E0 = _v[11].set(s * 2.3, GROUND, 3.8);
    const p = _v[12];
    let wk, sw = 0;
    if (f < 21) { const u = smooth(f / 20); p.lerpVectors(a.start, A0, u); p.y += Math.sin(Math.PI * u) * 0.4; wk = u; }
    else if (f < 35) { const u = smooth((f - 21) / 13); bez(A0, B0, C0, u, p); wk = 1; sw = u; }
    else { const u = smooth((f - 35) / 20); p.lerpVectors(C0, E0, u); p.y = lerp(C0.y, GROUND, u) + Math.sin(Math.PI * u) * 0.5; wk = 1 - u; sw = 1; }
    this._ovLocal(k, p, 1);
    T.roll = -s * 0.07 * wk; T.bend = s * 0.35 * wk * (1 - sw * 1.6); T.twist = s * 0.25 * wk * (1 - sw * 2); T.shiftZ = 0.3 * wk; T.h = -0.15 * wk;
    T.neckYaw = s * 0.35 * (1 - sw * 1.5) * wk; T.jaw = 0.4 * wk;
    this.P.clawLeg[k] = f < 21 ? -0.35 : f < 35 ? 0.9 : lerp(0.9, 0, clamp01((f - 35) / 20));
    a.noLook = true;
    if (f >= 21 && f < 35) {
      const C = this.ctx.combat, tip = this.B.bones['paw_' + k.slice(1)].localToWorld(_v[13].copy(TIP[k])), wr = this.B.bones['paw_' + k.slice(1)].getWorldPosition(_v[14]);
      const dir = _v[15].set(-s * Math.cos(this.yaw), 0.2, s * Math.sin(this.yaw)).addScaledVector(this._fwd(_v[16]), 0.5);
      const hit = this._hit(130, 60, 'garra', a.hitId, dir, { parry: 'melee', atkRef: a });
      if (a.prev) C.hitCapsule(a.prev, tip, 1.35, hit);
      C.hitCapsule(wr, tip, 1.2, hit);
      a.prev = (a.prev || new V3()).copy(tip);
      this.trailOn[k] = true;
    } else this.trailOn[k] = false;
    if (a.pf < 21 && f >= 21 && this.fx) { this.fx.audio.swing(this.center, true); this.fx.audio.hydraulic(this.center, 1.2); }
    if (f >= 55) {
      this.P.clawLeg[k] = 0;
      if (this.phase >= 2 && !a.opt.combo && this.tgt.alive && this.tgt.dist < 11 && Math.abs(this.tgt.ang) < 1.1) this.queue = { id: 'claw', combo: true, side: -s };
      return true;
    }
    return false;
  }

  // 3. Martelada sísmica: 0–30 ergue dianteiras; 31–45 queda; 46 contato e onda no solo; 47–80 recuperação
  _s_slam(a) {
    a.hitId = newHitId('martelada'); a.noLook = true;
    a.pt = this._l2w(0, GROUND, 6.3, new V3());
    a.st = { FL: this._w2l(this.legs.FL.foot, new V3()), FR: this._w2l(this.legs.FR.foot, new V3()) };
    a.landW = { FL: this._l2w(2.45, GROUND, 5.2, new V3()), FR: this._l2w(-2.45, GROUND, 5.2, new V3()) };
    const d = 46 / 60 / this.rate;
    a.teles = [this._tele({ pos: a.pt, r: 5.2, color: C_DANGER }, d), this._tele({ pos: a.pt, r: 22, inner: 20.6, color: C_WAVE }, d)];
    if (this.fx) this.fx.audio.hydraulic(this.center, 1.6);
  }
  _a_slam(a, f) {
    const T = this.T;
    let up;
    if (f < 31) { up = smooth(f / 30); T.rear = 0.42 * up; T.h = -0.3 * up; T.neckPitch = -0.3 * up; T.raise = 0.35 * up; this.tailLift = -0.4 * up; T.claws = -0.3 * up; T.jaw = 0.6 * up; }
    else if (f < 46) { const u = easeInCubic((f - 31) / 15); up = 1 - u; T.rear = lerp(0.42, -0.08, u); T.h = lerp(-0.3, -0.55, u); T.shiftZ = 0.9 * u; T.pitch = 0.1 * u; T.neckPitch = lerp(-0.3, 0.35, u); T.claws = 1; T.jaw = 0.8; this.fast.rear = 4.5; this.fast.h = 3.5; this.fast.shiftZ = 3; }
    else { const u = smooth((f - 46) / 34); up = 0; T.rear = -0.08 * (1 - u); T.h = -0.55 * (1 - u); T.shiftZ = 0.9 * (1 - u * 0.7); T.pitch = 0.1 * (1 - u); T.neckPitch = 0.35 * (1 - u); T.claws = 1 - u; }
    if (f < 46) for (const [k, s] of [['FL', 1], ['FR', -1]]) {
      const lift = _v[8].set(s * 2.2, 3.4, 2.2), land = _v[9].set(s * 2.45, GROUND, 5.2), p = _v[10];
      if (f < 31) p.lerpVectors(a.st[k], lift, up); else p.lerpVectors(lift, land, 1 - up);
      this._ovLocal(k, p, 1);
      if (f >= 45) (a.landW[k] = a.landW[k] || new V3()).copy(this.ov[k].p).setY(GROUND);
    }
    else for (const k of ['FL', 'FR']) this._ov(k, a.landW[k], 1);
    if (a.pf < 46 && f >= 46) {
      const C = this.ctx.combat;
      C.hitSphere(_v[11].copy(a.pt).setY(1.0), 5.2, this._hit(190, 110, 'impacto', a.hitId, _v[12].set(0, 1, 0).addScaledVector(this._fwd(_v[13]), 0.6)));
      this._wave({ c: a.pt, r0: 5, r1: 22, speed: 20, h: 1.1, dmg: 75, stab: 40, kind: 'onda', color: C_WAVE });
      if (this.fx) { const V = this.fx.vfx; V.dust(a.pt, 'stone', 40, 4, 1.4); V.ring(a.pt, 0xd8c8b0, 1, 9, 0.5); V.decal(a.pt, 7); V.sparksAt(_v[14].copy(a.pt).setY(0.4), UPV, 30, 0xffc070, 10); V.light(_v[14], 0xffa060, 30, 0.3, 26); this.fx.audio.slam(a.pt); }
      this._shake(0.85, a.pt);
    }
    return f >= 80;
  }

  // 4. Ondas de impacto: 0–35 núcleo carrega; 36–60 pulsos radiais telegrafados (rotas seguras/pular); 61–90 ventila
  _s_waves(a) {
    a.n = [0, 3, 4, 5][this.phase]; a.gap0 = this.r() * TAU; a.gh = 0.36; a.gaps = [a.gap0, a.gap0 + Math.PI];
    a.c = this._l2w(0, GROUND, 0.5, new V3());
    const d = 36 / 60 / this.rate;
    a.teles = [this._tele({ pos: a.c, r: 28, inner: 27.2, color: C_DANGER }, d, 0.5)];
    for (const g of a.gaps) a.teles.push(this._tele({ shape: 'rect', w: 3.6, len: 24, pos: _v[0].set(a.c.x + Math.sin(g) * 3.5, GROUND, a.c.z + Math.cos(g) * 3.5), yaw: g, color: C_SAFE }, d, 0.5 + a.n * 0.15));
    if (this.fx) this.fx.audio.charge(this.center, 0.6 / this.rate, 50);
  }
  _a_waves(a, f) {
    const T = this.T;
    if (f < 36) { const u = smooth(f / 35); T.h = -0.35 * u; T.petals = Math.max(T.petals, 0.45 * u); T.plates = 0.5 * u; this.charge = u; T.claws = 0.6 * u; }
    for (let i = 0; i < a.n; i++) {
      const F = 36 + i * 8;
      if (a.pf < F && f >= F) {
        this._wave({ c: a.c, r0: 3.5, r1: 28, speed: 19, h: 1.0, dmg: 58, stab: 28, kind: 'onda', color: C_ENERGY, gaps: a.gaps, gapHalf: a.gh });
        this.sp.h.impulse(-1.2); this._shake(0.22, a.c);
        if (this.fx) { this.fx.audio.explosion(a.c, 0.6); this.fx.vfx.light(this._corePos(_v[1]), 0xff3010, 26, 0.15, 24); }
      }
    }
    if (f >= 36 && f < 61) { T.h = -0.3; T.petals = Math.max(T.petals, 0.5); this.charge = 0.6; }
    if (f >= 61) { T.radiators = 0.85; if (this.fx && Math.random() < 0.6) for (const g of this.A.radiators) { const p = g.getWorldPosition(_v[2]); this.fx.vfx.steam(p, _v[3].set(Math.cos(this.yaw) * g.userData.s, 0.6, -Math.sin(this.yaw) * g.userData.s), 1.4); } }
    return f >= 90;
  }

  // 5. Raio do núcleo: 0–50 placas abrem e carga visível; 51–110 emissão (giro limitado); 111–145 resfriamento
  _s_beam(a) {
    a.yaw = this.tgt.yaw; a.pitch = 0.15; a.noLook = true;
    const c = this._corePos(_v[0]);
    a.tele = this._tele({ shape: 'rect', w: 2.2, len: 34, pos: _v[1].set(c.x, GROUND, c.z), yaw: a.yaw, color: C_DANGER, follow: (e) => { const cc = this._corePos(_v[2]); e.h.mesh.position.set(cc.x, GROUND + 0.07, cc.z); e.h.mesh.rotation.y = a.yaw; } }, 51 / 60 / this.rate);
    if (this.fx) { this.fx.audio.charge(c, 0.85 / this.rate, 55); this.fx.audio.hydraulic(c, 1.4); }
  }
  _a_beam(a, f, dt) {
    const T = this.T, core = this._corePos(_v[0]), tg = this.tgt;
    const dx = tg.center.x - core.x, dz = tg.center.z - core.z, hd = Math.hypot(dx, dz);
    const yawT = Math.atan2(dx, dz), pitchT = clamp(Math.atan2(core.y - tg.center.y, Math.max(1, hd)), -0.1, 0.6);
    T.raise = 0.45; T.neckPitch = -0.25; T.plates = 1;
    if (f < 51) {
      const u = f / 50; T.petals = smooth(u); T.h = -0.2 * u; this.charge = u; T.claws = 0.7 * u;
      a.yaw = moveTowardsAngle(a.yaw, yawT, 1.6 * dt); a.pitch = moveTowards(a.pitch, pitchT, 0.8 * dt);
      this._turnTo(a.yaw, 0.9 * this.rate);
      if (this.fx && Math.random() < 0.5 + u) this.fx.vfx.add.emit(_v[1].copy(core).add(_v[2].set((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3)), _v[3].subVectors(core, _v[1]).multiplyScalar(2.5), 0xff5020, 0.25, 0.4, { drag: 0.5 });
      return false;
    }
    if (f < 111) {
      const w = [0, 0.26, 0.26, 0.32][this.phase] * (1 - this.slow * 0.5);
      a.yaw = moveTowardsAngle(a.yaw, yawT, w * dt); a.pitch = moveTowards(a.pitch, pitchT, 0.25 * dt);
      this._turnTo(a.yaw, 0.6);
      T.petals = 1; T.h = -0.18 + Math.sin(this.t * 40) * 0.015; this.charge = 1;
      const dir = _v[4].set(Math.sin(a.yaw) * Math.cos(a.pitch), -Math.sin(a.pitch), Math.cos(a.yaw) * Math.cos(a.pitch));
      const o = this.beamA.copy(core).addScaledVector(dir, 0.6);
      const h = this.world.raycast(o, dir, 70, { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' });
      this.beamB.copy(o).addScaledVector(dir, h ? h.dist : 70);
      const slot = Math.floor((f - 51) / 12);
      if (slot !== a.slot) { a.slot = slot; a.hid = newHitId('raio'); }
      this.ctx.combat.hitCapsule(o, this.beamB, 0.95, this._hit(26, 10, 'energia', a.hid, dir));
      if (!this.beamOn) { this.beamOn = true; if (this.fx) this.fx.audio.beamLoop(true, core); this._shake(0.3); }
      if (this.fx && h) { const V = this.fx.vfx; if (Math.random() < 0.7) V.sparksAt(this.beamB, h.normal, 5, 0xffb070, 9); if (Math.random() < 0.12) V.decal(_v[5].copy(this.beamB).setY(GROUND), 1.6); if (Math.random() < 0.3) V.dust(this.beamB, 'stone', 2, 0.5, 1); V.light(this.beamB, 0xff4020, 10, 0.05, 10); }
      this._shake(0.04);
      return false;
    }
    if (this.beamOn) { this.beamOn = false; if (this.fx) this.fx.audio.beamLoop(false); }
    const u = smooth((f - 111) / 34); T.petals = 1 - u * 0.6; T.radiators = 1; T.raise = 0.45 * (1 - u); T.neckPitch = -0.25 * (1 - u);
    if (this.fx && Math.random() < 0.7) { this.fx.vfx.steam(core, this._fwd(_v[6]).setY(0.4), 1.5); for (const g of this.A.radiators) if (Math.random() < 0.5) this.fx.vfx.steam(g.getWorldPosition(_v[7]), _v[8].set(Math.cos(this.yaw) * g.userData.s, 0.6, -Math.sin(this.yaw) * g.userData.s), 1.2); }
    return f >= 145;
  }

  // 6. Chuva de mísseis: 0–35 compartimentos abrem; 36–65 lançamentos com áreas marcadas; 66–100 fecham
  _s_missiles(a) {
    a.n = this.phase === 2 ? 8 : 12; a.fired = 0; a.plan = [];
    if (this.fx) this.fx.audio.hydraulic(this.center, 1.5);
  }
  _plan(a) {
    // centro + anel com uma lacuna (rota de fuga); não cobre a arena inteira
    const tg = this.tgt, c = _v[0].copy(tg.pos).addScaledVector(tg.vel, 0.35); c.y = GROUND;
    const pts = [c.clone()], slots = 8, skip = (this.r() * slots) | 0, rot = this.r() * TAU, R = 5.6;
    for (let i = 0; i < slots; i++) if (i !== skip && i !== (skip + 1) % slots) pts.push(new V3(c.x + Math.sin(rot + i * TAU / slots) * R, GROUND, c.z + Math.cos(rot + i * TAU / slots) * R));
    for (const p of pts) { const dx = p.x - ARENA.c.x, dz = p.z - ARENA.c.z, d = Math.hypot(dx, dz); if (d > ARENA.plaza) { p.x = ARENA.c.x + dx / d * ARENA.plaza; p.z = ARENA.c.z + dz / d * ARENA.plaza; } }
    return pts;
  }
  _a_missiles(a, f) {
    const T = this.T;
    T.hatches = f < 66 ? smooth(f / 30) : 1 - smooth((f - 66) / 30); T.h = -0.15; T.neckPitch = 0.12;
    const iv = 30 / a.n;
    while (a.fired < a.n && f >= 36 + a.fired * iv) {
      if (a.fired === 0 || (a.n > 8 && a.fired === 7)) a.plan = this._plan(a);
      const i = a.fired++, tgtP = a.plan[(i % 7) % a.plan.length];
      const tube = this.A.missileTubes[i % this.A.missileTubes.length];
      const p0 = this.B.bones.spine1.localToWorld(_v[1].copy(tube).sub(REST.spine1)).clone();
      const p2 = tgtP.clone(), p1 = p0.clone().lerp(p2, 0.35); p1.y += 16;
      const dur = 1.35 + (i % 7) * 0.06;
      const m = { p0, p1, p2, t: 0, dur, hitId: newHitId('missil'), tele: this._tele({ pos: p2, r: 3.1, color: C_DANGER }, dur), mesh: this._missileMesh() };
      this.missiles.push(m);
      if (this.fx) { this.fx.audio.missile(p0); this.fx.vfx.sprite(p0, 0xff8040, 1.6, 0.12, 'star'); this.fx.vfx.light(p0, 0xff6a20, 12, 0.1, 12); }
    }
    return f >= 100;
  }
  _missileMesh() {
    if (!this._mGeo) {
      const g = new THREE.CylinderGeometry(0.16, 0.2, 1.2, 8).rotateX(Math.PI / 2);
      const n = new THREE.ConeGeometry(0.16, 0.45, 8).rotateX(Math.PI / 2).translate(0, 0, 0.82);
      this._mGeo = [g, n];
    }
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(this._mGeo[0], this.M.graphite), new THREE.Mesh(this._mGeo[1], this.M.emis));
    const fl = new THREE.Mesh(this._mGeo[1], this.M.coreHot); fl.scale.set(0.8, 0.8, 1.4); fl.rotation.y = Math.PI; fl.position.z = -0.4; grp.add(fl);
    this.scene.add(grp); return grp;
  }

  // 7. Área de supressão: 0–40 emissores ativam e a área aparece; 41–100 pulsos; 101–130 desativa
  _s_suppress(a) {
    a.c = this._l2w(0, GROUND, 0.5, new V3()); a.rIn = 6.5; a.rOut = 17;
    a.tele = this._tele({ pos: a.c, r: a.rOut, inner: a.rIn, color: C_DANGER }, 40 / 60 / this.rate, 61 / 60 / this.rate);
    if (this.fx) this.fx.audio.charge(this.center, 0.65 / this.rate, 90);
  }
  _a_suppress(a, f) {
    const T = this.T;
    this.emitK = f < 41 ? smooth(f / 40) : f < 101 ? 1 : 1 - smooth((f - 101) / 29);
    T.h = -0.25 * this.emitK; T.plates = 0.4 * this.emitK; T.claws = 0.5 * this.emitK; T.raise = 0.2 * this.emitK;
    for (const F of [41, 56, 71, 86]) if (a.pf < F && f >= F) {
      a.hid = newHitId('supressao');
      this._ringHit(a.c, a.rIn, a.rOut, 5, this._hit(45, 20, 'energia', a.hid, UPV), null, 0);
      if (this.fx) {
        const V = this.fx.vfx; V.ring(a.c, C_ENERGY, a.rIn, a.rOut, 0.3); V.wall(a.c, C_ENERGY, a.rOut - 0.5, a.rOut, 2.2, 0.3);
        for (const n of ['L', 'R']) for (let j = 0; j < 2; j++) { const e = this._emitter(n, _v[3]); const ang = this.r() * TAU, rr = lerp(a.rIn, a.rOut, this.r()); V.lightning(e.clone(), new V3(a.c.x + Math.sin(ang) * rr, 0.1, a.c.z + Math.cos(ang) * rr), 0xff5030, 0.2, 12, 0.6); }
        this.fx.audio.explosion(a.c, 0.4);
      }
      this._shake(0.12, a.c);
    }
    return f >= 130;
  }
  _emitter(n, out) { const s = n === 'L' ? 1 : -1; return this.B.bones['upper_' + n].localToWorld(out.set(s * 1.6, 0.05, 0.15)); }

  // 8. Pilares de energia: 0–40 marcações; 41–80 pilares emergem; 81–110 dissipação (espaços seguros entre eles)
  _s_pillars(a) {
    const c = this.tgt.pos.clone(); c.y = GROUND; const rot = this.r() * TAU;
    a.pts = [c];
    for (let i = 0; i < 6; i++) a.pts.push(new V3(c.x + Math.sin(rot + i * TAU / 6) * 7.8, GROUND, c.z + Math.cos(rot + i * TAU / 6) * 7.8));
    a.pts = a.pts.filter((p) => Math.hypot(p.x - ARENA.c.x, p.z - ARENA.c.z) < ARENA.plaza && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 4);
    a.teles = a.pts.map((p) => this._tele({ pos: p, r: 2.5, color: C_DANGER }, 41 / 60 / this.rate));
    if (this.fx) this.fx.audio.charge(this.center, 0.68 / this.rate, 70);
  }
  _a_pillars(a, f) {
    const T = this.T, u = f < 41 ? smooth(f / 40) : 1 - smooth((f - 80) / 30);
    T.h = -0.45 * u; T.claws = u; T.neckPitch = 0.4 * u; T.shiftZ = 0.2 * u; this.charge = 0.5 * u;
    if (a.pf < 41 && f >= 41) {
      const hold = (80 - 41) / 60 / this.rate, fade = (110 - 81) / 60 / this.rate;
      for (const p of a.pts) this.pillars.push(this._pillar(p, hold, fade));
      this._shake(0.35);
      if (this.fx) { this.fx.audio.explosion(this.center, 1.2); for (const p of a.pts) { this.fx.vfx.dust(p, 'stone', 12, 2, 1.4); this.fx.vfx.light(_v[0].copy(p).setY(2), C_ENERGY, 18, 0.25, 14); } }
    }
    return f >= 110;
  }
  _pillar(c, hold, fade) {
    const p = { c: c.clone(), r: 2.3, t: 0, hold, fade, hitId: newHitId('pilar'), cid: newHitId('pilar'), k: -1, mesh: null, mat: null };
    if (this.fx) {
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(C_ENERGY) }, uA: { value: 1 }, uT: { value: 0 } }, vertexShader: WALL_VS, fragmentShader: PILLAR_FS });
      const geo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); geo.translate(0, 0.5, 0);
      const m = new THREE.Mesh(geo, mat); m.position.copy(c); m.scale.set(p.r, 0.01, p.r); m.renderOrder = 7; this.scene.add(m);
      p.mesh = m; p.mat = mat;
    }
    return p;
  }

  // 9. Explosão do núcleo: 0–65 carga progressiva com placas abertas; 66 descarga; 67–120 recuperação vulnerável
  _s_nova(a) {
    a.fixedRate = true; a.hitId = newHitId('nova'); a.c = this._l2w(0, GROUND, 1.0, new V3()); a.noLook = true;
    a.tele = this._tele({ pos: a.c, r: 15, color: C_DANGER }, 66 / 60);
    this._warn('nova', 'EXPLOSÃO DO NÚCLEO · AFASTE-SE', '', 2.2);
    if (this.fx) { this.fx.audio.ui('critical'); this.fx.audio.charge(this.center, 1.1, 40); }
  }
  _a_nova(a, f) {
    const T = this.T;
    if (f < 66) {
      const u = f / 65;
      T.plates = 1; T.petals = 1; T.radiators = 0.6; T.h = -0.6 * smooth(u); T.raise = 0.2; T.neckPitch = -0.15; T.claws = 1; this.charge = u; this.glowK = 1 + u;
      if (Math.floor(a.pf / 15) !== Math.floor(f / 15) && this.fx) { this.fx.vfx.ring(a.c, C_ENERGY, 15, 2, 0.4); this.fx.vfx.light(this._corePos(_v[0]), 0xff3010, 20 + 40 * u, 0.2, 30); }
      if (this.fx) this.fx.vfx.embers(this._corePos(_v[1]), 0xff5020, Math.round(1 + u * 4), 2.5, 2);
      this._shake(0.03 + u * 0.06);
      return false;
    }
    if (a.pf < 66) {
      const c = this._corePos(_v[2]);
      this.ctx.combat.explode(new V3(a.c.x, 1.6, a.c.z), 15, 300 * this.dm, 150, this.team, a.hitId, this);
      if (this.fx) { const V = this.fx.vfx; V.explosion(c, 6, 0xff3010); V.wall(a.c, C_ENERGY, 2, 16, 4, 0.55); V.ring(a.c, 0xffd0a0, 1, 18, 0.6); V.light(c, 0xff4020, 120, 0.6, 60); this.fx.audio.explosion(c, 3); }
      this._shake(1.0); this.glowK = 1; this.temp += 25;
    }
    const u = smooth((f - 66) / 54);
    T.petals = 1; T.radiators = 1; T.h = -0.85 * (1 - u * 0.8); T.neckPitch = 0.5 * (1 - u); T.jaw = 0.3 * (1 - u);
    if (this.fx && Math.random() < 0.6) this.fx.vfx.steam(this._corePos(_v[3]), this._fwd(_v[4]).setY(0.5), 1.6);
    return f >= 120;
  }

  // 10. Rugido de dominância: 0–25 pescoço eleva e mandíbula abre; 26–55 pulso e vibração; 56–80 retorno
  _s_roar(a) { a.noLook = true; if (this.fx) this.fx.audio.hydraulic(this.center, 1.2); }
  _a_roar(a, f) {
    const T = this.T;
    let u;
    if (f < 26) { u = smooth(f / 25); T.jaw = u; }
    else if (f < 56) { u = 1; T.jaw = 1 + Math.sin(this.t * 70) * 0.06; T.plates = 0.6 + Math.sin(this.t * 40) * 0.15; }
    else { u = 1 - smooth((f - 56) / 24); T.jaw = u; }
    T.raise = 0.85 * u; T.neckPitch = -0.35 * u; T.h = 0.22 * u; T.rear = 0.12 * u; this.tailLift = 0.6 * u;
    if (a.pf < 26 && f >= 26) {
      this._roarFx(30, 62);
      if (this.phase === 3) { this.rage = 10; this.temp = Math.max(20, this.temp - 15); this._warn('rage', 'INVOKAR ENFURECIDO', '', 1.6); }
    }
    return f >= 80;
  }

  // Salto (deslocamento da folha): impulso traseiro, aterrissagem dianteira amortecida e traseira acompanha
  _s_leap(a) {
    const tg = this.tgt, d = Math.max(0, tg.dist - 7);
    a.p0 = this.pos.clone(); a.p1 = new V3(this.pos.x + Math.sin(tg.yaw) * d, GROUND, this.pos.z + Math.cos(tg.yaw) * d);
    const dx = a.p1.x - ARENA.c.x, dz = a.p1.z - ARENA.c.z, L = Math.hypot(dx, dz); if (L > ARENA.r - 1) { a.p1.x = ARENA.c.x + dx / L * (ARENA.r - 1); a.p1.z = ARENA.c.z + dz / L * (ARENA.r - 1); }
    a.fl = 57; a.yaw = Math.atan2(a.p1.x - a.p0.x, a.p1.z - a.p0.z); a.hitId = newHitId('salto'); a.noLook = true;
    const lp = _v[0].set(a.p1.x + Math.sin(a.yaw) * 3, GROUND, a.p1.z + Math.cos(a.yaw) * 3);
    a.tele = this._tele({ pos: lp, r: 5.5, color: C_DANGER }, (21 + a.fl) / 60 / this.rate);
    a.land = -1;
  }
  _a_leap(a, f, dt) {
    const T = this.T;
    if (f < 21) { const u = smooth(f / 20); T.h = -0.8 * u; T.pitch = -0.08 * u; this.tailLift = 0.4 * u; T.neckPitch = 0.2 * u; this._turnTo(a.yaw, 2.2 * this.rate); return false; }
    if (a.pf < 21) {
      a.st = {}; for (const k of LEGS) a.st[k] = this._w2l(this.legs[k].foot, new V3());
      this.yaw = a.yaw; this._shake(0.3);
      if (this.fx) { this.fx.audio.hydraulic(this.center, 2); for (const k of ['HL', 'HR']) this.fx.vfx.dust(this.legs[k].planted, 'stone', 16, 1.5, 1); }
    }
    const u = clamp01((f - 21) / a.fl);
    if (a.land < 0) {
      this.pos.lerpVectors(a.p0, a.p1, u); this.lift = 4 * 4.2 * u * (1 - u);
      this.vel.subVectors(a.p1, a.p0).multiplyScalar(this.rate * 60 / a.fl); this.vel.y = 0; this.drive = true;
      T.pitch = lerp(-0.2, 0.18, u); T.flex = lerp(-0.18, 0.12, u); T.h = lerp(-0.4, 0.1, Math.min(1, u * 3)); this.tailLift = lerp(0.5, -0.2, u); T.neckPitch = lerp(-0.1, 0.3, u);
      for (const k of LEGS) {
        const s = SIDE[k], fr = k[0] === 'F';
        const tuck = _v[1].set(s * (fr ? 2.4 : 2.1), (fr ? 1.6 : 1.9), fr ? 4.1 : -3.9);
        const rest = _v[2].set(FOOT_REST[k].x, 0, FOOT_REST[k].z);
        const p = _v[3];
        const k0 = smooth(Math.min(1, u * 4));
        p.lerpVectors(a.st[k], tuck, k0);
        const landU = fr ? smooth((u - 0.7) / 0.3) : smooth((u - 0.8) / 0.2);
        if (landU > 0) p.lerp(rest, landU);
        const w = this._l2w(p.x, 0, p.z, _v[4]);
        w.y = landU > 0 ? lerp(p.y + this.lift, GROUND, landU) : p.y + this.lift;
        this._ov(k, w, 1);
      }
      if (u >= 1) {
        a.land = f; this.lift = 0; this.vel.set(0, 0, 0);
        for (const k of LEGS) this._release(k);
        const C = this.ctx.combat, lp = this._l2w(0, 1, 3, _v[5]);
        C.hitSphere(lp, 5.5, this._hit(150, 95, 'impacto', a.hitId, _v[6].set(0, 1, 0)));
        this._shake(0.75, lp);
        if (this.fx) { const V = this.fx.vfx; V.dust(lp.setY(GROUND), 'stone', 40, 4.5, 1.2); V.ring(lp, 0xd8c8b0, 1, 10, 0.5); V.decal(lp, 6); this.fx.audio.slam(lp); }
        this.sp.h.impulse(-2.5);
      }
      return false;
    }
    const r = clamp01((f - a.land) / 36); T.h = -0.7 * (1 - smooth(r)); T.neckPitch = 0.3 * (1 - r);
    return f - a.land >= 36;
  }

  // ---------- render (interpolado) ----------
  render(alpha, dt) {
    const P = this.P;
    P.pos.lerpVectors(this.prevPos, this.pos, alpha); P.pos.y += lerp(this.prevLift, this.lift, alpha);
    P.yaw = this.prevYaw + angleDiff(this.prevYaw, this.yaw) * alpha;
    for (const k of LEGS) P.feet[k].lerpVectors(this.feetPrev[k], this.feetCur[k], alpha);
    this.rig.apply(P); this._lever();
    // emissivos: núcleo, olhos, linhas de energia (fase), carga
    const M = this.M, A = this.A, t = this.t, ck = this.coreK, ex = clamp01(P.petals);
    const heat = clamp01((this.temp - 60) / 40);
    M.core.emissiveIntensity = (3 + 3 * ex + 10 * this.charge + Math.sin(t * 6) * 0.8) * ck;
    A.coreHot.scale.setScalar(0.7 + 0.6 * this.charge + 0.1 * Math.sin(t * 9));
    A.coreLight.intensity = (6 + 30 * ex + 140 * this.charge) * ck;
    A.coreRings[0].rotation.z += dt * (1.2 + this.charge * 9); A.coreRings[1].rotation.z -= dt * (0.9 + this.charge * 7);
    M.eye.emissiveIntensity = 6 * this.eyes * (1 + this.charge * 0.5);
    M.mouth.emissiveIntensity = (1.5 + 2.5 * P.jaw) * ck;
    M.emis.emissiveIntensity = (1.4 + 0.35 * this.phase + heat * (0.6 + 0.4 * Math.sin(t * 13))) * this.glowK * Math.max(0.15, ck);
    // feixe e arcos das garras
    if (this.fx) {
      const V = this.fx.vfx;
      if (this.beamOn) { if (!this.beam) this.beam = V.beam(0xff3010); this.beam.set(this.beamA, this.beamB, 0.42 + Math.random() * 0.12); }
      else if (this.beam) this.beam.hide();
      for (const k of ['FL', 'FR']) if (this.trailOn[k]) { const b = this.B.bones['paw_' + k.slice(1)]; V.trail('ivk' + k, 0xff5020).push(b.getWorldPosition(_v[1]), b.localToWorld(_v[2].copy(TIP[k])), V.time); }
      if (this.emitK > 0.05 && Math.random() < this.emitK) for (const n of ['L', 'R']) V.add.emit(this._emitter(n, _v[3]), _v[4].set((Math.random() - 0.5), Math.random() * 1.5, (Math.random() - 0.5)), 0xff4020, 0.5 * this.emitK, 0.25, { bright: 2 });
    }
  }

  dispose() {
    this.scene.remove(this.B.root);
    this.B.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    for (const m of Object.values(this.M)) m.dispose();
    for (const c of [this.cols.body, ...this.cols.legs]) this.world.removeCollider(c);
    for (const e of this.teles) this._killTele(e);
    for (const w of this.waves) if (w.mesh) { this.scene.remove(w.mesh); w.mat.dispose(); }
    for (const m of this.missiles) { if (m.mesh) this.scene.remove(m.mesh); this._killTele(m.tele); }
    for (const p of this.pillars) if (p.mesh) { this.scene.remove(p.mesh); p.mat.dispose(); }
    if (this._mGeo) for (const g of this._mGeo) g.dispose();
    if (this.beam) this.beam.kill();
    if (this.fx) this.fx.audio.beamLoop(false);
    this.teles = []; this.waves = []; this.missiles = []; this.pillars = [];
  }
}

function bez(a, b, c, t, out) { const u = 1 - t; return out.set(u * u * a.x + 2 * u * t * b.x + t * t * c.x, u * u * a.y + 2 * u * t * b.y + t * t * c.y, u * u * a.z + 2 * u * t * b.z + t * t * c.z); }
// distância ao longo de dir (XZ) até sair do círculo (centro c, raio R)
function rayCircle(p, dir, c, R) {
  const ox = p.x - c.x, oz = p.z - c.z, b = ox * dir.x + oz * dir.z, cc = ox * ox + oz * oz - R * R;
  const disc = b * b - cc; if (disc < 0) return 0;
  return Math.max(0, -b + Math.sqrt(disc));
}
