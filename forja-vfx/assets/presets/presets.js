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
];
