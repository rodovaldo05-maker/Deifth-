// OVERDRIVE — ECLIPSE: seis rodas em três eixos, tração 6x4 adaptativa e Chaos Balance (instabilidade controlada).
// Ficha OVERDRIVE_ECLIPSE_Ficha_Balanceada_2 + manual de componentes (seção 12).
// - Esterço nos três eixos por um centro instantâneo de rotação (CIR) comum: em baixa velocidade o CIR fica perto do
//   eixo intermediário (traseiro esterça contra a dianteira = curvas fechadas); acima de ~90 km/h ele recua para trás do
//   carro (todos no mesmo sentido, pequena amplitude = troca de faixa estável). Cada eixo tem seu limite (70/15/30°),
//   reduzido com a velocidade; Ackermann sai do próprio CIR (cada roda tangente à sua circunferência).
// - 6x4: os dois eixos traseiros tracionam (50/50 nominal); a divisão se ajusta ao deslizamento (o eixo que patina
//   menos recebe mais torque), soma sempre 1 (não cria energia).
// - Chaos Balance: permite ângulos grandes enquanto há comando coerente (acelerador + volante para dentro do deslize
//   ou freio de mão recente); ao soltar o comando, ou num giro involuntário, aplica correção progressiva de guinada
//   (torque limitado pela aderência disponível e pelo número de rodas no chão) e corte parcial de torque (freio
//   seletivo/vetorização). Nada de teleporte: não zera velocidade lateral nem mexe no quaternion. Sem rodas no chão,
//   sem assistência. Overdrive "Caos Absoluto" deixa a correção mais rápida e forte.
import { clamp, lerp, smoothstep, G } from './math.js';

const DEG = Math.PI / 180;

export function eclipseInit(v) {
  const C = v.rt.chaos;
  if (!C) { v.chaos = null; return; }
  const W = v.wheels, zs = [];
  for (let ax = 0; ax < v.rt.axleCount; ax++) zs.push(W[ax * 2].def.z);
  // centro dos eixos traseiros ponderado pela carga: o grupo traseiro age como um eixo virtual (divide a força lateral)
  let sl = 0, sz = 0; for (let ax = 1; ax < zs.length; ax++) { const l = W[ax * 2].def.axleLoad; sl += l; sz += l * zs[ax]; }
  const zRearC = sz / sl;
  v.chaos = {
    zs, zRearC, split: v.rt.axleDrive.slice(), state: 'grip', recT: 0, latency: 0, intentT: 0, assist: 0,
    zc: zs[1], Leff: zs[0] - zs[1], // CIR e entre-eixos efetivo (para o ESC e a IA)
    recStart: -1, lastAssist: 0,
  };
}
export function eclipseReset(v) { if (v.chaos) { v.chaos.state = 'grip'; v.chaos.recT = 0; v.chaos.assist = 0; v.chaos.split = v.rt.axleDrive.slice(); } }

// ângulo de esterço de cada roda a partir do ângulo de referência dianteiro (modelo de bicicleta) e do CIR
export function eclipseSteer(v, sa) {
  const ch = v.chaos, zs = ch.zs, vf = Math.max(0, v.speedFwd);
  // CIR: perto do eixo intermediário em baixa; atrás do carro em alta (mesmo sentido)
  const hi = smoothstep(35, 60, vf);
  ch.zc = lerp(ch.zRearC, ch.zRearC - 5, hi);
  ch.Leff = Math.max(1.2, zs[0] - ch.zc);
  // limites por eixo encolhem com a velocidade (acima de 200 km/h só pequenos ajustes)
  const kLim = lerp(1, 0.18, smoothstep(10, 56, vf)), kRear = lerp(1, 0.08, smoothstep(5, 28, vf));
  // dianteira: 70° só quase parado; ~30° a partir de ~45 km/h (depois o limite geral por velocidade continua caindo)
  const fLim = v.wheels[0].def.steerLimit * lerp(1, 0.43, smoothstep(2.5, 12.5, vf));
  sa = clamp(sa, -fLim, fLim);
  const R = Math.abs(sa) < 1e-4 ? Infinity : ch.Leff / Math.tan(sa);
  for (const w of v.wheels) {
    const d = w.def;
    if (!d.steer) { w.steer = 0; continue; }
    let a = 0;
    if (R !== Infinity) {
      const den = R - d.x; // +x = esquerda; virar à esquerda (sa>0) põe o CIR do lado +x
      a = Math.atan((d.z - ch.zc) / (Math.abs(den) < 0.05 ? Math.sign(den || 1) * 0.05 : den));
    }
    const lim = d.axle === 0 ? Math.max(d.steerLimit * kLim, Math.abs(sa)) : d.steerLimit * kRear;
    w.steer = clamp(a, -lim, lim);
  }
}

