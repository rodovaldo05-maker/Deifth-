// OVERDRIVE — Rally Chaos ONLINE: anfitrião autoritativo sobre o canal P2P do Amistoso (js/net/p2p.js).
// - O anfitrião roda a partida inteira (IA, armas, projéteis, dano, pontuação, eventos, chefe, reaparecimento).
// - Cada convidado simula SÓ o próprio carro (direção sem atraso) e envia ~20×/s: pose, gatilhos, mira, recarga,
//   pontos medidos localmente (drift/proximidade/salto, com teto no anfitrião) e batidas em rocha.
// - O anfitrião envia ~15×/s um retrato da partida: pose/vida/estado de todos os carros, placar, detalhes de cada
//   jogador (zonas, armas, combo), projéteis, minas, suprimentos, evento, feed e efeitos (disparos, impactos, explosões),
//   mais eventos pessoais (dano recebido com direção, acerto confirmado, reaparecimento…).
// Mensagens: cstart {roster, opts} · cs (retrato) · ctp {pid,x,z,h} (reaparecimento) · cst (estado do convidado).
import * as THREE from 'three';
import { WEAPONS } from './weapons.js';

const R2 = (x) => Math.round(x * 100) / 100, R1 = (x) => Math.round(x * 10) / 10;
const ZK = ['front', 'rear', 'left', 'right', 'wheels', 'engine'];
const FX_TYPES = new Set(['shot', 'impact', 'empPulse', 'destroyed', 'eventWarn', 'eventStart', 'eventEnd', 'eventDone', 'bossPhase', 'bossWarn', 'matchOver']);
const PTS_OK = { drift: 60, prox: 150, jump: 200 };     // teto por item recebido
const PTS_RATE = 700;                                   // teto de pontos por segundo vindos do convidado (antes do combo)

