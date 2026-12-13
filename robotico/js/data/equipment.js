// Núcleos (guia 08), armas (guia 10) e módulos auxiliares (guia 07). Valores são propostas para testes.
import { F } from '../core/math.js';

export const CORES = [
  {
    id: 'ignis', name: 'IGNIS', shape: 'circle', color: 0xff4a12, color2: 0xffc860,
    desc: 'Circular vermelho/laranja, oito câmaras e anéis.',
    ability: { name: 'Sobrecarga Absoluta', cost: 35, cooldown: 30, duration: 10, heatPerSec: 2.5,
      dmg: 0.35, atkSpeed: 0.20, move: 0.10 },
    passive: { name: 'Conversão Térmica', text: 'Até +20% de dano entre 50 e 100 °C; penalidades térmicas continuam.' },
    abilityText: '+35% dano, +20% vel. de ataque, +10% movimento por 10 s. 35 UE, recarga 30 s, +2,5 °C/s.',
    anim: 'Placas abrem, anéis aceleram, circuitos pulsam, ventilação aumenta.',
  },
  {
    id: 'cryon', name: 'CRYON', shape: 'hex', color: 0x4cc4ff, color2: 0xe6f8ff,
    desc: 'Hexagonal azul/ciano, seis câmaras e cristal.',
    ability: { name: 'Zero Térmico', cost: 25, cooldown: 25, cool: 35, radius: 6, slow: 0.35, slowDur: 5 },
    passive: { name: 'Circulação Criogênica', text: '+35% de dissipação e −15% de geração de calor.' },
    abilityText: 'Reduz até 35 °C (respeita limite operacional); onda de 6 m desacelera inimigos em 35% por 5 s. 25 UE, recarga 25 s.',
    anim: 'Bombas aceleram, válvulas abrem, descarga fria e condensação.',
  },
  {
    id: 'voltrix', name: 'VOLTRIX', shape: 'diamond', color: 0x9a4dff, color2: 0xe8deff,
    desc: 'Losangular amarelo, quatro condutores.',
    ability: { name: 'Pulso Relâmpago', cost: 30, cooldown: 22, charges: 3, window: 4, dist: 5, heatPerDash: 4, dmg: 60 },
    passive: { name: 'Motores de Alta Frequência', text: '−25% no custo do dash comum e −20% no intervalo.' },
    abilityText: 'Até 3 dashes de 5 m em 4 s, direção pelo joystick; 30 UE, recarga 22 s, +4 °C por dash; contato causa dano, sem atravessar paredes.',
    anim: 'Condutores expandem e pernas recebem pulsos elétricos.',
  },
  {
    id: 'aegiron', name: 'AEGIRON', shape: 'cube', color: 0x5cff2a, color2: 0xffe04a,
    desc: 'Cúbico verde, placas encaixáveis.',
    ability: { name: 'Fortaleza Mecânica', cost: 35, cooldown: 30, duration: 8, reduction: 0.45, stab: 0.80, barrier: 0.25, slow: 0.35 },
    passive: { name: 'Estrutura Adaptativa', text: '−15% de dano de impacto e +25% de estabilidade.' },
    abilityText: 'Redução de dano 45%, resistência a desequilíbrio +80%, barreira de 25% do HP máx. por 8 s; 35 UE, recarga 30 s, velocidade −35%.',
    anim: 'Placas travam e emissores projetam barreira.',
  },
  {
    id: 'nexoris', name: 'NEXORIS', shape: 'pyramid', color: 0x22f0c8, color2: 0xd8fff4,
    desc: 'Piramidal violeta/branco, centro suspenso.',
    ability: { name: 'Colapso Gravitacional', cost: 40, cooldown: 35, radius: 8, pull: 2.5, heat: 15 },
    passive: { name: 'Massa Variável', text: 'Massa efetiva −15% em salto/dash e +25% na defesa.' },
    abilityText: 'Atrai objetos e inimigos leves em 8 m por 2,5 s, depois repulsão; 40 UE, recarga 35 s, +15 °C. Boss recebe só pressão limitada e dano de estabilidade.',
    anim: 'Estruturas abrem, centro gira, campo distorce partículas.',
  },
];
export const CORE_BY_ID = Object.fromEntries(CORES.map((c) => [c.id, c]));

