// Robô controlável (CharacterController + estado de ações + equipamento + dano). Simulação fixa a 60 Hz.
// Ordem por tick (guia 04): entrada -> contatos -> estado e pose-alvo -> trajetória/colisão -> animador (IK)
// -> leitura da pose (varredura de arma, disparo pela boca real) -> sistemas internos -> eventos.
import * as THREE from 'three';
import { V3, Q, clamp, lerp, smooth, damp, angleDiff, moveTowardsAngle, sampleKeys, DEG, yawFromDir, basisQuat } from '../core/math.js';
import { MechRig } from '../mech/rig.js';
import { MechAnimator } from '../mech/animator.js';
import { Ragdoll } from '../physics/ragdoll.js';
import { GRAVITY } from '../physics/world.js';
import { buildWeapon } from '../mech/weapons3d.js';
import { BLADE, ABILITY, BLADE_CHAIN } from '../mech/actions.js';
import { RELOAD, phaseAt } from '../mech/reload.js';
import { derive } from '../data/chassis.js';
import { WEAPON_BY_ID, UNARMED, moduleEffects } from '../data/equipment.js';
import { comboFor, authFrame, CONTACT, UNARMED_TIMING, COMBO_RESET, BUFFER_TICKS } from '../mech/unarmed.js';
import { EMOTES, IDLES, IDLE_START, IDLE_REPEAT } from '../mech/emotes.js';
import { FINISHERS, FINISHERS_SPECIAL } from '../mech/finisher.js';
import { PERFECT, parryable, COUNTER_RANGE, REVERSAO, REVERSAO_ESP, BLADE_COUNTER, RIFLE_COUNTER, CANNON_COUNTER } from '../mech/counter.js';
import { InternalSystems, PART_GROUPS, conditionBand } from './systems.js';
import { CoreController } from './cores.js';
import { newHitId } from './combat.js';
// impacto leve (tiro de drone 14, choque 10): acumula desequilíbrio, mas sozinho não derruba
const LIGHT_STAB = 18;
// giro no lugar (guia: cabeça/sensores e tronco orientam primeiro, depois quadril e pés reposicionam).
// minAngle: desvio mínimo do comando para girar parado em vez de sair andando; lead: só o tronco gira;
// hold: tempo segurando o joystick para começar a andar (toque curto apenas gira); walkAngle: já de frente o
// bastante para sair andando no fim do giro
const PIVOT = { minAngle: 50 * DEG, lead: 0.15, hold: 0.22, walkAngle: 40 * DEG, still: 0.8 };

const UPV = new V3(0, 1, 0);
const _v = Array.from({ length: 18 }, () => new V3());
// vetores exclusivos do controle (direção do joystick e da mira): funções auxiliares chamadas no meio do tick
// (trava de alvo, ações) usam _v e não podem sobrescrever a direção desejada
const _wish = new V3(), _chest = new V3(), _aimDir = new V3(), _lk = [new V3(), new V3()];
const _q = new Q();
// guarda das armas: soquete e transformação local (arma: +Z frente, +Y dorso)
// dir: para onde aponta a arma (+Z); up: dorso da arma (+Y). Lado fino da arma voltado para o corpo.
const STOW = {
  lamina: { socket: 'stowHip', dir: [-0.06, -0.78, -0.62], up: [0, 0.62, -0.78] },
  fuzil: { socket: 'stowBack', dir: [-0.3, 0.95, 0], up: [0.95, 0.3, 0] },
  canhao: { socket: 'stowBack2', dir: [0.35, 0.94, 0], up: [-0.94, 0.35, 0] },
};
for (const st of Object.values(STOW)) {
  const d = new V3(...st.dir).normalize(), u = new V3(...st.up); u.addScaledVector(d, -u.dot(d)).normalize();
  st.q = basisQuat(new V3(0, 0, 1), new V3(0, 1, 0), d, u, new Q());
}
// troca de arma: destrava -> recolhe/encaixa -> busca -> trava confirmada -> prepara mira
const SWAP = { frames: 48, stow: 17, grab: 31, lock: 41 };
const DASH = { orient: 3, impulse: 8, travel: 16, frames: 25 };
const HURT = [
  ['pelvis', null, 0.3, 'torso'], ['spine2', null, 0.3, 'torso'], ['chest', null, 0.36, 'torso'], ['head', null, 0.22, 'cabeca'],
  ['upperArm_L', 'foreArm_L', 0.15, 'braco_L'], ['foreArm_L', 'hand_L', 0.14, 'braco_L'], ['upperArm_R', 'foreArm_R', 0.15, 'braco_R'], ['foreArm_R', 'hand_R', 0.14, 'braco_R'],
  ['thigh_L', 'shin_L', 0.17, 'perna_L'], ['shin_L', 'foot_L', 0.15, 'perna_L'], ['thigh_R', 'shin_R', 0.17, 'perna_R'], ['shin_R', 'foot_R', 0.15, 'perna_R'],
];

let _scorched = null;
function scorchedMat() {
  if (!_scorched) _scorched = new THREE.MeshStandardMaterial({ color: 0x2e2a27, roughness: 0.86, metalness: 0.45, emissive: 0x220800, emissiveIntensity: 0.25 });
  return _scorched;
}

export class MechActor {
  constructor(o) {
    const { ch, core, loadout, world, scene } = o;
    this.ch = ch; this.coreDef = core; this.world = world; this.scene = scene; this.settings = o.settings || {};
    this.uid = o.uid || 'player'; this.team = o.team || 'player'; this.alive = true; this.isPlayer = this.team === 'player';
    this.stats = derive(ch);
    this.mods = moduleEffects(loadout.modules || []);
    this.sys = new InternalSystems(this.stats, this.mods, core.id);
    this.coreCtl = new CoreController(this, core);
    this.rig = new MechRig(ch, core);
    scene.add(this.rig.root);
    this.anim = new MechAnimator(this.rig, world);
    this.rd = new Ragdoll(this.rig, world);
    this.mass = ch.mass + (this.mods.mass || 0);
    this.radius = 0.42 * this.rig.scale; this.height = 2.4 * this.rig.scale; this.stepUp = 0.4;
    // armas: cada uma montada uma vez e trocada entre mão e soquete (sem materializar)
    this.weapons = loadout.weapons.map((id) => {
      const def = WEAPON_BY_ID[id]; const w = buildWeapon(def);
      w.cooldown = 0; w.fired = false; w.heatVis = 0;
      w.ammo = def.ammo ?? Infinity; w.reloadF = null; w.cellAt = 'weapon';   // cargas preservadas por arma
      w.group.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      return w;
    });
    // desarmado: sempre no fim do ciclo (desarmado → lâmina → fuzil → canhão); sem malha, mãos livres
    this.weapons.push({ def: UNARMED, unarmed: true, group: new THREE.Group(), cooldown: 0, fired: false, heatVis: 0, inHand: false, update() {} });
    this.wi = 0;
    this.weapons.forEach((w, i) => (i === this.wi ? this._toHand(w) : this._toStow(w)));
    // armas também têm cápsulas: lâmina não atravessa o próprio corpo; guardadas não atravessam os membros
    for (const w of this.weapons) if (!w.unarmed) this.anim.selfCol.addWeapon(w);
    // estado do animador (S)
    this.S = {
      pos: (o.spawn || new V3()).clone(), vel: new V3(), yaw: o.yaw || 0, grounded: true, mode: 'ground',
      moveMag: 0, moveDir: new V3(0, 0, 1), jump: null, dash: null, defending: false, braceFeet: false, stagger: 0, torsoLead: 0, turnYaw: null, pivot: null,
      aiming: false, locked: false, aimDir: new V3(0, 0, 1), action: null, actionSpine: null, actionPelvis: 0, actionPelvisYaw: 0, actionShift: 0,
      landImpact: 0, recoil: 0, charge: 0, weapon: null, airTuck: 0.5, preContact: 0, correctiveStep: null, headLook: 0,
      unarmed: false, guard: false, strike: null, strikeTail: null, actionSway: 0,
    };
    this.spawn = this.S.pos.clone(); this.spawnYaw = this.S.yaw;
    this.groundMat = 'stone'; this.groundCol = null; this.groundN = new V3(0, 1, 0);
    this.act = null; this.comboQueued = false; this.comboIndex = 0;
    this.cutIdx = 0; this.cutLastT = -9; this.comboIdx = 0; this.comboLastT = -9; this.atkBuf = null; this.strikeTail = null; this.strikeHit = { a: new V3(), b: new V3(), pa: new V3(), pb: new V3(), valid: false, hitId: null }; this.attackHeldT = 0; this.heavyArmed = false;
    // defesa perfeita (cap. 19): tick da última pressão válida, antispam e token de oportunidade
    this.tk = 0; this.parryArm = null; this.lastPressTk = -999; this.lastParryOk = false; this._defHeld = false; this.counterTok = null;
    // emote manual e idle longo (cap. 20)
    this.emoteCd = 0; this.idleT = 0; this.idleNext = IDLE_START[0] + Math.random() * (IDLE_START[1] - IDLE_START[0]);
    this.dash = null; this.dashCd = 0; this.airDashUsed = false;
    this.jump = null; this.landT = 1; this.airT = 0; this.peakVy = 0;
    this.raise = 0; this.raiseHold = 0; this.cannon = null;
    this.balance = 0; this.balanceT = 0; this.stagger = 0; this.armorT = 0; this.poiseT = 0;
    this.hitMemo = new Map();
    this.lock = null; this.lockAcq = 0;
    this.slow = 0; this.slowT = 0;
    this.extraHeat = 0; this.inWater = false;
    this.events = [];
    this.time = 0; this.combatT = 0;
    this.dead = false; this.boot = { t: 0, dur: 3.0 }; this.shutdown = null;
    this.interactTarget = null; this.finishTarget = null;
    this.blade = { a: new V3(), b: new V3(), pa: new V3(), pb: new V3(), valid: false, hitId: null };
    this.hurt = HURT.map(([a, b, r, part]) => ({ a, b, r: r * this.rig.scale, part, c: new V3() }));
    this.feet = this.S.pos; this.center = new V3(); this.lockPoint = new V3();
    this.damageLook = Object.fromEntries(PART_GROUPS.map((g) => [g, 'normal']));
    this._partsByGroup = this.rig.partsByGroup();
    for (const p of this.rig.parts) p.mesh.userData.baseMat = p.mesh.material;
    this.fireQueued = null; this.aimPoint = new V3();
    this._emisBase = this.rig.mats.emis.emissiveIntensity; this._visorBase = this.rig.mats.visor.emissiveIntensity;
    this._power = 0;
    this._setPower(0);
    this.anim.resetFeet(this.S);
  }
  get weapon() { return this.weapons[this.wi]; }
  forward(out = new V3()) { return out.set(Math.sin(this.S.yaw), 0, Math.cos(this.S.yaw)); }
  _toHand(w) { if (w.unarmed) { w.inHand = false; return; } const g = this.rig.bones.grip_R; g.add(w.group); w.group.position.set(0, 0, 0); w.group.quaternion.copy(w.rws); w.inHand = true; }
  _toStow(w) {
    if (w.unarmed) { w.inHand = false; return; }
    const st = STOW[w.def.id]; const s = this.rig.sockets[st.socket] || this.rig.sockets.stowBack;
    s.add(w.group); w.group.position.set(0, 0, 0); w.group.quaternion.copy(st.q); w.inHand = false;
  }
  _weaponState() {
    const w = this.weapon; if (!w || !w.inHand) return null;
    if (!this._ws || this._ws.def !== w.def) this._ws = { def: w.def, obj: w.group, gripOffset: this.rig.bones.grip_R.position.clone(), rws: w.rws, gripL: w.gripL };
    return this._ws;
  }

  // ================= tick fixo =================
  tick(dt, inp, ctx) {
    this.time += dt; this.tk++; this.extraHeat = 0;
    const S = this.S;
    this.armorT = Math.max(0, this.armorT - dt); this.combatT = Math.max(0, this.combatT - dt);
    for (const w of this.weapons) { w.cooldown = Math.max(-1 / 60, w.cooldown - dt); w.fired = false; }
    this.dashCd = Math.max(0, this.dashCd - dt);
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    this.coreCtl.tick(dt, ctx);
    // balanço: recupera após breve intervalo
    // equilíbrio volta rápido: 0,35 s sem impacto e os giroscópios recuperam 40/s
    this.balanceT += dt; if (this.balanceT > 0.35) this.balance = Math.max(0, this.balance - 40 * dt * this.sys.stabilityMul);
    this.poiseT = Math.max(0, this.poiseT - dt);
    this.stagger = Math.max(0, this.stagger - dt * 2.2); S.stagger = this.stagger;

    if (S.mode === 'ragdoll') this._ragdollTick(dt);
    else if (S.mode === 'recover') this._recoverTick(dt);
    else if (this.boot) this._bootTick(dt);
    else this._controlTick(dt, inp || {}, ctx);

    S.weapon = this._weaponState();
    this.anim.tick(dt, S);
    this._postPose(dt, inp || {}, ctx);
    // sistemas internos
    const hs = Math.hypot(S.vel.x, S.vel.z);
    this.sys.inWater = this.inWater;
    this.sys.tick(dt, { running: S.mode === 'ground' ? clamp(hs / this.stats.runSpeed, 0, 1.2) : 0, defending: S.defending, inCombat: this.combatT > 0, extraHeat: this.extraHeat, airThrust: !S.grounded && this.mods.airControl });
    this.sys.setDrain('giroscopio', this.mods.gyroDrain && this.balance > 5 ? this.mods.gyroDrain : 0);
    this.sys.setDrain('coprocessador', this.mods.cpuDrain && this.lock ? this.mods.cpuDrain : 0);
    for (const e of this.sys.drainEvents()) this._sysEvent(e);
    for (const e of this.anim.events) this.events.push({ ...e, anim: true });
    if (this.sys.hp <= 0 && !this.dead) this._die();
    if (S.pos.y < -25) this._respawn();
  }

