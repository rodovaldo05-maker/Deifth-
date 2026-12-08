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
  ['maos', 'Entre as mãos'],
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
      P('size', 'Tamanho', 'range', 0.08, { min: 0.005, max: 3, step: 0.005, unit: 'm', group: 'aparencia' }),
      P('sizeEnd', 'Tamanho final', 'range', 0.02, { min: 0, max: 3, step: 0.005, unit: 'm', group: 'aparencia', advanced: true }),
      P('sprite', 'Formato', 'select', 'soft', { options: [['soft', 'Brilho suave'], ['spark', 'Faísca'], ['shard', 'Fragmento'], ['smoke', 'Fumaça'], ['drop', 'Gota / glóbulo'], ['streak', 'Risco vertical (chuva)']], group: 'aparencia' }),
      P('blending', 'Mistura', 'select', 'additive', { options: [['additive', 'Aditiva (brilho)'], ['normal', 'Normal']], group: 'aparencia', advanced: true, hint: 'Fumaça, fragmentos e gotas ficam melhores com mistura Normal' }),

      P('mode', 'Emissão', 'select', 'continuous', { options: [['continuous', 'Contínua'], ['burst', 'Explosão (burst)']], group: 'emissao' }),
      P('rate', 'Partículas por segundo', 'range', 120, { min: 0, max: 2000, step: 1, unit: '/s', group: 'emissao', when: p => p.mode === 'continuous' }),
      P('burstCount', 'Partículas por explosão', 'range', 200, { min: 1, max: 5000, step: 1, group: 'emissao', when: p => p.mode === 'burst' }),
      P('burstInterval', 'Repetir explosão a cada', 'range', 0, { min: 0, max: 10, step: 0.05, unit: 's', group: 'emissao', advanced: true, when: p => p.mode === 'burst', hint: '0 = uma vez no início da camada' }),
      P('lifetime', 'Vida da partícula', 'range', 1.2, { min: 0.05, max: 10, step: 0.05, unit: 's', group: 'emissao', hint: 'Quanto tempo cada partícula vive (não é a duração do efeito)' }),
      P('lifeVar', 'Variação da vida', 'range', 0.3, { min: 0, max: 1, step: 0.01, group: 'emissao', advanced: true }),
      P('maxParticles', 'Máximo simultâneo', 'range', 1500, { min: 10, max: 5000, step: 10, group: 'emissao', advanced: true }),

      P('speed', 'Velocidade', 'range', 2, { min: 0, max: 20, step: 0.05, unit: 'm/s', group: 'movimento' }),
      P('speedVar', 'Variação da velocidade', 'range', 0.4, { min: 0, max: 1, step: 0.01, group: 'movimento', advanced: true }),
      P('direction', 'Direção', 'select', 'up', { options: [['up', 'Para cima'], ['down', 'Para baixo'], ['forward', 'Para frente'], ['radial', 'Radial (para fora)'], ['inward', 'Para dentro (converge)']], group: 'movimento' }),
      P('spread', 'Abertura', 'range', 25, { min: 0, max: 180, step: 1, unit: '°', group: 'movimento', when: p => p.direction !== 'radial' && p.direction !== 'inward' }),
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

  flame: {
    label: 'Chamas',
    icon: 'flame',
    params: [
      P('color', 'Cor do núcleo', 'color', '#fff1b8', { group: 'aparencia' }),
      P('color2', 'Cor do corpo', 'color', '#ff8a1c', { group: 'aparencia' }),
      P('color3', 'Cor da ponta', 'color', '#c4200c', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1.3, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 1, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('mode', 'Disposição', 'select', 'single', { options: [['single', 'Chama única'], ['ring', 'Anel de chamas'], ['cluster', 'Fogueira (grupo)']], group: 'forma' }),
      P('count', 'Quantidade de chamas', 'range', 7, { min: 2, max: 24, step: 1, group: 'forma', when: p => p.mode !== 'single' }),
      P('radius', 'Raio do grupo', 'range', 0.8, { min: 0.05, max: 4, step: 0.05, unit: 'm', group: 'forma', when: p => p.mode !== 'single' }),
      P('size', 'Largura', 'range', 0.5, { min: 0.05, max: 3, step: 0.01, unit: 'm', group: 'forma' }),
      P('height', 'Altura', 'range', 1.2, { min: 0.1, max: 5, step: 0.05, unit: 'm', group: 'forma' }),
      P('speed', 'Velocidade das línguas', 'range', 1.4, { min: 0, max: 5, step: 0.05, group: 'movimento' }),
      P('turbulence', 'Turbulência', 'range', 0.55, { min: 0, max: 1.5, step: 0.01, group: 'movimento' }),
      P('flicker', 'Tremulação', 'range', 0.35, { min: 0, max: 1, step: 0.01, group: 'movimento', advanced: true }),
      P('fadeIn', 'Entrada suave', 'range', 0.3, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
      P('fadeOut', 'Saída suave', 'range', 0.4, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
    ],
  },

  crystals: {
    label: 'Cristais',
    icon: 'snow',
    params: [
      P('color', 'Cor', 'color', '#8fdcff', { group: 'aparencia' }),
      P('color2', 'Cor das arestas', 'color', '#f2fcff', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 0.85, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('mode', 'Disposição', 'select', 'ring', { options: [['ring', 'Anel em volta'], ['cluster', 'Aglomerado'], ['burst', 'Espinhos radiais']], group: 'forma' }),
      P('count', 'Quantidade', 'range', 14, { min: 1, max: 60, step: 1, group: 'forma' }),
      P('radius', 'Raio', 'range', 0.9, { min: 0, max: 4, step: 0.05, unit: 'm', group: 'forma' }),
      P('height', 'Altura máxima', 'range', 1.1, { min: 0.05, max: 4, step: 0.05, unit: 'm', group: 'forma' }),
      P('thickness', 'Espessura', 'range', 0.22, { min: 0.05, max: 0.8, step: 0.01, group: 'forma', advanced: true }),
      P('tilt', 'Inclinação', 'range', 0.45, { min: 0, max: 1.4, step: 0.01, group: 'forma', advanced: true }),
      P('growTime', 'Tempo de crescimento', 'range', 0.6, { min: 0.05, max: 5, step: 0.05, unit: 's', group: 'movimento' }),
      P('stagger', 'Atraso entre cristais', 'range', 0.5, { min: 0, max: 4, step: 0.05, unit: 's', group: 'movimento' }),
      P('ring', 'Geada no chão', 'bool', true, { group: 'forma' }),
      P('fadeOut', 'Derreter no fim', 'range', 0.5, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
    ],
  },

  ribbons: {
    label: 'Fitas',
    icon: 'wind',
    params: [
      P('color', 'Cor', 'color', '#3aa8ff', { group: 'aparencia' }),
      P('color2', 'Cor do brilho', 'color', '#e6fbff', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1.2, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 0.9, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('style', 'Estilo', 'select', 'water', { options: [['water', 'Água (fita cheia)'], ['wind', 'Vento (traço fino)'], ['energy', 'Energia (fita brilhante)']], group: 'aparencia' }),
      P('width', 'Largura', 'range', 0.08, { min: 0.005, max: 0.6, step: 0.005, unit: 'm', group: 'aparencia' }),
      P('count', 'Quantidade de fitas', 'range', 4, { min: 1, max: 16, step: 1, group: 'forma' }),
      P('radius', 'Raio', 'range', 0.75, { min: 0.05, max: 5, step: 0.05, unit: 'm', group: 'forma' }),
      P('height', 'Altura', 'range', 2, { min: 0, max: 6, step: 0.05, unit: 'm', group: 'forma' }),
      P('turns', 'Voltas', 'range', 1.5, { min: 0, max: 6, step: 0.05, group: 'forma' }),
      P('flare', 'Abertura no topo (tornado)', 'range', 0, { min: -0.8, max: 3, step: 0.05, group: 'forma' }),
      P('length', 'Comprimento', 'range', 0.45, { min: 0.05, max: 1, step: 0.01, group: 'forma' }),
      P('speed', 'Velocidade', 'range', 0.8, { min: -4, max: 4, step: 0.05, group: 'movimento' }),
      P('wobble', 'Ondulação', 'range', 0.15, { min: 0, max: 1, step: 0.01, group: 'movimento' }),
      P('fadeIn', 'Entrada suave', 'range', 0.3, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
      P('fadeOut', 'Saída suave', 'range', 0.4, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
    ],
  },

  pool: {
    label: 'Lava',
    icon: 'magma',
    params: [
      P('color', 'Cor quente', 'color', '#ff5a0a', { group: 'aparencia' }),
      P('color2', 'Cor mais quente', 'color', '#ffd36b', { group: 'aparencia' }),
      P('crustColor', 'Cor da crosta', 'color', '#1c120e', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1.4, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('size', 'Raio', 'range', 1.1, { min: 0.1, max: 5, step: 0.05, unit: 'm', group: 'forma' }),
      P('crust', 'Quantidade de crosta', 'range', 0.55, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('cells', 'Tamanho das placas', 'range', 3.2, { min: 0.5, max: 10, step: 0.1, group: 'aparencia', advanced: true }),
      P('speed', 'Velocidade do fluxo', 'range', 0.35, { min: 0, max: 3, step: 0.01, group: 'movimento' }),
      P('bubbles', 'Borbulhar', 'range', 0.5, { min: 0, max: 1, step: 0.01, group: 'movimento' }),
      P('height', 'Volume (relevo)', 'range', 0.12, { min: 0, max: 0.6, step: 0.01, unit: 'm', group: 'forma' }),
      P('fadeIn', 'Espalhar no início', 'range', 0.5, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
      P('fadeOut', 'Esfriar no fim', 'range', 0.6, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
    ],
  },

  shockwave: {
    label: 'Onda de choque',
    icon: 'impact',
    params: [
      P('color', 'Cor', 'color', '#ffb347', { group: 'aparencia' }),
      P('color2', 'Cor do clarão', 'color', '#fff6e0', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1.5, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 1, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('size', 'Raio final', 'range', 2.2, { min: 0.1, max: 10, step: 0.05, unit: 'm', group: 'forma' }),
      P('thickness', 'Espessura do anel', 'range', 0.12, { min: 0.01, max: 0.6, step: 0.01, group: 'forma' }),
      P('rings', 'Anéis', 'range', 2, { min: 1, max: 5, step: 1, group: 'forma' }),
      P('orientation', 'Orientação', 'select', 'ground', { options: [['ground', 'No chão'], ['vertical', 'De frente']], group: 'forma' }),
      P('dome', 'Cúpula de energia', 'bool', true, { group: 'forma' }),
      P('flash', 'Clarão central', 'bool', true, { group: 'forma' }),
      P('expandTime', 'Tempo de expansão', 'range', 0.6, { min: 0.05, max: 5, step: 0.05, unit: 's', group: 'movimento' }),
      P('interval', 'Repetir a cada', 'range', 0, { min: 0, max: 10, step: 0.05, unit: 's', group: 'movimento', hint: '0 = uma vez no início da camada' }),
    ],
  },

  orb: {
    label: 'Orbe de energia',
    icon: 'energy',
    params: [
      P('color', 'Cor', 'color', '#7a5cff', { group: 'aparencia' }),
      P('color2', 'Cor do núcleo', 'color', '#f4f0ff', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1.4, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 1, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('size', 'Raio do núcleo', 'range', 0.22, { min: 0.02, max: 2, step: 0.01, unit: 'm', group: 'forma' }),
      P('halo', 'Tamanho do halo', 'range', 3, { min: 0, max: 10, step: 0.1, group: 'forma' }),
      P('rings', 'Anéis orbitando', 'range', 3, { min: 0, max: 6, step: 1, group: 'forma' }),
      P('ringSize', 'Raio dos anéis', 'range', 1.8, { min: 1, max: 6, step: 0.05, group: 'forma', when: p => p.rings > 0 }),
      P('pulse', 'Pulsação', 'range', 0.25, { min: 0, max: 1, step: 0.01, group: 'movimento' }),
      P('pulseRate', 'Ritmo da pulsação', 'range', 1.6, { min: 0.1, max: 8, step: 0.1, unit: 'Hz', group: 'movimento' }),
      P('speed', 'Velocidade dos anéis', 'range', 1.2, { min: 0, max: 6, step: 0.05, group: 'movimento' }),
      P('turbulence', 'Plasma na superfície', 'range', 0.6, { min: 0, max: 1.5, step: 0.01, group: 'movimento', advanced: true }),
      P('fadeIn', 'Entrada suave', 'range', 0.3, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
      P('fadeOut', 'Saída suave', 'range', 0.3, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
    ],
  },
  trail: {
    label: 'Rastro',
    icon: 'trail',
    defaultAnchor: 'maoD',
    hint: 'Segue o ponto de ligação. Prenda a uma mão ou pé e escolha uma animação do manequim.',
    params: [
      P('color', 'Cor da ponta', 'color', '#9ff4ff', { group: 'aparencia' }),
      P('color2', 'Cor da cauda', 'color', '#3a5cff', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1.4, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 0.9, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('style', 'Estilo', 'select', 'glow', { options: [['glow', 'Brilho suave'], ['blade', 'Lâmina (núcleo forte)']], group: 'aparencia' }),
      P('width', 'Largura', 'range', 0.16, { min: 0.01, max: 1.5, step: 0.01, unit: 'm', group: 'forma' }),
      P('taper', 'Afinar na cauda', 'range', 0.8, { min: 0, max: 1, step: 0.01, group: 'forma' }),
      P('length', 'Comprimento (tempo)', 'range', 0.35, { min: 0.05, max: 2, step: 0.01, unit: 's', group: 'forma', hint: 'Quanto tempo de movimento o rastro guarda' }),
      P('fadeIn', 'Entrada suave', 'range', 0.1, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
      P('fadeOut', 'Saída suave', 'range', 0.2, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
    ],
  },
  beam: {
    label: 'Rajada',
    icon: 'beam',
    defaultAnchor: 'maos',
    params: [
      P('color', 'Cor externa', 'color', '#2f8bff', { group: 'aparencia' }),
      P('color2', 'Cor do núcleo', 'color', '#e8fbff', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1.3, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 0.9, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('width', 'Raio do feixe', 'range', 0.16, { min: 0.02, max: 1.5, step: 0.01, unit: 'm', group: 'forma' }),
      P('length', 'Alcance', 'range', 8, { min: 0.5, max: 30, step: 0.1, unit: 'm', group: 'forma' }),
      P('direction', 'Direção', 'select', 'forward', { options: [['forward', 'Para frente'], ['up', 'Para cima'], ['down', 'Para baixo']], group: 'forma' }),
      P('flare', 'Clarão na origem', 'range', 1.6, { min: 0, max: 5, step: 0.05, group: 'forma' }),
      P('tip', 'Clarão na ponta', 'range', 1, { min: 0, max: 5, step: 0.05, group: 'forma' }),
      P('speed', 'Fluxo de energia', 'range', 6, { min: 0, max: 30, step: 0.1, unit: 'm/s', group: 'movimento' }),
      P('pulse', 'Pulsação da largura', 'range', 0.25, { min: 0, max: 1, step: 0.01, group: 'movimento' }),
      P('wobble', 'Instabilidade', 'range', 0.3, { min: 0, max: 1, step: 0.01, group: 'movimento' }),
      P('growTime', 'Tempo para estender', 'range', 0.25, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo' }),
      P('fadeOut', 'Saída suave', 'range', 0.3, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo', advanced: true }),
    ],
  },
  slash: {
    label: 'Corte',
    icon: 'slash',
    defaultAnchor: 'peito',
    params: [
      P('color', 'Cor do corte', 'color', '#7fd8ff', { group: 'aparencia' }),
      P('color2', 'Cor da borda', 'color', '#ffffff', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1.5, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 1, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('radius', 'Raio do arco', 'range', 1.3, { min: 0.2, max: 6, step: 0.05, unit: 'm', group: 'forma' }),
      P('thickness', 'Espessura', 'range', 0.28, { min: 0.02, max: 1.5, step: 0.01, unit: 'm', group: 'forma' }),
      P('arc', 'Abertura do arco', 'range', 170, { min: 20, max: 360, step: 1, unit: '°', group: 'forma' }),
      P('trail', 'Comprimento da cauda', 'range', 0.7, { min: 0.05, max: 1, step: 0.01, group: 'forma', hint: 'Fração do arco ocupada pelo rastro' }),
      P('orientation', 'Plano do corte', 'select', 'diagonal', { options: [['horizontal', 'Horizontal'], ['diagonal', 'Diagonal'], ['vertical', 'Vertical']], group: 'forma' }),
      P('rotation', 'Rotação do arco', 'range', 0, { min: -180, max: 180, step: 1, unit: '°', group: 'forma', advanced: true, hint: '0 = centro do arco à frente do personagem' }),
      P('reverse', 'Sentido inverso', 'bool', false, { group: 'movimento' }),
      P('sweepTime', 'Duração do golpe', 'range', 0.18, { min: 0.03, max: 2, step: 0.01, unit: 's', group: 'tempo' }),
      P('fade', 'Desaparecer em', 'range', 0.3, { min: 0.03, max: 2, step: 0.01, unit: 's', group: 'tempo' }),
      P('interval', 'Repetir a cada', 'range', 0, { min: 0, max: 10, step: 0.05, unit: 's', group: 'tempo', hint: '0 = um corte no início da camada' }),
    ],
  },
  shield: {
    label: 'Escudo',
    icon: 'shield',
    defaultAnchor: 'cintura',
    params: [
      P('color', 'Cor do escudo', 'color', '#3fb8ff', { group: 'aparencia' }),
      P('color2', 'Cor dos impactos', 'color', '#e6fbff', { group: 'aparencia' }),
      P('intensity', 'Intensidade', 'range', 1.1, { min: 0, max: 4, step: 0.05, group: 'aparencia' }),
      P('opacity', 'Opacidade', 'range', 0.8, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('shape', 'Formato', 'select', 'sphere', { options: [['sphere', 'Esfera'], ['dome', 'Cúpula']], group: 'forma' }),
      P('radius', 'Raio', 'range', 1.3, { min: 0.2, max: 6, step: 0.05, unit: 'm', group: 'forma' }),
      P('cells', 'Hexágonos', 'range', 9, { min: 2, max: 30, step: 0.5, group: 'forma' }),
      P('fresnel', 'Borda brilhante', 'range', 0.7, { min: 0, max: 1, step: 0.01, group: 'aparencia' }),
      P('shimmer', 'Cintilação', 'range', 0.4, { min: 0, max: 1, step: 0.01, group: 'movimento' }),
      P('hits', 'Impactos simultâneos', 'range', 2, { min: 0, max: 4, step: 1, group: 'movimento' }),
      P('hitInterval', 'Intervalo dos impactos', 'range', 1.1, { min: 0.2, max: 5, step: 0.05, unit: 's', group: 'movimento', when: p => p.hits > 0 }),
      P('growTime', 'Tempo para formar', 'range', 0.35, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo' }),
      P('fadeOut', 'Dissolver no fim', 'range', 0.5, { min: 0, max: 3, step: 0.05, unit: 's', group: 'tempo' }),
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
