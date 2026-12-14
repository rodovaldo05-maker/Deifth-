// Inimigos do treinamento, montados com peças rígidas independentes (sem malha única):
//  - AlvoDeTreino: poste hidráulico com tronco articulado, placas e sensor (ponto fraco). Balança com o
//    impacto, tomba ao zerar e se reergue pela coluna hidráulica. Aríete de revide para treinar a defesa
//    perfeita: depois de apanhar (ou com o jogador em guarda bem perto) o tronco gira, o sensor fica âmbar
//    (aviso de 36 ticks), o aríete estende (contato 36–44) e recolhe (recuperação real 44–74, quando cabe
//    o contra-ataque).
//  - DroneSentinela: casco, quatro braços com rotores, sensor e canhão inferior. Orbita o jogador mantendo
//    linha de visão, sinaliza o disparo (sensor acende e carrega) e atira projéteis lentos e esquiváveis.
//    Abatido: perde sustentação, gira, colide com o chão e se desmonta em peças.
// Interface de combate: uid, team, alive, hurt[{c,r,part,mul}], receiveHit, feet, center, lockPoint, radius,
// hp, maxHp, applySlow, light/nudge (Nexoris), events[].
import * as THREE from 'three';
import { V3, Q, clamp, lerp, damp, angleDiff, uid, rng } from '../core/math.js';
import { cbox, trap, lathe, disc, xf, tube } from '../render/hs.js';
import { hardSurface } from '../render/materials.js';
import { newHitId } from './combat.js';
import { GRAVITY } from '../physics/world.js';

const _v = Array.from({ length: 8 }, () => new V3());
const _q = new Q();

let MATS = null;
function mats() {
  if (MATS) return MATS;
  MATS = {
    paint: hardSurface({ color: 0x9aa0a8, roughness: 0.42, metalness: 0.35 }, { scale: 2.4, grime: 0.35 }),
    hazard: hardSurface({ color: 0xd8a018, roughness: 0.45, metalness: 0.2 }, { scale: 2.4, grime: 0.4 }),
    dark: hardSurface({ color: 0x2c2f35, roughness: 0.5, metalness: 0.75 }, { scale: 3, grime: 0.4 }),
    steel: hardSurface({ color: 0x6d737c, roughness: 0.32, metalness: 0.9 }, { scale: 4, grime: 0.25 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd7dce2, roughness: 0.15, metalness: 1 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.85, metalness: 0.05 }),
    hull: hardSurface({ color: 0x3a3f48, roughness: 0.38, metalness: 0.6 }, { scale: 3, grime: 0.3 }),
    hullAcc: hardSurface({ color: 0xb8231c, roughness: 0.36, metalness: 0.3 }, { scale: 3, grime: 0.3 }),
  };
  return MATS;
}
const sensorMat = (c) => new THREE.MeshStandardMaterial({ color: 0x1a0505, emissive: c, emissiveIntensity: 3, roughness: 0.25, metalness: 0.1 });
const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };

// ======================= ALVO DE TREINO =======================
const RAM = { tele: 36, hit: [36, 44], end: 74, reach: 0.95, range: 2.5, dmg: 14, stab: 16, cd: 3.2, reply: 0.8, guardT: 1.4 };
export class TrainingDummy {
  constructor(scene, world, pos, yaw = 0) {
    this.uid = uid('alvo'); this.team = 'enemy'; this.alive = true; this.light = false; this.isDummy = true;
    this.scene = scene; this.world = world;
    this.maxHp = 600; this.hp = this.maxHp; this.radius = 0.55; this.barOffset = 0.55;
    this.base = pos.clone(); this.yaw = yaw;
    this.feet = this.base.clone(); this.center = new V3(); this.lockPoint = new V3();
    this.events = [];
    this.tilt = new V3(); this.tiltV = new V3();     // balanço do tronco (x: frente/trás, z: lado)
    this.fall = 0; this.downT = 0; this.flash = 0; this.slowT = 0;
    this.swivel = 0; this.swing = null; this.ramCd = 1.5; this.replyT = -1; this.guardNear = 0; this.ramExt = 0; this.ramPad = new V3(); this.ramPrev = new V3(); this.spar = true;
    // finalização (cap. 21): reserva por ID, coluna que cede, placa arrancável e apagamento dos circuitos
    this.finisherBy = null; this.sag = 0; this.sagV = 0; this.sagT = 0; this.pull = 0; this.pullT = 0; this.plateFree = null; this.shutT = -1; this.fdmg = 0;
    this.hurt = [{ c: new V3(), r: 0.5, part: 'torso', mul: 1 }, { c: new V3(), r: 0.22, part: 'sensor', mul: 1.6 }];
    this._build();
    // coluna sólida para o jogador não atravessar
    this.col = world.addCyl(new V3(pos.x, pos.y + 0.8, pos.z), 0.32, 1.6, { material: 'metal', tag: 'dummy' });
    this._pose();
  }
  _build() {
    const M = mats();
    const root = this.root = new THREE.Group(); root.position.copy(this.base); root.rotation.y = this.yaw;
    // base com sapatas e parafusos
    root.add(mesh(lathe([[0, 0], [0.62, 0], [0.62, 0.06], [0.5, 0.12], [0.28, 0.16], [0, 0.16]], 8), M.dark));
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; root.add(mesh(xf(cbox(0.22, 0.08, 0.34, 0.01), [Math.sin(a) * 0.55, 0.04, Math.cos(a) * 0.55], [0, a, 0]), M.hazard)); }
    // coluna hidráulica: cilindro externo fixo + haste cromada móvel
    root.add(mesh(xf(lathe([[0, 0], [0.16, 0], [0.16, 0.7], [0.13, 0.76], [0, 0.76]], 14), [0, 0.12, 0]), M.steel));
    this.rod = mesh(xf(lathe([[0, 0], [0.08, 0], [0.08, 0.5], [0, 0.5]], 12), [0, 0, 0]), M.chrome); this.rod.position.y = 0.7; root.add(this.rod);
    // articulação (pivô) e tronco
    const pivot = this.pivot = new THREE.Group(); pivot.position.y = 1.18; root.add(pivot);
    pivot.add(mesh(xf(disc(0.13, 0.26, 0.01, 16, 'x'), [0, 0, 0]), M.dark));
    const torso = this.torso = new THREE.Group(); pivot.add(torso);
    torso.add(mesh(xf(trap(0.62, 0.78, 0.7, 0.34, 0.02), [0, 0.42, 0]), M.paint));
    torso.add(mesh(xf(cbox(0.5, 0.18, 0.4, 0.015), [0, 0.86, 0]), M.dark));
    // placas frontais separadas (balançam ao receber golpe)
    this.plates = [];
    for (const [x, y, w, h] of [[-0.17, 0.52, 0.3, 0.34], [0.17, 0.52, 0.3, 0.34], [0, 0.18, 0.56, 0.18]]) {
      const p = mesh(xf(cbox(w, h, 0.05, 0.012), [0, 0, 0]), y < 0.3 ? M.hazard : M.paint);
      p.position.set(x, y, 0.2); torso.add(p); this.plates.push({ m: p, y, ry: 0, v: 0 });
    }
    // sensor (ponto fraco)
    this.sensor = mesh(xf(disc(0.12, 0.08, 0.01, 18, 'z'), [0, 0, 0]), sensorMat(0xff3020)); this.sensor.position.set(0, 0.86, 0.21); torso.add(this.sensor);
    torso.add(mesh(xf(disc(0.15, 0.04, 0.008, 18, 'z'), [0, 0.86, 0.19]), M.dark));
    // braço de impacto esquerdo fixo; à direita, aríete hidráulico (carcaça, haste cromada e sapata)
    torso.add(mesh(xf(cbox(0.14, 0.5, 0.2, 0.015), [0.46, 0.5, 0], [0, 0, 0.12]), M.dark));
    const ram = this.ram = new THREE.Group(); ram.position.set(-0.42, 0.56, 0.02); torso.add(ram);
    ram.add(mesh(xf(cbox(0.18, 0.18, 0.42, 0.015), [0, 0, 0.02]), M.dark));
    ram.add(mesh(xf(cbox(0.2, 0.05, 0.3, 0.01), [0, 0.11, 0.0]), M.hazard));
    const rod = this.ramRod = new THREE.Group(); ram.add(rod);
    rod.add(mesh(xf(lathe([[0, 0], [0.045, 0], [0.045, 0.5], [0, 0.5]], 10, 'z'), [0, 0, -0.1]), M.chrome));
    rod.add(mesh(xf(cbox(0.22, 0.22, 0.08, 0.02), [0, 0, 0.42]), M.hazard));
    this.ramTip = new THREE.Object3D(); this.ramTip.position.set(0, 0, 0.46); rod.add(this.ramTip);
    // circuitos (filetes emissivos), da frente para as costas: apagam em sequência quando o alvo é desativado
    this.circuits = [];
    for (const [x, y, z, w, h, d] of [[0, 0.74, 0.215, 0.44, 0.025, 0.012], [-0.33, 0.46, 0.12, 0.014, 0.4, 0.02], [0.33, 0.46, 0.12, 0.014, 0.4, 0.02],
      [-0.36, 0.3, -0.05, 0.014, 0.3, 0.02], [0.36, 0.3, -0.05, 0.014, 0.3, 0.02], [0, 0.6, -0.175, 0.36, 0.025, 0.012], [0, 0.32, -0.175, 0.24, 0.025, 0.012]]) {
      const m = new THREE.MeshStandardMaterial({ color: 0x220804, emissive: 0xff5a20, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.2 });
      const c = mesh(cbox(w, h, d, 0.004), m, false); c.position.set(x, y, z); torso.add(c); this.circuits.push(c);
    }
    this.plateHome = this.plates.map((p) => ({ pos: p.m.position.clone(), rot: p.m.rotation.clone() }));
    this.scene.add(root);
  }
  _pose() {
    // pontos de dano acompanham o tronco
    this.root.updateMatrixWorld(true);
    this.torso.localToWorld(this.hurt[0].c.set(0, 0.45, 0));
    this.sensor.getWorldPosition(this.hurt[1].c);
    this.center.copy(this.hurt[0].c); this.lockPoint.copy(this.center);
  }
  receiveHit(hit) {
    if (!this.alive) return null;
    const weak = hit.part === 'sensor' ? 1.6 : 1;
    const dmg = hit.damage * weak;
    const fin = hit.finisher && this.finisherBy === hit.owner ? hit.finisher : null;
    // durante a finalização reservada, os contatos causam dano real mas só o commit destrói (HP mínimo 1)
    this.hp = fin && !fin.commit ? Math.max(Math.min(this.hp, 1), this.hp - dmg) : fin && fin.commit ? 0 : Math.max(0, this.hp - dmg); this.flash = 1;
    if (fin) this._finReact(fin.react, hit);
    // balanço: direção do golpe no espaço do alvo
    const d = _v[0].copy(hit.dir || _v[1].set(0, 0, -1)); d.y = 0; d.normalize();
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const lz = d.x * s + d.z * c, lx = d.x * c - d.z * s;
    const k = clamp(0.4 + (hit.stab || 10) * 0.03, 0.4, 3.5);
    this.tiltV.x += lz * k * 2.4; this.tiltV.z -= lx * k * 2.4;
    for (const p of this.plates) p.v += (Math.random() * 0.6 + 0.4) * k * 3;
    if (hit.owner && hit.owner.isPlayer && !this.swing && this.replyT < 0 && this.ramCd <= 0) this.replyT = RAM.reply;   // revida
    if ((hit.stab || 0) >= 30 && this.swing && this.swing.f < RAM.hit[0]) this.swing = null;   // golpe forte cancela o aviso
    if (this.hp <= 0) { this.swing = null; this.replyT = -1; this.alive = false; this.downT = 0; this.fallDir = Math.atan2(lx, lz); this.events.push({ type: 'dummyDown', pos: this.center.clone(), finisher: !!fin }); if (fin) this.shutT = 0; }
    return { damage: dmg, weak, blocked: false };
  }
  applySlow(k, t) { this.slowT = t; }
  // contra-ataque: tempo real de recuperação restante do aríete (cap. 19: a oportunidade usa a recuperação REAL)
  counterWindow() { const w = this.swing; if (!w || w.f >= RAM.end) return null; return { t: (RAM.end - Math.max(w.f, RAM.hit[1])) / 60, ref: w }; }
  counterOpen(tok) { return this.alive && this.swing === tok.ref; }
  onParried() { if (this.swing) { this.swing.parried = true; this.swing.f = Math.max(this.swing.f, RAM.hit[1]); } this.events.push({ type: 'hydraulic', pos: this.center.clone() }); }
  // ---------- finalização (cap. 21) ----------
  // candidato: vivo, de pé, HP <= fração do atacante e sem reserva de outro jogador. O alvo de treino não tem
  // barra de estabilidade própria: a coluna em repouso (sem balanço forte) conta como apoio válido.
  finishable(by, frac = 0.12) { return this.alive && this.fall === 0 && (!this.finisherBy || this.finisherBy === by) && this.hp <= this.maxHp * frac + 1e-6; }
  finisherReserve(by) { if (this.finisherBy && this.finisherBy !== by) return false; this.finisherBy = by; this.swing = null; this.replyT = -1; this.guardNear = 0; this.fdmg = 0; return true; }
  finisherRelease(by, aborted) {
    if (this.finisherBy !== by) return;
    this.finisherBy = null; this.ramCd = Math.max(this.ramCd, 2);
    if (aborted && this.plateFree && this.plateFree.held) this._dropPlate(new V3(0, 0, 0));   // contatos liberados: a peça cai
    this.pullT = 0; this.sagT = 0;
  }
  // pontos reais para o IK do atacante (espaço do mundo)
  finisherSocket(name, out) {
    this.root.updateMatrixWorld(true);
    const p0 = this.plates[0].m;
    if (name === 'plate') return p0.localToWorld(out.set(-0.13, 0, 0.03));
    const L = { front_l: [-0.17, 0.52, 0.24], front_r: [0.17, 0.5, 0.24], kick: [0, 0.2, 0.24], core: [-0.15, 0.52, 0.16] }[name] || [0, 0.45, 0.24];
    return this.torso.localToWorld(out.set(L[0], L[1], L[2]));
  }
  // eventos sem dano da coreografia: prender a borda, tracionar, arrancar e soltar a placa
  finisherEvent(ev, by) {
    if (this.finisherBy !== by && ev !== 'release') return;
    const p = this.plates[0];
    if (ev === 'grip') { this.pullT = 0.35; this.tiltV.x -= 0.6; }
    else if (ev === 'tear') { this.pullT = 0.8; this.events.push({ type: 'plateTear', pos: p.m.getWorldPosition(new V3()) }); }
    else if (ev === 'detach' && !this.plateFree) {
      const hand = by.rig && by.rig.bones.hand_L;
      if (!hand) return;
      hand.attach(p.m); this.plateFree = { m: p.m, held: true, vel: new V3(), spin: new V3(), rest: false };
      this.pullT = 0; this.pull = 0;
      this.events.push({ type: 'plateTear', pos: p.m.getWorldPosition(new V3()), off: true });
    } else if (ev === 'release' && this.plateFree && this.plateFree.held) {
      const f = by.forward ? by.forward(new V3()) : new V3();
      this._dropPlate(f.multiplyScalar(-0.6).add(new V3(0, 0.6, 0)));
    }
  }
  _dropPlate(v) {
    const P = this.plateFree; this.scene.attach(P.m); P.held = false; P.vel.copy(v); P.spin.set(2.4, 0.6, 1.2);
  }
  _restorePlate() {
    const P = this.plateFree; if (!P) return;
    this.torso.attach(P.m); P.m.position.copy(this.plateHome[0].pos); P.m.rotation.copy(this.plateHome[0].rot);
    this.plateFree = null; this.plates[0].ry = 0; this.plates[0].v = 0;
  }
  _finReact(r, hit) {
    this.fdmg += hit.damage;
    if (r === 'socoE' || r === 'socoD') { const p = this.plates[r === 'socoE' ? 0 : 1]; p.v += 6; this.tiltV.x += 1.2; }   // placa abre folga
    else if (r === 'chute') { this.tiltV.x += 3.2; this.sagT = 0.13; this.events.push({ type: 'hydraulic', pos: this.base.clone() }); }  // perde base: coluna cede
    else if (r === 'commit') { this.tiltV.x += 2.4; }
  }
  _sparTick(dt, ctx) {
    const P = ctx && ctx.player;
    this.ramCd = Math.max(0, this.ramCd - dt);
    const live = P && P.alive && !P.dead;
    const dx = live ? P.S.pos.x - this.base.x : 0, dz = live ? P.S.pos.z - this.base.z : 0, dist = Math.hypot(dx, dz);
    // jogador em guarda bem perto, de frente: o alvo ataca para treinar a defesa perfeita
    if (live && P.S.defending && dist < RAM.range - 0.3) this.guardNear += dt; else this.guardNear = 0;
    if (!this.swing && this.ramCd <= 0 && this.guardNear > RAM.guardT) this.replyT = 0;
    if (this.replyT >= 0) { this.replyT -= dt; if (this.replyT < 0) { if (live && dist < RAM.range) { this.swing = { f: 0, hitId: newHitId('ariete') }; this.events.push({ type: 'dummyTele', pos: this.center.clone() }); } this.guardNear = 0; } }
    const w = this.swing;
    // tronco gira para o jogador durante o aviso; trava na extensão
    const want = live ? angleDiff(this.yaw, Math.atan2(dx, dz)) : 0;
    if (!w || w.f < RAM.hit[0] - 6) this.swivel = damp(this.swivel, clamp(want, -1.4, 1.4), w ? 7 : 2, dt);
    else if (!w) this.swivel = damp(this.swivel, 0, 2, dt);
    if (!w) { this.ramExt = damp(this.ramExt, 0, 10, dt); return; }
    w.f += dt * 60;
    const f = w.f;
    this.ramExt = f < RAM.tele ? -0.12 * Math.min(1, f / 14) : f < RAM.hit[1] ? lerp(-0.12, RAM.reach, Math.min(1, (f - RAM.tele) / 4)) : lerp(RAM.reach, 0, Math.min(1, (f - RAM.hit[1]) / (RAM.end - RAM.hit[1])));
    if (w.parried) this.ramExt = Math.min(this.ramExt, 0.5);
    this.root.updateMatrixWorld(true); this._poseRam();
    this.ramTip.getWorldPosition(this.ramPad);
    if (f >= RAM.hit[0] && f <= RAM.hit[1] && !w.parried && ctx.combat) {
      const fwd = _v[3].set(Math.sin(this.yaw + this.swivel), 0, Math.cos(this.yaw + this.swivel));
      ctx.combat.hitCapsule(w.prev || this.ramPad, this.ramPad, 0.24, { damage: RAM.dmg, stab: RAM.stab, kind: 'alvo', parry: 'melee', hitId: w.hitId, dir: fwd.clone(), team: this.team, owner: this });
    }
    w.prev = (w.prev || new V3()).copy(this.ramPad);
    if (f >= RAM.end) { this.swing = null; this.ramCd = RAM.cd; }
  }
  _poseRam() { this.ramRod.position.z = this.ramExt; this.pivot.rotation.y = this.swivel; this.ram.updateMatrixWorld(true); }
  tick(dt, ctx) {
    if (this.alive && this.spar && !this.finisherBy) this._sparTick(dt, ctx);
    else if (this.finisherBy) {   // reservado: o tronco acompanha o atacante e o aríete recolhe
      const P = this.finisherBy; const want = angleDiff(this.yaw, Math.atan2(P.S.pos.x - this.base.x, P.S.pos.z - this.base.z));
      if (this.alive) this.swivel = damp(this.swivel, clamp(want, -1.4, 1.4), 4, dt);
      this.ramExt = damp(this.ramExt, 0, 10, dt);
    }
    // coluna hidráulica cede (mola amortecida) e tração da placa
    this.sagV += (-90 * (this.sag - this.sagT) - 12 * this.sagV) * dt; this.sag = clamp(this.sag + this.sagV * dt, -0.02, 0.18);
    this.pull = damp(this.pull, this.pullT, 6, dt);
    const PF = this.plateFree;
    if (PF && !PF.held && !PF.rest) {   // peça solta: queda balística simples até o piso
      PF.vel.y -= GRAVITY * dt; PF.m.position.addScaledVector(PF.vel, dt);
      PF.m.rotation.x += PF.spin.x * dt; PF.m.rotation.y += PF.spin.y * dt; PF.m.rotation.z += PF.spin.z * dt;
      const gy = this.base.y + 0.03;
      if (PF.m.position.y <= gy) {
        PF.m.position.y = gy;
        if (Math.abs(PF.vel.y) > 1.2) { PF.vel.y *= -0.25; PF.vel.x *= 0.5; PF.vel.z *= 0.5; PF.spin.multiplyScalar(0.4); this.events.push({ type: 'clank', pos: PF.m.position.clone() }); }
        else { PF.rest = true; PF.m.rotation.set(-Math.PI / 2, PF.m.rotation.y, 0); }
      }
    }
    if (this.shutT >= 0) {   // apagamento progressivo: frente -> costas
      const n0 = Math.floor(this.shutT / 0.12); this.shutT += dt; const n1 = Math.floor(this.shutT / 0.12);
      if (n1 > n0 && n1 <= this.circuits.length) this.events.push({ type: 'circuitOff', pos: this.circuits[n1 - 1].getWorldPosition(new V3()) });
    }
    // mola do balanço (crítico-amortecida, mecânica)
    const kS = 60, kD = 7;
    this.tiltV.x += (-kS * this.tilt.x - kD * this.tiltV.x) * dt; this.tiltV.z += (-kS * this.tilt.z - kD * this.tiltV.z) * dt;
    this.tilt.addScaledVector(this.tiltV, dt); this.tilt.x = clamp(this.tilt.x, -0.5, 0.5); this.tilt.z = clamp(this.tilt.z, -0.5, 0.5);
    for (const p of this.plates) { p.v += (-140 * p.ry - 9 * p.v) * dt; p.ry += p.v * dt; }
    this.flash = Math.max(0, this.flash - dt * 6); this.slowT = Math.max(0, this.slowT - dt);
    if (!this.alive) {
      this.downT += dt;
      if (this.downT < 0.6) this.fall = Math.min(1, this.fall + dt * 3.2);
      else if (this.downT > 4.2) {
        this.fall = Math.max(0, this.fall - dt * 0.9);
        if (this.fall <= 0) { this.alive = true; this.hp = this.maxHp; this.shutT = -1; this.sagT = 0; this.finisherBy = null; this._restorePlate(); this.events.push({ type: 'dummyReset', pos: this.center.clone() }); }
      }
      if (this.downT > 4.2 && this.downT - dt <= 4.2) this.events.push({ type: 'hydraulic', pos: this.base.clone() });
    }
  }
  render() {
    const f = this.fall; const fe = f * f * (3 - 2 * f);
    this.rod.position.y = 0.7 - fe * 0.32 - this.sag;
    this.pivot.position.y = 1.18 - fe * 0.32 - this.sag;
    const fd = this.fallDir || 0;
    this.pivot.rotation.set(this.tilt.x - Math.cos(fd) * fe * 1.25, this.swivel, this.tilt.z + Math.sin(fd) * fe * 1.25, 'YXZ');
    this.ramRod.position.z = this.ramExt;
    for (const p of this.plates) if (!(this.plateFree && p === this.plates[0])) p.m.rotation.x = p.ry * 0.25;
    if (!this.plateFree) { const p0 = this.plates[0].m, h = this.plateHome[0].pos; p0.rotation.y = this.pull * 0.55; p0.position.set(h.x - this.pull * 0.03, h.y, h.z + this.pull * 0.07); }   // tração: dobradiça na borda interna
    for (let i = 0; i < this.circuits.length; i++) {
      const c = this.circuits[i].material, off = this.shutT >= 0 && this.shutT > (i + 1) * 0.12;
      const flick = this.shutT >= 0 && !off && this.shutT > i * 0.12 ? (Math.sin(this.shutT * 90 + i) > 0 ? 1 : 0.15) : 1;
      c.emissiveIntensity = off ? 0 : (this.alive || this.shutT >= 0 ? 1.6 : 0.3) * flick;
    }
    const tele = this.swing && this.swing.f < RAM.hit[0];
    const shut = this.shutT >= 0 ? clamp(1 - this.shutT / 0.75, 0, 1) * (Math.sin(this.shutT * 70) > -0.3 ? 1 : 0.2) : 0;
    this.sensor.material.emissiveIntensity = this.alive ? 3 + this.flash * 6 + (this.slowT > 0 ? 1.5 : 0) + (tele ? 2 + Math.sin(this.swing.f * 0.9) * 1.5 : 0) : this.shutT >= 0 ? 0.2 + shut * 3 : 0.2;
    this.sensor.material.emissive.setHex(tele ? 0xffb020 : this.slowT > 0 ? 0x40c8ff : 0xff3020);
    this._pose();
  }
  dispose() { if (this.plateFree) this.scene.remove(this.plateFree.m); this.scene.remove(this.root); this.world.colliders.splice(this.world.colliders.indexOf(this.col), 1); }
}

