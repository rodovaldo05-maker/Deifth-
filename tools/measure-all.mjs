// Mede todos os carros na física (reta plana, pneus na temperatura ideal, configuração original, sem nitro)
// e grava docs/medicoes.json. Uso: node tools/measure-all.mjs
import fs from 'node:fs';
import { CARS } from '../js/data/cars.js';
import { newBuildConfig } from '../js/data/parts.js';
import { measure, ratings } from '../js/game/measure.js';
const rows = [];
for (const car of CARS) {
  const cfg = newBuildConfig(car), m = measure(car, cfg), r = ratings(car, cfg, m), st = m.stats;
  const tg = car.targets || {};
  rows.push({ id: car.id, brand: car.brand, name: car.name, cv: Math.round(st.peakPower / 735.49875), nm: Math.round(st.peakTorque), mass: car.mass, drive: car.drive,
    t100: +(m.t0_100 ?? NaN).toFixed(2), t200: m.t0_200 ? +m.t0_200.toFixed(2) : null, top: Math.round(m.top), brake100: +m.brake100.toFixed(1), latG: +m.latG.toFixed(2),
    PI: r.PI, cls: r.cls, primary: r.primary, secondary: r.secondary,
    target: { cv: tg.cv, nm: tg.nm, top: tg.top, t100: tg.t100, cls: car.classTarget }, price: car.price });
  console.log(car.id.padEnd(24), rows.at(-1).cv, 'cv', rows.at(-1).nm, 'Nm', '0–100', rows.at(-1).t100, '/', tg.t100 ?? '-', 'final', rows.at(-1).top, '/', tg.top ?? '-', r.cls, '/', car.classTarget ?? '-');
}
fs.writeFileSync(new URL('../docs/medicoes.json', import.meta.url), JSON.stringify(rows, null, 1) + '\n');
