// Avalia um script JS dentro de uma página de teste: node tools/evalpage.mjs <url> <arquivo.js> [quadros_antes]
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [, , rel, file, pre = '20'] = process.argv;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.addInitScript(`window.__fixedFrames = ${process.env.FF || 2};`);
await page.goto(`http://localhost:${srv.address().port}/${rel}`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
await page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), +pre);
try { console.log(JSON.stringify(await page.evaluate(fs.readFileSync(file, "utf8")), null, process.env.COMPACT ? 0 : 1)); } catch (e) { console.log('eval error', e.message); }
if (errs.length) console.log('page errors:', errs.slice(0, 5));
await browser.close(); srv.close();