  // ---------- inicialização: núcleo -> circuitos -> sensores -> pressão -> postura ----------
  _bootTick(dt) {
    const B = this.boot, S = this.S; B.t += dt;
    const k = B.t / B.dur;
    const ph = k < 0.2 ? 'nucleo' : k < 0.4 ? 'circuitos' : k < 0.6 ? 'sensores' : k < 0.8 ? 'pressao' : 'postura';
    if (ph !== B.phase) { B.phase = ph; this.events.push({ type: 'boot', phase: ph }); }
    this.sys.pressure = 100 * smooth((k - 0.6) / 0.2);
    const posture = smooth((k - 0.78) / 0.22);
    S.actionPelvis = -0.22 * (1 - posture); S.actionSpine = [0.35 * (1 - posture), 0, 0];
    S.headLook = 0.55 * (1 - smooth((k - 0.4) / 0.25));
    S.vel.set(0, 0, 0); S.moveMag = 0;
    if (B.t >= B.dur) { this.boot = null; this.sys.pressure = 100; S.actionPelvis = 0; S.actionSpine = null; S.headLook = 0; this.events.push({ type: 'boot', phase: 'pronto' }); }
  }
  _setPower(p) {
    this._power = p;
    const m = this.rig.mats;
    m.emis.emissiveIntensity = this._emisBase * p;
    m.visor.emissiveIntensity = this._visorBase * clamp(p * 1.4 - 0.2, 0, 1.2);
  }

  // ---------- controle no chão/ar ----------
  _controlTick(dt, inp, ctx) {
    const S = this.S, sys = this.sys, ch = this.ch, g = ch.gait;
    // ---- direção desejada relativa à câmera ----
    const cy = Math.cos(inp.camYaw || 0), sy = Math.sin(inp.camYaw || 0);
    const mx = inp.move ? inp.move.x : 0, my = inp.move ? inp.move.y : 0;
    let mag = Math.min(1, Math.hypot(mx, my));
    if (mag < 0.12) mag = 0;
    const wish = _wish.set(sy * my - cy * mx, 0, cy * my + sy * mx);
    if (wish.lengthSq() > 1e-6) wish.normalize(); else wish.set(0, 0, 0);
    if (inp.walk) mag = Math.min(mag, ch.gait.walkFrac + 0.05);
    // ---- mira / travamento ----
    if (inp.aimPoint) this.aimPoint.copy(inp.aimPoint);
    if (inp.lockPressed) this._toggleLock(ctx, inp);
    this._updateLock(dt, ctx);
    const chest = this.rig.bones.chest.getWorldPosition(_chest);
    const aimDir = _aimDir;
    if (this.lock && this.lockAcq >= 1) aimDir.subVectors(this.lock.lockPoint, chest);
    else aimDir.subVectors(this.aimPoint, chest);
    if (aimDir.lengthSq() < 0.01) this.forward(aimDir);
    aimDir.normalize();
    S.locked = !!this.lock && this.lockAcq >= 1;
    // ---- defesa ----
    const canDefend = !this.act || this.act.kind === 'ranged' || this.act.kind === 'reload' || (this.act.kind === 'strike' && this.act.frame >= this.act.atk);
    if (inp.defend && this.act && this.act.kind === 'strike' && canDefend) this._endAction(true);
    if (inp.defend && this.act && this.act.kind === 'reload' && !this.dash) this._endAction(true);   // defesa interrompe a recarga (fase preservada)
    const wantDef = !!inp.defend && canDefend && !this.dash;
    if (wantDef && !S.defending) this.events.push({ type: 'defend', on: true });
    // nova pressão abre a janela perfeita; manter não repete; pressão que falhou bloqueia por `spam` ticks
    const dHeld = !!inp.defend;
    if (dHeld && !this._defHeld && wantDef) { const ok = this.tk - this.lastPressTk >= PERFECT.spam || this.lastParryOk; this.parryArm = ok ? this.tk : null; this.lastPressTk = this.tk; this.lastParryOk = false; }
    this._defHeld = dHeld;
    S.defending = wantDef;
    // ---- ações ----
    this._actions(dt, inp, ctx, aimDir, wish, mag);
    // ---- trajetória ----
    const act = this.act;
    let speed = this.stats.runSpeed * sys.speedMul * this.coreCtl.moveMul() * (1 - this.slow);
    this.anim.stanceK = this.coreCtl.stanceMul();   // Aegiron amplia a base
    if (this.inWater) speed *= this.mods.waterPenalty ? 0.8 : 0.6;
    const aimingNow = !!inp.aim || this.raiseHold > 0 || !!this.cannon;
    S.aiming = aimingNow;
    if (aimingNow) speed *= this.weapon.def.kind === 'cannon' ? 0.5 : 0.62;
    if (S.defending) speed *= 0.38;
    if (this.cannon) speed *= 0.35;
    let moveScale = 1;
    if (act) moveScale = act.kind === 'blade' ? (act.name === 'heavy' ? 0 : BLADE[act.name].chain ? 0.85 : 0.18) : act.kind === 'reload' ? (act.R.brace ? 0.7 : 0.92) : act.kind === 'strike' ? (act.def.kind === 'kick' ? 0.45 : 0.9) : act.kind === 'swap' ? 0.7 : act.kind === 'ability' ? 0.3 : act.kind === 'interact' || act.kind === 'emote' || act.kind === 'idle' || act.kind === 'finisher' ? 0 : act.kind === 'counter' ? (act.v === 'rifle' ? 0.3 : 0) : 1;
    if (this.jump && this.jump.phase === 'prep') moveScale *= 0.6;
    if (this.landT < 0.25) moveScale *= this.landT < 0.09 ? 0.35 : 0.7;
    if (this.stagger > 0.3) moveScale *= 0.3;
    // orientação
    const strafe = S.aiming || S.locked || S.defending;
    let faceYaw = S.yaw;
    if (act && act.kind === 'blade') { if (S.locked && act.frame < 12) faceYaw = yawFromDir(aimDir); else if (mag > 0 && act.frame < 6) faceYaw = yawFromDir(wish); }
    else if (act && act.kind === 'strike') { if (S.locked) faceYaw = yawFromDir(aimDir); else if (mag > 0) faceYaw = yawFromDir(wish); }
    if (act && act.kind === 'finisher') faceYaw = act.committed ? S.yaw : yawFromDir(_v[9].subVectors(act.F.face && act.target.finisherFace ? act.target.finisherFace(act.F.face(act.frame), _v[15]) : act.target.base || act.target.center, S.pos).setY(0));   // finalização: alvo reservado
    else if (act && (act.kind === 'counter' || act.counter) && act.target.alive) faceYaw = yawFromDir(_v[9].subVectors(act.target.lockPoint || act.target.center, S.pos).setY(0));   // contra: alvo reservado
    else if (strafe) faceYaw = yawFromDir(aimDir);
    else if (mag > 0) faceYaw = yawFromDir(wish);
    // ---- giro no lugar: tronco antes, pernas depois; toque curto só gira ----
    this.holdT = mag > 0 ? (this.holdT || 0) + dt : 0;
    const hsp = Math.hypot(S.vel.x, S.vel.z);
    const pivotOk = S.grounded && S.mode === 'ground' && !act && !strafe && !this.dash && !this.jump && this.stagger < 0.3 && !this.boot;
    let P = this.pivot;
    if (P && !pivotOk) P = this.pivot = null;
    const wantYaw = mag > 0 ? yawFromDir(wish) : null;
    if (pivotOk && wantYaw != null) {
      const off = Math.abs(angleDiff(S.yaw, wantYaw));
      if (!P && hsp < PIVOT.still && off > PIVOT.minAngle) { P = this.pivot = { yaw: wantYaw, t: 0, off0: off, dir: Math.sign(angleDiff(S.yaw, wantYaw)) || 1 }; this.events.push({ type: 'servo', strength: 0.45 }); }
      else if (P) P.yaw = wantYaw;   // segue o joystick durante o giro
    }
    S.torsoLead = 0; S.turnYaw = null;
    if (P) {
      P.t += dt;
      const off = Math.abs(angleDiff(S.yaw, P.yaw));
      faceYaw = P.t < PIVOT.lead ? S.yaw : P.yaw;           // 1) só tronco/cabeça; 2) quadril e pés
      S.torsoLead = 1; S.turnYaw = P.yaw;
      // anda só com o comando mantido e o corpo quase de frente; senão gira no lugar
      if (!(mag > 0 && this.holdT >= PIVOT.hold && off < PIVOT.walkAngle && P.t >= PIVOT.lead)) moveScale = 0;
      if (P.t >= PIVOT.lead && off < 2 * DEG) { this.pivot = null; S.torsoLead = 0.6; }
    } else if (wantYaw != null && !strafe && Math.abs(angleDiff(S.yaw, wantYaw)) > 60 * DEG) {
      // inversão em movimento: o tronco antecipa o giro enquanto o quadril freia e vira
      S.torsoLead = 1; S.turnYaw = wantYaw;
    }
    S.pivot = this.pivot ? (this.pivot.t < PIVOT.lead ? 'lead' : 'turn') : null;
    const turnRate = g.turnRate * DEG * (S.grounded ? 1 : 0.45) * (act && (act.kind === 'counter' || act.counter || act.kind === 'finisher') ? 1.8 : act && act.kind === 'blade' ? 0.6 : 1);
    S.yaw = moveTowardsAngle(S.yaw, faceYaw, turnRate * dt);
    // velocidade alvo: virar antes de acelerar em direção oposta (sem rotação instantânea do modelo)
    const align = strafe ? 1 : 0.3 + 0.7 * Math.max(0, Math.cos(angleDiff(S.yaw, faceYaw)));
    const curve = mag > 0 ? Math.pow(mag, 1.15) : 0;
    const target = _v[3].copy(wish).multiplyScalar(speed * curve * align * moveScale);
    if (act && act.kind === 'finisher') this._finisherVel(act, target);   // passos reais de aproximação / recuo
    (this.driveVel || (this.driveVel = new V3())).copy(target); // intenção de movimento (para empurrar props)
    const hv = _v[4].set(S.vel.x, 0, S.vel.z);
    const mu = this.world && this.groundCol ? this.groundCol.material.friction : 0.9;
    const grip = clamp(mu / 0.6, 0.08, 1);
    const massK = clamp(ch.mass / this.mass, 0.75, 1) * (this.mods.accel ? 1 + this.mods.accel : 1) * (1 - Math.max(0, (this.weapon.def.mass || 40) - 45) / 600) * this.coreCtl.accelMul();
    if (!this.dash) {
      if (S.grounded) {
        const speeding = target.lengthSq() > hv.lengthSq() + 0.01;
        const a = (speeding ? g.accel * massK : g.decel) * grip;
        moveV(hv, target, a * dt);
      } else {
        const a = g.accel * 0.22 * (1 + (this.mods.airControl || 0)) * massK;
        if (target.lengthSq() > 0.01) moveV(hv, target, a * dt);
      }
      S.vel.x = hv.x; S.vel.z = hv.z;
    } else this._dashMove(dt, ctx);
    // salto
    this._jumpTick(dt, inp, ctx);
    if (!S.grounded) S.vel.y -= GRAVITY * dt;
    if (this.inWater) { S.vel.multiplyScalar(1 - (this.mods.waterPenalty ? 0.6 : 1.6) * dt); }
    // movimento de raiz das ações (passo do golpe, motion warping até o alvo travado)
    const rootDelta = _v[5].set(0, 0, 0);
    if (act && act.kind === 'blade') {
      const keys = BLADE[act.name];
      const st0 = sampleKeys(keys.step, act.prevFrame), st1 = sampleKeys(keys.step, act.frame);
      let ds = (st1 - st0) * this.anim.d.legLen * 1.15;
      if (S.locked && this.lock) { const dist = this.lock.center ? Math.hypot(this.lock.center.x - S.pos.x, this.lock.center.z - S.pos.z) - (this.lock.radius || 0.5) : 99; if (dist > 1.4 && dist < 4) ds *= 1 + (dist - 1.4) * 0.6; }
      this.forward(rootDelta).multiplyScalar(ds);
    }
    if (act && act.kind === 'counter' && act.warp > 0) { // passo de aproximação limitado (sem teleporte), F1–7
      const W = act.def.warp[2], k0 = smooth(clamp(act.prevFrame / W, 0, 1)), k1 = smooth(clamp(act.frame / W, 0, 1));
      this.forward(rootDelta).multiplyScalar(act.warp * (k1 - k0));
    }
    this._move(dt, rootDelta, ctx);
    S.moveMag = mag * moveScale;
    S.moveDir.copy(mag > 0 ? wish : this.forward(_v[6]));
    // antecipação: cabeça/tronco orientam antes do giro (sem mira)
    if (!S.aiming && !S.locked && !S.action) { if (S.turnYaw != null) S.aimDir.set(Math.sin(S.turnYaw), 0, Math.cos(S.turnYaw)); else if (mag > 0) S.aimDir.copy(wish).setY(0).normalize(); else this.forward(S.aimDir); }
    else S.aimDir.copy(aimDir);
    if (S.aiming || S.locked) S.aimDir.copy(aimDir);
    if (act && act.kind === 'finisher') S.aimDir.subVectors(act.target.center, this.rig.bones.chest.getWorldPosition(_v[9])).normalize();
    else if (act && (act.kind === 'counter' || act.counter) && act.target.alive) S.aimDir.subVectors(act.target.lockPoint || act.target.center, this.rig.bones.chest.getWorldPosition(_v[9])).normalize();
    S.braceFeet = !!this.cannon || (act && act.kind === 'blade' && act.name === 'heavy' && act.frame > 10 && act.frame < 40) || !!(act && act.kind === 'reload' && act.R.brace && act.frame > 8 && act.frame < act.frames - 10) || !!(act && act.kind === 'counter' && act.K && act.K.brace && act.frame > 4 && act.frame < act.frames - 4);
    S.unarmed = (!!this.weapon.unarmed && !(act && act.kind === 'swap')) || !!(act && act.kind === 'finisher' && !this.weapon.inHand);
    S.guard = S.unarmed && (this.combatT > 0 || S.locked || !!(act && (act.kind === 'strike' || act.kind === 'finisher')));
    this.raiseHold = Math.max(0, this.raiseHold - dt);
    this.raise = damp(this.raise, S.aiming || S.locked ? 1 : 0, 10, dt);
    // água
    const w = this.world.waterAt(_v[7].set(S.pos.x, S.pos.y + 0.6, S.pos.z));
    if (!!w !== this.inWater) { this.inWater = !!w; this.events.push({ type: 'water', on: this.inWater, pos: S.pos.clone() }); }
    // interação contextual disponível
    this.interactTarget = null;
    if (ctx && ctx.interactables) {
      let best = null, bd = 2.6;
      for (const it of ctx.interactables) {
        if (it.available && !it.available(this)) continue;
        const d = Math.hypot(it.pos.x - S.pos.x, it.pos.z - S.pos.z) - (it.radius || 0);
        if (d < bd && Math.abs(it.pos.y - S.pos.y) < 2.2) { bd = d; best = it; }
      }
      this.interactTarget = best;
    }
    this.finishTarget = this._finishCandidate(ctx);
  }

