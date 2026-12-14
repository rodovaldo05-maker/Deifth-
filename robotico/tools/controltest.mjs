// Teste de controles e animação no jogo completo (Chromium headless) com toques reais (CDP, multitoque),
// teclado e qualidade adaptativa. Verifica: trava de mira + joystick para frente, pernas após dash (botão e gesto),
// ações em movimento (pulo, ataque, defesa, mira, troca, habilidade) sem travar o movimento nem as pernas,
// empurrar a pilha de caixas (física estável, sem afundar nem explodir) e a resolução adaptativa (cai com
// quadros lentos e volta quando o desempenho volta) e a recuperação contextual de queda (chão, parede, rampa,
// escada, destroços com rastejo e perna danificada).
// Uso: node tools/controltest.mjs [saida_dir]   ·   ONLY=lock,dash,...  roda só os cenários listados
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = process.argv[2] || '/tmp/controltest';
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctxB = await browser.newContext({ viewport: { width: 1066, height: 600 }, hasTouch: true, isMobile: false });
const page = await ctxB.newPage();
const t0 = Date.now(); const errs = [];
const log = (m) => console.error(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);
page.on('pageerror', (e) => errs.push(e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.addInitScript('window.__fixedFrames = 1;');
await page.goto(`http://localhost:${srv.address().port}/index.html?test=1&q=baixo&grass=0&touch=1`);
await page.waitForFunction(() => window.__ready === true || window.__bootError, null, { timeout: 180000 });
const bootErr = await page.evaluate(() => window.__bootError || null);
if (bootErr) { console.log(bootErr); process.exit(1); }
const cdp = await ctxB.newCDPSession(page);

// ===== auxiliares na página =====
await page.evaluate(() => {
  const g = window.__game, STEP = 1 / 60;
  const V = g.player.S.pos.constructor;
  window.T = {
    // passo completo da simulação sem renderizar (mesma ordem de _frame): tick fixo, câmera, visual
    step(n = 1, rec = null) {
      for (let i = 0; i < n; i++) {
        g._fixed(STEP, true);
        const l = g.input.frameLook(STEP); g.cam.rotate(l.dx, l.dy);
        const a = g.player; a.flushVisual(); a.render(1, STEP);
        for (const e of g.enemies) e.render(1, STEP);
        g.cam.update(STEP, a, { combat: g.combat, boss: g.boss });
        if (rec) rec(i);
      }
    },
    // grava estatísticas de locomoção: deslocamento, passos (início de balanço por pé), quadros "movendo"
    run(n) {
      const a = g.player, A = a.anim, S = a.S;
      const p0 = S.pos.clone(); const camF = new V(Math.sin(g.cam.yaw), 0, Math.cos(g.cam.yaw)), camR = new V(-Math.cos(g.cam.yaw), 0, Math.sin(g.cam.yaw));
      const st = { L: 0, R: 0 }, prev = { L: A.feet.L.swing, R: A.feet.R.swing };
      let moving = 0, speed = 0, footTravel = 0, maxSpeed = 0;
      const fb = { L: a.rig.bones.foot_L, R: a.rig.bones.foot_R }, fp = { L: new V(), R: new V() }, tmp = new V();
      fb.L.getWorldPosition(fp.L); fb.R.getWorldPosition(fp.R);
      // pé no referencial do corpo (frente): amplitude da passada e maior afastamento (perna presa = afastamento ~1,2+)
      const rel = { L: [9, -9], R: [9, -9] }; let maxOff = 0;
      // frente/lado acumulados quadro a quadro em relação à câmera daquele quadro (o que o jogador vê); com
      // trava num alvo próximo a câmera gira enquanto o robô circula e a câmera inicial deixaria de valer
      let fI = 0, sI = 0; const pp = S.pos.clone(), matT = {};
      this.step(n, (i) => {
        const dx = S.pos.x - pp.x, dz = S.pos.z - pp.z; pp.copy(S.pos);
        const ky = Math.sin(g.cam.yaw), kc = Math.cos(g.cam.yaw); fI += dx * ky + dz * kc; sI += -dx * kc + dz * ky;
        const sy = Math.sin(S.yaw), cy = Math.cos(S.yaw);
        for (const s of ['L', 'R']) { fb[s].getWorldPosition(tmp); const o = (tmp.x - S.pos.x) * sy + (tmp.z - S.pos.z) * cy; if (i >= Math.min(20, n >> 2)) { rel[s][0] = Math.min(rel[s][0], o); rel[s][1] = Math.max(rel[s][1], o); maxOff = Math.max(maxOff, Math.abs(o)); } }
        for (const s of ['L', 'R']) {
          const f = A.feet[s]; if (f.swing && !prev[s]) st[s]++; prev[s] = f.swing;
          fb[s].getWorldPosition(tmp); footTravel += Math.hypot(tmp.x - fp[s].x, tmp.z - fp[s].z) + Math.abs(tmp.y - fp[s].y); fp[s].copy(tmp);
        }
        if (A.moving) moving++; matT[a.groundMat || 'ar'] = (matT[a.groundMat || 'ar'] || 0) + 1;
        const sp = Math.hypot(S.vel.x, S.vel.z); speed += sp; maxSpeed = Math.max(maxSpeed, sp);
      });
      const d = S.pos.clone().sub(p0);
      const mats = {}; for (const k in matT) mats[k] = +(matT[k] / n).toFixed(2);
      return { p0: [+p0.x.toFixed(1), +p0.z.toFixed(1)], p1: [+S.pos.x.toFixed(1), +S.pos.z.toFixed(1)], mats, n, dist: +Math.hypot(d.x, d.z).toFixed(2), fwd: +fI.toFixed(2), side: +sI.toFixed(2), fwd0: +(d.x * camF.x + d.z * camF.z).toFixed(2), side0: +(d.x * camR.x + d.z * camR.z).toFixed(2), steps: st, movingFrac: +(moving / n).toFixed(2),
        avgSpeed: +(speed / n).toFixed(2), maxSpeed: +maxSpeed.toFixed(2), footTravel: +footTravel.toFixed(2), amp: { L: +(rel.L[1] - rel.L[0]).toFixed(2), R: +(rel.R[1] - rel.R[0]).toFixed(2) }, maxOff: +maxOff.toFixed(2), mode: S.mode, locked: S.locked, dash: !!a.dash, act: a.act && a.act.kind };
    },
    // prepara: jogador pronto, energia/calor cheios, posição e direção; câmera atrás
    ready(x = 1.5, z = 30, yaw = Math.PI) {   // faixa x=1,5: livre de caixas, gelo e bonecos entre z 6 e 34
      const a = g.player, S = a.S;
      g.paused = true;                       // congela o laço automático: a simulação anda só por T.step
      // sem drones atirando (isola controles); bonecos de treino continuam como alvos de trava
      for (let i = g.enemies.length - 1; i >= 0; i--) { const e = g.enemies[i]; if (e.isDrone) { g.combat.remove(e); e.dispose(); g.enemies.splice(i, 1); } }
      g.respawnQ = [];
      if (a.boot) { a.boot.t = a.boot.dur; this.step(2); }
      a.sys.restoreAll(); a.sys.pressure = 100; a.dead = false; a.alive = true; a.shutdown = null; a.dashCd = 0;
      if (a.lock) { a.lock = null; a.lockAcq = 0; }
      if (a.act) a._endAction(true); a.dash = null; S.dash = null; a.jump = null; S.jump = null;
      S.pos.set(x, 0.02, z); S.vel.set(0, 0, 0); S.yaw = yaw; g.cam.yaw = yaw; g.cam.pitch = -0.12; g.cam.initialized = false;
      a.anim.initialized = false;
      g.input.clear(); g.touch.releaseAll();
      this.step(20);
    },
    nearestEnemy() {
      const a = g.player; let best = null, bd = 1e9;
      for (const e of g.enemies) if (e.alive) { const d = e.center.distanceTo(a.S.pos); if (d < bd) { bd = d; best = e; } }
      return best ? { d: +bd.toFixed(1), drone: !!best.isDrone, boss: !!best.isBoss, y: +best.center.y.toFixed(1) } : null;
    },
    btn(id) { const c = g.hud.C[id]._c; return { x: c.x, y: c.y, r: c.r }; },
    st() { const a = g.player, S = a.S; return { pos: [+S.pos.x.toFixed(2), +S.pos.z.toFixed(2)], yaw: +S.yaw.toFixed(2), camYaw: +g.cam.yaw.toFixed(2), mode: S.mode, locked: S.locked, lock: !!a.lock, acq: +(a.lockAcq || 0).toFixed(2), move: g.input.touchMove, feet: { L: [a.anim.feet.L.planted, a.anim.feet.L.swing], R: [a.anim.feet.R.planted, a.anim.feet.R.swing] }, moving: a.anim.moving, ptr: g.touch.ptr.size }; },
  };
});

// ===== toques reais (CDP): conjunto de dedos ativos =====
const fingers = new Map();
// um evento por dedo (como o Puppeteer): soltar um dedo não solta os outros
const send1 = async (type, id, p) => {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: p.x, y: p.y, id, radiusX: 4, radiusY: 4, force: 1 }] });
  // eventos de toque são entregues alinhados ao quadro: espera 2 quadros (a simulação está congelada)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};
const down = async (id, x, y) => { fingers.set(id, { x, y }); await send1('touchStart', id, { x, y }); };
const move = async (id, x, y) => { fingers.set(id, { x, y }); await send1('touchMove', id, { x, y }); };
const up = async (id) => { const p = fingers.get(id); if (!p) return; fingers.delete(id); await send1('touchEnd', id, p); };
const T = (fn, ...a) => page.evaluate(fn, ...a);
const releaseAll = async () => { for (const id of [...fingers.keys()]) await up(id); };
const ready = async (x = 1.5, z = 30, yaw = Math.PI) => { await releaseAll(); await T(([x, z, yaw]) => T.ready(x, z, yaw), [x, z, yaw]); };
const joy = await T(() => T.btn('joy'));
const R = joy.r * 0.62;
// joystick: dedo 1 na direção (x direita, y para cima), magnitude 0..1
const joyHold = async (x, y, m = 1) => { const px = joy.x + x * R * m * 1.2, py = joy.y - y * R * m * 1.2; if (fingers.has(1)) await move(1, px, py); else { await down(1, joy.x, joy.y); await move(1, px, py); } };
const tap = async (id) => { const b = await T((id) => T.btn(id), id); await down(2, b.x, b.y); await T(() => T.step(2)); await up(2); };
const shot = async (n) => { await page.evaluate(() => { const g = window.__game; g.hud.update(0.016, { actor: g.player, camera: g.R.camera, combat: g.combat, boss: g.boss, interactables: g.arena.interactables, camYaw: g.cam.yaw }); g.R.render(); }); await page.screenshot({ path: path.join(out, n) }); };

const Rz = { scenarios: {}, checks: [], errors: errs };
const check = (name, ok, info) => { Rz.checks.push({ name, ok: !!ok, info }); log(`${ok ? 'OK  ' : 'FALHA'} ${name} ${JSON.stringify(info)}`); };
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const want = (k) => !ONLY || ONLY.includes(k);

log('treinamento');
await T(() => window.__game.startMode('training'));
await ready();
// EVAL=arquivo.js: avalia um script de depuração no jogo (com o auxiliar T) e imprime o resultado
if (process.env.EVAL) console.error('EVAL ' + JSON.stringify(await page.evaluate(fs.readFileSync(process.env.EVAL, 'utf8'))));

// ---------- 1) trava de mira + joystick ----------
if (want('lock')) {
  log('cenário: trava + joystick');
  const S = {};
  // x=-0,5: a trava escolhe o boneco à frente (0, 4) e o caminho até ele não passa pelo gelo (x 4,5–11,5)
  await ready(-0.5, 21);
  await joyHold(0, 1);
  S.free = await T(() => T.run(60));
  await tap('lock'); await T(() => T.step(25));
  S.lockInfo = await T(() => { const L = window.__game.player.lock; return { ...T.st(), target: T.nearestEnemy(), lockPos: L ? [+L.center.x.toFixed(1), +L.center.z.toFixed(1)] : null }; });
  S.fwd = await T(() => T.run(60));
  // cada direção: 20 quadros para inverter a inércia (o Vanguard leva ~0,3 s para parar e ~0,4 s para acelerar)
  const dirRun = async (x, y) => { await joyHold(x, y); await T(() => T.step(20)); return T(() => T.run(45)); };
  S.right = await dirRun(1, 0);
  S.left = await dirRun(-1, 0);
  S.back = await dirRun(0, -1);
  S.diag = await dirRun(0.7, 0.7);
  S.fwd2 = await dirRun(0, 1);
  await shot('c_lock_fwd.png');
  // encostado no alvo: ainda precisa conseguir recuar e circular
  S.toContact = await T(() => T.run(240));
  await joyHold(0, -1); S.backOff = await T(() => T.run(60));
  await joyHold(1, 0); S.circle = await T(() => T.run(60));
  S.lockAfter = await T(() => T.st());
  check('trava escolhe o alvo à frente (boneco em 0, 4)', S.lockInfo.lockPos && Math.abs(S.lockInfo.lockPos[0]) < 1 && Math.abs(S.lockInfo.lockPos[1] - 4) < 1.5, S.lockInfo.lockPos);
  Rz.scenarios.lock = S;
  check('livre: joystick para frente move', S.free.fwd > 3, S.free);
  check('trava ativa (botão TRAVA com o joystick seguro)', S.lockInfo.lock && S.lockInfo.locked && S.lockInfo.move.active, S.lockInfo);
  check('travado: frente anda para frente', S.fwd.fwd > 3, S.fwd);
  check('travado: pernas animam para frente', S.fwd.steps.L + S.fwd.steps.R >= 3, S.fwd.steps);
  check('travado: direita anda para a direita', S.right.side > 2, S.right);
  check('travado: esquerda anda para a esquerda', S.left.side < -2, S.left);
  check('travado: trás anda para trás', S.back.fwd < -2, S.back);
  check('travado: diagonal anda na diagonal', S.diag.fwd > 1 && S.diag.side > 1, S.diag);
  check('travado: testes de direção fora do gelo', [S.fwd, S.right, S.left, S.back, S.diag, S.fwd2].every((r) => !r.mats.ice), [S.fwd, S.right, S.left, S.back, S.diag, S.fwd2].map((r) => r.mats));
  check('travado: frente de novo', S.fwd2.fwd > 2.5, S.fwd2);
  check('travado encostado no alvo: recua', S.backOff.fwd < -2, S.backOff);
  check('travado encostado no alvo: circula', S.circle.dist > 2, S.circle);
  // alvo voando acima (drone): a direção do alvo não pode substituir a do joystick
  await ready();
  await T(() => { const g = window.__game, a = g.player, d = g._spawnDrone(0); d.pos.set(a.S.pos.x, 4.2, a.S.pos.z - 5); d.prev.copy(d.pos); d.tick = () => { d.lockPoint.copy(d.pos); for (const h of d.hurt) h.c.copy(d.pos); }; d.lockPoint.copy(d.pos); window.__testDrone = d; });
  await tap('lock'); await T(() => T.step(25));
  S.droneLock = await T(() => ({ ...T.st(), drone: window.__game.player.lock === window.__testDrone }));
  await joyHold(0, 1); S.droneFwd = await T(() => T.run(60));
  await joyHold(1, 0); S.droneRight = await T(() => T.run(60));
  await releaseAll(); await tap('lock');
  await T(() => { const g = window.__game, d = window.__testDrone; g.combat.remove(d); d.dispose(); g.enemies.splice(g.enemies.indexOf(d), 1); window.__testDrone = null; });
  check('drone acima travado', S.droneLock.drone, S.droneLock);
  check('drone travado: frente anda', S.droneFwd.fwd > 3, S.droneFwd);
  check('drone travado: direita anda', S.droneRight.side > 2, S.droneRight);
  await releaseAll(); await T(() => { const a = window.__game.player; if (a.lock) { a.lock = null; a.lockAcq = 0; } });
  // teclado: W + T
  await ready();
  await page.keyboard.down('KeyW'); await T(() => T.step(30)); await page.keyboard.press('KeyT');
  S.kbLocked = await T(() => T.run(150)); await page.keyboard.up('KeyW');
  check('teclado: W com trava move', S.kbLocked.dist > 3, S.kbLocked);
  await page.keyboard.press('KeyT'); await T(() => T.step(2));
}

