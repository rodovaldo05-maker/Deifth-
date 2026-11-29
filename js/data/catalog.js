// OVERDRIVE — Catálogo gerado a partir das fichas (V2/V4/V5). Cada ficha compacta vira um carro completo:
//  • curva de torque construída para bater EXATAMENTE torque e potência máximos da ficha (P = T·RPM·2π/60),
//    com turbo/compressor/elétrico conforme a arquitetura (turbo tem spool; compressor acompanha o RPM;
//    elétrico tem torque constante até a velocidade-base e potência constante acima);
//  • câmbio e marcha final para a velocidade-alvo perto do corte; Cd para a velocidade-alvo limitada por arrasto
//    (valores finais calibrados por medição na física e gravados em catalog_cal.js — nada é imposto em corrida);
//  • suspensão pela faixa de frequências da ficha por categoria (k=(2πf)²m, ζ compressão/retorno);
//  • carroceria por molde (escala dos perfis existentes), luzes/rodas/pintura na linguagem de cada marca.
// Valores de desempenho da ficha são METAS; os medidos estão no relatório docs/CATALOGO_relatorio.md.
import { CAL } from './catalog_cal.js';
import { VEHICLE_DNA } from './dna.js';
import { MANUAL } from './modelManual.js';
import { featuresFromManual } from './manualFeatures.js';

const CV = 735.49875;

