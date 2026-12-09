// Biblioteca inicial. Cada preset gera um projeto novo (cópia editável).
// Um item com available: false aparece desabilitado até ser implementado
// — nenhum item finge funcionar.

import { createProject, createLayer } from '../../src/io/project.js';

export const CATEGORIES = [
  ['todos', 'Todos'],
  ['basico', 'Básico'],
  ['energia', 'Energia'],
  ['elemental', 'Elemental'],
  ['combate', 'Combate'],
];

function project(name, layers, extra = {}) {
  const p = { ...createProject(name), ...extra };
  p.layers = [];
  for (const [type, opts] of layers) p.layers.push(createLayer(type, { end: p.duration, ...opts }, p.layers));
  return p;
}

export const PRESETS = [
  {
    id: 'particulas', name: 'Partículas', icon: 'particles', category: 'basico', available: true,
    description: 'Fonte de faíscas com poeira luminosa flutuando.',
    build: () => project('Partículas', [
      ['particles', { id: 'fonte', name: 'Fonte de faíscas', params: {
        color: '#9ff4ff', color2: '#3b6bff', intensity: 1.6, size: 0.07, sizeEnd: 0.015,
        rate: 260, lifetime: 1.3, lifeVar: 0.35, speed: 3.6, speedVar: 0.3, spread: 20, gravity: 6, drag: 0.25,
        shape: 'cone', shapeSize: 0.05, direction: 'up', maxParticles: 1200,
      }, anchor: 'maoD' }],
      ['particles', { id: 'poeira', name: 'Poeira luminosa', params: {
        color: '#c8a0ff', color2: '#3fd2ff', intensity: 1.1, size: 0.05, sizeEnd: 0.05,
        rate: 45, lifetime: 3.2, lifeVar: 0.4, speed: 0.35, speedVar: 0.6, gravity: -0.15, drag: 0.6,
        shape: 'sphere', shapeSize: 1.6, direction: 'radial', swirl: 0.35, maxParticles: 400,
      }, offset: [0, 1.1, 0] }],
    ]),
  },
  {
    id: 'aura', name: 'Aura', icon: 'aura', category: 'energia', available: true,
    description: 'Camadas de energia dourada envolvendo o corpo, com brasas subindo.',
    build: () => project('Aura dourada', [
      ['aura', { id: 'aura', name: 'Aura', params: {
        color: '#ffb12e', color2: '#fff3c4', intensity: 1.1, opacity: 0.72, size: 0.62, height: 2.25,
        speed: 1.3, tongues: 0.6, pulse: 0.2, ring: true, ringSize: 1.05, shells: 2,
      } }],
      ['particles', { id: 'brasas', name: 'Brasas subindo', params: {
        color: '#fff0b0', color2: '#ff7a18', intensity: 1.8, size: 0.045, sizeEnd: 0.01,
        rate: 90, lifetime: 1.6, lifeVar: 0.4, speed: 0.6, speedVar: 0.5, spread: 30, gravity: -2.2, drag: 0.5,
        shape: 'cone', shapeSize: 0.55, direction: 'up', swirl: 1.2, maxParticles: 600,
      }, offset: [0, 0.1, 0] }],
    ]),
  },
  {
    id: 'raios', name: 'Raios', icon: 'bolt', category: 'energia', available: true,
    description: 'Arcos elétricos ramificados subindo do chão, anel de energia e faíscas.',
    build: () => project('Raios', [
      ['aura', { id: 'campo', name: 'Campo elétrico', params: {
        color: '#2f7dff', color2: '#bfe6ff', intensity: 0.9, opacity: 0.28, size: 0.72, height: 2.3,
        speed: 2.2, tongues: 0.8, pulse: 0.35, ring: false, shells: 1,
      } }],
      ['lightning', { id: 'arcos', name: 'Arcos', params: {
        color: '#3d8bff', coreColor: '#f0f8ff', intensity: 1.6, width: 0.026, glow: 5,
        mode: 'around', size: 1.15, height: 2.5, bolts: 9, branches: 3, jagged: 0.42, flicker: 9,
        ring: true, ringSize: 1.3,
      } }],
      ['particles', { id: 'faiscas', name: 'Faíscas', params: {
        color: '#e6f6ff', color2: '#2a6bff', intensity: 2, size: 0.035, sizeEnd: 0.005,
        rate: 140, lifetime: 0.45, lifeVar: 0.5, speed: 3.2, speedVar: 0.6, gravity: 5, drag: 1.2,
        shape: 'sphere', shapeSize: 1.2, direction: 'radial', maxParticles: 500,
      }, offset: [0, 0.9, 0] }],
    ]),
  },
  {
    id: 'fogo', name: 'Fogo', icon: 'flame', category: 'elemental', available: true,
    description: 'Anel de chamas com línguas ascendentes, chama na mão, brasas e fumaça.',
    build: () => project('Fogo', [
      ['flame', { id: 'anel', name: 'Anel de chamas', params: {
        mode: 'ring', count: 9, radius: 0.85, size: 0.7, height: 1.3, speed: 1.5, turbulence: 0.6, intensity: 1.3,
      } }],
      ['flame', { id: 'mao', name: 'Chama na mão', anchor: 'maoD', offset: [0, 0.02, 0], params: {
        mode: 'single', size: 0.22, height: 0.5, speed: 2, turbulence: 0.5, intensity: 1.5,
      } }],
      ['particles', { id: 'brasas', name: 'Brasas', params: {
        sprite: 'spark', color: '#fff0a8', color2: '#ff4a0a', intensity: 1.8, size: 0.05, sizeEnd: 0.01,
        rate: 70, lifetime: 1.8, lifeVar: 0.4, speed: 1.2, speedVar: 0.6, spread: 25, gravity: -1.6, drag: 0.5, swirl: 0.8,
        shape: 'cone', shapeSize: 0.9, direction: 'up', maxParticles: 600,
      }, offset: [0, 0.3, 0] }],
      ['particles', { id: 'fumaca', name: 'Fumaça', params: {
        sprite: 'smoke', blending: 'normal', color: '#3a3330', color2: '#15120f', intensity: 1, opacity: 0.45, size: 0.55, sizeEnd: 1.3,
        rate: 14, lifetime: 2.6, lifeVar: 0.3, speed: 0.7, speedVar: 0.4, spread: 20, gravity: -0.4, drag: 0.4,
        shape: 'cone', shapeSize: 0.7, direction: 'up', maxParticles: 120,
      }, offset: [0, 1.2, 0] }],
    ]),
  },
  {
    id: 'gelo', name: 'Gelo', icon: 'snow', category: 'elemental', available: true,
    description: 'Cristais brotando do chão, fragmentos estilhaçados e névoa fria.',
    build: () => project('Gelo', [
      ['crystals', { id: 'cristais', name: 'Cristais', params: {
        mode: 'ring', count: 16, radius: 0.95, height: 1.25, growTime: 0.5, stagger: 0.6, tilt: 0.45,
        color: '#7fd0ff', color2: '#f0fbff', intensity: 1.1, opacity: 0.85, ring: true,
      } }],
      ['particles', { id: 'fragmentos', name: 'Fragmentos', params: {
        sprite: 'shard', blending: 'normal', color: '#e8f8ff', color2: '#7cc4ff', intensity: 1.3, size: 0.07, sizeEnd: 0.03,
        mode: 'burst', burstCount: 60, burstInterval: 0.9, lifetime: 1.1, lifeVar: 0.3, speed: 3.2, speedVar: 0.5,
        spread: 55, gravity: 9, drag: 0.3, shape: 'cone', shapeSize: 0.9, direction: 'up', maxParticles: 400,
      } }],
      ['particles', { id: 'nevoa', name: 'Névoa fria', params: {
        sprite: 'smoke', blending: 'normal', color: '#d8f2ff', color2: '#9fd2ff', intensity: 1, opacity: 0.22, size: 0.7, sizeEnd: 1.4,
        rate: 18, lifetime: 3, lifeVar: 0.3, speed: 0.35, speedVar: 0.5, direction: 'radial', gravity: 0.05, drag: 0.6,
        shape: 'cone', shapeSize: 1.2, maxParticles: 120,
      }, offset: [0, 0.15, 0] }],
    ]),
  },
  {
    id: 'agua', name: 'Água', icon: 'drop', category: 'elemental', available: true,
    description: 'Fitas de água em espiral, ondas no chão e gotas caindo.',
    build: () => project('Água', [
      ['ribbons', { id: 'fitas', name: 'Fitas de água', params: {
        style: 'water', color: '#1f8fff', color2: '#e8fbff', intensity: 1.1, opacity: 0.85, width: 0.09,
        count: 4, radius: 0.72, height: 2.2, turns: 1.6, flare: 0.15, length: 0.5, speed: 0.7, wobble: 0.2,
      } }],
      ['shockwave', { id: 'ondas', name: 'Ondas no chão', params: {
        color: '#2a9dff', color2: '#e6fbff', intensity: 1, opacity: 0.8, size: 1.8, thickness: 0.05, rings: 3,
        dome: false, flash: false, expandTime: 1.4, interval: 0.9,
      } }],
      ['particles', { id: 'gotas', name: 'Gotas', params: {
        sprite: 'drop', blending: 'normal', color: '#bfeaff', color2: '#2a7fe0', intensity: 1.2, size: 0.05, sizeEnd: 0.035,
        rate: 55, lifetime: 1.1, lifeVar: 0.3, speed: 2.2, speedVar: 0.4, direction: 'radial', gravity: 9.8, drag: 0.1,
        shape: 'sphere', shapeSize: 0.75, maxParticles: 300,
      }, offset: [0, 1.4, 0] }],
    ]),
  },
  {
    id: 'magma', name: 'Magma', icon: 'magma', category: 'elemental', available: true,
    description: 'Líquido mineral laranja e viscoso, crostas escuras e respingos — sem chamas.',
    build: () => project('Magma', [
      ['pool', { id: 'poca', name: 'Poça de magma', params: {
        color: '#ff4a06', color2: '#ffb53a', crustColor: '#1f1410', intensity: 1.05, size: 1.15, crust: 0.62, cells: 3.2,
        speed: 0.35, bubbles: 0.55, height: 0.14,
      } }],
      ['particles', { id: 'respingos', name: 'Respingos', params: {
        sprite: 'drop', blending: 'normal', color: '#ff9a2a', color2: '#2a1510', intensity: 1.1, size: 0.075, sizeEnd: 0.05,
        mode: 'burst', burstCount: 10, burstInterval: 0.28, lifetime: 0.9, lifeVar: 0.3, speed: 3.2, speedVar: 0.35,
        spread: 30, gravity: 11, drag: 0.1, shape: 'cone', shapeSize: 0.8, direction: 'up', maxParticles: 200,
      }, offset: [0, 0.1, 0] }],
      ['particles', { id: 'calor', name: 'Brilho de calor', params: {
        sprite: 'soft', color: '#ff7a1a', color2: '#5a1a05', intensity: 0.9, size: 0.06, sizeEnd: 0.02,
        rate: 30, lifetime: 1.4, speed: 0.5, spread: 20, gravity: -0.6, shape: 'cone', shapeSize: 1, maxParticles: 150,
      }, offset: [0, 0.1, 0] }],
    ]),
  },
  {
    id: 'vento', name: 'Vento', icon: 'wind', category: 'elemental', available: true,
    description: 'Fitas curvas girando em volta do corpo e partículas arrastadas pela corrente.',
    build: () => project('Vento', [
      ['ribbons', { id: 'correntes', name: 'Correntes', params: {
        style: 'wind', color: '#bfeee6', color2: '#ffffff', intensity: 1.2, opacity: 0.85, width: 0.025,
        count: 8, radius: 0.85, height: 2.3, turns: 1.2, flare: 0.35, length: 0.35, speed: 1.4, wobble: 0.35,
      } }],
      ['particles', { id: 'poeira', name: 'Partículas no vento', params: {
        sprite: 'soft', color: '#e8fff8', color2: '#7fc9b8', intensity: 0.9, size: 0.035, sizeEnd: 0.02,
        rate: 90, lifetime: 1.6, speed: 1.2, spread: 15, gravity: -0.8, drag: 0.2, swirl: 3.2,
        shape: 'cone', shapeSize: 0.9, direction: 'up', maxParticles: 400,
      } }],
    ]),
  },
  {
    id: 'energia', name: 'Energia', icon: 'energy', category: 'energia', available: true,
    description: 'Núcleo luminoso com halo, anéis orbitando, pulsação e energia sendo absorvida.',
    build: () => project('Energia', [
      ['orb', { id: 'nucleo', name: 'Núcleo', anchor: 'peito', offset: [0, -0.15, 0.55], params: {
        color: '#7a5cff', color2: '#d9cfff', intensity: 0.95, size: 0.17, halo: 2.4, rings: 3, ringSize: 1.9, pulse: 0.3, pulseRate: 1.6, speed: 1.4,
      } }],
      ['particles', { id: 'absorcao', name: 'Absorção', anchor: 'peito', offset: [0, -0.15, 0.55], params: {
        sprite: 'soft', color: '#b9a4ff', color2: '#ffffff', intensity: 1.2, size: 0.035, sizeEnd: 0.015,
        rate: 120, lifetime: 0.7, lifeVar: 0.2, speed: 1.6, speedVar: 0.1, direction: 'inward', gravity: 0, drag: 0,
        shape: 'sphere', shapeSize: 1.1, maxParticles: 300,
      } }],
      ['lightning', { id: 'descargas', name: 'Descargas', anchor: 'peito', offset: [0, -0.15, 0.55], params: {
        color: '#8a6bff', coreColor: '#ffffff', intensity: 1.3, width: 0.012, glow: 5, mode: 'radial', size: 0.55,
        bolts: 4, branches: 1, jagged: 0.45, detail: 4, flicker: 14, ring: false,
      } }],
    ]),
  },
  {
    id: 'impacto', name: 'Impacto', icon: 'impact', category: 'combate', available: true,
    description: 'Anel expansivo com clarão, fragmentos voando, faíscas e poeira se dissipando.',
    build: () => project('Impacto', [
      ['shockwave', { id: 'onda', name: 'Onda de choque', offset: [0, 0, 1.3], params: {
        color: '#ffb347', color2: '#fff6e0', intensity: 1.6, size: 2.2, thickness: 0.14, rings: 2, dome: true, flash: true,
        expandTime: 0.55, interval: 1.5,
      } }],
      ['particles', { id: 'fragmentos', name: 'Fragmentos', offset: [0, 0.05, 1.3], params: {
        sprite: 'shard', blending: 'normal', color: '#8a7a6a', color2: '#3a332c', intensity: 1, size: 0.09, sizeEnd: 0.06,
        mode: 'burst', burstCount: 40, burstInterval: 1.5, lifetime: 1.2, lifeVar: 0.3, speed: 5, speedVar: 0.45,
        spread: 65, gravity: 12, drag: 0.4, shape: 'point', direction: 'up', maxParticles: 200,
      } }],
      ['particles', { id: 'faiscas', name: 'Faíscas', offset: [0, 0.1, 1.3], params: {
        sprite: 'spark', color: '#fff2c0', color2: '#ff6a1a', intensity: 2, size: 0.05, sizeEnd: 0.01,
        mode: 'burst', burstCount: 70, burstInterval: 1.5, lifetime: 0.5, lifeVar: 0.4, speed: 7, speedVar: 0.5,
        spread: 80, gravity: 6, drag: 1.5, shape: 'point', direction: 'up', maxParticles: 300,
      } }],
      ['particles', { id: 'poeira', name: 'Poeira', offset: [0, 0.1, 1.3], params: {
        sprite: 'smoke', blending: 'normal', color: '#a89a88', color2: '#5d554c', intensity: 1, opacity: 0.4, size: 0.4, sizeEnd: 1.1,
        mode: 'burst', burstCount: 18, burstInterval: 1.5, lifetime: 1.3, lifeVar: 0.3, speed: 2.2, speedVar: 0.4,
        spread: 85, gravity: -0.3, drag: 2.5, shape: 'cone', shapeSize: 0.3, direction: 'up', maxParticles: 100,
      } }],
    ], { duration: 3 }),
  },
  {
    id: 'fumaca', name: 'Fumaça', icon: 'smoke', category: 'elemental', available: true,
    description: 'Coluna de fumaça densa subindo e se espalhando.',
    build: () => project('Fumaça', [
      ['particles', { id: 'coluna', name: 'Coluna de fumaça', params: {
        sprite: 'smoke', blending: 'normal', color: '#6a6560', color2: '#2a2826', intensity: 1, opacity: 0.55, size: 0.5, sizeEnd: 1.8,
        rate: 22, lifetime: 3.5, lifeVar: 0.3, speed: 1, speedVar: 0.3, spread: 14, gravity: -0.25, drag: 0.35, swirl: 0.3,
        shape: 'cone', shapeSize: 0.5, direction: 'up', maxParticles: 150,
      } }],
    ]),
  },
  {
    id: 'tornado', name: 'Tornado', icon: 'wind', category: 'elemental', available: true,
    description: 'Funil de vento que se abre no topo, com detritos girando.',
    build: () => project('Tornado', [
      ['ribbons', { id: 'funil', name: 'Funil', params: {
        style: 'wind', color: '#c9d6dc', color2: '#ffffff', intensity: 1.1, opacity: 0.8, width: 0.04,
        count: 12, radius: 0.35, height: 3.2, turns: 3, flare: 2.2, length: 0.4, speed: 2, wobble: 0.3,
      } }],
      ['particles', { id: 'detritos', name: 'Detritos', params: {
        sprite: 'shard', blending: 'normal', color: '#8b7d6b', color2: '#4a4238', intensity: 1, size: 0.06, sizeEnd: 0.05,
        rate: 50, lifetime: 2.2, speed: 1.6, spread: 10, gravity: -0.6, drag: 0.1, swirl: 5,
        shape: 'cone', shapeSize: 0.6, direction: 'up', maxParticles: 300,
      } }],
      ['particles', { id: 'po', name: 'Poeira na base', params: {
        sprite: 'smoke', blending: 'normal', color: '#b0a596', color2: '#6f675d', opacity: 0.35, size: 0.4, sizeEnd: 1,
        rate: 16, lifetime: 1.8, speed: 1.2, direction: 'radial', gravity: 0, drag: 1.2, swirl: 2.5,
        shape: 'cone', shapeSize: 0.5, maxParticles: 80,
      }, offset: [0, 0.1, 0] }],
    ]),
  },
  {
    id: 'nevasca', name: 'Nevasca', icon: 'snow', category: 'elemental', available: true,
    description: 'Clima: flocos de neve caindo com vento lateral.',
    build: () => project('Nevasca', [
      ['particles', { id: 'neve', name: 'Flocos', params: {
        sprite: 'soft', color: '#ffffff', color2: '#cfe8ff', intensity: 1, size: 0.05, sizeEnd: 0.05,
        rate: 260, lifetime: 3.5, lifeVar: 0.2, speed: 1.4, speedVar: 0.3, direction: 'down', spread: 25, gravity: 0.2, drag: 0.1, swirl: 0.4,
        shape: 'box', shapeSize: 3, maxParticles: 1200,
      }, offset: [0, 4.2, 0] }],
    ]),
  },
  {
    id: 'cura', name: 'Cura', icon: 'aura', category: 'energia', available: true,
    description: 'Fitas verdes subindo em espiral, aura suave e partículas de luz.',
    build: () => project('Cura', [
      ['ribbons', { id: 'espiral', name: 'Espiral', params: {
        style: 'energy', color: '#3dff9a', color2: '#f0fff6', intensity: 1.3, opacity: 0.9, width: 0.05,
        count: 3, radius: 0.65, height: 2.3, turns: 1.4, flare: -0.3, length: 0.35, speed: 0.9, wobble: 0.1,
      } }],
      ['aura', { id: 'aura', name: 'Aura', params: {
        color: '#2fe080', color2: '#e8fff0', intensity: 0.7, opacity: 0.35, size: 0.6, height: 2, speed: 0.8, tongues: 0.3, pulse: 0.3,
        ring: true, ringSize: 0.95, shells: 1,
      } }],
      ['particles', { id: 'luzes', name: 'Luzes', params: {
        sprite: 'spark', color: '#c8ffe0', color2: '#2fe080', intensity: 1.4, size: 0.06, sizeEnd: 0.02,
        rate: 40, lifetime: 1.8, speed: 0.6, spread: 15, gravity: -0.8, shape: 'cone', shapeSize: 0.7, maxParticles: 200,
      } }],
    ]),
  },
  // ---- com animação do manequim: tempos alinhados aos golpes do clipe ----
  {
    id: 'rajada', view: 'lado', name: 'Rajada de energia', icon: 'beam', category: 'energia', available: true,
    description: 'Concentra energia entre as mãos e dispara um feixe para a frente (animação: lançar magia).',
    build: () => project('Rajada de energia', [
      ['orb', { id: 'carga', name: 'Carga', anchor: 'maos', start: 0.1, end: 0.82, params: {
        color: '#2f8bff', color2: '#e8fbff', intensity: 1.1, size: 0.12, halo: 3.2, rings: 2, ringSize: 1.8, pulse: 0.4, pulseRate: 5, speed: 3, fadeIn: 0.4, fadeOut: 0.05,
      } }],
      ['particles', { id: 'absorcao', name: 'Absorção', anchor: 'maos', start: 0.05, end: 0.78, params: {
        sprite: 'spark', color: '#bfe8ff', color2: '#2f8bff', intensity: 1.4, size: 0.04, sizeEnd: 0.01,
        rate: 160, lifetime: 0.45, lifeVar: 0.2, speed: 2.4, speedVar: 0.1, direction: 'inward', gravity: 0, drag: 0,
        shape: 'sphere', shapeSize: 1, maxParticles: 200,
      } }],
      ['beam', { id: 'feixe', name: 'Feixe', anchor: 'maos', start: 0.76, end: 1.72, params: {
        color: '#2f8bff', color2: '#e8fbff', intensity: 1, width: 0.13, length: 9, growTime: 0.14, flare: 1.8, tip: 1.2, speed: 9, pulse: 0.3, wobble: 0.35, fadeOut: 0.25,
      } }],
      ['shockwave', { id: 'recuo', name: 'Onda do disparo', anchor: 'maos', offset: [0, 0, 0.25], start: 0.76, end: 1.4, params: {
        color: '#3f9dff', color2: '#ffffff', intensity: 1.3, size: 1.1, thickness: 0.1, rings: 2, orientation: 'vertical', dome: false, flash: true, expandTime: 0.4, interval: 0,
      } }],
    ], { duration: 2, animation: 'lancar' }),
  },
  {
    id: 'corte', name: 'Corte de lâmina', icon: 'slash', category: 'combate', available: true,
    description: 'Arco de luz na diagonal acompanhando o golpe, rastro na mão e faíscas (animação: golpe diagonal).',
    build: () => project('Corte de lâmina', [
      ['slash', { id: 'arco', name: 'Arco do corte', anchor: 'peito', offset: [0, -0.15, 0.1], start: 0.3, end: 1.2, params: {
        color: '#5fc8ff', color2: '#ffffff', intensity: 1.6, radius: 1.15, thickness: 0.32, arc: 150, trail: 0.75,
        orientation: 'diagonal', rotation: 35, reverse: true, sweepTime: 0.16, fade: 0.35, interval: 0,
      } }],
      ['trail', { id: 'rastro', name: 'Rastro da mão', anchor: 'maoD', start: 0.22, end: 0.75, params: {
        color: '#e8fbff', color2: '#2f7dff', intensity: 1.5, opacity: 0.85, style: 'blade', width: 0.09, taper: 0.9, length: 0.16, fadeIn: 0.05, fadeOut: 0.15,
      } }],
      ['particles', { id: 'faiscas', name: 'Faíscas', anchor: 'maoD', start: 0.42, end: 1.2, params: {
        sprite: 'spark', color: '#ffffff', color2: '#4aa8ff', intensity: 2, size: 0.04, sizeEnd: 0.01,
        mode: 'burst', burstCount: 45, burstInterval: 0, lifetime: 0.45, lifeVar: 0.4, speed: 5, speedVar: 0.5,
        direction: 'radial', gravity: 5, drag: 1.5, shape: 'point', maxParticles: 120,
      } }],
    ], { duration: 1.2, animation: 'golpe' }),
  },
  {
    id: 'soco', view: 'lado', name: 'Soco flamejante', icon: 'flame', category: 'combate', available: true,
    description: 'Punho em chamas com rastro de fogo e explosão no impacto (animação: soco).',
    build: () => project('Soco flamejante', [
      ['flame', { id: 'punho', name: 'Punho em chamas', anchor: 'maoD', offset: [0, -0.05, 0], params: {
        color: '#fff1b8', color2: '#ff8a1c', color3: '#c4200c', intensity: 1.2, mode: 'single', size: 0.22, height: 0.45, speed: 2.2, turbulence: 0.7, fadeIn: 0.1, fadeOut: 0.1,
      } }],
      ['trail', { id: 'rastro', name: 'Rastro de fogo', anchor: 'maoD', start: 0.04, end: 0.7, params: {
        color: '#ffd27a', color2: '#ff3a0a', intensity: 1.5, opacity: 0.9, style: 'glow', width: 0.22, taper: 0.85, length: 0.2, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['shockwave', { id: 'impacto', name: 'Impacto', anchor: 'maoD', offset: [0, 0, 0.12], start: 0.2, end: 0.8, params: {
        color: '#ff8a1c', color2: '#fff1c8', intensity: 1.6, size: 0.9, thickness: 0.14, rings: 2, orientation: 'vertical', dome: false, flash: true, expandTime: 0.3, interval: 0,
      } }],
      ['particles', { id: 'brasas', name: 'Brasas', anchor: 'maoD', start: 0.21, end: 1, params: {
        sprite: 'spark', color: '#fff0b0', color2: '#ff4a0a', intensity: 1.9, size: 0.045, sizeEnd: 0.01,
        mode: 'burst', burstCount: 60, burstInterval: 0, lifetime: 0.6, lifeVar: 0.4, speed: 4.5, speedVar: 0.5,
        direction: 'forward', spread: 55, gravity: 4, drag: 1.2, shape: 'point', maxParticles: 150,
      } }],
    ], { duration: 1, animation: 'soco' }),
  },
  {
    id: 'chute', view: 'lado', name: 'Chute de vento', icon: 'wind', category: 'combate', available: true,
    description: 'Rastro de ar no pé, lufada à frente e poeira levantada (animação: chute).',
    build: () => project('Chute de vento', [
      ['trail', { id: 'rastro', name: 'Rastro do pé', anchor: 'peD', start: 0.12, end: 0.9, params: {
        color: '#e8fff8', color2: '#3fc9a8', intensity: 1.3, opacity: 0.85, style: 'glow', width: 0.3, taper: 0.9, length: 0.25, fadeIn: 0.05, fadeOut: 0.25,
      } }],
      ['shockwave', { id: 'lufada', name: 'Lufada', anchor: 'peD', offset: [0, 0, 0.2], start: 0.42, end: 1.1, params: {
        color: '#7fe0c8', color2: '#ffffff', intensity: 1.1, opacity: 0.8, size: 1.2, thickness: 0.06, rings: 3, orientation: 'vertical', dome: false, flash: false, expandTime: 0.45, interval: 0,
      } }],
      ['particles', { id: 'ar', name: 'Correntes de ar', anchor: 'peD', start: 0.4, end: 1.2, params: {
        sprite: 'soft', color: '#e8fff8', color2: '#7fc9b8', intensity: 1, size: 0.035, sizeEnd: 0.015,
        mode: 'burst', burstCount: 70, burstInterval: 0, lifetime: 0.7, lifeVar: 0.3, speed: 4, speedVar: 0.4,
        direction: 'forward', spread: 30, gravity: 0, drag: 2, swirl: 2, shape: 'point', maxParticles: 150,
      } }],
      ['particles', { id: 'poeira', name: 'Poeira', start: 0.3, end: 1.4, params: {
        sprite: 'smoke', blending: 'normal', color: '#b0a596', color2: '#6f675d', opacity: 0.3, size: 0.3, sizeEnd: 0.9,
        mode: 'burst', burstCount: 12, burstInterval: 0, lifetime: 1, speed: 1.4, direction: 'radial', gravity: 0, drag: 2,
        shape: 'cone', shapeSize: 0.3, maxParticles: 40,
      }, offset: [0, 0.1, 0] }],
    ], { duration: 1.4, animation: 'chute' }),
  },
  {
    id: 'giro', name: 'Giro de lâminas', icon: 'trail', category: 'combate', available: true,
    description: 'Rastros nas duas mãos durante o giro, vento em volta e poeira no chão (animação: girar).',
    build: () => project('Giro de lâminas', [
      ['trail', { id: 'maoE', name: 'Rastro mão esquerda', anchor: 'maoE', params: {
        color: '#ffffff', color2: '#9a5cff', intensity: 1.5, opacity: 0.9, style: 'blade', width: 0.12, taper: 0.9, length: 0.3,
      } }],
      ['trail', { id: 'maoD', name: 'Rastro mão direita', anchor: 'maoD', params: {
        color: '#ffffff', color2: '#ff4ad1', intensity: 1.5, opacity: 0.9, style: 'blade', width: 0.12, taper: 0.9, length: 0.3,
      } }],
      ['ribbons', { id: 'vento', name: 'Vento', params: {
        style: 'wind', color: '#d6c8ff', color2: '#ffffff', intensity: 1, opacity: 0.7, width: 0.02,
        count: 6, radius: 1.05, height: 0.6, turns: 0.6, flare: 0.2, length: 0.4, speed: 3, wobble: 0.3,
      }, offset: [0, 0.9, 0] }],
      ['particles', { id: 'poeira', name: 'Poeira', params: {
        sprite: 'smoke', blending: 'normal', color: '#a99f92', color2: '#5d554c', opacity: 0.25, size: 0.3, sizeEnd: 0.8,
        rate: 14, lifetime: 1.2, speed: 1.2, direction: 'radial', gravity: -0.1, drag: 1.5, swirl: 4,
        shape: 'cone', shapeSize: 0.5, maxParticles: 60,
      }, offset: [0, 0.08, 0] }],
    ], { duration: 2, animation: 'girar' }),
  },
  {
    id: 'escudo', name: 'Escudo', icon: 'shield', category: 'energia', available: true,
    description: 'Barreira de hexágonos que se forma, recebe impactos e se dissolve célula a célula.',
    build: () => project('Escudo', [
      ['shield', { id: 'barreira', name: 'Barreira', anchor: 'mundo', offset: [0, 0.95, 0], params: {
        color: '#3fb8ff', color2: '#e6fbff', intensity: 1.1, opacity: 0.8, shape: 'sphere', radius: 1.35, cells: 8,
        fresnel: 0.75, shimmer: 0.45, hits: 2, hitInterval: 1.2, growTime: 0.4, fadeOut: 0.7,
      } }],
      ['shockwave', { id: 'formacao', name: 'Onda de formação', end: 1.2, params: {
        color: '#3fb8ff', color2: '#e6fbff', intensity: 1.2, size: 1.6, thickness: 0.08, rings: 2, dome: false, flash: false, expandTime: 0.5, interval: 0,
      } }],
      ['particles', { id: 'faiscas', name: 'Partículas de luz', params: {
        sprite: 'spark', color: '#bfeaff', color2: '#3fb8ff', intensity: 1.2, size: 0.035, sizeEnd: 0.01,
        rate: 30, lifetime: 1.6, speed: 0.4, spread: 30, gravity: -0.4, shape: 'sphere', shapeSize: 1.3, direction: 'up', maxParticles: 120,
      }, offset: [0, 0.95, 0] }],
    ], { duration: 4, animation: 'parado' }),
  },
  {
    id: 'vortice', name: 'Vórtice gravitacional', icon: 'energy', category: 'energia', available: true,
    description: 'Vórtice violeta suspenso puxando matéria em espiral para o núcleo.',
    build: () => project('Vórtice gravitacional', [
      ['orb', { id: 'nucleo', name: 'Núcleo', offset: [0, 1.9, 1.6], params: {
        color: '#14051f', color2: '#c06bff', intensity: 0.8, size: 0.28, halo: 2.2, rings: 4, ringSize: 1.7, pulse: 0.15, pulseRate: 0.8, speed: 2.4, turbulence: 1.1,
      } }],
      ['ribbons', { id: 'disco', name: 'Disco em espiral', offset: [0, 1.9, 1.6], params: {
        style: 'energy', color: '#8a3dff', color2: '#ffd0ff', intensity: 1.2, opacity: 0.8, width: 0.04,
        count: 5, radius: 0.9, height: 0.05, turns: 1.2, flare: -0.8, length: 0.5, speed: -1.6, wobble: 0.1,
      } }],
      ['particles', { id: 'materia', name: 'Matéria sugada', offset: [0, 1.9, 1.6], params: {
        sprite: 'soft', color: '#e0b8ff', color2: '#6a1aff', intensity: 1.3, size: 0.04, sizeEnd: 0.01,
        rate: 220, lifetime: 0.9, lifeVar: 0.2, speed: 2.4, speedVar: 0.1, direction: 'inward', gravity: 0, drag: 0, swirl: 3,
        shape: 'sphere', shapeSize: 2.2, maxParticles: 400,
      } }],
    ], { duration: 5, animation: 'parado' }),
  },
  {
    id: 'veneno', name: 'Veneno', icon: 'drop', category: 'elemental', available: true,
    description: 'Poça tóxica borbulhante, vapor verde e bolhas estourando.',
    build: () => project('Veneno', [
      ['pool', { id: 'poca', name: 'Poça tóxica', params: {
        color: '#2fbf2a', color2: '#d4ff6a', crustColor: '#0d1a08', intensity: 0.9, size: 1.25, crust: 0.35, cells: 2.4, speed: 0.5, bubbles: 0.85, height: 0.08,
      } }],
      ['particles', { id: 'vapor', name: 'Vapor tóxico', params: {
        sprite: 'smoke', blending: 'normal', color: '#7fd84a', color2: '#2a4a1a', opacity: 0.3, size: 0.4, sizeEnd: 1.3,
        rate: 16, lifetime: 2.6, lifeVar: 0.3, speed: 0.5, spread: 25, gravity: -0.3, drag: 0.5, swirl: 0.6,
        shape: 'cone', shapeSize: 1, direction: 'up', maxParticles: 90,
      }, offset: [0, 0.1, 0] }],
      ['particles', { id: 'bolhas', name: 'Bolhas', params: {
        sprite: 'drop', blending: 'normal', color: '#c8ff7a', color2: '#3a9a1a', intensity: 1.1, size: 0.05, sizeEnd: 0.07,
        rate: 24, lifetime: 0.8, lifeVar: 0.4, speed: 1.4, speedVar: 0.4, spread: 20, gravity: 4, drag: 0.2,
        shape: 'cone', shapeSize: 1, direction: 'up', maxParticles: 60,
      }, offset: [0, 0.08, 0] }],
    ]),
  },
  {
    id: 'chuva', name: 'Chuva', icon: 'drop', category: 'elemental', available: true,
    description: 'Clima: chuva forte caindo, ondulações no chão e névoa baixa (animação: andar).',
    build: () => project('Chuva', [
      ['particles', { id: 'gotas', name: 'Gotas', params: {
        sprite: 'streak', blending: 'additive', color: '#a8c8ec', color2: '#6f8fb8', intensity: 0.9, opacity: 0.75, size: 0.32, sizeEnd: 0.32,
        rate: 500, lifetime: 0.75, lifeVar: 0.1, speed: 6, speedVar: 0.1, direction: 'down', spread: 4, gravity: 2, drag: 0,
        shape: 'box', shapeSize: 3, maxParticles: 800,
      }, offset: [0, 4.6, 0] }],
      ['shockwave', { id: 'ondulacoes', name: 'Ondulações', offset: [0.6, 0.01, 0.4], params: {
        color: '#7fb4ff', color2: '#e6f2ff', intensity: 0.7, opacity: 0.6, size: 0.6, thickness: 0.04, rings: 3, dome: false, flash: false, expandTime: 0.7, interval: 0.5,
      } }],
      ['particles', { id: 'nevoa', name: 'Névoa', params: {
        sprite: 'smoke', blending: 'normal', color: '#b8c8d8', color2: '#7f8fa0', opacity: 0.1, size: 0.5, sizeEnd: 0.9,
        rate: 10, lifetime: 3, speed: 0.3, direction: 'radial', gravity: 0, drag: 0.4, shape: 'cone', shapeSize: 2, maxParticles: 60,
      }, offset: [0, 0.55, 0] }],
    ], { duration: 4, animation: 'andar' }),
  },
  {
    id: 'despertar', name: 'Despertar de poder', icon: 'aura', category: 'energia', available: true,
    description: 'Aura explodindo, raios ao redor e onda no chão enquanto o corpo se enrijece (animação: despertar).',
    build: () => project('Despertar de poder', [
      ['aura', { id: 'aura', name: 'Aura', start: 0.35, params: {
        color: '#ffb81e', color2: '#fff3c0', intensity: 0.75, opacity: 0.6, size: 0.7, height: 2.5, speed: 2.4, tongues: 0.8, pulse: 0.4,
        ring: true, ringSize: 1.2, shells: 2, fadeIn: 0.15, fadeOut: 0.3,
      } }],
      ['lightning', { id: 'raios', name: 'Raios', start: 0.4, params: {
        color: '#ffd84a', coreColor: '#ffffff', intensity: 1.3, width: 0.02, mode: 'around', size: 1, height: 2.4,
        bolts: 5, branches: 2, jagged: 0.42, flicker: 14, ring: false,
      } }],
      ['shockwave', { id: 'onda', name: 'Onda no chão', start: 0.45, end: 1.6, params: {
        color: '#ffb12e', color2: '#fff6d0', intensity: 1, size: 2.6, thickness: 0.12, rings: 2, dome: false, flash: true, expandTime: 0.6, interval: 0,
      } }],
      ['particles', { id: 'pedras', name: 'Pedras subindo', start: 0.4, params: {
        sprite: 'shard', blending: 'normal', color: '#8b7d6b', color2: '#4a4238', intensity: 1, size: 0.07, sizeEnd: 0.05,
        rate: 30, lifetime: 1.4, speed: 1.4, spread: 12, gravity: -0.8, drag: 0.1, swirl: 3,
        shape: 'cone', shapeSize: 0.9, direction: 'up', maxParticles: 80,
      } }],
    ], { duration: 2, animation: 'erguer' }),
  },
  // ---- com as animações novas (tempos alinhados aos instantes de golpe de cada clipe) ----
  {
    id: 'combo', view: 'lado', name: 'Combo relâmpago', icon: 'bolt', category: 'combate', available: true,
    description: 'Direto, cruzado e gancho com rastros elétricos e um estalo de raios em cada acerto (animação: combo de socos).',
    build: () => project('Combo relâmpago', [
      ['trail', { id: 'rastroE', name: 'Rastro mão esquerda', anchor: 'maoE', params: {
        color: '#e8fbff', color2: '#2fa8ff', intensity: 1.5, opacity: 0.9, style: 'blade', width: 0.08, taper: 0.9, length: 0.14, fadeIn: 0.05, fadeOut: 0.15,
      } }],
      ['trail', { id: 'rastroD', name: 'Rastro mão direita', anchor: 'maoD', params: {
        color: '#e8fbff', color2: '#2fa8ff', intensity: 1.5, opacity: 0.9, style: 'blade', width: 0.08, taper: 0.9, length: 0.14, fadeIn: 0.05, fadeOut: 0.15,
      } }],
      ['shockwave', { id: 'hit1', name: 'Acerto 1 (direto)', anchor: 'maoE', offset: [0, 0, 0.1], start: 0.12, end: 0.5, params: {
        color: '#4ab8ff', color2: '#ffffff', intensity: 1.4, size: 0.55, thickness: 0.12, rings: 1, orientation: 'vertical', dome: false, flash: true, expandTime: 0.2, interval: 0,
      } }],
      ['shockwave', { id: 'hit2', name: 'Acerto 2 (cruzado)', anchor: 'maoD', offset: [0, 0, 0.1], start: 0.43, end: 0.85, params: {
        color: '#4ab8ff', color2: '#ffffff', intensity: 1.5, size: 0.65, thickness: 0.12, rings: 1, orientation: 'vertical', dome: false, flash: true, expandTime: 0.22, interval: 0,
      } }],
      ['shockwave', { id: 'hit3', name: 'Acerto 3 (gancho)', anchor: 'maoE', offset: [0, 0, 0.1], start: 0.9, end: 1.4, params: {
        color: '#4ab8ff', color2: '#ffffff', intensity: 1.7, size: 0.95, thickness: 0.14, rings: 2, orientation: 'vertical', dome: false, flash: true, expandTime: 0.28, interval: 0,
      } }],
      ['lightning', { id: 'estalo', name: 'Estalo final', anchor: 'maoE', start: 0.9, end: 1.15, params: {
        color: '#5fc8ff', coreColor: '#ffffff', intensity: 1.4, width: 0.015, mode: 'radial', size: 0.7, bolts: 5, branches: 1, jagged: 0.5, flicker: 20, ring: false,
      } }],
      ['particles', { id: 'faiscas', name: 'Faíscas do gancho', anchor: 'maoE', start: 0.92, params: {
        sprite: 'spark', color: '#ffffff', color2: '#3f9dff', intensity: 2, size: 0.035, sizeEnd: 0.01,
        mode: 'burst', burstCount: 50, burstInterval: 0, lifetime: 0.4, lifeVar: 0.4, speed: 5, speedVar: 0.5, direction: 'radial', gravity: 4, drag: 1.5, shape: 'point', maxParticles: 100,
      } }],
    ], { duration: 1.4, animation: 'combo' }),
  },
  {
    id: 'gancho', view: 'lado', name: 'Gancho ascendente', icon: 'beam', category: 'combate', available: true,
    description: 'Punho incandescente sobe e solta uma coluna de energia para o céu (animação: gancho).',
    build: () => project('Gancho ascendente', [
      ['orb', { id: 'punho', name: 'Punho carregado', anchor: 'maoD', end: 0.6, params: {
        color: '#ff6a1c', color2: '#fff1c8', intensity: 1, size: 0.08, halo: 2.6, rings: 1, ringSize: 1.6, pulse: 0.5, pulseRate: 8, speed: 3, fadeIn: 0.2, fadeOut: 0.1,
      } }],
      ['trail', { id: 'rastro', name: 'Rastro de fogo', anchor: 'maoD', params: {
        color: '#ffe0a0', color2: '#ff4a0a', intensity: 1.6, opacity: 0.9, style: 'glow', width: 0.2, taper: 0.85, length: 0.22, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['beam', { id: 'coluna', name: 'Coluna de energia', anchor: 'maoD', start: 0.46, end: 1.2, params: {
        color: '#ff6a1c', color2: '#fff4d6', intensity: 0.75, width: 0.14, length: 6, direction: 'up', growTime: 0.1, flare: 1.6, tip: 1, speed: 10, pulse: 0.3, wobble: 0.2, fadeOut: 0.3,
      } }],
      ['shockwave', { id: 'base', name: 'Onda no chão', start: 0.3, end: 1, params: {
        color: '#ff8a2e', color2: '#fff1c8', intensity: 1.1, size: 1.4, thickness: 0.1, rings: 2, dome: false, flash: false, expandTime: 0.4, interval: 0,
      } }],
      ['particles', { id: 'brasas', name: 'Brasas subindo', anchor: 'maoD', start: 0.46, params: {
        sprite: 'spark', color: '#fff0b0', color2: '#ff4a0a', intensity: 1.8, size: 0.04, sizeEnd: 0.01,
        mode: 'burst', burstCount: 70, burstInterval: 0, lifetime: 0.8, lifeVar: 0.4, speed: 6, speedVar: 0.4, direction: 'up', spread: 25, gravity: 3, drag: 1, shape: 'point', maxParticles: 120,
      } }],
    ], { duration: 1.3, animation: 'gancho' }),
  },
  {
    id: 'tufao', view: 'frente', name: 'Chute tufão', icon: 'wind', category: 'combate', available: true,
    description: 'Chute giratório que levanta um redemoinho de vento e poeira (animação: chute giratório).',
    build: () => project('Chute tufão', [
      ['trail', { id: 'pe', name: 'Rastro do pé', anchor: 'peD', start: 0.2, end: 1.1, params: {
        color: '#eafff8', color2: '#2fd2b0', intensity: 1.4, opacity: 0.9, style: 'glow', width: 0.32, taper: 0.9, length: 0.35, fadeIn: 0.05, fadeOut: 0.25,
      } }],
      ['ribbons', { id: 'redemoinho', name: 'Redemoinho', start: 0.45, params: {
        style: 'wind', color: '#bff5e8', color2: '#ffffff', intensity: 1.1, opacity: 0.8, width: 0.025,
        count: 7, radius: 1.2, height: 1.4, turns: 0.9, flare: 0.5, length: 0.45, speed: 4, wobble: 0.3, fadeIn: 0.15, fadeOut: 0.4,
      }, offset: [0, 0.2, 0] }],
      ['shockwave', { id: 'anel', name: 'Anel de vento', start: 0.58, end: 1.3, params: {
        color: '#7fe8d0', color2: '#ffffff', intensity: 1, opacity: 0.8, size: 2.2, thickness: 0.06, rings: 3, dome: false, flash: false, expandTime: 0.5, interval: 0,
      } }],
      ['particles', { id: 'poeira', name: 'Poeira girando', start: 0.5, params: {
        sprite: 'smoke', blending: 'normal', color: '#b0a596', color2: '#6f675d', opacity: 0.28, size: 0.3, sizeEnd: 0.9,
        mode: 'burst', burstCount: 18, burstInterval: 0, lifetime: 1.1, speed: 1.8, direction: 'radial', gravity: -0.2, drag: 1.5, swirl: 6, shape: 'cone', shapeSize: 0.6, maxParticles: 40,
      }, offset: [0, 0.1, 0] }],
    ], { duration: 1.4, animation: 'chuteGiro' }),
  },
  {
    id: 'sismo', view: 'lado', name: 'Impacto sísmico', icon: 'impact', category: 'combate', available: true,
    description: 'Salto e soco no chão: rochas saltam, a terra racha em brasa e a poeira sobe (animação: salto e esmagar o chão).',
    build: () => project('Impacto sísmico', [
      ['trail', { id: 'queda', name: 'Rastro da queda', anchor: 'maos', start: 0.55, end: 1, params: {
        color: '#ffd9a0', color2: '#ff6a1c', intensity: 1.3, opacity: 0.8, style: 'glow', width: 0.3, taper: 0.9, length: 0.25, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['shockwave', { id: 'onda', name: 'Onda sísmica', offset: [0, 0, 0.6], start: 0.84, end: 1.9, params: {
        color: '#ff8a2e', color2: '#fff1c8', intensity: 1.3, size: 3.2, thickness: 0.14, rings: 3, dome: true, flash: true, expandTime: 0.6, interval: 0,
      } }],
      ['crystals', { id: 'rochas', name: 'Rochas saltando', offset: [0, 0, 0.6], start: 0.84, end: 2, params: {
        color: '#6b5d4c', color2: '#c49a6a', intensity: 0.8, mode: 'burst', count: 10, radius: 0.9, height: 0.7, thickness: 0.16, tilt: 0.6, growTime: 0.12, stagger: 0.04, ring: false, fadeOut: 0.5,
      } }],
      ['pool', { id: 'fenda', name: 'Terra rachada em brasa', offset: [0, 0, 0.6], start: 0.86, end: 2, params: {
        color: '#ff5a10', color2: '#ffd27a', crustColor: '#1a120c', intensity: 0.9, size: 1.3, crust: 0.7, cells: 3, speed: 0.3, bubbles: 0, height: 0.03, fadeIn: 0.1, fadeOut: 0.5,
      } }],
      ['particles', { id: 'poeira', name: 'Poeira', offset: [0, 0.1, 0.6], start: 0.84, params: {
        sprite: 'smoke', blending: 'normal', color: '#a8988a', color2: '#5d5249', opacity: 0.35, size: 0.4, sizeEnd: 1.3,
        mode: 'burst', burstCount: 26, burstInterval: 0, lifetime: 1.2, speed: 2.4, direction: 'radial', gravity: -0.3, drag: 2, shape: 'cone', shapeSize: 0.5, maxParticles: 60,
      } }],
      ['particles', { id: 'cascalho', name: 'Cascalho', offset: [0, 0.1, 0.6], start: 0.84, params: {
        sprite: 'shard', blending: 'normal', color: '#7d6c5a', color2: '#3a3129', intensity: 1, size: 0.06, sizeEnd: 0.05,
        mode: 'burst', burstCount: 40, burstInterval: 0, lifetime: 0.9, lifeVar: 0.3, speed: 4, speedVar: 0.5, direction: 'up', spread: 55, gravity: 9, drag: 0.3, shape: 'cone', shapeSize: 0.5, maxParticles: 80,
      } }],
    ], { duration: 2, animation: 'pisao' }),
  },
  {
    id: 'kamehameha', view: 'lado', name: 'Rajada carregada', icon: 'beam', category: 'energia', available: true,
    description: 'Energia concentrada entre as mãos junto ao quadril, com raios e aura, e disparo de um feixe largo (animação: carregar e disparar rajada).',
    build: () => project('Rajada carregada', [
      ['orb', { id: 'carga', name: 'Esfera de carga', anchor: 'maos', start: 0.3, end: 1.78, params: {
        color: '#2fa8ff', color2: '#f0fdff', intensity: 1.1, size: 0.14, halo: 3.4, rings: 3, ringSize: 1.9, pulse: 0.5, pulseRate: 7, speed: 3.5, turbulence: 0.6, fadeIn: 0.6, fadeOut: 0.05,
      } }],
      ['particles', { id: 'absorcao', name: 'Absorção', anchor: 'maos', start: 0.3, end: 1.7, params: {
        sprite: 'spark', color: '#cdefff', color2: '#2f8bff', intensity: 1.5, size: 0.04, sizeEnd: 0.01,
        rate: 200, lifetime: 0.5, lifeVar: 0.2, speed: 2.6, speedVar: 0.1, direction: 'inward', gravity: 0, drag: 0, swirl: 2, shape: 'sphere', shapeSize: 1.2, maxParticles: 260,
      } }],
      ['lightning', { id: 'faiscas', name: 'Descargas na carga', anchor: 'maos', start: 0.8, end: 1.74, params: {
        color: '#7fd0ff', coreColor: '#ffffff', intensity: 1.2, width: 0.012, mode: 'radial', size: 0.5, bolts: 4, branches: 1, jagged: 0.5, flicker: 18, ring: false,
      } }],
      ['aura', { id: 'aura', name: 'Aura', start: 0.3, end: 2.9, params: {
        color: '#2f8bff', color2: '#d8f4ff', intensity: 0.5, opacity: 0.45, size: 0.6, height: 2.1, speed: 2.2, tongues: 0.7, pulse: 0.3, ring: true, ringSize: 1.1, shells: 2, fadeIn: 0.3, fadeOut: 0.3,
      } }],
      ['beam', { id: 'feixe', name: 'Feixe', anchor: 'maos', start: 1.74, end: 2.85, params: {
        color: '#2f8bff', color2: '#f0fdff', intensity: 1.1, width: 0.26, length: 11, growTime: 0.12, flare: 2.2, tip: 1.4, speed: 10, pulse: 0.35, wobble: 0.3, fadeOut: 0.25,
      } }],
      ['shockwave', { id: 'disparo', name: 'Onda do disparo', anchor: 'maos', offset: [0, 0, 0.3], start: 1.74, end: 2.4, params: {
        color: '#3f9dff', color2: '#ffffff', intensity: 1.4, size: 1.4, thickness: 0.12, rings: 2, orientation: 'vertical', dome: false, flash: true, expandTime: 0.4, interval: 0,
      } }],
    ], { duration: 3, animation: 'carregar' }),
  },
  {
    id: 'laser', view: 'lado', name: 'Raio do dedo', icon: 'beam', category: 'energia', available: true,
    description: 'Feixe fino e concentrado saindo de uma mão estendida, com brilho na ponta dos dedos (animação: apontar e disparar).',
    build: () => project('Raio do dedo', [
      ['orb', { id: 'ponta', name: 'Brilho na mão', anchor: 'maoD', start: 0.25, end: 1.7, params: {
        color: '#d42aff', color2: '#ffe6ff', intensity: 1, size: 0.06, halo: 3, rings: 1, ringSize: 1.5, pulse: 0.4, pulseRate: 8, speed: 3, fadeIn: 0.15, fadeOut: 0.2,
      } }],
      ['beam', { id: 'feixe', name: 'Feixe', anchor: 'maoD', start: 0.45, end: 1.65, params: {
        color: '#c42aff', color2: '#fff0ff', intensity: 1.1, width: 0.05, length: 12, growTime: 0.06, flare: 1.4, tip: 0.8, speed: 14, pulse: 0.2, wobble: 0.1, fadeOut: 0.15,
      } }],
      ['particles', { id: 'faiscas', name: 'Faíscas', anchor: 'maoD', start: 0.45, end: 1.6, params: {
        sprite: 'spark', color: '#ffd0ff', color2: '#a020ff', intensity: 1.6, size: 0.03, sizeEnd: 0.008,
        rate: 70, lifetime: 0.35, lifeVar: 0.4, speed: 2.5, speedVar: 0.5, direction: 'radial', gravity: 2, drag: 1, shape: 'point', maxParticles: 80,
      } }],
    ], { duration: 2, animation: 'apontar' }),
  },
  {
    id: 'arremesso', view: 'lado', name: 'Arremesso de fogo', icon: 'flame', category: 'combate', available: true,
    description: 'Chama acesa na mão durante o impulso; bolas de fogo saem no arremesso e explodem à frente (animação: arremessar).',
    build: () => project('Arremesso de fogo', [
      ['flame', { id: 'mao', name: 'Chama na mão', anchor: 'maoD', end: 0.76, params: {
        color: '#fff1b8', color2: '#ff8a1c', color3: '#c4200c', intensity: 1.2, mode: 'single', size: 0.2, height: 0.4, speed: 2.4, turbulence: 0.7, fadeIn: 0.15, fadeOut: 0.05,
      } }],
      ['trail', { id: 'rastro', name: 'Rastro do arremesso', anchor: 'maoD', start: 0.4, end: 1, params: {
        color: '#ffd27a', color2: '#ff3a0a', intensity: 1.5, opacity: 0.9, style: 'glow', width: 0.2, taper: 0.85, length: 0.22, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['particles', { id: 'bolas', name: 'Bolas de fogo', anchor: 'maoD', start: 0.72, params: {
        sprite: 'soft', color: '#fff0b0', color2: '#ff3a0a', intensity: 1.8, size: 0.22, sizeEnd: 0.12,
        mode: 'burst', burstCount: 5, burstInterval: 0, lifetime: 0.32, lifeVar: 0.05, speed: 8, speedVar: 0.15, direction: 'forward', spread: 6, gravity: 1, drag: 0, shape: 'point', maxParticles: 10,
      } }],
      ['shockwave', { id: 'explosao', name: 'Explosão', offset: [0, 1.1, 3], start: 1.04, end: 1.5, params: {
        color: '#ff8a1c', color2: '#fff1c8', intensity: 1.6, size: 1.4, thickness: 0.2, rings: 2, orientation: 'vertical', dome: true, flash: true, expandTime: 0.3, interval: 0,
      } }],
      ['particles', { id: 'estilhacos', name: 'Brasas da explosão', offset: [0, 1.1, 3], start: 1.04, params: {
        sprite: 'spark', color: '#fff0b0', color2: '#ff4a0a', intensity: 1.9, size: 0.045, sizeEnd: 0.01,
        mode: 'burst', burstCount: 80, burstInterval: 0, lifetime: 0.6, lifeVar: 0.4, speed: 5, speedVar: 0.5, direction: 'radial', gravity: 5, drag: 1.2, shape: 'point', maxParticles: 120,
      } }],
      ['particles', { id: 'fumaca', name: 'Fumaça', offset: [0, 1.1, 3], start: 1.08, params: {
        sprite: 'smoke', blending: 'normal', color: '#5a4a40', color2: '#2a2420', opacity: 0.35, size: 0.4, sizeEnd: 1.1,
        mode: 'burst', burstCount: 14, burstInterval: 0, lifetime: 1.1, speed: 1.2, direction: 'radial', gravity: -0.6, drag: 1.5, shape: 'sphere', shapeSize: 0.3, maxParticles: 30,
      } }],
    ], { duration: 1.6, animation: 'arremessar' }),
  },
  {
    id: 'meditacao', name: 'Meditação celestial', icon: 'aura', category: 'energia', available: true,
    description: 'Corpo flutuando em paz, cercado por uma espiral dourada, luzes subindo e ondas lentas no chão (animação: levitar).',
    build: () => project('Meditação celestial', [
      ['ribbons', { id: 'espiral', name: 'Espiral dourada', params: {
        style: 'energy', color: '#ffd36a', color2: '#fffbe6', intensity: 1, opacity: 0.75, width: 0.03,
        count: 3, radius: 0.85, height: 2.2, turns: 1.6, flare: 0.2, length: 0.35, speed: 0.9, wobble: 0.15,
      }, offset: [0, 0.2, 0] }],
      ['aura', { id: 'aura', name: 'Aura suave', params: {
        color: '#ffcf5a', color2: '#fffbe6', intensity: 0.35, opacity: 0.35, size: 0.6, height: 2, speed: 1, tongues: 0.4, pulse: 0.25, ring: false, shells: 2, fadeIn: 0.5, fadeOut: 0.5,
      }, offset: [0, 0.4, 0] }],
      ['particles', { id: 'luzes', name: 'Luzes subindo', params: {
        sprite: 'soft', color: '#fff3c0', color2: '#ffb81e', intensity: 1.2, size: 0.05, sizeEnd: 0.01,
        rate: 22, lifetime: 2.6, lifeVar: 0.3, speed: 0.5, spread: 20, gravity: -0.2, drag: 0.3, swirl: 0.8, shape: 'sphere', shapeSize: 1.1, direction: 'up', maxParticles: 90,
      }, offset: [0, 0.8, 0] }],
      ['shockwave', { id: 'ondas', name: 'Ondas lentas', params: {
        color: '#ffcf5a', color2: '#fffbe6', intensity: 0.7, opacity: 0.6, size: 1.8, thickness: 0.05, rings: 1, dome: false, flash: false, expandTime: 1.6, interval: 1,
      } }],
    ], { duration: 4, animation: 'levitar' }),
  },
  {
    id: 'vitoria', name: 'Fogos da vitória', icon: 'particles', category: 'basico', available: true,
    description: 'Punho erguido soltando fogos coloridos para o alto (animação: comemorar).',
    build: () => project('Fogos da vitória', [
      ['trail', { id: 'punho', name: 'Rastro do punho', anchor: 'maoD', start: 0.3, end: 1.2, params: {
        color: '#fff6c8', color2: '#ffb81e', intensity: 1.4, opacity: 0.85, style: 'glow', width: 0.14, taper: 0.9, length: 0.2, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['particles', { id: 'fogos1', name: 'Fogos dourados', anchor: 'maoD', start: 0.6, params: {
        sprite: 'spark', color: '#fff3a0', color2: '#ff9a1c', intensity: 2, size: 0.045, sizeEnd: 0.01,
        mode: 'burst', burstCount: 80, burstInterval: 0, lifetime: 1.1, lifeVar: 0.3, speed: 4.2, speedVar: 0.4, direction: 'up', spread: 40, gravity: 5, drag: 1.2, shape: 'point', maxParticles: 120,
      } }],
      ['particles', { id: 'fogos2', name: 'Fogos rosa', anchor: 'maoD', start: 1.06, params: {
        sprite: 'spark', color: '#ffd0f4', color2: '#ff3ab0', intensity: 2, size: 0.045, sizeEnd: 0.01,
        mode: 'burst', burstCount: 70, burstInterval: 0, lifetime: 1, lifeVar: 0.3, speed: 4.2, speedVar: 0.4, direction: 'up', spread: 45, gravity: 5, drag: 1.2, shape: 'point', maxParticles: 120,
      } }],
      ['particles', { id: 'confete', name: 'Confete', start: 0.7, params: {
        sprite: 'shard', blending: 'normal', color: '#5fd0ff', color2: '#ff5ab4', intensity: 1.2, size: 0.05, sizeEnd: 0.05,
        rate: 40, lifetime: 1.6, speed: 0.4, spread: 30, gravity: 1.2, drag: 0.8, swirl: 2, shape: 'box', shapeSize: 2, direction: 'down', maxParticles: 80,
      }, offset: [0, 2.6, 0] }],
    ], { duration: 2, animation: 'comemorar' }),
  },
  {
    id: 'bloqueio', view: 'lado', name: 'Bloqueio de energia', icon: 'shield', category: 'combate', available: true,
    description: 'Braços cruzados formam uma cúpula curta à frente que absorve o golpe e solta faíscas (animação: defender).',
    build: () => project('Bloqueio de energia', [
      ['shield', { id: 'cupula', name: 'Cúpula de defesa', anchor: 'peito', offset: [0, 0, 0.3], start: 0.2, end: 1.4, params: {
        color: '#7a5cff', color2: '#efe6ff', intensity: 1.1, opacity: 0.8, shape: 'dome', radius: 0.75, cells: 7, fresnel: 0.7, shimmer: 0.5, hits: 1, hitInterval: 0.6, growTime: 0.15, fadeOut: 0.3,
      } }],
      ['shockwave', { id: 'golpe', name: 'Golpe recebido', anchor: 'peito', offset: [0, 0, 0.75], start: 0.46, end: 0.9, params: {
        color: '#9a7cff', color2: '#ffffff', intensity: 1.5, size: 0.8, thickness: 0.12, rings: 2, orientation: 'vertical', dome: false, flash: true, expandTime: 0.25, interval: 0,
      } }],
      ['particles', { id: 'faiscas', name: 'Faíscas', anchor: 'peito', offset: [0, 0, 0.75], start: 0.46, params: {
        sprite: 'spark', color: '#ffffff', color2: '#8a5cff', intensity: 1.9, size: 0.035, sizeEnd: 0.01,
        mode: 'burst', burstCount: 50, burstInterval: 0, lifetime: 0.45, lifeVar: 0.4, speed: 4.5, speedVar: 0.5, direction: 'radial', gravity: 4, drag: 1.5, shape: 'point', maxParticles: 100,
      } }],
    ], { duration: 1.6, animation: 'defender' }),
  },
  {
    id: 'sombra', name: 'Esquiva sombria', icon: 'smoke', category: 'combate', available: true,
    description: 'Cada esquiva deixa um sopro de fumaça escura e rastros violeta na cabeça e nas mãos (animação: esquivar).',
    build: () => project('Esquiva sombria', [
      ['trail', { id: 'cabeca', name: 'Rastro da cabeça', anchor: 'cabeca', params: {
        color: '#c8a0ff', color2: '#3a1a6a', intensity: 1, opacity: 0.6, style: 'glow', width: 0.4, taper: 0.8, length: 0.3, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['trail', { id: 'maos', name: 'Rastro das mãos', anchor: 'maos', params: {
        color: '#c8a0ff', color2: '#3a1a6a', intensity: 1, opacity: 0.5, style: 'glow', width: 0.25, taper: 0.8, length: 0.25, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['particles', { id: 'sopro1', name: 'Sopro 1', anchor: 'peito', start: 0.22, params: {
        sprite: 'smoke', blending: 'normal', color: '#3a2a50', color2: '#120a1c', opacity: 0.45, size: 0.3, sizeEnd: 0.9,
        mode: 'burst', burstCount: 12, burstInterval: 0, lifetime: 0.8, speed: 1, direction: 'radial', gravity: -0.4, drag: 2, shape: 'sphere', shapeSize: 0.3, maxParticles: 30,
      } }],
      ['particles', { id: 'sopro2', name: 'Sopro 2', anchor: 'peito', start: 0.85, params: {
        sprite: 'smoke', blending: 'normal', color: '#3a2a50', color2: '#120a1c', opacity: 0.45, size: 0.3, sizeEnd: 0.9,
        mode: 'burst', burstCount: 12, burstInterval: 0, lifetime: 0.8, speed: 1, direction: 'radial', gravity: -0.4, drag: 2, shape: 'sphere', shapeSize: 0.3, maxParticles: 30,
      } }],
      ['particles', { id: 'sopro3', name: 'Sopro 3', anchor: 'peito', start: 1.18, params: {
        sprite: 'smoke', blending: 'normal', color: '#3a2a50', color2: '#120a1c', opacity: 0.45, size: 0.3, sizeEnd: 0.9,
        mode: 'burst', burstCount: 12, burstInterval: 0, lifetime: 0.8, speed: 1, direction: 'radial', gravity: -0.4, drag: 2, shape: 'sphere', shapeSize: 0.3, maxParticles: 30,
      } }],
    ], { duration: 1.6, animation: 'esquivar' }),
  },
  {
    id: 'choque', name: 'Choque elétrico', icon: 'bolt', category: 'energia', available: true,
    description: 'Golpe que eletrocuta: raios envolvem o corpo, faíscas saem do peito e sobe um fio de fumaça (animação: receber golpe).',
    build: () => project('Choque elétrico', [
      ['lightning', { id: 'raios', name: 'Raios no corpo', start: 0.08, end: 0.7, params: {
        color: '#9fd8ff', coreColor: '#ffffff', intensity: 1.4, width: 0.015, mode: 'around', size: 0.55, height: 2, bolts: 5, branches: 2, jagged: 0.5, flicker: 22, ring: false,
      } }],
      ['particles', { id: 'faiscas', name: 'Faíscas', anchor: 'peito', start: 0.1, params: {
        sprite: 'spark', color: '#ffffff', color2: '#4aa8ff', intensity: 2, size: 0.035, sizeEnd: 0.01,
        mode: 'burst', burstCount: 60, burstInterval: 0, lifetime: 0.5, lifeVar: 0.4, speed: 4, speedVar: 0.5, direction: 'radial', gravity: 5, drag: 1.2, shape: 'point', maxParticles: 100,
      } }],
      ['particles', { id: 'fumaca', name: 'Fumaça', anchor: 'peito', start: 0.4, params: {
        sprite: 'smoke', blending: 'normal', color: '#6a6a70', color2: '#2a2a2e', opacity: 0.25, size: 0.15, sizeEnd: 0.6,
        rate: 10, lifetime: 1.4, speed: 0.5, spread: 15, gravity: -0.4, drag: 0.5, swirl: 1, shape: 'sphere', shapeSize: 0.2, direction: 'up', maxParticles: 30,
      } }],
    ], { duration: 1.2, animation: 'dano' }),
  },
  {
    id: 'queda', view: 'lado', name: 'Queda pesada', icon: 'impact', category: 'combate', available: true,
    description: 'O corpo bate no chão levantando poeira e uma onda; ao se erguer, uma aura curta (animação: cair e levantar).',
    build: () => project('Queda pesada', [
      ['shockwave', { id: 'baque', name: 'Baque no chão', offset: [0, 0, -0.8], start: 0.62, end: 1.4, params: {
        color: '#c8b8a0', color2: '#ffffff', intensity: 0.8, opacity: 0.7, size: 2, thickness: 0.08, rings: 2, dome: false, flash: false, expandTime: 0.5, interval: 0,
      } }],
      ['particles', { id: 'poeira', name: 'Poeira', offset: [0, 0.1, -0.8], start: 0.62, params: {
        sprite: 'smoke', blending: 'normal', color: '#a8988a', color2: '#5d5249', opacity: 0.35, size: 0.35, sizeEnd: 1.2,
        mode: 'burst', burstCount: 24, burstInterval: 0, lifetime: 1.4, speed: 1.8, direction: 'radial', gravity: -0.15, drag: 1.8, shape: 'box', shapeSize: 0.8, maxParticles: 50,
      } }],
      ['particles', { id: 'cascalho', name: 'Cascalho', offset: [0, 0.1, -0.8], start: 0.62, params: {
        sprite: 'shard', blending: 'normal', color: '#7d6c5a', color2: '#3a3129', intensity: 1, size: 0.04, sizeEnd: 0.04,
        mode: 'burst', burstCount: 24, burstInterval: 0, lifetime: 0.7, speed: 2.5, speedVar: 0.5, direction: 'up', spread: 60, gravity: 9, drag: 0.3, shape: 'box', shapeSize: 0.8, maxParticles: 40,
      } }],
      ['aura', { id: 'retorno', name: 'Aura ao levantar', start: 2.2, end: 3, params: {
        color: '#ff4a3a', color2: '#ffd0c0', intensity: 0.6, opacity: 0.5, size: 0.6, height: 2.2, speed: 2.4, tongues: 0.8, pulse: 0.4, ring: true, ringSize: 1.1, shells: 2, fadeIn: 0.15, fadeOut: 0.25,
      } }],
    ], { duration: 3, animation: 'cair' }),
  },
  {
    id: 'salto', view: 'lado', name: 'Salto de vento', icon: 'wind', category: 'elemental', available: true,
    description: 'Impulso que levanta um anel de vento e poeira; o pouso solta outra onda (animação: pular).',
    build: () => project('Salto de vento', [
      ['shockwave', { id: 'impulso', name: 'Anel do impulso', start: 0.36, end: 0.9, params: {
        color: '#9fe8ff', color2: '#ffffff', intensity: 1, opacity: 0.8, size: 1.4, thickness: 0.06, rings: 2, dome: false, flash: false, expandTime: 0.35, interval: 0,
      } }],
      ['ribbons', { id: 'corrente', name: 'Corrente de ar', start: 0.34, end: 0.85, params: {
        style: 'wind', color: '#cff4ff', color2: '#ffffff', intensity: 1, opacity: 0.75, width: 0.02,
        count: 5, radius: 0.5, height: 1.8, turns: 0.5, flare: 0.4, length: 0.5, speed: 4, wobble: 0.3, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['particles', { id: 'poeira1', name: 'Poeira do impulso', start: 0.36, params: {
        sprite: 'smoke', blending: 'normal', color: '#b0a596', color2: '#6f675d', opacity: 0.28, size: 0.25, sizeEnd: 0.8,
        mode: 'burst', burstCount: 14, burstInterval: 0, lifetime: 0.9, speed: 1.6, direction: 'radial', gravity: 0, drag: 2, shape: 'cone', shapeSize: 0.3, maxParticles: 30,
      }, offset: [0, 0.08, 0] }],
      ['shockwave', { id: 'pouso', name: 'Onda do pouso', start: 0.88, end: 1.3, params: {
        color: '#9fe8ff', color2: '#ffffff', intensity: 0.9, opacity: 0.7, size: 1.2, thickness: 0.06, rings: 1, dome: false, flash: false, expandTime: 0.3, interval: 0,
      } }],
    ], { duration: 1.3, animation: 'pular' }),
  },
  {
    id: 'corrida', view: 'lado', name: 'Corrida relâmpago', icon: 'bolt', category: 'energia', available: true,
    description: 'Pés deixam rastros elétricos, faíscas saltam a cada passada e raios correm pelo corpo (animação: correr).',
    build: () => project('Corrida relâmpago', [
      ['trail', { id: 'peE', name: 'Rastro pé esquerdo', anchor: 'peE', params: {
        color: '#fff7c0', color2: '#ffc21a', intensity: 1.4, opacity: 0.85, style: 'glow', width: 0.12, taper: 0.9, length: 0.18, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['trail', { id: 'peD', name: 'Rastro pé direito', anchor: 'peD', params: {
        color: '#fff7c0', color2: '#ffc21a', intensity: 1.4, opacity: 0.85, style: 'glow', width: 0.12, taper: 0.9, length: 0.18, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['particles', { id: 'faiscasE', name: 'Faíscas pé esquerdo', anchor: 'peE', params: {
        sprite: 'spark', color: '#ffffff', color2: '#ffb000', intensity: 1.8, size: 0.03, sizeEnd: 0.008,
        rate: 45, lifetime: 0.35, lifeVar: 0.4, speed: 2.2, speedVar: 0.5, direction: 'up', spread: 70, gravity: 6, drag: 1, shape: 'point', maxParticles: 60,
      } }],
      ['particles', { id: 'faiscasD', name: 'Faíscas pé direito', anchor: 'peD', params: {
        sprite: 'spark', color: '#ffffff', color2: '#ffb000', intensity: 1.8, size: 0.03, sizeEnd: 0.008,
        rate: 45, lifetime: 0.35, lifeVar: 0.4, speed: 2.2, speedVar: 0.5, direction: 'up', spread: 70, gravity: 6, drag: 1, shape: 'point', maxParticles: 60,
      } }],
      ['lightning', { id: 'raios', name: 'Raios no corpo', params: {
        color: '#ffd84a', coreColor: '#ffffff', intensity: 1, width: 0.01, mode: 'around', size: 0.5, height: 1.9, bolts: 2, branches: 1, jagged: 0.5, flicker: 14, ring: false,
      } }],
    ], { duration: 2.4, animation: 'correr' }),
  },
  {
    id: 'machado', view: 'lado', name: 'Machado de gelo', icon: 'snow', category: 'elemental', available: true,
    description: 'O pé sobe gelado e desce rachando o chão em espinhos de gelo à frente (animação: chute machado).',
    build: () => project('Machado de gelo', [
      ['trail', { id: 'pe', name: 'Rastro do pé', anchor: 'peD', start: 0.2, end: 0.95, params: {
        color: '#f2fcff', color2: '#5fc8ff', intensity: 1.4, opacity: 0.9, style: 'blade', width: 0.22, taper: 0.9, length: 0.3, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['particles', { id: 'nevoa', name: 'Névoa no pé', anchor: 'peD', start: 0.1, end: 0.65, params: {
        sprite: 'soft', color: '#e6f8ff', color2: '#5fb8ff', intensity: 0.9, opacity: 0.6, size: 0.1, sizeEnd: 0.03,
        rate: 60, lifetime: 0.45, lifeVar: 0.3, speed: 0.4, spread: 60, gravity: 1, drag: 1, shape: 'sphere', shapeSize: 0.08, direction: 'down', maxParticles: 50,
      } }],
      ['crystals', { id: 'espinhos', name: 'Espinhos de gelo', offset: [0, 0, 0.9], start: 0.63, end: 1.5, params: {
        color: '#8fdcff', color2: '#f2fcff', intensity: 1.1, opacity: 0.9, mode: 'burst', count: 12, radius: 0.5, height: 0.9, thickness: 0.2, tilt: 0.6, growTime: 0.15, stagger: 0.1, ring: true, fadeOut: 0.35,
      } }],
      ['shockwave', { id: 'impacto', name: 'Impacto', offset: [0, 0, 0.9], start: 0.63, end: 1.2, params: {
        color: '#7fd0ff', color2: '#ffffff', intensity: 1.2, size: 1.5, thickness: 0.1, rings: 2, dome: false, flash: true, expandTime: 0.3, interval: 0,
      } }],
      ['particles', { id: 'lascas', name: 'Lascas de gelo', offset: [0, 0.1, 0.9], start: 0.63, params: {
        sprite: 'shard', color: '#e6f8ff', color2: '#4aa8ff', intensity: 1.3, size: 0.05, sizeEnd: 0.03,
        mode: 'burst', burstCount: 40, burstInterval: 0, lifetime: 0.7, lifeVar: 0.3, speed: 3.5, speedVar: 0.5, direction: 'up', spread: 60, gravity: 9, drag: 0.4, shape: 'point', maxParticles: 60,
      } }],
    ], { duration: 1.5, animation: 'chuteAlto' }),
  },
  {
    id: 'joelhada', view: 'lado', name: 'Joelhada explosiva', icon: 'impact', category: 'combate', available: true,
    description: 'Puxa o adversário e acerta com o joelho: clarão, onda e estilhaços laranja no contato (animação: joelhada).',
    build: () => project('Joelhada explosiva', [
      ['trail', { id: 'joelho', name: 'Rastro da perna', anchor: 'peD', start: 0.25, end: 0.7, params: {
        color: '#fff0c0', color2: '#ff6a1c', intensity: 1.4, opacity: 0.85, style: 'glow', width: 0.18, taper: 0.9, length: 0.2, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['shockwave', { id: 'contato', name: 'Onda do contato', anchor: 'cintura', offset: [0, 0.15, 0.45], start: 0.48, end: 0.95, params: {
        color: '#ff7a2a', color2: '#ffffff', intensity: 1.6, size: 0.9, thickness: 0.14, rings: 2, orientation: 'vertical', dome: false, flash: true, expandTime: 0.25, interval: 0,
      } }],
      ['particles', { id: 'estilhacos', name: 'Estilhaços', anchor: 'cintura', offset: [0, 0.15, 0.45], start: 0.48, params: {
        sprite: 'spark', color: '#fff0b0', color2: '#ff4a0a', intensity: 2, size: 0.04, sizeEnd: 0.01,
        mode: 'burst', burstCount: 70, burstInterval: 0, lifetime: 0.45, lifeVar: 0.4, speed: 5, speedVar: 0.5, direction: 'forward', spread: 70, gravity: 4, drag: 1.4, shape: 'point', maxParticles: 100,
      } }],
    ], { duration: 1.3, animation: 'joelhada' }),
  },
  {
    id: 'meteoro', view: 'lado', name: 'Voadora meteoro', icon: 'flame', category: 'elemental', available: true,
    description: 'O pé pega fogo no salto, risca o ar e o pouso levanta onda e poeira (animação: voadora).',
    build: () => project('Voadora meteoro', [
      ['flame', { id: 'pe', name: 'Pé em chamas', anchor: 'peD', start: 0.4, end: 1.05, params: {
        color: '#fff1b8', color2: '#ff8a1c', color3: '#c4200c', intensity: 1.2, mode: 'single', size: 0.22, height: 0.35, speed: 2.6, turbulence: 0.8, fadeIn: 0.1, fadeOut: 0.15,
      } }],
      ['trail', { id: 'rastro', name: 'Rastro de fogo', anchor: 'peD', start: 0.5, end: 1.1, params: {
        color: '#ffd27a', color2: '#ff3a0a', intensity: 1.5, opacity: 0.9, style: 'glow', width: 0.26, taper: 0.85, length: 0.3, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['shockwave', { id: 'decolagem', name: 'Onda da decolagem', start: 0.5, end: 0.95, params: {
        color: '#ff8a2e', color2: '#fff1c8', intensity: 0.9, opacity: 0.8, size: 1.1, thickness: 0.08, rings: 1, dome: false, flash: false, expandTime: 0.3, interval: 0,
      } }],
      ['shockwave', { id: 'pouso', name: 'Onda do pouso', start: 1.12, end: 1.6, params: {
        color: '#ff8a2e', color2: '#fff1c8', intensity: 1.2, size: 1.6, thickness: 0.1, rings: 2, dome: false, flash: true, expandTime: 0.35, interval: 0,
      } }],
      ['particles', { id: 'poeira', name: 'Poeira do pouso', start: 1.12, params: {
        sprite: 'smoke', blending: 'normal', color: '#a8988a', color2: '#5d5249', opacity: 0.3, size: 0.25, sizeEnd: 0.9,
        mode: 'burst', burstCount: 16, burstInterval: 0, lifetime: 1, speed: 1.6, direction: 'radial', gravity: 0, drag: 2, shape: 'cone', shapeSize: 0.3, maxParticles: 30,
      }, offset: [0, 0.08, 0] }],
    ], { duration: 1.6, animation: 'voadora' }),
  },
  {
    id: 'rasteira', view: 'frente', name: 'Rasteira de areia', icon: 'wind', category: 'combate', available: true,
    description: 'A perna varre o chão em círculo e levanta um anel de areia e vento rente ao solo (animação: rasteira giratória).',
    build: () => project('Rasteira de areia', [
      ['trail', { id: 'pe', name: 'Rastro do pé', anchor: 'peD', start: 0.25, end: 1.05, params: {
        color: '#fff3d6', color2: '#d8a04a', intensity: 1.2, opacity: 0.85, style: 'glow', width: 0.16, taper: 0.9, length: 0.4, fadeIn: 0.05, fadeOut: 0.25,
      } }],
      ['slash', { id: 'varrida', name: 'Varrida no chão', offset: [0, 0.15, 0], start: 0.29, end: 1.3, params: {
        color: '#ffd89a', color2: '#ffffff', intensity: 1.1, opacity: 0.8, radius: 1.05, thickness: 0.18, arc: 340, trail: 0.6, orientation: 'horizontal', rotation: 0, reverse: false, sweepTime: 0.7, fade: 0.3, interval: 0,
      } }],
      ['particles', { id: 'areia', name: 'Areia', anchor: 'peD', start: 0.29, end: 1, params: {
        sprite: 'smoke', blending: 'normal', color: '#c8a878', color2: '#7a6040', opacity: 0.3, size: 0.18, sizeEnd: 0.6,
        rate: 50, lifetime: 0.9, lifeVar: 0.3, speed: 0.8, spread: 60, gravity: -0.1, drag: 1.5, shape: 'point', direction: 'up', maxParticles: 60,
      } }],
      ['shockwave', { id: 'anel', name: 'Anel de vento', start: 0.95, end: 1.5, params: {
        color: '#ffe0a8', color2: '#ffffff', intensity: 0.8, opacity: 0.7, size: 1.6, thickness: 0.06, rings: 1, dome: false, flash: false, expandTime: 0.35, interval: 0,
      } }],
    ], { duration: 1.6, animation: 'rasteira' }),
  },
  {
    id: 'perfurante', view: 'lado', name: 'Estocada perfurante', icon: 'beam', category: 'combate', available: true,
    description: 'Avanço com o braço reto que dispara uma lança curta de luz e um anel de ar no instante do golpe (animação: estocada).',
    build: () => project('Estocada perfurante', [
      ['trail', { id: 'mao', name: 'Rastro da mão', anchor: 'maoD', start: 0.2, end: 0.8, params: {
        color: '#f0fff6', color2: '#2fd28a', intensity: 1.5, opacity: 0.9, style: 'blade', width: 0.06, taper: 0.9, length: 0.15, fadeIn: 0.05, fadeOut: 0.15,
      } }],
      ['beam', { id: 'lanca', name: 'Lança de luz', anchor: 'maoD', start: 0.45, end: 0.9, params: {
        color: '#2fd28a', color2: '#f0fff6', intensity: 1.2, width: 0.05, length: 3.5, direction: 'forward', growTime: 0.05, flare: 1.4, tip: 1.6, speed: 12, pulse: 0.2, wobble: 0.05, fadeOut: 0.15,
      } }],
      ['shockwave', { id: 'anel', name: 'Anel de ar', anchor: 'maoD', offset: [0, 0, 0.2], start: 0.46, end: 0.85, params: {
        color: '#5fe8a8', color2: '#ffffff', intensity: 1.3, size: 0.6, thickness: 0.1, rings: 2, orientation: 'vertical', dome: false, flash: true, expandTime: 0.2, interval: 0,
      } }],
    ], { duration: 1.3, animation: 'estocada' }),
  },
  {
    id: 'meialua', view: 'frente', name: 'Meia-lua cortante', icon: 'slash', category: 'combate', available: true,
    description: 'Giro do tronco com as duas mãos que solta um arco largo na horizontal (animação: corte horizontal).',
    build: () => project('Meia-lua cortante', [
      ['trail', { id: 'maos', name: 'Rastro das mãos', anchor: 'maos', start: 0.25, end: 0.85, params: {
        color: '#fff0f0', color2: '#ff2a4a', intensity: 1.5, opacity: 0.9, style: 'blade', width: 0.12, taper: 0.9, length: 0.25, fadeIn: 0.05, fadeOut: 0.2,
      } }],
      ['slash', { id: 'arco', name: 'Arco horizontal', anchor: 'peito', offset: [0, -0.1, 0.1], start: 0.36, end: 1.1, params: {
        color: '#ff3a5a', color2: '#ffffff', intensity: 1.6, opacity: 1, radius: 1.5, thickness: 0.25, arc: 200, trail: 0.7, orientation: 'horizontal', rotation: 0, reverse: false, sweepTime: 0.2, fade: 0.35, interval: 0,
      } }],
      ['particles', { id: 'faiscas', name: 'Faíscas do corte', anchor: 'peito', offset: [0, -0.1, 1.2], start: 0.42, params: {
        sprite: 'spark', color: '#ffffff', color2: '#ff2a4a', intensity: 1.8, size: 0.03, sizeEnd: 0.008,
        mode: 'burst', burstCount: 40, burstInterval: 0, lifetime: 0.4, lifeVar: 0.4, speed: 3.5, speedVar: 0.5, direction: 'radial', gravity: 3, drag: 1.5, shape: 'point', maxParticles: 60,
      } }],
    ], { duration: 1.4, animation: 'corteHorizontal' }),
  },
  {
    id: 'empurrao', view: 'lado', name: 'Empurrão de força', icon: 'energy', category: 'energia', available: true,
    description: 'As palmas se abrem à frente e soltam ondas de força em sequência e um jato de partículas (animação: empurrar à distância).',
    build: () => project('Empurrão de força', [
      ['orb', { id: 'carga', name: 'Carga nas mãos', anchor: 'maos', start: 0.15, end: 0.68, params: {
        color: '#4a8bff', color2: '#e6f0ff', intensity: 1, size: 0.08, halo: 2.6, rings: 2, ringSize: 1.6, pulse: 0.4, pulseRate: 6, speed: 3, fadeIn: 0.2, fadeOut: 0.05,
      } }],
      ['shockwave', { id: 'onda1', name: 'Onda 1', anchor: 'maos', offset: [0, 0, 0.3], start: 0.64, end: 1.1, params: {
        color: '#5a9bff', color2: '#ffffff', intensity: 1.4, size: 1, thickness: 0.12, rings: 1, orientation: 'vertical', dome: false, flash: true, expandTime: 0.25, interval: 0,
      } }],
      ['shockwave', { id: 'onda2', name: 'Onda 2', anchor: 'maos', offset: [0, 0, 1.2], start: 0.74, end: 1.2, params: {
        color: '#5a9bff', color2: '#ffffff', intensity: 1.2, size: 1.4, thickness: 0.1, rings: 1, orientation: 'vertical', dome: false, flash: false, expandTime: 0.3, interval: 0,
      } }],
      ['shockwave', { id: 'onda3', name: 'Onda 3', anchor: 'maos', offset: [0, 0, 2.2], start: 0.84, end: 1.3, params: {
        color: '#5a9bff', color2: '#ffffff', intensity: 1, size: 1.8, thickness: 0.08, rings: 1, orientation: 'vertical', dome: false, flash: false, expandTime: 0.35, interval: 0,
      } }],
      ['particles', { id: 'jato', name: 'Jato de força', anchor: 'maos', start: 0.64, params: {
        sprite: 'soft', color: '#d8e6ff', color2: '#3a6bff', intensity: 1.4, size: 0.06, sizeEnd: 0.02,
        mode: 'burst', burstCount: 80, burstInterval: 0, lifetime: 0.5, lifeVar: 0.3, speed: 7, speedVar: 0.4, direction: 'forward', spread: 18, gravity: 0, drag: 1, shape: 'sphere', shapeSize: 0.15, maxParticles: 120,
      } }],
    ], { duration: 1.8, animation: 'empurrar' }),
  },
  {
    id: 'gravidade', view: 'lado', name: 'Puxão gravitacional', icon: 'energy', category: 'energia', available: true,
    description: 'Um ponto escuro à frente suga partículas violeta; no puxão, a energia corre até as mãos (animação: puxar à distância).',
    build: () => project('Puxão gravitacional', [
      ['orb', { id: 'nucleo', name: 'Núcleo gravitacional', offset: [0, 1.25, 2.6], start: 0.35, end: 1.25, params: {
        color: '#8a3aff', color2: '#f0e0ff', intensity: 1, size: 0.14, halo: 3, rings: 3, ringSize: 2, pulse: 0.4, pulseRate: 5, speed: 4, turbulence: 0.5, fadeIn: 0.3, fadeOut: 0.2,
      } }],
      ['particles', { id: 'succao', name: 'Sucção', offset: [0, 1.25, 2.6], start: 0.35, end: 1.1, params: {
        sprite: 'spark', color: '#e6d0ff', color2: '#7a2aff', intensity: 1.5, size: 0.035, sizeEnd: 0.01,
        rate: 160, lifetime: 0.5, lifeVar: 0.2, speed: 2.4, speedVar: 0.1, direction: 'inward', gravity: 0, drag: 0, swirl: 3, shape: 'sphere', shapeSize: 1.1, maxParticles: 200,
      } }],
      ['particles', { id: 'retorno', name: 'Energia puxada', anchor: 'maos', start: 1.1, end: 1.6, params: {
        sprite: 'soft', color: '#e6d0ff', color2: '#7a2aff', intensity: 1.4, size: 0.05, sizeEnd: 0.01,
        rate: 140, lifetime: 0.35, lifeVar: 0.2, speed: 2.2, speedVar: 0.1, direction: 'inward', gravity: 0, drag: 0, swirl: 1, shape: 'sphere', shapeSize: 0.8, maxParticles: 120,
      } }],
      ['trail', { id: 'maos', name: 'Rastro das mãos', anchor: 'maos', start: 1, end: 1.6, params: {
        color: '#e6d0ff', color2: '#7a2aff', intensity: 1.2, opacity: 0.8, style: 'glow', width: 0.2, taper: 0.85, length: 0.25, fadeIn: 0.05, fadeOut: 0.2,
      } }],
    ], { duration: 2, animation: 'puxar' }),
  },
  {
    id: 'invocacao', view: 'lado', name: 'Invocação de cristais', icon: 'snow', category: 'elemental', available: true,
    description: 'Braços ao céu chamam um feixe e uma aura; o golpe no chão faz brotar um anel de cristais (animação: invocar).',
    build: () => project('Invocação de cristais', [
      ['aura', { id: 'aura', name: 'Aura da invocação', start: 0.6, end: 2.2, params: {
        color: '#3fe0c8', color2: '#e6fffa', intensity: 0.5, opacity: 0.45, size: 0.6, height: 2.3, speed: 2, tongues: 0.6, pulse: 0.3, ring: true, ringSize: 1.1, shells: 2, fadeIn: 0.3, fadeOut: 0.2,
      } }],
      ['beam', { id: 'ceu', name: 'Feixe ao céu', anchor: 'maos', start: 1.1, end: 2.05, params: {
        color: '#3fe0c8', color2: '#f0fffc', intensity: 0.8, width: 0.12, length: 7, direction: 'up', growTime: 0.2, flare: 1.8, tip: 1, speed: 8, pulse: 0.3, wobble: 0.2, fadeOut: 0.2,
      } }],
      ['crystals', { id: 'cristais', name: 'Anel de cristais', start: 2.1, end: 3, params: {
        color: '#5fe8d8', color2: '#f2fffc', intensity: 1.1, opacity: 0.85, mode: 'ring', count: 16, radius: 1.3, height: 1.2, thickness: 0.22, tilt: 0.4, growTime: 0.2, stagger: 0.25, ring: true, fadeOut: 0.4,
      } }],
      ['shockwave', { id: 'golpe', name: 'Golpe no chão', start: 2.1, end: 2.7, params: {
        color: '#3fe0c8', color2: '#ffffff', intensity: 1.3, size: 2, thickness: 0.1, rings: 2, dome: false, flash: true, expandTime: 0.4, interval: 0,
      } }],
    ], { duration: 3, animation: 'invocar' }),
  },
  {
    id: 'grito', view: 'frente', name: 'Grito de guerra', icon: 'aura', category: 'combate', available: true,
    description: 'Cada batida no peito solta uma onda vermelha; ao abrir os braços, a aura explode e brasas sobem (animação: provocar).',
    build: () => project('Grito de guerra', [
      ['shockwave', { id: 'batidas', name: 'Batidas no peito', anchor: 'peito', offset: [0, 0, 0.2], start: 0.24, end: 1.1, params: {
        color: '#ff3a2a', color2: '#ffd0c0', intensity: 1.1, size: 0.6, thickness: 0.1, rings: 1, orientation: 'vertical', dome: false, flash: true, expandTime: 0.18, interval: 0.24,
      } }],
      ['aura', { id: 'aura', name: 'Aura de fúria', start: 1.1, end: 1.6, params: {
        color: '#ff3a2a', color2: '#ffd0c0', intensity: 0.6, opacity: 0.55, size: 0.65, height: 2.3, speed: 2.8, tongues: 0.9, pulse: 0.4, ring: true, ringSize: 1.2, shells: 2, fadeIn: 0.1, fadeOut: 0.2,
      } }],
      ['shockwave', { id: 'explosao', name: 'Explosão no chão', start: 1.2, end: 1.6, params: {
        color: '#ff5a2a', color2: '#ffffff', intensity: 1.2, size: 1.8, thickness: 0.1, rings: 2, dome: false, flash: true, expandTime: 0.3, interval: 0,
      } }],
      ['particles', { id: 'brasas', name: 'Brasas', start: 1.2, params: {
        sprite: 'spark', color: '#ffd0a0', color2: '#ff2a0a', intensity: 1.8, size: 0.035, sizeEnd: 0.01,
        mode: 'burst', burstCount: 60, burstInterval: 0, lifetime: 0.9, lifeVar: 0.3, speed: 3, speedVar: 0.5, direction: 'up', spread: 50, gravity: -0.5, drag: 1, shape: 'cone', shapeSize: 0.6, maxParticles: 80,
      }, offset: [0, 0.1, 0] }],
    ], { duration: 1.6, animation: 'provocar' }),
  },
  {
    id: 'saudacao', view: 'frente', name: 'Saudação estelar', icon: 'particles', category: 'basico', available: true,
    description: 'A mão que acena deixa um rastro dourado e uma chuva de estrelinhas (animação: acenar).',
    build: () => project('Saudação estelar', [
      ['trail', { id: 'mao', name: 'Rastro da mão', anchor: 'maoD', start: 0.2, end: 1.6, params: {
        color: '#fff6c8', color2: '#ffb81e', intensity: 1.3, opacity: 0.85, style: 'glow', width: 0.1, taper: 0.9, length: 0.3, fadeIn: 0.1, fadeOut: 0.3,
      } }],
      ['particles', { id: 'estrelas', name: 'Estrelinhas', anchor: 'maoD', start: 0.25, end: 1.55, params: {
        sprite: 'spark', color: '#fffbe0', color2: '#ffc21a', intensity: 1.8, size: 0.04, sizeEnd: 0.01,
        rate: 55, lifetime: 0.9, lifeVar: 0.4, speed: 0.6, speedVar: 0.5, direction: 'down', spread: 60, gravity: 1.2, drag: 0.8, swirl: 1, shape: 'sphere', shapeSize: 0.1, maxParticles: 80,
      } }],
      ['orb', { id: 'brilho', name: 'Brilho na mão', anchor: 'maoD', start: 0.25, end: 1.6, params: {
        color: '#ffc21a', color2: '#fffbe0', intensity: 0.8, size: 0.04, halo: 2.4, rings: 0, ringSize: 1.4, pulse: 0.4, pulseRate: 5, speed: 2, fadeIn: 0.2, fadeOut: 0.3,
      } }],
    ], { duration: 2, animation: 'acenar' }),
  },
  {
    id: 'petalas', view: 'lado', name: 'Reverência das pétalas', icon: 'wind', category: 'basico', available: true,
    description: 'Pétalas rosadas caem girando e um anel suave se abre no chão quando o corpo se curva (animação: reverência).',
    build: () => project('Reverência das pétalas', [
      ['particles', { id: 'petalas', name: 'Pétalas', params: {
        sprite: 'shard', blending: 'normal', color: '#ffb0d0', color2: '#ff6aa0', intensity: 1.2, size: 0.05, sizeEnd: 0.045,
        rate: 30, lifetime: 2.2, lifeVar: 0.3, speed: 0.3, spread: 30, gravity: 0.6, drag: 0.9, swirl: 1.5, shape: 'box', shapeSize: 1.6, direction: 'down', maxParticles: 90,
      }, offset: [0, 2.6, 0] }],
      ['ribbons', { id: 'brisa', name: 'Brisa', start: 0.6, end: 2, params: {
        style: 'wind', color: '#ffe0ee', color2: '#ffffff', intensity: 0.9, opacity: 0.6, width: 0.015,
        count: 4, radius: 0.9, height: 1.6, turns: 0.6, flare: 0.3, length: 0.4, speed: 1.2, wobble: 0.3, fadeIn: 0.3, fadeOut: 0.4,
      }, offset: [0, 0.2, 0] }],
      ['shockwave', { id: 'anel', name: 'Anel suave', start: 1, end: 2, params: {
        color: '#ff8ab8', color2: '#fff0f6', intensity: 0.7, opacity: 0.6, size: 1.6, thickness: 0.05, rings: 1, dome: false, flash: false, expandTime: 0.9, interval: 0,
      } }],
    ], { duration: 2.4, animation: 'reverencia' }),
  },
  {
    id: 'exaustao', view: 'lado', name: 'Exaustão', icon: 'smoke', category: 'basico', available: true,
    description: 'Vapor sobe das costas e cada respiração solta um sopro pela boca (animação: ofegante).',
    build: () => project('Exaustão', [
      ['particles', { id: 'vapor', name: 'Vapor do corpo', anchor: 'costas', params: {
        sprite: 'smoke', blending: 'normal', color: '#d8dce0', color2: '#8a9098', opacity: 0.18, size: 0.15, sizeEnd: 0.6,
        rate: 14, lifetime: 1.6, speed: 0.5, spread: 20, gravity: -0.4, drag: 0.6, swirl: 0.8, shape: 'sphere', shapeSize: 0.25, direction: 'up', maxParticles: 40,
      } }],
      ['particles', { id: 'sopro', name: 'Sopro', anchor: 'boca', start: 0.62, params: {
        sprite: 'smoke', blending: 'normal', color: '#eef2f6', color2: '#a8b0b8', opacity: 0.3, size: 0.06, sizeEnd: 0.35,
        mode: 'burst', burstCount: 8, burstInterval: 1.5, lifetime: 0.9, speed: 0.9, speedVar: 0.3, direction: 'forward', spread: 25, gravity: -0.2, drag: 1.5, shape: 'point', maxParticles: 30,
      } }],
      ['particles', { id: 'suor', name: 'Gotas de suor', anchor: 'cabeca', params: {
        sprite: 'drop', blending: 'normal', color: '#cfe8ff', color2: '#7ab0e0', intensity: 1, opacity: 0.8, size: 0.025, sizeEnd: 0.02,
        rate: 5, lifetime: 0.7, speed: 0.6, spread: 60, gravity: 9, drag: 0.2, shape: 'sphere', shapeSize: 0.12, direction: 'up', maxParticles: 10,
      } }],
    ], { duration: 3, animation: 'ofegante' }),
  },
];
