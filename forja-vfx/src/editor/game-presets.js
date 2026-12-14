// Golpes do FrutoPerdido Arena como efeitos separados na biblioteca: cada golpe físico, especial,
// despertar e parte do golpe fatal de cada personagem e forma vira um item. Carregar um item cria
// um projeto com a animação do golpe no manequim e os efeitos da habilidade do jogo, na duração
// do golpe; dá para somar camadas do Forja por cima.

import { createProject } from '../io/project.js';
import { GAME_SETS, parseGameAnim } from '../engine/game-anim-ids.js';
import { gameAnimGroups, gameAnimInfo } from '../engine/game-anims.js';

export const GAME_CHARS = [['cavalo', 'Cavalo Demônio'], ['besta', 'Besta'], ['tigre', 'Tigre Branco']];
const CHAR_ICON = { cavalo: 'flame', besta: 'energy', tigre: 'slash' };
const FORM_NAME = { cavalo: { humano: 'Humano', hibrido: 'Híbrido' }, besta: { humano: 'Humana', hibrido: 'Híbrida' }, tigre: { humano: 'Humana', hibrido: 'Híbrida' } };
// tempo depois do fim do golpe para os efeitos (poeira, fissuras, brasas) terminarem de sumir
const TAIL = 0.8;

const SECTIONS = [
  ['Especiais', k => /^S\d$/.test(k)],
  ['Despertar e golpe fatal', k => k === 'awaken' || k.startsWith('fatal')],
  ['Golpes físicos', k => /^[AF](\d|f|b|u|d|air)$/.test(k)],
];

let cache = null;

// [{ title, char, items: [preset] }] na ordem: personagem → forma → seção
export function gameLibrary() {
  if (cache) return cache;
  cache = [];
  for (const [ch, charName] of GAME_CHARS) {
    for (const form of ['humano', 'hibrido']) {
      const set = `${ch}:${form}`;
      if (!GAME_SETS.some(s => s[0] === set)) continue;
      const ids = gameAnimGroups(set).flatMap(g => g.items.map(i => i[0]));
      for (const [section, test] of SECTIONS) {
        const items = [];
        for (const id of ids) {
          const { key } = parseGameAnim(id);
          if (!test(key)) continue;
          const info = gameAnimInfo(id);
          const name = info.label.replace(/^[AF]\w* · /, '');
          const tag = /^[AFS]/.test(key) ? key : '';
          items.push({
            id: `jogo-${ch}-${form}-${key}`, name, tag, game: true, available: true,
            icon: section === 'Golpes físicos' ? 'impact' : CHAR_ICON[ch], category: ch, view: 'lado',
            description: `${charName} · ${FORM_NAME[ch][form]}${info.sub ? ' · ' + info.sub : ''}. Golpe do FrutoPerdido Arena com os efeitos da habilidade.`,
            build: () => {
              const p = createProject(`${name} (${charName} ${FORM_NAME[ch][form]})`);
              p.animation = id;
              p.gameFx = true;
              p.loop = true;
              p.duration = Math.min(60, Math.ceil((info.duration + TAIL) * 20) / 20);
              p.layers = [];
              return p;
            },
          });
        }
        if (items.length) cache.push({ title: `${charName} · ${FORM_NAME[ch][form]} · ${section}`, char: ch, items });
      }
    }
  }
  return cache;
}

export const findGamePreset = id => {
  for (const s of gameLibrary()) for (const p of s.items) if (p.id === id) return p;
  return null;
};