// divisão de torque entre os eixos motrizes conforme o deslizamento (soma = 1)
export function eclipseSplit(v, dt) {
  const ch = v.chaos, base = v.rt.axleDrive, W = v.wheels, sp = ch.split;
  const slip = (ax) => { const l = W[ax * 2], r = W[ax * 2 + 1]; return (l.contact ? Math.abs(l.sx) : 1) + (r.contact ? Math.abs(r.sx) : 1); };
  const driven = []; for (let ax = 0; ax < base.length; ax++) if (base[ax] > 0) driven.push(ax);
  if (driven.length !== 2) return sp;
  const [p, q] = driven, sP = slip(p), sQ = slip(q);
  const bias = clamp((sQ - sP) * 0.6, -0.15, 0.15); // eixo que patina menos recebe mais (até ±15 %)
  const tgt = base[p] + bias;
  sp[p] += (tgt - sp[p]) * Math.min(1, dt * 6); sp[q] = 1 - sp[p];
  return sp;
}

// Chaos Balance: retorna o fator de corte de torque (1 = nenhum) e soma o torque de guinada em 'torque'
export function eclipseBalance(v, dt, torque, up, contacts) {
  const ch = v.chaos, rt = v.rt, C = rt.chaos;
  const b = v.beta, ab = Math.abs(b), vf = v.speedFwd, inp = v.input;
  const od = (v.modeFx.chaos || 0) * v.modeRamp;            // Overdrive Caos Absoluto
  const hb = inp.handbrake > 0.5;
  // intenção coerente de drift: acelerador e volante para dentro do deslize (contraesterço), ou freio de mão recente
  // usa o comando cru do jogador (o contraesterço automático do modo arcade não conta como intenção)
  const steerIn = Math.sign(-inp.steer) === Math.sign(b) && Math.abs(inp.steer) > 0.12;
  // acima de ~120 km/h só vale como intenção o drift iniciado de propósito (freio de mão) ou já em curso
  const started = hb || (v.driftIntent || 0) > 0.8 || vf < 33 || ch.intentT > 0;
  const coherent = vf > 7 && ((v.thr > 0.3 && steerIn && started) || hb);
  if (coherent) ch.intentT = 0.08; else ch.intentT = Math.max(0, ch.intentT - dt);
  const intent = ch.intentT > 0;
  // giro involuntário: ângulo além do limite arcade, ou guinada crescendo para fora sem comando coerente
  const limit = C.maxBeta * lerp(1, 0.55, smoothstep(30, 60, vf)); // 85° em baixa/média; encolhe em alta velocidade
  const spinning = ab > limit;
  // deriva normal de curva (alguns graus) não é derrapagem: limiar cai de ~9° (baixa) para ~6° (alta velocidade)
  const thrB = lerp(0.16, 0.11, smoothstep(15, 45, vf));
  const wantRecover = vf > 4 && ((ab > thrB && !intent) || spinning);
  const prev = ch.state;
  ch.state = wantRecover ? 'recovery' : intent && ab > 0.2 ? 'sustain' : 'grip';
  if (ch.state === 'recovery' && prev !== 'recovery') { ch.recT = 0; ch.recStart = v.time; }
  if (ch.state === 'recovery') ch.recT += dt;
  // assistência em rampa: começa no máximo após o tempo de reação do sistema (0,35 s; 0,20 s no Overdrive)
  const react = lerp(C.react, C.reactOD, od);
  const on = ch.state === 'recovery' ? smoothstep(react * 0.3, react * 1.4, ch.recT) : 0;
  ch.assist += (on - ch.assist) * Math.min(1, dt * 14);
  // orçamento de aderência: torque de guinada máximo que os pneus no chão conseguem dar (≈ μ·carga·braço)
  const ground = contacts / v.wheels.length;
  if (contacts < 3) { ch.assist = 0; ch.lastAssist = 0; return 1; } // no ar / duas rodas: sem assistência
  const Iy = rt.inertia.y, lever = (rt.a + rt.b) * 0.35;
  const budget = 1.05 * rt.mass * G * lever * ground;
  let cut = 1;
  if (ch.assist > 0.01) {
    const gain = lerp(C.overGain, Math.min(1, C.overGain * 1.12), od);
    const dB = (b - (ch.prevB ?? b)) / dt;
    // PD sobre o ângulo de deriva: leva beta para zero sem anular a velocidade lateral de uma vez
    const want = (Iy * 9 * (b - Math.sign(b) * Math.min(ab, thrB * 0.5)) - Iy * 2.2 * dB);
    const tq = clamp(want, -budget, budget) * gain * ch.assist;
    torque.addScaled(up, tq);
    cut = clamp(1 - ch.assist * Math.min(0.45, ab * 0.6), 0.5, 1); // alívio de torque nas traseiras (freio seletivo)
    ch.lastAssist = Math.abs(tq) / Math.max(1, budget);
  } else ch.lastAssist = 0;
  // subesterço: volante pedindo mais guinada do que o carro faz (sem drift) → vetorização limitada
  if (ch.state === 'grip' && vf > 8 && Math.abs(v.steerAngle || 0) > 0.05) {
    const rDes = clamp(vf * Math.tan(v.steerAngle) / ch.Leff, -11 / vf, 11 / vf), r = v.yawRate;
    if (Math.sign(rDes) === Math.sign(r || rDes) && Math.abs(r) < Math.abs(rDes) * 0.85) {
      const e = Math.abs(rDes) - Math.abs(r);
      torque.addScaled(up, Math.sign(rDes) * Math.min(e * Iy * 3, budget * C.underGain * 0.5));
    }
  }
  ch.prevB = b;
  return cut;
}
