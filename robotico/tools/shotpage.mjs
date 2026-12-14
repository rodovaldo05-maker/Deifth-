// Captura uma página após executar um script: node tools/shotpage.mjs <url> <script.js|-> <saida.png> [quadros] [LxA]
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [, , rel, file, outPng, nf = '30', size = '960x540'] = process.argv;
const [W, H] = size.split('x').map(Number);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png' };
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.addInitScript('window.__fixedFrames = 1;');
await page.goto(`http://localhost:${srv.address().port}/${rel}`);
await page.waitForFunction(() => window.__ready === true || window.__bootError, null, { timeout: 120000 });
const frames = (k) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), k);
if (file && file !== '-') { const code = fs.readFileSync(file, 'utf8'); for (const part of code.split('//--frames')) { const r = await page.evaluate(part); if (r !== undefined) console.log(JSON.stringify(r)); await frames(+nf); } }
else await frames(+nf);
await page.screenshot({ path: outPng });
if (errs.length) console.log('page errors:', errs.slice(0, 5));
await browser.close(); srv.close();
