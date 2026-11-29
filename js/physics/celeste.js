// OVERDRIVE — Tecnologias CELESTE (ficha V6, seções 23–24). Regras comuns:
//  • nada é invulnerabilidade, teleporte ou dano em área; tudo passa pela física (torque pela transmissão e aderência,
//    impulsos limitados, cooldowns em tempo de simulação, estados cancelados no reposicionamento);
//  • bônus de potência NÃO se somam: vale o maior bônus ativo (descarga, Rejeição, Ascensão), com teto por modelo
//    (Golden 20 %, Black 25 %, Underworld 35 %) e descontado o que o Overdrive já estiver dando;
//  • proteção (redução de dano) e aerodinâmica têm tetos independentes.
// Os efeitos sonoros e visuais leem estes estados; nenhum som altera a física.
import { smoothstep } from './math.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// Golden Ascension: velocidade filtrada (km/h) → redução de dano
const ASC_V = [0, 100, 150, 200, 250, 300, 350, 395], ASC_P = [0, 0.05, 0.10, 0.15, 0.22, 0.30, 0.35, 0.40];
const interp = (xs, ys, x) => { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) { const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + (ys[i] - ys[i - 1]) * t; } return ys.at(-1); };
export const LAMENTO_M = 20000;

export function celesteInit(v) {
  const c = v.rt.celeste; if (!c) return;
  v.cel = { vF: 0, prot: 0, boost: 0, boostSrc: '', dist: 0, discharge: 0, reject: 0, rejectCd: 0, cleaveCd: 0, events: [] };
  v.driveSel = c.driveDefault || v.rt.drive;
  v.split = splitFor(v, v.driveSel); v.driveCd = 0;
}
export function splitFor(v, mode) { return mode === 'FWD' ? 1 : mode === 'RWD' ? 0 : v.rt.celeste?.awdFront ?? 0.4; }
// Celestial Adaptive Drive: troca FWD/RWD/AWD com intervalo mínimo de 1,5 s; a divisão é interpolada em 0,8 s
export function requestDrive(v, mode) {
  if (!v.rt.celeste || !['FWD', 'RWD', 'AWD'].includes(mode) || v.driveCd > 0 || mode === v.driveSel) return false;
  v.driveSel = mode; v.driveCd = 1.5; v.events.push({ type: 'drive', mode }); return true;
}
export function cycleDrive(v) { const order = ['RWD', 'AWD', 'FWD']; return requestDrive(v, order[(order.indexOf(v.driveSel) + 1) % 3]); }

