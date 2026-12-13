// Teste de fumaça do jogo completo (index.html) em Chromium headless (swiftshader).
// Uso: node tools/smoke.mjs [saida_dir] [--touch]
// Verifica: inicialização sem erros, título, treinamento (HUD, inimigos, entrada), pausa, configurações,
// hangar e, com --touch, os controles de toque. Salva capturas no diretório de saída.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/tmp';
const touch = process.argv.includes('--touch');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const vp = touch ? { width: 844, height: 390 } : { width: 1066, height: 600 };
const page = await browser.newPage({ viewport: vp, hasTouch: touch, isMobile: false });
const t0 = Date.now();
const errs = [], warns = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.addInitScript('window.__fixedFrames = 1;');
const frames = (k) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), k);
const shot = (n) => page.screenshot({ path: path.join(out, n) });
const report = {};
const log = (m) => console.error(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);
await page.goto(`http://localhost:${srv.address().port}/index.html?test=1&q=baixo&grass=0${touch ? '&touch=1' : '&touch=0'}`);
log('carregando');
try { await page.waitForFunction(() => window.__ready === true || window.__bootError, null, { timeout: 180000 }); } catch (e) { report.bootTimeout = true; }
report.bootMs = Date.now() - t0;
report.bootError = await page.evaluate(() => window.__bootError || null);
if (report.bootError) { console.log(JSON.stringify(report, null, 1)); console.log(errs); await browser.close(); srv.close(); process.exit(1); }
log('titulo');
await frames(90);
await shot(touch ? 'touch_title.png' : 'title.png');
report.titleButtons = await page.$$eval('.title .mbtn', (b) => b.map((x) => x.textContent.trim().split('\n')[0] + (x.disabled ? ' [off]' : '')));
log('hangar');
await page.click('[data-a="hangar"]'); await frames(40);
await shot(touch ? 'touch_hangar.png' : 'hangar.png');
report.hangarCards = await page.$$eval('.hangar .card', (c) => c.length);
await page.click('[data-core="cryon"]'); await frames(30);
report.previewCore = await page.evaluate(() => window.__game.player.coreDef.id);
await page.click('[data-a="back"]'); await frames(10);
report.coreAfterBack = await page.evaluate(() => window.__game.player.coreDef.id);
log('// configurações');
// configurações
await page.click('[data-a="settings"]'); await frames(5);
await page.click('[data-tab="1"]'); await frames(5);
await shot(touch ? 'touch_settings.png' : 'settings.png');
report.settingsRows = await page.$$eval('.panel .row', (r) => r.length);
await page.click('[data-a="back"]'); await frames(5);
log('// treinamento');
// treinamento
await page.click('[data-a="train"]');
await frames(240);   // inicialização do robô (3 s)
report.dronesDefault = await page.evaluate(() => window.__game.enemies.filter((e) => e.isDrone).length);   // desligados por padrão
await page.evaluate(() => window.__game.setTrainingDrones(true)); await frames(10);   // liga pelo mesmo caminho do painel (cobre o modelo do drone)
report.training = await page.evaluate(() => { const g = window.__game; return { mode: g.mode, enemies: g.enemies.length, hudVisible: !g.hud.root.classList.contains('hidden'), booting: !!g.player.boot, pos: g.player.S.pos.toArray().map((v) => +v.toFixed(2)) }; });
if (!touch) {
  await page.keyboard.down('KeyW'); await frames(90); await page.keyboard.up('KeyW');
  report.afterWalk = await page.evaluate(() => window.__game.player.S.pos.toArray().map((v) => +v.toFixed(2)));
  await page.keyboard.press('KeyJ'); await frames(20); await page.keyboard.press('KeyJ'); await frames(40);
  await page.keyboard.press('Digit2'); await frames(70);
  report.weaponAfterSwap = await page.evaluate(() => window.__game.player.weapon.def.id);
} else {
  // joystick por toque: arrasta no círculo do joystick
  const joy = await page.evaluate(() => window.__game.hud.C.joy._c);
  const cdp = await page.context().newCDPSession(page);
  const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await tp('touchStart', joy.x, joy.y); await frames(2);
  await tp('touchMove', joy.x, joy.y - joy.r * 0.9); await frames(90);
  await tp('touchEnd', 0, 0); await frames(5);
  report.afterTouchWalk = await page.evaluate(() => window.__game.player.S.pos.toArray().map((v) => +v.toFixed(2)));
  const atk = await page.evaluate(() => window.__game.hud.C.atk._c);
  await tp('touchStart', atk.x, atk.y); await frames(4); await tp('touchEnd', 0, 0); await frames(40);
}
log('captura treino');
await frames(120);
await shot(touch ? 'touch_training.png' : 'training.png');
report.combat = await page.evaluate(() => { const g = window.__game; return { stats: g.stats, playerHp: Math.round(g.player.sys.hp), drones: g.enemies.filter((e) => e.isDrone).map((d) => ({ alive: d.alive, state: d.state, y: +d.pos.y.toFixed(2) })) }; });
// enquadra um drone para conferir o modelo
await page.evaluate(() => { const g = window.__game; const d = g.enemies.find((e) => e.isDrone && e.alive); if (!d) return; const p = g.player.S.pos; g.cam.yaw = Math.atan2(d.pos.x - p.x, d.pos.z - p.z); g.cam.pitch = 0.18; g.cam.mode = 1; });
await frames(30); await shot(touch ? 'touch_drone.png' : 'drone.png');
await page.evaluate(() => { window.__game.cam.mode = 0; });
log('// pausa');
// pausa
await page.evaluate(() => window.__game.pause());
await frames(5); await shot(touch ? 'touch_pause.png' : 'pause.png');
report.pauseMenu = await page.$$eval('.title .mbtn', (b) => b.map((x) => x.textContent.trim()));
await page.click('[data-a="resume"]'); await frames(10);
report.resumed = await page.evaluate(() => window.__game._playing());
report.errors = errs.slice(0, 10); report.errorCount = errs.length;
console.log(JSON.stringify(report, null, 1));
await browser.close(); srv.close();