// ---------------------------------------------------------------- fichas (seção 2 do V4; V5 para os 4 novos)
// e: [layout, arquitetura, cilindros, indução ('na'|'turbo'|'sc'|'ev'|'hybrid'), corte rpm]
export const SPECS = [
  // ATLAS
  { id: 'atlas_vertice', brand: 'atlas', name: 'Vértice 1.6', cat: 'hatch', e: ['I4 1.6 aspirado', 'I4', 4, 'na', 6800], cv: 120, nm: 155, mass: 1080, drive: 'FWD', top: 185, t100: 9.5, cls: 'D', price: 18000, voc: 'Controle/Equilíbrio', adv: 'previsibilidade e economia', lim: 'baixa potência', gears: 5, year: 2003, modeExempt: 'aspirado: Street Boost só com turbo instalado na oficina' },
  { id: 'atlas_rastro', brand: 'atlas', name: 'Rastro GT', cat: 'hatch', e: ['I4 2.0 turbo', 'I4', 4, 'turbo', 6800], cv: 240, nm: 340, mass: 1150, drive: 'FWD', top: 245, t100: 5.9, cls: 'C', price: 75000, voc: 'Técnico/Aderência', adv: 'curvas curtas', lim: 'subesterço sob carga', gears: 6, year: 2018 },
  // GRANDAL
  { id: 'grandal_ss6_47', brand: 'grandal', name: 'SS6 4.7', cat: 'coupe', e: ['I6 4.7 aspirado', 'I6', 6, 'na', 6400], cv: 280, nm: 440, mass: 1350, drive: 'RWD', top: 250, t100: 5.8, cls: 'C', price: 105000, voc: 'Drift/Equilíbrio', adv: 'transições progressivas', lim: 'arrasto', gears: 5, year: 1986 },
  { id: 'grandal_brasa', brand: 'grandal', name: 'Brasa V8', cat: 'muscle', e: ['V8 6.2 aspirado', 'V8x', 8, 'na', 6800], cv: 460, nm: 610, mass: 1650, drive: 'RWD', top: 285, t100: 4.5, cls: 'B', price: 240000, voc: 'Explosão/Drift', adv: 'retomada', lim: 'massa e pneus', gears: 6, year: 1994 },
  // KAZE
  { id: 'kaze_sora_r', brand: 'kaze', name: 'Sora R', cat: 'jdm', e: ['I4 2.0 turbo', 'I4', 4, 'turbo', 7400], cv: 245, nm: 330, mass: 1280, drive: 'RWD', top: 245, t100: 6.0, cls: 'C', price: 48000, voc: 'Equilíbrio/Controle', adv: 'facilidade de condução', lim: 'menor potência', gears: 6, year: 1998 },
  { id: 'kaze_hayate', brand: 'kaze', name: 'Hayate GT', cat: 'sport', e: ['V6 3.0 biturbo', 'V6', 6, 'turbo', 7200], cv: 480, nm: 620, mass: 1480, drive: 'RWD', top: 310, t100: 3.9, cls: 'A', price: 310000, voc: 'Controle/Drift', adv: 'transições rápidas', lim: 'calor em drift longo', gears: 7, year: 2022 },
  // CORVARA
  { id: 'corvara_taurion_v12', brand: 'corvara', name: 'Taurion V12', cat: 'super', e: ['V12 6.5 aspirado', 'V12', 12, 'na', 9000], cv: 800, nm: 720, mass: 1580, drive: 'AWD', top: 355, t100: 2.9, cls: 'S', price: 1100000, voc: 'Velocidade/Explosão', adv: 'alta rotação', lim: 'massa', gears: 7, year: 2022 },
  { id: 'corvara_scatto', brand: 'corvara', name: 'Scatto R', cat: 'track', e: ['V8 4.0 biturbo', 'V8', 8, 'turbo', 8000], cv: 580, nm: 720, mass: 1250, drive: 'RWD', top: 315, t100: 3.3, cls: 'A', price: 620000, voc: 'Técnico/Aderência', adv: 'frenagem e baixa inércia', lim: 'sensível a zebras', gears: 7, year: 2020 },
  // AUREX
  { id: 'aurex_zenith', brand: 'aurex', name: 'Zenith R', cat: 'hyper', e: ['V8 4.5 biturbo híbrido', 'V8', 8, 'hybrid', 8500], cv: 1050, nm: 1100, mass: 1480, drive: 'AWD', top: 350, t100: 2.6, cls: 'S', price: 3200000, voc: 'Aderência/Técnico', adv: 'pressão aerodinâmica', lim: 'arrasto', gears: 7, year: 2024 },
  { id: 'aurex_stratum', brand: 'aurex', name: 'Stratum X', cat: 'hyper', e: ['V12 7.0 biturbo', 'V12', 12, 'turbo', 8200], cv: 1750, nm: 1800, mass: 1850, drive: 'AWD', top: 455, t100: 2.4, cls: 'X', price: 8500000, voc: 'Velocidade/Impulso', adv: 'final extrema', lim: 'curvas e refrigeração', gears: 8, year: 2026 },
  // NAVOR
  { id: 'navor_raiden', brand: 'navor', name: 'Raiden 6T', cat: 'sport', e: ['I6 3.0 turbo', 'I6', 6, 'turbo', 7000], cv: 380, nm: 500, mass: 1580, drive: 'RWD', top: 275, t100: 4.8, cls: 'B', price: 180000, voc: 'Explosão/Equilíbrio', adv: 'retomada', lim: 'massa', gears: 6, year: 2019, modeExempt: 'tração traseira: Sync Launch exige tração integral' },
  { id: 'navor_riku', brand: 'navor', name: 'Riku AWD', cat: 'sport', e: ['I6 3.0 biturbo', 'I6', 6, 'turbo', 7200], cv: 510, nm: 650, mass: 1650, drive: 'AWD', top: 305, t100: 3.6, cls: 'A', price: 350000, voc: 'Aderência/Controle', adv: 'chuva e saída de curva', lim: 'inércia', gears: 7, year: 2023 },
  { id: 'navor_nami', brand: 'navor', name: 'Nami RS', cat: 'sedan', e: ['V6 3.0 biturbo', 'V6', 6, 'turbo', 6800], cv: 420, nm: 580, mass: 1780, drive: 'AWD', top: 280, t100: 4.4, cls: 'B', price: 220000, voc: 'Equilíbrio/Resistência', adv: 'consistência', lim: 'peso', gears: 8, year: 2021 },
  // ROTEK
  { id: 'rotek_vortex_r2', brand: 'rotek', name: 'Vortex R2', cat: 'jdm', e: ['Rotativo 2 rotores turbo', 'rotary', 4, 'turbo', 8500], cv: 280, nm: 310, mass: 1190, drive: 'RWD', top: 260, t100: 5.5, cls: 'C', price: 95000, voc: 'Drift/Técnico', adv: 'baixa inércia', lim: 'torque baixo e calor', gears: 5, year: 1999 },
  { id: 'rotek_vortex_r3', brand: 'rotek', name: 'Vortex R3', cat: 'sport', e: ['Rotativo 3 rotores turbo', 'rotary', 6, 'turbo', 9000], cv: 480, nm: 480, mass: 1270, drive: 'RWD', top: 310, t100: 3.8, cls: 'A', price: 390000, voc: 'Técnico/Drift', adv: 'alta rotação', lim: 'consumo e calor', gears: 6, year: 2024 },
  // BOREVAN
  { id: 'borevan_frost', brand: 'borevan', name: 'Frost AWD', cat: 'sedan', e: ['Boxer 2.5 turbo', 'boxer', 4, 'turbo', 6800], cv: 310, nm: 430, mass: 1480, drive: 'AWD', top: 250, t100: 5.1, cls: 'B', price: 125000, voc: 'Controle/Aderência', adv: 'chuva', lim: 'arrasto', gears: 6, year: 2015 },
  { id: 'borevan_frost_rally', brand: 'borevan', name: 'Frost Rally', cat: 'rally', e: ['I4 1.6 turbo', 'I4', 4, 'turbo', 7500], cv: 340, nm: 450, mass: 1250, drive: 'AWD', top: 220, t100: 4.3, cls: 'B', price: 210000, voc: 'Off-road/Técnico', adv: 'cascalho e saltos', lim: 'final limitada', gears: 6, year: 2020, tire: 'rally' },
  // MORDRAK
  { id: 'mordrak_hammer_v8', brand: 'mordrak', name: 'Hammer V8', cat: 'muscle', e: ['V8 6.4 aspirado', 'V8x', 8, 'na', 6600], cv: 490, nm: 650, mass: 1850, drive: 'RWD', top: 285, t100: 4.6, cls: 'B', price: 190000, voc: 'Explosão/Drift', adv: 'torque', lim: 'frenagem', gears: 6, year: 2016 },
  { id: 'mordrak_hammer_sc', brand: 'mordrak', name: 'Hammer SC', cat: 'muscle', e: ['V8 6.2 com compressor', 'V8x', 8, 'sc', 6800], cv: 780, nm: 950, mass: 1950, drive: 'RWD', top: 330, t100: 3.5, cls: 'A', price: 510000, voc: 'Explosão/Impulso', adv: 'arrancada (drag)', lim: 'patinagem e calor', gears: 8, year: 2022 },
  { id: 'mordrak_titan', brand: 'mordrak', name: 'Titan 7', cat: 'muscle', e: ['V8 7.0 aspirado', 'V8x', 8, 'na', 6500], cv: 580, nm: 820, mass: 2100, drive: 'RWD', top: 290, t100: 4.5, cls: 'B', price: 290000, voc: 'Resistência/Explosão', adv: 'torque sustentado', lim: 'agilidade', gears: 6, year: 2019 },
  // WESTFORGE
  { id: 'westforge_falconer', brand: 'westforge', name: 'Falconer GT', cat: 'muscle', e: ['V8 5.0 aspirado', 'V8x', 8, 'na', 7500], cv: 450, nm: 550, mass: 1570, drive: 'RWD', top: 290, t100: 4.4, cls: 'B', price: 180000, voc: 'Equilíbrio/Drift', adv: 'versatilidade', lim: 'aderência molhada', gears: 6, year: 2018 },
  { id: 'westforge_iron_gt', brand: 'westforge', name: 'Iron GT', cat: 'gt', e: ['V8 6.2 com compressor', 'V8x', 8, 'sc', 6800], cv: 650, nm: 820, mass: 1820, drive: 'RWD', top: 315, t100: 3.9, cls: 'A', price: 380000, voc: 'Explosão/Resistência', adv: 'retomadas', lim: 'massa', gears: 8, year: 2021 },
  { id: 'westforge_iron_xr', brand: 'westforge', name: 'Iron XR', cat: 'offroad', e: ['V8 6.2 turbo', 'V8x', 8, 'turbo', 6200], cv: 520, nm: 800, mass: 2350, drive: 'AWD', top: 235, t100: 5.3, cls: 'B', price: 330000, voc: 'Off-road/Resistência', adv: 'terreno e impactos', lim: 'arrasto', gears: 8, year: 2023, tire: 'offroad' },
  // VELTRIX
  { id: 'veltrix_axis_rs', brand: 'veltrix', name: 'Axis RS', cat: 'hatch', e: ['I4 2.0 turbo', 'I4', 4, 'turbo', 7000], cv: 330, nm: 450, mass: 1420, drive: 'AWD', top: 265, t100: 4.7, cls: 'B', price: 160000, voc: 'Controle/Técnico', adv: 'precisão', lim: 'menor final', gears: 7, year: 2022 },
  { id: 'veltrix_axis_gt', brand: 'veltrix', name: 'Axis GT', cat: 'sport', e: ['I6 3.0 turbo', 'I6', 6, 'turbo', 7200], cv: 480, nm: 620, mass: 1550, drive: 'RWD', top: 305, t100: 3.9, cls: 'A', price: 340000, voc: 'Equilíbrio/Velocidade', adv: 'circuito misto', lim: 'sem extremo dominante', gears: 8, year: 2023 },
  { id: 'veltrix_axis_touring', brand: 'veltrix', name: 'Axis Touring', cat: 'sedan', e: ['I4 2.0 turbo', 'I4', 4, 'turbo', 6800], cv: 360, nm: 500, mass: 1580, drive: 'AWD', top: 265, t100: 4.8, cls: 'B', price: 195000, voc: 'Resistência/Controle', adv: 'consistência', lim: 'massa', gears: 8, year: 2021 },
  // RHEVON
  { id: 'rhevon_crest_gt6', brand: 'rhevon', name: 'Crest GT6', cat: 'sport', e: ['I6 3.0 biturbo', 'I6', 6, 'turbo', 7800], cv: 550, nm: 650, mass: 1370, drive: 'RWD', top: 315, t100: 3.6, cls: 'A', price: 560000, voc: 'Aderência/Técnico', adv: 'frenagem', lim: 'piso irregular', gears: 7, year: 2023 },
  { id: 'rhevon_crest_track', brand: 'rhevon', name: 'Crest Track', cat: 'track', e: ['V8 4.0 biturbo', 'V8', 8, 'turbo', 8500], cv: 720, nm: 800, mass: 1250, drive: 'RWD', top: 320, t100: 3.0, cls: 'S', price: 1250000, voc: 'Técnico/Aderência', adv: 'volta rápida', lim: 'arrasto de asa', gears: 7, year: 2025 },
  // SOLVANE
  { id: 'solvane_solaris', brand: 'solvane', name: 'Solaris V12', cat: 'gt', e: ['V12 6.0 biturbo', 'V12', 12, 'turbo', 7000], cv: 700, nm: 1000, mass: 2150, drive: 'AWD', top: 325, t100: 3.8, cls: 'A', price: 950000, voc: 'Resistência/Equilíbrio', adv: 'longa distância', lim: 'inércia', gears: 8, year: 2022 },
  { id: 'solvane_ember', brand: 'solvane', name: 'Ember GT', cat: 'gt', e: ['V8 4.0 biturbo', 'V8', 8, 'turbo', 7200], cv: 590, nm: 800, mass: 1750, drive: 'RWD', top: 315, t100: 3.9, cls: 'A', price: 680000, voc: 'Equilíbrio/Velocidade', adv: 'gran turismo', lim: 'menos ágil', gears: 8, year: 2021 },
  // NORDVEX
  { id: 'nordvex_glacier', brand: 'nordvex', name: 'Glacier V8T', cat: 'super', e: ['V8 4.4 biturbo', 'V8', 8, 'turbo', 7500], cv: 720, nm: 950, mass: 1820, drive: 'AWD', top: 335, t100: 3.2, cls: 'S', price: 1150000, voc: 'Aderência/Resistência', adv: 'frio e chuva', lim: 'peso', gears: 8, year: 2023 },
  { id: 'nordvex_axiom', brand: 'nordvex', name: 'Axiom X', cat: 'hyper', e: ['V8 5.0 híbrido', 'V8', 8, 'hybrid', 8500], cv: 1150, nm: 1300, mass: 1580, drive: 'AWD', top: 385, t100: 2.6, cls: 'S+', price: 3900000, voc: 'Controle/Velocidade', adv: 'vetorização', lim: 'limite térmico híbrido', gears: 8, year: 2025 },
  // ELYTRON (elétricos: torque combinado dos motores antes da redução; redução fixa)
  { id: 'elytron_pulse', brand: 'elytron', name: 'Pulse E4', cat: 'ev', e: ['Elétrico duplo', 'electric', 0, 'ev', 16000], cv: 420, nm: 650, mass: 1850, drive: 'AWD', top: 245, t100: 4.1, cls: 'B', price: 280000, voc: 'Controle/Explosão', adv: 'resposta imediata', lim: 'final e bateria', battery: 75, year: 2024 },
  { id: 'elytron_ion', brand: 'elytron', name: 'Ion X', cat: 'hyper', e: ['Elétrico quatro motores', 'electric', 0, 'ev', 18000], cv: 1250, nm: 1700, mass: 2180, drive: 'AWD', top: 365, t100: 2.3, cls: 'S+', price: 2600000, voc: 'Explosão/Aderência', adv: 'arrancada', lim: 'massa e calor', battery: 120, year: 2026 },
  { id: 'elytron_voltaris', brand: 'elytron', name: 'Voltaris GT', cat: 'ev', e: ['Elétrico duplo', 'electric', 0, 'ev', 17000], cv: 750, nm: 1000, mass: 1980, drive: 'AWD', top: 310, t100: 3.0, cls: 'S', price: 1100000, voc: 'Equilíbrio/Resistência', adv: 'regeneração e consistência', lim: 'limite energético', battery: 105, year: 2025 },
  // TERRAVOX
  { id: 'terravox_ridge', brand: 'terravox', name: 'Ridge 4x4', cat: 'offroad', e: ['I6 3.0 turbo diesel', 'I6', 6, 'turbo', 4600], cv: 260, nm: 650, mass: 2250, drive: 'AWD', top: 180, t100: 8.0, cls: 'C', price: 140000, voc: 'Off-road/Resistência', adv: 'subidas e terreno', lim: 'asfalto rápido', gears: 8, diesel: true, year: 2020, tire: 'offroad' },
  { id: 'terravox_canyon', brand: 'terravox', name: 'Canyon Raid', cat: 'offroad', e: ['V6 3.5 biturbo', 'V6', 6, 'turbo', 6500], cv: 480, nm: 700, mass: 2050, drive: 'AWD', top: 225, t100: 5.1, cls: 'B', price: 420000, voc: 'Off-road/Controle', adv: 'raid e curso longo', lim: 'rolagem', gears: 8, year: 2024, tire: 'offroad' },
  // LUMINOR
  { id: 'luminor_spark', brand: 'luminor', name: 'Spark GT', cat: 'hatch', e: ['I4 1.6 turbo', 'I4', 4, 'turbo', 7000], cv: 200, nm: 280, mass: 980, drive: 'FWD', top: 225, t100: 6.3, cls: 'C', price: 58000, voc: 'Técnico/Controle', adv: 'chicanes', lim: 'tração sob carga', gears: 6, year: 2019 },
  { id: 'luminor_metro', brand: 'luminor', name: 'Metro RS', cat: 'hatch', e: ['I4 1.5 turbo', 'I4', 4, 'turbo', 6800], cv: 160, nm: 240, mass: 1050, drive: 'FWD', top: 205, t100: 7.5, cls: 'D', price: 38000, voc: 'Equilíbrio/Técnico', adv: 'baixo custo', lim: 'final', gears: 6, year: 2017 },
];

