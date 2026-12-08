// Biblioteca inicial. Cada preset gera um projeto novo (cópia editável).
// Os efeitos marcados com stage > 1 aparecem desabilitados até serem
// implementados — nenhum item finge funcionar.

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
  { id: 'fogo', name: 'Fogo', icon: 'flame', category: 'elemental', available: false, stage: 3, description: 'Línguas ascendentes e brasas.' },
  { id: 'gelo', name: 'Gelo', icon: 'snow', category: 'elemental', available: false, stage: 3, description: 'Cristais, fragmentos e névoa fria.' },
  { id: 'agua', name: 'Água', icon: 'drop', category: 'elemental', available: false, stage: 3, description: 'Ondas, fitas e gotas.' },
  { id: 'magma', name: 'Magma', icon: 'magma', category: 'elemental', available: false, stage: 3, description: 'Líquido mineral viscoso com crostas.' },
  { id: 'vento', name: 'Vento', icon: 'wind', category: 'elemental', available: false, stage: 3, description: 'Fitas curvas e partículas direcionais.' },
  { id: 'energia', name: 'Energia', icon: 'energy', category: 'energia', available: false, stage: 3, description: 'Núcleo, halo e pulsação.' },
  { id: 'impacto', name: 'Impacto', icon: 'impact', category: 'combate', available: false, stage: 3, description: 'Anel expansivo, fragmentos e dissipação.' },
];