  // ---------- estado das ações ----------
  _actions(dt, inp, ctx, aimDir, wish, mag) {
    const S = this.S, sys = this.sys, w = this.weapon, def = w.def;
    const spd = this.coreCtl.atkSpeedMul() * lerp(0.7, 1, sys.partEff('braco_R'));
    // avança ação atual
    if (this.act) {
      const a = this.act;
      a.prevFrame = a.frame;
      a.frame += dt * 60 * (a.kind === 'blade' || a.kind === 'strike' ? spd : 1);
      this._actionStep(a, ctx);
      if (this.act === a && a.frame >= a.frames) this._endAction();
    }
    // recuperação local do golpe anterior (outro membro já pode estar atacando)
    const tl = this.strikeTail;
    if (tl) { tl.frame += dt * 60 * spd; if (tl.frame >= tl.atk + tl.rec) this.strikeTail = null; }
    S.strikeTail = this.strikeTail ? { def: this.strikeTail.def, af: authFrame(this.strikeTail.frame, this.strikeTail.atk, this.strikeTail.rec) } : null;
    // dash: gesto/botão; cancela recuperação de golpes (janela de cancelamento)
    if (inp.dashPressed) this._tryDash(inp, wish, mag, ctx);
    // pulo
    if (inp.jumpPressed && S.grounded && !this.jump && !this.dash && (!this.act || this._cancelable()) && !this.cannon) {
      if (this.act && this.act.kind !== 'reload') this._endAction(true);   // pular não interrompe a recarga
      this.jump = { phase: 'prep', t: 0, prep: (this.ch.jump.prep / 60) };
      this.events.push({ type: 'jumpPrep' });
    }
    // troca de arma
    const swapTo = inp.swapTo != null ? inp.swapTo : inp.swapPressed ? (this.wi + 1) % this.weapons.length : null;
    if (swapTo != null && swapTo !== this.wi && !this.dash && (!this.act || this._cancelable()) && !this.cannon) {
      if (this.act) this._endAction(true);
      const fromU = !!this.weapons[this.wi].unarmed, toU = !!this.weapons[swapTo].unarmed;
      const sa = { kind: 'swap', name: 'swap', frames: toU ? SWAP.stow + 8 : SWAP.frames, grabFrame: SWAP.grab, from: this.wi, to: swapTo };
      this._startAction(sa);
      if (fromU) { sa.frame = sa.prevFrame = SWAP.stow; sa.stowed = true; this.wi = swapTo; }   // mãos já livres
    }
    // habilidade do núcleo (Voltrix: botão também dispara pulsos durante a janela)
    if (inp.abilityPressed) {
      if (this.coreCtl.window > 0 && this.coreCtl.charges > 0) this._voltrixDash(wish, mag, ctx);
      else if (!this.act && !this.dash && S.grounded) {
        if (this.coreCtl.begin(sys)) this._startAction({ kind: 'ability', name: 'ability', frames: ABILITY.frames, event: ABILITY.event });
        else this.events.push({ type: 'denied', what: this.coreCtl.ready ? (sys.actionsAllowed ? 'energia' : 'calor') : 'recarga' });
      }
    }
    // interação
    if (inp.interactPressed && this.finishTarget && this._startFinisher(this.finishTarget, ctx)) { this.atkBuf = null; return; }
    if (inp.interactPressed && this.interactTarget && !this.act && !this.dash && S.grounded) {
      const it = this.interactTarget;
      this.yawTo = yawFromDir(_v[8].subVectors(it.pos, S.pos));
      this._startAction({ kind: 'interact', name: it.kind, frames: it.frames || 50, point: (it.handPoint || it.pos).clone(), target: it, fired: false });
    }
    if (this.act && this.act.kind === 'interact' && this.yawTo != null) S.yaw = moveTowardsAngle(S.yaw, this.yawTo, 6 * dt);
    // ataque (único botão; usa a arma equipada)
    if (inp.attack) this.attackHeldT += dt; else this.attackHeldT = 0;
    this._emoteIdle(dt, inp);
    // oportunidade de contra-ataque: ATAQUE tem prioridade sobre o ataque normal e a recarga
    if (this.counterTok) this._counterUpkeep();
    if (this.counterTok && inp.attackPressed && this._tryCounter(ctx)) { this.atkBuf = null; this.combatT = 6; return; }
    if (def.kind === 'unarmed') this._unarmedInput(inp, sys);
    else if (def.kind === 'melee') this._meleeInput(inp, sys);
    else this._rangedInput(dt, inp, sys, aimDir);
    if (inp.attackPressed || inp.attack) this.combatT = 6;
  }
  _cancelable() { const a = this.act; if (!a) return true; if (a.kind === 'blade') return a.frame >= BLADE[a.name].cancel; if (a.kind === 'strike') return a.frame >= a.atk; if (a.kind === 'reload') return true; if (a.kind === 'counter') return a.frame >= a.frames - 3; if (a.kind === 'interact' || a.kind === 'finisher') return false; if (a.kind === 'swap') return false; return a.frame > (a.frames * 0.7); }
  _startAction(a) {
    a.frame = 0; a.prevFrame = 0; this.act = a; const S = this.S;
    S.action = { kind: a.kind, name: a.name, frame: 0, frames: a.frames, handTarget: null, grabFrame: a.grabFrame, point: a.point || null, R: a.R || null, K: a.K || null, v: a.v || null, E: a.E || null };
    if (a.kind === 'blade') { this.blade.hitId = newHitId('lam'); this.blade.valid = false; this.blade.hits = 0; }
  }
  _endAction(interrupted = false) {
    const a = this.act; this.act = null; const S = this.S;
    S.action = null; S.actionSpine = null; S.actionPelvis = 0; S.actionPelvisYaw = 0; S.actionShift = 0; S.actionSway = 0; S.strike = null;
    if (a && a.kind === 'reload') { S.headLook = 0; if (interrupted && a.w.cellAt === 'hand') this._cellTo(a.w, 'hip'); if (interrupted) this.events.push({ type: 'reload', phase: 'pausa', weapon: a.w.def.id }); }
    if (a && a.kind === 'counter') { S.charge = 0; this.strikeHit.valid = false; }
    if (a && a.kind === 'finisher') this._finisherEnd(a, interrupted);
    if (a && (a.kind === 'emote' || a.kind === 'idle')) { S.headYaw = 0; S.headLook = 0; S.footTap = null; if (a.kind === 'idle') { this.idleT = 0; this.idleNext = IDLE_REPEAT + Math.random() * 4; } }
    if (a && a.kind === 'strike') { this.comboLastT = this.time; if (interrupted) { this.strikeTail = null; this.atkBuf = null; } }
    if (a && a.kind === 'swap' && interrupted) { // garante estado consistente: arma nova na mão
      this.weapons.forEach((w, i) => (i === a.to ? (w.inHand || this._toHand(w)) : (w.inHand && this._toStow(w))));
      this.wi = a.to;
    }
    if (a && a.kind === 'blade' && !interrupted && this.comboQueued) { this.comboQueued = false; this._startBlade(['light1', 'light2', 'light3'][this.comboIndex]); }
    this.yawTo = null;
  }
  _actionStep(a, ctx) {
    const S = this.S, f = a.frame;
    S.action.frame = f;
    if (a.kind === 'blade') {
      const k = BLADE[a.name];
      // commit: a carga é consumida quando o contato da lâmina começa (não ao apertar)
      if ((k.chain || k.counter) && !a.committed && f >= k.hit[0]) { a.committed = true; const w = this.weapon; w.ammo = Math.max(0, w.ammo - 1); this.sys.spend(w.def.energy, 'lamina'); this.sys.addHeat(w.def.heat, 'arma'); }
      S.actionSpine = sampleKeys(k.spine, f, S.actionSpine || []);
      const pv = sampleKeys(k.pelvis, f); S.actionPelvis = pv[0]; S.actionPelvisYaw = pv[1];
      // combo: próximo golpe a partir da janela de cancelamento
      if (this.comboQueued && f >= k.cancel && a.name !== 'heavy') { const nx = ['light1', 'light2', 'light3'][this.comboIndex]; this.comboQueued = false; this.act = null; if (!this._startBlade(nx)) this._endAction(true); }
    } else if (a.kind === 'reload') {
      const R = a.R, w = a.w;
      S.actionSpine = sampleKeys(R.spine, f, S.actionSpine || []);
      S.headLook = sampleKeys(R.head, f);
      a.vis = { ext: R.ext ? sampleKeys(R.ext, f) : 1, glow: R.glow ? sampleKeys(R.glow, f) : 1, open: R.open ? Math.max(0, Math.min(1, sampleKeys(R.open, f))) : 0 };
      const ph = phaseAt(R, f).phase;
      if (ph !== a.phase) { a.phase = ph; w.reloadPhase = ph; if (ph !== 'EMPTY' && ph !== 'READY') this.events.push({ type: 'reload', phase: ph, weapon: w.def.id }); }
      for (const [t, ev] of R.events) if (f >= t && !a.done.has(t + ev)) { a.done.add(t + ev); this._reloadEvent(w, ev); }
      w.reloadF = f;
      // READY: restaura as cargas uma única vez
      if (f >= R.frames - 1e-6 && !a.ready) { a.ready = true; w.ammo = w.def.ammo; w.reloadF = null; w.reloadPhase = null; this._cellTo(w, 'weapon'); this.events.push({ type: 'reload', phase: 'READY', weapon: w.def.id }); }
    } else if (a.kind === 'strike') {
      const d = a.def, af = authFrame(f, a.atk, a.rec); a.af = af;
      S.actionSpine = sampleKeys(d.spine, af, S.actionSpine || []);
      const pv = sampleKeys(d.pelvis, af); S.actionPelvis = pv[0]; S.actionPelvisYaw = pv[1];
      S.actionSway = sampleKeys(d.sway, af);
      S.strike = { def: d, af, limb: d.limb, kind: d.kind };
      // commit no início da janela de contato: consome energia/calor uma única vez
      if (!a.committed && af >= CONTACT[0]) {
        a.committed = true;
        this.sys.spend(UNARMED.energy * d.cost, 'desarmado'); this.sys.addHeat(UNARMED.heat * d.cost, 'corpo');
        if (d.hydraulic) this.sys.usePressure(4);
      }
      if (d.hydraulic) { // pistão comprime (A1–2) e válvula libera a pressão residual (A5–6)
        if (!a.ev1 && af >= 0.3) { a.ev1 = true; this.events.push({ type: 'hydraulic', strength: 0.9 }); }
        if (!a.ev2 && af >= 5) { a.ev2 = true; this.events.push({ type: 'valve', pos: this.rig.bones.foreArm_L.getWorldPosition(new V3()) }); }
      }
    } else if (a.kind === 'counter') {
      this._counterStep(a, f);
    } else if (a.kind === 'finisher') {
      this._finisherStep(a, f, ctx);
    } else if (a.kind === 'emote' || a.kind === 'idle') {
      const E = a.E;
      S.actionSpine = sampleKeys(E.spine, f, S.actionSpine || []);
      S.actionPelvis = sampleKeys(E.pelvis, f)[0];
      const hd = sampleKeys(E.head, f); S.headYaw = hd[0]; S.headLook = hd[1];
      S.footTap = E.footTap ? { side: 'R', a: Math.max(0, sampleKeys(E.footTap, f)) } : null;
      for (const [t, ev] of E.events) if (f >= t && !a.done.has(t)) { a.done.add(t); this._emoteEvent(a, ev); }
    } else if (a.kind === 'ability') {
      S.actionSpine = sampleKeys(ABILITY.spine, f, S.actionSpine || []);
      S.actionPelvis = sampleKeys(ABILITY.pelvis, f)[0];
      if (!a.fired && f >= a.event) { a.fired = true; this.coreCtl.trigger(ctx); }
    } else if (a.kind === 'swap') {
      const from = this.weapons[a.from], to = this.weapons[a.to];
      if (f < SWAP.stow) { // mão leva a arma atual ao soquete, contornando o corpo (por fora do ombro/quadril)
        const tg = this._socketWorld(from, _v[8]);
        S.action.handTarget = f < SWAP.stow * 0.5 ? this._swapWaypoint(tg, new V3()) : tg.clone();
      } else if (f < SWAP.grab) {
        if (!a.stowed) { a.stowed = true; this._toStow(from); this.wi = a.to; this.events.push({ type: 'swapLock', phase: 'encaixe', weapon: from.def.id }); }
        if (to.unarmed) S.action.handTarget = null;     // mão volta à guarda livre
        else {
          const tg = this._socketWorld(to, _v[8]);
          S.action.handTarget = f < SWAP.stow + (SWAP.grab - SWAP.stow) * 0.45 ? this._swapWaypoint(tg, new V3()) : tg.clone();
        }
        this.wiHidden = true;
      } else {
        if (!a.grabbed) { a.grabbed = true; this._toHand(to); this.events.push({ type: 'swapLock', phase: 'destrava', weapon: to.def.id }); }
        S.action.handTarget = null;
        if (!a.locked && f >= SWAP.lock) { a.locked = true; this.events.push({ type: 'swapLock', phase: 'trava', weapon: to.def.id }); }
      }
      S.actionSpine = [0.06 * Math.sin(Math.PI * f / SWAP.frames), -0.25 * Math.sin(Math.PI * clamp(f / SWAP.grab, 0, 1)), 0];
    } else if (a.kind === 'interact') {
      S.actionSpine = [0.12 * Math.sin(Math.PI * f / a.frames), 0, 0];
      S.actionPelvis = -0.05 * Math.sin(Math.PI * f / a.frames);
      if (!a.fired && f >= a.frames * 0.48) { a.fired = true; this.events.push({ type: 'interact', kind: a.name }); a.target.activate && a.target.activate(this, ctx); }
    }
  }
  // ponto de passagem da mão fora da silhueta: acima/por fora do ombro (costas) ou por fora do quadril
  _swapWaypoint(target, out) {
    const b = this.rig.bones, yaw = this.S.yaw;
    const fwd = _v[9].set(Math.sin(yaw), 0, Math.cos(yaw)), right = _v[10].set(-Math.cos(yaw), 0, Math.sin(yaw));
    const c = b.chest.getWorldPosition(_v[11]);
    const back = (target.x - c.x) * fwd.x + (target.z - c.z) * fwd.z < -0.05;
    // folga lateral do caminho da mão (chassi volumoso precisa contornar mais o tronco: gait.swapOut)
    const so = this.ch.gait.swapOut ?? 0;
    if (back) return b.upperArm_R.getWorldPosition(out).addScaledVector(right, 0.32 + so).addScaledVector(fwd, -0.04).setY(out.y + 0.14 + so * 0.5);
    return out.copy(target).addScaledVector(right, 0.22 + so).setY(target.y + 0.08);
  }
  _socketWorld(w, out) {
    const st = STOW[w.def.id]; const s = this.rig.sockets[st.socket] || this.rig.sockets.stowBack;
    return s.getWorldPosition(out);
  }