// ---------------------------------------------------------------- categorias
const CAT = {
  hatch:   { tpl: 'atlas_mille', d: [3.98, 1.76, 1.44, 2.52, 0.8, 0.14], R: [0.3, 0.3], tire: 'sport', f: [1.8, 2.0], cd: [0.3, 0.5], cl: [0.0, 0.04], steer: 35, spoiler: 'roof', exh: 1 },
  sedan:   { tpl: 'SEDAN', d: [4.85, 1.88, 1.45, 2.88, 0.94, 0.14], R: [0.34, 0.34], tire: 'sport', f: [1.6, 1.75], cd: [0.27, 0.4], cl: [0.02, 0.06], steer: 34, spoiler: 'lip', exh: 2 },
  coupe:   { tpl: 'grandal_ss6', d: [4.62, 1.82, 1.34, 2.7, 0.9, 0.15], R: [0.32, 0.32], tire: 'sport', f: [1.7, 1.85], cd: [0.32, 0.48], cl: [-0.04, -0.02], steer: 38, spoiler: 'none', exh: 2 },
  jdm:     { tpl: 'kaze_sora', d: [4.45, 1.76, 1.3, 2.55, 0.92, 0.13], R: [0.315, 0.315], tire: 'sport', f: [2.0, 2.15], cd: [0.28, 0.42], cl: [0.02, 0.05], steer: 40, spoiler: 'ducktail', exh: 1 },
  sport:   { tpl: 'kaze_sora', d: [4.62, 1.88, 1.32, 2.74, 0.94, 0.13], R: [0.335, 0.345], tire: 'semislick', f: [2.2, 2.4], cd: [0.29, 0.42], cl: [0.08, 0.14], steer: 36, spoiler: 'ducktail', exh: 2 },
  muscle:  { tpl: 'grandal_ss6', d: [4.86, 1.96, 1.36, 2.85, 1.0, 0.13], R: [0.34, 0.35], tire: 'sport', f: [1.85, 2.0], cd: [0.33, 0.5], cl: [0.0, 0.04], steer: 36, spoiler: 'ducktail', exh: 2 },
  gt:      { tpl: 'desordem_cacador', d: [4.75, 1.98, 1.26, 2.8, 0.98, 0.12], R: [0.345, 0.355], tire: 'semislick', f: [2.0, 2.2], cd: [0.29, 0.42], cl: [0.12, 0.22], steer: 35, spoiler: 'ducktail', exh: 2 },
  super:   { tpl: 'corvara_taurion', d: [4.55, 1.98, 1.2, 2.66, 1.0, 0.11], R: [0.34, 0.35], tire: 'semislick', f: [2.4, 2.6], cd: [0.3, 0.42], cl: [0.24, 0.38], steer: 34, spoiler: 'ducktail', exh: 2 },
  track:   { tpl: 'corvara_taurion', d: [4.55, 2.0, 1.15, 2.7, 1.0, 0.09], R: [0.34, 0.35], tire: 'slick', f: [2.8, 3.0], cd: [0.36, 0.5], cl: [0.55, 0.85], steer: 34, spoiler: 'gtwing', exh: 2 },
  hyper:   { tpl: 'aurex_tempesta', d: [4.62, 2.05, 1.16, 2.75, 1.02, 0.1], R: [0.345, 0.36], tire: 'semislick', f: [2.7, 2.9], cd: [0.26, 0.4], cl: [0.3, 0.45], steer: 33, spoiler: 'gt', exh: 2 },
  offroad: { tpl: 'SUV', d: [4.85, 2.04, 1.88, 2.92, 0.9, 0.27], R: [0.4, 0.4], tire: 'offroad', f: [1.35, 1.45], cd: [0.38, 0.62], cl: [-0.06, -0.04], steer: 36, spoiler: 'roof', exh: 2 },
  rally:   { tpl: 'atlas_mille', d: [4.2, 1.85, 1.46, 2.6, 0.84, 0.18], R: [0.31, 0.31], tire: 'rally', f: [1.8, 1.9], cd: [0.34, 0.5], cl: [0.1, 0.18], steer: 40, spoiler: 'roof', exh: 1 },
  ev:      { tpl: 'kaze_sora', d: [4.9, 1.96, 1.4, 2.95, 0.98, 0.13], R: [0.345, 0.345], tire: 'sport', f: [1.8, 1.95], cd: [0.22, 0.36], cl: [0.04, 0.08], steer: 34, spoiler: 'lip', exh: 0 },
};

