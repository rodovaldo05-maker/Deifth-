// OVERDRIVE — ECLIPSE PULSAR: Dual Core, Pulsar Burst, Twin Nitro, Supernova, refrigeração dupla e estabilizadores.
// Ficha OVERDRIVE_ECLIPSE_PULSAR_Ficha_Balanceada.
// - Dual Core: dois V8 7.4 biturbo; o dianteiro aciona o eixo dianteiro, o traseiro o eixo traseiro (unidades motrizes
//   do vehicle.js). Cada motor tem rotação, turbo, limitador, temperatura e integridade próprios; as rotações NÃO são
//   forçadas iguais (cada uma segue seu eixo). Uma central reparte a demanda: se um motor perde integridade ou superaquece,
//   ele entrega menos e o outro recebe a demanda que sobrar (até o próprio limite). O torque vai às rodas pela marcha,
//   diferencial e eficiência — nunca aplicado direto ao chassi.
// - Bônus (sobre a potência combinada, sempre via torque do motor, limitado pela aderência como qualquer torque):
//   Burst +25 % por 3 s (carga 100 % por condução válida; recarga mínima 30 s); Nitro dianteiro +10 % por 8 s, traseiro
//   +15 % por 6 s, sincronizado +25 % por 4 s (consome os dois); Supernova (Overdrive) pico +45 % e SUBSTITUI os demais;
//   teto total 45 %. Velocidade máxima normal 425 km/h; 450 km/h temporária na Supernova, voltando aos poucos.
// - Estabilizadores traseiros retráteis: abrem em arrancadas/retas (amortecem guinada), recolhem em curva fechada e drift.
import { clamp, smoothstep } from './math.js';

const KMH = 1 / 3.6;
export const PULSAR = {
  burst: 0.25, burstDur: 3, burstMinCycle: 30,
  nitroF: { bonus: 0.10, dur: 8 }, nitroR: { bonus: 0.15, dur: 6 }, nitroSync: { bonus: 0.25, dur: 4 },
  cap: 0.45, vNormal: 425 * KMH, vSuper: 450 * KMH,
};

export function pulsarInit(v) {
  if (!v.rt.dual) { v.pul = null; return; }
  const e0 = v.engine;
  v.engine2 = { omega: e0.omega, rpm: e0.rpm, boost: 0, limiterT: 0, torque: 0, load: 0, throttle: 0, blowoff: 0, backfire: 0 };
  v.pul = {
    units: [{ eng: v.engine, split: [1, 0], mul: 1, k: 0 }, { eng: v.engine2, split: [0, 1], mul: 1, k: 1 }],
    nitroF: 1, nitroR: 1, active: null, activeT: 0, nitroOn: false, press: false, lastIn: 0,
    burst: 0, burstT: 0, burstCycle: PULSAR.burstMinCycle, burstReq: false,
    temp: [90, 90], integ: [1, 1], stab: 0, yawDamp: 0,
    speedCap: PULSAR.vNormal, bonus: 0, lastAvg: 1,
  };
}
export function pulsarReset(v) {
  if (!v.pul) return;
  const p = v.pul; p.active = null; p.activeT = 0; p.burstT = 0; p.temp = [90, 90]; p.stab = 0; p.speedCap = PULSAR.vNormal;
  v.engine2.omega = v.engine.omega; v.engine2.boost = 0;
}