  // ---------- lâmina ----------
  // Lâmina: ATAQUE pressionado inicia o corte; mantido repete a cada 9 ticks (cadeia de cinco cortes que
  // inverte a trajetória); sem cargas, ATAQUE vira RECARREGAR (cap. 16.3 e 18)
  _meleeInput(inp, sys) {
    const a = this.act, w = this.weapon;
    if (inp.attackPressed) this.atkBuf = this.time;
    const buffered = this.atkBuf != null && this.time - this.atkBuf <= BUFFER_TICKS / 60 + 1e-6;
    if (!buffered && !inp.attack) return;
    if (w.ammo <= 0) { if (!a && !this.dash && (inp.attackPressed || buffered)) this._startReload(); this.atkBuf = null; return; }
    if (a || this.dash) return;
    if (this.time - this.cutLastT > COMBO_RESET) this.cutIdx = 0;
    if (this._startBlade(BLADE_CHAIN[this.cutIdx % BLADE_CHAIN.length])) { this.cutIdx++; this.cutLastT = this.time; }
    this.atkBuf = null;
  }
  // ---------- emote manual e idle longo (cap. 20; ficha E/F) ----------
  // Qualquer comando cancela no mesmo tick (o controle nunca espera a animação terminar).
  _emoteIdle(dt, inp) {
    const S = this.S, a = this.act;
    this.emoteCd = Math.max(0, this.emoteCd - dt);
    const mv = inp.move ? Math.hypot(inp.move.x, inp.move.y) > 0.12 : false;
    const cmd = mv || inp.attack || inp.attackPressed || inp.defend || inp.aim || inp.jumpPressed || inp.dashPressed || inp.interactPressed || inp.abilityPressed || inp.lockPressed || inp.swapPressed || inp.swapTo != null;
    if (a && (a.kind === 'emote' || a.kind === 'idle') && (cmd || (a.kind === 'idle' && inp.emotePressed))) this._endAction(true);
    const safe = S.mode === 'ground' && S.grounded && !this.dash && !this.jump && !this.cannon && !S.aiming && !S.defending && !S.locked && !this.counterTok && this.stagger < 0.1;
    if (inp.emotePressed && !cmd) {
      const E = EMOTES[this.ch.id] || EMOTES.vanguard;
      if (!this.act && safe && this.emoteCd <= 0) { this._startAction({ kind: 'emote', name: E.id, frames: E.frames, E, done: new Set() }); this.emoteCd = E.cooldown; this.idleT = 0; this.events.push({ type: 'emote', name: E.id }); }
      else if (this.emoteCd > 0) this.events.push({ type: 'denied', what: 'recarga' });
    }
    // idle longo: só em situação segura, sem comando, fora de combate e sem ações
    if (cmd || this.act || !safe || this.combatT > 0 || this.weapons.some((w) => w.reloadF != null)) { if (cmd || this.combatT > 0) this.idleT = 0; return; }
    this.idleT += dt;
    if (this.idleT >= this.idleNext) { const E = IDLES[this.ch.id] || IDLES.vanguard; this._startAction({ kind: 'idle', name: E.id, frames: E.frames, E, done: new Set() }); this.events.push({ type: 'idleLong', name: E.id }); }
  }
  _emoteEvent(a, ev) {
    const hp = () => this.rig.bones.hand_L.getWorldPosition(new V3());
    if (ev === 'servo') this.events.push({ type: 'servo', strength: 0.5 });
    else if (ev === 'hydraulic') this.events.push({ type: 'hydraulic', strength: 0.5 });
    else if (ev === 'clank') this.events.push({ type: 'clank', pos: hp() });          // som metálico, sem volume de dano
    else if (ev === 'ameaca') this.events.push({ type: 'taunt', pos: this.center.clone() });
    else if (ev === 'pulse') this.events.push({ type: 'corePulse', limb: 'nucleo' });
    else if (ev === 'tap') this.events.push({ type: 'step', pos: this.anim.feet.R.pos.clone(), mat: this.groundMat || 'metal', strength: 0.25, side: 'R' });
  }
  // ---------- defesa perfeita e contra-ataque (cap. 19, 19.2; ficha D) ----------
  _perfectDefense(hit) {
    const S = this.S, sys = this.sys, ow = hit.owner;
    // direção da ameaça: posição do atacante > ponto do impacto > direção do golpe
    const fwd = this.forward(_v[1]), to = _v[2];
    const src = ow && (ow.center || ow.pos);
    if (src) to.subVectors(src, this.center); else if (hit.point) to.subVectors(hit.point, this.center); else if (hit.dir) to.copy(hit.dir).negate(); else to.copy(fwd);
    to.y = 0; if (to.lengthSq() < 1e-6) to.copy(fwd); to.normalize();
    if (to.dot(fwd) < 0.2) return null;                                              // pelas costas: não apara
    if (sys.energy < PERFECT.cost) return null;
    if (Math.max(sys.partEff('braco_L'), sys.partEff('braco_R')) < 0.25) return null;   // membros sem condição
    this.parryArm = null; this.lastParryOk = true;
    const heavy = hit.parry === 'heavy';
    const dmg = hit.damage * (heavy ? 0.3 : 0.04);
    sys.spend(PERFECT.cost, 'defesa'); sys.usePressure(1.5); sys.addHeat(0.5, 'corpo');
    sys.hp = Math.max(0, sys.hp - dmg);
    this.balance += (hit.stab || 0) * (heavy ? 0.25 : 0.04); this.balanceT = 0;
    this.combatT = 8;
    this.anim.parry(heavy);
    const point = hit.point ? hit.point.clone() : this.center.clone().addScaledVector(to, 0.5);
    this.events.push({ type: 'parry', point, heavy, kind: hit.kind, dmg });
    // oportunidade presa à recuperação real do atacante; atacante sem recuperação definida não abre contra
    const cw = ow && ow.counterWindow ? ow.counterWindow(hit) : null;
    if (cw && cw.t > 0) { this.counterTok = { target: ow, until: this.time + cw.t, ref: cw.ref, t0: this.time }; this.events.push({ type: 'counterReady', t: cw.t }); }
    if (ow && ow.onParried) ow.onParried(this, hit);
    return { damage: dmg, blocked: true, parried: true, weak: 1 };
  }
  _targetDist(tg) {
    let d = Infinity;
    if (tg.hurt && tg.hurt.length) for (const h of tg.hurt) d = Math.min(d, h.c.distanceTo(this.center) - h.r);
    else d = (tg.center || tg.pos).distanceTo(this.center) - (tg.radius || 0.5);
    return d;
  }
  _counterVariant() {
    const w = this.weapon, k = w.def.kind;
    let v = 'unarmed';
    if (k === 'melee') v = w.ammo > 0 && w.inHand ? 'blade' : 'free';
    else if (k === 'rifle') v = w.ammo > 0 && w.inHand ? 'rifle' : 'free';
    else if (k === 'cannon') v = w.ammo > 0 && w.inHand && w.cooldown <= 0 && !this.cannon ? 'cannon' : 'free';   // em cadência: desarmado
    const cost = v === 'unarmed' || v === 'free' ? REVERSAO.cost : w.def.energy;
    return { v, range: COUNTER_RANGE[v], cost };
  }
  _counterUpkeep() {
    const T = this.counterTok, tg = T.target, S = this.S;
    let lost = null;
    if (!tg.alive) lost = 'alvo';
    else if (this.time > T.until) lost = 'tempo';
    else if (tg.counterOpen && !tg.counterOpen(T)) lost = 'recuperou';
    else if (S.mode !== 'ground') lost = 'queda';
    else if (this._targetDist(tg) > this._counterVariant().range + 0.6) lost = 'alcance';
    if (lost) { this.counterTok = null; this.events.push({ type: 'counterLost', why: lost }); }
  }
  counterState() {
    const T = this.counterTok; if (!T) return null;
    const V = this._counterVariant(), S = this.S;
    const ok = !this.dash && !this.jump && S.grounded && (!this.act || this._cancelable()) && this._targetDist(T.target) <= V.range && this.sys.energy >= V.cost && this.sys.actionsAllowed;
    return { ok, v: V.v, left: Math.max(0, T.until - this.time) };
  }
  _tryCounter(ctx) {
    const T = this.counterTok, S = this.S, sys = this.sys;
    if (this.dash || this.jump || !S.grounded) return false;
    if (this.act && !this._cancelable()) return false;
    const V = this._counterVariant(), tg = T.target;
    if (this._targetDist(tg) > V.range) return false;
    // energia/calor insuficientes: sem custo invisível; o botão fica indisponível e ATAQUE faz o golpe normal
    if (sys.energy < V.cost || !sys.actionsAllowed) { this.events.push({ type: 'denied', what: sys.actionsAllowed ? 'energia' : 'calor' }); return false; }
    if (this.act) this._endAction(true);
    this.strikeTail = null; this.cannon = null; S.charge = 0; this.counterTok = null;
    const w = this.weapon;
    if (V.v === 'blade') {
      this._startAction({ kind: 'blade', name: 'counter', frames: BLADE_COUNTER.frames, counter: true, target: tg });
    } else if (V.v === 'rifle' || V.v === 'cannon') {
      const K = V.v === 'rifle' ? RIFLE_COUNTER : CANNON_COUNTER;
      this._startAction({ kind: 'counter', name: 'contra_' + w.def.id, frames: K.frames, K, v: V.v, target: tg });
    } else {
      const d = V.v === 'free' ? REVERSAO_ESP : REVERSAO;   // arma segura na mão D: braço e perna E executam
      this._startAction({ kind: 'counter', name: d.id, frames: d.frames, def: d, v: V.v, target: tg, ci: -1, warp: clamp(this._targetDist(tg) - d.warp[0], 0, d.warp[1]) });
    }
    this.events.push({ type: 'counter', v: V.v, target: tg.uid });
    return true;
  }
  _counterStep(a, f) {
    const S = this.S, sys = this.sys;
    if (a.def) { // Reversão Mecânica (desarmada ou com membro livre)
      const d = a.def;
      S.actionSpine = sampleKeys(d.spine, f, S.actionSpine || []);
      const pv = sampleKeys(d.pelvis, f); S.actionPelvis = pv[0]; S.actionPelvisYaw = pv[1];
      S.actionSway = sampleKeys(d.sway, f);
      let ci = 0; d.contacts.forEach((c, i) => { if (f >= c.from - 1.5) ci = i; });
      if (ci !== a.ci) { a.ci = ci; const H = this.strikeHit; H.hitId = newHitId('ct'); H.valid = false; }   // um acerto por fase, sem varrer da mão ao pé
      a.contact = d.contacts[ci]; a.af = f;
      const kickOn = f >= d.kick[0] && f < d.kick[1], kc = d.contacts.find((c) => c.kind === 'kick');
      S.strike = { def: d, af: f, limb: kickOn ? kc.limb : a.contact.kind === 'punch' ? a.contact.limb : d.contacts[0].limb, kind: kickOn ? 'kick' : 'punch', kf: kickOn ? f - d.kick[0] : 0, counter: true, armed: a.v === 'free' };
      if (!a.committed && f >= d.contacts[0].from) { a.committed = true; sys.spend(d.cost, 'contra'); sys.addHeat(UNARMED.heat * 3, 'corpo'); sys.usePressure(3); }
      for (const [pf, limb] of d.pulses) if (f >= pf && !a['p' + pf]) { a['p' + pf] = true; this.events.push({ type: 'hydraulic', strength: 0.8 }); this.events.push({ type: 'corePulse', limb }); }
    } else { // contras do fuzil e do canhão: pose da arma por quadros; uma emissão no quadro definido
      const K = a.K, w = this.weapon;
      S.actionSpine = sampleKeys(K.spine, f, S.actionSpine || []);
      const pv = sampleKeys(K.pelvis, f); S.actionPelvis = pv[0]; S.actionPelvisYaw = pv[1];
      if (K.charge) S.charge = clamp(sampleKeys(K.charge, f), 0, 1);
      if (!a.fired && f >= K.fire) {
        a.fired = true;
        if (sys.spend(w.def.energy, 'contra')) {
          sys.addHeat(w.def.heat * (a.v === 'cannon' ? 0.4 : 1), 'arma');
          this.fireQueued = { w, cannon: a.v === 'cannon', counter: K, target: a.target };
          w.cooldown = Math.max(w.cooldown, w.def.interval / this.coreCtl.atkSpeedMul());
        }
      }
    }
  }
  // ---------- finalização cinematográfica (cap. 21; ficha G) ----------
  _finishDef(tg) {
    const sp = tg && tg.finisherKind && (FINISHERS_SPECIAL[this.ch.id] || FINISHERS_SPECIAL.vanguard);
    return (sp && sp[tg.finisherKind]) || FINISHERS[this.ch.id] || FINISHERS.vanguard;
  }
  _finishCandidate(ctx) {
    const S = this.S;
    if (!ctx || !ctx.combat || S.mode !== 'ground' || !S.grounded || this.dash || this.jump || this.dead) return null;
    if (this.act && this.act.kind === 'finisher') return null;
    let best = null, bd = Infinity;
    for (const e of ctx.combat.enemiesOf(this.team)) {
      if (!e.finishable) continue;
      const F = this._finishDef(e);
      if (!e.finishable(this, F.hpFrac)) continue;
      // chefes informam a distância até a posição de apoio (Infinity sem rota livre)
      const d = e.finisherDist ? e.finisherDist(this) : this._targetDist(e); if (d > F.range || d >= bd) continue;
      // trajetória livre entre os corpos (sem parede/obstáculo no caminho)
      const to = _v[12].subVectors(e.center, this.center); const L = to.length();
      if (!e.finisherDist && L > 0.3 && this.world.raycast(this.center, to.divideScalar(L), Math.max(0, L - 0.7), { bodies: false, ignore: (c) => c.tag === 'actor' || c.tag === 'dummy' || c.tag === 'boss' || c.tag === 'guard' })) continue;
      best = e; bd = d;
    }
    return best;
  }
  _startFinisher(tg, ctx) {
    const S = this.S;
    if (this.dash || this.jump || !S.grounded || S.mode !== 'ground') return false;
    if (this.act && !this._cancelable()) return false;
    if (!tg.finisherReserve(this)) return false;   // reservado por outro jogador
    const F = this._finishDef(tg);
    if (this.act) this._endAction(true);
    this.strikeTail = null; this.cannon = null; S.charge = 0; this.counterTok = null;
    const w = this.weapon;
    this._startAction({ kind: 'finisher', name: F.id, frames: F.frames, F, def: F, target: tg, ci: -1, done: new Set(), w: w.unarmed ? null : w, stowed: !!w.unarmed || !w.inHand, hp0: tg.hp });
    this.finishTarget = null;
    this.events.push({ type: 'finisher', name: F.id, target: tg.uid, pos: tg.center.clone() });
    return true;
  }
  // aproximação por passadas até a distância ideal (sem teleporte) e passo curto de recuo no fim
  _finisherVel(a, out) {
    const F = a.F, S = this.S, tg = a.target, f = a.frame;
    if (F.moves) {   // posições de apoio informadas pelo alvo (chefes): passos até cada uma na sua janela
      out.set(0, 0, 0);
      const m = F.moves.find((m) => f >= m[0] && f < m[1]); if (!m || !tg.finisherStand) return;
      const p = tg.finisherStand(m[2], this, _v[13]); const dir = _v[14].set(p.x - S.pos.x, 0, p.z - S.pos.z); const d = dir.length();
      if (d > 0.04) out.copy(dir.divideScalar(d)).multiplyScalar(clamp(d * 5.5, 0, 3.4) * smooth(clamp((f - m[0]) / 4, 0, 1)));
      return;
    }
    if (f < F.approach) {
      const b = tg.base || tg.feet || tg.center;
      const dir = _v[13].set(b.x - S.pos.x, 0, b.z - S.pos.z); const d = dir.length(); if (d < 1e-4) return;
      dir.divideScalar(d);
      const sp = clamp((d - F.ideal) * 5.5, -1.6, 3.4) * smooth(clamp(f / 4, 0, 1));
      out.copy(dir).multiplyScalar(Math.abs(d - F.ideal) < 0.03 ? 0 : sp);
    } else if (f >= F.back[0] && f < F.back[1]) this.forward(out).multiplyScalar(-F.back[2] * Math.sin(Math.PI * (f - F.back[0]) / (F.back[1] - F.back[0])));
    else out.set(0, 0, 0);
  }
  _finisherStep(a, f, ctx) {
    const S = this.S, F = a.F, tg = a.target, dm = this.rig.dims;
    if (S.mode !== 'ground' || (!a.committed && (!tg.alive || tg.finisherBy !== this))) { this._endAction(true); return; }   // queda ou alvo perdido: aborta
    S.actionSpine = sampleKeys(F.spine, f, S.actionSpine || []);
    const pv = sampleKeys(F.pelvis, f); S.actionPelvis = pv[0]; S.actionPelvisYaw = pv[1];
    S.actionSway = sampleKeys(F.sway, f);
    const hd = sampleKeys(F.head, f); S.headYaw = hd[0]; S.headLook = hd[1];
    // armado: a arma vai ao encaixe (mão D) antes dos golpes e volta no fim
    const w = a.w;
    S.action.handTarget = null;
    if (w && !a.stowed) {
      const tgW = this._socketWorld(w, _v[8]);
      S.action.handTarget = f < F.stow[1] * 0.5 ? this._swapWaypoint(tgW, new V3()) : tgW.clone();
      if (f >= F.stow[1]) { a.stowed = true; this._toStow(w); this.events.push({ type: 'swapLock', phase: 'encaixe', weapon: w.def.id }); }
    } else if (w && a.stowed && !a.drawn && f >= F.draw[0]) {
      S.action.handTarget = this._socketWorld(w, _v[8]).clone();
      if (f >= F.draw[1]) { a.drawn = true; this._toHand(w); this.events.push({ type: 'swapLock', phase: 'trava', weapon: w.def.id }); }
    }
    // fase de contato atual (um acerto por fase)
    let ci = -1; F.contacts.forEach((c, i) => { if (f >= c.from - 1.5) ci = i; });
    if (ci !== a.ci) { a.ci = ci; const H = this.strikeHit; H.hitId = newHitId('fin'); H.valid = false; }
    a.contact = ci >= 0 && f <= F.contacts[ci].to ? F.contacts[ci] : null; a.af = f;
    const kickOn = f >= F.kick[0] && f < F.kick[1];
    S.strike = { def: F, af: f, limb: kickOn ? 'rf' : 'rh', kind: kickOn ? 'kick' : 'punch', kf: kickOn ? f - F.kick[0] : 0, counter: true, armed: false };
    // IK das mãos/pé em pontos reais do alvo (placas, borda, região exposta)
    const fin = S.action.fin || (S.action.fin = { lh: { pos: new V3(), w: 0 }, rh: { pos: new V3(), w: 0 }, ckL: F.curlL, ckR: F.curlR, cc: F.cascade });
    const live = !!tg.finisherSocket && (tg.alive || a.committed);
    const toT = _v[10].subVectors(tg.center, this.center).setY(0).normalize();
    fin.lh.w = live ? clamp(sampleKeys(F.aimL, f), 0, 1) : 0; fin.rh.w = live ? clamp(sampleKeys(F.aimR, f), 0, 1) : 0;
    // o punho/palma fica no ponto: o punho (alvo do IK) recua ao longo da direção ombro -> ponto
    const back = (sk) => dm.hand * (sk.startsWith('plate') ? 0.35 : sk === 'core' ? 0.45 : sk === 'brace' ? 0.2 : 0.75);
    const place = (sk, P, sh) => { tg.finisherSocket(sk, P.pos); const d = _v[11].subVectors(P.pos, this.rig.bones[sh].getWorldPosition(_v[16])); if (d.lengthSq() > 1e-6) P.pos.addScaledVector(d.normalize(), -back(sk)); };
    if (fin.lh.w > 0) place(F.sockL(f), fin.lh, 'upperArm_L');
    if (fin.rh.w > 0) place(F.sockR(f), fin.rh, 'upperArm_R');
    const kw = live ? clamp(sampleKeys(F.aimF, f), 0, 1) : 0;
    if (kickOn && kw > 0) { const p = tg.finisherSocket('kick', new V3()).addScaledVector(toT, -dm.foot * 0.5); p.y -= dm.ankle * 0.3; S.strike.aimF = { pos: p, w: kw }; }
    // eventos da coreografia (uma vez cada)
    for (const [t, ev] of F.events) if (f >= t && !a.done.has(t)) { a.done.add(t); this._finisherEvent(a, ev); }
    // sem contato real até o fim da janela do commit: a destruição não acontece (aborta; o alvo mantém o HP real)
    const cc = F.contacts[F.contacts.length - 1];
    if (!a.committed && f > cc.to + 0.5) this._endAction(true);
  }
  _finisherEvent(a, ev) {
    const tg = a.target;
    if (ev === 'grip' || ev === 'tear' || ev === 'detach' || ev === 'release') { if (tg.finisherEvent) tg.finisherEvent(ev, this); if (ev === 'grip') this.events.push({ type: 'servo', strength: 0.8 }); return; }
    if (ev === 'charge') { this.sys.usePressure(4); this.events.push({ type: 'heavyCharge' }); return; }
    if (ev === 'pulse') { this.events.push({ type: 'corePulse', limb: 'braco' }); this.events.push({ type: 'hydraulic', strength: 0.7 }); return; }
    this._emoteEvent(a, ev);
  }
  _finisherCommit(a, point) {
    if (a.committed) return;
    a.committed = true;
    this.sys.addHeat(UNARMED.heat * 4, 'corpo'); this.sys.usePressure(6);
    this.events.push({ type: 'finisherCommit', point: point.clone(), target: a.target.uid, name: a.F.id });
    if (a.target.finisherRelease) a.target.finisherRelease(this, false);   // destruição única: reserva liberada
  }
  _finisherEnd(a, interrupted) {
    const S = this.S, tg = a.target;
    S.headYaw = 0; S.headLook = 0; this.strikeHit.valid = false;
    if (!a.committed) { if (tg.finisherRelease) tg.finisherRelease(this, true); this.events.push({ type: 'finisherAbort', why: interrupted ? 'interrompida' : 'fim', f: a.frame }); }
    else if (tg.plateFree && tg.plateFree.held && tg.finisherEvent) tg.finisherEvent('release', this);
    if (a.w && !a.w.inHand && this.weapon === a.w) this._toHand(a.w);   // estado consistente: a arma volta à mão
  }