// perfis próprios (z de 0=traseira a L=frente; [z, topo, cintura, soleira, meia-largura, meia-largura do teto])
export const SEDAN = {
  L: 4.8, H: 1.45, W: 1.82, c: 0.14,
  profile: [[0, 0.95, 0.92, 0.32, 0.86, 0.76], [0.12, 1.03, 0.96, 0.27, 0.9, 0.8], [0.5, 1.06, 0.97, 0.25, 0.91, 0.78], [0.9, 1.1, 0.97, 0.24, 0.91, 0.72], [1.35, 1.4, 0.96, 0.24, 0.91, 0.62], [2.6, 1.45, 0.95, 0.24, 0.91, 0.63], [3.05, 1.36, 0.94, 0.24, 0.91, 0.68], [3.55, 1.0, 0.93, 0.25, 0.91, 0.82], [4.35, 0.92, 0.88, 0.27, 0.89, 0.82], [4.68, 0.84, 0.8, 0.3, 0.84, 0.76], [4.8, 0.74, 0.7, 0.34, 0.78, 0.7]],
  cabin: { rwBase: 0.92, roofRear: 1.4, wsTop: 3.0, wsBase: 3.55, bPillar: 2.18, rearQuarterGlass: false, pillar: 'black' },
  doors: [[1.38, 2.15], [2.2, 3.22]], hoodRear: 3.6, trunkFront: 0.95, mirrors: { z: 3.35, y: 1.0 },
};
// hatch moderno de 5 portas (Vértice, Metro RS, Frost Rally): capô mais longo, para-brisa inclinado, teto arqueado
export const HATCH5 = {
  L: 4.02, H: 1.46, W: 1.73, c: 0.15,
  profile: [[0, 0.98, 0.94, 0.36, 0.8, 0.66], [0.06, 1.1, 1.0, 0.3, 0.85, 0.7], [0.3, 1.27, 1.03, 0.28, 0.865, 0.66], [0.75, 1.42, 1.02, 0.27, 0.865, 0.62],
    [1.3, 1.46, 1.0, 0.27, 0.865, 0.62], [2.0, 1.44, 0.97, 0.27, 0.865, 0.64], [2.85, 1.0, 0.92, 0.28, 0.86, 0.8], [3.55, 0.9, 0.86, 0.3, 0.845, 0.8],
    [3.88, 0.8, 0.76, 0.33, 0.79, 0.73], [4.02, 0.68, 0.65, 0.37, 0.72, 0.66]],
  cabin: { rwBase: 0.22, roofRear: 0.8, wsTop: 2.05, wsBase: 2.85, bPillar: 1.6, rearQuarterGlass: false, pillar: 'black' },
  doors: [[1.05, 1.6], [1.64, 2.75]], hoodRear: 2.88, trunkFront: 0, mirrors: { z: 2.62, y: 0.98 },
  lights: { head: { y: 0.74, x: 0.6, w: 0.36, h: 0.12 }, tail: { y: 1.02, x: 0.62, w: 0.28, h: 0.14 }, grille: { y: 0.55, w: 0.7, h: 0.13 } },
};
export const SUV = {
  L: 4.9, H: 1.75, W: 2.0, c: 0.22,
  profile: [[0, 1.25, 1.12, 0.42, 0.92, 0.84], [0.1, 1.45, 1.15, 0.38, 0.97, 0.86], [0.3, 1.68, 1.15, 0.36, 0.98, 0.84], [0.7, 1.74, 1.15, 0.35, 0.98, 0.8], [2.7, 1.75, 1.14, 0.35, 0.98, 0.8], [3.25, 1.62, 1.13, 0.36, 0.98, 0.84], [3.7, 1.2, 1.12, 0.37, 0.98, 0.92], [4.5, 1.12, 1.06, 0.38, 0.97, 0.92], [4.8, 1.02, 0.96, 0.42, 0.92, 0.86], [4.9, 0.9, 0.86, 0.46, 0.86, 0.8]],
  cabin: { rwBase: 0.12, roofRear: 0.65, wsTop: 3.25, wsBase: 3.72, bPillar: 2.2, rearQuarterGlass: false, pillar: 'black' },
  doors: [[1.25, 2.18], [2.22, 3.25]], hoodRear: 3.78, trunkFront: 0, mirrors: { z: 3.5, y: 1.2 },
};

