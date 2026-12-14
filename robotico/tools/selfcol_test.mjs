// Teste de autocolisão: roda uma sequência com todas as ações (corrida, giro, salto, dash, combo, pesado,
// defesa, troca, mira/tiro com fuzil e canhão, habilidade, queda/ragdoll e recuperação) e mede a maior
// interpenetração entre cápsulas de segmentos não adjacentes, com a correção ligada e desligada.
// Uso: node tools/selfcol_test.mjs [selfcol=1|0]   (CH=razor para outro chassi)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(root, p);
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const port = srv.address().port;
const on = (process.argv[2] ?? '1') !== '0';
const FALL = !!process.env.FALL; // só queda + recuperação
const script = FALL ? [] : [
  { t0: 1, t1: 3, move: [0, 1] }, { t0: 3, t1: 4.5, move: [1, 0.6] }, { t0: 4.5, t1: 5, move: [-1, 0] },
  { t0: 5.2, t1: 5.3, press: 'jumpPressed' }, { t0: 6.6, t1: 6.7, press: 'dashPressed', move: [0, 1] },
  { t0: 7.6, t1: 7.7, press: 'attackPressed' }, { t0: 8.0, t1: 8.1, press: 'attackPressed' }, { t0: 8.4, t1: 8.5, press: 'attackPressed' },
  { t0: 9.8, t1: 10.5, press: 'attackPressed', attack: true }, { t0: 11.5, t1: 12.8, defend: true },
  { t0: 13, t1: 13.1, press: 'swapPressed' }, { t0: 14.5, t1: 16.5, aim: true }, { t0: 15, t1: 16.4, attack: true, aim: true },
  { t0: 16.6, t1: 18.2, move: [0.4, 1] }, { t0: 18.4, t1: 18.5, press: 'swapPressed' }, { t0: 20, t1: 21.8, aim: true }, { t0: 20.4, t1: 21.4, attack: true, aim: true },
  { t0: 22, t1: 23.5, move: [-1, 0.5] }, { t0: 23.7, t1: 23.8, press: 'abilityPressed' }, { t0: 25.5, t1: 25.6, press: 'swapPressed' },
  { t0: 26.5, t1: 27.5, defend: true, move: [0, -1] }, { t0: 27.6, t1: 28, move: [0, 1] },
];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message + '\n' + e.stack));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.addInitScript(`window.__fixedFrames = 6; window.__script = ${JSON.stringify(script)};`);
await page.goto(`http://localhost:${port}/tools/playtest.html?noboot=1&grass=0&q=baixo&measure=1&selfcol=${on ? 1 : 0}&pos=0,0.02,20${process.env.CH ? '&ch=' + process.env.CH : ''}`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
// sequência animada até 28 s de simulação
for (let t0 = Date.now(); ;) {
  const ticks = await page.evaluate(() => window.__g.ticks);
  if (ticks >= (FALL ? 90 : 28 * 60)) break;
  if (errs.length || Date.now() - t0 > 600000) { console.log(JSON.stringify({ selfcol: on, aborted: true, ticks, errors: errs.slice(0, 5) })); await browser.close(); srv.close(); process.exit(1); }
  await new Promise((r) => setTimeout(r, 1000));
}
const anim = await page.evaluate(() => {
  const sc = window.__g.actor.anim.selfCol, st = sc.stats;
  const top = Object.entries(st.byPair).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}=${(v * 100).toFixed(1)}cm`);
  const after = Object.entries(st.after || {}).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k}=${(v * 100).toFixed(1)}cm`);
  const groups = st.groups || {};
  return { after, groups: Object.entries(groups).sort((a, b) => b[1].max - a[1].max).slice(0, 25).map(([g, v]) => `${g} n${v.n} max${(v.max * 100).toFixed(1)} t${(v.f0 / 60).toFixed(1)}`), frames: st.frames, maxBefore: st.maxBefore, maxAfter: st.maxAfter, meanAfter: st.sumAfter / Math.max(1, st.frames), contactsBefore: st.contactsBefore, contactsAfter: st.contactsAfter, top, segs: sc.segs.map((s) => `${s.name}:${s.caps.length}x r${s.caps.map((c) => c.r.toFixed(3)).join('/')}`), weapons: [...sc.weapons.values()].map((s) => `${s.name}:${s.caps.length}x`), pairs: sc.bodyPairs.length };
});
// queda: golpe forte -> ragdoll; mede interpenetração das cápsulas do ragdoll até recuperar
await page.evaluate(() => { const st = window.__g.actor.anim.selfCol.stats; st.groups = {}; st.after = {}; st.maxAfter = 0; });
await page.evaluate(() => { const a = window.__g.actor; window.__rdMax = 0; window.__rdN = 0; a.armorT = 0; a.receiveHit({ damage: 30, stab: 140, dir: new a.S.pos.constructor(0.3, 0.2, -1).normalize(), point: a.S.pos.clone().setY(a.S.pos.y + 1.4), kind: 'impact', part: 'torso', hitId: 'teste', launch: true }); });
const rd = await page.evaluate(() => new Promise((res) => {
  const a = window.__g.actor; let n = 0, max = 0, sawRag = false, sawRec = false, recMax = 0;
  const f = () => {
    n++;
    if (a.S.mode === 'ragdoll') { sawRag = true; if (a.rd.time > 0.25) max = Math.max(max, a.rd.selfPen || 0); }
    if (a.S.mode === 'recover') { sawRec = true; recMax = Math.max(recMax, a.anim.selfCol.lastMax || 0); }
    if ((sawRec && a.S.mode !== 'recover' && a.S.mode !== 'ragdoll') || n > 900) return res({ sawRag, sawRec, ragdollMaxPen: max, recoverMaxBefore: recMax, endMode: a.S.mode, frames: n });
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}));
const fin = await page.evaluate(() => { const st = window.__g.actor.anim.selfCol.stats; return { recoverMaxAfter: st.maxAfter, groups: Object.entries(st.groups || {}).sort((a, b) => b[1].max - a[1].max).slice(0, 12).map(([g, v]) => `${g} n${v.n} max${(v.max * 100).toFixed(1)}`) }; });
console.log(JSON.stringify({ selfcol: on, anim, rd, fin, errors: errs.slice(0, 5) }, null, 1));
await browser.close(); srv.close();