export const WEAPONS = [
  {
    id: 'lamina', name: 'LÂMINA VÓRTEX', kind: 'melee', color: 0xff2a2a, tag: 'Curto alcance · rápida',
    range: 2.2, interval: 0.15, energy: 1, heat: 1.5, damage: 18, stability: 9, mass: 45,
    // cap. 18: 12 cargas, 9 ticks entre cortes, recarga de 72 ticks (dano/UE/calor por carga: proposta de bancada)
    ammo: 12, reload: 72,
    weakness: 'Alcance curto.',
    // Ataque leve 0–5 antecipação; 6–12 aceleração; 13–16 contato; 17–25 recuperação (guia 04)
    light: { frames: 25, hit: [12, 17], cancel: 18 },
    heavy: { frames: 55, hit: [28, 35], cancel: 44, damageMul: 2.4, energyMul: 2.5, heatMul: 2.5, stabMul: 3 },
    bars: { dano: 7, velocidade: 9, alcance: 3, controle: 7 },
  },
  {
    id: 'fuzil', name: 'FUZIL PULSO', kind: 'rifle', color: 0xffb020, tag: 'Média · versátil',
    range: 20, interval: 0.22, energy: 1.5, heat: 1.2, damage: 24, stability: 7, speed: 140, spread: 0.9, mass: 38,
    ammo: 24, reload: 108,   // 0,22 s nominal (13,2 ticks, acumulado), recarga 1,8 s
    weakness: 'Não domina extremos.',
    bars: { dano: 6, velocidade: 6, alcance: 6, controle: 6 },
  },
  {
    id: 'canhao', name: 'CANHÃO ORBITAL', kind: 'cannon', color: 0xb050ff, tag: 'Longo alcance · lenta',
    range: 45, interval: 0.9, energy: 8, heat: 18, damage: 95, stability: 45, speed: 85, splash: 3.2, spread: 0.35, mass: 70,
    ammo: 4, reload: 168,    // ciclo de 54 ticks: 1–12 alinha, 13–26 carga, 27 emissão, 28–54 recuo e ventilação
    charge: 26 / 60, weakness: 'Exposição, calor e recuperação.',
    bars: { dano: 10, velocidade: 2, alcance: 10, controle: 8 },
  },
];
// Desarmado: sempre disponível no ciclo de troca (desarmado → lâmina → fuzil → canhão, cap. 16.3).
// Valores por golpe são proposta de bancada a validar; cada golpe do combo aplica seus multiplicadores
// (js/mech/unarmed.js). Custo de energia consumido no commit (início da janela de contato).
export const UNARMED = { id: 'punhos', name: 'DESARMADO', kind: 'unarmed', color: 0xff6a1a, tag: 'Corpo a corpo · combo de 6 golpes',
  range: 1.3, damage: 16, stability: 10, energy: 1, heat: 0.4, mass: 0, interval: 0 };
export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

// Orçamento comum: 6 pontos e até 3 módulos; cada módulo custa 2 ou 3 pontos. Sem empilhamento do mesmo módulo.
export const MODULE_BUDGET = { points: 6, max: 3 };
export const MODULES = [
  { id: 'criorradiador', name: 'Criorradiador', cost: 2, fx: { dissipation: 0.25, mass: 60 }, text: '+25% dissipação, massa adicional; aletas abrem conforme calor.' },
  { id: 'turbina', name: 'Turbina térmica', cost: 2, fx: { activeDissipation: 0.40, activeDrain: 3 }, text: '+40% dissipação ativa, consome 3 UE/s quando ligada.' },
  { id: 'capacitor', name: 'Capacitor auxiliar', cost: 2, fx: { energyCap: 20, regenTime: 1.15 }, text: '+20 UE de capacidade, recarga mais demorada em termos absolutos.' },
  { id: 'supercap', name: 'Supercapacitor', cost: 2, fx: { dashCost: -0.15, heatGen: 0.10 }, text: '−15% custo de pico do dash, +10% calor.' },
  { id: 'pistoes', name: 'Pistões reforçados', cost: 3, fx: { force: 0.15, hydraulicUse: 0.10 }, text: '+15% força física, +10% consumo hidráulico.' },
  { id: 'giroscopio', name: 'Estabilizador giroscópico', cost: 2, fx: { stability: 0.20, gyroDrain: 1.2 }, text: '+20% resistência a desequilíbrio; consome energia durante correções.' },
  { id: 'blindagem', name: 'Blindagem reativa', cost: 3, fx: { impactReduction: 0.20, mass: 140, accel: -0.10 }, text: 'Reduz impacto inicial em 20%, aumenta massa e reduz aceleração.' },
  { id: 'vetoriais', name: 'Propulsores vetoriais', cost: 3, fx: { airControl: 0.20, airDrain: 4, airHeat: 2 }, text: '+20% controle aéreo, consumo e calor adicionais.' },
  { id: 'coprocessador', name: 'Coprocessador', cost: 2, fx: { lockSpeed: 0.15, cpuDrain: 0.6 }, text: '+15% velocidade de aquisição de alvo, consumo adicional.' },
  { id: 'bomba', name: 'Bomba hidráulica dupla', cost: 2, fx: { pressureRegen: 0.25, pumpHeat: 0.6 }, text: '+25% recuperação de pressão, calor adicional.' },
  { id: 'vedacao', name: 'Vedação ambiental', cost: 2, fx: { waterPenalty: -0.6, passiveDissipation: -0.12 }, text: 'Reduz penalidades de água/poeira, reduz dissipação passiva.' },
  { id: 'manutencao', name: 'Módulo de manutenção', cost: 3, fx: { repairRate: 0.6, repairDrain: 1.5 }, text: 'Restaura lentamente peças fora de combate; não ressuscita componentes destruídos.' },
];
export const MODULE_BY_ID = Object.fromEntries(MODULES.map((m) => [m.id, m]));

export function validateModules(ids) {
  const uniq = [...new Set(ids)].filter((id) => MODULE_BY_ID[id]);
  let pts = 0; const ok = [];
  for (const id of uniq) {
    const c = MODULE_BY_ID[id].cost;
    if (ok.length >= MODULE_BUDGET.max || pts + c > MODULE_BUDGET.points) continue;
    ok.push(id); pts += c;
  }
  return { modules: ok, points: pts, valid: ok.length === ids.length };
}
// Soma efeitos dos módulos (sem empilhar o mesmo módulo)
export function moduleEffects(ids) {
  const fx = {};
  for (const id of new Set(ids)) {
    const m = MODULE_BY_ID[id]; if (!m) continue;
    for (const [k, v] of Object.entries(m.fx)) fx[k] = (fx[k] || 0) + v;
  }
  return fx;
}

export const ATTACK_FRAMES = { light: F(25), heavy: F(55) };
