// Sons das habilidades (guias V5.1, seção 07), sintetizados por código — nenhum arquivo de áudio.
// Disparo por evento (nunca por quadro ou partícula), pitch aleatório ±5%, limite de vozes com prioridade
// para o contato principal, pan estéreo pela posição e volumes independentes de efeitos e ambiente.
// Cavalo Demônio: passos humanos pesados, cascos, sopro de chama, chifrada, coice seco, pisão grave,
// estalo de fissura, relincho profundo. Besta: socos pesados, garras, mordida, joelho, ombro, rosnado,
// rugido, pressão energética e rajada — sem fogo crepitando e sem reutilizar o relincho do Cavalo.
// Tigre Branco: corte metálico seco, corte no ar, sino curto (marca), nota descendente (consumo), sino grave,
// notas metálicas da constelação, lâminas de solo, onda espiritual e rugidos espirituais com cauda — sem
// explosão de fogo e sem trovoada.
export const SFX_SR = 32000;

// ------------------------------------------------------------------ blocos de síntese (puros, testáveis)
let seed = 12345;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const TAU = Math.PI * 2;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** ataque linear até a, depois queda exponencial com constante d */
const env = (t, a, d) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / d));
const sweep = (t, T, f0, f1) => f0 * Math.pow(f1 / f0, Math.min(1, Math.max(0, t / T)));
const LP = (sr) => { let y = 0; return (x, fc) => { const a = Math.exp((-TAU * fc) / sr); y = (1 - a) * x + a * y; return y; }; };
const HP = (sr) => { const lp = LP(sr); return (x, fc) => x - lp(x, fc); };
const BP = (sr) => {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b2 = 0, a1 = 0, a2 = 0, lf = -1, lq = -1;
  return (x, fc, q) => {
    if (Math.abs(fc - lf) > 0.5 || q !== lq) { const w = (TAU * Math.min(fc, sr * 0.45)) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al; b0 = al / a0; b2 = -al / a0; a1 = (-2 * Math.cos(w)) / a0; a2 = (1 - al) / a0; lf = fc; lq = q; }
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y;
  };
};
const OSC = (sr) => { let ph = Math.random(); return (f, type) => { ph += f / sr; ph -= Math.floor(ph); return type === 'saw' ? 2 * ph - 1 : type === 'sq' ? (ph < 0.5 ? 1 : -1) : Math.sin(TAU * ph); }; };
const gen = (sec, sr, fn) => { const n = Math.ceil(sec * sr), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = fn(i / sr, i); return d; };
/** baque grave com queda de afinação */
const thumpF = (sr) => { const o = OSC(sr); return (t, f0, f1, T, d) => o(sweep(t, T, f0, f1)) * env(t, 0.003, d); };

