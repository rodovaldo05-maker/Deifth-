// Captura de tela com Playwright (Chromium pré-instalado). Uso:
// node tools/shot.mjs <url-relativa> <saida.png> [largura] [altura] [espera_ms]
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [, , rel = 'index.html', out = 'shot.png', w = '1280', h = '720', wait = '1500'] = process.argv;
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
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack}`));
await page.goto(`http://localhost:${port}/${rel}`);
try { await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 }); } catch { logs.push('[timeout] __ready não ficou true'); }
await page.waitForTimeout(+wait);
if (process.env.EVAL) { try { const r = await page.evaluate(process.env.EVAL); logs.push('[eval] ' + JSON.stringify(r)); } catch (e) { logs.push('[eval-error] ' + e.message); } }
await page.screenshot({ path: out });
console.log(logs.join('\n'));
await browser.close(); srv.close();
