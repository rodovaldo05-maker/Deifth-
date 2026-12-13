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

const _v = Array.from({ length: 12 }, () => new V3());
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
    return out.set(pos.x + c * this.stanceW * s * width, pos.y, pos.z - sn * this.stanceW * s * width);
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
    const fr = this.ch.run.steps * (0.3 + 0.7 * Math.pow(Math.min(sf, 1.2), 1.2));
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
    if (wantMove) tgt.addScaledVector(_v[6].set(S.vel.x, 0, S.vel.z), stanceDur * 0.5);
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
    // o pé descola primeiro (joelho sobe), avança alto e só então desce para o contato
    const e = smoother(clamp((t - 0.06) / 0.86, 0, 1));
    f.pos.lerpVectors(f.from, f.to, e);
    const climb = Math.max(0, f.to.y - f.from.y);
    const arc = Math.sin(Math.PI * Math.pow(t, 0.8)); // pico em ~42% do balanço
    f.pos.y = lerp(f.from.y, f.to.y, smooth(t * 1.25)) + (f.lift * (0.55 + 0.45 * Math.min(sf, 1)) + climb * 0.9) * Math.max(0, arc);
    // arco lateral para fora: o pé em balanço contorna o tornozelo de apoio (chassis largo)
    if (!f.idleStep && !f.ret) {
      const out = Math.max(0, arc) * (g.swingOut ?? 0.035) * (1 - Math.min(sf, 1) * 0.4) * f.s;
      f.pos.x += Math.cos(f.toYaw) * out; f.pos.z -= Math.sin(f.toYaw) * out;
    }
    f.yaw = f.fromYaw + angleDiff(f.fromYaw, f.toYaw) * e;
    f.normal.lerp(f.toNormal, e).normalize();
    // inclinação do pé: saída na ponta (calcanhar alto), ponta sobe no meio do balanço para não arrastar,
    // contato conforme o chassis (calcanhar / sola / ponta)
    const contactPitch = g.contact === 'heel' ? -0.24 : g.contact === 'toe' ? 0.18 : 0.0;
    const startH = f.startHeel ?? 0.4;
    f.heel = lerp(startH, 0, smooth(t * 2.2)) * (1 - t);
    f.pitch = lerp(0, contactPitch * Math.min(1, sf + 0.35), smooth((t - 0.38) / 0.5)) - Math.sin(Math.PI * t) * 0.1 * (g.contact === 'toe' ? 0 : 1);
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
    let leanP = clamp(fwdA * 0.018 * g.lean, -0.35, 0.4) + clamp(fwdV / this.ch.run.speed, -0.6, 1) * 0.12 * g.lean;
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
    if (grounded) {
      const L = (d.thigh + d.shin) * 0.985;
      for (const f of Object.values(this.feet)) {
        if (f.kick || f.ret) continue;
        this._ankleTarget(f, _v[2]);
        const hip = _v[3].set(f.s * d.hipW, 0, 0).applyAxisAngle(UPV, yaw).add(S.pos);
        const dx = hip.x - _v[2].x, dz = hip.z - _v[2].z;
        const hz2 = dx * dx + dz * dz;
        const maxHipY = _v[2].y + Math.sqrt(Math.max(0.01, L * L - hz2)) - S.pos.y + d.pelvisUp;
        if (maxHipY < targetY) targetY = maxHipY;
      }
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
    const act = S.actionSpine || [0, 0, 0];
    // contra-rotação do peito (ombros opostos ao quadril) e nivelamento dos ombros
    const totalYaw = -pYaw + aimYaw - twist * 0.35 * (1 - aw * 0.8) + act[1];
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
    const idle = !this.moving && !S.aiming && !S.locked && !S.action;
    let hy = idle ? L.ty : 0, hp = idle ? L.tp : 0;
    if (S.aimDir && (S.aiming || S.locked || S.action)) { hy = aimYaw * 0.5; hp = -aimPitch * 0.5; }
    if (S.headLook !== undefined) hp += S.headLook;
    if (S.headYaw) hy += S.headYaw;
    // giro: cabeça e sensores orientam primeiro (antecipam o tronco e o reposicionamento dos pés)
    if (!S.aiming && !S.locked) hy += clamp(this.yawRate * 0.11, -0.45, 0.45);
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

  // ===== recuperação contextual (após ragdoll) =====
  startRecovery(rd, S, opts) {
    // pose inicial = pose final do ragdoll; escolhe sequência por postura, apoio disponível e danos
    const cls = rd.classify();
    const style = RECOVER_STYLE[this.ch.recoverStyle] || RECOVER_STYLE.handKnee;
    const seq = RECOVER.handKnee;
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
    for (let i = 0; i < 8 && opts && opts.allowWall !== false; i++) {
      const a = yaw + i / 8 * Math.PI * 2;
      const dir = new V3(Math.sin(a), 0, Math.cos(a));
      const o = pel.clone(); o.y = S.pos.y + this.d.legLen * 0.6;
      const h = this.world.raycast(o, dir, this.d.armLen * 1.6 + 0.3, { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' });
      if (h && Math.abs(h.normal.y) < 0.4 && h.collider.climbable && (!wall || h.dist < wall.dist)) wall = { point: h.point.clone(), normal: h.normal.clone(), dist: h.dist, collider: h.collider };
    }
    const armDamaged = opts && opts.armDamaged; // 'L' | 'R' | null
    this.recovery = { t: 0, frame: 0, seq, style, yaw, origin: new V3(pel.x, S.pos.y, pel.z), beta0: beta, alpha0, cls, wall, armDamaged,
      speed: (this.ch.run.recovery / 1.4) * style.time, done: false, rollDir: beta >= 0 ? 1 : -1 };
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
  _recover(dt, S) {
    const R = this.recovery; if (!R) return;
    const rig = this.rig, b = rig.bones, d = this.d;
    const seq = R.seq, st = R.style;
    const dur = seq.frames / 60 * R.speed;
    R.t += dt; R.frame = clamp(R.t / dur, 0, 1) * seq.frames;
    const fr = R.frame;
    if (R.t >= dur) R.done = true;
    const L = d.legLen;
    const yaw = R.yaw;
    const bodyQ = _q[0].setFromAxisAngle(UPV, yaw);
    // rolagem inicial: costas/lado -> bruços entre os quadros 13–28 (guia)
    let beta = R.beta0;
    if (Math.abs(R.beta0) > 20) beta = lerp(R.beta0, 0, smooth((fr - 13) / 15));
    if (st.roll) beta = lerp(R.beta0, R.beta0 > 0 ? 0 : 0, smooth((fr - 6) / 14));
    let alpha = sampleKeys(seq.a, fr);
    if (R.alpha0 > alpha && fr < 30) alpha = lerp(R.alpha0, alpha, smooth(fr / 30));
    if (R.wall) alpha = Math.max(alpha, sampleKeys([[0, 0], [26, 10], [45, 30], [75, 70], [95, 90]], fr));
    const py = sampleKeys(seq.py, fr) * L, pz = sampleKeys(seq.pz, fr) * L;
    const curl = sampleKeys(seq.curl, fr) * (st.twoArms ? 1.2 : 1);
    // raiz parada na origem da queda; pelve conforme quadros
    rig.root.position.copy(R.origin);
    rig.root.quaternion.copy(bodyQ);
    rig.root.updateMatrixWorld();
    const a = alpha * DEG, be = beta * DEG;
    const spineDir = new V3(0, Math.sin(a), Math.cos(a));
    const belly0 = new V3(0, -Math.cos(a), Math.sin(a));
    const belly = belly0.clone().applyAxisAngle(spineDir, be);
    const pq = basisQuat(PELVIS_B0, PELVIS_P0, spineDir, belly, _q[1]);
    const pel = b.pelvis;
    pel.position.set(0, py, pz);
    pel.quaternion.copy(pq);
    pel.updateWorldMatrix(false, false);
    for (const n of ['spine1', 'spine2', 'chest']) { b[n].quaternion.setFromAxisAngle(AX.left, curl * 0.33); b[n].updateWorldMatrix(false, false); }
    const hl = sampleKeys(seq.head, fr);
    b.neck.quaternion.setFromAxisAngle(AX.left, -hl * 0.4); b.neck.updateWorldMatrix(false, false);
    b.head.quaternion.setFromAxisAngle(AX.left, -hl * 0.6); b.head.updateWorldMatrix(false, false);
    // alvo no referencial do corpo -> mundo, com projeção no chão real
    const tgt = (k, out, footLike) => {
      const v = sampleKeys(seq[k], fr);
      out.set(v[0] * L, 0, v[2] * L).applyQuaternion(bodyQ).add(R.origin);
      if (v[1] === 'g' || (Array.isArray(seq[k]) && typeof v[1] !== 'number')) {
        const o = _v[11].set(out.x, R.origin.y + 1.2, out.z);
        const h = this.world.raycast(o, _v[10].set(0, -1, 0), 2.6, { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' });
        out.y = h ? h.point.y : R.origin.y;
        if (!footLike) out.y += 0.06;
      } else out.y = R.origin.y + v[1] * L;
      return out;
    };
    // seq keys com 'g' podem virar número quando interpolados: sampleKeys trata como NaN -> usa chão
    const rawTgt = (k, out, footLike) => {
      const keys = seq[k];
      let i = 0; while (i < keys.length - 1 && fr > keys[i + 1][0]) i++;
      const k0 = keys[i], k1 = keys[Math.min(i + 1, keys.length - 1)];
      const t = k1[0] === k0[0] ? 0 : clamp((fr - k0[0]) / (k1[0] - k0[0]), 0, 1);
      const e = smooth(t);
      const x = lerp(k0[1][0], k1[1][0], e), z = lerp(k0[1][2], k1[1][2], e);
      const g0 = k0[1][1] === 'g', g1 = k1[1][1] === 'g';
      out.set(x * L, 0, z * L).applyQuaternion(bodyQ).add(R.origin);
      const o = _v[11].set(out.x, R.origin.y + 1.2, out.z);
      const h = this.world.raycast(o, _v[10].set(0, -1, 0), 2.6, { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' });
      const gy = (h ? h.point.y : R.origin.y) + (footLike ? 0 : 0.05);
      const y0 = g0 ? gy : R.origin.y + k0[1][1] * L, y1 = g1 ? gy : R.origin.y + k1[1][1] * L;
      out.y = lerp(y0, y1, e);
      if (!footLike && (g0 || g1) && (e < 0.5 ? g0 : g1)) out.y = Math.max(out.y, gy); // nunca apoia no ar
      return out;
    };
    // pernas
    const fwd = new V3(Math.sin(yaw), 0, Math.cos(yaw)), left = new V3(Math.cos(yaw), 0, -Math.sin(yaw));
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const ank = rawTgt(side === 'L' ? 'lf' : 'rf', _v[4], true); ank.y += d.ankle;
      const hip = b['thigh_' + side].getWorldPosition(_v[3]);
      const pole = _v[5].copy(belly).multiplyScalar(1).addScaledVector(fwd, 0.4).addScaledVector(left, s * 0.15).normalize();
      twoBone(hip, ank, d.thigh, d.shin, pole, this.ik, this.minKnee);
      setWorldQuat(b['thigh_' + side], basisQuat(AX.down, AX.fwd, this.ik.d1, this.ik.pole, _q[3]));
      const qS = basisQuat(AX.down, AX.fwd, this.ik.d2, this.ik.pole, _q[4]);
      setWorldQuat(b['shin_' + side], qS);
      // pé: plano no chão quando de pé; ponta para baixo quando deitado
      const fq = _q[5].setFromAxisAngle(UPV, yaw).multiply(_q[6].setFromAxisAngle(AX.left, (1 - alpha / 90) * 0.9));
      limitRelative(qS, fq, 0.9);
      setWorldQuat(b['foot_' + side], fq);
      b['toe_' + side].quaternion.identity(); b['toe_' + side].updateWorldMatrix(false, false);
    }
    // braços: apoio da palma no chão real ou na parede; braço danificado não apoia
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      let T = rawTgt(side === 'L' ? 'lh' : 'rh', new V3(), false);
      const support = side === 'R' ? 'R' : 'L';
      if (R.armDamaged === side) { T = b['upperArm_' + side].getWorldPosition(new V3()).addScaledVector(UPV, -d.armLen * 0.8).addScaledVector(belly, 0.15); }
      if (st.shield && side === 'L') T = b.head.getWorldPosition(new V3()).addScaledVector(belly, 0.25).addScaledVector(UPV, -0.05);
      if (st.twoArms && side === 'L' && fr > 28 && fr < 70) T = rawTgt('rh', new V3(), false).addScaledVector(left, 0.55 * L);
      if (R.wall && fr > 16 && fr < 86 && side === (R.armDamaged === 'R' ? 'L' : 'R')) {
        const k = smooth((fr - 16) / 10) * (1 - smooth((fr - 76) / 10));
        const wp = R.wall.point.clone().addScaledVector(R.wall.normal, 0.05); wp.y = R.origin.y + d.legLen * (0.55 + 0.25 * smooth((fr - 30) / 40));
        T.lerp(wp, k);
      }
      this._clavicle(side, T, dt);
      this._armIK(side, { pos: T, q: null, open: true }, dt);
    }
    this._holding = { R: false, L: false, openR: true, openL: true };
    this._fingers(dt, S);
    // propulsores de recuperação assistida (Aerion)
    this.recoveryThrust = st.thrust && fr > 25 && fr < 75 ? 1 : 0;
    this._blendFromSnapshot(dt);
    // posição final: pelve projetada
    if (R.done) {
      const pw = b.pelvis.getWorldPosition(new V3());
      R.endPos = new V3(pw.x, R.origin.y, pw.z);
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