// por passo físico (antes do trem de força)
export function celesteStep(v, dt) {
  const c = v.rt.celeste, s = v.cel; if (!c || !s) return;
  v.driveCd = Math.max(0, v.driveCd - dt);
  const target = splitFor(v, v.driveSel);
  v.split += clamp(target - v.split, -dt / 0.8, dt / 0.8);
  s.vF += (v.speed * 3.6 - s.vF) * Math.min(1, dt / 0.5); // velocidade filtrada (constante 0,5 s)
  s.rejectCd = Math.max(0, s.rejectCd - dt); s.cleaveCd = Math.max(0, s.cleaveCd - dt);
  s.reject = Math.max(0, s.reject - dt); s.discharge = Math.max(0, s.discharge - dt);
  const modeX = v.modeFx?.tq ? (v.modeFx.cap || v.modeFx.tq) * v.modeRamp : 0;
  let best = 0, src = '';
  if (c.kind === 'golden') {
    // proteção cresce com a velocidade (até 40 %) + Overdrive (até +10 pontos, teto 50 %); potência progressiva 0–12 %
    s.prot = Math.min(0.5, interp(ASC_V, ASC_P, s.vF) + (v.modeFx?.protAdd || 0) * v.modeRamp);
    const asc = 0.12 * smoothstep(100, 395, s.vF) * (v.tcsFactor ?? 1) * (1 - Math.max(0, v.mode?.heat - 0.7 || 0));
    if (asc > best) { best = asc; src = 'ascensao'; }
  }
  if (c.kind === 'underworld') {
    // Lamento das Almas: distância horizontal física válida (sem respawn/teleporte: o reset zera o passo)
    if (v.cel.lastX !== undefined && v.contacts >= 2) {
      const d = Math.hypot(v.pos.x - s.lastX, v.pos.z - s.lastZ);
      if (d < v.speed * dt * 1.5 + 0.05) s.dist += d; // descarta saltos de posição
    }
    s.lastX = v.pos.x; s.lastZ = v.pos.z;
    if (s.dist >= LAMENTO_M && s.discharge <= 0) { s.dist -= LAMENTO_M; s.discharge = 5; v.events.push({ type: 'lamento' }); }
    if (s.discharge > 0 && 0.35 > best) { best = 0.35; src = 'lamento'; }
  }
  if (s.reject > 0 && 0.10 > best) { best = 0.10; src = 'rejeicao'; }
  best = Math.min(best, c.boostCap);
  s.boost = Math.max(0, best - modeX); s.boostSrc = s.boost > 0 ? src : '';
  // Black Wind Cleaver: até −15 % de arrasto em reta segura (com o Overdrive, total até −20 %)
  const straight = Math.abs(v.steerFiltered || 0) < 0.08 && v.brk < 0.05 && Math.abs(v.beta) < 0.05 && v.speedFwd > 30;
  const modeCd = v.modeFx?.cdMul ? 1 + (v.modeFx.cdMul - 1) * v.modeRamp : 1;
  s.cdMul = c.kind === 'black' && straight ? Math.max(0.85, 0.8 / modeCd) : 1; // produto com o Overdrive nunca abaixo de 0,80
}
export function celesteReset(v) {
  const s = v.cel; if (!s) return;
  s.reject = 0; s.discharge = 0; s.lastX = undefined; v.split = splitFor(v, v.driveSel);
}
// redução de dano (contato com muros/obstáculos: só a Ascensão; Rejeição vale apenas contra rivais)
export function damageFactor(v, rival = false) {
  const s = v.cel; if (!s) return 1;
  let k = 1 - (s.prot || 0);
  if (rival && v.rt.celeste.kind === 'underworld' && s.rejectCd <= 0) k *= 0.15;
  return k;
}
// contato válido entre carros (chamado pela corrida depois do impulso padrão). n = normal de A para B, j = impulso.
export function onCarContact(A, B, j, nx, nz, approach) {
  for (const [S, O, sg] of [[A, B, 1], [B, A, -1]]) {
    const c = S.rt.celeste, s = S.cel; if (!c || !s || j < 800) continue;
    if (c.kind === 'underworld' && s.rejectCd <= 0) {
      // Rejeição Infernal: devolve parte da velocidade perdida, empurra o rival (limitado) e +10 % por 2 s
      const k = Math.min(0.6 * j, 3.5 * O.rt.mass) / O.rt.mass;
      O.vel.x += sg * nx * k; O.vel.z += sg * nz * k;
      // perde menos velocidade: devolve até 85 % do impulso recebido (máx. 6 m/s), sem ganhar além do que tinha
      const back = Math.min(0.85 * j / S.rt.mass, 6);
      S.vel.x += sg * nx * back; S.vel.z += sg * nz * back;
      s.reject = 2; s.rejectCd = 5; S.events.push({ type: 'rejeicao' });
    }
    if (c.kind === 'black' && s.cleaveCd <= 0 && S.speed * 3.6 >= 120 && approach * 3.6 >= 35) {
      // Wind Cleaver: impulso vertical limitado no rival (altura-alvo ≤ 1,5 m; rival pesado sobe menos), uma vez por contato
      const h = 1.5 * clamp(1600 / O.rt.mass, 0.35, 1) * clamp((approach * 3.6 - 35) / 60 + 0.4, 0.4, 1);
      O.vel.y = Math.max(O.vel.y, Math.sqrt(2 * 9.81 * h));
      O.angVel.x *= 0.3; O.angVel.z *= 0.3; // limita rotação
      s.cleaveCd = 8; S.events.push({ type: 'cleaver', height: h });
    }
  }
}