export class ChaosHostNet {
  constructor(S, net) {
    this.S = S; this.net = net; this.acc = 0; this.fx = []; this.trc = []; this.pe = {};
    S.netHost = this;
    this.off = net.on((m, from) => this.onMsg(m, from));
  }
  dispose() { this.off?.(); this.off = null; }
  car(pid) { return this.S.cars.find((c) => c.remote && c.remote.pid === pid); }
  onMsg(m, from) {
    const S = this.S, n0 = S.frameEvents.length;
    try { this.handle(m, from); } finally { if (S.frameEvents.length > n0) S.netInbox.push(...S.frameEvents.splice(n0)); }
  }
  handle(m, from) {
    const S = this.S;
    if (m.t === '_close' || m.t === 'bye') { const c = this.car(m.pid || from); if (c) this.toAI(c); return; }
    if (m.t !== 'cst') return;
    const c = this.car(from); if (!c) return;
    S.applyRemoteState(c, m.p, m.q, m.v, m);
    c.remote.fire = m.f || [0, 0];
    c.aimYawIn = typeof m.ay === 'number' ? m.ay : null;
    const T = m.tg != null ? S.cars[m.tg] : null; c.lockTarget = T && T !== c && T.alive && !S.allies(T, c) ? T : null;
    if (m.rl && m.rl !== c.remote.rl) { c.remote.rl = m.rl; for (const w of c.weapons) w.reload(); }
    // pontos medidos no aparelho do convidado: só categorias de condução, com teto por item e por segundo
    if (S.state === 'running' && c.alive && Array.isArray(m.pts)) {
      const now = S.time; c.remote.budget = Math.min(PTS_RATE, (c.remote.budget ?? PTS_RATE) + (now - (c.remote.bt ?? now)) * PTS_RATE); c.remote.bt = now;
      for (const [cat, n] of m.pts) { const cap = PTS_OK[cat]; if (!cap) continue; const v = Math.min(cap, +n || 0); if (v <= 0 || v > c.remote.budget) continue; c.remote.budget -= v; S.score.add(c, cat, v, now); }
    }
    // batidas em rocha/limite medidas no aparelho do convidado: mesmo dano leve do modo offline
    if (S.state === 'running' && c.alive && Array.isArray(m.wh)) for (const [imp, fx, fz] of m.wh.slice(0, 4)) if (imp > 2500) { S.hurt(null, c, Math.min(80, (imp - 2500) / 220), 'rock', fx, fz); c.lastImpact = S.time; }
  }
  // convidado saiu: o carro continua como IA (a partida não perde o veículo)
  toAI(c) {
    if (!c.remote) return;
    const S = this.S, name = c.name;
    c.remote = null; c.human = false; c.name = (name + ' (IA)').slice(0, 18);
    import('./ai.js').then(({ ChaosAI }) => { if (!c.ai) c.ai = new ChaosAI(c, S, S.difficulty, S.rnd); });
    c.v.assists = { abs: true, tcs: true, autoGear: true, steerAssist: 1, driftAssist: 1, stability: 1 };
    S.score.feed.unshift({ t: S.time, text: `${name} saiu · IA assumiu o carro`, me: false });
  }
  tracer(a, dx, dy, dz, w) { if (this.trc.length < 80) this.trc.push([R2(a.x), R2(a.y), R2(a.z), R2(a.x + dx), R2(a.y + dy), R2(a.z + dz), w]); }
  teleport(c) { this.net.send({ t: 'ctp', pid: c.remote.pid, x: R2(c.v.pos.x), z: R2(c.v.pos.z), h: R2(Math.atan2(c.v.fwd.x, c.v.fwd.z)) }); }
  // chamado a cada quadro depois do update da sessão
  frame(dt) {
    const S = this.S;
    for (const e of S.frameEvents) if (FX_TYPES.has(e.t) && this.fx.length < 120) this.fx.push(compactFx(e));
    this.acc += dt;
    if (this.acc < 1 / 15) return;
    this.acc = 0;
    this.net.send(this.snapshot());
    this.fx.length = 0; this.trc.length = 0; this.pe = {};
  }
  snapshot() {
    const S = this.S, F = (c) => (c.alive ? 1 : 0) | (c.protectT > 0 ? 2 : 0) | (c.empT > 0 ? 4 : 0) | (c.repairT > 0 ? 8 : 0);
    const cars = S.cars.map((c) => { const v = c.v; return [R2(v.pos.x), R2(v.pos.y), R2(v.pos.z), R2(v.q.x * 1000) / 1000, R2(v.q.y * 1000) / 1000, R2(v.q.z * 1000) / 1000, R2(v.q.w * 1000) / 1000, R1(v.vel.x), R1(v.vel.y), R1(v.vel.z), Math.round(c.hp), F(c), c.sc.total, c.sc.kills, c.sc.deaths, Math.round(v.engine.rpm), v.gear]; });
    const h = {};
    for (const c of S.cars) if (c.human) {
      const pid = c.isPlayer ? 'h' : c.remote?.pid; if (!pid) continue;
      h[pid] = { i: c.idx, z: ZK.map((k) => Math.round(c.zones[k])), w: c.weapons.map((w) => [w.ammo, R2(Math.max(0, w.reloadT)), R2(w.heat), w.locked ? 1 : 0]), m: c.sc.mult, id: R1(c.sc.idle), c: c.sc.cats, a: c.sc.assists, r: R1(Math.max(0, c.respawnT)), e: R1(Math.max(0, c.empT)) };
    }
    const e = S.event;
    return {
      t: 'cs', tm: R2(S.time), st: S.state, cd: R2(S.countdown), why: S.endReason || null, sm: S.storm ? 1 : 0,
      cars, h,
      ev: e ? { k: e.kind, ti: e.title, x: R1(e.x), z: R1(e.z), r: e.r, w: R1(e.warn), tt: R1(e.t), l: e.leader ? e.leader.idx : -1 } : null,
      su: S.arena.supplies.map((s) => R1(Math.max(0, s.t))),
      pj: S.proj.slice(0, 60).map((p) => [R2(p.x), R2(p.y), R2(p.z), R1(p.vx), R1(p.vy), R1(p.vz), p.def.id]),
      mn: S.mines.slice(0, 40).map((m) => [R2(m.x), R2(m.y), R2(m.z)]),
      fd: S.score.feed.slice(0, 5).map((f) => ({ t: R1(f.t), x: f.text })),
      fx: this.fx, tr: this.trc, pe: this.pe,
    };
  }
}
function compactFx(e) {
  const o = { t: e.t };
  for (const k of ['w', 'x', 'y', 'z', 'big', 'miss', 'c', 'idx', 'killer', 'name', 'text', 'kind', 'phase']) if (e[k] !== undefined) o[k] = typeof e[k] === 'number' ? R2(e[k]) : e[k];
  return o;
}