// ---------- 2) dash e pernas ----------
if (want('dash')) {
  log('cenário: dash');
  const S = {};
  // after: quadros medidos depois do dash (travado, o alvo fica a ~8 m e encostar nele encerra a passada de propósito)
  const dashCase = async (label, how, afterN = 150) => {
    await ready();
    await joyHold(0, 1);
    const before = await T(() => T.run(60));
    await how();
    const during = await T(() => T.run(28));
    const after = await T((n) => T.run(n), afterN);
    await up(1);
    await T(() => window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 77, pointerType: 'touch', bubbles: true })));
    const settle = await T(() => T.run(60));
    S[label] = { before, during, after, settle };
    check(`${label}: corre antes`, before.steps.L + before.steps.R >= 2, before.steps);
    check(`${label}: dash aconteceu`, during.maxSpeed > 9 || during.dist > 3, during);
    const minSteps = afterN >= 150 ? 3 : 2;
    check(`${label}: pernas voltam a andar após o dash`, after.steps.L >= minSteps && after.steps.R >= minSteps && after.movingFrac > 0.8, after);
    check(`${label}: continua andando após o dash`, after.dist > afterN * 0.04, after);
    check(`${label}: as duas pernas fazem passada completa (amplitude > 0,6 m)`, after.amp.L > 0.6 && after.amp.R > 0.6, after.amp);
    check(`${label}: nenhum pé preso esticado (afastamento < 1,1 m)`, after.maxOff < 1.1, after.maxOff);
    check(`${label}: pose de dash (pés não arrastados no limite)`, during.maxOff < 1.1, during.maxOff);
    check(`${label}: para ao soltar`, settle.avgSpeed < 3 && settle.mode === 'ground', settle);
  };
  await dashCase('dash botão', async () => { await tap('dash'); });
  await dashCase('dash gesto', async () => {
    await releaseAll();
    // gesto opcional (desligado por padrão): polegar parado no centro >= 140 ms e então empurrão até a borda
    await T(([jx, jy, r]) => new Promise((res) => {
      const g = window.__game, el = g.hud.C.joy, id = 77; g.settings.dashGesture = true;
      const ev = (t, x, y) => new PointerEvent(t, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: true });
      // na mesma tarefa: no navegador de teste (renderização por software) um setTimeout de 30 ms leva ~300 ms
      el.dispatchEvent(ev('pointerdown', jx, jy));
      const t0 = performance.now(); while (performance.now() - t0 < 170) { /* polegar parado no centro */ }
      window.dispatchEvent(ev('pointermove', jx + 1, jy));
      window.dispatchEvent(ev('pointermove', jx, jy - r * 0.6));
      window.dispatchEvent(ev('pointermove', jx, jy - r * 1.3)); res();
    }), [joy.x, joy.y, R]);
    S.gestureDash = await T(() => { const g = window.__game; g.settings.dashGesture = false; return { pressed: !!g.input.edges.has('dash'), dir: g.input.dashDir }; });
  });
  await dashCase('dash travado', async () => { await tap('lock'); await T(() => T.step(30)); await tap('dash'); }, 70);
  await tap('lock'); await T(() => T.step(2));
  // dash parado (para trás) e dashes seguidos
  await ready();
  await tap('dash'); S.backdash = await T(() => T.run(40));
  S.backdashAfter = await T(() => T.run(60));
  check('dash parado: volta a ficar de pé com pés plantados', S.backdashAfter.mode === 'ground' && S.backdashAfter.avgSpeed < 2, S.backdashAfter);
  await ready(1.5, 34);
  await joyHold(0, 1);
  for (let i = 0; i < 3; i++) { await tap('dash'); await T(() => T.step(40)); }
  S.multiAfter = await T(() => T.run(120));
  check('3 dashes seguidos: pernas andam depois', S.multiAfter.steps.L >= 2 && S.multiAfter.steps.R >= 2 && S.multiAfter.dist > 5, S.multiAfter);
  // dash no ar
  await ready(1.5, 30);
  await joyHold(0, 1); await T(() => T.step(30));
  await tap('jump'); await T(() => T.step(14)); S.airState = await T(() => T.st()); await tap('dash'); await T(() => T.step(60));
  S.airAfter = await T(() => T.run(120));
  check('dash no ar: pernas andam depois de aterrissar', S.airAfter.steps.L >= 2 && S.airAfter.steps.R >= 2 && S.airAfter.dist > 5, S.airAfter);
  await up(1);
  // teclado: Shift
  await ready();
  await page.keyboard.down('KeyW'); await T(() => T.step(40)); await page.keyboard.press('ShiftLeft'); await T(() => T.step(28));
  S.kbAfter = await T(() => T.run(120)); await page.keyboard.up('KeyW');
  check('teclado: pernas andam após Shift', S.kbAfter.steps.L >= 3 && S.kbAfter.steps.R >= 3, S.kbAfter);
  await shot('c_dash_after.png');
  Rz.scenarios.dash = S;
}

// ---------- 3) ações em movimento ----------
if (want('actions')) {
  log('cenário: ações em movimento');
  const S = {};
  const act = async (label, how, settleTicks = 70) => {
    await ready();
    await joyHold(0, 1); await T(() => T.step(40));
    await how();
    await T((n) => T.step(n), settleTicks);
    const after = await T(() => T.run(120));
    S[label] = after;
    check(`${label}: anda e pernas animam depois`, after.dist > 4 && after.steps.L >= 2 && after.steps.R >= 2 && after.amp.L > 0.5 && after.amp.R > 0.5 && after.maxOff < 1.1, after);
  };
  await act('pulo', async () => { await tap('jump'); }, 80);
  await act('ataque leve', async () => { await tap('atk'); });
  await act('combo 3 ataques', async () => { for (let i = 0; i < 3; i++) { await tap('atk'); await T(() => T.step(14)); } }, 80);
  await act('ataque pesado (segurar)', async () => { const b = await T(() => T.btn('atk')); await down(2, b.x, b.y); await T(() => T.step(50)); await up(2); }, 90);
  await act('defesa (segurar/soltar)', async () => { const b = await T(() => T.btn('def')); await down(2, b.x, b.y); await T(() => T.step(40)); await up(2); });
  await act('mira liga/desliga', async () => { await tap('aim'); await T(() => T.step(40)); await tap('aim'); });
  await act('troca de arma', async () => { await T(() => window.__game.input.press('swap')); }, 80);
  await act('troca de volta', async () => { await T(() => window.__game.input.press('w1')); }, 80);
  await act('habilidade', async () => { await tap('ab'); }, 90);
  // tiro com o fuzil enquanto anda e trava
  await act('fuzil + trava + tiro', async () => { await T(() => window.__game.input.press('w2')); await T(() => T.step(60)); await tap('lock'); const b = await T(() => T.btn('atk')); await down(2, b.x, b.y); await T(() => T.step(40)); await up(2); await tap('lock'); await T(() => window.__game.input.press('w1')); }, 80);
  await up(1);
  Rz.scenarios.actions = S;
}

// ---------- 4) empurrar caixas ----------
if (want('props')) {
  log('cenário: empurrar a pilha de caixas');
  const crates = () => T(() => window.__game.world.bodies.filter((b) => b.matName === 'wood').map((b) => ({ x: +b.pos.x.toFixed(3), y: +b.pos.y.toFixed(3), z: +b.pos.z.toFixed(3), v: +b.vel.length().toFixed(2), sl: b.sleeping, ok: [b.pos.x, b.pos.y, b.pos.z].every(Number.isFinite) })));
  await ready(-3.85, 28.5);
  const c0 = await crates();
  await joyHold(0, 1);
  let vmax = 0;
  const push = await T(() => { let vm = 0; const r = T.run(200); for (const b of window.__game.world.bodies) vm = Math.max(vm, b.vel.length()); return { ...r, vm }; });
  vmax = push.vm;
  await up(1); await joyHold(0, -1); const back = await T(() => T.run(60)); await up(1);
  await T(() => T.step(300));
  const c1 = await crates();
  const moved = Math.max(...c1.map((c, i) => Math.hypot(c.x - c0[i].x, c.z - c0[i].z)));
  Rz.scenarios.props = { c0, c1, push, back, moved };
  check('caixas: pilha parada fica de pé (de cima em y≈1,5)', c0.filter((c) => c.y > 1.4).length === 3 && c0.every((c) => c.ok), c0);
  check('caixas: robô empurra a pilha', moved > 0.2, { moved: +moved.toFixed(2) });
  check('caixas: pernas andam enquanto empurra', push.steps.L >= 2 && push.steps.R >= 2, push.steps);
  check('caixas: sem explosão de velocidade', vmax < 15, { vmax: +vmax.toFixed(2) });
  check('caixas: nenhuma afunda no chão ou em outra', c1.every((c) => c.ok && c.y > 0.45) && c1.every((a, i) => c1.every((b, j) => i === j || Math.abs(a.x - b.x) > 0.9 || Math.abs(a.y - b.y) > 0.9 || Math.abs(a.z - b.z) > 0.9)), c1);
  check('caixas: param e dormem depois', c1.every((c) => c.sl || c.v < 0.2), c1.map((c) => c.v));
  check('caixas: robô recua depois de empurrar', back.fwd < -1.5, back);
  // bloco de pedra de 1400 kg (não se move com 9 kN): andar contra ele não pode deixar perna esticada
  await ready(-6, 36.2);
  const blk0 = await T(() => { const b = window.__game.world.bodies.find((b) => b.mass === 1400); return [b.pos.x, b.pos.z]; });
  await joyHold(0, 1);
  const wall = await T(() => T.run(150));
  await up(1);
  const blk1 = await T(() => { const b = window.__game.world.bodies.find((b) => b.mass === 1400); return [b.pos.x, b.pos.z]; });
  Rz.scenarios.props.wall = wall;
  check('bloco pesado: robô para contra ele', wall.dist < 3 && Math.hypot(blk1[0] - blk0[0], blk1[1] - blk0[1]) < 0.6, { dist: wall.dist, blk0, blk1 });
  check('bloco pesado: empurrando parado, nenhuma perna esticada (afastamento < 1,1 m)', wall.maxOff < 1.1, wall);
}

// ---------- 4b) desarmado: combo de 6 golpes (Bíblia cap. 17) ----------
if (want('unarmed')) {
  log('cenário: desarmado');
  await ready(1.5, 30);
  await page.keyboard.press('Digit4'); await T(() => T.step(45));
  const sw = await T(() => { const a = window.__game.player; return { wi: a.wi, unarmed: !!a.weapon.unarmed, inHand: a.weapons.filter((w) => w.inHand).length, act: a.act && a.act.kind }; });
  await T(() => { const a = window.__game.player; window.__strikes = []; const o = a._startStrike.bind(a); a._startStrike = (d) => { window.__strikes.push([a.time, d.id]); o(d); }; });
  await page.keyboard.down('KeyJ'); await T(() => T.step(70)); await page.keyboard.up('KeyJ'); await T(() => T.step(60));
  const hold = await T(() => { const a = window.__game.player, A = a.anim, s = window.__strikes; return { strikes: s.map((x) => x[1]), gaps: s.slice(1).map((x, i) => Math.round((x[0] - s[i][0]) * 60)), feet: ['L', 'R'].map((k) => A.feet[k].planted && !A.feet[k].kick && !A.feet[k].ret), act: a.act && a.act.kind, mode: a.S.mode }; });
  await T(() => { window.__strikes.length = 0; });
  await joyHold(0, 1); await T(() => T.step(20));
  await page.keyboard.down('KeyJ'); const walk = await T(() => T.run(90)); await page.keyboard.up('KeyJ');
  walk.n = await T(() => window.__strikes.length);
  await up(1); await T(() => T.step(60));
  const walkEnd = await T(() => { const A = window.__game.player.anim; return ['L', 'R'].map((k) => A.feet[k].planted && !A.feet[k].kick && !A.feet[k].ret); });
  // defesa cancela só a recuperação; volta para a lâmina
  await page.keyboard.press('Digit1'); await T(() => T.step(60));
  const back = await T(() => { const a = window.__game.player; return { wi: a.wi, def: a.weapon.def.id, inHand: a.weapon.inHand }; });
  Rz.scenarios.unarmed = { sw, hold, walk, walkEnd, back };
  check('desarmado: tecla 4 troca para punhos sem arma na mão', sw.wi === 3 && sw.unarmed && sw.inHand === 0 && !sw.act, sw);
  check('desarmado: ordem do combo do Vanguard', hold.strikes.slice(0, 7).join() === 'soco_e,soco_d,chute_lat,cruzado,chute_fr,hidraulico,soco_e', hold.strikes);
  check('desarmado: cadência 6+3 (7 a 9 ticks entre golpes)', hold.gaps.length >= 6 && hold.gaps.every((g) => g >= 7 && g <= 9), hold.gaps);
  check('desarmado: após o combo os dois pés voltam a apoiar', hold.feet.every(Boolean) && !hold.act && hold.mode === 'ground', hold);
  check('desarmado: anda enquanto golpeia (pernas não param)', walk.dist > 2 && walk.steps.L + walk.steps.R >= 3 && walk.n >= 6, { dist: walk.dist, steps: walk.steps, n: walk.n });
  check('desarmado: pés apoiados depois de golpear andando', walkEnd.every(Boolean), walkEnd);
  check('desarmado: volta para a lâmina (tecla 1)', back.wi === 0 && back.def === 'lamina' && back.inHand, back);
}

// ---------- 4b2) defesa perfeita, contra-ataque e emote (Bíblia cap. 19, 20) ----------
if (want('parry')) {
  log('cenário: defesa perfeita e contra-ataque');
  await ready(0, 5.6, Math.PI);
  await page.keyboard.press('Digit4'); await T(() => T.step(40));
  await T(() => { const g = window.__game, a = g.player; window.__pe = []; const o = a.events.push.bind(a.events); a.events.push = (...e) => { for (const x of e) if (/parry|counter|strikeHit|hurt/.test(x.type)) window.__pe.push([a.tk, x.type, x.v || x.kind || x.name || '', a.parryArm, a.lastPressTk, a.S.defending]); return o(...e); }; window.__dm = g.enemies.find((e) => e.isDummy && Math.abs(e.base.z - 4) < 0.1 && Math.abs(e.base.x) < 0.1); window.__dm.ramCd = 0; window.__dmHp0 = window.__dm.hp; });
  // guarda perto do alvo: ele ataca com o aríete (aviso de 36 ticks)
  await page.keyboard.down('KeyC');
  const tele = await T(() => { let n = 0; while (!window.__dm.swing && n < 240) { T.step(1); n++; } return { n, f: window.__dm.swing ? window.__dm.swing.f : null }; });
  await page.keyboard.up('KeyC'); await T(() => T.step(1));
  // nova pressão ~3 ticks antes do contato real (o aríete estende do F36 e toca o robô por volta do F40)
  await T(() => { const w = window.__dm.swing; let n = 0; while (w && w.f < 37 && n < 60) { T.step(1); n++; } });
  const pre = await T(() => ({ f: window.__dm.swing && window.__dm.swing.f, tk: window.__game.player.tk }));
  await page.keyboard.down('KeyC'); await T(() => T.step(8)); await page.keyboard.up('KeyC'); await T(() => T.step(1));
  const par = await T(() => { const a = window.__game.player; return { pre: 0, ev: window.__pe.slice(), tok: !!a.counterTok, hud: a.hud().counter, hp: +a.sys.hp.toFixed(1) }; });
  await page.keyboard.press('KeyJ'); await T(() => T.step(30));
  const ctr = await T(() => ({ ev: window.__pe.slice(), dmg: +(window.__dmHp0 - window.__dm.hp).toFixed(1), act: window.__game.player.act && window.__game.player.act.kind }));
  // emote: G inicia "Venha enfrentar"; mover cancela no mesmo tick
  await T(() => T.step(60));
  await page.keyboard.press('KeyG'); await T(() => T.step(20));
  const emo = await T(() => { const a = window.__game.player; return { act: a.act && a.act.kind, name: a.act && a.act.name }; });
  await page.keyboard.down('KeyW'); await T(() => T.step(2)); await page.keyboard.up('KeyW');
  const emoEnd = await T(() => { const a = window.__game.player; return { act: a.act && a.act.kind, cd: +a.emoteCd.toFixed(1) }; });
  await T(() => T.step(30));
  Rz.scenarios.parry = { tele, par, ctr, emo, emoEnd };
  check('alvo de treino ataca quem fica em guarda perto (aviso)', tele.f != null, tele);
  check('defesa perfeita: aparo registrado e oportunidade aberta', par.ev.some((e) => e[1] === 'parry') && par.tok && par.hud && par.hud.ok, { ...par, pre });
  check('contra-ataque: Reversão Mecânica acerta o alvo (soco + chute)', ctr.ev.some((e) => e[1] === 'counter' && e[2] === 'unarmed') && ctr.ev.filter((e) => e[1] === 'strikeHit').length >= 2 && ctr.dmg > 0, ctr);
  check('emote: G inicia "Venha enfrentar"', emo.act === 'emote' && emo.name === 'venha_enfrentar', emo);
  check('emote: movimento cancela no mesmo tick, recarga de 15 s', emoEnd.act !== 'emote' && emoEnd.cd > 13, emoEnd);
  await page.keyboard.press('Digit1'); await T(() => T.step(60));
}

