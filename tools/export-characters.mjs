// Exporta todas as formas (Cavalo Demônio e Besta) (malhas + esqueleto + todas as animações) para models/personagens/*.glb.
// Uso: node --import ./tests/register.mjs tools/export-characters.mjs
import fs from 'node:fs';
import { createCharacter, FORMS } from '../js/characters/index.js';
import { GLTFExporter } from '../js/vendor/three/addons/exporters/GLTFExporter.js';

// o exportador usa FileReader (API de navegador) para montar o binário
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then((b) => { this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(b).toString('base64')}`; this.onloadend?.(); }); }
};

const out = new URL('../models/personagens/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
for (const id of Object.keys(FORMS)) {
  const c = createCharacter(id);
  c.skeleton.pose();
  const glb = await new GLTFExporter().parseAsync(c.root, { binary: true, animations: c.clips });
  fs.writeFileSync(new URL(`${id}.glb`, out), Buffer.from(glb));
  console.log(`${id}.glb`.padEnd(18), (glb.byteLength / 1048576).toFixed(2), 'MB ·', c.tris, 'triângulos ·', c.bones, 'ossos ·', c.clipNames.join(', '));
}
