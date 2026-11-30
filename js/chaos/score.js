// OVERDRIVE — Rally Chaos: pontuação (seção 4 da ficha).
// Base: drift 20/s (extremo 60/s, substitui), proximidade em drift +150 (uma vez por passagem), salto com aterrissagem
// válida +200, acerto +25 (máx. 4 pontuáveis/s por alvo), colisão ofensiva +100 (1× por par a cada 3 s, impacto mínimo),
// componente destruído +250, IA destruída +1000, competidor +1500, dupla destruição +2500 (1× por janela de 4 s),
// chefe +5000; assistência = 30 % da recompensa base da destruição (sem duplicar o crédito da destruição).
// Multiplicador: começa em 1×, +0,25 por ação DIFERENTE da anterior, até 10×; expira após 5 s sem ação; derrota zera.
// Aliados, autoataques, destroços e alvos invulneráveis não pontuam (validação no chamador e aqui).
export const BASE = { drift: 20, driftX: 60, prox: 150, jump: 200, hit: 25, ram: 100, part: 250, killAI: 1000, killPlayer: 1500, double: 2500, boss: 5000 };
export const CAT_NAMES = { drift: 'Drift', prox: 'Proximidade', jump: 'Saltos', hit: 'Acertos', ram: 'Colisões ofensivas', part: 'Componentes', kill: 'Destruições', assist: 'Assistências', double: 'Duplas destruições', boss: 'Chefe', event: 'Eventos' };

export class ScoreBoard {
  constructor() { this.feed = []; this.floaters = []; }
  init(c) {
    c.sc = { total: 0, mult: 1, last: null, idle: 0, cats: {}, kills: 0, deaths: 0, assists: 0, killTimes: [], doubleT: -99, driftMax: 0, hitLog: new Map(), ramLog: new Map() };
  }
  // pontua uma ação; retorna os pontos efetivos
  add(c, cat, base, t, opts = {}) {
    if (!c.sc || base <= 0) return 0;
    const s = c.sc;
    if (opts.combo !== false) {
      if (s.last !== cat) s.mult = Math.min(10, s.mult + (s.last === null ? 0 : 0.25));
      s.last = cat; s.idle = 0;
    }
    const pts = Math.round(base * s.mult * (opts.style ? 1.2 : 1));
    s.total += pts; s.cats[cat] = (s.cats[cat] || 0) + pts;
    if (c.isPlayer) this.floater(pts, cat, t);
    return pts;
  }
  tick(c, dt) { const s = c.sc; if (!s) return; s.idle += dt; if (s.idle > 5) { s.mult = 1; s.last = null; } }
  breakCombo(c) { if (c.sc) { c.sc.mult = 1; c.sc.last = null; } }
  // acerto: no máximo 4 eventos pontuáveis por segundo por alvo
  hit(c, target, t, style) {
    const log = c.sc.hitLog, k = target.idx, a = (log.get(k) || []).filter((x) => t - x < 1);
    if (a.length >= 4) { log.set(k, a); return 0; }
    a.push(t); log.set(k, a);
    return this.add(c, 'hit', BASE.hit, t, { style });
  }
  // colisão ofensiva: uma vez por par a cada 3 s
  ram(c, target, t) {
    const log = c.sc.ramLog, k = target.idx;
    if (t - (log.get(k) ?? -99) < 3) return 0;
    log.set(k, t);
    return this.add(c, 'ram', BASE.ram, t);
  }
  // destruição: base por tipo de alvo, dupla destruição única por janela de 4 s, assistências 30 % para quem ajudou
  kill(killer, victim, t, assistants) {
    const base = victim.boss ? BASE.boss : victim.human ? BASE.killPlayer : BASE.killAI;
    let pts = this.add(killer, victim.boss ? 'boss' : 'kill', base, t);
    const s = killer.sc; s.kills++;
    s.killTimes = s.killTimes.filter((x) => t - x <= 4); s.killTimes.push(t);
    if (s.killTimes.length >= 2 && t - s.doubleT > 4) { s.doubleT = t; pts += this.add(killer, 'double', BASE.double, t); }
    for (const a of assistants) { a.sc.assists++; this.add(a, 'assist', base * 0.3, t, { combo: false }); }
    this.feed.unshift({ t, text: `${killer.name} destruiu ${victim.name}`, me: killer.isPlayer || victim.isPlayer });
    this.feed.length = Math.min(this.feed.length, 6);
    return pts;
  }
  death(c) { c.sc.deaths++; this.breakCombo(c); }
  // pontos flutuantes agrupados (soma por categoria em janelas curtas)
  floater(pts, cat, t) {
    const f = this.floaters.find((x) => x.cat === cat && t - x.t0 < 0.8);
    if (f) { f.pts += pts; f.t = t; } else this.floaters.push({ cat, pts, t0: t, t });
    if (this.floaters.length > 5) this.floaters.shift();
  }
}

// drift válido (seção 5): > 35 km/h, ângulo 15–85°, ≥ 0,5 s, rodas no chão; extremo > 45°; histerese de entrada/saída;
// não pontua parado/giro estacionário, ré, voo nem derrapagem involuntária logo após impacto (1,5 s)
export class ChaosDrift {
  constructor() { this.on = false; this.t = 0; this.acc = 0; this.accX = 0; this.angle = 0; this.best = 0; this.cur = 0; this.proxSeen = new Set(); }
  update(c, dt, now, nearList) {
    const v = c.v, kmh = v.speedFwd * 3.6, ang = Math.abs(v.beta) * 57.3;
    const contacts = v.wheels.filter((w) => w.contact).length / v.wheels.length;
    const recentHit = now - (c.lastImpact ?? -99) < 1.5;
    const enter = kmh > 35 && ang >= 15 && ang <= 85 && contacts >= 0.5 && v.speedFwd > 0 && !recentHit;
    const stay = kmh > 30 && ang >= 11 && ang <= 88 && contacts >= 0.5 && v.speedFwd > 0 && !recentHit;
    if (!this.on && enter) { this.on = true; this.t = 0; this.acc = 0; this.accX = 0; this.proxSeen.clear(); }
    else if (this.on && !stay) { this.on = false; this.cur = 0; }
    this.angle = this.on ? ang : 0;
    const out = { pts: 0, extreme: false, prox: 0 };
    if (!this.on) return out;
    this.t += dt;
    if (this.t < 0.5) return out;
    const x = ang > 45;
    if (x) this.accX += dt; else this.acc += dt;
    this.best = Math.max(this.best, ang);
    // contabiliza em intervalos de 1 s (o extremo substitui o normal no intervalo)
    if (this.acc + this.accX >= 1) { out.pts = this.accX >= 0.5 ? 60 : 20; out.extreme = this.accX >= 0.5; this.acc = 0; this.accX = 0; this.cur += out.pts; }
    // proximidade durante o drift: uma vez por passagem por obstáculo/rival a < 3,5 m
    for (const o of nearList) if (!this.proxSeen.has(o.key) && o.d < 3.5) { this.proxSeen.add(o.key); out.prox++; }
    return out;
  }
}