export class ChaosGuestNet {
  constructor(S, net) {
    this.S = S; this.net = net; this.acc = 0; this.lastTm = -1;
    S.netGuest = this;
    this.off = net.on((m, from) => this.onMsg(m, from));
  }
  dispose() { this.off?.(); this.off = null; }
  onMsg(m, from) {
    const S = this.S;
    if (m.t === 'cs') this.apply(m);
    else if (m.t === 'ctp' && m.pid === S.me) {
      const P = S.player; S.resetAt(P, m.x, m.z, m.h);
      P.alive = true; P.deadT = 0; P.v.nitro = 1; P.v.damage = 0; for (const w of P.v.wheels) w.wear = 0;
      if (P.v.pul) { P.v.pul.integ = [1, 1]; P.v.pul.nitroF = P.v.pul.nitroR = 1; P.v.pul.stabBroken = false; }
    } else if ((m.t === '_close' && from === 'h') || (m.t === 'bye' && m.pid === 'h')) {
      if (S.state !== 'over') { S.endReason = 'o anfitrião saiu'; S.finish('o anfitrião saiu'); }
    }
  }
  apply(m) {
    const S = this.S, P = S.player, me = S.me;
    if (m.tm < this.lastTm) return; this.lastTm = m.tm;
    // estado e relógio da partida
    if (m.st === 'countdown' && S.state === 'countdown') S.countdown = Math.min(S.countdown, m.cd);
    if (m.st === 'running') { S.hostRunning = true; if (S.state === 'countdown' && S.countdown > 0.4) S.countdown = 0.01; if (Math.abs(S.time - m.tm) > 0.5) S.time = m.tm; }
    if (m.st === 'over' && S.state !== 'over') { S.endReason = m.why; S.finish(m.why || 'fim'); }
    S.storm = !!m.sm;
    // carros
    m.cars.forEach((a, idx) => {
      const c = S.cars[idx]; if (!c) return;
      const alive = !!(a[11] & 1);
      if (c !== P) S.applyRemoteState(c, [a[0], a[1], a[2]], [a[3], a[4], a[5], a[6]], [a[7], a[8], a[9]], { rpm: a[15], gear: a[16] });
      if (c.alive && !alive) { c.alive = false; c.deadT = 0; this.debris(c); }
      else if (!c.alive && alive && c !== P) { c.alive = true; c.deadT = 0; }
      c.hp = a[10]; c.protectT = a[11] & 2 ? 1 : 0; c.repairT = a[11] & 8 ? 1 : 0;
      if (c !== P) c.empT = a[11] & 4 ? 1 : 0;
      c.sc.total = a[12]; c.sc.kills = a[13]; c.sc.deaths = a[14];
    });
    // detalhes do próprio jogador
    const d = m.h?.[me];
    if (d) {
      ZK.forEach((k, i) => { P.zones[k] = d.z[i]; });
      d.w.forEach(([ammo, rl, heat, lock], i) => { const w = P.weapons[i]; if (!w) return; w.ammo = ammo; w.reloadT = rl; w.heat = heat; w.locked = !!lock; });
      P.sc.mult = d.m; P.sc.idle = d.id; P.sc.assists = d.a; P.respawnT = d.r; P.empT = Math.max(P.empT, d.e);
      // pontos novos por categoria viram "pontos flutuantes" no HUD
      for (const [cat, v] of Object.entries(d.c || {})) { const old = P.sc.cats[cat] || 0; if (v > old) S.score.floater(v - old, cat, S.time); }
      P.sc.cats = { ...(d.c || {}) };
      if (P.alive && !(m.cars[P.idx][11] & 1)) { P.alive = false; P.deadT = 0; this.debris(P); }
      for (const o of S.cars) if (o.human && o !== P) { /* nomes já vieram no roster */ }
    }
    // evento, suprimentos, projéteis, minas, feed
    S.event = m.ev ? { kind: m.ev.k, title: m.ev.ti, x: m.ev.x, z: m.ev.z, r: m.ev.r, warn: m.ev.w, t: m.ev.tt, leader: m.ev.l >= 0 ? S.cars[m.ev.l] : null } : null;
    (m.su || []).forEach((t, i) => { if (S.arena.supplies[i]) S.arena.supplies[i].t = t; });
    S.proj = (m.pj || []).map(([x, y, z, vx, vy, vz, id]) => ({ x, y, z, vx, vy, vz, def: WEAPONS[id] || WEAPONS.cannon }));
    S.mines = (m.mn || []).map(([x, y, z]) => ({ x, y, z }));
    const myName = P.name;
    S.score.feed = (m.fd || []).map((f) => ({ t: f.t, text: f.x, me: f.x.includes(myName) }));
    // efeitos e rastros
    for (const t of m.tr || []) S.tracers.push({ a: new THREE.Vector3(t[0], t[1], t[2]), b: new THREE.Vector3(t[3], t[4], t[5]), life: 0.09, w: t[6] });
    for (const e of m.fx || []) {
      const o = { ...e };
      if (o.t === 'shot') { o.player = o.c === P.idx; o.d = Math.hypot(o.x - P.v.pos.x, o.z - P.v.pos.z); if (o.player) continue; } // os próprios disparos já soam no aparelho
      if (o.t === 'empPulse') o.player = o.c === P.idx;
      if (o.t === 'destroyed') { o.player = o.idx === P.idx; o.killerPlayer = o.killer === P.idx; }
      S.netInbox.push(o);
    }
    for (const e of m.pe?.[me] || []) S.netInbox.push(e);
  }
  debris(c) { const S = this.S; for (let k = 0; k < 7; k++) S.debris.push({ x: c.v.pos.x, y: c.v.pos.y + 0.5, z: c.v.pos.z, vx: (Math.random() - 0.5) * 12, vy: 4 + Math.random() * 6, vz: (Math.random() - 0.5) * 12, life: 6, s: 0.2 + Math.random() * 0.35 }); }
  frame(dt) {
    const S = this.S, P = S.player, v = P.v;
    // som/efeito dos próprios disparos sem esperar o anfitrião
    this.acc += dt;
    if (this.acc < 1 / 20) return;
    this.acc = 0;
    const T = P.lockTarget?.alive ? P.lockTarget : P.curTarget?.alive ? P.curTarget : null;
    const msg = { t: 'cst', p: [R2(v.pos.x), R2(v.pos.y), R2(v.pos.z)], q: [R2(v.q.x * 1000) / 1000, R2(v.q.y * 1000) / 1000, R2(v.q.z * 1000) / 1000, R2(v.q.w * 1000) / 1000], v: [R1(v.vel.x), R1(v.vel.y), R1(v.vel.z)], rpm: Math.round(v.engine.rpm), thr: R2(v.engine.throttle), gear: v.gear, f: P.fire ? [P.fire[0] ? 1 : 0, P.fire[1] ? 1 : 0] : [0, 0], ay: P.aimYawIn ?? null, tg: T ? T.idx : null, rl: S.netReload || 0 };
    if (S.netPts?.length) { msg.pts = S.netPts.splice(0, 20); }
    if (S.netWalls?.length) { msg.wh = S.netWalls.splice(0, 4); }
    this.net.send(msg);
  }
}
