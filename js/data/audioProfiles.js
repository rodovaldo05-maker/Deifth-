// OVERDRIVE — Perfis sonoros por veículo (dados separados do AudioEngine).
// Tudo é SINTETIZADO em tempo real (Web Audio): o projeto não contém gravações de motor. Cada perfil descreve:
//   arch / cyl          arquitetura e cilindros (frequência de combustão = cyl·RPM/120)
//   ref                 rotações de referência dos três timbres (baixa, média, alta) — crossfade equal-power
//   timbre              forma do espectro por ordem (ênfase na ordem de ignição, meias-ordens de V8 cruzado, etc.)
//   induction           'na' | 'turbo' | 'sc' — turbo/compressor só soam se instalados no runtime
//   exhaust             aspereza, frequência de estouros na desaceleração, peso
//   signature           assinatura da marca: TEMPEST (trovões/relâmpagos) ou DESORDEM (lobo), com timbre por modelo
//   gains / filter      ganhos de camadas e brilho do filtro
// Troca de motor (upgrades) muda o runtime; a base acústica segue o runtime (indução), a assinatura da marca fica.

// espectro por arquitetura: pesos de harmônicos h (múltiplos de RPM/120). Ignição em h = cyl.
function spectrum(arch, cyl, brightness) {
  const N = 96, a = new Float32Array(N + 1);
  const peak = (h, w, amp) => { for (let i = 1; i <= N; i++) a[i] += amp * Math.exp(-(((i - h) / w) ** 2)); };
  const f = cyl; // ordem de ignição
  peak(f, 0.8, 1); peak(2 * f, 1.1, 0.55 * brightness); peak(3 * f, 1.4, 0.32 * brightness); peak(4 * f, 1.8, 0.18 * brightness * brightness);
  if (arch === 'V8x') { peak(f / 2, 0.6, 0.65); peak(f * 1.5, 0.8, 0.35); peak(1, 0.5, 0.2); }        // V8 virabrequim cruzado: borbulho
  if (arch === 'V10') { peak(f / 2, 0.6, 0.4); peak(f * 1.5, 0.9, 0.3); }                              // V10: ignição irregular, "grito"
  if (arch === 'V12') { peak(f / 2, 0.6, 0.18); for (let k = 5; k <= 8; k++) peak(k * f, 2.2, 0.1 * brightness * brightness); } // V12: liso e musical
  if (arch === 'W16') { peak(f / 2, 0.8, 0.3); peak(f / 4, 0.6, 0.25); }                               // W16: massa densa
  if (arch === 'I6') { peak(f / 2, 0.6, 0.22); peak(f * 1.5, 0.8, 0.2); }
  if (arch === 'I4') { peak(f / 2, 0.6, 0.3); }
  if (arch === 'V16') { peak(f / 2, 0.7, 0.35); peak(f / 4, 0.6, 0.2); for (let k = 5; k <= 6; k++) peak(k * f, 2.4, 0.08 * brightness); } // V16: massa grave e densa
  if (arch === 'V6') { peak(f / 2, 0.6, 0.35); peak(f * 1.5, 0.8, 0.3); }
  if (arch === 'boxer') { peak(f / 2, 0.5, 0.55); peak(f / 4, 0.5, 0.25); }                        // boxer: batida irregular (rumble)
  if (arch === 'rotary') { peak(f * 0.75, 0.8, 0.4); peak(f * 1.5, 0.8, 0.35); peak(3 * f, 1.4, 0.3 * brightness); } // rotativo: zumbido
  if (arch === 'electric') { a.fill(0); for (let i = 1; i <= N; i++) a[i] = 0.02 / i; peak(8, 1, 0.6); peak(16, 1.4, 0.35 * brightness); peak(24, 2, 0.2 * brightness); } // inversor: tons limpos
  // ruído de fundo harmônico (evita som de "apito")
  for (let i = 1; i <= N; i++) a[i] += 0.04 / Math.sqrt(i);
  return a;
}

// rotações de referência a partir da ficha do motor
const refs = (e) => ({ idle: e.idle, low: e.idle + (e.redline - e.idle) * 0.25, mid: e.idle + (e.redline - e.idle) * 0.6, high: e.redline });

