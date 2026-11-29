// Gera assets/vehicles/<id>/manifest.json para todos os carros (peças, malhas, triângulos, materiais e caixas),
// montando cada carro no navegador (dev/showroom.html). Uso: node tools/serve.mjs & node tools/export-manifests.cjs [porta]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const port = process.argv[2] || 8080;
  const ids = JSON.parse(require('child_process').execSync(`node --input-type=module -e "import('${path.resolve(__dirname, '../js/data/cars.js')}').then(m=>console.log(JSON.stringify(m.CARS.map(c=>c.id))))"`).toString());
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 320, height: 200 } });
  const index = [];
  for (const id of ids) {
    await p.goto(`http://localhost:${port}/dev/showroom.html?cars=${id}&w=320&h=200`);
    await p.waitForFunction(() => window.__done === true, null, { timeout: 120000 });
    const man = await p.evaluate(() => window.__manifests[0]);
    const dir = path.resolve(__dirname, '../assets/vehicles', id); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(man, null, 1) + '\n');
    index.push({ id, brand: man.brand, name: man.name, parts: man.parts.length, triangles: man.triangles });
    console.log(id.padEnd(26), 'peças', String(man.parts.length).padStart(3), 'triângulos', man.triangles);
  }
  fs.writeFileSync(path.resolve(__dirname, '../assets/vehicles/index.json'), JSON.stringify(index, null, 1) + '\n');
  await b.close();
})();
