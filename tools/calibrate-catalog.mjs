// Calibra marcha final e Cd dos carros gerados para a velocidade final da ficha, MEDINDO na física
// (reta plana, sem vento). Não impõe nada em corrida: só grava os parâmetros em js/data/catalog_cal.js.
// Uso: node tools/calibrate-catalog.mjs [filtro]
import fs from 'node:fs';
import { CARS } from '../js/data/cars.js';
import { newBuildConfig } from '../js/data/parts.js';
import { measure } from '../js/game/measure.js';
import { CAL } from '../js/data/catalog_cal.js';
const only = process.argv[2];
const out = { ...CAL };
for (const car0 of CARS.filter((c) => (c.generated || c.calibrate) && (!only || c.id.includes(only)))) {
  const car = JSON.parse(JSON.stringify(car0));
  const target = car.targets.top;
  let best = null;
  for (let it = 0; it < 7; it++) {
    const m = measure(car, newBuildConfig(car));
    const err = m.top / target - 1;
    if (!best || Math.abs(err) < Math.abs(best.err)) best = { err, final: car.gearbox.final, cd: car.aero.Cd, top: m.top, t100: m.t0_100 };
    if (Math.abs(err) < 0.012) break;
    // rotação no topo: se o carro bate no corte, alonga a marcha; senão ajusta o arrasto (dentro da faixa plausível)
    const gearTop = (car.engine.limiter * Math.PI / 30) / (car.gearbox.ratios.at(-1) * car.gearbox.final) * car.wheelR.R * 3.6;
    if (err > 0) { car.aero.Cd = +(car.aero.Cd * (1 + err * 2.6)).toFixed(4); if (gearTop > target * 1.08) car.gearbox.final = +(car.gearbox.final * (1 + err * 0.5)).toFixed(4); }
    else { if (gearTop < target * 1.02) car.gearbox.final = +(car.gearbox.final * (1 + err * 1.05)).toFixed(4); else car.aero.Cd = +(car.aero.Cd * (1 + err * 2.6)).toFixed(4); }
    car.aero.Cd = Math.min(0.75, Math.max(0.2, car.aero.Cd));
  }
  out[car.id] = { final: +best.final.toFixed(4), cd: +best.cd.toFixed(4) };
  console.log(car.id.padEnd(24), 'alvo', target, 'medido', Math.round(best.top), `(${(best.err * 100).toFixed(1)}%)`, '0–100', best.t100?.toFixed(2), 'alvo', car.targets.t100, 'Cd', best.cd.toFixed(3), 'final', best.final.toFixed(3));
}
fs.writeFileSync(new URL('../js/data/catalog_cal.js', import.meta.url), '// Gerado por tools/calibrate-catalog.mjs: marcha final e Cd ajustados por medição na física (velocidade final)\nexport const CAL = ' + JSON.stringify(out, null, 1).replace(/\n\s*/g, ' ') + ';\n');
