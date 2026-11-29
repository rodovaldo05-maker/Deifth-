// Copia os arquivos do jogo para www/ (pasta web empacotada no APK pelo Capacitor)
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
for (const p of ['index.html', 'manifest.webmanifest', 'css', 'js', 'assets']) fs.cpSync(path.join(root, p), path.join(out, p), { recursive: true });
console.log('www/ pronto');