// ---------- 4b2) finalização: Protocolo de Desativação (Bíblia cap. 21; ficha G) ----------
if (want('finisher')) {
  log('cenário: finalização');
  const setup = async (x, z, hp, wkey) => {
    await ready(x, z, Math.PI);
    await page.keyboard.press(wkey); await T(() => T.step(70));
    await T(([hp]) => { const g = window.__game, a = g.player; window.__fe = []; if (!a.__finHook) { a.__finHook = true; const o = a.events.push.bind(a.events); a.events.push = (...e) => { for (const x of e) if (/finisher|strikeHit|swapLock/.test(x.type)) window.__fe.push([a.tk, x.type, x.name || x.phase || x.why || '', a.act ? Math.round(a.act.frame) : -1]); return o(...e); }; }
      const dm = window.__dm = g.enemies.filter((e) => e.isDummy).sort((p, q) => p.base.distanceTo(a.S.pos) - q.base.distanceTo(a.S.pos))[0];
      dm.swing = null; dm.ramCd = 99; dm.replyT = -1; dm.hp = hp; }, [hp]);
    await T(() => T.step(2));
  };
  // alvo saudável: sem FINALIZAR
  await setup(0, 5.4, 600, 'Digit4');
  const healthy = await T(() => { const a = window.__game.player; return { fin: !!a.finishTarget, int: a.hud().interact }; });
  // HP crítico (10%): INTERAGIR vira FINALIZAR; executa desarmado
  await T(() => { window.__dm.hp = 60; T.step(2); });
  const cand = await T(() => { const a = window.__game.player; return { fin: !!a.finishTarget, int: a.hud().interact, dist: +a._targetDist(window.__dm).toFixed(2) }; });
  await page.keyboard.press('KeyF');
  const run = await T(() => {
    const a = window.__game.player, dm = window.__dm, b = a.rig.bones, out = { maxJump: 0, frames: {}, plate: {}, steps: 0 };
    const sock = (n) => dm.finisherSocket(n, new (a.S.pos.constructor)());
    let prev = a.S.pos.clone(), n = 0;
    while (n < 260) {
      T.step(1); n++;
      const p = a.S.pos; out.maxJump = Math.max(out.maxJump, Math.hypot(p.x - prev.x, p.z - prev.z)); prev.copy(p);
      const f = a.act && a.act.kind === 'finisher' ? Math.round(a.act.frame) : null;
      if (f === 44) out.frames.punchL = +b.hand_L.getWorldPosition(new (p.constructor)()).distanceTo(sock('front_l')).toFixed(2);
      if (f === 59) out.frames.punchR = +b.hand_R.getWorldPosition(new (p.constructor)()).distanceTo(sock('front_r')).toFixed(2);
      if (f === 99) out.frames.kick = +b.foot_R.getWorldPosition(new (p.constructor)()).distanceTo(sock('kick')).toFixed(2);
      if (f === 157) out.plate.pull = +dm.pull.toFixed(2);
      if (f === 150) { out.frames.grab = +b.hand_L.getWorldPosition(new (p.constructor)()).distanceTo(sock('plate')).toFixed(2); }
      if (f === 170) out.plate.held = !!(dm.plateFree && dm.plateFree.held);
      if (f === 32) out.frames.dist32 = +Math.hypot(dm.base.x - p.x, dm.base.z - p.z).toFixed(2);
      if (f === 110) out.frames.sag = +dm.sag.toFixed(3);
      if (f === 215) out.plate.dropped = !!(dm.plateFree && !dm.plateFree.held);
    }
    out.ev = window.__fe.slice(); out.alive = dm.alive; out.hp = dm.hp; out.shut = dm.shutT; out.act = a.act && a.act.kind; out.res = !!dm.finisherBy;
    out.plateRest = !!(dm.plateFree && dm.plateFree.rest); out.unarmed = a.S.unarmed;
    return out;
  });
  // armado (fuzil): a arma vai ao encaixe e volta; abortar antes do commit libera o alvo com o HP real
  await T(() => T.step(400));   // o alvo se reergue
  await setup(0, 5.4, 60, 'Digit2');
  await page.keyboard.press('KeyF');
  const armed = await T(() => { const a = window.__game.player; let n = 0, mid = null; while (n < 260) { T.step(1); n++; if (a.act && Math.round(a.act.frame) === 80) mid = { inHand: a.weapon.inHand, unarmed: a.S.unarmed }; } return { mid, inHand: a.weapon.inHand, ev: window.__fe.slice(), alive: window.__dm.alive }; });
  await T(() => T.step(400));
  await setup(0, 5.4, 60, 'Digit4');
  await page.keyboard.press('KeyF');
  const abort = await T(() => {
    const g = window.__game, a = g.player, dm = window.__dm; let n = 0;
    while (n < 70) { T.step(1); n++; }
    const hp0 = dm.hp;
    g.combat.deliver(a, { damage: 40, stab: 45, dir: a.forward().negate(), point: a.center.clone(), kind: 'impact', team: 'enemy', owner: null, hitId: 'teste_abort' });
    T.step(2);
    return { ev: window.__fe.slice(), act: a.act && a.act.kind, alive: dm.alive, hp: dm.hp, hp0, res: !!dm.finisherBy, mode: a.S.mode };
  });
  await T(() => T.step(120));
  if (process.env.FIN_SHOTS) {   // quadros-chave renderizados (validação visual; câmera do jogo)
    await T(() => T.step(300));
    await setup(0, 5.4, 60, 'Digit4');
    await page.keyboard.press('KeyF'); await T(() => T.step(1));
    for (const fr of process.env.FIN_SHOTS.split(',').map(Number)) {
      await T(([fr]) => { const g = window.__game, a = g.player; let n = 0; while (a.act && a.act.kind === 'finisher' && a.act.frame < fr && n < 300) { T.step(1); n++; } }, [fr]);
      await shot(`fin_${String(fr).padStart(3, '0')}.png`);
    }
  }
  Rz.scenarios.finisher = { healthy, cand, run, armed, abort };
  const hits = run.ev.filter((e) => e[1] === 'strikeHit').length;
  check('finalização: alvo saudável não oferece FINALIZAR', !healthy.fin && healthy.int !== 'FINALIZAR', healthy);
  check('finalização: HP <= 12% a até 2 m mostra FINALIZAR', cand.fin && cand.int === 'FINALIZAR', cand);
  check('finalização: aproximação por passos (sem teleporte) e distância ideal', run.maxJump < 0.08 && Math.abs(run.frames.dist32 - 0.95) < 0.2, { maxJump: run.maxJump, dist32: run.frames.dist32 });
  check('finalização: socos, chute e golpe hidráulico por contato real; commit destrói uma vez', hits >= 4 && run.ev.filter((e) => e[1] === 'finisherCommit').length === 1 && !run.alive && run.shut >= 0, { hits, ev: run.ev });
  check('finalização: mãos/pé alcançam os pontos do alvo (IK)', run.frames.punchL < 0.2 && run.frames.punchR < 0.2 && run.frames.kick < 0.3 && run.frames.grab < 0.16, run.frames);
  check('finalização: placa tracionada, arrancada, segura e solta', run.plate.pull > 0.3 && run.plate.held && run.plate.dropped, run.plate);
  check('finalização: termina em guarda e libera a reserva', run.act == null && !run.res, { act: run.act, res: run.res });
  check('finalização armada: arma ao encaixe e de volta à mão', armed.mid && !armed.mid.inHand && armed.mid.unarmed && armed.inHand && !armed.alive && armed.ev.filter((e) => e[1] === 'swapLock').length >= 2, armed);
  check('finalização: impacto forte antes do commit aborta, alvo vivo com HP real e reserva liberada', abort.ev.some((e) => e[1] === 'finisherAbort') && abort.alive && abort.hp >= 1 && abort.hp <= abort.hp0 && !abort.res, abort);
  await page.keyboard.press('Digit1'); await T(() => T.step(60));
}

// ---------- 4c) armas: cargas, cadência e recarga (Bíblia cap. 18) ----------
if (want('reload')) {
  log('cenário: cargas e recarga');
  await ready(1.5, 30);
  await page.keyboard.press('Digit1'); await T(() => T.step(60));
  // cenários anteriores gastam cargas: começa com tudo cheio
  await T(() => { for (const w of window.__game.player.weapons) if (w.def.ammo) { w.ammo = w.def.ammo; w.reloadF = null; w.reloadPhase = null; } });
  await T(() => { const a = window.__game.player; window.__ev = []; const o = a.events.push.bind(a.events); a.events.push = (...e) => { for (const x of e) if (/swing|fire|reload/.test(x.type)) window.__ev.push([Math.round(a.time * 60), x.type, x.phase || x.kind || x.name]); return o(...e); }; });
  await page.keyboard.down('KeyJ'); await T(() => T.step(150)); await page.keyboard.up('KeyJ'); await T(() => T.step(10));
  const blade = await T(() => { const a = window.__game.player, ev = window.__ev.filter((e) => e[1] === 'swing'); return { n: ev.length, gaps: [...new Set(ev.slice(1).map((e, i) => e[0] - ev[i][0]))], ammo: a.weapons[0].ammo }; });
  await page.keyboard.press('KeyJ'); await T(() => T.step(40));
  const mid = await T(() => { const a = window.__game.player; return { act: a.act && a.act.kind, ammo: a.weapons[0].ammo, phase: a.weapons[0].reloadPhase }; });
  // troca no meio da recarga: preserva fase, cargas não voltam
  await page.keyboard.press('Digit2'); await T(() => T.step(70));
  const swapped = await T(() => { const a = window.__game.player; return { wi: a.wi, bladeAmmo: a.weapons[0].ammo, bladePhase: a.weapons[0].reloadPhase, rifleAmmo: a.weapons[1].ammo }; });
  await page.keyboard.press('Digit1'); await T(() => T.step(70));
  await page.keyboard.press('KeyJ'); await T(() => T.step(80));
  const done = await T(() => { const a = window.__game.player, r = window.__ev.filter((e) => e[1] === 'reload'); return { ammo: a.weapons[0].ammo, act: a.act && a.act.kind, phases: r.map((e) => e[2]), cells: a.weapons.map((w) => w.cellAt) }; });
  Rz.scenarios.reload = { blade, mid, swapped, done };
  check('lâmina: 12 cortes até esgotar, um a cada 9 ticks', blade.n === 12 && blade.gaps.length === 1 && blade.gaps[0] === 9 && blade.ammo === 0, blade);
  check('lâmina vazia: ATAQUE inicia a recarga', mid.act === 'reload' && mid.ammo === 0 && !!mid.phase, mid);
  check('troca no meio da recarga: cargas não voltam, fase preservada, fuzil intacto', swapped.wi === 1 && swapped.bladeAmmo === 0 && !!swapped.bladePhase && swapped.rifleAmmo === 24, swapped);
  check('recarga retomada termina com 12 cargas (READY uma vez)', done.ammo === 12 && done.phases.filter((p) => p === 'READY').length === 1 && done.phases.includes('retoma'), done);
  check('células de volta às armas (sem duplicar)', done.cells.every((c) => c === 'weapon' || c == null), done.cells);
}

// ---------- 6) queda e recuperação contextual (cap. 05) ----------
if (want('recovery')) {
  log('cenário: recuperação contextual');
  const knock = (x, z, yaw, dir, opts = {}) => T(([x, z, yaw, dir, opts]) => {
    const g = window.__game, a = g.player, S = a.S, V = S.pos.constructor;
    T.ready(1.5, 30, yaw);
    const h = g.world.raycast(new V(x, 6, z), new V(0, -1, 0), 10, { ignore: (c) => c.tag === 'actor' });
    // piso frágil temporário (material de destroço, abaixo da carga de apoio): nenhum apoio firme ao alcance das mãos
    const frag = opts.fragile ? g.world.addBox(new V(x, 0.05, z), new V(2.6, 0.05, 2.6), { material: 'debris' }) : null;
    S.pos.set(x, frag ? 0.12 : h ? h.point.y + 0.02 : 0.02, z); S.vel.set(0, 0, 0); a.anim.initialized = false; T.step(12);
    if (opts.leg) a.sys.condition['perna_' + opts.leg] = 10;
    const ev = []; const evs = a.events; const push0 = evs.push.bind(evs);
    evs.push = (...e) => { for (const x of e) if (['recoverStart', 'recovered', 'supportTest', 'recoverCrawl', 'knockdown'].includes(x.type)) ev.push({ ...x, pos: undefined, point: undefined }); return push0(...e); };
    a._knockdown(new V(dir[0], 0, dir[1]).normalize(), opts.st || 60, { point: a.center.clone(), launch: opts.launch ?? 2.5 });
    if (opts.soft) a.rd.start(new V(dir[0] * opts.soft, 0.4, dir[1] * opts.soft), [], 0.5);   // tropeço: queda no lugar
    const P = (o) => [o.x, o.y, o.z].every(Number.isFinite);
    const pel = a.rig.bones.pelvis, hb = { L: a.rig.bones.hand_L, R: a.rig.bones.hand_R }, fb = { L: a.rig.bones.foot_L, R: a.rig.bones.foot_R };
    const r = { ticks: 0, recT: null, maxJump: 0, nan: false, handErr: 0, handSlide: 0, lockN: 0, legBack: null, thrust: 0, supY: {}, minFoot: 9, rejectedOnHand: false, kinds: {} };
    const prev = new V(), tmp = new V(), hp = { L: null, R: null };
    let started = false, recF = 0;
    for (let i = 0; i < 900; i++) {
      T.step(1);
      r.ticks++;
      const R = a.anim.recovery;
      if (S.mode === 'recover' && R) {
        if (!started) { started = true; r.ctx = R.ctx.kind; r.cls = R.cls; r.slope = +(R.ctx.slope / Math.PI * 180).toFixed(1); r.crawl = 0; r.wall = !!R.wall; r.y0 = +R.origin.y.toFixed(2); pel.getWorldPosition(prev); }
        recF++;
        pel.getWorldPosition(tmp); r.maxJump = Math.max(r.maxJump, tmp.distanceTo(prev)); prev.copy(tmp);
        r.thrust = Math.max(r.thrust, a.anim.recoveryThrust || 0); if (R.weakStand) r.weakStand = true; if (R.frame >= 40 && !r.h40) r.h40 = ['lh', 'rh'].map((k) => R.sup[k] ? [R.sup[k].has, R.sup[k].weak, +R.sup[k].stepK.toFixed(2)] : null).concat([R.weak.L, R.weak.R, !!R.crawl && R.crawl.blocked, +R.frame.toFixed(1)]); if (R.crawl) r.crawl = R.crawl.cycles + (R.crawl.active ? 0.5 : 0);
        for (const s of ['L', 'R']) {
          const sp = R.sup[s === 'L' ? 'lh' : 'rh'];
          hb[s].getWorldPosition(tmp);
          if (!P(tmp)) r.nan = true;
          if (sp && sp.has && sp.stepK >= 1 && R.frame > 32 && R.frame < 44 && R.armDamaged !== s && !sp.weak) {
            r.handErr = Math.max(r.handErr, tmp.distanceTo(R.hT[s])); r.lockN++;
            if (hp[s]) { const dd = tmp.distanceTo(hp[s]); if (dd > r.handSlide) { r.handSlide = dd; r.slideAt = [s, +R.frame.toFixed(1), !!R.hold, +sp.stepK.toFixed(2)]; } } hp[s] = (hp[s] || new V()).copy(tmp);
            if (sp.col && sp.col.material && sp.col.material.support < a.ch.mass * 9.81 * 0.35 && !sp.weak) r.rejectedOnHand = true;
            r.supY['h' + s] = +sp.last.y.toFixed(2);
          } else hp[s] = null;
          const fs = R.sup[s === 'L' ? 'lf' : 'rf'];
          if (fs && fs.has) r.supY['f' + s] = +fs.last.y.toFixed(2);
        }
        if (opts.leg && R.frame > 68 && R.frame < 74 && r.legBack == null) {
          const sy = Math.sin(R.yaw), cy = Math.cos(R.yaw), o = (b) => { b.getWorldPosition(tmp); return (tmp.x - R.origin.x) * sy + (tmp.z - R.origin.z) * cy; };
          r.legBack = +(o(fb[opts.leg === 'L' ? 'R' : 'L']) - o(fb[opts.leg])).toFixed(2);
        }
      }
      if (started && S.mode === 'ground') { r.recT = recF; break; }
    }
    T.step(30);
    // chão sob a cápsula (raio 0,35): de pé na borda de um destroço também conta
    // mesma regra do controlador: face inclinada (normal.y < 0,55) não é chão; então vale o raio fino até o piso
    const IG = { ignore: (c) => c.tag === 'actor' };
    const gh = g.world.sphereCast(new V(S.pos.x, S.pos.y + 1.5, S.pos.z), new V(0, -1, 0), 0.35, 4, IG);
    const gy = gh && gh.normal.y > 0.55 ? S.pos.y + 1.5 - gh.dist - 0.35 : (() => { const hr = g.world.raycast(new V(S.pos.x, S.pos.y + 1.5, S.pos.z), new V(0, -1, 0), 4, IG); return hr ? hr.point.y : null; })();
    r.endGroundErr = gy != null ? +Math.abs(S.pos.y - gy).toFixed(3) : null;
    r.mode = S.mode; r.endPos = [+S.pos.x.toFixed(2), +S.pos.y.toFixed(2), +S.pos.z.toFixed(2)];
    r.maxJump = +r.maxJump.toFixed(3); r.handErr = +r.handErr.toFixed(3); r.handSlide = +r.handSlide.toFixed(3);
    r.events = ev.map((e) => e.type + (e.ctx ? ':' + e.ctx : '') + (e.why ? ':' + e.why + '/' + e.mat : ''));
    evs.push = push0;
    if (opts.leg) a.sys.condition['perna_' + opts.leg] = 100;
    if (frag) g.world.removeCollider(frag);
    return r;
  }, [x, z, yaw, dir, opts]);
  const C = {};
  C.chao = await knock(1.5, 30, Math.PI, [0, 1]);
  C.chaoFrente = await knock(1.5, 30, Math.PI, [0, -1]);
  C.rampa = await knock(-31, 21, -Math.PI / 2, [1, 0], { soft: 0.3 });
  C.escada = await knock(-38, 31.8, Math.PI, [0, 1], { soft: 0.3 });
  C.destrocos = await knock(-11.95, 40.68, Math.PI / 2, [-1, 0], { soft: 0.3 });
  C.perna = await knock(1.5, 30, Math.PI, [0, 1], { leg: 'L' });
  C.parede = await knock(-22, 25.5, Math.PI / 2, [1, 0], { soft: 0.3 });
  C.semApoio = await knock(1.5, 24, Math.PI, [0, 1], { soft: 0.3, fragile: true });
  // REC_SHOTS=1: capturas dos quadros-chave (rec_<caso>_<quadro>.png)
  if (process.env.REC_SHOTS) {
    for (const [name, x, z, yaw, dir, soft] of [['chao', 1.5, 30, Math.PI, [0, -1], 0], ['escada', -38, 31.8, Math.PI, [0, 1], 0.3], ['rampa', -31, 21, -Math.PI / 2, [1, 0], 0.3], ['destrocos', -11.95, 40.68, Math.PI / 2, [-1, 0], 0.3], ['parede', -22, 25.5, Math.PI / 2, [1, 0], 0.3]]) {
      await T(([x, z, yaw, dir, soft]) => {
        const g = window.__game, a = g.player, S = a.S, V = S.pos.constructor;
        T.ready(1.5, 30, yaw);
        const h = g.world.raycast(new V(x, 6, z), new V(0, -1, 0), 10, { ignore: (c) => c.tag === 'actor' });
        S.pos.set(x, h ? h.point.y + 0.02 : 0.02, z); S.vel.set(0, 0, 0); a.anim.initialized = false; T.step(12);
        a._knockdown(new V(dir[0], 0, dir[1]).normalize(), 50, { point: a.center.clone(), launch: 1.6 });
        if (soft) a.rd.start(new V(dir[0] * soft, 0.4, dir[1] * soft), [], 0.5);
      }, [x, z, yaw, dir, soft]);
      for (const f of [8, 24, 38, 56, 72, 90]) {
        const ok = await T((f) => { const a = window.__game.player; for (let i = 0; i < 700; i++) { T.step(1); const R = a.anim.recovery; if (a.S.mode === 'recover' && R && R.frame >= f && !(R.crawl && R.crawl.active)) return true; if (a.S.mode === 'ground' && i > 30) return false; } return false; }, f);
        if (ok) await shot(`rec_${name}_${String(f).padStart(2, '0')}.png`);
      }
    }
  }
  Rz.scenarios.recovery = C;
  for (const [k, r] of Object.entries(C)) log(`  ${k}: ${JSON.stringify(r)}`);
  const all = Object.values(C);
  check('recuperação: todas terminam em pé, sem NaN e no chão real (erro < 8 cm)', all.every((r) => r.mode === 'ground' && !r.nan && r.recT && r.endGroundErr != null && r.endGroundErr < 0.08), all.map((r) => [r.mode, r.recT, r.endGroundErr]));
  check('recuperação: pelve sem saltos (< 9 cm por quadro)', all.every((r) => r.maxJump < 0.09), all.map((r) => r.maxJump));
  check('recuperação: palma presa no apoio (erro < 12 cm, deslize < 2 cm/quadro; sem apoio firme = rasteja ou, cercado, levanta com apoio fraco)', all.every((r) => (r.lockN > 0 || r.crawl >= 1 || r.weakStand) && r.handErr < 0.12 && r.handSlide < 0.02), all.map((r) => [r.lockN, r.handErr, r.handSlide, r.crawl, !!r.weakStand]));
  check('recuperação: nenhuma mão apoiada em apoio frágil', all.every((r) => !r.rejectedOnHand), all.map((r) => r.rejectedOnHand));
  check('rampa: reconhecida, ritmo e inclinação compensados', C.rampa.ctx === 'rampa' && C.rampa.slope > 10 && C.rampa.recT > C.chao.recT, { ctx: C.rampa.ctx, slope: C.rampa.slope, t: [C.rampa.recT, C.chao.recT] });
  const ys = Object.values(C.escada.supY);
  check('escada: reconhecida e contatos em alturas distintas (> 20 cm)', C.escada.ctx === 'escada' && ys.length >= 3 && Math.max(...ys) - Math.min(...ys) > 0.2, { ctx: C.escada.ctx, supY: C.escada.supY });
  check('destroços: reconhecidos, apoio frágil testado e rejeitado', C.destrocos.ctx === 'destrocos' && C.destrocos.events.some((e) => e.startsWith('supportTest:fragil')), { ctx: C.destrocos.ctx, ev: C.destrocos.events });
  check('sem apoio firme: rasteja e replaneja (no máximo 2 ciclos) e levanta', C.semApoio.crawl >= 1 && C.semApoio.crawl <= 2 && C.semApoio.mode === 'ground', { crawl: C.semApoio.crawl, t: C.semApoio.recT, ctx: C.semApoio.ctx });
  check('parede: apoio na parede detectado e levanta', C.parede.wall && C.parede.mode === 'ground', { wall: C.parede.wall, t: C.parede.recT, ctx: C.parede.ctx });
  check('perna danificada: perna boa assume (danificada atrás) e propulsores auxiliam', C.perna.legBack > 0.08 && C.perna.thrust > 0.3 && C.perna.recT > C.chao.recT, { legBack: C.perna.legBack, thrust: C.perna.thrust, t: [C.perna.recT, C.chao.recT] });
}

