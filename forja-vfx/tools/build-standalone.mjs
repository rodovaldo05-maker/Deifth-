// Gera standalone/forja-vfx.html: um único arquivo com todo o editor e a
// biblioteca Three.js embutidos. Abre direto do disco (file://), offline.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = p => path.join(root, p);

const result = await build({
  entryPoints: [r('src/main.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  target: ['es2020'],
  legalComments: 'inline',
  alias: { three: r('libs/three/three.module.min.js') },
  plugins: [{
    name: 'three-addons',
    setup(b) {
      b.onResolve({ filter: /^three\/addons\// }, a => ({ path: r('libs/three/addons/' + a.path.slice('three/addons/'.length)) }));
    },
  }],
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync(r('src/editor/editor.css'), 'utf8');
let html = fs.readFileSync(r('index.html'), 'utf8');
html = html
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}\n</style>`)
  .replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '')
  .replace(/<script type="module" src="src\/main.js"><\/script>/, () => `<script>\n${js}\n</script>`);
fs.mkdirSync(r('standalone'), { recursive: true });
fs.writeFileSync(r('standalone/forja-vfx.html'), html);
console.log(`standalone/forja-vfx.html: ${(html.length / 1024).toFixed(0)} KB`);
