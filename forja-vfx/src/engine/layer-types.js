// Definição dos tipos de camada: parâmetros, limites, rótulos e valores padrão.
// Fonte única usada pelo motor (simulação/renderização), pela validação de
// arquivos e pelo painel de propriedades. Módulo puro (sem Three.js/DOM).

export const ANCHORS = [
  ['mundo', 'Mundo (origem)'],
  ['cabeca', 'Cabeça'],
  ['olhos', 'Olhos'],
  ['boca', 'Boca'],
  ['peito', 'Peito'],
  ['costas', 'Costas'],
  ['cintura', 'Cintura'],
  ['maoE', 'Mão esquerda'],
  ['maoD', 'Mão direita'],
  ['peE', 'Pé esquerdo'],
  ['peD', 'Pé direito'],
];
export const ANCHOR_IDS = ANCHORS.map(a => a[0]);

// Campos de parâmetro:
//  type: range | color | select | bool
//  group: aparencia | emissao | movimento | forma | tempo
//  advanced: aparece na seção recolhida "Avançado"
//  when(params): só mostra o controle quando for aplicável
const P = (key, label, type, def, extra = {}) => ({ key, label, type, default: def, ...extra });

export const LAYER_TYPES = {
  particles: {
    label: 'Partículas',
    icon: 'particles',
    params: [
      P('color', 'Cor inicial', 'color', '#7fe8ff', { group: 'aparencia' }),
      P('color2', 'Cor final', 'color', '#5a4cff', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 1, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('size', 'Tamanho', 'range', 0.08, { min: 0.005, max: 1, step: 0.005, unit: 'm', group: 'aparencia' }),
      P('sizeEnd', 'Tamanho final', 'range', 0.02, { min: 0, max: 1, step: 0.005, unit: 'm', group: 'aparencia', advanced: true }),
      P('blending', 'Mistura', 'select', 'additive', { options: [['additive', 'Aditiva (brilho)'], ['normal', 'Normal']], group: 'aparencia', advanced: true }),

      P('mode', 'Emissão', 'select', 'continuous', { options: [['continuous', 'Contínua'], ['burst', 'Explosão (burst)']], group: 'emissao' }),
      P('rate', 'Partículas por segundo', 'range', 120, { min: 0, max: 2000, step: 1, unit: '/s', group: 'emissao', when: p => p.mode === 'continuous' }),
      P('burstCount', 'Partículas por explosão', 'range', 200, { min: 1, max: 5000, step: 1, group: 'emissao', when: p => p.mode === 'burst' }),
      P('burstInterval', 'Repetir explosão a cada', 'range', 0, { min: 0, max: 10, step: 0.05, unit: 's', group: 'emissao', advanced: true, when: p => p.mode === 'burst', hint: '0 = uma vez no início da camada' }),
      P('lifetime', 'Vida da partícula', 'range', 1.2, { min: 0.05, max: 10, step: 0.05, unit: 's', group: 'emissao', hint: 'Quanto tempo cada partícula vive (não é a duração do efeito)' }),
      P('lifeVar', 'Variação da vida', 'range', 0.3, { min: 0, max: 1, step: 0.01, group: 'emissao', advanced: true }),
      P('maxParticles', 'Máximo simultâneo', 'range', 1500, { min: 10, max: 5000, step: 10, group: 'emissao', advanced: true }),

      P('speed', 'Velocidade', 'range', 2, { min: 0, max: 20, step: 0.05, unit: 'm/s', group: 'movimento' }),
      P('speedVar', 'Variação da velocidade', 'range', 0.4, { min: 0, max: 1, step: 0.01, group: 'movimento', advanced: true }),
      P('direction', 'Direção', 'select', 'up', { options: [['up', 'Para cima'], ['down', 'Para baixo'], ['forward', 'Para frente'], ['radial', 'Radial (para fora)']], group: 'movimento' }),
      P('spread', 'Abertura', 'range', 25, { min: 0, max: 180, step: 1, unit: '°', group: 'movimento', when: p => p.direction !== 'radial' }),
      P('gravity', 'Gravidade', 'range', 1.5, { min: -15, max: 25, step: 0.1, unit: 'm/s²', group: 'movimento', hint: 'Negativo faz as partículas subirem' }),
      P('drag', 'Arrasto do ar', 'range', 0.4, { min: 0, max: 10, step: 0.05, group: 'movimento', advanced: true }),
      P('swirl', 'Giro em torno do eixo', 'range', 0, { min: -10, max: 10, step: 0.1, group: 'movimento', advanced: true }),

      P('shape', 'Forma do emissor', 'select', 'point', { options: [['point', 'Ponto'], ['sphere', 'Esfera'], ['cone', 'Cone (disco)'], ['box', 'Caixa']], group: 'forma' }),
      P('shapeSize', 'Raio do emissor', 'range', 0.2, { min: 0, max: 3, step: 0.01, unit: 'm', group: 'forma', when: p => p.shape !== 'point' }),
    ],
  },

  aura: {
    label: 'Aura',
    icon: 'aura',
    params: [
      P('color', 'Cor', 'color', '#3f9dff', { group: 'aparencia' }),
      P('color2', 'Cor do núcleo', 'color', '#d9f3ff', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 0.85, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('size', 'Raio', 'range', 0.7, { min: 0.1, max: 4, step: 0.01, unit: 'm', group: 'forma' }),
      P('height', 'Altura', 'range', 2.1, { min: 0.2, max: 6, step: 0.05, unit: 'm', group: 'forma' }),
      P('shells', 'Cascas', 'range', 2, { min: 1, max: 3, step: 1, group: 'forma', advanced: true }),
      P('speed', 'Velocidade do fluxo', 'range', 1.2, { min: 0, max: 6, step: 0.05, group: 'movimento' }),
      P('tongues', 'Recorte das chamas', 'range', 0.55, { min: 0, max: 1, step: 0.01, group: 'movimento' }),
      P('turbulence', 'Escala do ruído', 'range', 2.6, { min: 0.5, max: 8, step: 0.1, group: 'movimento', advanced: true }),
      P('pulse', 'Pulsação', 'range', 0.15, { min: 0, max: 1, step: 0.01, group: 'movimento' }),
      P('ring', 'Anel no chão', 'bool', true, { group: 'forma' }),
      P('ringSize', 'Raio do anel', 'range', 1.25, { min: 0.2, max: 5, step: 0.05, unit: 'm', group: 'forma', when: p => p.ring }),
      P('fadeIn', 'Entrada suave', 'range', 0.3, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
      P('fadeOut', 'Saída suave', 'range', 0.4, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
    ],
  },

  lightning: {
    label: 'Raios',
    icon: 'bolt',
    params: [
      P('color', 'Cor', 'color', '#4aa8ff', { group: 'aparencia' }),
      P('coreColor', 'Cor do núcleo', 'color', '#eef8ff', { group: 'aparencia', advanced: true }),
      P('intensity', 'Intensidade', 'range', 1.3, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 1, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('width', 'Espessura', 'range', 0.03, { min: 0.004, max: 0.2, step: 0.002, unit: 'm', group: 'aparencia' }),
      P('glow', 'Largura do brilho', 'range', 5, { min: 1, max: 14, step: 0.5, group: 'aparencia', advanced: true }),
      P('mode', 'Disposição', 'select', 'around', { options: [['around', 'Ao redor (do chão para cima)'], ['radial', 'Radial (a partir do ponto)']], group: 'forma' }),
      P('size', 'Raio', 'range', 1.1, { min: 0.1, max: 5, step: 0.05, unit: 'm', group: 'forma' }),
      P('height', 'Altura', 'range', 2.3, { min: 0.2, max: 6, step: 0.05, unit: 'm', group: 'forma', when: p => p.mode === 'around' }),
      P('bolts', 'Quantidade de arcos', 'range', 6, { min: 1, max: 24, step: 1, group: 'forma' }),
      P('branches', 'Ramificações', 'range', 3, { min: 0, max: 10, step: 1, group: 'forma' }),
      P('jagged', 'Irregularidade', 'range', 0.38, { min: 0, max: 1, step: 0.01, group: 'forma' }),
      P('detail', 'Subdivisões', 'range', 5, { min: 2, max: 7, step: 1, group: 'forma', advanced: true }),
      P('flicker', 'Velocidade (trocas/s)', 'range', 10, { min: 0.5, max: 40, step: 0.5, unit: 'Hz', group: 'movimento' }),
      P('ring', 'Anel no chão', 'bool', true, { group: 'forma' }),
      P('ringSize', 'Raio do anel', 'range', 1.25, { min: 0.2, max: 5, step: 0.05, unit: 'm', group: 'forma', when: p => p.ring }),
      P('fadeIn', 'Entrada suave', 'range', 0.1, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
      P('fadeOut', 'Saída suave', 'range', 0.3, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
    ],
  },
};

export const GROUP_LABELS = {
  aparencia: 'Aparência',
  emissao: 'Emissão',
  movimento: 'Movimento',
  forma: 'Forma',
  tempo: 'Tempo',
};

export function defaultParams(type) {
  const def = LAYER_TYPES[type];
  if (!def) throw new Error(`Tipo de camada desconhecido: ${type}`);
  const out = {};
  for (const p of def.params) out[p.key] = p.default;
  return out;
}

export function paramSpec(type, key) {
  return LAYER_TYPES[type]?.params.find(p => p.key === key) || null;
}

// Corrige um valor de parâmetro para o intervalo/opções válidos.
export function sanitizeParam(spec, value) {
  switch (spec.type) {
    case 'range': {
      let v = Number(value);
      if (!Number.isFinite(v)) v = spec.default;
      v = Math.min(spec.max, Math.max(spec.min, v));
      if (spec.step >= 1) v = Math.round(v);
      return v;
    }
    case 'color':
      return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : spec.default;
    case 'select':
      return spec.options.some(o => o[0] === value) ? value : spec.default;
    case 'bool':
      return typeof value === 'boolean' ? value : spec.default;
    default:
      return spec.default;
  }
}
