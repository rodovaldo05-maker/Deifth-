// IA da arena: dirige um Pad como um jogador (eixo + botões), com tempo de reação, leitura dos golpes
// do adversário pela ficha (fases e alcance), guarda alta/baixa, aparada, aproximação, dash, cadeias,
// especiais por distância, transformação, despertar e golpe fatal. Nível 'treino' fica parado (boneco).

export const AI_LEVELS = {
  facil: { react: 26, block: 0.15, parry: 0, aggro: 0.3, special: 0.12, chain: 0.3, dash: 0.08, jump: 0.04, think: 22, form: 0.3 },
  normal: { react: 16, block: 0.45, parry: 0.05, aggro: 0.55, special: 0.28, chain: 0.65, dash: 0.18, jump: 0.06, think: 14, form: 0.7 },
  dificil: { react: 9, block: 0.72, parry: 0.2, aggro: 0.75, special: 0.4, chain: 0.9, dash: 0.28, jump: 0.08, think: 8, form: 1 },
  treino: null,
};

/** gerador determinístico (mulberry32) */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** alcance frontal aproximado de um golpe (m, a partir do centro do atacante) */
export function moveReach(f, m) {
  const base = f.quad ? 1.55 : 1.0;
  let r = base;
  for (const e of m.events || []) {
    if (e.type === 'area' || e.type === 'land') r = Math.max(r, Math.max(e.x0 ?? 0, e.x1 ?? 0, e.r ?? 0));
    else if (e.type === 'beam') r = Math.max(r, e.len);
    else if (e.type === 'react') r = Math.max(r, e.range ?? base);
  }
  for (const s of m.motion || []) if (s.dx > 0) r += s.dx * 0.8;
  if (m.jump?.vx) r += m.jump.vx * 0.5;
  return r;
}

