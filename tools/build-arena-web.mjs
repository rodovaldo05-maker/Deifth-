// Monta a pasta web da Arena Fruto Perdido (para o APK e para o artefato publicado).
// uso: node tools/build-arena-web.mjs <pasta-de-saída> [--entry arena|viewer]
//  · arena  (APK): index.html = arena, personagens.html = visualizador
//  · viewer (artefato): index.html = visualizador, arena.html = arena
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
const out = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(root, 'www-arena'));
const entry = args.includes('--entry') ? args[args.indexOf('--entry') + 1] : 'arena';
const fix = (s) => s.replaceAll('../js/', './js/').replaceAll('../assets/', './assets/');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
let arena = fix(read('dev/arena.html')), viewer = fix(read('dev/personagens.html'));
if (entry === 'arena') {
  viewer = viewer.replaceAll('href="arena.html"', 'href="index.html"');
  fs.writeFileSync(path.join(out, 'index.html'), arena);
  fs.writeFileSync(path.join(out, 'personagens.html'), viewer);
} else {
  arena = arena.replaceAll('href="personagens.html"', 'href="index.html"');
  fs.writeFileSync(path.join(out, 'index.html'), viewer);
  fs.writeFileSync(path.join(out, 'arena.html'), arena);
}
for (const d of ['characters', 'combat', 'render', 'data', 'physics']) fs.cpSync(path.join(root, 'js', d), path.join(out, 'js', d), { recursive: true });
fs.cpSync(path.join(root, 'js/vendor/three'), path.join(out, 'js/vendor/three'), { recursive: true });
fs.cpSync(path.join(root, 'assets/frutas'), path.join(out, 'assets/frutas'), { recursive: true });
console.log(`arena web (${entry}) em ${out}`);