// ======================= DRONE SENTINELA =======================
const DRONE = { hp: 220, speed: 6.5, accel: 9, hover: 3.6, orbitMin: 9, orbitMax: 17, fireEvery: [2.6, 4.2], tele: 0.75, climb: 9, projSpeed: 26, dmg: 34, stab: 14, sight: 46 };

export class SentinelDrone {
  constructor(scene, world, pos, opts = {}) {
    this.uid = uid('drone'); this.team = 'enemy'; this.alive = true; this.light = true; this.isDrone = true;
    this.scene = scene; this.world = world;
    this.maxHp = opts.hp || DRONE.hp; this.hp = this.maxHp; this.radius = 0.7; this.barOffset = 0.75;
    this.home = pos.clone(); this.minY = opts.minY ?? -Infinity;   // piso de altitude (drones das zonas: acima do tabuleiro, não do vão)
    this.pos = pos.clone(); this.prev = pos.clone(); this.vel = new V3();
    this.yaw = 0; this.prevYaw = 0; this.bank = new V3(); this.feet = new V3(); this.center = this.pos; this.lockPoint = new V3();
    this.events = []; this.state = 'patrol'; this.t = 0; this.r = rng((Math.random() * 1e6) | 0);
    this.fireT = 2 + this.r() * 2; this.tele = 0; this.orbitDir = this.r() < 0.5 ? -1 : 1; this.orbitR = lerp(DRONE.orbitMin, DRONE.orbitMax, this.r());
    this.slow = 0; this.slowT = 0; this.flash = 0; this.stun = 0; this.spin = 0;
    this.deadT = 0; this.debris = null;
    this.hurt = [{ c: new V3(), r: 0.62, part: 'torso', mul: 1 }, { c: new V3(), r: 0.2, part: 'sensor', mul: 1.5 }];
    this._build();
  }
  _build() {
    const M = mats();
    const root = this.root = new THREE.Group();
    const body = this.body = new THREE.Group(); root.add(body);
    this.parts = [];
    const add = (g, m, parent = body) => { const o = mesh(g, m); parent.add(o); this.parts.push(o); return o; };
    // casco central em camadas
    add(xf(trap(0.56, 0.74, 0.26, 0.74, 0.03), [0, 0.02, 0]), M.hull);
    add(xf(cbox(0.5, 0.12, 0.6, 0.02), [0, 0.2, -0.02]), M.hullAcc);
    add(xf(cbox(0.36, 0.08, 0.3, 0.015), [0, 0.29, -0.1]), M.dark);
    for (const s of [-1, 1]) add(xf(cbox(0.06, 0.16, 0.5, 0.01), [s * 0.36, 0.02, 0]), M.dark);
    // sensor frontal (olho) com aro
    add(xf(disc(0.17, 0.08, 0.01, 20, 'z'), [0, 0.04, 0.38]), M.dark);
    this.eye = mesh(xf(disc(0.12, 0.05, 0.008, 20, 'z'), [0, 0.04, 0.42]), sensorMat(0xff2a1a)); body.add(this.eye); this.parts.push(this.eye);
    // canhão inferior em suporte articulado
    const gun = this.gun = new THREE.Group(); gun.position.set(0, -0.16, 0.12); body.add(gun);
    add(xf(cbox(0.16, 0.12, 0.2, 0.01), [0, 0, 0]), M.dark, gun);
    add(xf(lathe([[0, 0], [0.035, 0], [0.035, 0.42], [0.045, 0.44], [0.045, 0.5], [0, 0.5]], 10, 'z'), [0, -0.01, 0.06]), M.steel, gun);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, -0.01, 0.58); gun.add(this.muzzle);
    // quatro braços com motores e rotores independentes
    this.rotors = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, x = Math.sin(a), z = Math.cos(a);
      const arm = new THREE.Group(); arm.position.set(x * 0.3, 0.06, z * 0.3); arm.rotation.y = a; body.add(arm);
      add(xf(cbox(0.1, 0.07, 0.5, 0.01), [0, 0, 0.25]), M.hull, arm);
      add(xf(lathe([[0, 0], [0.09, 0], [0.09, 0.14], [0.07, 0.16], [0, 0.16]], 12), [0, -0.05, 0.52]), M.dark, arm);
      add(xf(disc(0.32, 0.02, 0.004, 28, 'y'), [0, 0.14, 0.52]), new THREE.MeshStandardMaterial({ color: 0x8a9099, metalness: 0.6, roughness: 0.35, transparent: true, opacity: 0.18, depthWrite: false }), arm).castShadow = false;
      const rotor = new THREE.Group(); rotor.position.set(0, 0.13, 0.52); arm.add(rotor);
      for (let b = 0; b < 3; b++) add(xf(cbox(0.56, 0.012, 0.06, 0.004), [0, 0, 0], [0.12, b * Math.PI * 2 / 3, 0]), M.dark, rotor);
      add(xf(lathe([[0, 0], [0.03, 0], [0.03, 0.03], [0, 0.04]], 8), [0, 0, 0]), M.chrome, rotor);
      this.rotors.push({ rotor, arm });
    }
    // luzes de navegação
    this.nav = [];
    for (const [x, c] of [[-0.42, 0xff2020], [0.42, 0x20ff60]]) { const l = mesh(xf(disc(0.03, 0.03, 0.005, 8, 'x'), [x, 0.02, -0.2]), sensorMat(c), false); body.add(l); this.nav.push(l); }
    root.position.copy(this.pos);
    this.scene.add(root);
  }
  receiveHit(hit) {
    if (!this.alive) return null;
    const weak = hit.part === 'sensor' ? 1.5 : 1;
    const dmg = hit.damage * weak;
    this.hp = Math.max(0, this.hp - dmg); this.flash = 1;
    const d = _v[0].copy(hit.dir || _v[1].set(0, 0, -1)).normalize();
    this.vel.addScaledVector(d, clamp((hit.stab || 10) * 0.12, 1, 9));
    this.spin += (Math.random() - 0.5) * (hit.stab || 10) * 0.08;
    this.stun = Math.max(this.stun, clamp((hit.stab || 0) / 60, 0, 1.2));
    if (this.tele > 0 && (hit.stab || 0) > 20) { this.tele = 0; this.fireT = 1.2; }  // golpe forte cancela o disparo
    this.state = 'engage';
    if (this.hp <= 0) this._down(d);
    return { damage: dmg, weak, blocked: false };
  }
  _down(d) {
    this.alive = false; this.deadT = 0; this.tele = 0;
    this.vel.addScaledVector(d, 3); this.vel.y = Math.max(this.vel.y, 1.5);
    this.spin += (Math.random() < 0.5 ? -1 : 1) * 6;
    this.events.push({ type: 'droneDown', pos: this.pos.clone() });
  }
  applySlow(k, t) { this.slow = Math.max(this.slow, k); this.slowT = Math.max(this.slowT, t); }
  nudge(v, dt) { this.vel.addScaledVector(v, dt * 4); }
  _groundY(p) {
    const h = this.world.raycast(_v[6].set(p.x, p.y + 0.5, p.z), _v[7].set(0, -1, 0), 40, { ignore: (c) => c.tag === 'actor' || !!c.body });
    return h ? p.y + 0.5 - h.dist : -10;
  }
  tick(dt, ctx) {
    this.t += dt; this.prev.copy(this.pos); this.prevYaw = this.yaw;
    this.flash = Math.max(0, this.flash - dt * 6);
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    if (!this.alive) return this._deadTick(dt, ctx);
    const P = ctx.player, sm = 1 - this.slow;
    this.stun = Math.max(0, this.stun - dt);
    const target = P && P.alive ? P.center : null;
    const toP = target ? _v[0].subVectors(target, this.pos) : null;
    const dist = toP ? toP.length() : Infinity;
    // percepção: distância + linha de visão
    let sees = false;
    if (target && dist < DRONE.sight) {
      const dir = _v[1].copy(toP).divideScalar(dist);
      sees = !this.world.raycast(this.pos, dir, dist - 0.8, { bodies: false, ignore: (c) => c.tag === 'actor' || c.tag === 'boss' || c.tag === 'dummy' || c.tag === 'guard' });
    }
    if (sees && this.state === 'patrol') { this.state = 'engage'; this.events.push({ type: 'droneAlert', pos: this.pos.clone() }); }
    if (this.state === 'engage' && (!target || dist > DRONE.sight * 1.2)) this.state = 'patrol';
    // destino: patrulha em torno do ponto inicial / órbita ao redor do jogador
    const want = _v[2];
    if (this.state === 'engage' && target) {
      const ang = Math.atan2(this.pos.x - target.x, this.pos.z - target.z) + this.orbitDir * 0.45;
      want.set(target.x + Math.sin(ang) * this.orbitR, 0, target.z + Math.cos(ang) * this.orbitR);
      if (this.r() < dt * 0.15) this.orbitDir *= -1;
      if (this.r() < dt * 0.1) this.orbitR = lerp(DRONE.orbitMin, DRONE.orbitMax, this.r());
    } else {
      const a = this.t * 0.25 + this.uid.length; want.set(this.home.x + Math.sin(a) * 4, 0, this.home.z + Math.cos(a * 0.8) * 4);
    }
    const gy = this._groundY(want.y === 0 ? want.setY(this.pos.y) : want);
    // altura: pairar sobre o chão; em combate, nunca abaixo da altura do jogador + pairar (sobre vãos e pontes
    // o chão de baixo é o fundo do cânion, e o drone afundaria sob o tabuleiro sem linha de visão)
    want.y = Math.max(gy, this._groundY(this.pos)) + DRONE.hover;
    if (this.state === 'engage' && target) want.y = Math.max(want.y, target.y - 1.2 + DRONE.hover);
    want.y = Math.max(want.y, this.minY) + Math.sin(this.t * 1.3) * 0.25;
    // evita paredes: sonda na direção do movimento
    const steer = _v[3].subVectors(want, this.pos); const sl = steer.length();
    if (sl > 0.01) steer.divideScalar(sl);
    const wall = this.world.raycast(this.pos, steer, 2.4, { bodies: false, radius: 0.5, ignore: (c) => c.tag === 'actor' || c.tag === 'dummy' });
    if (wall) { steer.addScaledVector(wall.normal, 1.4); steer.y += 0.6; steer.normalize(); }
    const desired = _v[4].copy(steer).multiplyScalar(Math.min(DRONE.speed * sm, sl * 1.6));
    if (this.pos.y < this.minY - 1) desired.y = Math.max(desired.y, DRONE.climb * sm);   // abaixo do piso de altitude (emboscada): sobe rápido
    const acc = DRONE.accel * (this.stun > 0 ? 0.25 : 1);
    this.vel.x = damp(this.vel.x, desired.x, acc * 0.35, dt); this.vel.y = damp(this.vel.y, desired.y, acc * 0.35, dt); this.vel.z = damp(this.vel.z, desired.z, acc * 0.35, dt);
    this.pos.addScaledVector(this.vel, dt);
    // não atravessa cenário
    const pr = this.world.pushOutSphere(this.pos, 0.55, { ignore: (c) => c.tag === 'actor' });
    for (const c of pr.contacts) { const vn = this.vel.dot(c.normal); if (vn < 0) this.vel.addScaledVector(c.normal, -vn * 1.4); }
    // orientação: olha para o jogador quando engajado
    const fy = this.state === 'engage' && target ? Math.atan2(toP.x, toP.z) : Math.atan2(this.vel.x, this.vel.z || 1e-4);
    this.yaw += angleDiff(this.yaw, fy) * Math.min(1, dt * 4 * sm);
    this.spin *= Math.exp(-3 * dt); this.yaw += this.spin * dt;
    // disparo: sinalização (olho acende, carga sonora) -> projétil lento com antecipação leve
    if (this.state === 'engage' && sees && this.stun <= 0) {
      if (this.tele > 0) {
        this.tele -= dt * sm;
        if (this.tele <= 0) this._fire(ctx, P);
      } else {
        this.fireT -= dt * sm;
        if (this.fireT <= 0 && dist < DRONE.sight * 0.85) { this.tele = DRONE.tele; this.events.push({ type: 'droneTelegraph', pos: this.pos.clone(), dur: DRONE.tele }); }
      }
    } else if (this.tele > 0 && !sees) { this.tele = 0; this.fireT = 0.8; }
    this._hurt();
  }
  _fire(ctx, P) {
    this.fireT = lerp(DRONE.fireEvery[0], DRONE.fireEvery[1], this.r());
    this.root.updateMatrixWorld(true);
    const m = this.muzzle.getWorldPosition(_v[5]).clone();
    const tgt = P.center.clone();
    const tt = m.distanceTo(tgt) / DRONE.projSpeed;
    tgt.addScaledVector(P.S.vel, tt * 0.55);     // antecipação parcial: correr de lado ainda esquiva
    const dir = tgt.sub(m).normalize();
    ctx.combat.fire({ pos: m, dir, speed: DRONE.projSpeed, range: 60, damage: DRONE.dmg, stab: DRONE.stab, team: this.team, owner: this, kind: 'drone', radius: 0.12, color: 0xff3a20, hitId: newHitId('dr') });
    this.vel.addScaledVector(dir, -1.2);
    this.events.push({ type: 'droneFire', pos: m.clone(), dir: dir.clone() });
  }
  _hurt() {
    this.hurt[0].c.copy(this.pos);
    this.hurt[1].c.set(this.pos.x + Math.sin(this.yaw) * 0.4, this.pos.y + 0.04, this.pos.z + Math.cos(this.yaw) * 0.4);
    this.lockPoint.copy(this.pos);
    const gy = this._groundY(this.pos); this.feet.set(this.pos.x, gy, this.pos.z);
  }
  _deadTick(dt, ctx) {
    this.deadT += dt;
    if (!this.debris) {
      // queda girando até tocar o chão
      this.vel.y -= GRAVITY * 0.8 * dt; this.pos.addScaledVector(this.vel, dt); this.yaw += this.spin * dt;
      const gy = this._groundY(this.pos);
      const pr = this.world.pushOutSphere(this.pos, 0.45, { ignore: (c) => c.tag === 'actor' });
      if (this.pos.y - 0.35 <= gy || pr.ground || this.deadT > 4) { this.pos.y = Math.max(this.pos.y, gy + 0.35); this._breakApart(); this.events.push({ type: 'droneCrash', pos: this.pos.clone() }); }
      return;
    }
    // peças soltas: balística simples com quique no chão
    for (const d of this.debris) {
      if (d.rest) continue;
      d.v.y -= GRAVITY * dt; d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
      const gy = d.gy;
      if (d.m.position.y < gy + 0.04) { d.m.position.y = gy + 0.04; d.v.y *= -0.3; d.v.x *= 0.6; d.v.z *= 0.6; d.w.multiplyScalar(0.5); if (Math.abs(d.v.y) < 0.6) { d.v.set(0, 0, 0); d.rest = true; } }
    }
    if (this.deadT > 9) { for (const d of this.debris) d.m.material.transparent = true; }
    if (this.deadT > 9) for (const d of this.debris) d.m.material.opacity = Math.max(0, 1 - (this.deadT - 9) / 1.2);
    if (this.deadT > 10.5) this.remove = true;
  }
  // desmontagem: cada peça vira um destroço independente (mesmas malhas, sem trocar por outra arte)
  _breakApart() {
    this.root.updateMatrixWorld(true);
    this.debris = [];
    const gy = this._groundY(this.pos);
    for (const p of this.parts) {
      if (!p.isMesh) continue;
      const wp = p.getWorldPosition(new V3()), wq = p.getWorldQuaternion(new Q());
      p.removeFromParent(); this.scene.add(p);
      p.position.copy(wp); p.quaternion.copy(wq);
      p.material = p.material.clone();
      const out = wp.clone().sub(this.pos); out.y = Math.abs(out.y) + 0.5; out.normalize();
      this.debris.push({ m: p, v: out.multiplyScalar(2 + this.r() * 5), w: new V3((this.r() - 0.5) * 14, (this.r() - 0.5) * 14, (this.r() - 0.5) * 14), gy, rest: false });
    }
    this.root.visible = false;
  }
  render(alpha, dt) {
    if (this.debris) return;
    const p = this.root.position.lerpVectors(this.prev, this.pos, alpha);
    const yaw = this.prevYaw + angleDiff(this.prevYaw, this.yaw) * alpha;
    // inclinação física: acelera inclinando o corpo na direção do movimento
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const fwdV = this.vel.x * s + this.vel.z * c, sideV = this.vel.x * c - this.vel.z * s;
    this.bank.x = damp(this.bank.x, clamp(fwdV * 0.06, -0.35, 0.35), 6, dt);
    this.bank.z = damp(this.bank.z, clamp(-sideV * 0.06, -0.35, 0.35), 6, dt);
    this.root.rotation.set(0, yaw, 0);
    this.body.rotation.set(this.bank.x, 0, this.bank.z + (this.alive ? 0 : this.deadT * this.spin * 0.3));
    const rs = this.alive ? 48 : Math.max(0, 48 - this.deadT * 60);
    for (const [i, r] of this.rotors.entries()) r.rotor.rotation.y += (i % 2 ? -1 : 1) * rs * dt;
    // canhão aponta para o alvo no eixo vertical
    const charging = this.tele > 0 ? 1 - this.tele / DRONE.tele : 0;
    this.eye.material.emissiveIntensity = this.alive ? 2.5 + charging * 9 + this.flash * 5 : 0.1;
    this.eye.material.emissive.setHex(this.slowT > 0 ? 0x50d0ff : 0xff2a1a);
    for (const n of this.nav) n.material.emissiveIntensity = (Math.sin(this.t * 6) > 0.3 ? 4 : 0.4) * (this.alive ? 1 : 0);
    this.gun.rotation.x = damp(this.gun.rotation.x, this.aimPitch || 0, 8, dt);
    void p;
  }
  aimAt(target) { if (!target) return; const d = _v[0].subVectors(target, this.pos); this.aimPitch = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.9, 0.5); }
  dispose() {
    this.scene.remove(this.root);
    if (this.debris) for (const d of this.debris) this.scene.remove(d.m);
  }
}