// linguagem visual por marca (sem reutilizar peças exclusivas da TEMPEST)
const LOOK = {
  atlas: { head: 'atlasA', tail: 'atlasSeg', grille: 'atlasNarrow', rim: 'five', style: 'stripe' },
  grandal: { head: 'twinround', tail: 'widerect', grille: 'classic', rim: 'slot', style: 'racing' },
  kaze: { head: 'kazeCurve', tail: 'kazeArc', grille: 'kazeLow', rim: 'twelve', style: 'flow' },
  corvara: { head: 'yblade', tail: 'ytail', grille: 'hex', rim: 'yspoke', style: 'stripe' },
  aurex: { head: 'quad', tail: 'bar', grille: 'horseshoe', rim: 'ten', style: 'stripe' },
  navor: { head: 'slant', tail: 'slantTail', grille: 'mesh', rim: 'yspoke', style: 'chevron' },
  rotek: { head: 'kazeCurve', tail: 'kazeArc', grille: 'mesh', rim: 'six', style: 'flow' },
  borevan: { head: 'rect', tail: 'widerect', grille: 'slats', rim: 'five', style: 'rally' },
  mordrak: { head: 'rect', tail: 'tallrect', grille: 'hex', rim: 'slot', style: 'racing' },
  westforge: { head: 'quad', tail: 'tallrect', grille: 'classic', rim: 'five', style: 'chevron' },
  veltrix: { head: 'slant', tail: 'bar', grille: 'hex', rim: 'turbine', style: 'stripe' },
  rhevon: { head: 'yblade', tail: 'ytail', grille: 'hex', rim: 'ten', style: 'racing' },
  solvane: { head: 'quad', tail: 'bar', grille: 'classic', rim: 'ten', style: 'stripe' },
  nordvex: { head: 'slant', tail: 'ytail', grille: 'hex', rim: 'yspoke', style: 'chevron' },
  elytron: { head: 'slant', tail: 'bar', grille: 'mesh', rim: 'turbine', style: 'flow' },
  terravox: { head: 'rect', tail: 'tallrect', grille: 'slats', rim: 'six', style: 'rally' },
  luminor: { head: 'slant', tail: 'slantTail', grille: 'mesh', rim: 'five', style: 'chevron' },
};
const PAL = {
  atlas: ['#c5ccd3', '#176b82'], grandal: ['#7a2a1a', '#b07a45'], kaze: ['#eef1f4', '#00b8d9'], corvara: ['#c8102e', '#c9d0d8'], aurex: ['#14255a', '#e3c77a'],
  navor: ['#1e5bff', '#9aa3ad'], rotek: ['#5a2aa8', '#c9d0d8'], borevan: ['#8fd3f0', '#3a4048'], mordrak: ['#111318', '#c24e0e'], westforge: ['#6e0f1f', '#9aa3ad'],
  veltrix: ['#c9d0d8', '#3a3f46'], rhevon: ['#f3f6fa', '#e0263a'], solvane: ['#111318', '#e09a2a'], nordvex: ['#8c949c', '#12d9f2'], elytron: ['#0b0e14', '#6ef51a'],
  terravox: ['#cfa74e', '#2b2f35'], luminor: ['#ffe11a', '#0e1b3a'],
};

