// Motor de animação híbrido do robô: FK autoral + IK de mãos/pés + ajuste corporal + molas de servo.
// A cada tick: estado/pose-alvo -> passadas (pés plantados com raycast no chão real) -> pelve/coluna ->
// IK de pernas -> braços (arma, ação, balanço) -> dedos -> instantâneo para interpolação no render.
// Quadros-chave são referência temporal; contatos são recalculados por tick. Independente do FPS.
import * as THREE from 'three';
import { V3, Q, clamp, clamp01, lerp, smooth, smoother, damp, Spring, Spring3, QuatSpring, sampleKeys, basisQuat, noise1, angleDiff, dirFromYaw, F, DEG, rng } from '../core/math.js';
import { twoBone, newIK, setWorldQuat, AX, limitRelative } from './ik.js';
import { SelfCollider } from './selfcollide.js';
import { BLADE, ABILITY, RECOVER, RECOVER_STYLE, BLADE_READY } from './actions.js';
import { FINGERS } from './rig.js';
import { GUARD } from './unarmed.js';
import { readContext, planSupport, groundHit, supportOk, G as REC_G } from './recovery.js';

const _v = Array.from({ length: 16 }, () => new V3());
const _q = Array.from({ length: 8 }, () => new Q());
const _pf = new V3();
const UPV = new V3(0, 1, 0);
const FOOT_B0 = new V3(0, 0, 1), FOOT_P0 = new V3(0, 1, 0);
const HAND_B0 = new V3(0, -1, 0);
const PELVIS_B0 = new V3(0, 1, 0), PELVIS_P0 = new V3(0, 0, 1);

function newFoot(s) {
  return { s, side: s > 0 ? 'L' : 'R', planted: true, swing: false, idleStep: false, t: 0, dur: 0.3,
    pos: new V3(), from: new V3(), to: new V3(), yaw: 0, fromYaw: 0, toYaw: 0, normal: new V3(0, 1, 0), toNormal: new V3(0, 1, 0),
    pitch: 0, heel: 0, collider: null, local: new V3(), ankle: new V3(), q: new Q(), lift: 0, contact: 1, air: new V3(), justLanded: false, matName: 'stone', lastStepT: 0 };
}

export class MechAnimator {
  constructor(rig, world) {
    this.rig = rig; this.ch = rig.ch; this.d = rig.dims; this.world = world;
    const g = this.ch.gait;
    this.time = 0; this.phase = 0; this.moving = false; this.duty = 0.6; this.freq = 1;
    this.feet = { L: newFoot(1), R: newFoot(-1) };
    this.stanceW = this.d.hipW * 1.05;
    this.ik = newIK();
    this.lean = new Spring3(new V3(), Math.max(1.4, g.servoHz * 0.32), 0.62);
    this.pelvisH = new Spring(0, 3.0 + g.servoHz * 0.15, 0.8);
    this.land = new Spring(0, 3.0, 0.5);
    this.pelvisShift = new Spring3(new V3(), 3.5, 0.7);
    this.recoil = new Spring(0, 7, 0.45);
    this.aimW = new Spring(0, 5, 0.9);
    this.torsoW = new Spring(0, 3.2, 0.95);   // antecipação do tronco no giro (lidera quadril e pés)
    this.defW = new Spring(0, 6, 0.85);
    this.handR = new Spring3(new V3(), 14, 0.9); this.handL = new Spring3(new V3(), 12, 0.9);
    this.servo = {};
    for (const n of ['spine1', 'spine2', 'chest', 'neck', 'head', 'clavicle_L', 'clavicle_R', 'upperArm_L', 'upperArm_R', 'foreArm_L', 'foreArm_R']) {
      const hz = n === 'head' || n === 'neck' ? g.servoHz * 1.3 : n.startsWith('upper') || n.startsWith('fore') ? g.servoHz * 1.1 : g.servoHz;
      this.servo[n] = new QuatSpring(hz, g.servoZeta);
    }
    this.fingerCurl = { L: new Spring(0.3, 6, 0.9), R: new Spring(0.3, 6, 0.9) };
    this.look = { yaw: 0, pitch: 0, t: 0, next: 1.5, ty: 0, tp: 0 };
    this.prevVel = new V3(); this.accel = new V3();
    this.prevYaw = 0; this.yawRate = 0;
    this.events = [];      // {type:'step'|'land'|'servo'|'hydraulic', ...}
    this.snapA = null; this.snapB = null;
    this.bonesList = Object.values(rig.bones);
    this.r = rng(this.ch.order * 977);
    this.microT = 0; this.micro = new V3();
    this.mode = 'loco'; this.recovery = null; this.blendFrom = null; this.blendT = 0;
    this.airPose = 0;
    this.initialized = false;
    this.restKnee = 0.04;
    // autocolisão entre as peças do próprio corpo (cápsulas ajustadas às malhas)
    this.selfCol = new SelfCollider(rig); rig.selfCol = this.selfCol;
    this._pinned = { L: false, R: false };
    // ângulo interno mínimo de cotovelo/joelho: peças vizinhas não se dobram uma dentro da outra
    this.minElbow = 0.52; this.minKnee = 0.56;
  }