const BASE = {
  atlas_mille: { arch: 'I4', note: 'Quatro cilindros compacto: marcha lenta leve, assobio crescente, descarga curta e estalos pequenos.', exhaust: { grit: 0.55, pops: 0.6, weight: 0.4 }, bright: [0.6, 1.0, 1.3] },
  grandal_ss6: { arch: 'I6', note: 'Seis em linha: pulsação cheia, ronco progressivo e estouros espaçados.', exhaust: { grit: 0.6, pops: 0.5, weight: 0.7 }, bright: [0.5, 0.85, 1.1] },
  kaze_sora: { arch: 'I6', note: 'Médios metálicos, alta rotação intensa e trocas curtas.', exhaust: { grit: 0.5, pops: 0.8, weight: 0.45 }, bright: [0.7, 1.1, 1.45] },
  corvara_taurion: { arch: 'V10', note: 'Pulsação de dez cilindros, médios cheios, grito agudo e reduções rápidas.', exhaust: { grit: 0.65, pops: 0.7, weight: 0.6 }, bright: [0.7, 1.15, 1.6] },
  aurex_tempesta: { arch: 'W16', note: 'Graves densos, harmônicos múltiplos, sobrealimentação crescente, descarga profunda.', exhaust: { grit: 0.55, pops: 0.3, weight: 0.9 }, bright: [0.5, 0.85, 1.15] },
  tempest_exorcista: { arch: 'V8x', note: 'V8 grave com estalos elétricos secos e regulares, compressor audível e trovões curtos controlados.', exhaust: { grit: 0.8, pops: 0.7, weight: 0.85 }, bright: [0.55, 0.95, 1.2], signature: { type: 'thunder', timbre: 'dry' } },
  tempest_estrondo: { arch: 'V12', note: 'V12 profundo com trovões longos, graves e reverberantes, assobio biturbo discreto, sensação de massa.', exhaust: { grit: 0.45, pops: 0.25, weight: 1.0 }, bright: [0.4, 0.7, 0.95], signature: { type: 'thunder', timbre: 'long' } },
  tempest_trovoada: { arch: 'V12', note: 'V12 biturbo agudo e crescente (V3), spool e descarga de pressão, relâmpagos rápidos e violentos, corte de giro elétrico.', exhaust: { grit: 0.55, pops: 0.6, weight: 0.6 }, bright: [0.75, 1.2, 1.75], signature: { type: 'thunder', timbre: 'lightning' } },
  desordem_apocalipse: { arch: 'V8x', note: 'Rosnado áspero, profundo e prolongado; uivo baixo e pesado; compressor grave.', exhaust: { grit: 0.95, pops: 0.8, weight: 1.0 }, bright: [0.45, 0.8, 1.05], signature: { type: 'wolf', timbre: 'apocalipse' } },
  desordem_cacador: { arch: 'V8x', note: 'Rosnado curto e responsivo, uivo agudo crescente, trocas rápidas.', exhaust: { grit: 0.8, pops: 0.75, weight: 0.75 }, bright: [0.6, 1.0, 1.35], signature: { type: 'wolf', timbre: 'cacador' } },
  desordem_desintegracao: { arch: 'V16', note: 'V16 grave com rosnado de lobo em lenta, rosnado crescente e spool nos médios, uivo longo e agudo sobre a combustão em alta.', exhaust: { grit: 0.85, pops: 0.7, weight: 1.0 }, bright: [0.45, 0.9, 1.3], signature: { type: 'wolf', timbre: 'apocalipse' } },
  minogon_minotauro: { arch: 'V16', note: 'Fire Engine: V16 grave, fogo pesado e lento, estalos profundos; largada como explosão abafada e prolongada.', exhaust: { grit: 0.8, pops: 0.6, weight: 1.0 }, bright: [0.4, 0.7, 0.95], signature: { type: 'fire', timbre: 'heavy' } },
  minogon_dragao: { arch: 'V12', note: 'Fire Engine: V12 harmônico, sopro de fornalha crescente, crepitação rápida; largada como erupção curta.', exhaust: { grit: 0.6, pops: 0.7, weight: 0.7 }, bright: [0.6, 1.05, 1.45], signature: { type: 'fire', timbre: 'fast' } },
  minogon_brasa: { arch: 'V10', note: 'Fire Engine: V10 áspero, fogo acelerado, estalos metálicos; a explosão de largada mais intensa, seguida de rugido contínuo.', exhaust: { grit: 0.9, pops: 0.85, weight: 0.8 }, bright: [0.65, 1.15, 1.6], signature: { type: 'fire', timbre: 'intense' } },
  celeste_golden_sky: { arch: 'V12', note: 'V12 com harmônicos celestiais dourados que crescem com a rotação e com a proteção da Ascensão.', exhaust: { grit: 0.55, pops: 0.6, weight: 0.65 }, bright: [0.6, 1.05, 1.5], signature: { type: 'celestial', timbre: 'golden' } },
  celeste_black_sky: { arch: 'V12', note: 'V12 com vento cortado e pressão aerodinâmica; corte de ar no Wind Cleaver.', exhaust: { grit: 0.5, pops: 0.55, weight: 0.6 }, bright: [0.65, 1.1, 1.55], signature: { type: 'wind', timbre: 'black' } },
  eclipse_pulsar: { arch: 'V8', note: 'Dois V8 7.4 biturbo sobrepostos com rotações independentes, estalos duplos nas trocas, nitro dianteiro agudo e traseiro grave, pulsação crescente no Burst e descarga dos oito escapes na Supernova; acionamento hidráulico dos estabilizadores.', exhaust: { grit: 0.8, pops: 0.85, weight: 0.8 }, bright: [0.55, 1.0, 1.4], signature: { type: 'dual', timbre: 'pulsar' } },
  eclipse_chaos: { arch: 'V8', note: 'V8 6.8 grave e pulsante com admissão metálica das quatro cornetas cromadas, estalos de escape; estalo mecânico e descarga pneumática discreta na recuperação do Chaos Balance; pulsação frenética no Caos Absoluto.', exhaust: { grit: 0.75, pops: 0.8, weight: 0.8 }, bright: [0.55, 0.95, 1.35], signature: { type: 'chaos', timbre: 'eclipse' } },
  celeste_underworld: { arch: 'V12', note: 'V12 grave com gritos espectrais sintetizados em carga alta e na descarga do Lamento; estrondos de escape.', exhaust: { grit: 0.85, pops: 0.85, weight: 0.85 }, bright: [0.5, 0.9, 1.25], signature: { type: 'spectral', timbre: 'underworld' } },
};