// ---------- 7) núcleos (cap. 09): ativa, passiva e fases de entrada/sustentação/saída ----------
if (want('cores')) {
  log('cenário: núcleos');
  const R = await page.evaluate(async () => {
    const g = window.__game, a = g.player, S = a.S, V = S.pos.constructor;
    const { CoreController } = await import('./js/game/cores.js');
    const { CORE_BY_ID } = await import('./js/data/equipment.js');
    const equip = (id) => { T.ready(1.5, 30, Math.PI); a.coreDef = CORE_BY_ID[id]; a.coreCtl = new CoreController(a, CORE_BY_ID[id]); a.sys.coreId = id; a.sys.heatGenMul = 1 - (id === 'cryon' ? 0.15 : 0); a.sys.energy = a.sys.maxEnergy; T.step(5); };
    const activate = () => { const ok = a.coreCtl.begin(a.sys); if (ok) a._startAction({ kind: 'ability', name: 'ability', frames: 40, event: 18 }); return ok; };
    const setTemp = (t) => { for (const z of Object.keys(a.sys.T)) a.sys.T[z] = t; };
    const untilPh = (name, f) => { for (let i = 0; i < 1200; i++) { T.step(1); const p = a.coreCtl.ph; if (p && p.name === name && p.f >= f) return true; } return false; };
    const M = () => ({ ...Object.fromEntries(Object.entries(a.coreCtl.mech).map(([k, v]) => [k, +v.toFixed(2)])) });
    const out = {};
    // IGNIS
    equip('ignis');
    { const r = {}; setTemp(45);
      r.on = activate(); untilPh('entry', 8); r.f8 = M(); untilPh('entry', 29); r.f30 = M();
      r.mods = { phys: a.coreCtl.dmgMul(50, true), proj: a.coreCtl.dmgMul(50, false), stab: a.coreCtl.stabOutMul(), atk: a.coreCtl.atkSpeedMul(), move: a.coreCtl.moveMul() };
      const t0 = a.sys.temperature; T.step(120); r.heatRate = +((a.sys.temperature - t0) / 2).toFixed(2);
      untilPh('exit', 1); setTemp(95); const vEarly = a.coreCtl.mech.vents; T.step(40); r.exit = { ringsAfter: +a.coreCtl.mech.rings.toFixed(2), ventsHot: +a.coreCtl.mech.vents.toFixed(2), vEarly: +vEarly.toFixed(2) };
      // passiva: calor residual -> energia (retira calor; não passa da energia máxima)
      setTemp(90); a.sys.energy = 40; a.coreCtl.thermoT = 0; const T0 = a.sys.temperature; T.step(120);
      r.passive = { gained: +a.coreCtl.thermoT.toFixed(2), tempDrop: +(T0 - a.sys.temperature).toFixed(2) };
      a.sys.energy = a.sys.maxEnergy; setTemp(90); a.coreCtl.thermoT = 0; T.step(60); r.passiveFull = +a.coreCtl.thermoT.toFixed(3);
      setTemp(40); a.sys.energy = 40; a.coreCtl.thermoT = 0; T.step(60); r.passiveCold = +a.coreCtl.thermoT.toFixed(3);
      out.ignis = r; }
    // CRYON
    equip('cryon');
    { const r = {}; setTemp(100); a.sys.energy = a.sys.maxEnergy;
      const drones = g.enemies.filter((e) => e.slow != null).map((e) => e.slow || 0);
      r.on = activate(); T.step(20); const tStart = a.sys.temperature; const e0 = a.sys.energy;
      untilPh('entry', 35); r.f36 = M(); T.step(150);
      r.drop = +a.coreCtl.cooled.toFixed(1); r.tNow = +a.sys.temperature.toFixed(1);
      r.hooks = { diss: a.sys.coreDissipMul, wHeat: a.sys.weaponHeatMul }; r.drain = +(a.coreCtl.drained || 0).toFixed(1);
      r.noSlow = g.enemies.every((e) => !(e.slow > 0));
      setTemp(30); T.step(60); r.minOp = +a.sys.temperature.toFixed(1); r.tAmb = 28;
      out.cryon = r; }
    // VOLTRIX
    equip('voltrix');
    { const r = {};
      r.on = activate(); untilPh('entry', 23); r.f24 = M();
      r.mods = { move: a.coreCtl.moveMul(), accel: a.coreCtl.accelMul(), dashInt: a.coreCtl.dashIntervalMul(), charges: a.coreCtl.charges };
      for (let i = 0; i < 420 && a.coreCtl.window > 0; i++) T.step(1);
      r.after = { regen: a.sys.regenMul, afterT: +a.coreCtl.after.toFixed(1) };
      // passiva: energia de frenagem/aterrissagem limitada ao gasto
      a.coreCtl.kinPool = 0; a.sys.energy = 30; a.coreCtl.onSpentMove(12); const g1 = a.coreCtl.onBrake(1), g2 = a.coreCtl.onBrake(1), g3 = a.coreCtl.onBrake(1);
      r.kin = { g1: +g1.toFixed(1), g2: +g2.toFixed(1), g3: +g3.toFixed(1), total: +(g1 + g2 + g3).toFixed(1) };
      out.voltrix = r; }
    // AEGIRON
    equip('aegiron');
    { const r = {};
      r.on = activate(); untilPh('entry', 29); r.f30 = M(); untilPh('sus', 20);
      r.mods = { red: a.coreCtl.reduction(), stab: a.coreCtl.stabResist(), knock: a.coreCtl.knockMul(), move: a.coreCtl.moveMul(), stance: +a.coreCtl.stanceMul().toFixed(2), barrier: a.coreCtl.barrier };
      // projeção reduzida: mesmo golpe médio empurra menos
      const push = () => { S.vel.set(0, 0, 0); a.balance = 56; a.receiveHit({ damage: 10, stab: 40, dir: new V(0, 0, 1), point: a.center.clone(), team: 2, kind: 'impact', hitId: 'tst' + Math.random() }, {}); return Math.hypot(S.vel.x, S.vel.z); };
      r.pushOn = +push().toFixed(2);
      for (let i = 0; i < 700 && a.coreCtl.active > 0; i++) T.step(1);
      T.step(40); r.exit = M(); r.pushOff = +push().toFixed(2);
      out.aegiron = r; }
    // NEXORIS
    equip('nexoris');
    { const r = {};
      T.ready(1.5, 36.5, Math.PI / 2);   // barris de metal (x 4–7, z 40) e caixas de madeira (x -5..-2.7, z 23)
      a.coreCtl = new CoreController(a, CORE_BY_ID.nexoris); a.sys.energy = a.sys.maxEnergy;
      const metal = g.world.bodies.filter((b) => b.matName === 'metal'), wood = g.world.bodies.filter((b) => b.matName === 'wood');
      const m0 = metal.map((b) => b.pos.clone()), w0 = wood.map((b) => b.pos.clone());
      S.yaw = Math.atan2(5.5 - 1.5, 40 - 36.5); T.step(2);
      r.on = activate(); untilPh('entry', 29); r.f30 = M();
      T.step(150);
      r.metalMoved = +Math.max(...metal.map((b, i) => b.pos.distanceTo(m0[i]))).toFixed(2);
      r.woodMoved = +Math.max(...wood.map((b, i) => b.pos.distanceTo(w0[i]))).toFixed(2);
      untilPh('exit', 2); r.spinExit = +a.coreCtl.mech.spin.toFixed(2);
      // passiva: ancoragem só em piso metálico
      T.ready(26, 22.5, Math.PI); a.coreCtl = new CoreController(a, CORE_BY_ID.nexoris); T.step(10);
      r.anchorMetal = { mat: a.groundMat, anchored: a.coreCtl.anchored(), knock: a.coreCtl.knockMul(), stab: a.coreCtl.stabResist() };
      T.ready(1.5, 30, Math.PI); a.coreCtl = new CoreController(a, CORE_BY_ID.nexoris); T.step(10);
      r.anchorStone = { mat: a.groundMat, anchored: a.coreCtl.anchored() };
      out.nexoris = r; }
    // restaura o núcleo original
    equip(window.__game.save.loadout.core || 'ignis');
    return out;
  });
  Rz.scenarios.cores = R;
  for (const [k, r] of Object.entries(R)) log(`  ${k}: ${JSON.stringify(r)}`);
  const I = R.ignis, C = R.cryon, Vx = R.voltrix, A = R.aegiron, N = R.nexoris;
  check('ignis: entrada em camadas (F8 anéis antes da ventilação; F30 ventilação aberta)', I.on && I.f8.rings > 0.6 && I.f8.vents < 0.15 && I.f30.vents > 0.7, { f8: I.f8, f30: I.f30 });
  check('ignis: +35% força física (não em projétil), +25% estabilidade, +20% ataque, sem bônus de movimento', Math.abs(I.mods.phys - 1.35) < 1e-6 && I.mods.proj === 1 && Math.abs(I.mods.stab - 1.25) < 1e-6 && Math.abs(I.mods.atk - 1.2) < 1e-6 && I.mods.move === 1, I.mods);
  check('ignis: saída recolhe anéis e mantém ventilação quente', I.exit.ringsAfter < 0.3 && I.exit.ventsHot > 0.5, I.exit);
  check('ignis: passiva converte calor em energia retirando calor; nada com energia cheia ou frio', I.passive.gained > 1 && I.passive.tempDrop > 0 && I.passiveFull === 0 && I.passiveCold === 0, { p: I.passive, full: I.passiveFull, cold: I.passiveCold });
  check('cryon: retira até 40 °C (sem passar do mínimo operacional), dissipação +150%, calor das armas −50%', C.on && C.drop >= 30 && C.drop <= 40.01 && C.hooks.diss === 2.5 && C.hooks.wHeat === 0.5 && C.minOp >= C.tAmb - 0.01, C);
  check('cryon: consome energia durante o efeito e não desacelera inimigos', C.drain > 2 && C.noSlow, { drain: C.drain, noSlow: C.noSlow });
  check('cryon: entrada F23–36 radiadores expandem', C.f36.radiators > 0.7 && C.f36.pumps > 0.8, C.f36);
  check('voltrix: +25% velocidade, +40% aceleração, 3 impulsos e intervalo de dash reduzido', Vx.on && Math.abs(Vx.mods.move - 1.25) < 1e-6 && Math.abs(Vx.mods.accel - 1.4) < 1e-6 && Vx.mods.charges === 3 && Vx.mods.dashInt < 1, Vx.mods);
  check('voltrix: custo posterior de eficiência (recuperação −30% por 6 s)', Vx.after.regen === 0.7 && Vx.after.afterT > 5, Vx.after);
  check('voltrix: recuperação cinética nunca passa do gasto', Vx.kin.total <= 12 + 1e-6 && Vx.kin.g1 > 0, Vx.kin);
  check('aegiron: −40% dano, +80% resistência, −50% projeção, −30% mobilidade, base ampliada, sem barreira', A.on && A.mods.red === 0.4 && Math.abs(A.mods.stab - 1.8) < 1e-6 && A.mods.knock === 0.5 && Math.abs(A.mods.move - 0.7) < 1e-6 && A.mods.stance > 1.12 && A.mods.barrier === 0 && A.pushOn > 0 && A.pushOn < A.pushOff * 0.7, { mods: A.mods, push: [A.pushOn, A.pushOff] });
  check('aegiron: saída libera placas e base', A.exit.plates < 0.2 && A.exit.base < 0.2, A.exit);
  check('nexoris: atrai metal, não move madeira; anéis invertem na saída', N.on && N.metalMoved > 0.3 && N.woodMoved < 0.05 && N.spinExit < 0, { metal: N.metalMoved, wood: N.woodMoved, spin: N.spinExit });
  check('nexoris: ancoragem só em piso metálico', N.anchorMetal.anchored && N.anchorMetal.knock < 1 && !N.anchorStone.anchored, { metal: N.anchorMetal, stone: N.anchorStone });
}