// ---------------------------------------------------------------- curva de torque calibrada
// devolve tabela (valores finais, já com sobrealimentação) e o pico de potência obtido
export function torqueCurve(nm, cv, redline, kind, idle) {
  const P = cv * CV, w = (x) => x * redline * Math.PI / 30;
  let red = redline, note = '';
  let x2 = P / (nm * w(1));
  if (x2 > 0.92) { red = Math.round(P / (nm * Math.PI / 30) / 0.9 / 100) * 100; note = `corte elevado de ${redline} para ${red} rpm para alcançar a potência com o torque da ficha`; x2 = P / (nm * red * Math.PI / 30); }
  const xi = idle / red;
  const x1 = kind === 'ev' ? xi : kind === 'na' ? Math.max(xi + 0.12, x2 - 0.28) : Math.max(xi + 0.1, Math.min(0.42, x2 - 0.08));
  const lo = kind === 'ev' ? 1 : kind === 'na' ? 0.62 : 0.5;
  const t = (x) => {
    if (x <= x1) { const u = (x - xi) / Math.max(0.01, x1 - xi); const s = u * u * (3 - 2 * u); return lo + (1 - lo) * s; }
    if (x <= x2) return 1;
    return (x2 / x) * (1 - (kind === 'ev' ? 0.03 : 0.07) * (x - x2) / Math.max(0.05, 1.04 - x2));
  };
  const xs = [...new Set([xi, ...[0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95, 1.0, 1.04].filter((x) => x > xi), x1, x2].map((x) => Math.round(x * 1000) / 1000))].sort((a, b) => a - b);
  const table = xs.map((x) => [Math.round(x * red), Math.round(nm * t(x))]);
  return { table, redline: red, note };
}

// converte a curva final da ficha (com pressão em regime, acelerador pleno) na curva-base do motor:
// a física aplica torque·(1 + ganho·pressão), com pressão = máx·smoothstep(spoolStart, spoolFull, rpm)
export function baseTorque(table, turbo) {
  if (!turbo) return table.map(([r, t]) => [r, Math.round(t)]);
  const ss = (r) => { const x = Math.min(1, Math.max(0, (r - turbo.spoolStart) / Math.max(1, turbo.spoolFull - turbo.spoolStart))); return x * x * (3 - 2 * x); };
  return table.map(([r, t]) => [r, Math.round(t / (1 + turbo.gain * turbo.maxBoost * ss(r)))]);
}
export function scaleTemplate(tpl, dims) {
  const L = dims.length, H = dims.height, W = dims.width;
  const kz = L / tpl.L, ky = H / tpl.H, kw = (W / 2) / (tpl.W / 2), dc = dims.clearance - tpl.c;
  const zs = (z) => Math.round(z * kz * 1000) / 1000;
  return {
    profile: tpl.profile.map(([z, top, belt, sill, Wd, Tw]) => [zs(z), +(top * ky).toFixed(3), +(belt * ky).toFixed(3), +(sill + dc).toFixed(3), +(Wd * kw).toFixed(3), +(Tw * kw).toFixed(3)]),
    cabin: { ...tpl.cabin, rwBase: zs(tpl.cabin.rwBase), roofRear: zs(tpl.cabin.roofRear), wsTop: zs(tpl.cabin.wsTop), wsBase: zs(tpl.cabin.wsBase), bPillar: tpl.cabin.bPillar >= 0 ? zs(tpl.cabin.bPillar) : -1 },
    doors: tpl.doors.map(([a, b]) => [zs(a), zs(b)]), hoodRear: zs(tpl.hoodRear), trunkFront: zs(tpl.trunkFront),
    mirrors: { z: zs(tpl.mirrors.z), y: +(tpl.mirrors.y * ky).toFixed(3) }, ky, kw,
  };
}
export function tplFrom(car) {
  const m = car.model;
  return { L: car.dims.length, H: car.dims.height, W: car.dims.width, c: car.dims.clearance, profile: m.profile, cabin: m.cabin, doors: m.doors, hoodRear: m.hoodRear, trunkFront: m.trunkFront, mirrors: m.mirrors, lights: m.lights, shoulder: m.shoulder, boxy: m.boxy, plateFront: m.plateFront, plateRear: m.plateRear };
}