const SYN = {
  golpeAr: (sr) => { const bp = BP(sr); return gen(0.26, sr, (t) => bp(rand(), t < 0.1 ? sweep(t, 0.1, 500, 2100) : sweep(t - 0.1, 0.16, 2100, 650), 1.3) * Math.sin(Math.PI * Math.min(1, t / 0.26)) ** 2 * 2.4); },
  giro: (sr) => { const bp = BP(sr); return gen(0.4, sr, (t) => bp(rand(), 320 + 1000 * Math.sin(Math.PI * t / 0.4), 1.2) * Math.sin(Math.PI * t / 0.4) ** 1.5 * (0.7 + 0.3 * Math.sin(TAU * 9 * t)) * 2.4); },
  salto: (sr) => { const bp = BP(sr); return gen(0.3, sr, (t) => bp(rand(), sweep(t, 0.3, 380, 1300), 1.2) * Math.sin(Math.PI * t / 0.3) * 1.8); },
  pisao: (sr) => { const th = thumpF(sr), hp = HP(sr), lp = LP(sr), lp2 = LP(sr); return gen(0.75, sr, (t) => Math.tanh((th(t, 95, 36, 0.18, 0.12) * 1.2 + hp(rand(), 2500) * env(t, 0.001, 0.006) * 0.8 + lp(rand(), 1600) * env(t, 0.003, 0.06) + lp2(rand(), 180) * env(t, 0.02, 0.25) * 2.2) * 1.5)); },
  pisaoGrave: (sr) => { const th = thumpF(sr), hp = HP(sr), lp = LP(sr), lp2 = LP(sr); return gen(1.1, sr, (t) => Math.tanh((th(t, 72, 28, 0.25, 0.2) * 1.4 + hp(rand(), 2200) * env(t, 0.001, 0.008) * 0.8 + lp(rand(), 1300) * env(t, 0.004, 0.09) * 1.1 + lp2(rand(), 160) * env(t, 0.03, 0.42) * 2.8) * 1.5)); },
  grave: (sr) => { const th = thumpF(sr), hp = HP(sr), lp = LP(sr), lp2 = LP(sr); return gen(1.6, sr, (t) => Math.tanh((th(t, 56, 24, 0.4, 0.45) * 1.6 + hp(rand(), 2000) * env(t, 0.001, 0.01) + lp(rand(), 900) * env(t, 0.005, 0.15) + lp2(rand(), 200) * env(t, 0.05, 0.7) * 3) * 1.4)); },
  sopro: (sr) => { const lp = LP(sr), lp2 = LP(sr); return gen(0.75, sr, (t) => (lp(rand(), 300 + 2700 * Math.sin(Math.PI * Math.min(1, t / 0.68)) ** 1.5) * 1.6 + lp2(rand(), 160) * 2) * env(t, 0.12, 0.22)); },
  jato: (sr) => { const bp = BP(sr), lp = LP(sr); return gen(0.5, sr, (t) => (bp(rand(), sweep(t, 0.12, 700, 2600), 1.5) * 1.6 + lp(rand(), 220) * 1.6) * env(t, 0.01, 0.13)); },
  arrancada: (sr) => { const th = thumpF(sr), bp = BP(sr), lp = LP(sr); return gen(0.5, sr, (t) => Math.tanh(th(t, 110, 50, 0.08, 0.08) + bp(rand(), sweep(t, 0.2, 400, 1600), 1) * env(t, 0.02, 0.12) * 1.8 + lp(rand(), 900) * env(t, 0.005, 0.2) * 0.8)); },
  assobio: (sr) => { const o = OSC(sr), bp = BP(sr); return gen(0.55, sr, (t) => { const f = sweep(t, 0.55, 1700, 2500) * (1 + 0.015 * Math.sin(TAU * 6 * t)); return (o(f) * 0.35 + bp(rand(), f, 6) * 0.8) * Math.sin(Math.PI * t / 0.55); }); },
  // relincho monstruoso: contorno sobe, trêmulo, desce; formantes e sub-oitava rosnada
  relinchoCurto: (sr) => relincho(sr, 0.85, 1),
  relincho: (sr) => relincho(sr, 1.5, 0.82),
  rugidoCurto: (sr) => rugido(sr, 0.95, 88),
  rugido: (sr) => rugido(sr, 1.7, 68),
  rosnado: (sr) => { const o = OSC(sr), lp = LP(sr); return gen(1.0, sr, (t) => Math.tanh(lp(o(56 + 6 * Math.sin(TAU * 2 * t), 'saw') + rand() * 0.4, 520) * (0.6 + 0.4 * Math.sin(TAU * 16 * t)) * sm(0, 0.15, t) * (1 - sm(0.7, 1, t)) * 3)); },
  hitLeve: (sr) => { const th = thumpF(sr), bp = BP(sr), hp = HP(sr); return gen(0.22, sr, (t) => Math.tanh(th(t, 170, 70, 0.05, 0.04) * 1.2 + bp(rand(), 1800, 1.2) * env(t, 0.001, 0.016) * 2 + hp(rand(), 4000) * env(t, 0.0005, 0.003))); },
  hitPesado: (sr) => { const th = thumpF(sr), bp = BP(sr), lp = LP(sr), lp2 = LP(sr); return gen(0.45, sr, (t) => Math.tanh((th(t, 115, 45, 0.09, 0.09) * 1.4 + lp(rand(), 2400) * env(t, 0.002, 0.05) * 1.3 + bp(rand(), 1200, 1) * env(t, 0.001, 0.02) * 2 + lp2(rand(), 200) * env(t, 0.01, 0.14) * 1.8) * 1.4)); },
  garra: (sr) => { const bp = BP(sr); return gen(0.32, sr, (t) => { let s = 0; for (const t0 of [0, 0.045, 0.09]) { const u = t - t0; if (u >= 0 && u < 0.08) s += env(u, 0.004, 0.025); } return bp(rand(), 5200 - 2800 * ((t * 22) % 1), 1.8) * s * 2.2; }); },
  mordida: (sr) => { const th = thumpF(sr), hp = HP(sr), lp = LP(sr); return gen(0.38, sr, (t) => Math.tanh(hp(rand(), 3000) * (env(t, 0.0005, 0.002) + env(t - 0.03, 0.0005, 0.002)) * 1.6 + th(t, 210, 90, 0.05, 0.05) + lp(rand() * (Math.random() < 0.3 ? 1 : 0.2), 1400) * env(t - 0.02, 0.005, 0.1) * 2.5)); },
  joelho: (sr) => { const th = thumpF(sr), bp = BP(sr); return gen(0.3, sr, (t) => Math.tanh(th(t, 150, 70, 0.06, 0.06) * 1.3 + bp(rand(), 600, 1) * env(t, 0.001, 0.02) * 2)); },
  ombro: (sr) => { const th = thumpF(sr), bp = BP(sr); return gen(0.42, sr, (t) => Math.tanh(th(t, 92, 44, 0.1, 0.1) * 1.4 + bp(rand(), 700, 1) * env(t, 0.002, 0.06) * 2 + (Math.sin(TAU * 900 * t) * 0.25 + Math.sin(TAU * 1530 * t) * 0.15) * env(t, 0.001, 0.05))); },
  chifrada: (sr) => { const th = thumpF(sr), bp = BP(sr); return gen(0.48, sr, (t) => Math.tanh(th(t, 125, 55, 0.08, 0.08) * 1.3 + bp(rand(), sweep(t, 0.25, 3000, 900), 3) * env(t, 0.01, 0.12) * 3)); },
  coice: (sr) => { const th = thumpF(sr), hp = HP(sr), bp = BP(sr); return gen(0.36, sr, (t) => Math.tanh(hp(rand(), 3000) * env(t, 0.0005, 0.004) * 1.4 + th(t, 140, 55, 0.05, 0.05) * 1.3 + bp(rand(), 2200, 2) * env(t, 0.001, 0.02) * 1.6)); },
  agarrar: (sr) => { const th = thumpF(sr), bp = BP(sr); return gen(0.3, sr, (t) => Math.tanh(th(t, 120, 70, 0.05, 0.05) + bp(rand(), 1500, 0.8) * env(t, 0.005, 0.08) * (0.6 + 0.4 * Math.sin(TAU * 40 * t)) * 1.5)); },
  guarda: (sr) => { const th = thumpF(sr), bp = BP(sr); return gen(0.36, sr, (t) => Math.tanh((Math.sin(TAU * 420 * t) * Math.exp(-t / 0.08) + 0.6 * Math.sin(TAU * 1130 * t) * Math.exp(-t / 0.05) + 0.4 * Math.sin(TAU * 1870 * t) * Math.exp(-t / 0.035)) * 0.7 + th(t, 100, 60, 0.04, 0.04) * 0.8 + bp(rand(), 2500, 1.5) * env(t, 0.0005, 0.01) * 1.5)); },
  parry: (sr) => gen(0.8, sr, (t) => ([[1320, 0.25, 1], [1980, 0.18, 0.5], [2640, 0.12, 0.35], [3960, 0.08, 0.2]].reduce((s, [f, d, a]) => s + Math.sin(TAU * f * t) * Math.exp(-t / d) * a, 0) * (0.9 + 0.1 * Math.sin(TAU * 7 * t)) * 0.6 + (t < 0.002 ? rand() * 0.6 : 0))),
  quebraGuarda: (sr) => { const th = thumpF(sr), bp = BP(sr); const pings = Array.from({ length: 12 }, () => [Math.random() * 0.2, 1500 + Math.random() * 3000]); return gen(0.8, sr, (t) => Math.tanh(th(t, 100, 40, 0.12, 0.12) * 1.2 + bp(rand(), 3000, 1) * env(t, 0.001, 0.08) * 2 + pings.reduce((s, [t0, f]) => s + (t >= t0 ? Math.sin(TAU * f * (t - t0)) * Math.exp(-(t - t0) / 0.03) * 0.3 : 0), 0))); },
  fissura: (sr) => { const lp = LP(sr), bp = BP(sr); const cl = Array.from({ length: 28 }, () => Math.random() ** 1.6 * 0.38); return gen(0.65, sr, (t) => bp(rand(), 2200, 1.5) * cl.reduce((s, t0) => s + env(t - t0, 0.0003, 0.003), 0) * 2.5 + lp(rand(), 150) * env(t, 0.02, 0.22) * 2); },
  pressao: (sr) => { const bp = BP(sr), o = OSC(sr), o2 = OSC(sr); return gen(1.3, sr, (t) => { const u = t / 1.3, a = sm(0, 1, u) ** 2 * (1 - sm(0.93, 1, u)); return Math.tanh((bp(rand(), sweep(t, 1.3, 200, 1400), 2) * 1.6 + o(sweep(t, 1.3, 55, 110)) * 0.8 + o2(sweep(t, 1.3, 300, 900)) * 0.12) * a * 1.4); }); },
  rajada: (sr) => { const lp = LP(sr), bp = BP(sr), o = OSC(sr); return gen(1.8, sr, (t) => { const a = env(t, 0.03, 10) * (1 - sm(1.3, 1.8, t)); return Math.tanh((lp(rand(), 1800) * 0.9 + o(46) * 0.9 + bp(rand(), 400 + 120 * Math.sin(TAU * 3 * t), 2) * 1.2) * a * (0.85 + 0.15 * Math.sin(TAU * 13 * t)) * 1.3); }); },
  pulso: (sr) => { const th = thumpF(sr), bp = BP(sr); return gen(0.3, sr, (t) => Math.tanh(th(t, 82, 40, 0.08, 0.08) * 1.3 + bp(rand(), 900, 1) * env(t, 0.002, 0.05) * 1.6)); },
  despertar: (sr) => { const bp = BP(sr), th = thumpF(sr), lp = LP(sr); return gen(1.7, sr, (t) => { const sw = t < 0.55 ? bp(rand(), sweep(t, 0.55, 200, 1600), 2) * sm(0, 0.55, t) ** 2 * 1.8 : 0; const u = t - 0.55; const boom = u >= 0 ? th(u, 60, 26, 0.35, 0.4) * 1.6 + lp(rand(), 400) * env(u, 0.005, 0.5) * 2 + [880, 1320, 1760].reduce((s, f, i) => s + Math.sin(TAU * f * u) * Math.exp(-u / (0.5 - i * 0.12)) * 0.12, 0) : 0; return Math.tanh((sw + boom) * 1.3); }); },
  transformar: (sr) => { const bp = BP(sr), th = thumpF(sr), lp = LP(sr); return gen(1.3, sr, (t) => { const sw = bp(rand(), 300 + 900 * Math.sin(TAU * 2.5 * t) ** 2, 3) * sm(0, 0.62, t) * (t < 0.65 ? 1 : 0) * 2.2; const u = t - 0.65; const b = u >= 0 ? lp(rand(), 3000) * env(u, 0.003, 0.22) * 1.6 + th(u, 80, 32, 0.2, 0.25) * 1.4 : 0; return Math.tanh((sw + b) * 1.2); }); },
  reversao: (sr) => { const bp = BP(sr), o = OSC(sr); return gen(0.9, sr, (t) => (bp(rand(), sweep(t, 0.9, 1500, 250), 2) * 1.6 + o(sweep(t, 0.9, 220, 110)) * 0.3) * env(t, 0.1, 0.35)); },
  passo: (sr) => { const th = thumpF(sr), lp = LP(sr); return gen(0.17, sr, (t) => Math.tanh(th(t, 95, 55, 0.04, 0.035) * 1.2 + Math.sin(TAU * 1700 * t) * Math.exp(-t / 0.02) * 0.2 + lp(rand(), 900) * env(t, 0.001, 0.015) * 1.2)); },
  casco: (sr) => { const th = thumpF(sr), bp = BP(sr), lp = LP(sr); return gen(0.18, sr, (t) => Math.tanh(bp(rand(), 2200, 3) * env(t, 0.0005, 0.006) * 3 + th(t, 130, 70, 0.03, 0.03) + lp(rand(), 500) * env(t, 0.002, 0.03) * 1.2)); },
  pata: (sr) => { const th = thumpF(sr), lp = LP(sr); return gen(0.2, sr, (t) => Math.tanh(th(t, 80, 50, 0.05, 0.05) + lp(rand(), 400) * env(t, 0.003, 0.04) * 1.5)); },
  pouso: (sr) => { const th = thumpF(sr), lp = LP(sr); return gen(0.32, sr, (t) => Math.tanh(th(t, 90, 45, 0.06, 0.06) * 1.3 + lp(rand(), 600) * env(t, 0.002, 0.05) * 1.6)); },
  ko: (sr) => { const th = thumpF(sr), th2 = thumpF(sr), lp = LP(sr), lp2 = LP(sr); return gen(1.0, sr, (t) => Math.tanh(th(t, 70, 35, 0.15, 0.15) * 1.4 + lp2(rand(), 250) * env(t, 0.01, 0.35) * 2.2 + lp(rand(), 1200) * env(t, 0.003, 0.08) + (t > 0.25 ? th2(t - 0.25, 60, 35, 0.1, 0.08) * 0.6 : 0))); },
  impetoCheio: (sr) => { const o = OSC(sr); return gen(0.6, sr, (t) => o(t < 0.12 ? 880 : 1320) * (t < 0.12 ? env(t, 0.01, 0.08) : env(t - 0.12, 0.01, 0.15)) * 0.6); },
  gongo: (sr) => gen(2.6, sr, (t) => Math.tanh([[110, 1.6, 1], [183, 1.1, 0.7], [260, 0.8, 0.5], [348, 0.6, 0.35], [455, 0.4, 0.25]].reduce((s, [f, d, a]) => s + Math.sin(TAU * f * t + Math.sin(TAU * 3 * t) * 0.3) * Math.exp(-t / d) * a, 0) * 0.7 + (t < 0.02 ? rand() * (1 - t / 0.02) : 0))),
  // Tigre Branco
  corte: (sr) => { const hp = HP(sr), bp = BP(sr); return gen(0.42, sr, (t) => Math.tanh(bp(rand(), sweep(t, 0.06, 6500, 2400), 2.5) * env(t, 0.002, 0.03) * 2.2 + hp(rand(), 5000) * env(t, 0.0005, 0.004) * 1.2 + [[2350, 0.12, 0.5], [3720, 0.08, 0.35], [5110, 0.05, 0.25]].reduce((s, [f, d, a]) => s + Math.sin(TAU * f * t) * Math.exp(-t / d) * a, 0) * Math.min(1, t / 0.001))); },
  cortaAr: (sr) => { const bp = BP(sr); return gen(0.22, sr, (t) => bp(rand(), sweep(t, 0.22, 1800, 6000), 2) * Math.sin(Math.PI * t / 0.22) ** 2 * 2.2 + Math.sin(TAU * 4200 * t) * Math.sin(Math.PI * t / 0.22) ** 4 * 0.12); },
  sino: (sr) => gen(1.0, sr, (t) => [[1568, 0.5, 1], [1568 * 2.01, 0.3, 0.45], [1568 * 2.76, 0.18, 0.3], [784, 0.6, 0.25], [1568 * 1.19, 0.35, 0.3]].reduce((s, [f, d, a]) => s + Math.sin(TAU * f * t) * Math.exp(-t / d) * a, 0) * 0.6 * Math.min(1, t / 0.002)),
  sinoDesce: (sr) => { const o = [OSC(sr), OSC(sr), OSC(sr)]; return gen(1.1, sr, (t) => { const f = sweep(t, 0.45, 1760, 784); return (o[0](f) + o[1](f * 2.01) * 0.4 + o[2](f * 2.76) * 0.22) * env(t, 0.003, 0.4) * 0.6; }); },
  sinoGrave: (sr) => gen(2.4, sr, (t) => Math.tanh([[196, 1.5, 1], [392, 1.0, 0.55], [196 * 2.76, 0.6, 0.4], [196 * 5.4, 0.3, 0.25], [98, 1.8, 0.5]].reduce((s, [f, d, a]) => s + Math.sin(TAU * f * t) * Math.exp(-t / d) * a, 0) * 0.8 + (t < 0.01 ? rand() * (1 - t / 0.01) * 0.8 : 0))),
  nota: (sr) => gen(0.6, sr, (t) => [[2093, 0.22, 1], [4186, 0.12, 0.35], [2093 * 3.01, 0.07, 0.2]].reduce((s, [f, d, a]) => s + Math.sin(TAU * f * t) * Math.exp(-t / d) * a, 0) * 0.55 * Math.min(1, t / 0.002)),
  laminas: (sr) => { const bp = BP(sr), hp = HP(sr); return gen(0.5, sr, (t) => Math.tanh(bp(rand(), sweep(t, 0.12, 1200, 5200), 4) * env(t, 0.02, 0.1) * 2 + hp(rand(), 4000) * env(t, 0.0005, 0.005) + [[1980, 0.18, 0.4], [3170, 0.12, 0.3]].reduce((s, [f, d, a]) => s + Math.sin(TAU * f * t) * Math.exp(-t / d) * a, 0))); },
  onda: (sr) => { const bp = BP(sr), lp = LP(sr), o = OSC(sr); return gen(1.0, sr, (t) => Math.tanh((bp(rand(), sweep(t, 1.0, 900, 300), 1.5) * 1.6 + lp(rand(), 200) * 1.2 + o(sweep(t, 1, 1320, 990)) * 0.15) * env(t, 0.05, 0.35) * 1.3)); },
  ondaHit: (sr) => { const th = thumpF(sr), bp = BP(sr); return gen(0.5, sr, (t) => Math.tanh(th(t, 120, 50, 0.08, 0.1) * 1.2 + bp(rand(), sweep(t, 0.3, 2500, 700), 1.5) * env(t, 0.003, 0.12) * 1.8 + Math.sin(TAU * 1760 * t) * Math.exp(-t / 0.15) * 0.2)); },
  esquiva: (sr) => { const bp = BP(sr); return gen(0.3, sr, (t) => bp(rand(), sweep(t, 0.3, 2500, 700), 1.4) * Math.sin(Math.PI * t / 0.3) ** 2 * 1.8 + Math.sin(TAU * 2640 * t) * Math.exp(-t / 0.06) * 0.15); },
  rugidoTigre: (sr) => rugidoEsp(sr, 1.6, 96),
  rugidoTigreCurto: (sr) => rugidoEsp(sr, 0.9, 112),
  ui: (sr) => { const o = OSC(sr); return gen(0.08, sr, (t) => o(1400) * env(t, 0.002, 0.02) * 0.4); },
  // ambiente da arena (laço de 8 s): vento grave + zumbido distante
  ambiente: (sr) => { const lp = LP(sr), bp = BP(sr), o = OSC(sr); const T = 8; const d = gen(T, sr, (t) => (lp(rand(), 260 + 120 * Math.sin(TAU * t / T)) * 1.8 + bp(rand(), 700 + 250 * Math.sin(TAU * 2 * t / T), 4) * 0.25 + o(55) * 0.05) * 0.6); const f = Math.floor(0.5 * sr); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[d.length - f + i] * (1 - k); } return d.subarray(0, d.length - f); },
};
function relincho(sr, T, k) {
  const o1 = OSC(sr), o2 = OSC(sr), o3 = OSC(sr), b1 = BP(sr), b2 = BP(sr), b3 = BP(sr), lp = LP(sr);
  return gen(T, sr, (t) => {
    const u = t / T;
    let f = (u < 0.12 ? 380 + 320 * (u / 0.12) : 700 * Math.pow(0.42, (u - 0.12) / 0.88)) * k;
    f *= 1 + 0.12 * Math.sin(TAU * 11 * t) * sm(0.12, 0.3, u);
    const src = o1(f, 'saw') * 0.6 + o2(f * 0.5, 'sq') * 0.3 * (0.5 + u) + o3(f * 0.25, 'saw') * 0.25 * (1.5 - k) + rand() * 0.25;
    const form = b1(src, 900 * k, 4) * 1.6 + b2(src, 1900 * k, 5) + b3(src, 420, 3) * 1.2;
    const snort = u > 0.86 ? lp(rand(), 900) * env(u - 0.86, 0.01, 0.05) * 1.5 : 0;
    return Math.tanh(form * sm(0, 0.04, u) * (1 - sm(0.72, 0.95, u)) * (0.75 + 0.25 * Math.sin(TAU * 23 * t)) * 2.4 + snort);
  });
}
function rugido(sr, T, f0) {
  const o1 = OSC(sr), o2 = OSC(sr), b1 = BP(sr), b2 = BP(sr), b3 = BP(sr), lj = LP(sr);
  return gen(T, sr, (t) => {
    const u = t / T, j = lj(rand(), 6) * 12;
    const f = (f0 + 45 * Math.sin(Math.PI * Math.min(1, u * 1.25))) * (1 + j * 0.06);
    const src = o1(f, 'saw') + o2(f * 1.01, 'saw') * 0.6 + rand() * 0.7;
    const form = b1(src, 360 + 220 * Math.sin(Math.PI * u), 3) * 1.8 + b2(src, 1000, 4) * 0.7 + b3(src, 2400, 6) * 0.3;
    return Math.tanh(form * (0.7 + 0.3 * Math.sin(TAU * 27 * t)) * sm(0, 0.12, u) * (1 - sm(0.6, 1, u)) * 3);
  });
}
/** rugido espiritual: rugido felino com cauda sonora prateada (não é a frequência da fruta Som) */
function rugidoEsp(sr, T, f0) {
  const base = rugido(sr, T * 0.8, f0), o1 = OSC(sr), o2 = OSC(sr), bp = BP(sr);
  return gen(T, sr, (t, i) => { const u = t / T, tail = (bp(rand(), 1800 + 600 * Math.sin(TAU * 0.7 * t), 6) * 0.6 + (o1(880) + o2(1320) * 0.6) * 0.08) * sm(0.1, 0.35, u) * (1 - sm(0.55, 1, u)); return Math.tanh((i < base.length ? base[i] : 0) + tail); });
}
export const SFX_NAMES = Object.keys(SYN);
/** gera o som (Float32Array, pico normalizado a 0,95) */
export function synthSfx(name, sr = SFX_SR) {
  const f = SYN[name]; if (!f) return null;
  seed = 12345 + name.length * 977;
  const d = f(sr); let pk = 0; for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
  if (pk > 0) for (let i = 0; i < d.length; i++) d[i] *= 0.95 / pk;
  return d;
}
// volume relativo e prioridade (contato principal > golpe > passo)
const MIX = {
  golpeAr: [0.35, 1], giro: [0.42, 1], salto: [0.3, 1], pisao: [0.8, 2], pisaoGrave: [0.9, 3], grave: [1, 3], sopro: [0.5, 1], jato: [0.55, 1], arrancada: [0.55, 1], assobio: [0.22, 0],
  relinchoCurto: [0.6, 2], relincho: [0.75, 3], rugidoCurto: [0.7, 2], rugido: [0.85, 3], rosnado: [0.45, 1],
  hitLeve: [0.6, 3], hitPesado: [0.85, 3], garra: [0.55, 3], mordida: [0.7, 3], joelho: [0.7, 3], ombro: [0.75, 3], chifrada: [0.8, 3], coice: [0.8, 3], agarrar: [0.6, 2],
  guarda: [0.6, 3], parry: [0.65, 3], quebraGuarda: [0.8, 3], fissura: [0.5, 1], pressao: [0.6, 2], rajada: [0.85, 3], pulso: [0.6, 2],
  despertar: [0.85, 3], transformar: [0.8, 3], reversao: [0.6, 2], passo: [0.3, 0], casco: [0.3, 0], pata: [0.3, 0], pouso: [0.45, 1], ko: [0.9, 3], impetoCheio: [0.5, 2],
  corte: [0.7, 3], cortaAr: [0.35, 1], sino: [0.5, 2], sinoDesce: [0.55, 2], sinoGrave: [0.9, 3], nota: [0.4, 1], laminas: [0.7, 2], onda: [0.7, 2], ondaHit: [0.75, 3], esquiva: [0.45, 2], rugidoTigre: [0.85, 3], rugidoTigreCurto: [0.7, 2], gongo: [0.7, 3], ui: [0.4, 0], ambiente: [1, 0],
};