// ---------- mapa do Titã Invokar: portões, rampas, zonas em níveis, rota inferior, lacre no boss ----------
if (want('mapa')) {
  log('cenário: mapa do Titã');
  const R = await page.evaluate(async () => {
    const g = window.__game, a = g.player, S = a.S, I = g.input, V = S.pos.constructor;
    const { ZONES, GATES } = await import('./js/render/zones.js');
    g.missions.reset(false);   // sem objetivos de zona (inimigos) durante as caminhadas
    const out = { colliders: g.world.colliders.length };
    // caminha para a frente (joystick) por n quadros; devolve posição, altura, área e maior queda de y entre quadros
    const walk = (x, z, yaw, n, y = 0.02) => {
      T.ready(x, z, yaw); S.pos.set(x, y, z); S.vel.set(0, 0, 0); T.step(5);
      I.setTouchMove(0, 1, true); let minY = 1e9, stuck = 0, last = S.pos.clone(), zones = new Set();
      for (let i = 0; i < n; i++) { T.step(1); minY = Math.min(minY, S.pos.y); if (i % 30 === 29) { if (S.pos.distanceTo(last) < 0.3) stuck++; last.copy(S.pos); const zn = g.arena.zones.zoneAt(S.pos); if (zn) zones.add(zn); } }
      I.setTouchMove(0, 0, false); T.step(20);
      return { p: [+S.pos.x.toFixed(1), +S.pos.y.toFixed(2), +S.pos.z.toFixed(1)], r: +Math.hypot(S.pos.x, S.pos.z).toFixed(1), zone: g.arena.zones.zoneAt(S.pos), minY: +minY.toFixed(2), stuck, mode: S.mode, grounded: S.grounded, zones: [...zones] };
    };
    out.gates = {};
    for (const G of GATES) {
      const Z = ZONES.find((z) => z.id === G.zone);
      const r = walk(Math.sin(G.a) * 72, Math.cos(G.a) * 72, G.a, G.id === 'S' ? 1150 : 520);
      out.gates[G.id] = { ...r, want: G.id === 'S' ? 'ARENAS ABERTAS' : Z.name, wantY: G.id === 'S' ? -3 : Z.y };
    }
    // rota inferior: do terraço para o leito do cânion
    out.lower = walk(45, 158, Math.PI, 700, -2.98);
    // ponte: andar de lado não cai (parapeitos)
    out.bridgeSide = walk(0, 125, Math.PI / 2, 200, -2.98);
    // chão de cada zona sob o centro (raio para baixo)
    out.floors = {};
    for (const Z of ZONES) { const c = new V(Math.sin(Z.a) * Z.rC, Z.y + 8, Math.cos(Z.a) * Z.rC); if (Z.id === 'nucleo' || Z.id === 'resfriamento') c.addScaledVector(new V(Math.sin(Z.a), 0, Math.cos(Z.a)), -12); if (Z.id === 'manutencao') c.addScaledVector(new V(Math.sin(Z.a), 0, Math.cos(Z.a)), -12); const h = g.world.raycast(c, new V(0, -1, 0), 30, { bodies: false }); out.floors[Z.id] = h ? +(h.point.y - Z.y).toFixed(2) : null; }
    // passarela oeste: ruínas → terraço e volta, andando com o joystick (câmera no rumo de cada trecho)
    const trip = (x, z, y, pts) => {
      T.ready(x, z, 0); S.pos.set(x, y, z); S.vel.set(0, 0, 0); T.step(5);
      let k = 0, minY = 1e9, stuck = 0, last = S.pos.clone(); const seen = new Set();
      for (let f = 0; f < 3200 && k < pts.length; f++) {
        const [tx, tz] = pts[k], dx = tx - S.pos.x, dz = tz - S.pos.z;
        if (Math.hypot(dx, dz) < 2) { k++; continue; }
        g.cam.yaw = Math.atan2(dx, dz); I.setTouchMove(0, 1, true); T.step(1); minY = Math.min(minY, S.pos.y);
        if (f % 30 === 29) { if (S.pos.distanceTo(last) < 0.3) stuck++; last.copy(S.pos); seen.add(g.arena.zones.zoneAt(S.pos) || '-'); }
      }
      I.setTouchMove(0, 0, false); T.step(20);
      return { reached: k, of: pts.length, p: [+S.pos.x.toFixed(1), +S.pos.y.toFixed(2), +S.pos.z.toFixed(1)], minY: +minY.toFixed(2), stuck, zones: [...seen], zone: g.arena.zones.zoneAt(S.pos) };
    };
    out.linkGo = trip(-126, 20, -4.98, [[-126, 36], [-126, 176], [-40, 176]]);
    out.linkBack = trip(-40, 176, -2.98, [[-122, 176], [-126, 170], [-126, 30]]);
    out.linkRail = [trip(-126, 100, -3.98, [[-140, 100]]), trip(-126, 176, -2.98, [[-140, 176]])].map((r) => r.p);
    // lacre do boss: com os portões fechados o robô não passa do anel
    g.arena.zones.setGates(false);
    out.sealed = walk(0, 72, 0, 300);
    g.arena.zones.setGates(true);
    // queda no vazio volta ao ponto de partida
    T.ready(1.5, 30, Math.PI); S.pos.set(150, -10, 150); S.vel.set(0, 0, 0); let resp = false; for (let i = 0; i < 400 && !resp; i++) { T.step(1); if (Math.hypot(S.pos.x - a.spawn.x, S.pos.z - a.spawn.z) < 1 && S.pos.y > -1) resp = true; }
    out.fallRespawn = resp;
    g.missions.reset(true);
    T.ready();
    return out;
  });
  for (const [k, v] of Object.entries(R)) log(`  ${k}: ${JSON.stringify(v)}`);
  Rz.scenarios.mapa = R;
  for (const [id, r] of Object.entries(R.gates)) check(`mapa: portão ${id} desce a rampa e chega em ${r.want}`, r.zone === r.want && Math.abs(r.p[1] - r.wantY) < 0.35 && r.stuck <= 3 && r.minY > r.wantY - 0.6, r);
  check('mapa: rota inferior leva do terraço (−3) ao leito do cânion (−16)', R.lower.p[1] < -15.4 && R.lower.p[1] > -16.6 && /CÂNION/.test(R.lower.zone || ''), R.lower);
  check('mapa: ponte com parapeitos (andar de lado não cai)', Math.abs(R.bridgeSide.p[0]) < 5.2 && Math.abs(R.bridgeSide.p[1] + 3) < 0.3, R.bridgeSide);
  check('mapa: cada zona tem chão no nível previsto', Object.values(R.floors).every((d) => d != null && Math.abs(d) < 0.05), R.floors);
  check('mapa: passarela oeste leva das Ruínas (−5) às Arenas Abertas (−3) sem cair nem travar', R.linkGo.reached === 3 && R.linkGo.zone === 'ARENAS ABERTAS' && R.linkGo.zones.includes('PASSARELA OESTE') && R.linkGo.minY > -5.2 && R.linkGo.stuck === 0, R.linkGo);
  check('mapa: passarela oeste no sentido inverso (terraço → ruínas)', R.linkBack.reached === 3 && R.linkBack.zone === 'RUÍNAS MECÂNICAS' && R.linkBack.minY > -5.2 && R.linkBack.stuck === 0, R.linkBack);
  check('mapa: corrimão da passarela segura nos dois trechos e na mureta da curva', R.linkRail.every((p) => p[0] > -130.5 && p[1] > -4.5), R.linkRail);
  check('mapa: portões lacrados no combate contra o Titã (não sai da arena)', R.sealed.r < 81.6 && R.sealed.p[1] > -0.2, R.sealed);
  check('mapa: queda no vazio volta ao ponto de partida', R.fallRespawn, R.fallRespawn);
}

// ---------- objetivos das zonas: ativação ao entrar, inimigos de zona, coleta, terminais, capacitores, setor ----------
if (want('missoes')) {
  log('cenário: objetivos das zonas');
  const R = {};
  R.start = await T(() => {
    const g = window.__game; g.startMode('training'); T.step(5);
    const M = g.missions;
    return { n: M.list.length, active: M.list.filter((m) => m.active).length, zoneEnemies: g.enemies.filter((e) => e.zone).length, tracker: M.tracker(), marks: M.marks.map((k) => k.kind), fansOff: g.arena.zones.fans.every((f) => f.userData.want === 0), consoles: M.consoles.length, cells: M.cells.filter((c) => c.g.visible).length };
  });
  // rota do marcador: do platô aponta o portão sul (ponte mais perto); do terraço, com só o cânion pendente, a rampa inferior
  R.route = await T(async () => {
    const g = window.__game, M = g.missions, S = g.player.S;
    M.update(0.3, g.player); const a = M.marks[0] && { x: Math.round(M.marks[0].x), z: Math.round(M.marks[0].z), name: M.marks[0].name };
    for (const m of M.list) if (m.id !== 'canion') m.done = true;
    S.pos.set(0, -2.98, 176); M._marks(S.pos); const b = M.marks[0] && { x: Math.round(M.marks[0].x), z: Math.round(M.marks[0].z) };
    S.pos.set(0, 0.02, 30); M._marks(S.pos); const c = M.marks[0] && { x: Math.round(M.marks[0].x), z: Math.round(M.marks[0].z) };
    S.pos.set(-120, -4.98, 0); M._marks(S.pos); const d = M.marks[0] && { x: Math.round(M.marks[0].x), z: Math.round(M.marks[0].z) };
    // passarela oeste: só uma zona pendente por vez
    const only = (id, x, y, z) => { for (const m of M.list) m.done = m.id !== id; S.pos.set(x, y, z); M._marks(S.pos); const k = M.marks[0]; return k && [Math.round(k.x), Math.round(k.z)]; };
    const link = { toRuins: only('ruinas', -126, -3.98, 100), toTerrace: only('terraco', -126, -3.98, 100), westTerrace: only('ruinas', -50, -2.98, 176), canyonFloor: only('ruinas', 0, -15.98, 100) };
    S.pos.set(1.5, 0.02, 30); M.reset(true); T.ready(1.5, 30, Math.PI);
    return { plateau: a, terrace: b, plateauCanyon: c, ruinsCanyon: d, link };
  });
  // leva o robô a um ponto local da zona (sem drones de controle); a entrada ativa a missão
  const go = (id, lx = 0, lz = -6) => T(async ([id, lx, lz]) => {
    const g = window.__game, S = g.player.S;
    const { ZONE_BY_ID, toWorld } = await import('./js/render/zones.js');
    const Z = ZONE_BY_ID[id], [x, z] = toWorld(Z, lx, lz);
    T.ready(1.5, 30, Math.PI); S.pos.set(x, Z.y + 0.02, z); S.vel.set(0, 0, 0); S.yaw = Z.a; g.cam.yaw = Z.a; g.cam.initialized = false; g.player.anim.initialized = false; T.step(30);
    const m = g.missions._state(id);
    return { active: m.active, total: m.total, n: m.n, enemies: m.enemies.filter((e) => e.alive).length, zoneEnemies: g.enemies.filter((e) => e.zone === id && e.alive).length, tracker: g.missions.tracker(), marks: g.missions.marks.length, y: +S.pos.y.toFixed(2) };
  }, [id, lx, lz]);
  const killAll = (id) => T((id) => {
    const g = window.__game, m = g.missions._state(id), V = g.player.S.pos.constructor;
    const q0 = g.respawnQ.length;
    for (const e of m.enemies.concat(m.caps || [])) if (e.alive) e.receiveHit({ damage: 99999, dir: new V(0, 0, 1), stab: 10, part: 'torso' });
    T.step(60);
    return { n: m.n, total: m.total, done: m.done, active: m.active, respawn: g.respawnQ.length - q0, count: g.missions.doneCount };
  }, id);
  R.kill = {};
  for (const id of ['ponte', 'terraco', 'ruinas']) {
    const enter = await go(id);
    // ponte: drones em combate ficam acima do tabuleiro (não afundam no vão do cânion) e atiram
    const fight = id === 'ponte' ? await T(() => { const g = window.__game, a = g.player, m = g.missions._state('ponte'); const hp0 = a.sys.hp; let minY = 1e9, shots = 0; for (const e of m.enemies) { const f = e._fire.bind(e); e._fire = (...q) => { shots++; return f(...q); }; } for (let i = 0; i < 720; i++) { T.step(1); for (const e of m.enemies) if (e.alive) minY = Math.min(minY, e.pos.y); } return { minY: +minY.toFixed(2), shots, hpDrop: Math.round(hp0 - a.sys.hp), engaged: m.enemies.filter((e) => e.state === 'engage').length }; }) : null;
    R.kill[id] = { enter, fight, end: await killAll(id) };
  }
  // repetir a entrada não reativa uma zona concluída
  R.again = await go('ponte');
  // cânion: entra pela borda e passa sobre as 3 células
  R.collect = { enter: await go('canion', 0, -30) };
  R.collect.end = await T(() => {
    const g = window.__game, S = g.player.S, M = g.missions, m = M._state('canion'), hp0 = g.player.sys.hp;
    g.player.sys.hp = g.player.sys.maxHp * 0.5; const hpA = g.player.sys.hp;
    for (const c of M.cells.filter((c) => c.mission === 'canion')) { S.pos.set(c.pos.x, c.pos.y + 0.02, c.pos.z); S.vel.set(0, 0, 0); T.step(20); }
    return { n: m.n, total: m.total, done: m.done, hidden: M.cells.filter((c) => c.mission === 'canion' && !c.g.visible).length, heal: +((g.player.sys.hp - hpA) / g.player.sys.maxHp).toFixed(2), hp0 };
  });
  // manutenção: INTERAGIR de verdade no primeiro terminal; o segundo também pelo botão
  R.act = { enter: await go('manutencao', 0, -12) };
  R.act.terms = [];
  for (let i = 0; i < 2; i++) {
    await T((i) => { const g = window.__game, S = g.player.S, c = g.missions.consoles.filter((c) => c.mission === 'manutencao')[i], it = c.it; const dx = c.g.position.x - it.pos.x, dz = c.g.position.z - it.pos.z; S.pos.set(it.pos.x - dx * 0.4, it.pos.y + 0.02, it.pos.z - dz * 0.4); S.vel.set(0, 0, 0); S.yaw = Math.atan2(dx, dz); g.cam.yaw = S.yaw; g.cam.initialized = false; T.step(8); }, i);
    const tgt = await T(() => { const it = window.__game.player.interactTarget; return it ? { id: it.id, label: it.label } : null; });
    await tap('int'); await T(() => T.step(80));
    R.act.terms.push({ tgt, st: await T((i) => { const g = window.__game, c = g.missions.consoles.filter((c) => c.mission === 'manutencao')[i], m = g.missions._state('manutencao'); return { done: c.done, n: m.n, mDone: m.done, avail: c.it.available(g.player) }; }, i) });
  }
  await shot('c_missao_terminal.png');
  // resfriamento: torres religam as ventoinhas
  R.fans = { enter: await go('resfriamento', 0, -14) };
  R.fans.end = await T(() => { const g = window.__game, M = g.missions; for (const c of M.consoles.filter((c) => c.mission === 'resfriamento')) c.it.activate(g.player); T.step(10); return { done: M._state('resfriamento').done, want: g.arena.zones.fans.map((f) => f.userData.want) }; });
  // núcleo: golpes reais da lâmina num capacitor e depois o resto
  R.caps = { enter: await go('nucleo', 0, -22) };
  R.caps.hit = await T(() => {
    const g = window.__game, S = g.player.S, m = g.missions._state('nucleo'), c = m.caps[0];
    const dx = c.feet.x - S.pos.x, dz = c.feet.z - S.pos.z, L = Math.hypot(dx, dz);
    S.pos.set(c.feet.x - dx / L * 2.0, c.feet.y + 0.02, c.feet.z - dz / L * 2.0); S.vel.set(0, 0, 0); S.yaw = Math.atan2(dx, dz); g.cam.yaw = S.yaw; g.cam.initialized = false; T.step(10);
    return { hp0: c.hp, enemy: g.combat.entities.includes(c) };
  });
  for (let i = 0; i < 6; i++) { await tap('atk'); await T(() => T.step(30)); }
  R.caps.after = await T(() => { const g = window.__game, m = g.missions._state('nucleo'), c = m.caps[0]; return { hp: Math.round(c.hp), alive: c.alive, n: m.n, core: g.arena.zones.fans.length }; });
  await shot('c_missao_capacitor.png');
  R.caps.end = await killAll('nucleo');
  R.sector = await T(() => { const g = window.__game, M = g.missions; return { count: M.doneCount, all: M.allDone, tracker: M.tracker(), clears: g.save.progress.sectorClears || 0, zoneEnemiesAlive: g.enemies.filter((e) => e.zone && e.alive).length }; });
  // fora do treino: nada de objetivos
  R.boss = await T(() => { const g = window.__game; g.missions.reset(false); const a = !!g.missions.tracker(); g.missions.update(0.5, g.player); const n = g.missions.list.filter((m) => m.active).length; g.startMode('training'); T.step(3); return { tracker: a, active: n, fansOn: (() => { g.missions.reset(false); const r = g.arena.zones.fans.every((f) => f.userData.want > 0); g.missions.reset(true); return r; })() }; });
  await ready();
  for (const [k, v] of Object.entries(R)) log(`  ${k}: ${JSON.stringify(v)}`);
  Rz.scenarios.missoes = R;
  check('missões: 7 zonas, nenhuma ativa e sem inimigos de zona ao começar; HUD aponta a próxima zona', R.start.n === 7 && R.start.active === 0 && R.start.zoneEnemies === 0 && R.start.tracker.line === 'PASSAGEM ELEVADA' && /PRÓXIMA ZONA/.test(R.start.tracker.goal) && R.start.marks[0] === 'zone' && R.start.fansOff && R.start.cells === 0, R.start);
  check('missões: marcador segue a rota (portão sul do platô; rampa inferior do terraço; volta pelo portão oeste das ruínas)', R.route.plateau.name === 'PASSAGEM ELEVADA' && R.route.plateau.x === 0 && R.route.plateau.z === 78 && R.route.terrace.x === 45 && R.route.terrace.z === 150 && R.route.plateauCanyon.z === 78 && R.route.ruinsCanyon.x === -78, R.route);
  { const L = R.route.link; check('missões: na passarela o marcador aponta a ponta do destino; do oeste do terraço às ruínas usa a passarela; do cânion sobe a rota inferior', L.toRuins + '' === '-126,40' && L.toTerrace + '' === '-60,176' && L.westTerrace + '' === '-60,176' && L.canyonFloor + '' === '45,150', L); }
  for (const [id, r] of Object.entries(R.kill)) check(`missões: ${id} ativa ao entrar, inimigos aparecem e abatê-los conclui (sem reaparecer)`, r.enter.active && r.enter.enemies === r.enter.total && r.enter.total >= 2 && r.end.done && r.end.n === r.end.total && r.end.respawn === 0, r);
  check('missões: drones da ponte em combate ficam acima do tabuleiro e atiram', R.kill.ponte.fight.minY > -1.5 && R.kill.ponte.fight.shots >= 2 && R.kill.ponte.fight.engaged === 2, R.kill.ponte.fight);
  check('missões: zona concluída não reativa nem traz inimigos de novo', !R.again.active && R.again.zoneEnemies === 0, R.again);
  check('missões: cânion — 3 células recolhidas ao passar por cima; zona concluída repara 25%', R.collect.enter.active && R.collect.end.done && R.collect.end.hidden === 3 && Math.abs(R.collect.end.heal - 0.25) < 0.02, R.collect);
  check('missões: manutenção — INTERAGIR reativa os 2 terminais (tela verde) e conclui', R.act.terms.every((t) => t.tgt && /^obj_manutencao/.test(t.tgt.id) && t.tgt.label === 'REATIVAR TERMINAL' && t.st.done && !t.st.avail) && R.act.terms[1].st.mDone, R.act);
  check('missões: resfriamento — religar as torres volta a girar as ventoinhas', R.fans.enter.active && R.fans.end.done && R.fans.end.want.every((w) => w > 0), R.fans);
  check('missões: núcleo — capacitores entram no combate e recebem golpes reais da lâmina', R.caps.enter.active && R.caps.hit.enemy && R.caps.after.hp < R.caps.hit.hp0, R.caps);
  check('missões: núcleo — destruir os 3 capacitores conclui', R.caps.end.done && R.caps.end.n === 3, R.caps.end);
  check('missões: 7/7 assegura o setor, salva e o HUD mostra SETOR ASSEGURADO', R.sector.count === 7 && R.sector.all && R.sector.clears >= 1 && R.sector.tracker.done, R.sector);
  check('missões: fora do treinamento não há objetivos nem ativação', !R.boss.tracker && R.boss.active === 0 && R.boss.fansOn, R.boss);
}