  // ---------- recarga estilizada (cap. 18.1–18.4) ----------
  _startReload() {
    const w = this.weapon, R = RELOAD[w.def.id];
    if (!R || w.ammo >= w.def.ammo || !w.inHand) return false;
    const f0 = w.reloadF != null ? phaseAt(R, w.reloadF).start : 0;     // retoma do início da fase válida
    this._startAction({ kind: 'reload', name: 'recarga_' + w.def.id, frames: R.frames, R, w, done: new Set(), phase: null });
    const a = this.act; a.frame = a.prevFrame = f0;
    for (const [t, ev] of R.events) if (t < f0) a.done.add(t + ev);
    this.cannon = null; this.S.charge = 0;
    this.events.push({ type: 'reload', phase: f0 > 0 ? 'retoma' : 'inicio', weapon: w.def.id });
    return true;
  }
  // posse única da célula: arma -> mão esquerda -> compartimento -> mão -> arma (nunca duplica)
  _reloadEvent(w, ev) {
    if (ev === 'take' && w.cellAt === 'weapon') this._cellTo(w, 'hand');
    else if (ev === 'stow' && w.cellAt === 'hand') this._cellTo(w, 'hip');
    else if (ev === 'draw' && w.cellAt === 'hip') this._cellTo(w, 'hand');
    else if (ev === 'insert' && w.cellAt === 'hand') this._cellTo(w, 'weapon');
    this.events.push({ type: 'reloadStep', ev, weapon: w.def.id, pos: this.rig.bones.hand_L.getWorldPosition(new V3()) });
  }
  _cellTo(w, where) {
    const c = w.cell; w.cellAt = where; if (!c) return;
    const m = c.mesh;
    if (where === 'weapon') { c.parent.add(m); m.position.copy(c.pos); m.quaternion.copy(c.quat); m.visible = true; }
    else { this.rig.bones.grip_L.add(m); m.position.set(0, -0.03, 0.02); m.quaternion.identity(); m.visible = where === 'hand'; }
  }
  // ---------- desarmado: combo de seis golpes (cap. 17) ----------
  // ATAQUE pressionado inicia o golpe; mantido repete na cadência; buffer de 9 ticks. Outro membro livre pode
  // começar na recuperação do anterior (R1); o mesmo membro espera R3; chute espera a perna voltar.
  _unarmedInput(inp, sys) {
    if (inp.attackPressed) this.atkBuf = this.time;
    const buffered = this.atkBuf != null && this.time - this.atkBuf <= BUFFER_TICKS / 60 + 1e-6;
    if (!buffered && !inp.attack) return;
    const a = this.act;
    if (this.dash || (a && a.kind !== 'strike') || this.jump || !this.S.grounded) return;
    if (!a && !this.strikeTail && this.time - this.comboLastT > COMBO_RESET) this.comboIdx = 0;
    const combo = comboFor(this.ch.id), next = combo[this.comboIdx % combo.length];
    if (a) {
      const avail = a.def.kind === 'kick' || next.kind === 'kick' ? a.frames : next.limb === a.def.limb ? a.atk + 2 : a.atk + 1;
      if (a.frame < avail) return;
    }
    // chute precisa da perna livre: espera o golpe anterior terminar a recuperação local
    if (next.kind === 'kick' && this.strikeTail && this.strikeTail.def.kind === 'kick') return;
    if (!sys.actionsAllowed) { if (inp.attackPressed) this.events.push({ type: 'denied', what: 'calor' }); this.atkBuf = null; return; }
    if (sys.energy < UNARMED.energy * next.cost) { if (inp.attackPressed) this.events.push({ type: 'denied', what: 'energia' }); this.atkBuf = null; return; }
    if (a) { this.strikeTail = { def: a.def, frame: a.frame, atk: a.atk, rec: a.rec }; this.act = null; }
    this._startStrike(next);
    this.atkBuf = null;
  }
  _startStrike(def) {
    const [atk, rec] = UNARMED_TIMING[this.ch.id] || [6, 3];
    this._startAction({ kind: 'strike', name: def.id, frames: atk + rec, def, atk, rec, af: 0, idx: this.comboIdx });
    const H = this.strikeHit; H.hitId = newHitId('pu'); H.valid = false;
    this.comboIdx = (this.comboIdx + 1) % 6; this.comboLastT = this.time;
    this.S.strike = { def, af: 0, limb: def.limb, kind: def.kind };
    this.events.push({ type: 'strike', name: def.id, limb: def.limb, idx: this.act.idx });
  }
  _startBlade(name) {
    const sys = this.sys, def = this.weapon.def;
    if (!sys.actionsAllowed) { this.events.push({ type: 'denied', what: 'calor' }); return false; }
    if (BLADE[name].chain) { if (sys.energy < def.energy) { this.events.push({ type: 'denied', what: 'energia' }); return false; } }
    else { if (!sys.spend(def.energy, 'lamina')) return false; sys.addHeat(def.heat, 'arma'); }
    this._startAction({ kind: 'blade', name, frames: BLADE[name].frames });
    this.comboIndex = name === 'light1' ? 1 : name === 'light2' ? 2 : 0;
    this.events.push({ type: 'swing', name });
    return true;
  }