// ---------------------------------------------------------------- gerador
export function buildCar(s, templates) {
  const c = CAT[s.cat];
  // gabarito do manual de modelagem modular (arte): comprimento, largura, altura, entre-eixos, altura livre e aro
  const man = MANUAL[s.id], feat = featuresFromManual(man);
  const ohShare = c.d[4] / (c.d[0] - c.d[3]);
  const [L, W, H, wb, ohF, clr] = man ? [man.L, man.W, man.H, man.wb, +((man.L - man.wb) * ohShare).toFixed(3), man.clr] : s.dims || c.d;
  const dims = { length: L, width: W, height: H, wheelbase: wb, trackF: +(W * 0.86).toFixed(3), trackR: +(W * 0.865).toFixed(3), ohF, clearance: clr };
  const [RF, RR] = s.R || c.R;
  const [layout, arch, cyl, ind, red0] = s.e;
  const ev = ind === 'ev';
  const idle = ev ? 300 : s.diesel ? 750 : arch === 'rotary' ? 1000 : 850;
  const cal = CAL[s.id] || {};
  const curve = s.torque ? { table: s.torque, redline: red0, note: '' } : torqueCurve(s.nm, s.cv, red0, ev ? 'ev' : ind === 'na' ? 'na' : 'turbo', idle);
  const redline = curve.redline, limiter = ev ? redline : Math.round(redline * 1.03 / 50) * 50;
  const boosted = ind === 'turbo' || ind === 'sc' || ind === 'hybrid';
  const turbo = boosted ? (ind === 'sc'
    ? { maxBoost: 1.0, gain: 0.5, spoolStart: idle, spoolFull: Math.round(redline * 0.32), lagRate: 13 }
    : { maxBoost: 1.0, gain: 0.5, spoolStart: Math.round(redline * (ind === 'hybrid' ? 0.12 : 0.24)), spoolFull: Math.round(redline * (ind === 'hybrid' ? 0.3 : 0.45)), lagRate: ind === 'hybrid' ? 7 : 3.5 }) : null;
  const torque = baseTorque(curve.table, turbo); // a tabela da ficha é o torque final com pressão em regime
  // câmbio para a velocidade-alvo perto do corte (gravado em CAL após medição)
  const vT = s.top / 3.6, wRed = redline * Math.PI / 30;
  const n = ev ? 1 : s.gears || 6;
  const Gn = wRed * RR / (vT * 1.03);
  const rn = ev ? 1 : n >= 8 ? 0.68 : n >= 7 ? 0.74 : n === 6 ? 0.8 : 0.86;
  const final = cal.final ?? +(Gn / rn).toFixed(3);
  const ratios = ev ? [1] : (() => { const v1 = Math.max(16, vT * (n >= 8 ? 0.24 : 0.28)), r1 = wRed * RR / v1 / final; const out = []; for (let i = 0; i < n; i++) { const p = Math.pow(i / (n - 1), 0.88); out.push(+(r1 * Math.pow(rn / r1, p)).toFixed(3)); } return out; })();
  // arrasto: alvo limitado por arrasto, dentro da faixa plausível da categoria
  const A = s.A || +(W * H * 0.82).toFixed(2);
  const Pw = s.cv * CV * 0.9 * 0.97, roll = 0.013 * s.mass * 9.81 * vT;
  let Cd = cal.cd ?? +Math.min(c.cd[1], Math.max(c.cd[0], 2 * (Pw - roll) / (1.2 * vT ** 3) / A)).toFixed(3);
  const [clF, clR] = s.cl || c.cl;
  // suspensão (frequência por categoria) e freios proporcionais à massa
  const [fF, fR] = s.freq || c.f;
  const tire = s.tire || c.tire;
  const look = LOOK[s.brand] || LOOK.atlas, pal = PAL[s.brand] || ['#c5ccd3', '#333'];
  const sedanByManual = /sedã/i.test(man?.concept || '') && s.cat === 'hatch';
  const tplName = sedanByManual ? 'SEDAN' : s.cat === 'hatch' || (s.cat === 'rally' && feat?.doors === 4) ? 'HATCH5' : c.tpl;
  const tplCar = tplName === 'HATCH5' ? HATCH5 : tplName === 'SEDAN' ? SEDAN : tplName === 'SUV' ? SUV : templates[tplName] ? tplFrom(templates[tplName]) : SEDAN;
  const sc = scaleTemplate(tplCar, dims);
  const ky = sc.ky, kw = sc.kw;
  const tl = tplCar.lights || { head: { y: 0.66, x: 0.62, w: 0.4, h: 0.13 }, tail: { y: 0.82, x: 0.62, w: 0.36, h: 0.12 }, grille: { y: 0.55, w: 0.7, h: 0.14 } };
  const headY = +((tl.head?.y ?? 0.66) * ky).toFixed(3), tailY = +((tl.tail?.y ?? 0.82) * ky).toFixed(3);
  const exN = ev ? 0 : feat ? feat.exhaust : s.exh ?? c.exh;
  const exY = +(clr + 0.16).toFixed(3), exX = +(W * 0.32).toFixed(3);
  const pipe = (x) => ({ x: +x.toFixed(3), r: 0.045, y: exY, kind: 'round' });
  const exhaust = exN === 0 ? [] : exN === 1 ? [pipe(-exX)] : exN === 4 ? [pipe(-exX - 0.07), pipe(-exX + 0.07), pipe(exX - 0.07), pipe(exX + 0.07)]
    : exN === 6 ? [-1, 1].flatMap((sd) => [-0.12, 0, 0.12].map((d) => pipe(sd * exX + d))) : [pipe(-exX), pipe(exX)];
  // portas conforme o manual (hatch 3 portas / sedã, perua e SUV 4 portas): divide ou junta as portas do molde
  let doors = sc.doors;
  if (feat?.doors === 4 && doors.length === 1) { const [a, b] = doors[0], mid = +((a + b) / 2).toFixed(3); doors = [[a - 0.35, mid], [mid + 0.03, b]]; }
  if (feat?.doors === 2 && doors.length >= 2) doors = [[doors[0][0] + 0.1, doors.at(-1)[1]]];
  const rimSize = man?.rimIn ? Math.min(0.82, Math.max(0.55, (man.rimIn * 0.0254 / 2) / RR)) : null;
  const car = {
    id: s.id, brand: s.brand, generated: true,
    name: s.name, maker: s.brand.charAt(0).toUpperCase() + s.brand.slice(1), year: s.year || 2020, origin: 'Fictícia', category: CAT_LABEL[s.cat],
    project: s.voc, price: s.price, classTarget: s.cls, targets: { top: s.top, t100: s.t100, cv: s.cv, nm: s.nm },
    blurb: `${layout}, ${s.cv} cv e ${s.nm} N·m, ${s.mass} kg, ${s.drive}. Vocação ${s.voc}. Vantagem: ${s.adv}. Limitação: ${s.lim}.`,
    dims, mass: s.mass, weightFront: s.wf ?? (s.cat === 'super' || s.cat === 'hyper' || s.cat === 'track' ? 0.43 : s.drive === 'FWD' ? 0.61 : s.cat === 'muscle' ? 0.53 : 0.52),
    cgHeight: +(H * (s.cat === 'offroad' ? 0.36 : 0.34)).toFixed(3),
    wheelF: { R: RF, width: s.cat === 'hatch' ? 0.205 : s.cat === 'offroad' ? 0.275 : 0.255 }, wheelR: { R: RR, width: s.cat === 'hatch' ? 0.205 : s.cat === 'offroad' ? 0.275 : s.cv > 600 ? 0.325 : 0.275 }, tire,
    engine: {
      layout, cyl: cyl || 4, arch, idle, redline, limiter, inertia: ev ? 0.06 : +(0.1 + s.cv / 7000).toFixed(3), friction: ev ? 8 : Math.round(20 + s.cv / 18),
      torque, turbo, supercharger: ind === 'sc' || undefined, electric: ev || undefined, hybrid: ind === 'hybrid' || undefined, diesel: s.diesel || undefined,
      batteryKWh: ev ? s.battery : undefined, regenKW: ev ? Math.round(s.cv * 0.3) : undefined, curveNote: curve.note || undefined,
      sound: { base: 1, grit: s.cat === 'muscle' || s.cat === 'offroad' ? 0.8 : 0.55, sub: s.cat === 'muscle' ? 0.6 : 0.4, filter: 1, shiftPop: s.cat === 'track' || s.cat === 'rally' },
    },
    gearbox: { ratios, final, reverse: 3.2, eff: ev ? 0.94 : 0.9, shiftTime: ev ? 0 : s.cat === 'track' || s.cat === 'hyper' ? 0.07 : s.cat === 'hatch' || s.cat === 'coupe' ? 0.3 : 0.15, type: ev ? 'Redução fixa' : n >= 8 && (s.cat === 'sedan' || s.cat === 'offroad' || s.cat === 'gt') ? `Automática ${n}` : s.cat === 'hatch' || s.cat === 'coupe' || s.cat === 'jdm' ? `Manual ${n}` : `Sequencial ${n}` },
    drive: s.drive, awdFront: 0.4, diff: { type: s.drive === 'FWD' && s.cv < 200 ? 'open' : 'lsd', preload: Math.round(60 + s.cv / 10), lock: s.cat === 'jdm' || s.voc.includes('Drift') ? 0.5 : 0.35 },
    brakes: { maxTorque: Math.round(s.mass * (s.cat === 'offroad' ? 3.6 : s.cat === 'track' || s.cat === 'hyper' ? 4.6 : 4.1) * (RF / 0.31)), bias: 0.64, handbrake: Math.round(s.mass * 1.1), thermalMass: Math.round(s.mass * (s.cv > 600 ? 13 : 9.5)), fadeTemp: s.cv > 600 ? 950 : s.cv > 300 ? 700 : 540, cooling: s.cv > 600 ? 1.5 : 1.1 },
    susp: {
      typeF: s.cat === 'offroad' ? 'Duplo A reforçado' : 'Duplo A', typeR: 'Multilink', freqF: fF, freqR: fR, zetaBump: 0.45, zetaReb: 0.75,
      Lstatic: s.cat === 'offroad' ? 0.3 : s.cat === 'rally' ? 0.26 : 0.21, bumpRoomF: s.cat === 'offroad' ? 0.14 : s.cat === 'rally' ? 0.12 : 0.08, bumpRoomR: s.cat === 'offroad' ? 0.14 : s.cat === 'rally' ? 0.12 : 0.085,
      arbF: Math.round(s.mass * (s.cat === 'track' ? 20 : 13)), arbR: Math.round(s.mass * (s.cat === 'track' ? 13 : 8)),
      camberF: s.cat === 'track' ? -2.4 : -1.2, camberR: s.cat === 'track' ? -1.6 : -0.9, toeF: 0, toeR: 0.1, caster: 6, camberGainF: -13, camberGainR: -9,
      rollCenterF: 0.06, rollCenterR: 0.1, motionRatioF: 0.8, motionRatioR: 0.8,
    },
    steer: { maxAngle: s.steer || c.steer, ackermann: 0.5, rate: 3.3, returnRate: 5, highSpeedFrac: 0.27, refSpeed: 50 },
    aero: s.brand === 'aurex' ? { Cd, A, ClAf: clF, ClAr: clR, active: true, wingBase: 2, wingHigh: 10, wingLow: 0, wingBrake: 40, wingRate: 60, activeSpeed: 50, wingClPerDeg: 0.025, wingCdPerDeg: 0.006, drs: true } // Aurex: asa ativa de série nos hiper
      : { Cd, A, ClAf: clF, ClAr: clR },
    nitro: { power: Math.round(s.cv * CV * (s.cat === 'hatch' ? 0.18 : 0.2)), duration: s.cat === 'offroad' ? 7 : 5.5 },
    model: {
      style: s.cat, livery: 'brand', liveryStyle: look.style,
      profile: sc.profile, cabin: sc.cabin,
      shoulder: tplCar.shoulder ?? 0.04, tumble: 1, flare: s.cat === 'super' || s.cat === 'track' || s.cat === 'muscle' ? 0.03 : 0.012, archGap: s.cat === 'offroad' ? 0.07 : 0.045, boxy: s.cat === 'offroad' || s.cat === 'muscle' ? 0.9 : tplCar.boxy ?? 0.7,
      doors, hoodRear: sc.hoodRear, trunkFront: sc.trunkFront, template: tplName, kit: 'pecas', accessories: feat?.accessories || [], manual: man ? man.n : undefined,
      paint: s.paint || pal[0], finish: s.finish || (s.cv > 600 ? 'metallic' : 'pearl'), accent: '#14161a', stripeHex: pal[1],
      lights: {
        head: { kind: look.head, y: headY, x: +((tl.head?.x ?? 0.6) * kw).toFixed(3), w: +((tl.head?.w ?? 0.4) * kw).toFixed(3), h: tl.head?.h ?? 0.13 },
        tail: { kind: look.tail, y: tailY, x: +((tl.tail?.x ?? 0.6) * kw).toFixed(3), w: +((tl.tail?.w ?? 0.36) * kw).toFixed(3), h: tl.tail?.h ?? 0.12 },
        grille: { kind: look.grille, y: +((tl.grille?.y ?? 0.5) * ky).toFixed(3), w: +((tl.grille?.w ?? 0.7) * kw).toFixed(3), h: tl.grille?.h ?? 0.14, mat: { metalness: 0.3, roughness: 0.5 } },
        lowerIntake: s.cat === 'super' || s.cat === 'track' || s.cat === 'hyper' ? { y: +(clr + 0.2).toFixed(3), w: 0.5, h: 0.14, side: true } : null,
      },
      plateFront: s.cat === 'track' || s.cat === 'hyper' ? 0 : +(clr + 0.3).toFixed(3), plateRear: +(clr + 0.38).toFixed(3),
      mirrors: sc.mirrors,
      rim: { style: look.rim, color: s.cat === 'offroad' ? '#2b2f35' : '#b9c1c9', size: rimSize ?? (s.cat === 'offroad' ? 0.62 : 0.7), inches: man?.rimIn }, caliper: pal[1], disc: s.cat === 'offroad' ? 0.6 : 0.68, carbonDisc: s.cv > 700,
      exhaust, spoiler: s.spoiler || feat?.spoiler || c.spoiler, bumpers: 'body', sideSkirt: s.cat !== 'offroad', stripe: 'livery', diffuser: s.cat === 'super' || s.cat === 'track' || s.cat === 'hyper',
    },
  };
  if (ev) car.engine.sound.shiftPop = false;
  VEHICLE_DNA[car.id] = VEHICLE_DNA[car.id] || { engineId: `${s.brand}_${arch}_${s.id}`, chassisId: `${s.brand}_${s.cat}`, equipment: [ind === 'ev' ? 'motores_eletricos' : ind === 'hybrid' ? 'hibrido' : ind === 'sc' ? 'compressor' : ind === 'turbo' ? 'turbo' : 'aspirado', s.drive === 'AWD' ? 'tracao_integral' : 'autoblocante'], ...(s.modeExempt ? { modeExempt: s.modeExempt } : {}) };
  return car;
}
const CAT_LABEL = { hatch: 'Hatch esportivo', sedan: 'Sedã esportivo', coupe: 'Cupê clássico', jdm: 'Esportivo JDM', sport: 'Esportivo', muscle: 'Muscle car', gt: 'Gran turismo', super: 'Supercarro', track: 'Carro de pista', hyper: 'Hipercarro', offroad: 'Off-road', rally: 'Rally', ev: 'Elétrico' };

export function buildCatalog(baseCars) {
  const T = Object.fromEntries(baseCars.map((c) => [c.id, c]));
  return SPECS.map((s) => buildCar(s, T));
}