// ---------- emboscada de drones na Passarela Oeste ----------
if (want('emboscada')) {
  log('cenário: emboscada na passarela');
  const R = {};
  // anda pelo trecho sul (rumo norte) até a emboscada disparar
  R.trigger = await T(async () => {
    const g = window.__game; g.startMode('training'); T.step(5);
    const a = g.player, S = a.S, I = g.input, M = g.missions;
    const { LINKS, linkY } = await import('./js/render/zones.js');
    const L = LINKS.find((l) => l.id === 'sul');
    T.ready(-126, 66, 0); S.pos.set(-126, linkY(L, -126, 66) + 0.02, 66); S.vel.set(0, 0, 0); S.yaw = 0; g.cam.yaw = 0; g.cam.initialized = false; T.step(10);
    const before = M.amb.state;
    let f = 0; I.setTouchMove(0, 1, true);
    for (; f < 900 && M.amb.state === 'idle'; f++) { g.cam.yaw = 0; T.step(1); }
    I.setTouchMove(0, 0, false); T.step(2);
    const ds = g.enemies.filter((e) => e.zone === 'emboscada');
    const deck = linkY(L, S.pos.x, S.pos.z);
    return { before, state: M.amb.state, z: +S.pos.z.toFixed(1), along: +(S.pos.z - L.z).toFixed(1), drones: ds.length, alive: ds.filter((e) => e.alive).length,
      below: ds.filter((e) => e.pos.y < deck - 10).length, sides: [ds.filter((e) => e.pos.x > -126).length, ds.filter((e) => e.pos.x < -126).length],
      ahead: ds.filter((e) => e.pos.z > S.pos.z).length, tracker: M.tracker(), deck: +deck.toFixed(2) };
  });
  // os drones sobem do vão até acima do tabuleiro e atacam
  R.rise = await T(async () => {
    const g = window.__game, a = g.player, M = g.missions;
    const ds = M.amb.enemies; let shots = 0;
    for (const e of ds) { const f = e._fire.bind(e); e._fire = (...q) => { shots++; return f(...q); }; }
    const hp0 = a.sys.hp; let t3 = null;
    for (let i = 0; i < 420; i++) { T.step(1); if (t3 === null && ds.every((e) => e.pos.y > a.S.pos.y + 1)) t3 = i; }
    const ys = ds.map((e) => +(e.pos.y - a.S.pos.y).toFixed(2));
    return { ys, riseFrames: t3, engaged: ds.filter((e) => e.state === 'engage').length, shots, hpDrop: Math.round(hp0 - a.sys.hp), dead: !!a.dead, near: ds.map((e) => +Math.hypot(e.pos.x - a.S.pos.x, e.pos.z - a.S.pos.z).toFixed(1)) };
  });
  await shot('c_emboscada.png');
  // abatê-los repele a emboscada: +15% de integridade, sem reaparecer, HUD volta ao normal
  R.clear = await T(() => {
    const g = window.__game, a = g.player, M = g.missions, V = a.S.pos.constructor, q0 = g.respawnQ.length;
    const steps = [], kill = (e) => { if (e.alive) e.receiveHit({ damage: 99999, dir: new V(0, 0, 1), stab: 10, part: 'torso' }); };
    for (const e of M.amb.enemies.slice(0, 3)) { kill(e); T.step(4); steps.push(M.amb.n); }
    T.step(120);   // projéteis em voo terminam antes de medir o reparo
    a.sys.hp = a.sys.maxHp * 0.5; const hpA = a.sys.hp;
    kill(M.amb.enemies[3]); T.step(4); steps.push(M.amb.n);
    const heal = +((a.sys.hp - hpA) / a.sys.maxHp).toFixed(2); T.step(40);
    return { state: M.amb.state, n: M.amb.n, total: M.amb.total, steps, heal, respawn: g.respawnQ.length - q0, tracker: M.tracker(), sector: M.doneCount };
  });
  // cruzar de novo não repete; uma nova entrada no modo rearma
  R.again = await T(async () => {
    const g = window.__game, S = g.player.S, M = g.missions;
    const { LINKS, linkY } = await import('./js/render/zones.js');
    const L = LINKS.find((l) => l.id === 'sul');
    S.pos.set(-126, linkY(L, -126, 100) + 0.02, 100); S.vel.set(0, 0, 0); T.step(30);
    const r = { state: M.amb.state, newDrones: g.enemies.filter((e) => e.zone === 'emboscada' && e.alive).length };
    g.startMode('training'); T.step(3); r.afterRestart = M.amb.state;
    return r;
  });
  await ready();
  for (const [k, v] of Object.entries(R)) log(`  ${k}: ${JSON.stringify(v)}`);
  Rz.scenarios.emboscada = R;
  const t = R.trigger;
  check('emboscada: dispara no meio do trecho sul da passarela (uma vez), 4 drones nascem no vão, dos dois lados, à frente e atrás', t.before === 'idle' && t.state === 'active' && t.along >= 39 && t.along <= 46 && t.drones === 4 && t.alive === 4 && t.below === 4 && t.sides[0] === 2 && t.sides[1] === 2 && t.ahead === 2, t);
  check('emboscada: HUD mostra a emboscada em alerta (0/4 ABATIDOS)', t.tracker && t.tracker.alert && t.tracker.line === 'EMBOSCADA · PASSARELA OESTE' && t.tracker.prog === '0/4 ABATIDOS', t.tracker);
  check('emboscada: os drones sobem do vão para cima do tabuleiro, em combate, e atiram', R.rise.riseFrames !== null && R.rise.riseFrames < 360 && R.rise.ys.every((y) => y > 1) && R.rise.engaged === 4 && R.rise.shots >= 2, R.rise);
  check('emboscada: abater os 4 repele (+15% de integridade), sem reaparecer e sem contar como zona', R.clear.state === 'done' && R.clear.n === 4 && R.clear.steps.join() === '1,2,3,4' && Math.abs(R.clear.heal - 0.15) < 0.02 && R.clear.respawn === 0 && !R.clear.tracker.alert && R.clear.sector === 0, R.clear);
  check('emboscada: não se repete ao cruzar de novo; nova entrada no modo rearma', R.again.state === 'done' && R.again.newDrones === 0 && R.again.afterRestart === 'idle', R.again);
}

// ---------- evento da rota inferior: deslizamento de rochas na rampa terraço → cânion ----------
if (want('deslizamento')) {
  log('cenário: deslizamento na rota inferior');
  const R = {};
  // helpers no navegador: eventos do deslizamento e caminhada pela rampa (rumo −z)
  await T(async () => {
    const g = window.__game; g.startMode('training'); T.step(5);
    const M = g.missions, o = M.o, orig = o.onEvent;
    window.__rf = [];
    if (!o.__wrapped) { o.__wrapped = true; const f = o.onEvent; o.onEvent = (e) => { if (/^rock/.test(e.type)) window.__rf.push({ type: e.type, hit: e.hit, hits: e.hits, y: e.pos ? +e.pos.y.toFixed(2) : null, x: e.pos ? +e.pos.x.toFixed(1) : null, z: e.pos ? +e.pos.z.toFixed(1) : null }); return f(e); }; M.rock.o.onEvent = (e) => o.onEvent(e); }
    void orig;
  });
  const walkRamp = (z0, y0, frames, stopAt) => T(async ([z0, y0, frames, stopAt]) => {
    const g = window.__game, a = g.player, S = a.S, I = g.input, M = g.missions;
    T.ready(45, z0, Math.PI); S.pos.set(45, y0 + 0.02, z0); S.vel.set(0, 0, 0); S.yaw = Math.PI; g.cam.yaw = Math.PI; g.cam.initialized = false; T.step(5);
    window.__rf.length = 0; const hp0 = a.sys.hp; let trigZ = null, trk = null, rings = 0, f = 0;
    I.setTouchMove(0, 1, true);
    for (; f < frames; f++) {
      g.cam.yaw = Math.PI; T.step(1);
      if (trigZ === null && M.rock.state === 'active') { trigZ = +S.pos.z.toFixed(1); trk = M.tracker(); }
      rings = Math.max(rings, M.rock.pool.filter((q) => q.ring.visible).length);
      if (stopAt === 'done' && M.rock.state === 'done') break;
    }
    I.setTouchMove(0, 0, false); T.step(10);
    const ev = window.__rf.slice();
    return { trigZ, along: trigZ === null ? null : +(150 - trigZ).toFixed(1), trk, state: M.rock.state, frames: f, rings, impacts: ev.filter((e) => e.type === 'rockImpact'), done: ev.find((e) => e.type === 'rockfallDone') || null,
      spawns: ev.filter((e) => e.type === 'rockSpawn').length, hits: M.rock.hits, hpDrop: Math.round(hp0 - a.sys.hp), zone: g.arena.zones.zoneAt(S.pos), p: [S.pos.x, S.pos.y, S.pos.z].map((v) => +v.toFixed(1)), dead: !!a.dead };
  }, [z0, y0, frames, stopAt]);
  // 1) descendo do terraço: dispara a 12 m, rochas com aviso no chão, termina no leito do cânion
  R.run = await walkRamp(149, -3, 1500, 'done');
  await shot('c_deslizamento.png');
  // 2) parado no meio da rampa durante o evento: as rochas miram o jogador e acertam (dano real)
  R.stand = await T(async () => {
    const g = window.__game, a = g.player, S = a.S, M = g.missions;
    M.rock.reset(true); T.ready(45, 128, Math.PI); S.pos.set(45, -3 - 13 * 22 / 50 + 0.02, 128); S.vel.set(0, 0, 0); T.step(5);
    window.__rf.length = 0; const hp0 = a.sys.hp; M.rock._start(a);
    for (let i = 0; i < 240; i++) T.step(1);
    const ev = window.__rf.filter((e) => e.type === 'rockImpact');
    return { impacts: ev.length, hitEvents: ev.filter((e) => e.hit).length, hits: M.rock.hits, hpDrop: Math.round(hp0 - a.sys.hp), state: M.rock.state };
  });
  // 3) descer sem ser atingido repara 15%
  R.clean = await T(async () => {
    const g = window.__game, a = g.player, S = a.S, M = g.missions;
    M.rock.reset(true); T.ready(45, 128, Math.PI); S.pos.set(45, -3 - 13 * 22 / 50 + 0.02, 128); S.vel.set(0, 0, 0); T.step(5);
    M.rock._start(a); T.step(2); a.sys.hp = a.sys.maxHp * 0.5; const hpA = a.sys.hp;
    S.pos.set(45, -15.98, 92); S.vel.set(0, 0, 0); M.rock.next = 99; T.step(6);
    return { state: M.rock.state, heal: +((a.sys.hp - hpA) / a.sys.maxHp).toFixed(2), tracker: M.tracker() };
  });
  // 4) não repete; começar no meio da rampa (sem passar pelo topo) ou subir do cânion não dispara; nova entrada rearma
  R.again = await walkRamp(149, -3, 300, '');
  R.midStart = await T(async () => {
    const g = window.__game, a = g.player, S = a.S, I = g.input, M = g.missions;
    M.rock.reset(true); T.ready(45, 128, Math.PI); S.pos.set(45, -3 - 13 * 22 / 50 + 0.02, 128); S.vel.set(0, 0, 0); g.cam.yaw = Math.PI; T.step(5);
    I.setTouchMove(0, 1, true); for (let i = 0; i < 180; i++) { g.cam.yaw = Math.PI; T.step(1); } I.setTouchMove(0, 0, false); T.step(5);
    const mid = M.rock.state;
    M.rock.reset(true); T.ready(45, 96, 0); S.pos.set(45, -15.98, 96); S.vel.set(0, 0, 0); g.cam.yaw = 0; T.step(5);
    I.setTouchMove(0, 1, true); for (let i = 0; i < 600; i++) { g.cam.yaw = 0; T.step(1); } I.setTouchMove(0, 0, false); T.step(5);
    const up = { state: M.rock.state, z: +S.pos.z.toFixed(1), y: +S.pos.y.toFixed(1) };
    g.startMode('training'); T.step(3);
    return { mid, up, afterRestart: M.rock.state };
  });
  await ready();
  for (const [k, v] of Object.entries(R)) log(`  ${k}: ${JSON.stringify(v)}`);
  Rz.scenarios.deslizamento = R;
  const r = R.run;
  check('deslizamento: dispara ao descer a rampa da rota inferior (12 m do topo); HUD em alerta', r.trigZ !== null && r.along >= 11.5 && r.along <= 15 && r.trk && r.trk.alert && r.trk.line === 'DESLIZAMENTO · ROTA INFERIOR' && /FALTAM/.test(r.trk.prog), r);
  check('deslizamento: rochas caem em sequência com anel de aviso no chão, sobre a rampa', r.spawns >= 4 && r.impacts.length >= 3 && r.rings >= 1 && r.impacts.every((e) => Math.abs(e.x - 45) < 5.5 && e.z > 92 && e.z < 152 && e.y < -2.5 && e.y > -16.5), { spawns: r.spawns, rings: r.rings, impacts: r.impacts });
  check('deslizamento: termina ao chegar ao leito do cânion', r.state === 'done' && r.done && /CÂNION/.test(r.zone || '') && !r.dead, { state: r.state, done: r.done, zone: r.zone, p: r.p });
  check('deslizamento: parado na rampa, as rochas miram o jogador e causam dano', R.stand.impacts >= 3 && R.stand.hits >= 1 && R.stand.hitEvents === R.stand.hits && R.stand.hpDrop > 0, R.stand);
  check('deslizamento: descer sem ser atingido repara 15% e o HUD sai do alerta', R.clean.state === 'done' && Math.abs(R.clean.heal - 0.15) < 0.02 && !R.clean.tracker.alert, R.clean);
  check('deslizamento: uma vez por entrada; só dispara vindo do topo (não no meio nem subindo do cânion); nova entrada rearma', R.again.trigZ === null && R.again.spawns === 0 && R.midStart.mid === 'idle' && R.midStart.up.state === 'idle' && R.midStart.up.y > -5 && R.midStart.afterRestart === 'idle', { again: { trigZ: R.again.trigZ, spawns: R.again.spawns }, mid: R.midStart });
}