  // ---------- armas de projétil ----------
  _rangedInput(dt, inp, sys, aimDir) {
    const w = this.weapon, def = w.def;
    if (this.act && this.act.kind !== 'ranged') { this.cannon = null; if (this.act.kind !== 'counter') this.S.charge = 0; return; }
    if (!inp.attack && !this.cannon && w.cooldown < 0) w.cooldown = 0;
    // sem cargas: ATAQUE vira RECARREGAR (a recarga não impede andar)
    if (w.ammo <= 0 && !this.cannon) { if (inp.attackPressed && !this.dash) this._startReload(); return; }
    if (def.kind === 'rifle') {
      // pressionado: disparo contínuo no intervalo (ação contínua compatível)
      if (inp.attack || inp.attackPressed) {
        this.raiseHold = 0.9;
        if (w.cooldown <= 0 && this.raise > 0.55 && !this.dash) {
          if (!sys.actionsAllowed) { if (inp.attackPressed) this.events.push({ type: 'denied', what: 'calor' }); return; }
          if (!sys.spend(def.energy, 'fuzil')) return;
          sys.addHeat(def.heat, 'arma');
          w.cooldown += def.interval / this.coreCtl.atkSpeedMul();   // acumula: média correta de 13,2 ticks
          this.fireQueued = { w };
        }
      }
    } else if (def.kind === 'cannon') {
      if (this.cannon) {
        const c = this.cannon; c.t += dt;
        this.S.charge = clamp(c.t / c.dur, 0, 1);
        if (!sys.actionsAllowed) { this.cannon = null; this.S.charge = 0; this.events.push({ type: 'denied', what: 'calor' }); return; }
        if (c.t >= c.dur && this.raise > 0.6) { this.fireQueued = { w, cannon: true }; this.cannon = null; this.S.charge = 0; }
      } else if ((inp.attackPressed || inp.attack) && w.cooldown <= 0 && !this.dash) {
        w.cooldown = def.interval / this.coreCtl.atkSpeedMul();   // cadência de 54 ticks contada do início do ciclo
        if (!sys.highPowerAllowed) { this.events.push({ type: 'denied', what: 'calor' }); return; }
        if (!sys.spend(def.energy, 'canhao')) return;
        sys.addHeat(def.heat * 0.4, 'arma');
        const slow = sys.temperature >= 80 ? 1.35 : 1;
        this.cannon = { t: 0, dur: def.charge * slow }; this.raiseHold = 1.6;
        this.events.push({ type: 'cannonCharge' });
      }
      if (this.cannon) this.raiseHold = Math.max(this.raiseHold, 0.8);
    }
  }
  _fire(ctx) {
    const q = this.fireQueued; this.fireQueued = null;
    const w = q.w, def = w.def, sys = this.sys, S = this.S;
    if (!w.inHand || w.ammo <= 0) return;
    if (q.target) { // contra armado: não dispara atravessando parede até o alvo reservado
      const m0 = w.muzzle.getWorldPosition(_v[0]), tp = q.target.lockPoint || q.target.center;
      const td = _v[1].subVectors(tp, m0), L = td.length(); td.divideScalar(Math.max(L, 1e-3));
      if (this.world.raycast(m0, td, Math.max(0, L - 0.6), { bodies: false, ignore: (c) => c.tag === 'actor' || c.tag === 'boss' || c.tag === 'dummy' || c.tag === 'guard' })) { this.events.push({ type: 'denied', what: 'linha' }); return; }
    }
    w.ammo -= 1;   // commit: emissão do projétil
    const muzzle = w.muzzle.getWorldPosition(_v[0]);
    const chest = this.rig.bones.chest.getWorldPosition(_v[1]);
    // não dispara de dentro de paredes: se a boca estiver atrás de um obstáculo, nasce no ponto de contato
    const toM = _v[2].subVectors(muzzle, chest); const lm = toM.length(); toM.divideScalar(lm);
    const block = this.world.raycast(chest, toM, lm, { ignore: (c) => c.tag === 'actor' || c.tag === 'guard' });
    if (block) muzzle.copy(block.point).addScaledVector(toM, -0.05);
    let target = this.aimPoint;
    if (this.lock && this.lockAcq >= 1 && this.settings.aimAssist !== false) target = this.lock.lockPoint;
    if (q.target) target = q.target.lockPoint || q.target.center;
    const dir = _v[3].subVectors(target, muzzle).normalize();
    // dispersão: precisão do chassis, movimento, mira, sensores
    const moving = Math.hypot(S.vel.x, S.vel.z) > 1 ? 1.6 : 1;
    const spread = (def.spread || 0.5) * DEG * this.stats.dispersion * moving * (S.aiming ? 0.55 : 1) * (q.counter ? 0.25 : 1) / this.sys.aimMul;
    const r1 = (Math.random() - 0.5) * 2 * spread, r2 = (Math.random() - 0.5) * 2 * spread;
    const side = _v[4].crossVectors(dir, UPV).normalize(); const up2 = _v[5].crossVectors(side, dir);
    dir.addScaledVector(side, r1).addScaledVector(up2, r2).normalize();
    const dmg = def.damage * this.coreCtl.dmgMul(sys.temperature, false) * sys.powerMul * (q.cannon && sys.temperature >= 100 ? 0.75 : 1) * (q.counter ? q.counter.dmg : 1);
    ctx.combat.fire({ pos: muzzle.clone(), dir: dir.clone(), speed: def.speed, range: def.range, damage: dmg, stab: def.stability * (q.counter ? q.counter.stab : 1), team: this.team, owner: this, kind: def.id, splash: def.splash || 0, radius: q.cannon ? 0.18 : 0.06, color: def.color });
    w.fired = true;
    if (q.cannon) {
      S.recoil = 2.4; sys.addHeat(def.heat * 0.6, 'arma'); sys.usePressure(6);
      // recuo físico limitado: empurra o corpo para trás
      const back = _v[6].copy(dir).setY(0).normalize().multiplyScalar(-3.2 / Math.max(0.6, this.sys.stabilityMul));
      S.vel.add(back); this.anim.hit(_v[7].copy(dir).negate(), 0.35, S.yaw);
      this.events.push({ type: 'fire', kind: 'canhao', pos: muzzle.clone(), dir: dir.clone() });
    } else {
      S.recoil = 1.0;
      this.events.push({ type: 'fire', kind: 'fuzil', pos: muzzle.clone(), dir: dir.clone() });
    }
  }