/** reprodução WebAudio: contexto criado no primeiro gesto do usuário */
export class Sfx {
  constructor() { this.ctx = null; this.buf = new Map(); this.vol = { master: 0.85, fx: 0.9, amb: 0.45 }; this.voices = []; this.maxVoices = 16; this.enabled = true; this.amb = null; }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext); if (!AC) return;
    const ctx = (this.ctx = new AC());
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    this.master = ctx.createGain(); this.master.gain.value = this.vol.master; this.master.connect(comp); comp.connect(ctx.destination);
    this.fxBus = ctx.createGain(); this.fxBus.gain.value = this.vol.fx; this.fxBus.connect(this.master);
    this.ambBus = ctx.createGain(); this.ambBus.gain.value = this.vol.amb; this.ambBus.connect(this.master);
  }
  setVolume(k, v) { this.vol[k] = v; const n = { master: this.master, fx: this.fxBus, amb: this.ambBus }[k]; if (n) n.gain.value = v; }
  buffer(name) {
    if (!this.buf.has(name)) { const d = synthSfx(name); if (!d) { this.buf.set(name, null); return null; } const b = this.ctx.createBuffer(1, d.length, SFX_SR); b.copyToChannel(d, 0); this.buf.set(name, b); }
    return this.buf.get(name);
  }
  /** toca um som pelo nome; pan em [-1, 1]; pitch com variação aleatória ±5% */
  play(name, { vol = 1, pitch = 1, pan = 0, delay = 0 } = {}) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return null;
    const b = this.buffer(name); if (!b) return null;
    const [g0, pri] = MIX[name] || [0.6, 1], now = this.ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= this.maxVoices) {
      const low = this.voices.reduce((a, v) => (v.pri < a.pri || (v.pri === a.pri && v.t0 < a.t0) ? v : a));
      if (low.pri > pri) return null;
      try { low.src.stop(); } catch (e) { /* já parado */ }
      this.voices.splice(this.voices.indexOf(low), 1);
    }
    const src = this.ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = pitch * (1 + (Math.random() * 2 - 1) * 0.05);
    const g = this.ctx.createGain(); g.gain.value = g0 * vol;
    let node = src.connect(g);
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node = node.connect(p); }
    node.connect(this.fxBus);
    src.start(now + delay);
    const v = { src, pri, t0: now, end: now + delay + b.duration / src.playbackRate.value }; this.voices.push(v);
    return v;
  }
  ambient(on) {
    if (!this.ctx) return;
    if (on && !this.amb) { const s = this.ctx.createBufferSource(); s.buffer = this.buffer('ambiente'); s.loop = true; const g = this.ctx.createGain(); g.gain.value = 0.5; s.connect(g).connect(this.ambBus); s.start(); this.amb = s; }
    else if (!on && this.amb) { this.amb.stop(); this.amb = null; }
  }
  stopAll() { for (const v of this.voices) { try { v.src.stop(); } catch (e) { /* já parado */ } } this.voices = []; }
}