// ---------- evento do Setor de Manutenção: sobrecarga no piso + disjuntor ----------
if (want('sobrecarga')) {
  log('cenário: sobrecarga no Setor de Manutenção');
  const R = {};
  // entra no setor e reativa os 2 terminais (objetivo da zona) -> a sobrecarga começa
  R.start = await T(async () => {
    const g = window.__game; g.startMode('training'); T.step(5);
    const a = g.player, S = a.S, M = g.missions;
    const { ZONE_BY_ID, toWorld } = await import('./js/render/zones.js');
    const Z = ZONE_BY_ID.manutencao, [x, z] = toWorld(Z, 0, -20);
    T.ready(1.5, 30, Math.PI); S.pos.set(x, Z.y + 0.02, z); S.vel.set(0, 0, 0); S.yaw = Z.a; g.cam.yaw = Z.a; g.cam.initialized = false; T.step(30);
    for (const e of g.enemies.filter((e) => e.zone === 'manutencao')) if (e.alive) { e.alive = false; if (e.remove) e.remove(); }
    window.__ov = []; const o = M.o; if (!o.__ovw) { o.__ovw = true; const f = o.onEvent; o.onEvent = (e) => { if (/^(overload|shock)/.test(e.type)) window.__ov.push(e.type); return f(e); }; M.over.o.onEvent = (e) => o.onEvent(e); }
    const before = M.over.state;
    for (const c of M.consoles.filter((c) => c.mission === 'manutencao')) c.it.activate(a);
    T.step(2);
    const mk = M.marks.find((k) => k.kind === 'obj');
    return { before, state: M.over.state, mission: M._state('manutencao').done, tracker: M.tracker(), mark: mk ? [Math.round(mk.x), Math.round(mk.z)] : null, breaker: [Math.round(M.over.breakerPos.x), Math.round(M.over.breakerPos.z)], ev: window.__ov.slice() };
  });
  // ciclos: aviso amarelo -> placas vivas; placa do disjuntor nunca eletrifica; padrões variam
  R.cycles = await T(() => {
    const g = window.__game, M = g.missions, O = M.over;
    let tele = 0, live = 0, safeOn = false, maxOn = 0, firstTele = null; const sets = new Set();
    for (let i = 0; i < 60 * 12; i++) {
      T.step(1);
      const vis = O.cells.filter((c) => c.mesh.visible);
      if (O.phase === 'tele' && vis.length) { tele++; if (firstTele === null) firstTele = i; }
      if (O.phase === 'live' && vis.length) live++;
      if (O.cells.some((c) => c.safe && c.on)) safeOn = true;
      maxOn = Math.max(maxOn, O.cells.filter((c) => c.on).length);
      sets.add(O.cells.map((c) => (c.on ? 1 : 0)).join(''));
    }
    return { tele, live, safeOn, maxOn, patterns: sets.size, cycles: O.cycle, firstTele, shocksWhileAway: O.shocks };
  });
  // parado numa placa viva (chão aberto, metade da entrada): leva choque
  R.shock = await T(async () => {
    const g = window.__game, a = g.player, S = a.S, M = g.missions, O = M.over;
    const { ZONE_BY_ID, toWorld } = await import('./js/render/zones.js');
    const Z = ZONE_BY_ID.manutencao;
    let k = 0; while (!(O.phase === 'tele' && O.cells.some((c) => c.on && c.j === 0)) && k++ < 900) T.step(1);
    const c = O.cells.find((c) => c.on && c.j === 0), [x, z] = toWorld(Z, c.lx, c.lz - 2);
    S.pos.set(x, Z.y + 0.02, z); S.vel.set(0, 0, 0); const hp0 = a.sys.hp, s0 = O.shocks;
    while (O.phase !== 'gap' && k++ < 1200) T.step(1);
    return { shocks: O.shocks - s0, hpDrop: Math.round(hp0 - a.sys.hp), heat: +a.sys.temperature.toFixed(1) };
  });
  // pulando sobre uma placa viva: choque só quando os pés tocam a placa (bem menos que parado)
  await T(async () => {
    const g = window.__game, a = g.player, S = a.S, M = g.missions, O = M.over;
    const { ZONE_BY_ID, toWorld } = await import('./js/render/zones.js');
    const Z = ZONE_BY_ID.manutencao;
    let k = 0; while (!(O.phase === 'tele' && O.pt > 0.55 && O.cells.some((c) => c.on && c.j === 0)) && k++ < 1500) T.step(1);
    const c = O.cells.find((c) => c.on && c.j === 0), [x, z] = toWorld(Z, c.lx, c.lz - 2);
    S.pos.set(x, Z.y + 0.02, z); S.vel.set(0, 0, 0); T.step(3);
    window.__j = { s0: O.shocks, air: 0, liveF: 0, k };
  });
  for (let n = 0; n < 6; n++) {
    await tap('jump');
    await T(() => { const g = window.__game, O = g.missions.over; for (let i = 0; i < 12; i++) { T.step(1); if (O.phase === 'live') { window.__j.liveF++; if (!g.player.S.grounded) window.__j.air++; } } });
  }
  R.jump = await T(() => { const O = window.__game.missions.over; return { shocks: O.shocks - window.__j.s0, liveFrames: window.__j.liveF, airborneLive: window.__j.air, wait: window.__j.k }; });
  await shot('c_sobrecarga.png');
  // disjuntor: INTERAGIR de verdade encerra, tela verde, recompensa
  R.breaker = await T(() => {
    const g = window.__game, a = g.player, S = a.S, M = g.missions, O = M.over, it = O.it;
    const dx = O.breakerPos.x - it.pos.x, dz = O.breakerPos.z - it.pos.z;
    S.pos.set(it.pos.x - dx * 0.4, it.pos.y + 0.02, it.pos.z - dz * 0.4); S.vel.set(0, 0, 0); S.yaw = Math.atan2(dx, dz); g.cam.yaw = S.yaw; g.cam.initialized = false; T.step(8);
    a.sys.hp = a.sys.maxHp * 0.5; a.sys.energy = 10;
    const tgt = a.interactTarget ? { id: a.interactTarget.id, label: a.interactTarget.label } : null;
    window.__hpA = a.sys.hp;
    return { tgt, safeHere: !!(O._cellAt(S.pos) && O._cellAt(S.pos).safe) };
  });
  await tap('int'); await T(() => T.step(80));
  R.breaker.end = await T(() => {
    const g = window.__game, a = g.player, M = g.missions, O = M.over;
    return { state: O.state, heal: +((a.sys.hp - window.__hpA) / a.sys.maxHp).toFixed(2), energyFull: Math.abs(a.sys.energy - a.sys.maxEnergy) < 1, green: O.console.screenMat.emissive.getHex() === 0x30ff80, cellsOff: O.cells.every((c) => !c.mesh.visible), avail: O.it.available(a), tracker: M.tracker(), ev: window.__ov.slice(-2) };
  });
  // sair do setor no meio do evento encerra sem recompensa; fora do treino não existe; nova entrada rearma
  R.leave = await T(async () => {
    const g = window.__game, a = g.player, S = a.S, M = g.missions, O = M.over;
    O.reset(true); O.start(); T.step(5);
    S.pos.set(1.5, 0.02, 30); S.vel.set(0, 0, 0); T.step(5);
    const r = { state: O.state, last: window.__ov[window.__ov.length - 1] };
    g.missions.reset(false); O.start(); r.disabled = O.state;
    g.startMode('training'); T.step(3); r.afterRestart = O.state;
    return r;
  });
  await ready();
  for (const [k, v] of Object.entries(R)) log(`  ${k}: ${JSON.stringify(v)}`);
  Rz.scenarios.sobrecarga = R;
  check('sobrecarga: reativar os 2 terminais do setor inicia o evento; HUD em alerta e radar marca o disjuntor', R.start.before === 'idle' && R.start.state === 'active' && R.start.mission && R.start.tracker.alert && R.start.tracker.line === 'SOBRECARGA · SETOR DE MANUTENÇÃO' && R.start.mark + '' === R.start.breaker + '' && R.start.ev.includes('overloadStart'), R.start);
  check('sobrecarga: placas piscam em amarelo antes de eletrificar; padrões variam; a placa do disjuntor nunca eletrifica', R.cycles.tele > 30 && R.cycles.live > 30 && R.cycles.firstTele >= 80 && !R.cycles.safeOn && R.cycles.patterns >= 4 && R.cycles.cycles >= 3 && R.cycles.maxOn >= 4, R.cycles);
  check('sobrecarga: pisar numa placa viva dá choque (dano e calor)', R.shock.shocks >= 2 && R.shock.hpDrop > 0, R.shock);
  check('sobrecarga: pulando sobre a placa viva o choque só pega no contato (menos que parado)', R.jump.liveFrames > 30 && R.jump.airborneLive > 20 && R.jump.shocks < R.shock.shocks, { jump: R.jump, standing: R.shock.shocks });
  check('sobrecarga: INTERAGIR no disjuntor desliga a rede (tela verde, placas apagadas), repara 10% e enche a energia', R.breaker.tgt && R.breaker.tgt.id === 'obj_disjuntor' && R.breaker.tgt.label === 'DESLIGAR DISJUNTOR' && R.breaker.safeHere && R.breaker.end.state === 'done' && R.breaker.end.green && R.breaker.end.cellsOff && Math.abs(R.breaker.end.heal - 0.1) < 0.02 && R.breaker.end.energyFull && !R.breaker.end.avail && !R.breaker.end.tracker.alert, R.breaker);
  check('sobrecarga: sair do setor encerra sem recompensa; fora do treino não inicia; nova entrada rearma', R.leave.state === 'done' && R.leave.last === 'overloadEnd' && R.leave.disabled === 'idle' && R.leave.afterRestart === 'idle', R.leave);
}

// ---------- movimentação: girar o joystick, tocar para andar, perda de controle (relato do usuário) ----------
if (want('movimento')) {
  log('cenário: movimentação');
  const M = {};
  // giro contínuo do joystick e mudanças bruscas: corpo não pode desabar (pelve/cabeça), sem queda nem dash
  const spin = (spec) => T((spec) => {
    const g = window.__game, a = g.player, S = a.S, I = g.input, b = a.rig.bones, tmp = new S.pos.constructor();
    let headMin = 9, pelMin = 9, rag = 0, dash = 0, air = 0, steps = 0; const prevSw = { L: false, R: false };
    for (let f = 0; f < spec.n; f++) {
      let x = 0, y = 0;
      if (spec.kind === 'giro') { const t = f / 60 * spec.rps * Math.PI * 2; x = Math.sin(t) * spec.m; y = Math.cos(t) * spec.m; }
      else if (spec.kind === 'zigue') { x = Math.floor(f / 24) % 2 ? 1 : -1; y = 0.3; }
      else { const k = Math.floor(f / 24) % 2; y = k ? -1 : 1; }
      I.setTouchMove(x, y, true); T.step(1);
      b.head.getWorldPosition(tmp); headMin = Math.min(headMin, tmp.y - S.pos.y);
      b.pelvis.getWorldPosition(tmp); pelMin = Math.min(pelMin, tmp.y - S.pos.y);
      if (S.mode === 'ragdoll') rag++; if (a.dash) dash++; if (!S.grounded) air++;
      for (const k of ['L', 'R']) { const sw = a.anim.feet[k].swing; if (sw && !prevSw[k]) steps++; prevSw[k] = sw; }
    }
    I.setTouchMove(0, 0, false); T.step(40);
    b.head.getWorldPosition(tmp);
    return { headMin: +headMin.toFixed(2), pelMin: +pelMin.toFixed(2), rag, dash, air, steps, rest: +(tmp.y - S.pos.y).toFixed(2), mode: S.mode };
  }, spec);
  await ready();
  M.stand = await T(() => { const a = window.__game.player, t = new a.S.pos.constructor(); a.rig.bones.head.getWorldPosition(t); const h = t.y - a.S.pos.y; a.rig.bones.pelvis.getWorldPosition(t); return { head: +h.toFixed(2), pel: +(t.y - a.S.pos.y).toFixed(2) }; });
  for (const [k, spec] of Object.entries({ giro05: { kind: 'giro', rps: 0.5, m: 1, n: 360 }, giro1: { kind: 'giro', rps: 1, m: 1, n: 360 }, giro1m6: { kind: 'giro', rps: 1, m: 0.6, n: 360 }, giro2: { kind: 'giro', rps: 2, m: 1, n: 360 }, zigue: { kind: 'zigue', n: 360 }, vaivem: { kind: 'vaivem', n: 360 } })) {
    await ready(); M[k] = await spin(spec);
  }
  // giro com o dedo de verdade no joystick (toques reais), 1 volta por segundo
  await ready();
  await down(1, joy.x, joy.y);
  M.giroToque = await (async () => {
    let headMin = 9, rag = 0, dash = 0;
    for (let f = 0; f < 120; f++) {
      const t = f / 60 * Math.PI * 2; await move(1, joy.x + Math.sin(t) * R * 1.2, joy.y - Math.cos(t) * R * 1.2);
      const r = await T(() => { T.step(1); const a = window.__game.player, t = new a.S.pos.constructor(); a.rig.bones.head.getWorldPosition(t); return [t.y - a.S.pos.y, a.S.mode === 'ragdoll', !!a.dash]; });
      headMin = Math.min(headMin, r[0]); if (r[1]) rag++; if (r[2]) dash++;
    }
    return { headMin: +headMin.toFixed(2), rag, dash };
  })();
  await up(1);
  // tocar e já empurrar para andar (o que o jogador faz): padrão sem dash; com o gesto ligado, só com pausa no centro
  const flick = (opts) => T(([jx, jy, r, opts]) => {
    const g = window.__game, el = g.hud.C.joy, id = 78; g.input.clear(); g.settings.dashGesture = opts.gesture;
    const ev = (t, x, y) => new PointerEvent(t, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: true });
    el.dispatchEvent(ev('pointerdown', jx, jy));
    window.dispatchEvent(ev('pointermove', jx, jy - r * 0.4));
    window.dispatchEvent(ev('pointermove', jx, jy - r * 1.3));
    const pressed = g.input.edges.has('dash');
    window.dispatchEvent(ev('pointerup', jx, jy - r * 1.3));
    g.settings.dashGesture = false; g.input.clear();
    return { pressed, gesture: opts.gesture };
  }, [joy.x, joy.y, R, opts]);
  await ready();
  M.defaults = await T(async () => { const m = await import('./js/core/save.js'); return { dashGesture: m.DEFAULT_SETTINGS.dashGesture, live: window.__game.settings.dashGesture, ctrlV: window.__game.settings.ctrlV }; });
  M.tapPush = await flick({ gesture: false });
  M.tapPushGesture = await flick({ gesture: true });
  // andar com toques reais: tocar no joystick e empurrar, várias vezes
  M.walkTaps = [];
  for (let i = 0; i < 4; i++) {
    await down(1, joy.x, joy.y); await move(1, joy.x + (i % 2 ? R : 0), joy.y - R * 1.2);
    M.walkTaps.push(await T(() => { const a = window.__game.player; let d = 0; for (let k = 0; k < 30; k++) { T.step(1); if (a.dash) d++; } return d; }));
    await up(1); await T(() => T.step(20));
  }
  // perda de controle: rajada de impactos leves (tiro de drone) não derruba; golpes médios cambaleiam sem emendar
  const barrage = (spec) => T((spec) => {
    const g = window.__game, a = g.player, S = a.S, V = S.pos.constructor;
    let rag = 0, stag = 0, prevSt = 0, maxBal = 0;
    for (let i = 0; i < spec.hits; i++) {
      a.sys.hp = a.sys.maxHp || 1000;
      g.combat.deliver(a, { damage: 1, stab: spec.stab, dir: new V(0, 0, 1), point: a.center.clone(), kind: 'drone', team: 'enemy', hitId: 'mov' + spec.stab + '_' + i + '_' + Math.random() });
      for (let k = 0; k < spec.every; k++) { T.step(1); if (S.mode === 'ragdoll') rag++; if (a.stagger > prevSt + 0.3) stag++; prevSt = a.stagger; maxBal = Math.max(maxBal, a.balance); }
    }
    T.step(90);
    return { rag, stag, maxBal: Math.round(maxBal), mode: S.mode, bal: Math.round(a.balance) };
  }, spec);
  await ready(); M.light = await barrage({ stab: 14, hits: 14, every: 12 });
  await ready(); M.shock = await barrage({ stab: 10, hits: 12, every: 18 });
  await ready(); M.medium = await barrage({ stab: 30, hits: 2, every: 40 });
  await ready(); M.heavy = await barrage({ stab: 75, hits: 1, every: 30 });
  // espera levantar da queda antes do próximo cenário (ready não tira do ragdoll/recuperação)
  M.heavyUp = await T(() => { const S = window.__game.player.S; let n = 0; while (S.mode !== 'ground' && n < 900) { T.step(1); n++; } return { n, mode: S.mode }; });
  await ready();
  for (const [k, v] of Object.entries(M)) log(`  ${k}: ${JSON.stringify(v)}`);
  Rz.scenarios.movimento = M;
  const spins = ['giro05', 'giro1', 'giro1m6', 'giro2', 'zigue', 'vaivem'];
  check('movimento: girar o joystick não derruba nem dá dash (6 padrões)', spins.every((k) => M[k].rag === 0 && M[k].dash === 0 && M[k].air === 0 && M[k].mode === 'ground'), spins.map((k) => [k, M[k].rag, M[k].dash, M[k].air]));
  check('movimento: corpo não desaba girando (cabeça > 82% e pelve > 75% da altura em pé)', spins.every((k) => M[k].headMin > M.stand.head * 0.82 && M[k].pelMin > M.stand.pel * 0.75), { stand: M.stand, min: spins.map((k) => [k, M[k].headMin, M[k].pelMin]) });
  check('movimento: pés acompanham o giro (passos) e o robô volta à altura normal ao soltar', spins.every((k) => M[k].steps >= 6 && Math.abs(M[k].rest - M.stand.head) < 0.12), spins.map((k) => [k, M[k].steps, M[k].rest]));
  check('movimento: giro com toque real no joystick sem queda, sem dash e sem desabar', M.giroToque.rag === 0 && M.giroToque.dash === 0 && M.giroToque.headMin > M.stand.head * 0.82, M.giroToque);
  check('movimento: gesto de dash desligado por padrão (e em saves antigos)', M.defaults.dashGesture === false && M.defaults.live === false && M.defaults.ctrlV >= 1, M.defaults);
  check('movimento: tocar e empurrar o joystick rápido não dá dash (padrão e com gesto ligado sem pausa)', !M.tapPush.pressed && !M.tapPushGesture.pressed, { a: M.tapPush, b: M.tapPushGesture });
  check('movimento: tocar para andar com o dedo real nunca dispara dash', M.walkTaps.every((d) => d === 0), M.walkTaps);
  check('movimento: rajada de tiros leves e choques não derruba (no máximo 2 cambaleios)', M.light.rag === 0 && M.shock.rag === 0 && M.light.stag <= 2 && M.shock.stag <= 2, { light: M.light, shock: M.shock });
  check('movimento: golpes médios cambaleiam sem derrubar; golpe pesado ainda derruba', M.medium.rag === 0 && M.medium.stag >= 1 && M.heavy.rag > 0, { medium: M.medium, heavy: M.heavy });
}

