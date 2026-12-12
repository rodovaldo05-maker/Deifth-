// Sequência de capturas para revisar animação: node tools/seq.mjs <url> <prefixo> <n> <quadros_entre> [W H]
// Usa window.__fixedFrames (ticks fixos por quadro de render) para avançar a simulação de forma determinística.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [, , rel, prefix = 'seq', n = '6', gap = '10', w = '960', h = '540'] = process.argv;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(root, p.endsWith('/') ? p + 'index.html' : p);
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const port = srv.address().port;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (!/ReadPixels|GPU stall/.test(m.text())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack}`));
await page.addInitScript(`window.__fixedFrames = ${process.env.FF || 2};`);
await page.goto(`http://localhost:${port}/${rel}`);
try { await page.waitForFunction(() => window.__ready === true, null, { timeout: 90000 }); } catch { logs.push('[timeout]'); }
const waitFrames = (k) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), k);
if (process.env.PRE) await waitFrames(+process.env.PRE);
for (let i = 0; i < +n; i++) {
  await page.screenshot({ path: `${prefix}${String(i).padStart(2, '0')}.png` });
  if (process.env.EVAL) { try { logs.push(`[${i}] ` + JSON.stringify(await page.evaluate(process.env.EVAL))); } catch (e) { logs.push('[eval-error] ' + e.message); } }
  await waitFrames(+gap);
}
console.log(logs.join('\n'));
await browser.close(); srv.close();
