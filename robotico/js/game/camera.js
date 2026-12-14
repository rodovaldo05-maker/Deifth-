// Câmera em terceira pessoa (guia 12): amortecimento, colisão com o cenário (não atravessa paredes nem oculta
// o jogador), enquadramento do boss, ajuste de distância ao mirar e tremor configurável (pode ser reduzido).
import * as THREE from 'three';
import { V3, clamp, lerp, damp, angleDiff, noise1, smooth } from '../core/math.js';

const _v = Array.from({ length: 10 }, () => new V3());

export class ThirdPersonCamera {
  constructor(cam, world, settings) {
    this.cam = cam; this.world = world; this.settings = settings;
    this.yaw = Math.PI; this.pitch = -0.12;       // yaw: direção para onde a câmera olha
    this.dist = 4.6; this.curDist = 4.6; this.shoulder = 0.62;
    this.pivot = new V3(); this.pos = new V3(); this.look = new V3();
    this.trauma = 0; this.t = 0; this.fovKick = 0; this.aimK = 0; this.bossK = 0;
    this.side = 1; this.mode = 0;   // 0 normal, 1 aproximada
    this.aimPoint = new V3();
    this.initialized = false;
  }
  addTrauma(k) { this.trauma = Math.min(1, this.trauma + k); }
  // entrada: arrasto (rad) já escalonado pela sensibilidade
  rotate(dx, dy) {
    if (Math.abs(dx) + Math.abs(dy) > 1e-5) this.idleT = 0;
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy * (this.settings.invertY ? -1 : 1), -1.05, 0.75);
  }
  forward(out = new V3()) { return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); }
  update(dt, actor, ctx = {}) {
    this.t += dt;
    const S = actor.S, s = this.settings;
    const aiming = S.aiming && !S.defending;
    this.aimK = damp(this.aimK, aiming ? 1 : 0, 9, dt);
    // travamento: câmera acompanha suavemente a direção do alvo
    const lock = actor.lock && actor.lockAcq > 0.5 ? actor.lock : null;
    if (lock) {
      const lp = lock.lockPoint || lock.center;
      const dx = lp.x - S.pos.x, dz = lp.z - S.pos.z;
      const ty = Math.atan2(dx, dz);
      this.yaw += angleDiff(this.yaw, ty) * Math.min(1, dt * 3.2);
      const dh = Math.hypot(dx, dz);
      const tp = clamp(Math.atan2(lp.y - (S.pos.y + 2.2), dh) * 0.6 - 0.12, -0.6, 0.4);
      this.pitch = damp(this.pitch, tp, 2.5, dt);
    }
    // finalização (cap. 21): diagonal, aproximação curta no último contato e recuo para mostrar os dois corpos.
    // Sem `cineCam` só enquadra os dois, sem aproximar. Colisão e tremor continuam valendo.
    const fa = actor.act && actor.act.kind === 'finisher' && actor.act.target ? actor.act : null;
    this.finK = damp(this.finK || 0, fa ? 1 : 0, fa ? 2.6 : 1.8, dt);
    if (fa) {
      const f = fa.frame, big = (fa.target.radius || 0.5) > 2;
      const fname = fa.F && fa.F.face ? fa.F.face(f) : null;
      const tc = fname && fa.target.finisherFace ? fa.target.finisherFace(fname, this._fc || (this._fc = new V3())) : fa.target.center;
      const ty = Math.atan2(tc.x - S.pos.x, tc.z - S.pos.z);
      // lado da diagonal: a câmera fica do lado oposto ao corpo do alvo (decidido ao iniciar e a cada novo ponto de foco)
      const ang = big ? 0.8 : 1.1;
      if (this.finAct !== fa || this.finFace !== fname) {
        this.finAct = fa; this.finFace = fname; const bc = fa.target.center; let bs = -1;
        for (const sg of [1, -1]) { const y = ty + ang * sg, cx = S.pos.x - Math.sin(y) * 4, cz = S.pos.z - Math.cos(y) * 4, sc = Math.hypot(cx - bc.x, cz - bc.z); if (sc > bs) { bs = sc; this.finSide = sg; } }
      }
      this.finYaw = ty;
      this.yaw += angleDiff(this.yaw, ty + ang * this.finSide) * Math.min(1, dt * 2.2);
      this.pitch = damp(this.pitch, -0.2, 2, dt);
      const cine = s.cineCam !== false;
      const C = fa.F && fa.F.cam || { close: [172, 200], after: 200 }, near = f > C.close[0] && f < C.close[1];
      const z = (!cine ? 1.05 : near ? 0.7 : f >= C.after ? 1.2 : 0.92);
      this.finZ = damp(this.finZ || 1, z, near ? 4 : 1.6, dt);
      if (!this.finMid) this.finMid = new V3();
      this.finMid.copy(tc).add(S.pos).multiplyScalar(0.5); this.finBig = big;
      this.idleT = 0;
    } else this.finZ = damp(this.finZ || 1, 1, 1.6, dt);
    // acompanhamento automático suave: sem entrada de câmera, alinha atrás do movimento (não gira ao correr de frente)
    this.idleT = (this.idleT || 0) + dt;
    if (!lock && s.camFollow !== false && this.idleT > 0.9 && !S.aiming && (S.mode === 'ground' || S.mode === 'air')) {
      const sp = Math.hypot(S.vel.x, S.vel.z);
      if (sp > 1.5) { const vy = Math.atan2(S.vel.x, S.vel.z); const d = angleDiff(this.yaw, vy); if (Math.abs(d) < 2.3) this.yaw += d * Math.min(1, dt * 0.8 * Math.min(1, sp / 6)); }
    }
    // enquadramento do boss: afasta e eleva quando o boss está próximo
    const boss = ctx.boss && ctx.boss.alive ? ctx.boss : null;
    let bk = 0;
    if (boss) { const d = boss.center.distanceTo(S.pos); bk = clamp(1 - (d - 8) / 34, 0, 1); }
    this.bossK = damp(this.bossK, bk, 1.5, dt);
    const camDist = (s.camDistance || 1) * (this.mode ? 0.75 : 1);
    const want = lerp(lerp(4.6, 2.7, this.aimK), 7.6, this.bossK * (1 - this.aimK * 0.7)) * camDist * this.finZ;
    const height = lerp(lerp(2.05, 2.0, this.aimK), 2.6, this.bossK * 0.6);
    const sh = lerp(this.shoulder, 0.78, this.aimK) * this.side * (1 - this.finK * 0.7);
    // pivô amortecido (segue o robô sem tremer com os passos)
    const yawC = Math.cos(this.yaw), yawS = Math.sin(this.yaw);
    const right = _v[0].set(-yawC, 0, yawS);
    const target = _v[1].set(S.pos.x, S.pos.y + height, S.pos.z);
    if (S.mode === 'ragdoll' || S.mode === 'recover') target.copy(actor.center).add(_v[2].set(0, 0.6, 0));
    if (this.finK > 0.01 && this.finMid) { target.x = lerp(target.x, this.finMid.x, this.finK * 0.5); target.z = lerp(target.z, this.finMid.z, this.finK * 0.5); target.y -= this.finK * 0.25; }
    if (!this.initialized) { this.pivot.copy(target); this.initialized = true; }
    this.pivot.x = damp(this.pivot.x, target.x, 14, dt); this.pivot.z = damp(this.pivot.z, target.z, 14, dt);
    this.pivot.y = damp(this.pivot.y, target.y, 7, dt);
    const fwd = this.forward(_v[3]);
    const pivotS = _v[4].copy(this.pivot).addScaledVector(right, sh);
    // colisão: esfera do pivô até a posição desejada; aproxima rápido, afasta devagar
    let d = want;
    const back = _v[5].copy(fwd).negate();
    const hit = this.world.sphereCast(this.pivot, _v[6].copy(pivotS).sub(this.pivot).normalize(), 0.22, sh > 0 ? Math.abs(sh) : 0.01, { ignore: (c) => c.tag === 'actor' || !!c.body });
    if (hit) pivotS.copy(this.pivot).addScaledVector(_v[6], Math.max(0, hit.dist - 0.05));
    const finB = this.finK > 0.3;   // na finalização a câmera não entra no corpo do alvo
    const ign = (c) => c.tag === 'actor' || !!c.body || (c.tag === 'boss' && !finB);
    const h2 = this.world.sphereCast(pivotS, back, 0.28, want, { ignore: ign });
    if (h2) d = Math.max(0.6, h2.dist - 0.1);
    // encurralada (degraus/parede logo atrás): sobe como grua em vez de entrar no robô
    let lift = 0;
    if (d < 1.9) {
      const up = _v[8].copy(pivotS); up.y += 1.4;
      const hu = this.world.sphereCast(pivotS, _v[9].set(0, 1, 0), 0.28, 1.4, { ignore: ign });
      if (!hu) {
        const h3 = this.world.sphereCast(up, back, 0.28, want, { ignore: ign });
        const d3 = h3 ? Math.max(0.6, h3.dist - 0.1) : want;
        if (d3 > d + 0.6) { lift = 1.4; d = d3; }
      }
    }
    this.liftY = damp(this.liftY || 0, lift, lift > (this.liftY || 0) ? 6 : 2, dt);
    pivotS.y += this.liftY;
    this.curDist = d < this.curDist ? d : damp(this.curDist, d, 3, dt);
    this.pos.copy(pivotS).addScaledVector(back, this.curDist);
    // não fica abaixo do chão
    const g = this.world.raycast(_v[7].set(this.pos.x, this.pos.y + 2, this.pos.z), _v[6].set(0, -1, 0), 4, { ignore: (c) => c.tag === 'actor' || !!c.body });
    if (g && this.pos.y < g.point.y + 0.35) this.pos.y = g.point.y + 0.35;
    // tremor (trauma²), reduzível nas configurações
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    const sk = this.trauma * this.trauma * (s.shake ?? 0.7);
    const t = this.t * 22;
    const sx = noise1(t) * sk * 0.35, sy = noise1(t + 50) * sk * 0.3, sr = noise1(t + 99) * sk * 0.04;
    this.cam.position.copy(this.pos).addScaledVector(right, sx).add(_v[2].set(0, sy, 0));
    this.look.copy(this.pos).addScaledVector(fwd, 10); this.look.y -= (this.liftY || 0) * 2.2;   // grua: inclina para manter o robô no quadro
    this.cam.lookAt(this.look);
    this.cam.rotateZ(sr);
    // FOV: mira estreita, dash amplia (sensação de velocidade)
    this.fovKick = damp(this.fovKick, S.mode === 'dash' ? 7 : 0, 8, dt);
    const fov = (s.fov || 62) - this.aimK * 12 + this.fovKick + this.bossK * 4;
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    // ponto de mira: raio pelo centro da tela, a partir da profundidade do robô
    const start = _v[2].copy(this.pos).addScaledVector(fwd, this.curDist + 0.3);
    const ah = this.world.raycast(start, fwd, 120, { ignore: (c) => c.tag === 'actor' || c.tag === 'boss' || c.tag === 'guard' });
    let best = ah ? ah.dist : 120;
    if (ctx.combat) for (const e of ctx.combat.enemiesOf(actor.team)) for (const h of e.hurt) {
      const oc = _v[6].subVectors(start, h.c); const b = oc.dot(fwd); const c = oc.lengthSq() - h.r * h.r; const disc = b * b - c;
      if (disc > 0) { const tt = -b - Math.sqrt(disc); if (tt > 0 && tt < best) best = tt; }
    }
    this.aimPoint.copy(start).addScaledVector(fwd, best);
  }
}
