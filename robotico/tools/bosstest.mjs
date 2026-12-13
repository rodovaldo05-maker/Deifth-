// Teste do Titã Invokar no jogo completo (Chromium headless). Força cada um dos 10 ataques com o jogador em
// posição de risco e em rota de fuga, confere dano/fuga, fases, desestabilização, superaquecimento, morte e IA.
// Simulação por passos fixos (sem esperar renderização); capturas nos quadros-chave.
// Uso: node tools/bosstest.mjs [saida_dir]
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = process.argv[2] || '/tmp/bosstest';
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1066, height: 600 } });
const t0 = Date.now(); const errs = [];
const log = (m) => console.error(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);
page.on('pageerror', (e) => errs.push(e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.addInitScript('window.__fixedFrames = 1;');
await page.goto(`http://localhost:${srv.address().port}/index.html?test=1&q=baixo&grass=0&touch=0&nointro=${process.env.INTRO ? 0 : 1}`);
await page.waitForFunction(() => window.__ready === true || window.__bootError, null, { timeout: 180000 });
const bootErr = await page.evaluate(() => window.__bootError || null);
if (bootErr) { console.log(bootErr); process.exit(1); }
const frames = (k) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), k);
const shot = async (n) => { await frames(2); await page.screenshot({ path: path.join(out, n) }); };
// helpers na página
await page.evaluate(() => {
  const g = window.__game;
  window.T = {
    sim(n) { const t = performance.now(); for (let i = 0; i < n; i++) g._fixed(1 / 60, true); return (performance.now() - t) / n; },
    heal() { const p = g.player; p.sys.restoreAll(); p.dead = false; p.alive = true; p.shutdown = null; },
    place(x, z, faceBoss = true) {
      const p = g.player, b = g.boss; p.S.pos.set(x, 0.02, z); p.S.vel.set(0, 0, 0);
      if (faceBoss && b) { const yaw = Math.atan2(b.pos.x - x, b.pos.z - z); p.S.yaw = yaw; g.cam.yaw = yaw; }
      g.cam.initialized = false;
    },
    // posição relativa ao boss: dist à frente (+) e lateral (+ = esquerda do boss)
    rel(fwd, side = 0) { const b = g.boss, c = Math.cos(b.yaw), s = Math.sin(b.yaw); this.place(b.pos.x + side * c + fwd * s, b.pos.z - side * s + fwd * c); },
    waitGround(max = 600) { let n = 0; while (n < max && (g.player.S.mode === 'ragdoll' || g.player.S.mode === 'recover')) { g._fixed(1 / 60, true); n++; } return n; },
    reset() { const b = g.boss; b.teleport(new THREE_V(0, 0, -10), 0); b.gap = 99; b.aiOff = true; b.state = 'idle'; b.temp = 30; b.energy = 100; b.poise = b.poiseMax; for (const k in b.cds) b.cds[k] = 0; this.heal(); },
    hp() { return g.player.sys.hp; },
    st() { const b = g.boss; return { state: b.state, phase: b.phase, hp: Math.round(b.hp), temp: Math.round(b.temp), poise: Math.round(b.poise), atk: b.atk && b.atk.id, f: b.atk && Math.round(b.atk.f) }; },
  };
  window.THREE_V = g.player.S.pos.constructor;
});
const R = { attacks: {}, escapes: {}, errors: errs };
log('batalha');
await page.click('[data-a="boss"]').catch(() => {});
await page.evaluate(() => { if (window.__game.mode !== 'boss') window.__game.startMode('boss'); });
R.msPerTickBoot = await page.evaluate(() => T.sim(200));
R.start = await page.evaluate(() => ({ mode: __game.mode, boss: !!__game.boss, hudBoss: !document.querySelector('.bossbar').classList.contains('hidden'), label: __game.boss.phaseLabel, playerBoot: !!__game.player.boot }));
await shot('b00_start.png');
// fase 3 libera todos os ataques (sem mudar o HP para os testes de ataque)
await page.evaluate(() => { __game.boss.phase = 3; });
// [id, distância à frente, lateral, quadro de captura, fuga: {fwd, side, at (quadro)}]
const plan = [
  ['claw', 7, 2, 27, { fwd: 16, side: 0, at: 0 }],
  ['slam', 9, 0, 47, { fwd: 30, side: 0, at: 0 }],
  ['charge', 20, 0, 40, { fwd: 20, side: 0, moveAt: 20, side2: 9 }],
  ['waves', 12, 0, 44, { lane: true }],
  ['roar', 7, 0, 30, { fwd: 22, side: 0, at: 0 }],
  ['beam', 18, 0, 80, { fwd: 18, side: 0, moveAt: 45, side2: 30, behind: true }],
  ['missiles', 16, 0, 70, { fwd: 16, side: 0, moveAt: 66, side2: 14 }],
  ['suppress', 10, 0, 60, { fwd: 21, side: 0, at: 0 }],
  ['pillars', 14, 0, 50, { pillarGap: true }],
  ['nova', 7, 0, 67, { fwd: 19, side: 0, at: 0 }],
  ['leap', 34, 0, 60, null],
];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
for (const [id, fwd, side, cap, esc] of plan) {
  if (ONLY && !ONLY.includes(id)) continue;
  log('ataque ' + id);
  for (const variant of ['hit', 'escape']) {
    if (variant === 'escape' && !esc) continue;
    const r = await page.evaluate(async ([id, fwd, side, cap, esc, variant]) => {
      const g = __game, b = g.boss;
      T.reset(); T.waitGround(); T.reset();
      const P = g.player; if (!P._wrapped) { const orig = P.receiveHit.bind(P); P.receiveHit = (h) => { const r = orig(h); if (r && r.damage > 0) (window.HITS = window.HITS || []).push({ kind: h.kind, id: h.hitId, dmg: Math.round(r.damage), f: b.atk ? Math.round(b.atk.f) : -1, ang: +(Math.atan2(P.S.pos.x - b.pos.x, P.S.pos.z - b.pos.z)).toFixed(2), d: +Math.hypot(P.S.pos.x - b.pos.x, P.S.pos.z - b.pos.z).toFixed(1) }); return r; }; P._wrapped = true; }
      window.HITS = [];
      const ef = variant === 'escape' ? esc : null;
      if (ef && ef.fwd !== undefined && !ef.moveAt) T.rel(ef.fwd, ef.side); else T.rel(fwd, side);
      T.sim(2);
      const hp0 = T.hp(); let hurts = 0; let minHp = hp0; const hl = (e) => { if (e.type === 'hurt') hurts++; };
      b.forceAttack(id);
      if (id === 'waves') { const a = b.atk; const gy = a.gaps[0] + (ef && ef.lane ? 0 : Math.PI / 2); T.place(a.c.x + Math.sin(gy) * 12, a.c.z + Math.cos(gy) * 12); }
      if (ef && ef.pillarGap) { /* move entre pilares após marcação */ }
      let n = 0, capd = false;
      while (b.atk || n < 5) {
        const a = b.atk;
        if (ef && ef.moveAt && a && a.f >= ef.moveAt && !ef.done) { ef.done = true; if (ef.behind) T.rel(-14, 0); else { const p = g.player.S.pos; const c = Math.cos(b.yaw), s = Math.sin(b.yaw); T.place(p.x + ef.side2 * c, p.z - ef.side2 * s); } }
        if (ef && ef.pillarGap && a && a.pts && a.f >= 2 && !ef.done) { ef.done = true; const c = a.pts[0], q = a.pts[1]; const ang = Math.atan2(q.x - c.x, q.z - c.z) + Math.PI / 6; T.place(c.x + Math.sin(ang) * 4, c.z + Math.cos(ang) * 4); }
        for (const e of g.player.events) hl(e);
        g._fixed(1 / 60, true); n++;
        minHp = Math.min(minHp, T.hp());
        if (!capd && a && a.f >= cap) { capd = true; break; }
        if (n > 1500) break;
      }
      return { hp0, n, capState: T.st() };
    }, [id, fwd, side, cap, esc, variant]);
    if (variant === 'hit') await shot(`b_${id}.png`);
    // termina o ataque e perigos remanescentes (mísseis/pilares/ondas)
    const fin = await page.evaluate(([hp0]) => {
      const g = __game, b = g.boss; let n = 0, hurts = 0, minHp = T.hp(), kd = false;
      while ((b.atk || b.missiles.length || b.pillars.length || b.waves.length) && n < 1500) { for (const e of g.player.events) { if (e.type === 'hurt') hurts++; if (e.type === 'knockdown') kd = true; } g._fixed(1 / 60, true); n++; minHp = Math.min(minHp, T.hp()); }
      return { taken: Math.round(hp0 - minHp), ticks: n, knockdown: kd || g.player.S.mode === 'ragdoll', after: T.st(), playerMode: g.player.S.mode };
    }, [r.hp0]);
    // dano recebido inclui o trecho até a captura
    const res = { ...r, ...fin, taken: Math.round(r.hp0 - (await page.evaluate(() => T.hp()))), hits: await page.evaluate(() => window.HITS) };
    if (variant === 'hit') R.attacks[id] = res; else R.escapes[id] = res;
    log(`  ${variant}: dano ${res.taken} · ${JSON.stringify(res.capState)}`);
  }
}
log('sistemas');
R.systems = await page.evaluate(() => {
  const g = __game, b = g.boss, out = {};
  T.reset(); b.phase = 1; b.hp = b.maxHp; T.rel(30, 0);
  // superaquecimento
  b.temp = 101; T.sim(3); out.vent = { state: b.state, label: b.phaseLabel, radMul: +b.hurt.find((h) => h.kind === 'rad').mul.toFixed(2) };
  T.sim(60); out.ventRadMul = +b.hurt.find((h) => h.kind === 'rad').mul.toFixed(2);
  T.sim(200); out.afterVent = b.state;
  // desestabilização
  b.stabilityDamage(5000, 'teste'); T.sim(40); out.stagger = { state: b.state, coreMul: +b.hurt[0].mul.toFixed(2), label: b.phaseLabel };
  T.sim(260); out.afterStagger = b.state;
  // limiar de fase: um golpe enorme não atravessa a fase
  const hit = (dmg, part = 'torax') => g.combat.deliver(b, { damage: dmg, stab: 0, dir: new THREE_V(0, 0, -1), point: b.center.clone(), hitId: 'test' + Math.random(), team: 'player', kind: 'teste', part, weakMul: 1 });
  hit(5000); out.afterBigHit = { hp: Math.round(b.hp), pct: +(b.hp / b.maxHp).toFixed(3), pending: b.pendingPhase };
  T.sim(2); out.transition = { state: b.state, phase: b.phase, label: b.phaseLabel };
  const hpT = b.hp; hit(1000); out.transitionDamage = Math.round(hpT - b.hp);
  T.sim(160); out.afterTransition = { state: b.state, phase: b.phase, radMul: +b.hurt.find((h) => h.kind === 'rad').mul.toFixed(2) };
  hit(9000); T.sim(170); out.phase3 = { state: b.state, phase: b.phase, coreMul: +b.hurt[0].mul.toFixed(2), label: b.phaseLabel };
  // núcleo fechado vs exposto
  out.hud = { name: document.querySelector('.bossbar .bn').textContent, ph: document.querySelector('.bossbar .ph').textContent, marks: document.querySelectorAll('.bossbar .mk').length };
  hit(99999); T.sim(2); out.death = { alive: b.alive, state: b.state, defeatedEvent: true };
  T.sim(400); out.results = { shown: !!document.querySelector('.results, [data-kind="results"]') || g.paused, mode: g.mode, wins: g.save.progress.wins };
  return out;
});
await shot('b_death.png');
log('IA');
R.ai = await page.evaluate(() => {
  const g = __game; g.menus.close(); g.paused = false; g.startMode('boss'); T.sim(260); g.boss.aiOff = false;
  const b = g.boss; b.phase = 2; b.hp = b.maxHp * 0.6; T.heal();
  const tl = []; let t = 0, dmg = 0; const hp0 = T.hp();
  // jogador circula a 13 m do boss (sem ler entradas futuras: a IA só vê posição/estado atuais)
  for (let i = 0; i < 60 * 60; i++) {
    const ang = i / 60 * 0.35, P = g.player;
    if (P.S.mode !== 'ragdoll' && P.S.mode !== 'recover') { P.S.pos.set(b.pos.x + Math.sin(ang) * 13, 0.02, b.pos.z + Math.cos(ang) * 13); }
    if (P.sys.hp < 300) T.heal();
    g._fixed(1 / 60, true); t++;
  }
  const L = b.log.map((e) => e.id);
  let repeats = 0; for (let i = 1; i < L.length; i++) if (L[i] === L[i - 1] && L[i] !== 'claw') repeats++;
  return { attacks: L, distinct: [...new Set(L)].length, immediateRepeats: repeats, seconds: t / 60, msPerTick: T.sim(60) };
});
await shot('b_ai.png');
R.errors = errs;
console.log(JSON.stringify(R, null, 1));
await browser.close(); srv.close();