// ---------- giro de 180° no lugar: tronco/cabeça antes, quadril e pés depois; toque curto só gira ----------
if (want('giro180')) {
  log('cenário: giro 180');
  const G = {};
  const turn = (spec) => T((spec) => {
    const g = window.__game, a = g.player, S = a.S, I = g.input, an = a.anim, b = a.rig.bones, V = S.pos.constructor, Qc = a.rig.root.quaternion.constructor;
    const yawOf = (bone) => { const d = new V(0, 0, 1).applyQuaternion(bone.getWorldQuaternion(new Qc())); return Math.atan2(d.x, d.z); };
    const ad = (x, y) => { let d = y - x; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
    T.ready(0, 30, Math.PI); g.cam.yaw = Math.PI;
    // olhar ocioso fixo (o sorteio depende do histórico): testa os dois lados
    if (spec.ty != null) { an.look.t = 0; an.look.next = 1e9; an.look.ty = spec.ty; }
    T.step(30);
    const p0 = S.pos.clone(), y0 = S.yaw; let firstRoot = -1, firstChest = -1, leadAtRoot = 0, headAhead = 0, steps = 0, moveEarly = 0; const prev = { L: false, R: false };
    for (let f = 0; f < spec.n; f++) {
      I.setTouchMove(spec.x, spec.y, f < spec.hold); if (f >= spec.hold) I.setTouchMove(0, 0, false);
      T.step(1);
      const root = Math.abs(ad(y0, S.yaw)), chest = Math.abs(ad(y0, yawOf(b.chest))), head = Math.abs(ad(y0, yawOf(b.head)));
      if (firstChest < 0 && chest > 0.05) firstChest = f;
      if (firstRoot < 0 && root > 0.05) { firstRoot = f; leadAtRoot = chest - root; }
      if (firstRoot < 0 && f > 2) headAhead = Math.max(headAhead, head - chest);
      for (const k of ['L', 'R']) { const sw = an.feet[k].swing; if (sw && !prev[k]) steps++; prev[k] = sw; }
      if (f === spec.early) moveEarly = Math.hypot(S.pos.x - p0.x, S.pos.z - p0.z);
    }
    I.setTouchMove(0, 0, false); T.step(20);
    const d = Math.hypot(S.pos.x - p0.x, S.pos.z - p0.z);
    const D = 180 / Math.PI;
    return { moved: +d.toFixed(2), yaw: +(Math.abs(ad(y0, S.yaw)) * D).toFixed(1), firstChest, firstRoot, leadAtRoot: +(leadAtRoot * D).toFixed(0), headAhead: +(headAhead * D).toFixed(0), steps, moveEarly: +moveEarly.toFixed(2), mode: S.mode, chestOff: +(Math.abs(ad(S.yaw, yawOf(b.chest))) * D).toFixed(1) };
  }, spec);
  await ready(); G.tap180 = await turn({ x: 0, y: -1, hold: 6, n: 80, ang: Math.PI, early: 30, ty: -0.55 });
  await ready(); G.tap180b = await turn({ x: 0, y: -1, hold: 12, n: 80, ang: Math.PI, early: 30, ty: 0.55 });
  await ready(); G.tap90 = await turn({ x: 1, y: 0, hold: 6, n: 60, ang: Math.PI / 2, early: 20 });
  await ready(); G.hold180 = await turn({ x: 0, y: -1, hold: 80, n: 90, ang: Math.PI, early: 26 });
  await ready(); G.fwd = await turn({ x: 0, y: 1, hold: 30, n: 30, ang: 0, early: 12 });
  await ready();
  for (const [k, v] of Object.entries(G)) log(`  ${k}: ${JSON.stringify(v)}`);
  Rz.scenarios.giro180 = G;
  check('giro 180: toque curto para trás só gira (não anda) e termina de costas', [G.tap180, G.tap180b].every((r) => r.moved < 0.15 && Math.abs(r.yaw - 180) < 4 && r.mode === 'ground'), { a: G.tap180, b: G.tap180b });
  check('giro 180: tronco vira antes do quadril (antecipação >= 30° quando o quadril começa)', G.tap180.firstChest >= 0 && G.tap180.firstChest < G.tap180.firstRoot && G.tap180.leadAtRoot >= 30, G.tap180);
  check('giro 180: cabeça/sensores à frente do tronco na antecipação', G.tap180.headAhead >= 10 && G.tap180b.headAhead >= 10, [G.tap180.headAhead, G.tap180b.headAhead]);
  check('giro 180: pés reposicionam com passos (não gira o modelo sobre pés fixos) e tronco realinha', G.tap180.steps >= 2 && G.tap180.chestOff < 8, { steps: G.tap180.steps, chestOff: G.tap180.chestOff });
  check('giro 90: toque curto para o lado só gira', G.tap90.moved < 0.15 && Math.abs(G.tap90.yaw - 90) < 4, G.tap90);
  check('giro 180: segurando, gira primeiro e depois anda', G.hold180.moveEarly < 0.3 && G.hold180.moved > 2 && Math.abs(G.hold180.yaw - 180) < 4, G.hold180);
  check('giro: comando para frente anda na hora (sem atraso de giro)', G.fwd.moveEarly > 0.25 && G.fwd.moved > 1, G.fwd);
}

// ---------- botão de toque TROCA DE ARMAS (folha 18: linha de baixo do grupo direito) ----------
if (want('swapbtn')) {
  log('cenário: botão de troca');
  await ready();
  const w0 = await T(() => ({ w: window.__game.player.weapon.def.id, panelHidden: window.__game.hud.E.swap.classList.contains('hidden') }));
  await tap('swap'); const w1 = await T(() => { T.step(90); return window.__game.player.weapon.def.id; });
  await tap('swap'); const w2 = await T(() => { T.step(90); return window.__game.player.weapon.def.id; });
  check('troca: botão de toque troca a arma (e o do painel de armas fica oculto no toque)', w1 !== w0.w && w2 !== w1 && w0.panelHidden, { w0, w1, w2 });
}

// ---------- painel dos drones da área de treino (drones opcionais, pedido do usuário) ----------
if (want('drones')) {
  log('cenário: painel dos drones');
  const R = {};
  const cnt = () => T(() => { const g = window.__game; return { drones: g.enemies.filter((e) => e.isDrone && e.alive).length, on: g.arena.dronePanel.on, saved: g.settings.trainingDrones, saved2: JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /robotico/i.test(k)) || 'null') || '{}')?.settings?.trainingDrones ?? null, q: g.respawnQ.length }; });
  R.start = await T(() => { const g = window.__game; g.settings.trainingDrones = false; g.startMode('training'); T.step(5); return { drones: g.enemies.filter((e) => e.isDrone).length, panel: g.arena.dronePanel.enabled, on: g.arena.dronePanel.on }; });
  await ready(3.2, 33.5, Math.PI / 2);
  R.target = await T(() => { T.step(3); const it = window.__game.player.interactTarget; return it ? { id: it.id, label: it.label } : null; });
  await tap('int'); await T(() => T.step(70)); R.on = await cnt();
  R.target2 = await T(() => { const it = window.__game.player.interactTarget; return it ? it.label : null; });
  await shot('c_painel_drones.png');
  await tap('int'); await T(() => T.step(70)); R.off = await cnt();
  R.noRespawn = await T(() => { const g = window.__game; g.respawnQ.push({ t: 0.1, i: 0 }); T.step(30); return g.enemies.filter((e) => e.isDrone).length; });
  R.boss = await T(() => { const g = window.__game; g.arena.setDronePanel(false, false); const it = g.arena.interactables.find((i) => i.id === 'drones'); const av = it.available(g.player); g.arena.setDronePanel(true, false); return av; });
  await ready();
  for (const [k, v] of Object.entries(R)) log(`  ${k}: ${JSON.stringify(v)}`);
  Rz.scenarios.drones = R;
  check('drones: desligados ao entrar no treino (padrão), painel disponível', R.start.drones === 0 && R.start.panel && !R.start.on, R.start);
  check('drones: painel oferece ATIVAR DRONES ao chegar perto', R.target && R.target.id === 'drones' && R.target.label === 'ATIVAR DRONES', R.target);
  check('drones: INTERAGIR no painel liga 2 drones e salva a escolha', R.on.drones === 2 && R.on.on && R.on.saved === true, R.on);
  check('drones: painel passa a oferecer DESATIVAR DRONES', R.target2 === 'DESATIVAR DRONES', R.target2);
  check('drones: INTERAGIR de novo remove os drones, limpa a fila e salva', R.off.drones === 0 && !R.off.on && R.off.saved === false && R.off.q === 0, R.off);
  check('drones: desligados, a fila de reaparecimento não traz drones', R.noRespawn === 0, R.noRespawn);
  check('drones: painel indisponível fora do treinamento', R.boss === false, R.boss);
}

// ---------- áudio e VFX do cap. 12: distorção limitada, servo contínuo, timbre por núcleo, prioridade de vozes ----------
if (want('audiovfx')) {
  log('cenário: áudio e distorção');
  const R = {};
  await T(() => {
    const g = window.__game;
    g.audio.unlock();
    T.prevQ = g.settings.quality; g.settings.quality = 'medio'; g.applySettings();   // a página de teste roda em 'baixo' (sem distorção)
    // passo com os efeitos por quadro (distorção, laços de áudio), como _frame faz
    T.fxStep = (n, hot) => { let sv = 0, hz = 0; for (let i = 0; i < n; i++) { if (hot != null) for (const z of Object.keys(g.player.sys.T)) g.player.sys.T[z] = hot; T.step(1); g._continuousFx(1 / 60); g.vfx.update(1 / 60, g.R.camera); g._audioLoops(g.player, 1 / 60); sv = Math.max(sv, g._sv ? g._sv.lvl : 0); hz = Math.max(hz, g.R.hazeInfo ? g.R.hazeInfo.n : 0); } return { sv: +sv.toFixed(3), hz, info: g.R.hazeInfo, rate: g._sv ? +g._sv.rate.toFixed(2) : 0 }; };
  });
  await ready();
  R.ctx = await T(() => ({ ready: window.__game.audio.ready, state: window.__game.audio.ctx && window.__game.audio.ctx.state }));
  R.hot = await T(() => T.fxStep(30, 95));
  await shot('c_haze_quente.png');
  R.cold = await T(() => { window.__game.vfx.hazes.length = 0; return T.fxStep(30, 30); });
  R.expl = await T(() => { const g = window.__game, a = g.player; const p = a.S.pos.clone(); p.z -= 6; p.y = 1; g.vfx.explosion(p, 2.5); const r0 = T.fxStep(2, 30); const r1 = T.fxStep(70, 30); return { n0: r0.info.n, hazes0: 1, n1: r1.info.n, left: g.vfx.hazes.length }; });
  R.low = await T(() => { const g = window.__game, q = g.settings.quality; g.settings.quality = 'baixo'; g.applySettings(); const r = T.fxStep(5, 95); const pass = !!g.R.haze; g.settings.quality = q; g.applySettings(); return { pass, on: r.info.on, n: r.info.n }; });
  R.off = await T(() => { const g = window.__game; g.settings.haze = false; g.applySettings(); const r = T.fxStep(5, 95); const pass = !!g.R.haze; g.settings.haze = true; g.applySettings(); const back = !!g.R.haze; return { pass, n: r.info.n, back }; });
  R.cap = await T(() => { const g = window.__game, a = g.player, V = a.S.pos.constructor; for (let i = 0; i < 8; i++) g.vfx.explosion(new V(a.S.pos.x - 3 + i, 1.2, a.S.pos.z - 7), 2); const r = T.fxStep(2, 95); g.vfx.hazes.length = 0; return { n: r.info.n, max: 4, sources: 9 }; });
  await ready();
  R.idle = await T(() => T.fxStep(60, 30));
  await joyHold(0, 1);
  R.walk = await T(() => T.fxStep(90, 30));
  await releaseAll();
  R.stopIdle = await T(() => { T.fxStep(90, 30); return T.fxStep(30, 30); });
  R.loopServo = await T(() => window.__game.audio.loopState.servo);
  R.timbre = await T(async () => {
    const g = window.__game, a = g.player, A = g.audio;
    const { CoreController } = await import('./js/game/cores.js');
    const { CORE_BY_ID } = await import('./js/data/equipment.js');
    const { CORE_TIMBRE } = await import('./js/game/audio.js');
    const orig = a.coreCtl, od = a.coreDef, out = {};
    for (const id of ['ignis', 'cryon', 'voltrix', 'aegiron', 'nexoris']) {
      a.coreDef = CORE_BY_ID[id]; a.coreCtl = new CoreController(a, CORE_BY_ID[id]); T.fxStep(3, 30);
      const P = CORE_TIMBRE[id], L = A.loopState;
      let crk = [];
      for (let i = 0; i < 20; i++) { g._audioLoops(a, 1 / 60); crk.push(L.crackle); }
      out[id] = { core: L.core, ok: L.core === id && (!A.ready || (A.coreBz.type === P.buzz[1] && Math.abs(A.coreBz.frequency.value - P.buzz[0]) < 0.5 && (!P.tex || A.coreTex.type === P.tex[0]))), lfo: L.lfoHz, buzz: L.buzz, tex: L.tex, crackleVar: +(Math.max(...crk) - Math.min(...crk)).toFixed(2) };
    }
    a.coreCtl = orig; a.coreDef = od; T.fxStep(2, 30);
    return out;
  });
  R.voices = await T(async () => {
    const g = window.__game, A = g.audio, a = g.player;
    const { MAX_VOICES } = await import('./js/game/audio.js');
    if (!A.ready) return { skipped: true };
    const v0 = A.voices, rl0 = A.stats.rejectedLow;
    for (let i = 0; i < 40; i++) A.step(a.S.pos.clone().setX(a.S.pos.x + i * 0.4), 'stone', 0.8, 1850);   // passos comuns (baixa prioridade) em pontos distintos
    const afterLow = A.voices, rejLow = A.stats.rejectedLow - rl0;
    for (let i = 0; i < 4; i++) A.swing(a.center, true);
    return { v0, afterLow, rejLow, afterHigh: A.voices, max: MAX_VOICES, cap: Math.floor(MAX_VOICES * 0.7) };
  });
  await T(() => { const g = window.__game; g.settings.quality = T.prevQ; g.applySettings(); });
  for (const [k, v] of Object.entries(R)) log(`  ${k}: ${JSON.stringify(v)}`);
  Rz.scenarios.audiovfx = R;
  check('distorção: robô a 95 °C gera fonte nas saídas traseiras; a 30 °C nenhuma', R.hot.hz >= 1 && R.cold.info.n === 0, { hot: R.hot.hz, cold: R.cold.info });
  check('distorção: explosão cria fonte temporária que some em ~0,7 s', R.expl.n0 >= 1 && R.expl.left === 0 && R.expl.n1 === 0, R.expl);
  check('distorção: no máximo 4 fontes mesmo com 9 ativas', R.cap.n === 4, R.cap);
  check('distorção: desligada na qualidade baixa e pela opção, religa ao voltar', !R.low.pass && !R.low.on && !R.off.pass && R.off.back, { low: R.low, off: R.off });
  check('servo contínuo: parado ~silencioso, andando sobe, volta a cair ao parar', R.idle.sv < 0.15 && R.walk.sv > 0.3 && R.stopIdle.sv < R.walk.sv * 0.5, { idle: R.idle, walk: R.walk, stop: R.stopIdle });
  check('timbre do reator: perfil de cada núcleo aplicado (zumbido, textura, modulação)', Object.values(R.timbre).every((t) => t.ok), R.timbre);
  check('timbre do reator: Ignis estala (textura varia), os outros não', R.timbre.ignis.crackleVar > 0.5 && ['cryon', 'voltrix', 'aegiron', 'nexoris'].every((k) => R.timbre[k].crackleVar === 0), Object.fromEntries(Object.entries(R.timbre).map(([k, v]) => [k, v.crackleVar])));
  check('prioridade de vozes: passos comuns param em 70% do limite e golpe ainda toca', R.voices.skipped || (R.voices.afterLow <= R.voices.cap && R.voices.rejLow > 0 && R.voices.afterHigh > R.voices.afterLow), R.voices);
}

// ---------- 5) qualidade adaptativa ----------
if (want('quality')) {
  log('cenário: qualidade adaptativa');
  const S = await T(() => {
    const g = window.__game, Rr = g.R, s = Rr.settings, prevQ = s.quality;
    s.quality = 'auto'; Rr.adapt = { t: 0, frames: 0, acc: 0, scale: 1, cooldown: 0 };
    const feed = (sec, ms) => { const n = Math.round(sec * 1000 / ms); for (let i = 0; i < n; i++) Rr.adaptFrame(ms / 1000); return +Rr.adapt.scale.toFixed(2); };
    const r = {};
    r.steady60 = feed(20, 16.7);                        // 60 FPS estáveis: não deve reduzir
    r.hitch = (() => { for (let k = 0; k < 6; k++) { feed(1.5, 16.7); Rr.adaptFrame(0.1); Rr.adaptFrame(0.1); } return +Rr.adapt.scale.toFixed(2); })(); // engasgos isolados
    r.slow = feed(12, 28);                              // ~36 FPS sustentados: deve reduzir
    r.minScale = r.slow;
    r.recover = feed(60, 16.7);                         // desempenho volta (tela 60 Hz): deve voltar
    r.slow120 = (feed(12, 28), +Rr.adapt.scale.toFixed(2));
    r.recover120 = feed(60, 8.4);                        // tela 120 Hz
    s.quality = prevQ; Rr.adapt.scale = 1; Rr.resize();
    return r;
  });
  Rz.scenarios.quality = S;
  check('qualidade: 60 FPS estáveis não reduz', S.steady60 === 1, S);
  check('qualidade: engasgos isolados não reduzem', S.hitch === 1, S);
  check('qualidade: quadros lentos sustentados reduzem', S.slow < 1, S);
  check('qualidade: piso de resolução ≥ 0,7', S.minScale >= 0.7, S);
  check('qualidade: volta ao normal quando o desempenho volta (60 Hz)', S.recover === 1, S);
  check('qualidade: volta ao normal (120 Hz)', S.recover120 === 1, S);
}

Rz.passed = Rz.checks.filter((c) => c.ok).length; Rz.failed = Rz.checks.filter((c) => !c.ok).map((c) => c.name);
console.log(JSON.stringify(Rz, null, 1));
await browser.close(); srv.close();
process.exit(Rz.failed.length || errs.length ? 2 : 0);