// arquitetura a partir do motor cadastrado (para carros sem perfil explícito)
function archOf(e) {
  const L = (e.layout || '').toUpperCase();
  if (e.electric) return 'electric';
  if (L.includes('W16')) return 'W16';
  if (L.includes('V16')) return 'V16';
  if (/rotativo|rotary/i.test(e.layout || '') || e.arch === 'rotary') return 'rotary';
  if (/boxer/i.test(e.layout || '') || e.arch === 'boxer') return 'boxer';
  if (L.includes('V6')) return 'V6';
  if (L.includes('V12')) return 'V12';
  if (L.includes('V10')) return 'V10';
  if (L.includes('V8')) return 'V8x';
  if (L.includes('I6') || e.cyl === 6) return 'I6';
  return 'I4';
}

// perfil completo para um carro + runtime (indução real do runtime: turbo só soa se instalado)
export function audioProfileFor(car, rt) {
  const e = (rt && rt.engine) || car.engine, b = BASE[car.id] || {};
  const arch = (rt?.swap ? null : b.arch) || archOf(e), cyl = e.cyl || car.engine.cyl; // troca de motor: a arquitetura sonora segue o motor instalado
  const br = b.bright || [0.55, 0.95, 1.3];
  const induction = e.turbo ? (car.engine.supercharger ? 'sc' : 'turbo') : 'na';
  const snd = car.engine.sound || {};
  return {
    id: car.id, brand: car.brand, arch, cyl,
    ref: refs(e), redline: e.redline, idle: e.idle,
    timbre: { low: spectrum(arch, cyl, br[0]), mid: spectrum(arch, cyl, br[1]), high: spectrum(arch, cyl, br[2]) },
    induction,
    exhaust: b.exhaust || { grit: snd.grit ?? 0.6, pops: 0.5, weight: snd.sub ?? 0.5 },
    filter: (snd.filter ?? 1) * (0.85 + 0.15 * (snd.base ?? 1)), pitch: 1, // fundamental física: ignição = cyl·RPM/120 (sem fator de tom)
    seq: /sequencial|dct/i.test(car.gearbox.type || ''),
    shiftPop: !!snd.shiftPop || ['tempest', 'desordem', 'minogon', 'celeste'].includes(car.brand),
    signature: b.signature || null,
    note: b.note || `${e.layout}: perfil derivado da arquitetura cadastrada.`,
  };
}

export const AUDIO_PROFILE_IDS = Object.keys(BASE);