  // ---------- dash: 0–3 direção; 4–8 impulso; 9–16 deslocamento com varredura; 17–25 frenagem ----------
  _tryDash(inp, wish, mag, ctx) {
    const S = this.S, sys = this.sys, d = this.ch.dash;
    if (this.coreCtl.window > 0 && this.coreCtl.charges > 0) { this._voltrixDash(wish, mag, ctx); return; }
    if (this.dash || this.dashCd > 0) return;
    if (this.act && !this._cancelable()) return;
    if (!S.grounded && this.airDashUsed) return;
    if (!sys.actionsAllowed) { this.events.push({ type: 'denied', what: 'calor' }); return; }
    if (sys.pressureLocked) { this.events.push({ type: 'denied', what: 'pressao' }); return; }
    const cost = d.cost * (1 + (this.mods.dashCost || 0)) * this.coreCtl.dashCostMul();
    if (!sys.spend(cost, 'dash')) return;
    this.coreCtl.onSpentMove(cost);
    sys.addHeat(d.heat, 'motores'); sys.usePressure(d.pressure);
    if (this.act) this._endAction(true);
    this.cannon = null; S.charge = 0;
    const dir = new V3();
    if (inp.dashDir) dir.copy(inp.dashDir); else if (mag > 0) dir.copy(wish); else this.forward(dir).negate();
    dir.y = 0; dir.normalize();
    const dist = d.dist * this.coreCtl.dashDistMul() * (sys.pBand.id === 'limitada' ? 0.75 : 1);
    this._beginDash(dir, dist, false);
    this.dashCd = 0.7 * this.coreCtl.dashIntervalMul();
    if (!S.grounded) this.airDashUsed = true;
  }
  _beginDash(dir, dist, voltrix) {
    const S = this.S;
    const vp = dist * 60 / 16.1;
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw);
    const local = new V3(dir.x * c - dir.z * s, 0, dir.x * s + dir.z * c); // x esq, z frente
    this.dash = { frame: 0, dir, vp, local, voltrix, hitId: newHitId('dash'), start: S.pos.clone() };
    S.dash = { frame: 0, local };
    this.events.push({ type: 'dash', pos: S.pos.clone(), dir: dir.clone(), voltrix });
  }
  _voltrixDash(wish, mag, ctx) {
    const cc = this.coreCtl; if (this.dash) return;
    cc.charges--; this.sys.addHeat(cc.ab.heatPerDash, 'motores');
    const dir = mag > 0 ? wish.clone() : this.forward(new V3());
    if (this.act) this._endAction(true);
    this._beginDash(dir, cc.ab.dist, true);
  }
  _dashMove(dt, ctx) {
    const D = this.dash, S = this.S;
    D.frame += dt * 60;
    const f = D.frame;
    let v = 0;
    if (f < DASH.orient) v = 0;
    else if (f < DASH.impulse + 1) v = D.vp * smooth((f - DASH.orient) / (DASH.impulse + 1 - DASH.orient));
    else if (f < DASH.travel + 1) v = D.vp;
    else v = D.vp * lerp(1, 0.2, smooth((f - DASH.travel - 1) / (DASH.frames - DASH.travel - 1)));
    // giro durante a orientação para dashes frontais
    if (f < DASH.orient + 2 && D.local.z > 0.5) S.yaw = moveTowardsAngle(S.yaw, yawFromDir(D.dir), 12 * dt);
    S.vel.x = D.dir.x * v; S.vel.z = D.dir.z * v;
    if (!S.grounded) S.vel.y = Math.max(S.vel.y, f < DASH.travel ? 0 : S.vel.y);
    S.dash.frame = f;
    // Voltrix: contato causa dano ao longo do trajeto
    if (D.voltrix && f > DASH.orient && f < DASH.travel + 2) {
      const a = _v[8].set(S.pos.x, S.pos.y + 1.1, S.pos.z), b = _v[9].copy(a).addScaledVector(D.dir, 0.8);
      ctx.combat.hitCapsule(a, b, 0.9, { damage: this.coreCtl.ab.dmg, stab: 25, dir: D.dir.clone(), hitId: D.hitId, team: this.team, kind: 'eletrico', owner: this });
    }
    if (f >= DASH.frames) { this.dash = null; S.dash = null; S.mode = S.grounded ? 'ground' : 'air'; const ue = this.coreCtl.onBrake(0.5); if (ue > 0) this.events.push({ type: 'kineticRecover', ue }); }
  }

  // ---------- salto: 0–6 compressão; 7–12 impulso; ar; pré-contato; contato/amortecimento ----------
  _jumpTick(dt, inp, ctx) {
    const S = this.S, J = this.jump;
    if (J && J.phase === 'prep') {
      J.t += dt;
      if (J.t >= J.prep) {
        const h = this.ch.jump.height * this.coreCtl.jumpMul() * (this.sys.pBand.id === 'limitada' || this.sys.pressureLocked ? 0.7 : 1);
        S.vel.y = Math.sqrt(2 * GRAVITY * h);
        S.grounded = false; J.phase = 'rise'; J.t = 0; this.sys.usePressure(5);
        this.events.push({ type: 'jump', pos: S.pos.clone() });
      }
    } else if (J && J.phase === 'rise') { J.t += dt; if (S.vel.y <= 0.5) J.phase = 'air'; }
    S.jump = J ? { phase: J.phase, t: J.t, prep: J.prep } : null;
  }

  // ---------- movimento com colisão (cápsula) e apoio no chão ----------
  _move(dt, rootDelta, ctx) {
    const S = this.S, r = this.radius, world = this.world;
    const delta = _v[6].copy(S.vel).multiplyScalar(dt).add(rootDelta);
    // plataforma móvel: carrega o robô
    if (S.grounded && this.groundCol && this.groundCol.kinematic) {
      delta.addScaledVector(this.groundCol.vel, dt);
      if (this.groundCol.angVelY) { S.yaw += this.groundCol.angVelY * dt; const rel = _v[7].subVectors(S.pos, this.groundCol.center); const a = this.groundCol.angVelY * dt; const c = Math.cos(a), s = Math.sin(a); delta.x += rel.x * c + rel.z * s - rel.x; delta.z += -rel.x * s + rel.z * c - rel.z; }
    }
    // varredura horizontal (não atravessa paredes em velocidade de dash)
    const hd = _v[8].set(delta.x, 0, delta.z); const hl = hd.length();
    if (hl > r * 0.5) {
      hd.divideScalar(hl);
      const o = _v[9].set(S.pos.x, S.pos.y + this.stepUp + r + 0.05, S.pos.z);
      const h = world.sphereCast(o, hd, r * 0.92, hl, { ignore: (c) => c.tag === 'actor' || !!c.body });
      if (h) { const k = Math.max(0, h.dist - 0.02) / hl; delta.x *= k; delta.z *= k; }
    }
    S.pos.add(delta);
    // contatos laterais/teto (2 iterações)
    for (let it = 0; it < 2; it++) {
      const a = _v[7].set(S.pos.x, S.pos.y + this.stepUp + r * 0.6, S.pos.z), b = _v[8].set(S.pos.x, S.pos.y + this.height - r, S.pos.z);
      const cs = world.capsuleContacts(a, b, r, this._cs || (this._cs = []), { ignore: (c) => c.tag === 'actor' });
      for (const c of cs) {
        const n = c.normal;
        if (c.collider.body) { this._pushBody(c, dt); }
        if (n.y > 0.6) continue;               // chão tratado pela sonda
        if (n.y < -0.5) {
          // teto de verdade só no ar; apoiado no chão, um bloco inclinado sobre o corpo empurra para o lado (nunca para dentro do piso)
          if (!S.grounded) { S.pos.y -= c.depth; if (S.vel.y > 0) S.vel.y = 0; continue; }
          const l2 = Math.hypot(n.x, n.z); if (l2 < 0.15) continue;
          S.pos.x += n.x / l2 * c.depth; S.pos.z += n.z / l2 * c.depth; continue;
        }
        const nh = _v[9].set(n.x, 0, n.z); const l = nh.length(); if (l < 1e-4) continue; nh.divideScalar(l);
        const push = c.collider.body ? c.depth * 0.5 : c.depth;
        S.pos.addScaledVector(nh, push);
        const vn = S.vel.x * nh.x + S.vel.z * nh.z;
        if (vn < 0) { S.vel.x -= nh.x * vn; S.vel.z -= nh.z * vn; }
        if (c.collider.tag === 'boss' && c.collider.vel) { S.vel.x += c.collider.vel.x * 0.2; S.vel.z += c.collider.vel.z * 0.2; }
      }
    }
    // sonda do chão
    const wasGrounded = S.grounded;
    const rising = S.vel.y > 0.5;
    const probe = this.stepUp + (wasGrounded ? 0.35 : 0.05) + Math.max(0, -S.vel.y * dt);
    const o = _v[7].set(S.pos.x, S.pos.y + this.stepUp + r * 0.9, S.pos.z);
    let h = rising ? null : world.sphereCast(o, _v[8].set(0, -1, 0), r * 0.85, probe + r * 0.05, { ignore: (c) => c.tag === 'actor' });
    let gy;
    if (h && h.normal.y > 0.55) gy = o.y - h.dist - r * 0.85;   // centro da esfera no contato menos o raio
    else if (!rising) {
      // reserva: a esfera pode começar dentro de um obstáculo (vão estreito entre destroços) e não achar o piso; o raio fino acha
      const hr = world.raycast(o, _v[8].set(0, -1, 0), probe + r * 0.9 + 0.05, { ignore: (c) => c.tag === 'actor' });
      if (hr && hr.normal.y > 0.55) { h = hr; gy = hr.point.y; }
    }
    if (h && h.normal.y > 0.55) {
      if (!wasGrounded) this._land(gy);
      S.pos.y = gy; S.grounded = true; if (S.vel.y < 0) S.vel.y = 0;
      this.groundCol = h.collider; this.groundMat = h.collider.matName; this.groundN.copy(h.normal);
      // empurrão de rampa íngreme: escorrega levemente
      if (h.normal.y < 0.75) { S.vel.x += h.normal.x * 4 * dt; S.vel.z += h.normal.z * 4 * dt; }
    } else {
      if (wasGrounded && !rising && !this.jump) this.events.push({ type: 'leaveGround' });
      S.grounded = false; this.groundCol = null;
    }
    if (S.grounded) { this.airT = 0; this.airDashUsed = false; this.landT += dt; } else { this.airT += dt; this.peakVy = Math.min(this.peakVy, S.vel.y); }
    // estado do animador
    if (this.dash) S.mode = 'dash';
    else S.mode = S.grounded ? 'ground' : 'air';
    if (!S.grounded) {
      // recolhe pernas após o impulso; pré-contato estima o chão e alinha pés
      S.airTuck = clamp(this.airT / 0.25, 0, 1) * (S.vel.y > -4 ? 1 : 0.7);
      const gd = world.raycast(_v[7].set(S.pos.x, S.pos.y + 0.3, S.pos.z), _v[8].set(0, -1, 0), 8, { ignore: (c) => c.tag === 'actor' });
      const tc = gd && S.vel.y < 0 ? (gd.dist - 0.3) / Math.max(1, -S.vel.y) : 9;
      S.preContact = clamp(1 - (tc - 0.05) / 0.25, 0, 1);
    } else { S.preContact = 0; }
  }
  _land(gy) {
    const S = this.S;
    const v = -Math.min(S.vel.y, this.peakVy);
    S.landImpact = v; this.landT = 0; this.peakVy = 0;
    if (this.jump) this.jump = null;
    S.jump = null;
    this.events.push({ type: 'land', strength: v / 10, pos: new V3(S.pos.x, gy, S.pos.z), mat: this.groundMat });
    { const ue = this.coreCtl.onBrake(v / 12); if (ue > 0) this.events.push({ type: 'kineticRecover', ue }); }
    // queda alta: compressão forte, perda de equilíbrio limitada
    if (v > 16) { this.balance += (v - 16) * 6; this.balanceT = 0; this.sys.usePressure(4); }
  }
  _pushBody(c, dt) {
    const b = c.collider.body; const S = this.S;
    const n = c.normal; // aponta da caixa para o robô
    const push = _v[9].set(-n.x, 0, -n.z); if (push.lengthSq() < 1e-4) return; push.normalize();
    const vrel = (S.vel.x - b.vel.x) * push.x + (S.vel.z - b.vel.z) * push.z;
    // empurra pela intenção (joystick), não só pela velocidade que sobrou: o contato zera a velocidade do robô
    // contra a caixa a cada passo e sobrava ~800 N, menos que o atrito de duas caixas empilhadas
    const dv = this.driveVel ? this.driveVel.x * push.x + this.driveVel.z * push.z : 0;
    const vpush = Math.max(vrel, dv - (b.vel.x * push.x + b.vel.z * push.z));
    if (vpush <= 0) return;
    const Fmax = 9000 * this.sys.forceMul;          // força limitada
    const J = Math.min(Fmax * dt, vpush * Math.min(b.mass, this.mass) * 0.6);
    b.applyImpulse(push.clone().multiplyScalar(J), c.point);
    // resistência: corpo pesado freia o robô
    const k = clamp(b.mass / (b.mass + this.mass), 0, 0.9);
    if (vrel > 0) { S.vel.x -= push.x * vrel * k * 0.5; S.vel.z -= push.z * vrel * k * 0.5; }
  }

  // ---------- pós-pose: varredura da lâmina, disparo pela boca real, volumes de dano ----------
  _postPose(dt, inp, ctx) {
    const S = this.S, rig = this.rig;
    rig.root.updateMatrixWorld(true);
    // volumes de dano (esferas nos ossos)
    for (const h of this.hurt) {
      const a = rig.bones[h.a].getWorldPosition(h.c);
      if (h.b) a.lerp(rig.bones[h.b].getWorldPosition(_v[0]), 0.5);
      if (h.a === 'head') h.c.y += 0.08;
    }
    rig.bones.chest.getWorldPosition(this.center);
    this.lockPoint.copy(this.center);
    // lâmina
    const w = this.weapon, a = this.act;
    if (w.def.kind === 'melee' && w.inHand) {
      const B = this.blade;
      B.pa.copy(B.a); B.pb.copy(B.b);
      w.bladeBase.getWorldPosition(B.a); w.bladeTip.getWorldPosition(B.b);
      if (a && a.kind === 'blade') {
        const k = BLADE[a.name];
        const hitW = a.name === 'heavy' ? [27, 35] : k.hit;
        const active = a.frame >= hitW[0] && a.frame <= hitW[1] + 1;
        if (active && B.valid && ctx && (!(k.chain || k.counter) || a.committed)) {
          const def = w.def, heavy = a.name === 'heavy';
          const dmg = def.damage * (heavy ? def.heavy.damageMul : k.dmg || 1) * this.coreCtl.dmgMul(this.sys.temperature) * this.sys.forceMul;
          const stab = def.stability * (heavy ? def.heavy.stabMul : k.stab || 1) * this.sys.forceMul * this.coreCtl.stabOutMul();
          const dir = _v[1].subVectors(B.b, B.pb); dir.y = 0; if (dir.lengthSq() < 1e-6) this.forward(dir); dir.normalize();
          dir.lerp(this.forward(_v[2]), 0.5).normalize();
          const hits = ctx.combat.sweepBlade({ owner: this, team: this.team, a0: B.pa, b0: B.pb, a1: B.a, b1: B.b, radius: 0.1, hitId: B.hitId, damage: dmg, stab, dir: dir.clone(), kind: heavy ? 'lamina_pesada' : 'lamina', only: a.target || null });
          if (hits.length) {
            // micro-pausa de contato: braço sente a resistência
            this.anim.hit(_v[3].copy(dir).negate(), 0.12, S.yaw);
            this.events.push({ type: 'bladeHit', point: hits[0].point.clone(), heavy: heavy || !!k.counter });
          }
        }
        B.valid = true;
      } else B.valid = false;
    }
    if (a && (a.kind === 'strike' || (a.kind === 'counter' && a.def) || (a.kind === 'finisher' && a.contact))) this._strikeSweep(a, ctx);
    else this.strikeHit.valid = false;
    if (this.fireQueued && ctx) this._fire(ctx);
  }
  // varredura real do punho/pé entre o tick anterior e o atual; dano só por contato (A3–A5), uma vez por alvo
  _strikeSweep(a, ctx) {
    const H = this.strikeHit, d = a.def, b = this.rig.bones, dm = this.rig.dims;
    // contra-ataque: fase de contato atual (membro, janela e fração do dano); golpe normal: janela A3–A5
    const c = a.contact || { limb: d.limb, kind: d.kind, from: CONTACT[0], to: CONTACT[1] + 0.5, dmg: d.dmg, stab: d.stab };
    const ctr = a.kind === 'counter' || a.kind === 'finisher';
    H.pa.copy(H.a); H.pb.copy(H.b);
    if (c.kind === 'punch') {
      const hb = b[c.limb === 'lh' ? 'hand_L' : 'hand_R'];
      hb.localToWorld(H.a.set(0, -dm.hand * 0.2, 0)); hb.localToWorld(H.b.set(0, -dm.hand * 0.9, 0));
    } else {
      const fb = b[c.limb === 'lf' ? 'foot_L' : 'foot_R'];
      fb.localToWorld(H.a.set(0, -dm.ankle * 0.6, -dm.foot * 0.3)); fb.localToWorld(H.b.set(0, -dm.ankle * 0.6, dm.foot * 0.55));
    }
    const af = a.af;
    if (H.valid && ctx && af >= c.from && af <= c.to) {
      const S = this.S;
      const dmg = UNARMED.damage * c.dmg * (ctr ? d.dmgTotal : 1) * this.coreCtl.dmgMul(this.sys.temperature) * this.sys.forceMul;
      const stab = UNARMED.stability * c.stab * (ctr ? d.stabTotal : 1) * this.sys.forceMul * this.coreCtl.stabOutMul();
      const dir = _v[1].subVectors(H.b, H.pb); dir.y = 0; if (dir.lengthSq() < 1e-6) this.forward(dir); dir.normalize();
      dir.lerp(this.forward(_v[2]), 0.6).normalize();
      const hits = ctx.combat.sweepBlade({ owner: this, team: this.team, a0: H.pa, b0: H.pb, a1: H.a, b1: H.b, radius: c.kind === 'kick' ? 0.13 : c.commit ? 0.15 : 0.11, hitId: H.hitId, damage: dmg, stab, dir: dir.clone(), kind: c.kind === 'kick' ? 'chute' : 'soco', only: a.target || null, finisher: a.kind === 'finisher' ? { react: c.react, commit: !!c.commit } : undefined });
      if (hits.length && a.kind === 'finisher') { a.hit = a.hit || {}; a.hit[c.react] = this.tk; if (c.commit) this._finisherCommit(a, hits[0].point); }
      if (hits.length) {
        this.anim.hit(_v[3].copy(dir).negate(), d.hydraulic || ctr ? 0.2 : 0.08, S.yaw);
        this.events.push({ type: 'strikeHit', point: hits[0].point.clone(), name: d.id, heavy: !!d.hydraulic || ctr, counter: ctr });
      }
    }
    H.valid = true;
  }

  // ---------- travamento de alvo (assistência) ----------
  _toggleLock(ctx, inp) {
    if (this.lock) { this.lock = null; this.lockAcq = 0; this.events.push({ type: 'lock', on: false }); return; }
    const camF = _lk[0].set(Math.sin(inp.camYaw || 0), 0, Math.cos(inp.camYaw || 0));
    let best = null, bs = -Infinity;
    const range = 42 * this.sys.aimMul;
    for (const e of ctx.combat.enemiesOf(this.team)) {
      const to = _lk[1].subVectors(e.lockPoint || e.center, this.S.pos); const d = to.length(); if (d > range) continue;
      to.y = 0; to.normalize();
      const s = to.dot(camF) * 2 - d / range + (e.isBoss ? 0.4 : 0);
      if (to.dot(camF) < 0.2) continue;
      if (s > bs) { bs = s; best = e; }
    }
    if (best) { this.lock = best; this.lockAcq = 0; this.lockLost = 0; this.events.push({ type: 'lock', on: true }); }
    else this.events.push({ type: 'denied', what: 'alvo' });
  }
  _updateLock(dt, ctx) {
    const L = this.lock; if (!L) return;
    if (!L.alive) { this.lock = null; return; }
    // aquisição progressiva (coprocessador +15%), sensores danificados reduzem assistência
    this.lockAcq = Math.min(1, this.lockAcq + dt / (0.35 / (1 + (this.mods.lockSpeed || 0))) * this.sys.aimMul);
    const p = L.lockPoint || L.center;
    const d = p.distanceTo(this.center);
    const dir = _lk[0].subVectors(p, this.center).normalize();
    const occl = this.world.raycast(this.center, dir, d - 0.5, { bodies: false, ignore: (c) => c.tag === 'actor' || c.tag === 'boss' || c.tag === 'guard' });
    if (occl || d > 50) this.lockLost += dt; else this.lockLost = 0;
    if (this.lockLost > 1.5) { this.lock = null; this.events.push({ type: 'lock', on: false }); }
  }

  // ---------- dano recebido ----------
  receiveHit(hit) {
    if (this.dead || this.boot) return null;
    const S = this.S, sys = this.sys;
    // esquiva: janela de impulso/deslocamento do dash
    if (this.dash && this.dash.frame >= 4 && this.dash.frame <= 14) return { evaded: true, damage: 0 };
    // defesa perfeita: pressão nova até `window` ticks antes deste impacto (ticks de simulação, não de render)
    const win = this.settings.parryAssist ? PERFECT.assist : PERFECT.window;
    if (this.parryArm != null && this.tk - this.parryArm >= 0 && this.tk - this.parryArm <= win && S.mode === 'ground' && parryable(hit)) {
      const r = this._perfectDefense(hit); if (r) return r;
    }
    if (this.act && (this.act.kind === 'emote' || this.act.kind === 'idle')) this._endAction(true);   // sem guarda automática: o dano cancela
    let dmg = hit.damage;
    const dir = hit.dir ? _v[0].copy(hit.dir) : _v[0].set(0, 0, 0);
    // defesa: cobre a frente; impacto altera pose e pressão
    let blocked = false;
    if (S.defending && this.anim.defW.x > 0.4) {
      const fwd = this.forward(_v[1]);
      const front = -(dir.x * fwd.x + dir.z * fwd.z);
      const k = front > 0.2 ? 0.65 : 0.25;
      dmg *= 1 - k; blocked = front > 0.2;
      sys.spend(Math.min(sys.energy, 2 + hit.damage * 0.03), 'defesa'); sys.usePressure(2 + (hit.stab || 0) * 0.08); sys.addHeat(1 + hit.damage * 0.01, 'corpo');
    }
    dmg *= this.coreCtl.impactMul(hit.kind);
    if (this.mods.impactReduction && (hit.kind === 'impact' || hit.kind === 'splash')) dmg *= 1 - this.mods.impactReduction;
    dmg *= 1 - this.coreCtl.reduction();
    dmg = this.coreCtl.absorb(dmg);
    sys.hp = Math.max(0, sys.hp - dmg);
    // condição localizada
    const part = hit.part || this._partAt(hit.point);
    sys.damagePart(part, dmg * 0.1); if (part !== 'torso') sys.damagePart('torso', dmg * 0.02);
    this.combatT = 8;
    // equilíbrio: leve -> reação localizada; médio -> desloca tronco/passo corretivo; pesado -> queda
    let st = (hit.stab || 0) / sys.stabilityMul / this.coreCtl.stabResist() / (1 + (this.mods.stability || 0) * 0);
    if (S.defending) st *= 0.45 * this.coreCtl.defendStabMul();
    // impactos leves acumulam só até 90 (cambaleiam, mas não empilham até a queda)
    this.balance = st < LIGHT_STAB ? Math.max(this.balance, Math.min(90, this.balance + st)) : this.balance + st; this.balanceT = 0;
    const hd = _v[2].copy(dir); hd.y = 0; if (hd.lengthSq() < 1e-4) this.forward(hd).negate(); hd.normalize();
    if (S.mode === 'ragdoll' || S.mode === 'recover') {
      if (S.mode === 'ragdoll') this.rd.applyImpulse(hit.point, hd.clone().multiplyScalar(2 + st * 0.05), 0.8);
    } else if ((st >= 70 || hit.launch || (this.balance >= 110 && st >= LIGHT_STAB)) && this.armorT <= 0) {
      // queda: golpe pesado, lançamento ou acúmulo terminado por um golpe médio (impactos leves sozinhos,
      // como tiros de drone e choques do piso, nunca derrubam)
      this._knockdown(hd, st, hit);
    } else if (st >= 28 || (this.balance > 70 && this.poiseT <= 0)) {
      // cambaleio; janela de firmeza de 1 s depois dele: impactos leves não emendam outro cambaleio
      this.poiseT = 1.0;
      this.anim.hit(hd, 0.9, S.yaw);
      S.correctiveStep = hd.clone().multiplyScalar(0.5);
      S.vel.addScaledVector(hd, Math.min(6, st * 0.08) * this.coreCtl.knockMul());
      this.stagger = Math.min(1, this.stagger + 0.6);
      if (this.act && this.act.kind !== 'swap') this._endAction(true);
      this.cannon = null; S.charge = 0;
    } else {
      this.anim.hit(hd, clamp(0.2 + st * 0.02, 0.15, 0.6), S.yaw);
    }
    this.events.push({ type: 'hurt', dmg, blocked, point: hit.point ? hit.point.clone() : this.center.clone(), part, kind: hit.kind });
    return { damage: dmg, blocked, weak: 1 };
  }
  _partAt(p) {
    if (!p) return 'torso';
    let best = 'torso', bd = Infinity;
    for (const h of this.hurt) { const d = h.c.distanceTo(p) - h.r; if (d < bd) { bd = d; best = h.part; } }
    return best;
  }
  _knockdown(dir, st, hit) {
    const S = this.S;
    if (this.act) this._endAction(true);
    this.dash = null; S.dash = null; this.jump = null; S.jump = null; this.cannon = null; S.charge = 0; S.defending = false;
    // 1850 kg: um golpe médio derruba e arrasta ~3 m; só os golpes mais pesados lançam longe (antes ~8 m em qualquer queda)
    const v = _v[3].copy(dir).multiplyScalar(clamp(st * 0.03, 1.4, 5) * this.coreCtl.knockMul()); v.y = (hit.launch ? hit.launch : 2.5) * (0.5 + 0.5 * this.coreCtl.knockMul());
    const stiff = clamp(0.5 * (this.sys.energy > 10 ? 1 : 0.5), 0.15, 0.6);
    this.rig.root.updateMatrixWorld(true);
    this.rd.start(v.clone().add(S.vel), [{ point: hit.point || this.center, dv: dir.clone().multiplyScalar(1.5), radius: 0.8 }], stiff);
    S.mode = 'ragdoll'; this.balance = 0; this.ragT = 0;
    this.events.push({ type: 'knockdown', pos: S.pos.clone() });
  }
  _ragdollTick(dt) {
    const S = this.S, rd = this.rd;
    this.ragT = (this.ragT || 0) + dt;
    rd.step(dt); rd.applyToRig();
    S.pos.copy(this.rig.root.position);
    S.vel.set(0, 0, 0); S.grounded = false;
    for (const c of rd.contacts) if (c && c.collider.material && rd.speed > 3 && Math.random() < 0.05) this.events.push({ type: 'impact', point: c.point.clone(), material: c.collider.matName, strength: 0.5 });
    if (this.dead) return;
    // recuperação: após assentar; sem energia mínima, aguarda (sem travar indefinidamente)
    const settled = (rd.settleT > 0.25 && this.ragT > 0.7) || this.ragT > 3.2;
    if (settled && (this.sys.energy > 4 || this.ragT > 6)) {
      const arm = this.sys.condition.braco_R <= 25 ? 'R' : this.sys.condition.braco_L <= 25 ? 'L' : null;
      const g = this.world.raycast(_v[0].set(rd.p[0].x, rd.p[0].y + 0.5, rd.p[0].z), _v[1].set(0, -1, 0), 4, { ignore: (c) => c.tag === 'actor' });
      S.pos.y = g ? g.point.y : S.pos.y;
      const leg = this.sys.condition.perna_R <= 25 ? 'R' : this.sys.condition.perna_L <= 25 ? 'L' : null;
      const R = this.anim.startRecovery(rd, S, { allowWall: true, armDamaged: arm, legDamaged: leg, thrustOk: this.sys.energy > 15 });
      rd.active = false; S.mode = 'recover'; this.sys.usePressure(12);
      this.events.push({ type: 'recoverStart', wall: !!R.wall, ctx: R.ctx.kind, cls: R.cls, crawl: !!R.crawl, leg });
    }
  }
  _recoverTick(dt) {
    const R = this.anim.recovery; const S = this.S;
    if (R && R.events.length) { for (const e of R.events) this.events.push(e); R.events.length = 0; }
    if (R && R.done && R.endPos) {
      S.pos.copy(R.endPos); S.yaw = R.yaw; S.vel.set(0, 0, 0); S.mode = 'ground'; S.grounded = true;
      this.anim.recovery = null; this.anim.beginBlend(0.3);
      this.armorT = 1.0; this.events.push({ type: 'recovered' });
      if (this.weapon.reloadF != null && this.weapon.ammo <= 0) this._startReload();   // retoma a recarga após levantar
    }
    if (R) this.extraHeat += 0.4;
  }
  _die() {
    this.dead = true; this.alive = false;
    this.shutdown = { t: 0 };
    if (this.S.mode !== 'ragdoll') { this.rig.root.updateMatrixWorld(true); this.rd.start(this.S.vel.clone(), [], 0.0); this.S.mode = 'ragdoll'; this.ragT = 0; }
    this.rd.stiff = 0;   // colapso total apenas no desligamento
    this.events.push({ type: 'shutdown', pos: this.S.pos.clone() });
  }
  _respawn() {
    const S = this.S; S.pos.copy(this.spawn); S.vel.set(0, 0, 0); S.yaw = this.spawnYaw; S.mode = 'ground';
    this.sys.hp = Math.max(1, this.sys.hp - this.sys.maxHp * 0.1);
    this.anim.initialized = false; this.anim.resetInterp();
    this.events.push({ type: 'respawn' });
  }
  // reparo completo + reinicialização (núcleo -> circuitos -> sensores -> pressão -> postura)
  restoreAndReboot() {
    this.sys.restoreAll();
    for (const e of this.sys.drainEvents()) this._sysEvent(e);
    this.dead = false; this.alive = true; this.shutdown = null; this.cannon = null; this.S.charge = 0;
    if (this.act) this._endAction(true);
    this.lock = null; this.lockAcq = 0; this.balance = 0; this.stagger = 0; this.poiseT = 0; this.combatT = 0;
    this.boot = { t: 0, dur: 3.0 }; this._setPower(0);
  }
  dispose() {
    this.setHitboxDebug(false);
    this.rig.root.removeFromParent();
    this.rig.root.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
  }
  applySlow(k, t) { this.slow = Math.max(this.slow, k); this.slowT = Math.max(this.slowT, t); }
  _sysEvent(e) {
    this.events.push({ ...e, sys: true });
    if (e.type === 'partBand') this._damageLook(e.group, e.band);
    if (e.type === 'critical' && e.on) { if (this.act && this.act.kind === 'blade') this._endAction(true); this.cannon = null; this.S.charge = 0; }
  }
  // desgaste visual por grupo: placas queimadas progressivamente; desativada apaga luzes do grupo
  _damageLook(group, band) {
    const parts = this._partsByGroup[group]; if (!parts) return;
    const frac = { normal: 0, desgaste: 0.18, reduzida: 0.38, falhas: 0.6, desativada: 0.75 }[band] ?? 0;
    parts.forEach((p, i) => {
      const base = p.mesh.userData.baseMat;
      const isPaint = p.mat === 'main' || p.mat === 'sec' || p.mat === 'extra' || p.mat === 'gray';
      const isGlow = p.mat === 'emis';
      const h = ((i * 2654435761) >>> 0) / 4294967296;
      if (isPaint) p.mesh.material = h < frac ? scorchedMat() : base;
      if (isGlow) p.mesh.visible = !(band === 'desativada' && h < 0.8);
    });
    this.damageLook[group] = band;
  }

  // ================= render (interpolado) =================
  render(alpha, dt) {
    const S = this.S;
    this.anim.applyInterpolated(alpha);
    // energia visual: inicialização / desligamento
    if (this.boot) { const k = this.boot.t / this.boot.dur; this._setPower(smooth(k / 0.45)); this.rig.coreEmitter.update(dt, smooth(k / 0.2), 0); }
    else if (this.shutdown) { this.shutdown.t += dt; const k = this.shutdown.t; this._setPower(Math.max(0, 1 - k / 1.2) * (k < 0.4 ? 1 : 0.6)); }
    else if (this._power < 1) this._setPower(Math.min(1, this._power + dt * 2));
    const T = this.sys.temperature;
    const heat = clamp((T - 40) / 80, 0, 1);
    const power = this.shutdown ? Math.max(0, 1 - this.shutdown.t / 2) : this.boot ? smooth(this.boot.t / this.boot.dur / 0.2) : 1;
    // falhas: luzes do visor oscilam com sensores danificados
    if (this.sys.condition.cabeca <= 25 && !this.shutdown && Math.random() < 0.04) this.rig.mats.visor.emissiveIntensity = this._visorBase * 0.2;
    this.rig.updateMechanisms(dt, { heat, power, boost: this.coreCtl.boost, thrust: this.anim.recoveryThrust || 0, core: this.coreCtl.mech, anchor: this.coreCtl.anchored() });
    const w = this.weapon;
    for (const ww of this.weapons) {
      ww.heatVis = damp(ww.heatVis, ww === w ? clamp((this.sys.zoneTemp('arma') - 40) / 70, 0, 1) : 0, 2, dt);
      const rl = this.act && this.act.kind === 'reload' && this.act.w === ww ? this.act.vis : null;
      ww.update(dt, { attacking: !!(this.act && this.act.kind === 'blade'), boost: this.coreCtl.boost, fired: ww.firedVis, charge: ww === w ? S.charge : 0, heat: ww.heatVis, reload: rl, empty: ww.ammo <= 0 });
      ww.firedVis = false;
    }
    this.anim.selfCol.updateDebug();
  }
  // caixas de colisão das peças (depuração / configuração "mostrar hitboxes")
  setHitboxDebug(on) { this.anim.selfCol.setDebug(this.rig.root.parent, on); }
  // marca disparo para o visual (o tick pode ocorrer várias vezes por quadro)
  flushVisual() { for (const w of this.weapons) if (w.fired) w.firedVis = true; }

  hud() {
    const sys = this.sys, cc = this.coreCtl;
    return {
      ...sys.snapshot(),
      counter: this.counterState(), weapons: this.weapons.map((w) => ({ id: w.def.id, name: w.def.name, kind: w.def.kind, cd: w.cooldown > 0 && w.def.interval ? Math.min(1, w.cooldown / w.def.interval) : 0, ammo: w.ammo, max: w.def.ammo ?? null, reloadPhase: w.reloadPhase || null })),
      reload: this.act && this.act.kind === 'reload' ? this.act.frame / this.act.frames : null,
      wi: this.wi, swapping: !!(this.act && this.act.kind === 'swap'),
      ability: { name: cc.ab.name, core: cc.id, cd: cc.cdFrac, active: cc.active, window: cc.window, charges: cc.charges, ready: cc.canActivate(sys), field: !!cc.field, cost: cc.ab.cost },
      barrier: cc.barrier, barrierMax: cc.barrierMax,
      dashReady: this.dashCd <= 0 && !sys.pressureLocked, interact: this.finishTarget ? 'FINALIZAR' : this.interactTarget ? this.interactTarget.label : null, finish: !!this.finishTarget,
      lock: this.lock ? { acq: this.lockAcq, target: this.lock } : null,
      charge: this.S.charge, mode: this.S.mode, booting: !!this.boot, dead: this.dead, defending: this.S.defending, balance: this.balance,
    };
  }
}

function moveV(v, target, maxDelta) {
  const dx = target.x - v.x, dz = target.z - v.z; const d = Math.hypot(dx, dz);
  if (d <= maxDelta || d < 1e-6) { v.x = target.x; v.z = target.z; return; }
  v.x += dx / d * maxDelta; v.z += dz / d * maxDelta;
}