export class AI {
  constructor(me, level = 'normal', seed = 7) {
    this.me = me; this.setLevel(level); this.r = rng(seed);
    this.hist = []; this.taps = []; this.hold = null; this.plan = null; this.wait = 0; this.guardT = 0; this.lastSeen = null; this.sT = 0; this.sDir = 0;
  }
  setLevel(level) { this.level = level; this.L = AI_LEVELS[level] ?? null; }
  /** chamado uma vez por tick ANTES de match.step() */
  update(match) { this.think(match); this.strafe(match); }
  /** arena livre: circula o adversário em trechos curtos (passo lateral), sem atrapalhar golpes e defesa */
  strafe(match) {
    const me = this.me, p = me.pad;
    if (!match.free || !this.L || match.state !== 'fight' || match.fatal || me.st !== 'neutral' || this.hold) { p.z = 0; return; }
    if (--this.sT > 0) { p.z = this.sDir; return; }
    const r = this.r; this.sT = 24 + Math.floor(r() * 50); this.sDir = r() < 0.5 ? 0 : r() < 0.5 ? -1 : 1; p.z = this.sDir;
  }
  think(match) {
    const me = this.me, p = me.pad, opp = me.opp;
    // solta toques do tick anterior
    for (const n of this.taps) p.set(n, false);
    this.taps.length = 0;
    if (!this.L || match.state !== 'fight' || match.fatal) { this.neutralPad(); if (!this.L && match.training) this.dummy(match); return; }
    // percepção atrasada: snapshot do adversário
    this.hist.push({ st: opp.st, x: opp.x, y: opp.y, key: opp.mv?.key, t: opp.mv?.t ?? 0, m: opp.mv?.m, tick: match.tick });
    if (this.hist.length > 40) this.hist.shift();
    const seen = this.hist[Math.max(0, this.hist.length - 1 - this.L.react)];
    const dist = Math.abs(opp.x - me.x), r = this.r, L = this.L;
    const near = me.body.r + opp.body.r + (me.quad ? 0.9 : 0.55);

    // segurando algo (especial carregado, guarda, forma)
    const H = this.hold;
    if (H) {
      if (H.delay > 0) { if (--H.delay === 0) p.set(H.b, true); return; }
      if (--H.n <= 0) { p.set(H.b, false); if (H.b === 'g') p.y = 0; this.hold = null; } else return;
    }
    if (!me.canAct() && me.st !== 'move') { this.neutralPad(); return; }

    // defesa: golpe adversário visto em preparação/ativo e ao alcance
    if (seen.st === 'move' && seen.m && me.st === 'neutral') {
      const m = seen.m, active = m.ph[0] + m.ph[1], reach = moveReach(opp, m) + me.body.r;
      if (seen.t < active && dist <= reach + 0.4 && this.lastSeen !== seen.key + seen.tick) {
        this.lastSeen = seen.key + seen.tick;
        const low = (m.events || []).some((e) => e.level === 'baixo');
        if (r() < L.block) {
          const toHit = Math.max(1, m.ph[0] - seen.t - L.react);
          const parry = r() < L.parry && m.kind !== 'especial';
          // aparada: aperta a guarda pouco antes do contato; guarda comum: já segura
          this.press('g', parry ? Math.max(1, toHit - 3) : 0, Math.min(40, m.ph[0] + m.ph[1] + 10 - seen.t));
          p.y = low ? -1 : 0; p.x = 0;
          return;
        }
        if (r() < L.dash * 0.6 && me.res.vigor > 25 && dist < 2.5) { p.x = -me.face; this.tap('dash'); return; }
      }
    }
    if (me.st !== 'neutral' || this.hold) { if (me.st === 'move') this.chainStep(); return; }
    if (this.wait > 0) { this.wait--; return; }
    this.wait = Math.round(L.think * (0.5 + r()));

    // recursos: fatal, despertar, transformação
    if (opp.hp <= 15 && me.res.furia >= 75 && !me.fatalUsed && dist < 2.8 && !opp.air) { this.neutralPad(); this.tap('fatal'); return; }
    if (me.res.poder >= 100 && !me.awake && r() < 0.6) { this.neutralPad(); this.tap('aw'); return; }
    if (me.form === 'humano' && me.res.furia >= 50 && r() < L.form * (me.res.furia >= 100 ? 0.8 : 0.35)) { this.neutralPad(); this.tap('form'); return; }
    if (me.form === 'hibrido' && me.res.furia >= 100 && r() < L.form * 0.5) { this.neutralPad(); this.tap('form'); return; }

    const MV = me.MV, ready = (k) => MV[k] && (me.cd[k] || 0) <= 0 && me.res.vigor >= MV[k].vigor;
    // especiais por distância
    if (r() < L.special) {
      const opts = [];
      for (const k of ['S1', 'S2', 'S4', 'S5', 'S6']) {
        if (!ready(k)) continue; const m = MV[k], reach = moveReach(me, m);
        if (dist <= reach + opp.body.r * 0.5 && dist >= (m.investida ? near * 0.9 : 0)) opts.push(k);
      }
      if (opts.length) { const k = opts[Math.floor(r() * opts.length)]; this.special(k); return; }
    }
    if (dist > near + 0.35) {
      // aproximar: andar, dash ou salto
      if (r() < L.dash && me.res.vigor > 30 && dist > near + 1.2) { p.x = me.face; p.y = 0; this.tap('dash'); return; }
      if (r() < L.jump && dist < near + 2.5) { p.x = me.face; this.tap('up'); return; }
      p.x = r() < L.aggro + 0.25 ? me.face : r() < 0.3 ? -me.face : 0; p.y = 0;
      this.wait = Math.min(this.wait, 10);
      return;
    }
    // perto: golpes
    if (r() < L.aggro) {
      const v = r(); p.y = 0;
      if (v < 0.35) { p.x = 0; this.tap('a'); this.chain = r() < L.chain ? 2 : 0; this.chainBtn = 'a'; }
      else if (v < 0.6) { p.x = 0; this.tap('f'); this.chain = r() < L.chain ? 2 : 0; this.chainBtn = 'f'; }
      else if (v < 0.72) { p.x = me.face; this.tap(r() < 0.5 ? 'a' : 'f'); this.chain = 0; }
      else if (v < 0.82) { p.y = -1; p.x = 0; this.tap(r() < 0.5 ? 'a' : 'f'); this.chain = 0; this.release = 3; }
      else if (v < 0.9) { p.x = -me.face; this.tap('f'); this.chain = 0; }
      else { p.x = 0; this.tap('f'); this.chain = 0; p.y = 1; this.release = 2; }
      this.wait = 4;
      return;
    }
    // espaçamento
    p.x = r() < 0.5 ? -me.face : 0; p.y = 0;
    if (r() < 0.25 && ready('S3')) { p.x = -me.face; this.tap('s'); }
  }
  /** cadeia A1→A2→A3: aperta de novo dentro da janela */
  chainStep() {
    const me = this.me, mv = me.mv, p = me.pad;
    if (this.release > 0 && --this.release === 0) { p.y = 0; p.x = 0; }
    if (!mv || !this.chain || !mv.m.chain) return;
    if (mv.t === mv.m.ph[0] + 1) { p.x = 0; p.y = 0; this.tap(this.chainBtn); this.chain--; }
  }
  special(k) {
    const me = this.me, p = me.pad;
    p.y = 0; p.x = 0;
    if (k === 'S2') p.x = me.face; else if (k === 'S3') p.x = -me.face; else if (k === 'S4') p.y = 1; else if (k === 'S5') p.y = -1;
    if (k === 'S6') { p.set('s', true); this.hold = { b: 's', n: 30 }; }
    else this.tap('s');
    this.release = 3; this.chain = 0;
  }
  /** aperta b depois de 'delay' ticks e segura por n */
  press(b, delay, n) {
    this.hold = { b, delay, n: Math.max(4, n) };
    if (delay <= 0) this.me.pad.set(b, true);
  }
  tap(b) { this.me.pad.set(b, true); this.taps.push(b); }
  neutralPad() { const p = this.me.pad; if (!this.hold) { p.x = 0; p.y = 0; } }
  /** boneco de treino: fica parado (vida volta sozinha na partida de treino) */
  dummy() { const p = this.me.pad; p.x = 0; p.y = 0; }
}
