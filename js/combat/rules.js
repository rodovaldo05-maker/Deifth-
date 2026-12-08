// FRUTO PERDIDO | CAVALO DEMÔNIO — regras de execução e recursos de combate (guia V5.1, seção 01).
// Lógica pura (sem Three.js): tempo fixo de 60 Hz, recursos com teto por segundo, transformação,
// despertar, dano com orçamento por alvo, teto global de especial e deduplicação de eventos.
// Todos os valores marcados como "proposta" são metas de protótipo, não resultados de testes.

export const HZ = 60;
export const DT = 1 / HZ;
/** segundos → ticks (cada fase é arredondada separadamente para o inteiro mais próximo) */
export const sec = (s) => Math.round(s * HZ);
/** fases V4 em segundos (preparação/execução/recuperação) → ticks */
export const v4 = (p, a, r) => [sec(p), sec(a), sec(r)];

// Índices força/resistência/dominância. Humano e Besta vêm do guia; híbrida e completa são proposta,
// sempre limitadas ao teto 140 (nenhuma transformação ou despertar ultrapassa).
export const INDEX_CAP = 140;
export const INDICES = {
  humano: [120, 115, 115],
  hibrido: [130, 125, 125],
  fera: [140, 135, 135],
  besta: [150, 150, 150],
  tigre: [105, 95, 100], // Tigre Branco (V4): as diferenças de forma já estão nos danos de referência
  padrao: [100, 100, 100],
};
/** índices de quem luta: o Tigre usa os índices V4 em todas as formas */
export const indexOf = (ch, form) => (ch === 'tigre' ? INDICES.tigre : INDICES[form] || INDICES.padrao);
/** marcas celestiais do Tigre: +1 por aparada válida ou especial cortante confirmado; consumidas pelo contragolpe */
export const MARKS = { max: 3, ttl: sec(8), bonus: 0.05 };
export const capIndex = (v) => Math.min(INDEX_CAP, v);

export const INPUT = {
  bufferTicks: sec(0.12), // 120 ms
  deadzone: 0.25,
  holdTicks: sec(0.45), // especial carregado / reverter forma
  jumpDelay: 3, // ↑ espera 3 ticks por um botão para virar golpe "cima" em vez de salto
};
export const DEFENSE = { parryTicks: sec(0.1), dodgeTicks: 7, guardHp: 100, guardRegen: 18, breakTicks: 50, blockstun: 12 };

export const VIGOR = { max: 100, atk: 3, forte: 6, dash: 10, regenPerSec: 12, delay: sec(0.8) };
export const FURIA = { hitDone: 3, hitTaken: 2, parry: 4, capPerSec: 12 };
export const PODER = { special: 5, combo: 2, perfect: 3, capPerSec: 15 };
export const IMPETO = {
  run: 20, runAwake: 25, // por segundo de corrida ofensiva válida (despertar: proposta)
  confirm: 15, confirmAwake: 18, // por investida confirmada (aplicado ao concluir)
  decay: 25, decayDelay: sec(0.5), // por segundo, após 0,5 s parado
  miss: 30, // investida errada
  dmgK: 0.40, // dano ×(1 + 0,40·I/100)
  armorMax: 0.30, // resistência adicional a interrupção, só na janela prevista
};

export const FORM_RULES = {
  hibrido: { cost: 50, dur: sec(22), minFuria: 50 },
  fera: { cost: 100, dur: sec(18), minFuria: 100 },
};
export const AWAKEN = { cost: 100, dur: sec(20), special: 1.10, speed: 1.08, accel: 1.10, fadeOut: sec(0.35) };
export const TRANSITION_TICKS = 39;
export const FATAL = { lifePct: 15, furia: 75, ticks: 780, missRecovery: sec(0.75) };
export const DAMAGE = { specialCap: 24, chipSpecial: 0.10, juggleMax: 100 };
/** repartição físico/energético de um orçamento único (proposta do guia) */
export const SPLIT = { fisico: [1, 0], contato: [0.7, 0.3], erupcao: [0.3, 0.7] };

/** ganho limitado por segundo (janela deslizante de 60 ticks) */
export class CappedGain {
  constructor(capPerSec) { this.cap = capPerSec; this.log = []; }
  take(tick, amount) {
    this.log = this.log.filter(([t]) => tick - t < HZ);
    const used = this.log.reduce((s, [, a]) => s + a, 0);
    const g = Math.max(0, Math.min(amount, this.cap - used));
    if (g > 0) this.log.push([tick, g]);
    return g;
  }
}