// antes da física: comandos, cargas, bônus e repartição de demanda
export function pulsarStep(v, dt) {
  const p = v.pul, rt = v.rt, sp = v.speed;
  const contacts = v.wheels.filter((w) => w.contact).length;
  // ---- reservas de nitro: recarga do jogo (drift/salto/velocidade) e consumo do Overdrive chegam por v.nitro ----
  const avg = (p.nitroF + p.nitroR) / 2, delta = v.nitro - p.lastAvg;
  if (Math.abs(delta) > 1e-9) { p.nitroF = clamp(p.nitroF + delta, 0, 1); p.nitroR = clamp(p.nitroR + delta, 0, 1); }
  // ---- Twin Nitro: um toque = traseiro (+15 %) ou dianteiro (+10 %); segundo toque com o outro disponível = sincronizado ----
  const lvl = v.input.nitro > 0.5 ? 1 : 0;
  const press = p.press || (lvl && !p.lastIn); p.lastIn = lvl; p.press = false;
  if (press) {
    if (!p.active) { if (p.nitroR > 0.05) start(p, 'R'); else if (p.nitroF > 0.05) start(p, 'F'); }
    else if (p.active === 'R' && p.nitroF > 0.05) start(p, 'S');
    else if (p.active === 'F' && p.nitroR > 0.05) start(p, 'S');
  }
  let nb = 0;
  if (p.active) {
    const D = p.active === 'F' ? PULSAR.nitroF : p.active === 'R' ? PULSAR.nitroR : PULSAR.nitroSync;
    p.activeT -= dt;
    // consumo proporcional ao tempo (sem reativação gratuita nem reserva negativa)
    if (p.active !== 'R') p.nitroF = Math.max(0, p.nitroF - dt / D.dur * (p.active === 'S' ? p.syncF : 1));
    if (p.active !== 'F') p.nitroR = Math.max(0, p.nitroR - dt / D.dur * (p.active === 'S' ? p.syncR : 1));
    const empty = p.active === 'F' ? p.nitroF <= 0 : p.active === 'R' ? p.nitroR <= 0 : p.nitroF <= 0 && p.nitroR <= 0;
    if (p.activeT <= 0 || empty) { v.events.push({ type: 'nitroOff', pulsar: p.active }); p.active = null; }
    else if (v.thr > 0.3 && v.gear > 0) nb = D.bonus;
  }
  p.nitroOn = !!p.active && nb > 0;
  v.nitro = (p.nitroF + p.nitroR) / 2; p.lastAvg = v.nitro;
  // ---- Pulsar Burst: carrega só em condução válida (andando, rodas no chão, fora da própria descarga) ----
  p.burstCycle += dt;
  if (p.burstT > 0) p.burstT -= dt;
  else if (sp > 8 && v.speedFwd > 0 && contacts >= 3) p.burst = Math.min(1, p.burst + dt / PULSAR.burstMinCycle * clamp(sp / 30, 0.35, 1.25));
  if (p.burstReq) {
    p.burstReq = false;
    if (p.burst >= 1 && p.burstT <= 0 && p.burstCycle >= PULSAR.burstMinCycle) { p.burstT = PULSAR.burstDur; p.burst = 0; p.burstCycle = 0; v.events.push({ type: 'pulsarBurst' }); }
    else v.events.push({ type: 'pulsarBurstDenied' });
  }
  const bt = PULSAR.burstDur - p.burstT, bb = p.burstT > 0 ? PULSAR.burst * smoothstep(0, 0.3, bt) * smoothstep(0, 0.3, p.burstT) : 0;
  // ---- Supernova (Overdrive): substitui os demais bônus; teto total 45 % ----
  const sn = (v.modeFx.supernova ? v.modeRamp : 0);
  p.bonus = sn > 0.01 ? 0 : Math.min(PULSAR.cap, nb + bb);
  // velocidade temporária 450 km/h; ao terminar volta aos poucos (≈ 6 km/h por s), sem travar o carro
  p.speedCap = sn > 0.01 ? PULSAR.vSuper : Math.max(PULSAR.vNormal, p.speedCap - 6 * KMH * dt);
  // ---- refrigeração dupla e integridade por motor; repartição de demanda pela central ----
  const deliv = [0, 0];
  for (let k = 0; k < 2; k++) {
    const u = p.units[k], heatIn = u.eng.load * (0.9 + 2.2 * (p.bonus + sn * 0.45)) * (u.eng.rpm / rt.engine.redline);
    const cool = (p.temp[k] - 85) * (0.04 + 0.0012 * sp);
    p.temp[k] = clamp(p.temp[k] + (heatIn * 2.2 - cool) * dt, 80, 140);
    const hot = 1 - 0.55 * smoothstep(112, 132, p.temp[k]);                     // superaquecimento reduz a entrega
    p.integ[k] = Math.min(p.integ[k], 1 - (k === 0 ? v.damage : v.damage * 0.8)); // dano funcional (colisões)
    const integ = p.integ[k] < 0.35 ? 0.4 * p.integ[k] / 0.35 : 0.4 + 0.6 * (p.integ[k] - 0.35) / 0.65; // motor avariado entrega pouco
    deliv[k] = clamp(hot * integ, 0, 1);
  }
  // demanda que um motor não entrega vai para o outro, até 100 % do próprio limite
  const lack = [1 - deliv[0], 1 - deliv[1]];
  const contactK = clamp(contacts / 4, 0.25, 1);                                // perda de contato: menos entrega
  for (let k = 0; k < 2; k++) {
    const extra = Math.min(lack[1 - k] * 0.5, 1 - deliv[k]);
    p.units[k].mul = (deliv[k] + extra * (v.thr < 0.95 ? 1 : 0)) * (1 + p.bonus) * (sn > 0.01 ? contactK : 1);
  }
  // ---- estabilizadores traseiros retráteis ----
  const launch = v.thr > 0.6 && Math.abs(v.input.steer) < 0.25 && (v.driftIntent || 0) <= 0 && Math.abs(v.beta) < 0.15;
  const target = !p.stabBroken && (launch || p.burstT > 0 || sn > 0.01) ? 1 : 0;
  const was = p.stab > 0.5;
  p.stab += clamp(target - p.stab, -dt / 0.35, dt / 0.35);
  if ((p.stab > 0.5) !== was) v.events.push({ type: 'stabilizer', open: p.stab > 0.5 });
  // amortece guinada em arrancada/reta; nada em curva fechada ou drift intencional
  p.yawDamp = p.stab * (Math.abs(v.input.steer) > 0.5 || (v.driftIntent || 0) > 0 ? 0 : 1.8);
}
function start(p, kind) {
  if (kind === 'S') {
    // sincronizado: 4 s gastando o que resta das duas reservas (proporcional)
    p.syncF = p.nitroF > 0 ? 1 : 0; p.syncR = p.nitroR > 0 ? 1 : 0;
    p.activeT = PULSAR.nitroSync.dur * Math.min(1, Math.max(p.nitroF, p.nitroR) + 0.001);
  } else p.activeT = (kind === 'F' ? PULSAR.nitroF.dur * p.nitroF : PULSAR.nitroR.dur * p.nitroR);
  p.active = kind;
}
// depois da física: nada a corrigir no chassi (os bônus já passaram pelo trem de força)
export function pulsarPost(v) { void v; }
// pedido manual do Burst (botão/tecla)
export function requestBurst(v) { if (v.pul) v.pul.burstReq = true; }
export function pulsarNitroPress(v) { if (v.pul) v.pul.press = true; }