  // ===== inicialização dos pés no chão =====
  resetFeet(S) {
    for (const f of Object.values(this.feet)) {
      const p = this._idealFoot(S.pos, S.yaw, f.s, _v[0]);
      this._ground(p, f);
      f.pos.copy(p); f.air.copy(p); f.yaw = S.yaw; f.planted = true; f.swing = false; f.idleStep = false; f.heel = 0; f.pitch = 0; f.kick = false; f.ret = false;
      f.normal.copy(f.toNormal);
    }
    this.prevYaw = S.yaw; this.moving = false; this.initialized = true;
  }
  _idealFoot(pos, yaw, s, out, width = 1) {
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    // eixo esquerdo do corpo = (cos, 0, -sin)
    const w = this.stanceW * s * width * (this.stanceK || 1);
    return out.set(pos.x + c * w, pos.y, pos.z - sn * w);
  }
  // Raycast vertical no chão real (pés nunca flutuam persistentemente)
  _ground(p, foot) {
    const o = _v[11].set(p.x, p.y + 1.1, p.z);
    const h = this.world.raycast(o, _v[10].set(0, -1, 0), 2.6, { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' });
    if (h && h.normal.y > 0.45) {
      p.y = h.point.y; foot.toNormal.copy(h.normal); foot.collider = h.collider.kinematic || h.collider.body ? h.collider : null; foot.matName = h.collider.matName;
      return true;
    }
    foot.toNormal.set(0, 1, 0); foot.collider = null; return false;
  }

  // ===== tick principal =====
  tick(dt, S) {
    this.time += dt; this.events.length = 0;
    const rig = this.rig, b = rig.bones, d = this.d, g = this.ch.gait;
    if (!this.initialized) this.resetFeet(S);
    // aceleração e velocidade angular (para inclinação e antecipação)
    this.accel.subVectors(S.vel, this.prevVel).divideScalar(Math.max(dt, 1e-4)); this.prevVel.copy(S.vel);
    this.yawRate = angleDiff(this.prevYaw, S.yaw) / Math.max(dt, 1e-4); this.prevYaw = S.yaw;

    // raiz
    rig.root.position.copy(S.pos);
    rig.root.quaternion.setFromAxisAngle(UPV, S.yaw);
    rig.root.updateMatrixWorld();

    if (S.mode === 'ragdoll') { this.mode = 'ragdoll'; this.initialized = false; this.prevMode = S.mode; return this._snapshot(); }
    // entrada/saída do dash: mistura curta a partir da pose atual (pernas não estalam entre corrida e impulso)
    if ((S.mode === 'dash') !== (this.prevMode === 'dash') && this.initialized && !(this.blendFrom && this.blendDur > 0.15)) this.beginBlend(0.12);
    this.prevMode = S.mode;
    if (S.mode === 'recover') { this._recover(dt, S); this.selfCol.resolve(this, S); return this._snapshot(); }
    this.mode = 'loco';

    // plataformas móveis: pés plantados seguem o colisor
    for (const f of Object.values(this.feet)) if (f.planted && f.collider && f.collider.kinematic) { f.collider.toWorld(f.local, f.pos); }

    this._kickState(S);
    this._gait(dt, S);
    this._body(dt, S);
    this._legs(dt, S);
    this._arms(dt, S);
    this._fingers(dt, S);
    this.selfCol.resolve(this, S);
    this._blendFromSnapshot(dt);
    return this._snapshot();
  }

  // ===== passadas =====
  _gait(dt, S) {
    const g = this.ch.gait, d = this.d;
    const hs = Math.hypot(S.vel.x, S.vel.z);
    const vrun = this.ch.run.speed;
    const sf = clamp(hs / vrun, 0, 1.3);
    this.sf = sf;
    const grounded = S.grounded && S.mode !== 'air' && S.mode !== 'dash' && !(S.jump && S.jump.phase === 'rise');
    const feet = this.feet;
    if (!grounded) {
      for (const f of Object.values(feet)) { if (f.planted || f.swing || f.kick || f.ret) { f.planted = false; f.swing = false; f.idleStep = false; f.kick = false; f.ret = false; } }
      this.moving = false;
      return;
    }
    // aterrissagem: planta os pés no chão real
    for (const f of Object.values(feet)) if (!f.planted && !f.swing && !f.kick) {
      const ideal = this._idealFoot(S.pos, S.yaw, f.s, _v[9]);
      const far = Math.hypot(f.air.x - ideal.x, f.air.z - ideal.z) > d.legLen * 0.9;
      f.pos.copy(far ? ideal : f.air); this._ground(f.pos, f); f.normal.copy(f.toNormal); f.planted = true; f.yaw = S.yaw; f.heel = 0;
      f.local.copy(f.pos); if (f.collider) f.collider.toLocal(f.pos, f.local);
      this.events.push({ type: 'step', side: f.side, pos: f.pos.clone(), mat: f.matName, strength: 1.4 });
    }
    // perna que chutou procura novo apoio (passo curto a partir do ar)
    for (const f of Object.values(feet)) if (f.ret) {
      f.t += dt / f.dur;
      this._ground(f.to, f);
      this._swingPose(f, Math.min(1, f.t), 0.3);
      if (f.t >= 1) { f.ret = false; this._plant(f, S, 0.4); }
    }
    const kickSide = this._kickSide;
    // empurrando contra algo sem sair do lugar (parede, boneco, caixa pesada): encerra o ciclo e deixa os
    // passos de acomodação trazerem os pés para baixo do corpo; senão o pé da frente ficava plantado ~1,2 m
    // adiante com a perna esticada no limite enquanto a cadência lenta não chegava ao balanço
    this.blockT = S.moveMag > 0.15 && hs < 0.4 ? (this.blockT || 0) + dt : 0;
    const wantMove = (hs > 0.3 || (S.moveMag > 0.15 && this.blockT < 0.25)) && !S.braceFeet;
    // "passadas/s" do guia = ciclos completos (esq.+dir.) por segundo na corrida; cadência cai ao andar
    // giro rápido (joystick girando, curva fechada): cadência sobe para os pés acompanharem o corpo
    const turnK = clamp((Math.abs(this.yawRate) - 1.2) / 4, 0, 1); this.turnK = turnK;
    let fr = this.ch.run.steps * (0.3 + 0.7 * Math.pow(Math.min(sf, 1.2), 1.2)) * (1 + 0.55 * turnK);
    // passada proporcional à perna: ciclo (esq.+dir.) de no máximo ~1,45 perna andando e ~1,9 correndo;
    // acima disso a cadência sobe (chassis de perna curta dava passos longos, abria as pernas e afundava)
    const maxCycle = d.legLen * lerp(1.45, 1.9, smooth((Math.min(sf, 1.2) - 0.45) / 0.55));
    fr = Math.max(fr, hs / maxCycle);
    const duty = lerp(0.64, 0.4, smooth(sf));
    this.freq = fr; this.duty = duty;
    const swingDur = (1 - duty) / fr, stanceDur = duty / fr;
    if (wantMove && !this.moving) {
      // começa pelo pé mais atrasado em relação à direção do movimento (responde desde o 1º tick)
      const dir = _v[0].set(S.vel.x, 0, S.vel.z); if (dir.lengthSq() < 0.01) dir.copy(S.moveDir || dirFromYaw(S.yaw, _v[0]));
      dir.normalize();
      const dl = _v[1].subVectors(feet.L.pos, S.pos).dot(dir), dr = _v[2].subVectors(feet.R.pos, S.pos).dot(dir);
      const lead = dl < dr ? 'L' : 'R';
      this.phase = lead === 'L' ? duty : (duty + 0.5) % 1;
      this.moving = true;
      // arranque (guia 04 / Vanguard A): pistões comprimem e o centro de massa desloca antes da 1ª passada,
      // sem atrasar o comando (o pé sai no mesmo tick)
      this.land.impulse(-(g.startDip ?? 0.6) * g.crouch * 9);
      this.events.push({ type: 'hydraulic', strength: 0.4 });
      for (const f of Object.values(feet)) if (f.idleStep) { f.idleStep = false; f.swing = false; f.planted = true; }
    }
    if (this.moving) {
      const anySwing = feet.L.swing || feet.R.swing;
      if (!wantMove && !anySwing) {
        // os dois pés plantados: encerra o ciclo; ajuste fino por passos de acomodação
        this.moving = false;
        // frenagem: pistões amortecem (joelhos cedem, sem travar), proporcional à velocidade de entrada
        const k = clamp(this.stopV ?? 0, 0, 7) / 7;
        if (k > 0.15) { this.land.impulse(-k * g.crouch * 14); this.events.push({ type: 'hydraulic', strength: 0.3 + k * 0.6 }); }
      } else this.phase = (this.phase + fr * dt) % 1;
      if (wantMove) this.stopV = hs; // velocidade de referência para a frenagem
    }
    // pé plantado fora do alcance da perna (ficou para trás numa curva/giro): ressincroniza o ciclo para que
    // ele seja o próximo a dar o passo, em vez de a pelve afundar até o chão para alcançá-lo
    const rf = this._reachFoot; this._reachFoot = null;
    if (rf && this.moving && !kickSide && rf.planted && !rf.idleStep) {
      const o = rf.s > 0 ? feet.R : feet.L;
      if (o.planted && !o.swing) { const off = rf.s > 0 ? 0 : 0.5; this.phase = (duty - off + 1.0001) % 1; rf.skipSwing = false; }
      // o outro pé ainda no ar: acelera o fim do balanço dele para liberar o passo
      else if (o.swing && !o.idleStep) this.phase = (this.phase + fr * dt * 1.5) % 1;
    }
    for (const f of Object.values(feet)) {
      const off = f.s > 0 ? 0 : 0.5;
      const u = (this.phase + off) % 1;
      if (f.kick || f.ret) continue;
      // pé de apoio durante o chute: não sai do chão; se estava no ar, termina o passo depressa
      if (kickSide) { if (f.swing && !f.idleStep) { f.t = Math.min(1, f.t + dt / 0.06); this._target(f, S, 0, stanceDur, false); this._swingPose(f, f.t, sf); if (f.t >= 0.999) this._plant(f, S, sf); } continue; }
      if (this.moving) {
        const inSwing = u >= duty;
        if (!inSwing) f.skipSwing = false;
        if (inSwing && f.planted && !f.idleStep && !f.skipSwing) {
          // só levanta se necessário quando está parando
          const ideal = this._idealFoot(S.pos, S.yaw, f.s, _v[3]);
          const need = wantMove || f.pos.distanceTo(ideal) > 0.12;
          // retomada em velocidade (fim do dash, aterrissagem correndo): se a janela de balanço já passou da
          // metade, o pé espera o próximo ciclo em vez de "teleportar" para o fim do passo
          const t0 = (u - duty) / (1 - duty);
          if (need && t0 > 0.5) f.skipSwing = true;
          else if (need) { this._liftOff(f, S); f.t0 = t0 > 0.08 ? t0 : 0; f.t = t0; }
        }
        if (f.swing && !f.idleStep) {
          // o tempo do balanço só avança e com velocidade limitada: a janela de balanço depende da velocidade
          // (duty 0,40 correndo → 0,64 parado) e uma parada brusca (colisão, fim do dash) a deslocava sob o pé,
          // que era plantado no mesmo quadro no alvo de corrida (~1,6 m adiante, "teletransporte")
          const tw = inSwing ? (u - duty) / (1 - duty) : 1;
          f.t = clamp(tw, f.t, f.t + dt / 0.16);
          // balanço iniciado no meio da janela: tempo reescalado para 0..1 (trajetória completa, mais rápida)
          const tt = f.t0 ? clamp((f.t - f.t0) / (1 - f.t0), 0, 1) : f.t;
          const remaining = (1 - f.t) * swingDur;
          this._target(f, S, remaining, stanceDur, wantMove);
          this._swingPose(f, tt, sf);
          if (f.t >= 0.999) { f.t0 = 0; this._plant(f, S, sf); }
        } else if (f.planted) {
          // rolamento do pé no fim do apoio (calcanhar sobe, ponta fica)
          const st = u < duty ? u / duty : 1;
          const roll = g.footRoll * (0.25 + 0.45 * Math.min(sf, 1));
          f.heel = damp(f.heel, wantMove ? smooth((st - 0.55) / 0.45) * roll : 0, 18, dt);
          // calcanhar → sola: a ponta desce sob carga logo após o contato
          f.pitch = damp(f.pitch, 0, 15, dt);
        }
      }
    }
    if (!this.moving) {
      for (const f of Object.values(feet)) if (f.planted) { f.pitch = damp(f.pitch, 0, 15, dt); f.heel = damp(f.heel, 0, 12, dt); }
      this._idleSteps(dt, S);
    }
    // passos corretivos solicitados (equilíbrio)
    if (S.correctiveStep && !this.moving) { this._forceStep(S.correctiveStep, S); S.correctiveStep = null; }
  }
  // chute desarmado: a perna sai do ciclo de passadas enquanto o golpe dura; ao terminar, procura novo apoio
  _kickState(S) {
    const st = S.strike;
    const side = st && st.kind === 'kick' && S.grounded && S.mode === 'ground' ? (st.limb === 'lf' ? 'L' : 'R') : null;
    if (side === this._kickSide) return;
    if (this._kickSide) { // fim do chute: passo curto do ar até o chão, à frente do corpo
      const f = this.feet[this._kickSide];
      if (f.kick) {
        f.kick = false; f.ret = true; f.swing = true; f.planted = false; f.idleStep = false; f.t = 0;
        f.from.copy(f.pos); f.fromYaw = f.yaw; f.startHeel = 0;
        const ahead = _v[0].copy(S.pos).addScaledVector(S.vel, 0.16);
        this._idealFoot(ahead, S.yaw, f.s, f.to); this._ground(f.to, f); f.toYaw = S.yaw;
        f.dur = 0.15 * (6.5 / (this.ch.gait.servoHz + 2.5)) * 1.5; f.lift = 0.03;
      }
    }
    this._kickSide = side;
    if (side) {
      const f = this.feet[side];
      f.kick = true; f.planted = false; f.swing = false; f.idleStep = false; f.ret = false;
      this._ankleTarget(f, f.kickFrom || (f.kickFrom = new V3()));
      this.events.push({ type: 'hydraulic', strength: 0.35 });
    }
  }
  _liftOff(f, S) {
    // destino renovado a cada passo: nunca reaproveita o alvo de um passo antigo (antes de dash/salto)
    f.planted = false; f.swing = true; f.t = 0; f.t0 = 0; f.fresh = true; f.from.copy(f.pos); f.to.copy(f.pos); f.fromYaw = f.yaw; f.lift = this.ch.gait.lift;
    f.startHeel = f.heel;
  }
  _target(f, S, remaining, stanceDur, wantMove) {
    const pred = _v[4].copy(S.pos).addScaledVector(S.vel, remaining);
    const yawP = S.yaw + clamp(this.yawRate * remaining, -0.6, 0.6);
    const tgt = this._idealFoot(pred, yawP, f.s, _v[5]);
    // antecipação do apoio: menor em giro rápido (a direção da velocidade muda antes do passo terminar)
    if (wantMove) tgt.addScaledVector(_v[6].set(S.vel.x, 0, S.vel.z), stanceDur * 0.5 * (1 - 0.6 * (this.turnK || 0)));
    // sem cruzar pernas: mantém separação lateral mínima em relação ao outro pé
    const other = f.s > 0 ? this.feet.R : this.feet.L;
    const left = _v[7].set(Math.cos(yawP), 0, -Math.sin(yawP));
    const sep = _v[8].subVectors(tgt, other.pos).dot(left) * f.s;
    const minSep = this.stanceW * 1.3;
    if (sep < minSep) tgt.addScaledVector(left, (minSep - sep) * f.s);
    // limita alcance da passada
    // alcance da passada: cobre o deslocamento do corpo por ciclo (corrida) sem esticar além do possível
    const hsp = Math.hypot(S.vel.x, S.vel.z);
    const maxStride = Math.max(this.d.legLen * 1.45, hsp / Math.max(this.freq, 0.5) * 1.15 + 0.3);
    const fromD = _v[9].subVectors(tgt, f.from); fromD.y = 0;
    if (fromD.length() > maxStride) tgt.copy(f.from).addScaledVector(fromD.normalize(), maxStride);
    tgt.y = S.pos.y;
    this._ground(tgt, f);
    // degrau alto demais: mantém altura atual
    if (tgt.y - S.pos.y > 0.55) tgt.y = S.pos.y;
    f.to.lerp(tgt, f.fresh || f.t < 0.05 ? 1 : 0.35); f.fresh = false;
    f.to.y = tgt.y;
    f.toYaw = yawP;
  }
  _swingPose(f, t, sf) {
    const g = this.ch.gait;
    // corrida (0 andando → 1 correndo): o calcanhar sobe atrás primeiro (dobra o joelho), a coxa puxa o pé
    // para a frente alto (joelho conduz) e só então ele desce estendido para o contato; andando, o pé
    // descola, avança baixo e assenta. Passos curtos de acomodação/retorno não usam o perfil de corrida.
    const rk = f.idleStep || f.ret ? 0 : smooth((Math.min(sf, 1.2) - 0.5) / 0.55) * (g.runLift ?? 1);
    const e = smoother(clamp((t - 0.06 - 0.1 * rk) / (0.86 - 0.04 * rk), 0, 1));
    f.pos.lerpVectors(f.from, f.to, e);
    const climb = Math.max(0, f.to.y - f.from.y);
    const arc = Math.sin(Math.PI * Math.pow(t, 0.8 - 0.2 * rk)); // pico em ~42% do balanço (corrida ~33%)
    const runLift = this.d.legLen * 0.13 * rk;
    f.pos.y = lerp(f.from.y, f.to.y, smooth(t * 1.25)) + (f.lift * (0.55 + 0.45 * Math.min(sf, 1)) + runLift + climb * 0.9) * Math.max(0, arc);
    // arco lateral para fora: o pé em balanço contorna o tornozelo de apoio (chassis largo)
    if (!f.idleStep && !f.ret) {
      const out = Math.max(0, arc) * (g.swingOut ?? 0.035) * (1 - Math.min(sf, 1) * 0.4) * f.s;
      f.pos.x += Math.cos(f.toYaw) * out; f.pos.z -= Math.sin(f.toYaw) * out;
    }
    f.yaw = f.fromYaw + angleDiff(f.fromYaw, f.toYaw) * e;
    f.normal.lerp(f.toNormal, e).normalize();
    // inclinação do pé: saída na ponta (calcanhar alto), ponta sobe no meio do balanço para não arrastar,
    // contato conforme o chassis (calcanhar / sola / ponta)
    // andando, sola: leve contato de calcanhar (ponta sobe ~6°) que a carga achata no apoio
    const contactPitch = g.contact === 'heel' ? -0.24 : g.contact === 'toe' ? 0.18 : -0.1 * (1 - rk);
    const startH = f.startHeel ?? 0.4;
    f.heel = lerp(startH, 0, smooth(t * 2.2)) * (1 - t);
    // corrida: ponta cai atrás enquanto o calcanhar sobe (início do balanço), depois nivela para o contato
    const kick = rk * 0.35 * Math.max(0, Math.sin(Math.PI * clamp(t / 0.55, 0, 1)));
    f.pitch = lerp(0, contactPitch * Math.min(1, sf + 0.35), smooth((t - 0.38) / 0.5)) - Math.sin(Math.PI * t) * 0.1 * (g.contact === 'toe' ? 0 : 1) + kick;
  }
  _plant(f, S, sf) {
    f.swing = false; f.idleStep = false; f.planted = true; f.pos.copy(f.to); f.yaw = f.toYaw; f.normal.copy(f.toNormal);
    f.heel = 0; f.pitch = f.idleStep ? 0 : clamp(f.pitch, -0.35, 0.25); f.local.copy(f.pos); if (f.collider) f.collider.toLocal(f.pos, f.local);
    f.lastStepT = this.time;
    // peso do passo: o tronco recebe um tranco curto no contato (rolagem para o lado do apoio)
    const kk = 0.35 + Math.min(sf, 1.2) * 0.5;
    this.servo.chest.impulse(_v[0].set(0.5 * kk, 0, -0.35 * kk * f.s));
    // compressão hidráulica no contato (dependente de massa e velocidade)
    const k = this.ch.gait.crouch * (0.4 + Math.min(sf, 1.2));
    this.land.impulse(-k * 9);
    this.events.push({ type: 'step', side: f.side, pos: f.pos.clone(), mat: f.matName, strength: 0.5 + Math.min(sf, 1.2) });
  }
  // passos de acomodação parado (giro no lugar, alargar base na defesa, depois de frear)
  _idleSteps(dt, S) {
    const feet = this.feet;
    for (const f of Object.values(feet)) if (f.idleStep) {
      f.t += dt / f.dur;
      this._ground(f.to, f);
      this._swingPose(f, Math.min(1, f.t), 0.2);
      if (f.t >= 1) this._plant(f, S, 0.2);
    }
    if (feet.L.idleStep || feet.R.idleStep || feet.L.kick || feet.R.kick || feet.L.ret || feet.R.ret) return;
    const width = S.defending ? 1.55 : S.braceFeet ? 1.6 : 1;
    let worst = null, worstScore = 0;
    for (const f of Object.values(feet)) {
      const ideal = this._idealFoot(S.pos, S.yaw, f.s, _v[3], width);
      const dist = _v[4].subVectors(f.pos, ideal).setY(0).length();
      const dyaw = Math.abs(angleDiff(f.yaw, S.yaw));
      const score = dist / 0.2 + dyaw / (32 * DEG);
      if (score > 1 && score > worstScore && this.time - f.lastStepT > 0.12) { worst = f; worstScore = score; }
    }
    if (worst) this._startIdleStep(worst, S, width);
  }
  _startIdleStep(f, S, width = 1) {
    const ideal = this._idealFoot(S.pos, S.yaw, f.s, _v[3], width);
    f.planted = false; f.swing = true; f.idleStep = true; f.t = 0;
    f.from.copy(f.pos); f.fromYaw = f.yaw; f.to.copy(ideal); f.toYaw = S.yaw; f.startHeel = 0.15;
    this._ground(f.to, f);
    const dist = f.from.distanceTo(f.to);
    f.dur = clamp(0.22 + dist * 0.35, 0.22, 0.5) * (6.5 / (this.ch.gait.servoHz + 2.5));
    f.lift = this.ch.gait.lift * 0.6;
    this.events.push({ type: 'servo', strength: 0.5 });
  }
  _forceStep(dir, S) {
    // passo de captura na direção do empurrão: usa o pé do lado do empurrão
    const left = _v[0].set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
    const side = dir.dot(left) > 0 ? this.feet.L : this.feet.R;
    if (side.idleStep) return;
    side.planted = false; side.swing = true; side.idleStep = true; side.t = 0;
    side.from.copy(side.pos); side.fromYaw = side.yaw; side.toYaw = S.yaw; side.startHeel = 0.2;
    side.to.copy(side.pos).addScaledVector(dir, clamp(dir.length(), 0.2, 0.7));
    this._ground(side.to, side); side.dur = 0.22; side.lift = this.ch.gait.lift * 0.7;
  }

  // ===== corpo: pelve, coluna, cabeça =====
  _body(dt, S) {
    const rig = this.rig, b = rig.bones, d = this.d, g = this.ch.gait;
    const yaw = S.yaw, c = Math.cos(yaw), sn = Math.sin(yaw);
    // aceleração no referencial do corpo
    const fwdA = this.accel.x * sn + this.accel.z * c;
    const latA = this.accel.x * c - this.accel.z * sn; // + = para a esquerda
    const hs = Math.hypot(S.vel.x, S.vel.z), sf = this.sf || 0;
    const fwdV = S.vel.x * sn + S.vel.z * c;
    const grounded = S.grounded && S.mode !== 'air';
    // inclinação: aceleração (antecipação/frenagem) + velocidade + curva (centrípeta)
    // corrida: tronco projeta à frente além do proporcional à velocidade (postura de corrida)
    const runLean = smooth((clamp(fwdV / this.ch.run.speed, 0, 1.2) - 0.55) / 0.5) * 0.07 * g.lean;
    let leanP = clamp(fwdA * 0.018 * g.lean, -0.35, 0.4) + clamp(fwdV / this.ch.run.speed, -0.6, 1) * 0.12 * g.lean + runLean;
    let leanR = clamp(-latA * 0.012 * g.lean + this.yawRate * hs * 0.004 * g.lean, -0.3, 0.3);
    if (S.mode === 'dash' && S.dash) {
      const dd = S.dash.local; // direção do dash no corpo (x esq, z frente)
      const k = S.dash.frame < 4 ? smooth(S.dash.frame / 4) : S.dash.frame < 17 ? 1 : 1 - smooth((S.dash.frame - 17) / 8);
      leanP += dd.z * 0.45 * k; leanR += -dd.x * 0.4 * k;
    }
    if (S.defending) leanP += 0.1;
    if (S.stagger > 0) leanP -= S.stagger * 0.4;
    this.lean.step(dt, _v[0].set(leanP, 0, leanR));
    const lp = this.lean.x.x, lr = this.lean.x.z;
    // altura da pelve: flexão de repouso + agachamento por velocidade + oscilação + compressão de contato/aterrissagem
    const ph = this.phase * Math.PI * 2;
    // ciclo de caminhada amarrado aos pés reais: apoio (0..1, pico no meio do apoio) e afastamento frente/trás
    const G = this._gaitShape(dt, S, yaw);
    const runK = smooth((Math.min(sf, 1.2) - 0.55) / 0.5);
    let bob = 0;
    if (this.moving || G.w > 0.01) {
      // andando: pelve mais baixa no duplo apoio (carga), sobe ao passar por cima da perna de apoio;
      // correndo: mais baixa no meio do apoio (compressão), como antes
      const walkBob = -g.bob * (1 - Math.max(G.sL, G.sR)) * 1.15;
      const runBob = -g.bob * (0.5 + 0.5 * Math.cos(ph * 2 - 0.6)) * (0.4 + Math.min(sf, 1.2));
      bob = lerp(walkBob, runBob, runK) * G.w;
    }
    let crouch = this.restKnee * d.legLen + g.crouch * Math.min(sf, 1.2) * d.legLen * 0.5;
    if (S.jump && S.jump.phase === 'prep') crouch += smooth(S.jump.t / S.jump.prep) * d.legLen * 0.22 * (this.ch.jump.land);
    if (S.defending) crouch += d.legLen * 0.08 * this.defW.x;
    if (S.braceFeet) crouch += d.legLen * 0.12;
    if (S.actionPelvis) crouch -= S.actionPelvis * d.legLen;
    this.land.step(dt, 0);
    if (S.landImpact) { this.land.impulse(-Math.min(14, S.landImpact) * 0.9 * this.ch.jump.land); S.landImpact = 0; this.events.push({ type: 'hydraulic', strength: 1 }); }
    let targetY = d.pelvisY - crouch + bob + this.land.x * d.legLen * 0.12;
    if (!grounded) {
      // no ar: recolhe pernas (pelve sobe em relação aos pés), sem depender do chão
      targetY = d.pelvisY - d.legLen * 0.05;
    }
    // balanço lateral sobre o pé de apoio e torção do quadril com a passada
    // transferência de peso: pelve desloca sobre o pé de apoio (menos na corrida); quadril do lado em balanço
    // cai um pouco; quadril avança junto com a perna da frente (torção) e o peito contra-gira
    const swayAmp = (g.sway ?? d.hipW * 0.26) * (1 - Math.min(sf, 1) * 0.55);
    const sway = (G.sL - G.sR) * swayAmp * G.w;
    const twist = -clamp(G.stride, -1, 1) * g.twist * (0.7 + 0.6 * Math.min(sf, 1)) * G.w;
    const hipRoll = (G.sL - G.sR) * (g.hipRoll ?? 0.05) * (1 - runK * 0.5) * G.w;
    // microcorreções de servo em repouso: ajustes breves, sem tremor contínuo
    this.microT -= dt;
    if (this.microT <= 0) { this.microT = 1.8 + this.r() * 3.2; this.micro.set((this.r() - 0.5) * 0.04, (this.r() - 0.5) * 0.015, (this.r() - 0.5) * 0.03); if (!this.moving) this.events.push({ type: 'servo', strength: 0.25 }); }
    this.pelvisShift.step(dt, _v[1].set(sway + (S.actionSway || 0) * d.legLen, 0, 0));
    // limite de alcance: pelve nunca alta demais para os pés plantados
    const baseY = targetY; let reachF = null, reachY = targetY;
    if (grounded) {
      const L = (d.thigh + d.shin) * 0.985;
      for (const f of Object.values(this.feet)) {
        if (f.kick || f.ret) continue;
        this._ankleTarget(f, _v[2]);
        const hip = _v[3].set(f.s * d.hipW, 0, 0).applyAxisAngle(UPV, yaw).add(S.pos);
        const dx = hip.x - _v[2].x, dz = hip.z - _v[2].z;
        const hz2 = dx * dx + dz * dz;
        const maxHipY = _v[2].y + Math.sqrt(Math.max(0.01, L * L - hz2)) - S.pos.y + d.pelvisUp;
        if (maxHipY < reachY) { reachY = maxHipY; reachF = f; }
      }
      // pé longe demais: pede passo; a pelve cede só um pouco (nunca dobra o corpo até o chão)
      if (reachF && reachF.planted && baseY - reachY > d.legLen * 0.03) this._reachFoot = reachF;
      targetY = Math.max(reachY, baseY - d.legLen * 0.2);
    }
    this.pelvisH.step(dt, targetY);
    // pelve
    const pel = b.pelvis;
    pel.position.set(this.pelvisShift.x.x, Math.max(this.pelvisH.x, targetY - 0.25), (S.actionShift || 0) * d.legLen - lp * 0.06);
    if (grounded) pel.position.y = Math.min(pel.position.y, targetY + 0.02);
    const pYaw = twist * 0.6 + (S.actionPelvisYaw || 0);
    _q[0].setFromEuler(new THREE.Euler(lp * 0.3 + this.micro.y + bob * 0.6, pYaw, lr * 0.35 + hipRoll, 'YXZ'));
    pel.quaternion.copy(_q[0]);
    pel.updateWorldMatrix(false, false);

    // coluna: distribui inclinação, contra-torção dos ombros e mira
    const aim = S.aimDir; let aimYaw = 0, aimPitch = 0;
    const aw = this.aimW.step(dt, S.aiming ? 1 : S.locked ? 0.7 : 0.25);
    if (aim) {
      const ay = Math.atan2(aim.x, aim.z);
      aimYaw = clamp(angleDiff(yaw, ay), -1.15, 1.15) * aw;
      aimPitch = clamp(Math.asin(clamp(aim.y, -1, 1)), -0.8, 0.9) * aw;
    }
    // giro: o tronco vira primeiro na direção do comando (até ~57°), o quadril e os pés vêm depois
    const tl = this.torsoW.step(dt, S.torsoLead || 0);
    let leadYaw = 0;
    if (S.turnYaw != null) this._turnYaw = S.turnYaw;   // ao terminar, o tronco volta suave (sem estalo)
    if (tl > 0.002 && this._turnYaw != null && !S.aiming && !S.locked) leadYaw = clamp(angleDiff(yaw, this._turnYaw), -1.0, 1.0) * clamp(tl, 0, 1) * (1 - aw);
    this.leadYaw = leadYaw;
    const act = S.actionSpine || [0, 0, 0];
    // contra-rotação do peito (ombros opostos ao quadril) e nivelamento dos ombros
    const totalYaw = -pYaw + aimYaw + leadYaw - twist * 0.35 * (1 - aw * 0.8) + act[1];
    const totalPitch = lp * 0.7 - aimPitch * 0.45 + act[0] + this.micro.x - bob * 0.9;
    const totalRoll = lr * 0.65 + act[2] - hipRoll * 1.1;
    const dist = [['spine1', 0.3], ['spine2', 0.3], ['chest', 0.4]];
    for (const [n, w] of dist) {
      _q[1].setFromEuler(new THREE.Euler(totalPitch * w, totalYaw * w, totalRoll * w, 'YXZ'));
      const qs = this.servo[n].step(dt, _q[1]);
      b[n].quaternion.copy(qs); b[n].updateWorldMatrix(false, false);
    }
    // impulso de impacto no tórax já entra via servo (hit())
    // cabeça/sensores: estabiliza no mundo, varredura mecânica em repouso
    this._head(dt, S, aimYaw, aimPitch, aw);
  }
  // forma do ciclo: apoio de cada pé (seno sobre a janela de apoio) e diferença frente/trás entre os pés
  _gaitShape(dt, S, yaw) {
    const G = this._G || (this._G = { sL: 0, sR: 0, stride: 0, w: 0 });
    G.w = damp(G.w, this.moving && S.grounded && S.mode !== 'dash' ? 1 : 0, 5, dt);
    if (this.moving) {
      const duty = this.duty, sup = (u) => (u < duty ? Math.sin(Math.PI * u / duty) : 0);
      G.sL = sup(this.phase); G.sR = sup((this.phase + 0.5) % 1);
      const fx = Math.sin(yaw), fz = Math.cos(yaw), L = this.feet.L.pos, R = this.feet.R.pos;
      const diff = ((L.x - R.x) * fx + (L.z - R.z) * fz) / (this.d.legLen * 1.1);
      G.stride = damp(G.stride, diff, 14, dt);
    } else {
      G.sL = damp(G.sL, 0, 6, dt); G.sR = damp(G.sR, 0, 6, dt); G.stride = damp(G.stride, 0, 6, dt);
    }
    return G;
  }
  _head(dt, S, aimYaw, aimPitch, aw) {
    const b = this.rig.bones, L = this.look;
    L.t += dt;
    if (L.t > L.next) { L.t = 0; L.next = 1.2 + this.r() * 2.6; L.ty = (this.r() - 0.5) * 1.1; L.tp = (this.r() - 0.5) * 0.35; if (!S.aiming) this.events.push({ type: 'servo', strength: 0.2, head: true }); }
    // olhar ocioso aleatório fica suspenso durante o giro com antecipação (a cabeça mira o destino)
    const idle = !this.moving && !S.aiming && !S.locked && !S.action && this.torsoW.x < 0.05 && S.turnYaw == null;
    let hy = idle ? L.ty : 0, hp = idle ? L.tp : 0;
    if (S.aimDir && (S.aiming || S.locked || S.action)) { hy = aimYaw * 0.5; hp = -aimPitch * 0.5; }
    if (S.headLook !== undefined) hp += S.headLook;
    if (S.headYaw) hy += S.headYaw;
    // giro: cabeça e sensores orientam primeiro (antecipam o tronco e o reposicionamento dos pés)
    if (!S.aiming && !S.locked) {
      // no giro com antecipação a cabeça mira o destino (à frente do tronco, sem passar do alvo)
      const tl = clamp(this.torsoW.x, 0, 1);
      let rest = 0;
      if (this._turnYaw != null && tl > 0.002) {
        const cf = _v[12].set(0, 0, 1).applyQuaternion(b.chest.getWorldQuaternion(_q[2]));
        rest = clamp(angleDiff(Math.atan2(cf.x, cf.z), this._turnYaw), -0.8, 0.8) * tl;
      }
      hy += clamp(this.yawRate * 0.11, -0.45, 0.45) * (1 - tl) + rest;
    }
    // compensa oscilação do corpo (estabilização)
    hp -= this.lean.x.x * 0.5;
    const chestQ = b.chest.getWorldQuaternion(_q[2]);
    _q[3].setFromEuler(new THREE.Euler(hp * 0.35, hy * 0.35, -this.lean.x.z * 0.3, 'YXZ'));
    const nq = this.servo.neck.step(dt, _q[3]);
    b.neck.quaternion.copy(nq); b.neck.updateWorldMatrix(false, false);
    _q[4].setFromEuler(new THREE.Euler(hp * 0.65, hy * 0.65, -this.lean.x.z * 0.4, 'YXZ'));
    const hq = this.servo.head.step(dt, _q[4]);
    b.head.quaternion.copy(hq); b.head.updateWorldMatrix(false, false);
  }

  // ===== pernas =====
  _ankleTarget(f, out) {
    // contato no chão (sola sob o tornozelo) + orientação; rola sobre a ponta (calcanhar sobe) ou calcanhar
    const d = this.d;
    const qf = this._footQuat(f, _q[5]);
    const ah = d.ankle, ballZ = d.foot * 0.55, heelZ = d.foot * 0.3;
    if (f.heel > 0.001) {
      const th = f.heel;
      const ball = _v[9].set(0, 0, ballZ).applyQuaternion(qf).add(f.pos);
      out.set(0, ah * Math.cos(th) + ballZ * Math.sin(th), ah * Math.sin(th) - ballZ * Math.cos(th)).applyQuaternion(qf).add(ball);
    } else if (f.pitch < -0.001) {
      const th = f.pitch;
      const heel = _v[9].set(0, 0, -heelZ).applyQuaternion(qf).add(f.pos);
      out.set(0, ah * Math.cos(th) - heelZ * Math.sin(th), ah * Math.sin(th) + heelZ * Math.cos(th)).applyQuaternion(qf).add(heel);
    } else out.set(0, ah, 0).applyQuaternion(qf).add(f.pos);
    return out;
  }
  _footQuat(f, out) {
    // guinada do pé + alinhamento à normal do chão
    const fwd = _v[10].set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const n = f.normal;
    fwd.addScaledVector(n, -fwd.dot(n)).normalize();
    return basisQuat(FOOT_B0, FOOT_P0, fwd, n, out);
  }
  _legs(dt, S) {
    const b = this.rig.bones, d = this.d;
    // mesma regra de _gait: no dash os pés saem do apoio e assumem a pose de impulso
    const grounded = S.grounded && S.mode !== 'air' && S.mode !== 'dash';
    const yaw = S.yaw;
    const fwd = _v[0].set(Math.sin(yaw), 0, Math.cos(yaw));
    const left = _v[1].set(Math.cos(yaw), 0, -Math.sin(yaw));
    const pelvisW = b.pelvis.getWorldPosition(_v[2]);
    for (const f of Object.values(this.feet)) {
      const S_ = f.side;
      const thigh = b['thigh_' + S_], shin = b['shin_' + S_], foot = b['foot_' + S_], toe = b['toe_' + S_];
      const hip = thigh.getWorldPosition(_v[3]);
      let ankle = _v[4];
      let footQ = _q[0];
      const st = S.strike;
      if (f.kick && st && st.kind === 'kick') {
        // tornozelo nos quadros do golpe (referencial do corpo a partir do quadril), saindo da posição real
        const key = st.limb, af = st.af, L = d.legLen;
        const o = sampleKeys(st.def[key], af, this._ko || (this._ko = [0, 0, 0]));
        const hipW = b['thigh_' + S_].getWorldPosition(_v[7]);
        ankle.set(o[0] * L, o[1] * L, o[2] * L).applyAxisAngle(UPV, yaw).add(hipW);
        if (st.aimF && st.aimF.w > 0) ankle.lerp(st.aimF.pos, st.aimF.w);   // finalização: pé no ponto real do alvo
        const k0 = smooth(clamp((st.kf != null ? st.kf : af) / 1.6, 0, 1));   // kf: quadros desde o início do chute (contra)
        if (k0 < 1 && f.kickFrom) ankle.lerpVectors(f.kickFrom, _v[8].copy(ankle), k0);
        ankle.y = Math.max(ankle.y, S.pos.y + d.ankle * 0.9);
        const fy = sampleKeys(st.def.fyaw || [[0, 0]], af), fp = sampleKeys(st.def.fpitch || [[0, 0]], af);
        footQ.setFromAxisAngle(UPV, yaw + fy).multiply(_q[2].setFromAxisAngle(AX.left, fp));
        f.pos.copy(ankle).addScaledVector(UPV, -d.ankle); f.air.copy(f.pos); f.yaw = yaw + fy; f.normal.set(0, 1, 0); f.heel = 0; f.pitch = 0;
      } else if (grounded || f.planted || f.swing) {
        if (S.footTap && S.footTap.side === f.side && f.planted) f.heel = Math.max(f.heel, S.footTap.a);   // toque leve do pé, sem deslizar
        this._ankleTarget(f, ankle);
        const qf = this._footQuat(f, _q[1]);
        // rotação do pé: rolamento (calcanhar) / batida (pitch)
        const pitchQ = _q[2].setFromAxisAngle(AX.left, f.heel - f.pitch * -1);
        footQ.copy(qf).multiply(pitchQ);
      } else {
        // ar: pernas recolhidas; pré-contato estende os pés em direção ao chão estimado
        // dash rente ao chão: pernas quase estendidas (passada longa), sem recolher como num salto
        const groundDash = S.mode === 'dash' && S.grounded;
        const tuck = groundDash ? 0.22 : S.airTuck ?? 0.5;
        const pre = groundDash ? 0 : S.preContact ?? 0;
        const air = _v[5].set(f.s * d.hipW * 1.1, 0, 0.05 + (f.s > 0 ? 0.08 : -0.04) * tuck);
        air.applyAxisAngle(UPV, yaw);
        const legDrop = d.legLen * lerp(lerp(0.92, 0.62, tuck * this.ch.jump.tuck), 0.97, pre);
        ankle.copy(hip).add(air).addScaledVector(UPV, -legDrop);
        if (S.mode === 'dash' && S.dash) {
          // poses distintas: frente/trás/lados
          const dl = S.dash.local;
          const k = f.s * (dl.x > 0 ? 1 : -1);
          ankle.addScaledVector(fwd, (f.s > 0 ? 0.35 : -0.45) * dl.z * d.legLen * 0.6);
          ankle.addScaledVector(left, Math.abs(dl.x) * (k > 0 ? 0.25 : -0.05) * d.legLen * Math.sign(dl.x || 1));
          ankle.y = Math.max(ankle.y, S.pos.y + d.ankle);
        }
        f.air.copy(ankle).addScaledVector(UPV, -d.ankle); f.air.y = Math.max(f.air.y, S.pos.y - 0.4);
        f.pos.copy(f.air); f.yaw = yaw; f.normal.set(0, 1, 0);
        footQ.setFromAxisAngle(UPV, yaw).multiply(_q[2].setFromAxisAngle(AX.left, 0.35 * (1 - pre) * tuck));
      }
      // polo do joelho: frente do pé/corpo, levemente para fora
      const pole = _v[6].set(Math.sin(f.yaw), 0, Math.cos(f.yaw)).add(fwd).addScaledVector(left, f.s * 0.18).normalize();
      pole.y += 0.05;
      twoBone(hip, ankle, d.thigh, d.shin, pole, this.ik, this.minKnee);
      const qT = basisQuat(AX.down, AX.fwd, this.ik.d1, this.ik.pole, _q[3]);
      setWorldQuat(thigh, qT);
      const qS = basisQuat(AX.down, AX.fwd, this.ik.d2, this.ik.pole, _q[4]);
      setWorldQuat(shin, qS);
      // limites do tornozelo
      limitRelative(qS, footQ, 0.85);
      setWorldQuat(foot, footQ);
      // dedo do pé: fica plano no chão quando o calcanhar sobe
      const toeAng = f.planted ? -f.heel : f.swing ? -f.heel * 0.6 + 0.15 * Math.sin(Math.PI * f.t) : -0.2;
      toe.quaternion.setFromAxisAngle(AX.left, clamp(toeAng, -0.9, 0.4));
      toe.updateWorldMatrix(false, false);
      f.contact = this.ik.reach;
    }
  }

  // ===== braços =====
  _arms(dt, S) {
    const rig = this.rig, b = rig.bones, d = this.d, g = this.ch.gait;
    const yaw = S.yaw;
    const bodyQ = _q[0].setFromAxisAngle(UPV, yaw);
    const W = S.weapon; // { def, obj, gripOffset(V3 local hand), rws(Q), gripL:{pos,q} }
    const defW = this.defW.step(dt, S.defending ? 1 : 0);
    this.recoil.step(dt, 0);
    if (S.recoil) { this.recoil.impulse(S.recoil); S.recoil = 0; }
    let rightIK = null, leftIK = null; // { pos, q }
    const act = S.action;
    const armLen = d.armLen;
    const shR = b.upperArm_R.getWorldPosition(_v[0]);
    const shL = b.upperArm_L.getWorldPosition(_v[1]);
    const toW = (off, sh, out) => out.set(off[0], off[1], off[2]).multiplyScalar(armLen).applyQuaternion(bodyQ).add(sh);

    if (W && ((act && act.kind === 'reload' && act.R) || (act && act.kind === 'counter' && act.K))) {
      // recarga / contra armado: arma conduzida pelos quadros; mão esquerda entre o corpo (compartimento) e
      // pontos da própria arma (trava, célula, empunhadura), sempre a partir da pose real da arma neste tick.
      // No contra, `aim` mistura a direção dos quadros com a direção do alvo reservado.
      const R = act.R || act.K, fr = act.frame;
      const rh = sampleKeys(R.rh, fr), bd = sampleKeys(R.bd, fr), bu = sampleKeys(R.bu, fr);
      const wpos = toW(rh, shR, _v[2]);
      const dirW = _v[3].set(bd[0], bd[1], bd[2]).normalize().applyQuaternion(bodyQ);
      const upW = _v[4].set(bu[0], bu[1], bu[2]).normalize().applyQuaternion(bodyQ);
      if (R.aim && S.aimDir) {
        const ak = smooth(clamp(sampleKeys(R.aim, fr), 0, 1));
        if (ak > 0) { dirW.lerp(S.aimDir, ak).normalize(); upW.addScaledVector(dirW, -upW.dot(dirW)).normalize(); }
        const rc = this.recoil.x; wpos.addScaledVector(dirW, -rc * 0.08); dirW.y += rc * 0.12; dirW.normalize();
      }
      const wq = basisQuat(AX.fwd, AX.up, dirW, upW, _q[1]);
      rightIK = this._handFromWeapon(W, wpos, wq, 'R');
      const k = clamp(sampleKeys(R.lhW, fr), 0, 1);
      const lp = sampleKeys(R.lhP, fr);
      const onW = _v[5].set(lp[0], lp[1], lp[2]).applyQuaternion(wq).add(wpos);
      leftIK = { pos: toW(sampleKeys(R.lh, fr), shL, new V3()).lerp(onW, k), q: null, fist: true };   // não é a empunhadura frontal: a autocolisão não reposiciona
    } else if (act && act.kind === 'blade' && W) {
      const keys = BLADE[act.name]; const fr = act.frame;
      const rh = sampleKeys(keys.rh, fr), bd = sampleKeys(keys.bd, fr), bu = sampleKeys(keys.bu, fr), lh = sampleKeys(keys.lh, fr);
      const wpos = toW(rh, shR, _v[2]);
      const dirW = _v[3].set(bd[0], bd[1], bd[2]).normalize().applyQuaternion(bodyQ);
      const upW = _v[4].set(bu[0], bu[1], bu[2]).normalize().applyQuaternion(bodyQ);
      const wq = basisQuat(AX.fwd, AX.up, dirW, upW, _q[1]);
      rightIK = this._handFromWeapon(W, wpos, wq, 'R');
      leftIK = { pos: toW(lh, shL, new V3()), q: null };
    } else if (act && act.kind === 'ability') {
      const fr = act.frame;
      const rh = sampleKeys(ABILITY.rh, fr), lh = sampleKeys(ABILITY.lh, fr);
      rightIK = { pos: toW(rh, shR, new V3()), q: null, open: true };
      leftIK = { pos: toW(lh, shL, new V3()), q: null, open: true };
    } else if (act && act.kind === 'finisher' && act.handTarget) {
      rightIK = { pos: act.handTarget.clone(), q: null };   // finalização armada: arma ao encaixe e de volta
    } else if (act && act.kind === 'swap' && act.handTarget) {
      rightIK = { pos: act.handTarget.clone(), q: null };
      if (W && W.def.kind !== 'melee' && act.frame > act.grabFrame) leftIK = this._leftGrip(W);
    } else if (act && act.kind === 'interact' && act.point) {
      const k = smooth(Math.min(act.frame, act.frames - act.frame) / 12);
      const rest = toW([-0.15, -0.75, 0.25], shR, _v[5]);
      rightIK = { pos: rest.lerp(act.point, k).clone(), q: null, point: true };
    }
    if (!rightIK && !W && S.unarmed && (S.guard || S.strike || S.strikeTail)) {
      // desarmado: guarda com punhos fechados; o golpe atual comanda o seu membro, o anterior termina a
      // recuperação local no outro; o resto fica em guarda (sem travar o corpo inteiro)
      const st = S.strike, tl = S.strikeTail;
      const hand = (key) => (st && st.def[key] ? sampleKeys(st.def[key], st.af) : tl && tl.def.limb === key ? sampleKeys(tl.def[key], tl.af) : GUARD[key]);
      const runK = Math.min(this.sf || 0, 1) * (st ? 0.3 : 1);
      const bobA = Math.sin(this.phase * Math.PI * 2) * 0.05 * runK;
      const rh = hand('rh'), lh = hand('lh');
      rightIK = { pos: toW([rh[0], rh[1] - bobA, rh[2] - 0.06 * runK], shR, new V3()), q: null, fist: true };
      leftIK = { pos: toW([lh[0], lh[1] + bobA, lh[2] - 0.06 * runK], shL, new V3()), q: null, fist: true };
    }
    if (!rightIK && W) {
      // empunhadura normal da arma (pronta/mira), com recuo
      const kind = W.def.kind;
      const chestQ = b.chest.getWorldQuaternion(_q[2]);
      const aimDir = _v[6].copy(S.aimDir || _v[6].set(Math.sin(yaw), 0, Math.cos(yaw)));
      const aw = this.aimW.x;
      if (kind === 'melee') {
        const r = BLADE_READY;
        const runK = Math.min(this.sf || 0, 1);
        const rh = [r.rh[0] - 0.05 * runK, r.rh[1] + Math.sin(this.phase * Math.PI * 2) * 0.06 * runK, r.rh[2] - 0.15 * runK];
        const wpos = toW(rh, shR, _v[2]);
        const dirW = _v[3].set(r.bd[0], r.bd[1] - 0.3 * runK, r.bd[2]).normalize().applyQuaternion(bodyQ);
        const upW = _v[4].set(r.bu[0], r.bu[1], r.bu[2]).normalize().applyQuaternion(bodyQ);
        if (aw > 0.6 && S.aimDir) dirW.lerp(aimDir, 0.5).normalize();
        rightIK = this._handFromWeapon(W, wpos, basisQuat(AX.fwd, AX.up, dirW, upW, _q[1]), 'R');
      } else {
        // arma longa: coronha no ombro direito ao mirar; pronta baixa quando não mira
        const off = kind === 'cannon' ? [0.1, -0.12, 0.28] : [0.09, -0.1, 0.3];
        const aimPos = _v[2].set(off[0], off[1], off[2]).applyQuaternion(chestQ).add(shR);
        const readyPos = _v[7].set(0.16, -0.32, 0.3).applyQuaternion(bodyQ).add(shR);
        const wpos = readyPos.lerp(aimPos, smooth(aw));
        const readyDir = _v[8].set(0.35, -0.55, 1).normalize().applyQuaternion(bodyQ);
        const dirW = readyDir.lerp(aimDir, smooth(aw)).normalize();
        // recuo: arma recua e sobe
        const rc = this.recoil.x;
        wpos.addScaledVector(dirW, -rc * 0.08);
        dirW.y += rc * 0.12; dirW.normalize();
        const upW = _v[9].copy(UPV).addScaledVector(dirW, -dirW.y).normalize();
        const wq = basisQuat(AX.fwd, AX.up, dirW, upW, _q[1]);
        if (S.charge) wpos.addScaledVector(dirW, -S.charge * 0.04);
        rightIK = this._handFromWeapon(W, wpos, wq, 'R');
        this._weaponPose = { pos: wpos.clone(), q: wq.clone() };
        leftIK = 'grip';
      }
    }
    // emote / idle longo: mãos pelos quadros; armado, a arma fica na mão D e só a mão livre gesticula
    if (act && (act.kind === 'emote' || act.kind === 'idle') && act.E) {
      const E = act.E, fr = act.frame, twoHand = W && W.def.kind !== 'melee';
      if (!W) rightIK = { pos: toW(sampleKeys(E.rh, fr), shR, new V3()), q: null, ck: E.curlR, fr, cc: E.cascade };
      if (!twoHand || act.kind === 'emote') leftIK = { pos: toW(sampleKeys(E.lh, fr), shL, new V3()), q: null, ck: E.curlL, fr, cc: E.cascade };
    }
    // finalização: mãos pelos quadros e, nos contatos, presas por IK a pontos reais do alvo; dedos em cascata
    if (act && act.kind === 'finisher' && act.fin && !W) {
      const F = act.fin, fr = act.frame;
      if (rightIK && !act.handTarget) { if (F.rh.w > 0) rightIK.pos.lerp(F.rh.pos, F.rh.w); rightIK.ck = F.ckR; rightIK.fr = fr; rightIK.cc = 0; }
      if (leftIK && leftIK !== 'grip') { if (F.lh.w > 0) leftIK.pos.lerp(F.lh.pos, F.lh.w); leftIK.ck = F.ckL; leftIK.fr = fr; leftIK.cc = F.cc; leftIK.fist = false; }
    }
    // contra com membro livre (arma segura na mão D): o punho E segue os quadros da Reversão espelhada
    if (W && S.strike && S.strike.armed) leftIK = { pos: toW(sampleKeys(S.strike.def.lh, S.strike.af), shL, new V3()), q: null, fist: true };
    // defesa: antebraços cobrem regiões vulneráveis
    if (defW > 0.02) {
      // guarda à frente do tronco (não dentro dele): antebraços cruzam a ~10 cm da blindagem do peito
      const gR = toW([0.3, -0.1, 0.56], shR, new V3()), gL = toW([-0.28, -0.03, 0.6], shL, new V3());
      if (rightIK && W && W.def.kind !== 'melee') {
        // arma longa erguida como escudo parcial
        rightIK.pos.lerp(gR, defW * 0.7);
      } else if (rightIK) rightIK.pos.lerp(gR, defW);
      else rightIK = { pos: gR, q: null };
      if (leftIK && leftIK !== 'grip') leftIK.pos.lerp(gL, defW); else if (leftIK !== 'grip' || defW > 0.5) leftIK = { pos: gL, q: null };
    }
    // defesa perfeita: D1–D2 o antebraço avança e intercepta, D3 contato e compressão localizada, D4 estabiliza
    if (this.parryT != null) {
      const t = (this.parryT += dt * 60), hv = this.parryHeavy ? 1.5 : 1;
      const off = t < 2 ? 0.05 * (t / 2) : t < 3 ? 0.05 - 0.11 * (t - 2) : t < 4 ? -0.06 + 0.02 * (t - 3) : -0.04 * Math.max(0, 1 - (t - 4) / 8);
      const fw = _pf.set(Math.sin(yaw), 0, Math.cos(yaw));
      const tremor = t >= 2 && t < 6 ? Math.sin(t * 9) * 0.006 * hv : 0;
      if (leftIK && leftIK !== 'grip') { leftIK.pos.addScaledVector(fw, off * hv); leftIK.pos.y += tremor; }
      if (rightIK) rightIK.pos.addScaledVector(fw, off * 0.6 * hv);
      if (t > 12) this.parryT = null;
    }
    // aplica braço direito
    this._clavicle('R', rightIK ? rightIK.pos : null, dt);
    if (rightIK) this._armIK('R', rightIK, dt);
    else this._armFK('R', dt, S);
    // esquerdo
    this._clavicle('L', leftIK && leftIK !== 'grip' ? leftIK.pos : null, dt);
    if (leftIK === 'grip' && W) leftIK = this._leftGrip(W);
    if (leftIK) this._armIK('L', leftIK, dt);
    else this._armFK('L', dt, S);
    this._holding = { R: !!W, L: leftIK && leftIK.grip, openR: rightIK && (rightIK.open || rightIK.point), openL: leftIK && leftIK.open, pointR: rightIK && rightIK.point, fistR: rightIK && rightIK.fist, fistL: leftIK && leftIK.fist, ckR: rightIK && rightIK.ck ? rightIK : null, ckL: leftIK && leftIK.ck ? leftIK : null };
  }
  _handFromWeapon(W, wpos, wq, side) {
    // mão = arma * inverso do encaixe; punho = ponto de empunhadura - offset do soquete
    const hq = _q[6].copy(wq).multiply(_q[7].copy(W.rws).invert());
    const wrist = new V3().copy(W.gripOffset).applyQuaternion(hq).negate().add(wpos);
    return { pos: wrist, q: hq.clone(), grip: true };
  }
  _leftGrip(W) {
    // segunda mão na empunhadura dianteira, a partir da arma real (após a mão direita)
    const obj = W.obj; obj.updateWorldMatrix(true, false);
    const p = W.gripL.pos.clone().applyMatrix4(obj.matrixWorld);
    const wq = obj.getWorldQuaternion(new Q());
    const hq = wq.multiply(W.gripL.q);
    const off = this.rig.bones.grip_L.position.clone().applyQuaternion(hq);
    return { pos: p.sub(off), q: hq, grip: true };
  }
  _clavicle(side, target, dt) {
    const b = this.rig.bones, s = side === 'L' ? 1 : -1;
    let up = 0;
    if (target) { const sh = b['upperArm_' + side].getWorldPosition(_v[10]); up = clamp((target.y - sh.y) / this.d.armLen, -0.3, 1) * 0.25; }
    _q[5].setFromAxisAngle(AX.fwd, up * s);
    const q = this.servo['clavicle_' + side].step(dt, _q[5]);
    b['clavicle_' + side].quaternion.copy(q); b['clavicle_' + side].updateWorldMatrix(false, false);
    b['upperArm_' + side].updateWorldMatrix(false, false);
  }
  _armIK(side, T, dt) {
    const b = this.rig.bones, d = this.d, s = side === 'L' ? 1 : -1;
    const spring = side === 'L' ? this.handL : this.handR;
    if (!this['_ikInit' + side]) { spring.reset(this['_fk' + side] ? b['hand_' + side].getWorldPosition(_v[11]) : T.pos); this['_ikInit' + side] = true; this['_fk' + side] = false; }
    const p = spring.step(dt, T.pos);
    this._armSolve(side, p, T.q);
    // mantém servos dos braços sincronizados para transições suaves
    this.servo['upperArm_' + side].reset(b['upperArm_' + side].quaternion);
    this.servo['foreArm_' + side].reset(b['foreArm_' + side].quaternion);
  }
  // IK do braço sem mola (usado também para reposicionar a mão esquerda após a autocolisão)
  _armSolve(side, p, tq) {
    const b = this.rig.bones, d = this.d, s = side === 'L' ? 1 : -1;
    this._pinned[side] = true;
    const sh = b['upperArm_' + side].getWorldPosition(_v[0]);
    // polo do cotovelo: para baixo, para trás e para fora
    const chestQ = b.chest.getWorldQuaternion(_q[2]);
    const pole = _v[1].set(0.55 * s, -0.6, -0.55).applyQuaternion(chestQ).normalize();
    twoBone(sh, p, d.upperArm, d.foreArm, pole, this.ik, this.minElbow);
    const qU = basisQuat(AX.down, AX.back, this.ik.d1, this.ik.pole, _q[3]);
    setWorldQuat(b['upperArm_' + side], qU);
    const qF = basisQuat(AX.down, AX.back, this.ik.d2, this.ik.pole, _q[4]);
    setWorldQuat(b['foreArm_' + side], qF);
    const hand = b['hand_' + side];
    if (tq) { const hq = _q[5].copy(tq); limitRelative(qF, hq, 1.3); setWorldQuat(hand, hq); }
    else { hand.quaternion.identity(); hand.updateWorldMatrix(false, false); }
    b['upperArm_' + side].updateWorldMatrix(false, true);
  }
  _regripLeft(W) { const T = this._leftGrip(W); this._armSolve('L', T.pos, T.q); this.handL.reset(T.pos); }
  _armFK(side, dt, S) {
    const b = this.rig.bones, g = this.ch.gait, s = side === 'L' ? 1 : -1;
    this['_ikInit' + side] = false; this._pinned[side] = false; this['_fk' + side] = true;
    const sf = Math.min(this.sf || 0, 1.2);
    // braço oposto à perna: direito avança junto com o pé esquerdo (diferença real entre os pés)
    const G = this._G || { stride: 0, w: 0 };
    const swing = clamp(G.stride * s * -1, -1, 1) * g.armSwing * (0.45 + sf) * 1.15 * G.w;
    const air = !S.grounded ? 0.5 : 0;
    _q[1].setFromEuler(new THREE.Euler(-swing - air * 0.6, 0, ((g.armOut ?? 0.12) + air * 0.5 + sf * 0.05) * s, 'XYZ'));
    const qu = this.servo['upperArm_' + side].step(dt, _q[1]);
    b['upperArm_' + side].quaternion.copy(qu); b['upperArm_' + side].updateWorldMatrix(false, false);
    const flex = -(0.22 + sf * 0.75 + Math.max(0, swing) * 0.4 + air * 0.4);
    _q[2].setFromEuler(new THREE.Euler(flex, 0, 0));
    const qf = this.servo['foreArm_' + side].step(dt, _q[2]);
    b['foreArm_' + side].quaternion.copy(qf); b['foreArm_' + side].updateWorldMatrix(false, false);
    b['hand_' + side].quaternion.setFromEuler(new THREE.Euler(-0.1, 0, 0.08 * s)); b['hand_' + side].updateWorldMatrix(false, false);
  }
  _fingers(dt, S) {
    const H = this._holding || {};
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const target = H['open' + side] ? 0.05 : H['fist' + side] ? 1.3 : H[side] || (side === 'L' && H.L) ? 1.15 : S.defending ? 0.9 : 0.35;
      const c = this.fingerCurl[side].step(dt, target);
      const fb = this.rig.fingerBones[side], ck = H['ck' + side];
      for (let i = 0; i < fb.length; i++) {
        const thumb = i === FINGERS;
        let k = c;
        // quadros com dedos articulados: cada dedo segue a curva com atraso (cascata); o polegar acompanha o 1º
        if (ck) { k = clamp(sampleKeys(ck.ck, ck.fr - (ck.cc || 0) * (thumb ? 0 : i)), 0, 1.4); if (i === 0) this.fingerCurl[side].x = k; }
        if (side === 'R' && H.pointR && i === 0) k = 0.05;
        const a0 = (thumb ? 0.5 : 1.0) * k, a1 = (thumb ? 0.6 : 1.2) * k;
        // dobra em direção à palma (palma da mão esquerda aponta para -X, da direita para +X)
        fb[i][0].quaternion.setFromAxisAngle(thumb ? AX.down : AX.fwd, thumb ? -a0 * s * 0.8 : -a0 * s);
        fb[i][1].quaternion.setFromAxisAngle(AX.fwd, -a1 * s * (thumb ? 0.6 : 1));
      }
    }
  }

  // ===== impacto: reação localizada por molas =====
  parry(heavy) { this.parryT = 0; this.parryHeavy = !!heavy; }
  hit(dirWorld, strength, yaw) {
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const fz = dirWorld.x * sn + dirWorld.z * c, fx = dirWorld.x * c - dirWorld.z * sn;
    const k = strength;
    this.lean.impulse(_v[0].set(fz * 2.2 * k, 0, -fx * 2.0 * k));
    this.servo.chest.impulse(_v[1].set(fz * 6 * k, fx * 3 * k, -fx * 5 * k));
    this.servo.head.impulse(_v[2].set(fz * 9 * k, 0, -fx * 7 * k));
    this.servo.spine2.impulse(_v[3].set(fz * 4 * k, 0, -fx * 3 * k));
    this.land.impulse(-k * 2);
    this.events.push({ type: 'hydraulic', strength: k });
  }

  // ===== recuperação contextual (após ragdoll) — cap. 05 =====
  startRecovery(rd, S, opts = {}) {
    // pose inicial = pose final do ragdoll; escolhe sequência por postura, terreno, apoio disponível e danos
    const cls = rd.classify();
    const style = RECOVER_STYLE[this.ch.recoverStyle] || RECOVER_STYLE.handKnee;
    const seq = RECOVER.handKnee;
    const L = this.d.legLen;
    // referencial: cabeça para +Z do corpo
    const P = rd.p;
    const pel = P[0].clone(), head = P[2].clone();
    const headDir = head.clone().sub(pel); headDir.y = 0;
    if (headDir.lengthSq() < 1e-4) headDir.set(Math.sin(S.yaw), 0, Math.cos(S.yaw));
    headDir.normalize();
    const yaw = Math.atan2(headDir.x, headDir.z);
    // rolagem inicial (b) a partir da direção da barriga
    const left = new V3().subVectors(P[9], P[12]).normalize();
    const spine = new V3().subVectors(P[1], P[0]).normalize();
    const belly = new V3().crossVectors(left, spine).normalize();
    // b: 0 bruços (barriga para baixo), 180 costas
    const bodyLeft = new V3(Math.cos(yaw), 0, -Math.sin(yaw));
    let beta = Math.atan2(belly.dot(bodyLeft), -belly.y) / DEG;
    const alpha0 = clamp(Math.asin(clamp(spine.y, -1, 1)) / DEG, 0, 80);
    // apoio de parede ao alcance?
    let wall = null;
    for (let i = 0; i < 8 && opts.allowWall !== false; i++) {
      const a = yaw + i / 8 * Math.PI * 2;
      const dir = new V3(Math.sin(a), 0, Math.cos(a));
      const o = pel.clone(); o.y = S.pos.y + L * 0.6;
      const h = this.world.raycast(o, dir, this.d.armLen * 1.6 + 0.3, { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' });
      // parede de verdade: continua 0,7 m acima do ponto (espelho de degrau ou destroço baixo não serve)
      const tall = h && this.world.raycast(_v[11].copy(h.point).addScaledVector(h.normal, 0.12).addScaledVector(UPV, 0.7), _v[10].copy(h.normal).negate(), 0.3, { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' });
      if (h && tall && Math.abs(h.normal.y) < 0.4 && h.collider.climbable && supportOk(h.collider, this.ch.mass * REC_G * 0.35).ok && (!wall || h.dist < wall.dist)) wall = { point: h.point.clone(), normal: h.normal.clone(), dist: h.dist, collider: h.collider };
    }
    const armDamaged = opts.armDamaged || null;   // 'L' | 'R' | null: braço sem apoio
    const origin = new V3(pel.x, S.pos.y, pel.z);
    const ctx = readContext(this.world, origin, yaw, L, { legDamaged: opts.legDamaged || null });
    // ritmo: rampa e piso liso transferem peso mais devagar (risco de escorregar); perna danificada idem
    let pace = 1 + Math.min(0.35, ctx.slope * 0.9) + (ctx.friction < 0.3 ? 0.15 : 0) + (ctx.legDamaged ? 0.25 : 0) + (ctx.kind === 'destrocos' ? 0.1 : 0);
    // lado que ficou embaixo (de lado/costas): esse braço apoia antebraço e cotovelo durante o giro
    const lowSide = P[3].y < P[6].y ? 'L' : 'R';
    this.recovery = { t: 0, frame: 0, prevFr: 0, seq, style, yaw, origin, beta0: beta, alpha0, cls, wall, armDamaged, lowSide,
      speed: (this.ch.run.recovery / 1.4) * style.time * pace, done: false, rollDir: beta >= 0 ? 1 : -1,
      ctx, sup: {}, weak: { L: false, R: false }, rejected: [], baseY: origin.y, crawl: null, thrustOk: !!opts.thrustOk, events: [] };
    // reancora a raiz na nova guinada preservando a pose de mundo da pelve (sem salto de rotação)
    const root = this.rig.root, pelB = this.rig.bones.pelvis;
    root.updateMatrixWorld(true);
    const pw = pelB.getWorldPosition(new V3()), pqw = pelB.getWorldQuaternion(new Q());
    root.position.set(pel.x, S.pos.y, pel.z); root.quaternion.setFromAxisAngle(UPV, yaw); root.updateMatrixWorld();
    pelB.position.copy(root.worldToLocal(pw)); pelB.quaternion.copy(root.quaternion.clone().invert().multiply(pqw));
    // captura pose do ragdoll para mesclar
    this.blendFrom = this.bonesList.map((bn) => bn.quaternion.clone());
    this.blendPelvisPos = this.rig.bones.pelvis.position.clone();
    this.blendT = 0; this.blendDur = 0.35;
    this.mode = 'recover';
    this.initialized = false;
    return this.recovery;
  }
  // o corpo de pé cabe aqui? (esferas ao longo da cápsula; corpos soltos não contam: o robô os empurra)
  _standClear(o) {
    const IG = { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' || !!c.body };
    const r = 0.4, out = this._scC || (this._scC = []);   // ~raio da cápsula do controlador
    for (const h of [0.75, 1.1, 1.45, 1.8]) {
      const cs = this.world.sphereContacts(_v[12].set(o.x, o.y + h, o.z), r, out, IG);
      // superfícies de apoio (piso, topo de degrau) não obstruem: o passo do controlador sobe nelas
      for (const c of cs) if (c.depth > 0.03 && c.normal.y < 0.5) return false;
    }
    return true;
  }
  // direção para rastejar: frente, lados ou trás; a primeira com caminho livre e espaço para ficar de pé
  _clearDir(R) {
    const f = R.ctx.fwd, l = R.ctx.left, IG = { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' || !!c.body };
    let best = null, bestD = 9;
    for (const [a, b] of [[1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-1, 0]]) {
      const d = new V3().addScaledVector(f, a).addScaledVector(l, b).normalize();
      for (const step of [0.38, 0.76]) {
        const p = _v[13].copy(R.origin).addScaledVector(d, step);
        const g = groundHit(this.world, p.x, p.z, R.origin.y + 1.0); if (!g || g.normal.y < 0.78 || Math.abs(g.point.y - R.origin.y) > 0.35) continue;
        p.y = g.point.y;
        const o = _v[14].copy(R.origin); o.y += 0.25;
        if (this.world.raycast(o, d, step + 0.4, IG)) continue;
        if (this._standClear(p) && step < bestD) { best = d; bestD = step; }
      }
    }
    return best;
  }
  // rastejar: segura o quadro 28 (de bruços), mãos alternadas puxam o corpo 0,38 m por ciclo
  _crawlStep(dt, R, dur) {
    const c = R.crawl, CY = 0.9;
    if (R.frame < 28) return false;
    c.t += dt;
    const k = clamp(c.t / CY, 0, 1);
    const fw = c.dir || R.ctx.fwd;
    if (c.t === dt) {   // início do ciclo: há caminho livre à frente?
      const o = _v[11].copy(c.o0); o.y += 0.25;
      const h = this.world.raycast(o, fw, 0.9, { ignore: (cc) => cc.tag === 'actor' || cc.tag === 'boss' });
      if (h) { c.active = false; c.blocked = true; return false; }
    }
    R.origin.copy(c.o0).addScaledVector(fw, 0.38 * smooth(k));
    const g = groundHit(this.world, R.origin.x, R.origin.z, c.o0.y + 1.0);
    if (g) R.origin.y = g.point.y;
    R.baseY = R.origin.y;
    if (k >= 1) {   // fim do ciclo: replaneja os apoios no novo lugar (quadro 29 decide de novo)
      c.cycles++; c.t = 0; c.active = false;
      R.events.push({ type: 'recoverCrawl', cycle: c.cycles });
    }
    R.t = 28 / 95 * dur;   // segura a pose de bruços
    return true;
  }
  _recover(dt, S) {
    const R = this.recovery; if (!R) return;
    const rig = this.rig, b = rig.bones, d = this.d;
    const seq = R.seq, st = R.style, ctx = R.ctx;
    const dur = seq.frames / 60 * R.speed;
    // espera o apoio: não transfere o peso enquanto a mão a caminho de um apoio firme não pousar (replanejamento)
    R.t += R.hold ? dt * 0.15 : R.weakStand ? dt * 0.8 : dt;
    R.age = (R.age || 0) + dt;
    const crawling = R.crawl && R.crawl.active && this._crawlStep(dt, R, dur);
    R.frame = clamp(R.t / dur, 0, 1) * seq.frames;
    const fr = R.frame, dfr = Math.max(0, fr - R.prevFr); R.prevFr = fr;
    if (R.t >= dur && !crawling) R.done = true;
    const L = d.legLen;
    const yaw = R.yaw;
    const bodyQ = _q[0].setFromAxisAngle(UPV, yaw);
    // rolagem inicial: costas/lado -> bruços entre os quadros 13–28 (guia)
    let beta = R.beta0;
    if (Math.abs(R.beta0) > 20) beta = lerp(R.beta0, 0, smooth((fr - 13) / 15));
    if (st.roll) beta = lerp(R.beta0, 0, smooth((fr - 6) / 14));
    let alpha = sampleKeys(seq.a, fr);
    if (R.alpha0 > alpha && fr < 30) alpha = lerp(R.alpha0, alpha, smooth(fr / 30));
    if (R.wall) alpha = Math.max(alpha, sampleKeys([[0, 0], [26, 10], [45, 30], [75, 70], [95, 90]], fr));
    const py = sampleKeys(seq.py, fr) * L, pz = sampleKeys(seq.pz, fr) * L;
    const curl = sampleKeys(seq.curl, fr) * (st.twoArms ? 1.2 : 1);
    const fwd = ctx.fwd, left = ctx.left;
    const yTop = () => Math.max(R.origin.y, R.baseY) + 1.4;
    // alvo das chaves (referencial do corpo) -> mundo; y = 'g' projeta no chão real. Devolve se o membro está em fase de apoio.
    const rawTgt = (k, out, footLike, ox = 0, oz = 0) => {
      const keys = seq[k];
      let i = 0; while (i < keys.length - 1 && fr > keys[i + 1][0]) i++;
      const k0 = keys[i], k1 = keys[Math.min(i + 1, keys.length - 1)];
      const t = k1[0] === k0[0] ? 0 : clamp((fr - k0[0]) / (k1[0] - k0[0]), 0, 1);
      const e = smooth(t);
      const x = lerp(k0[1][0], k1[1][0], e) + ox, z = lerp(k0[1][2], k1[1][2], e) + oz;
      const g0 = k0[1][1] === 'g', g1 = k1[1][1] === 'g';
      out.set(x * L, 0, z * L).applyQuaternion(bodyQ).add(R.origin);
      const gh = groundHit(this.world, out.x, out.z, yTop());
      const gy = (gh ? gh.point.y : R.baseY) + (footLike ? 0 : 0.05);
      const y0 = g0 ? gy : R.baseY + k0[1][1] * L, y1 = g1 ? gy : R.baseY + k1[1][1] * L;
      out.y = lerp(y0, y1, e);
      const onG = (e < 0.5 ? g0 : g1);
      if (!footLike && (g0 || g1) && onG) out.y = Math.max(out.y, gy); // nunca apoia no ar
      return onG;
    };
    // apoio validado (HAND_CONTACT / pé): planeja ponto firme, prende na superfície (coordenadas locais do
    // colisor) e só troca com passo (arco) quando o alvo das chaves se afasta. Antes do quadro 29 (giro) segue as chaves.
    const supTgt = (k, out, footLike, load, ox = 0, oz = 0, from = null, reach = 0) => {
      const onG = rawTgt(k, out, footLike, ox, oz);
      const sp = R.sup[k] || (R.sup[k] = { col: null, local: new V3(), normal: new V3(0, 1, 0), desired: new V3(), from: new V3(), stepK: 1, relK: 1, last: new V3(), has: false, weak: false });
      if (!onG || fr < 29 || crawling) {
        if (sp.has) { sp.has = false; sp.relK = 0; sp.from.copy(sp.last); }
        if (sp.relK < 1) { sp.relK = Math.min(1, sp.relK + dfr / 7); out.lerpVectors(sp.from, out, smooth(sp.relK)); }
        sp.last.copy(out);
        return out;
      }
      const lift = footLike ? 0.1 : 0.07;
      const drift = footLike ? 0.17 : 0.22;
      if (!sp.has || Math.hypot(out.x - sp.desired.x, out.z - sp.desired.z) > drift) {
        const pl = planSupport(this.world, out, yTop(), load, fwd, left, from ? { from, reach } : {});
        if (pl.rejected && !R.rejected.some((r) => r.collider === pl.rejected.collider)) {
          R.rejected.push(pl.rejected);
          R.events.push({ type: 'supportTest', ok: false, why: pl.rejected.why, point: pl.rejected.point.clone(), mat: pl.rejected.collider.matName, limb: k });
          const bd = pl.rejected.collider.body;   // apoio solto testado: cede sob a mão/pé
          if (bd) bd.applyImpulse(_v[11].set(fwd.x * 0.25, -1, fwd.z * 0.25).multiplyScalar(Math.min(bd.mass * 1.4, 160)), pl.rejected.point);
        }
        sp.from.copy(sp.has ? sp.last : out);
        if (pl.point) { sp.col = pl.collider; sp.col.toLocal(pl.point, sp.local); sp.normal.copy(pl.normal); sp.weak = false; }
        else {   // sem apoio firme ao alcance: toque leve sem carga (o outro membro assume), limitado ao alcance
          const gh = groundHit(this.world, out.x, out.z, yTop());
          const p = gh ? gh.point.clone() : out.clone();
          if (from && p.distanceTo(from) > reach) p.sub(from).setLength(reach).add(from);
          sp.col = gh ? gh.collider : null; if (sp.col) sp.col.toLocal(p, sp.local); else sp.local.copy(p); sp.normal.set(0, 1, 0); sp.weak = true;
        }
        sp.desired.copy(out); sp.stepK = 0; sp.has = true;
      }
      const anc = sp.col ? sp.col.toWorld(sp.local, _v[9]) : _v[9].copy(sp.local);
      if (!footLike) anc.y += 0.05;
      // o corpo subiu além do alcance do braço: a palma sai do apoio (não fica esticada no limite)
      // solta antes do limite do IK (palma arrastada entre o alcance real do braço e o de planejamento)
      if (from && sp.stepK >= 1 && anc.distanceTo(from) > (footLike ? reach + 0.02 : Math.min(reach, this.d.armLen * 0.97))) {
        sp.has = false; sp.relK = 0; sp.from.copy(sp.last); sp.desired.set(1e9, 0, 1e9);
        out.lerpVectors(sp.from, out, 0); sp.last.copy(out); return out;
      }
      if (sp.stepK < 1) {
        sp.stepK = Math.min(1, sp.stepK + Math.max(dfr, R.hold ? dt * 60 : 0) / 9);
        const e = smooth(sp.stepK);
        out.lerpVectors(sp.from, anc, e); out.y += Math.sin(Math.PI * e) * lift;
      } else out.copy(anc);
      sp.last.copy(out);
      return out;
    };
    const M = this.ch.mass * REC_G;
    // pés primeiro: a base da pelve acompanha a altura real dos apoios (escada/rampa)
    const legDmg = ctx.legDamaged;
    const ank = { L: new V3(), R: new V3() };
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      let ox = 0, oz = 0;
      if (legDmg === side) {   // perna danificada: fica atrás e aberta, a outra assume o passo
        oz = -0.25 * smooth((fr - 40) / 30) * (1 - 0.7 * smooth((fr - 80) / 15)); ox = s * 0.08 * smooth((fr - 40) / 30);
      }
      supTgt(side === 'L' ? 'lf' : 'rf', ank[side], true, M * (legDmg && legDmg !== side ? 0.75 : 0.5), ox, oz);
    }
    const feetY = (ank.L.y + ank.R.y) / 2;
    const wB = smooth((fr - 40) / 45);
    R.baseY = crawling ? R.origin.y : lerp(R.origin.y, feetY, wB);
    // raiz parada na origem da queda; pelve conforme quadros
    rig.root.position.set(R.origin.x, R.baseY, R.origin.z);
    rig.root.quaternion.copy(bodyQ);
    rig.root.updateMatrixWorld();
    const a = alpha * DEG, be = beta * DEG;
    const spineDir = new V3(0, Math.sin(a), Math.cos(a));
    const belly0 = new V3(0, -Math.cos(a), Math.sin(a));
    const belly = belly0.clone().applyAxisAngle(spineDir, be);
    const pq = basisQuat(PELVIS_B0, PELVIS_P0, spineDir, belly, _q[1]);
    const pel = b.pelvis;
    pel.position.set(legDmg ? (legDmg === 'L' ? -1 : 1) * 0.05 * wB : 0, py, pz);
    pel.quaternion.copy(pq);
    // rampa: compensa o centro de massa inclinando o tronco para o lado de subida
    if (ctx.slope > 0.06 && ctx.uphill.lengthSq() > 0.5) {
      const ax = _v[8].crossVectors(UPV, ctx.uphill).normalize().applyQuaternion(_q[2].copy(bodyQ).invert());
      pel.quaternion.premultiply(_q[2].setFromAxisAngle(ax, ctx.slope * 0.5 * smooth((fr - 45) / 40)));
    }
    pel.updateWorldMatrix(false, false);
    for (const n of ['spine1', 'spine2', 'chest']) { b[n].quaternion.setFromAxisAngle(AX.left, curl * 0.33); b[n].updateWorldMatrix(false, false); }
    const hl = sampleKeys(seq.head, fr);
    b.neck.quaternion.setFromAxisAngle(AX.left, -hl * 0.4); b.neck.updateWorldMatrix(false, false);
    b.head.quaternion.setFromAxisAngle(AX.left, -hl * 0.6); b.head.updateWorldMatrix(false, false);
    // pernas
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const at = _v[4].copy(ank[side]); at.y += d.ankle;
      const hip = b['thigh_' + side].getWorldPosition(_v[3]);
      const pole = _v[5].copy(belly).multiplyScalar(1).addScaledVector(fwd, 0.4).addScaledVector(left, s * 0.15).normalize();
      twoBone(hip, at, d.thigh, d.shin, pole, this.ik, this.minKnee);
      setWorldQuat(b['thigh_' + side], basisQuat(AX.down, AX.fwd, this.ik.d1, this.ik.pole, _q[3]));
      const qS = basisQuat(AX.down, AX.fwd, this.ik.d2, this.ik.pole, _q[4]);
      setWorldQuat(b['shin_' + side], qS);
      // pé: plano no apoio quando de pé (segue a normal da rampa/degrau); ponta para baixo quando deitado
      const fq = _q[5].setFromAxisAngle(UPV, yaw).multiply(_q[6].setFromAxisAngle(AX.left, (1 - alpha / 90) * 0.9));
      const sp = R.sup[side === 'L' ? 'lf' : 'rf'];
      if (sp && sp.has) fq.premultiply(_q[6].setFromUnitVectors(UPV, sp.normal).slerp(_q[7].identity(), 1 - alpha / 90));
      limitRelative(qS, fq, 0.9);
      setWorldQuat(b['foot_' + side], fq);
      b['toe_' + side].quaternion.identity(); b['toe_' + side].updateWorldMatrix(false, false);
    }
    // braços: apoio da palma no chão real ou na parede; braço danificado não apoia
    const roll = (R.cls === 'costas' || R.cls === 'lado') && Math.abs(R.beta0) > 20;
    const wRoll = roll ? smooth((fr - 4) / 8) * (1 - smooth((fr - 24) / 8)) : 0;
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      let T = supTgt(side === 'L' ? 'lh' : 'rh', new V3(), false, M * 0.35, 0, 0, b['upperArm_' + side].getWorldPosition(new V3()), d.armLen * 1.06);
      const sp = R.sup[side === 'L' ? 'lh' : 'rh'];
      R.weak[side] = !!(sp && sp.has && sp.weak);
      if (R.armDamaged === side) { T = b['upperArm_' + side].getWorldPosition(new V3()).addScaledVector(UPV, -d.armLen * 0.8).addScaledVector(belly, 0.15); }
      if (st.shield && side === 'L') T = b.head.getWorldPosition(new V3()).addScaledVector(belly, 0.25).addScaledVector(UPV, -0.05);
      if (st.twoArms && side === 'L' && fr > 28 && fr < 70) { const t2 = new V3(); rawTgt('rh', t2, false); T = t2.addScaledVector(left, 0.55 * L); }
      // de costas/lado: braço de baixo apoia antebraço junto ao tronco; o de cima cruza por cima no giro
      if (wRoll > 0 && R.armDamaged !== side) {
        const low = side === R.lowSide;
        const p = _v[6].set((low ? s * 0.36 : -s * 0.08) * L, 0, (low ? 0.28 : 0.5) * L).applyQuaternion(bodyQ).add(R.origin);
        const gh = groundHit(this.world, p.x, p.z, yTop());
        p.y = (gh ? gh.point.y : R.baseY) + (low ? 0.08 : 0.3 * L);
        T.lerp(p, wRoll);
      }
      // rastejar: mãos alternadas; a que apoia fica presa no chão enquanto o corpo avança
      if (crawling && R.armDamaged !== side) {
        const c = R.crawl, k = clamp(c.t / 0.9, 0, 1);
        const reachSide = k < 0.5 ? 'L' : 'R';
        const p = _v[6].set(s * 0.3 * L, 0, (0.62 + (reachSide === side ? 0.18 * Math.sin(Math.PI * ((k % 0.5) * 2)) : -0.2 * ((k % 0.5) * 2))) * L).applyQuaternion(bodyQ).add(R.origin);
        const gh = groundHit(this.world, p.x, p.z, yTop());
        p.y = (gh ? gh.point.y : R.baseY) + 0.05 + (reachSide === side ? 0.12 * Math.sin(Math.PI * ((k % 0.5) * 2)) : 0);
        T.copy(p);
      }
      // mão e joelho: na transferência de peso a palma sai do chão e empurra a coxa logo acima do joelho da frente
      if (!R.wall && !crawling && side === (R.armDamaged === 'R' ? 'L' : 'R') && R.armDamaged !== side) {
        const wK = smooth((fr - 45) / 6) * (1 - smooth((fr - 74) / 9));
        if (wK > 0) {
          const kneeSide = legDmg === 'R' ? 'L' : 'R';
          const kn = b['shin_' + kneeSide].getWorldPosition(_v[6]), hp = b['thigh_' + kneeSide].getWorldPosition(_v[7]);
          kn.lerp(hp, 0.25).addScaledVector(UPV, 0.17).addScaledVector(left, (kneeSide === 'L' ? 1 : -1) * 0.05);
          T.lerp(kn, wK);
        }
      }
      if (R.wall && fr > 16 && fr < 86 && side === (R.armDamaged === 'R' ? 'L' : 'R')) {
        const k = smooth((fr - 16) / 10) * (1 - smooth((fr - 76) / 10));
        const wp = R.wall.point.clone().addScaledVector(R.wall.normal, 0.05); wp.y = R.origin.y + d.legLen * (0.55 + 0.25 * smooth((fr - 30) / 40));
        T.lerp(wp, k);
      }
      (R.hT || (R.hT = { L: new V3(), R: new V3() }))[side].copy(T);
      this._clavicle(side, T, dt);
      // palma plantada: vai direto ao apoio (a mola de suavização oscilaria e arrastaria a palma no chão)
      const spH = R.sup[side === 'L' ? 'lh' : 'rh'];
      if (spH && spH.has && !spH.weak && spH.stepK >= 1 && !crawling) { this._armSolve(side, T, null); (side === 'L' ? this.handL : this.handR).reset(T); }
      else this._armIK(side, { pos: T, q: null, open: true }, dt);
    }
    {
      const hs = [R.sup.lh, R.sup.rh];
      const locked = hs.some((sp) => sp && sp.has && !sp.weak && sp.stepK >= 1);
      const pending = hs.some((sp) => sp && sp.has && !sp.weak && sp.stepK < 1);
      R.hold = !crawling && fr >= 33 && fr < 44 && !R.wall && R.age < dur * 2 && !locked && pending;
      // cercado (sem direção livre) e sem apoio firme: levanta assim mesmo, com apoio fraco e mais devagar
      if (R.weak.L && R.weak.R && R.crawl && R.crawl.blocked && !R.weakStand) { R.weakStand = true; R.events.push({ type: 'supportTest', why: 'apoio_fraco', mat: 'debris', point: R.origin.clone() }); }
    }
    // sem apoio firme ao alcance para as duas mãos (destroços frágeis, vão): rasteja e replaneja, no máximo 2 ciclos
    // ou sem espaço para ficar de pé (destroço sobre o corpo): rasteja para o lado livre antes de levantar
    const noRoom = !crawling && fr >= 29 && fr < 36 && !R.armDamaged && !(R.crawl && R.crawl.cycles >= 2) && R.age < dur * 2 && !this._standClear(R.origin);
    if (!crawling && fr >= 29 && fr < 36 && !R.armDamaged && R.age < dur * 2 && ((!R.wall && R.weak.L && R.weak.R) || noRoom)) {
      const c = R.crawl || (R.crawl = { active: false, cycles: 0, t: 0, o0: new V3(), blocked: false });
      if (noRoom) { c.dir = this._clearDir(R); c.blocked = !c.dir; if (c.dir && c.cycles < 2) R.events.push({ type: 'supportTest', why: 'sem_espaco', mat: 'debris', point: R.origin.clone() }); }
      else {
        // frente bloqueada (destroço): procura outra direção livre; sem nenhuma, levanta com apoio fraco
        const o = _v[14].copy(R.origin); o.y += 0.25;
        const fwdHit = this.world.raycast(o, R.ctx.fwd, 0.9, { ignore: (cc) => cc.tag === 'actor' || cc.tag === 'boss' });
        c.dir = fwdHit ? this._clearDir(R) : null;
        if (fwdHit && !c.dir) c.blocked = true;
      }
      if (!c.blocked && c.cycles < 2) {
        c.active = true; c.t = 0; c.o0.copy(R.origin); R.sup = {}; R.weak.L = R.weak.R = false;
        R.t = 28 / 95 * dur; R.prevFr = 28;
      }
    }
    this._holding = { R: false, L: false, openR: true, openL: true };
    this._fingers(dt, S);
    // propulsores: recuperação assistida (Aerion) ou perna danificada com propulsores funcionais
    this.recoveryThrust = st.thrust && fr > 25 && fr < 75 ? 1 : legDmg && R.thrustOk && fr > 45 && fr < 82 ? 0.55 : 0;
    this._blendFromSnapshot(dt);
    // posição final: pelve projetada sobre a base real (altura dos pés)
    if (R.done) {
      const pw = b.pelvis.getWorldPosition(new V3());
      const gh = groundHit(this.world, pw.x, pw.z, Math.max(ank.L.y, ank.R.y) + 1.0);
      R.endPos = new V3(pw.x, gh ? gh.point.y : feetY, pw.z);   // o controlador assume a altura do chão sob o centro
    }
  }
  beginBlend(dur = 0.28) { this.blendFrom = this.bonesList.map((bn) => bn.quaternion.clone()); this.blendPelvisPos = this.rig.bones.pelvis.position.clone(); this.blendT = 0; this.blendDur = dur; }
  _blendFromSnapshot(dt) {
    if (!this.blendFrom) return;
    this.blendT += dt / (this.blendDur || 0.28);
    const k = smooth(this.blendT);
    if (k >= 1) { this.blendFrom = null; return; }
    if (this.blendPelvisPos) this.rig.bones.pelvis.position.lerpVectors(this.blendPelvisPos, this.rig.bones.pelvis.position.clone(), k);
    for (let i = 0; i < this.bonesList.length; i++) {
      const bn = this.bonesList[i];
      const cur = _q[7].copy(bn.quaternion);          // pose nova (antes de sobrescrever com a antiga)
      bn.quaternion.copy(this.blendFrom[i]).slerp(cur, k);
    }
    this.rig.root.updateMatrixWorld(true);
  }

  // ===== instantâneo/interpolação para render =====
  _snapshot() {
    const n = this.bonesList.length;
    if (!this.snapA) { this.snapA = { q: Array.from({ length: n }, () => new Q()), pel: new V3(), root: new V3(), rq: new Q() }; this.snapB = { q: Array.from({ length: n }, () => new Q()), pel: new V3(), root: new V3(), rq: new Q() }; this._first = true; }
    const t = this.snapA; this.snapA = this.snapB; this.snapB = t; // B = anterior, A = atual
    for (let i = 0; i < n; i++) this.snapA.q[i].copy(this.bonesList[i].quaternion);
    this.snapA.pel.copy(this.rig.bones.pelvis.position);
    this.snapA.root.copy(this.rig.root.position); this.snapA.rq.copy(this.rig.root.quaternion);
    if (this._first) { this._first = false; for (let i = 0; i < n; i++) this.snapB.q[i].copy(this.snapA.q[i]); this.snapB.pel.copy(this.snapA.pel); this.snapB.root.copy(this.snapA.root); this.snapB.rq.copy(this.snapA.rq); }
  }
  applyInterpolated(alpha) {
    if (!this.snapA) return;
    const A = this.snapA, B = this.snapB;
    for (let i = 0; i < this.bonesList.length; i++) this.bonesList[i].quaternion.slerpQuaternions(B.q[i], A.q[i], alpha);
    this.rig.bones.pelvis.position.lerpVectors(B.pel, A.pel, alpha);
    this.rig.root.position.lerpVectors(B.root, A.root, alpha);
    this.rig.root.quaternion.slerpQuaternions(B.rq, A.rq, alpha);
  }
  resetInterp() { this._first = true; }
}