/** vigor, fúria, poder da fruta e Ímpeto Abissal de um lutador */
export class Resources {
  constructor() {
    this.vigor = VIGOR.max; this.furia = 0; this.poder = 0; this.impeto = 0;
    this.lastSpend = -1e9; this.still = 0;
    this.furiaGain = new CappedGain(FURIA.capPerSec);
    this.poderGain = new CappedGain(PODER.capPerSec);
  }
  canSpend(n) { return this.vigor >= n; }
  spend(tick, n) { if (this.vigor < n) return false; this.vigor -= n; this.lastSpend = tick; return true; }
  /** regeneração 12/s após 0,8 s sem consumo, fora da guarda/canalização */
  regen(tick, blocked) { if (!blocked && tick - this.lastSpend >= VIGOR.delay) this.vigor = Math.min(VIGOR.max, this.vigor + VIGOR.regenPerSec / HZ); }
  addFuria(tick, n) { const g = this.furiaGain.take(tick, n); this.furia = Math.min(100, this.furia + g); return g; }
  addPoder(tick, n, awake) { if (awake) return 0; const g = this.poderGain.take(tick, n); this.poder = Math.min(100, this.poder + g); return g; }
  /** Ímpeto por tick: mode 'run' (corrida ofensiva válida), 'still' (parado) ou outro */
  impetoTick(mode, awake) {
    if (mode === 'run') { this.still = 0; this.impeto = Math.min(100, this.impeto + (awake ? IMPETO.runAwake : IMPETO.run) / HZ); return; }
    if (mode === 'still') { this.still++; if (this.still > IMPETO.decayDelay) this.impeto = Math.max(0, this.impeto - IMPETO.decay / HZ); return; }
    this.still = 0;
  }
  /** início de investida: captura I; I=100 consome tudo uma vez */
  captureImpeto() { const I = this.impeto; if (I >= 100) this.impeto = 0; return I; }
  /** fim de investida: ganho só após concluir; erro desconta */
  finishInvestida(confirmed, awake) {
    if (confirmed) this.impeto = Math.min(100, this.impeto + (awake ? IMPETO.confirmAwake : IMPETO.confirm));
    else this.impeto = Math.max(0, this.impeto - IMPETO.miss);
  }
}

/**
 * Comando Transformar. dir: 'n' (neutro), 'b' (←), 'd' (↓ = golpe fatal, tratado à parte).
 * hold: ←+Transformar segurado até 0,45 s. Retorna { act, to, cost, dur } ou { act: null } (toque sem
 * condição não reverte nem consome).
 */
export function resolveTransform({ form, furia, poder, awake, dir, hold }) {
  if (dir === 'b') {
    if (hold) return form !== 'humano' ? { act: 'reverter', to: 'humano', cost: 0, dur: 0 } : { act: null };
    if (form === 'humano' && furia >= FORM_RULES.fera.minFuria) return { act: 'forma', to: 'fera', ...FORM_RULES.fera };
    if (form === 'humano' && furia >= FORM_RULES.hibrido.minFuria) return { act: 'forma', to: 'hibrido', ...FORM_RULES.hibrido };
    if (form === 'hibrido' && furia >= FORM_RULES.fera.minFuria) return { act: 'forma', to: 'fera', ...FORM_RULES.fera };
    return { act: null };
  }
  if (dir === 'n' && !awake && poder >= AWAKEN.cost) return { act: 'despertar', cost: AWAKEN.cost, dur: AWAKEN.dur };
  return { act: null };
}
/** estados em que não se pode transformar */
export const NO_TRANSFORM = new Set(['hitstun', 'queda', 'guardaQuebrada', 'agarrao', 'canalizacao', 'ko', 'fatal', 'transformacao']);

export function canFatal({ targetLifePct, furia, used }) { return !used && targetLifePct <= FATAL.lifePct && furia >= FATAL.furia; }

/**
 * Dano efetivo de um evento (em D, antes da guarda). O físico usa força do atacante / resistência do
 * alvo (sem contar o índice duas vezes); o energético não. Despertar +10% só em especial; Ímpeto só em
 * investida, com o I capturado no início.
 */
export function effectiveDamage({ budget, split = SPLIT.fisico, force = 100, resist = 100, special = false, awake = false, investida = false, impeto = 0 }) {
  let d = budget * split[0] * (capIndex(force) / resist) + budget * split[1];
  if (special && awake) d *= AWAKEN.special;
  if (investida) d *= 1 + IMPETO.dmgK * impeto / 100;
  return d;
}

/** registro de eventos já aplicados: roundId/castId/eventId/targetId → aplica uma única vez */
export class DedupLog {
  constructor() { this.seen = new Set(); }
  key(roundId, castId, eventId, targetId) { return `${roundId}/${castId}/${eventId}/${targetId}`; }
  once(roundId, castId, eventId, targetId) {
    const k = this.key(roundId, castId, eventId, targetId);
    if (this.seen.has(k)) return false;
    this.seen.add(k); return true;
  }
  clear() { this.seen.clear(); }
}

/** orçamento restante do teto global de especial (24 D efetivos por execução, antes da guarda) */
export const capSpecial = (dealtSoFar, d) => Math.max(0, Math.min(d, DAMAGE.specialCap - dealtSoFar));
