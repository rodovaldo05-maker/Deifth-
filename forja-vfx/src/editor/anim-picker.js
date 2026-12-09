// Seletores de animação do manequim: conjunto (animações próprias do Forja ou um personagem e
// forma do FrutoPerdido Arena) e a animação, agrupada como no catálogo do jogo.

import { ANIMATIONS } from '../engine/animations.js';
import { GAME_SETS, parseGameAnim } from '../engine/game-anim-ids.js';
import { gameAnimGroups, gameAnimInfo, gameAnimExists } from '../engine/game-anims.js';

export const OWN_SET = 'forja';
export const setOf = id => parseGameAnim(id)?.set || OWN_SET;

export function setOptions() {
  return [[OWN_SET, 'Manequim (Forja)'], ...GAME_SETS];
}

// Preenche um <select> de conjuntos e um de animações; retorna a função que sincroniza com o projeto.
export function bindAnimPicker(setSel, animSel, { get, choose }) {
  for (const [v, l] of setOptions()) setSel.add(new Option(l, v));
  let filled = null;
  const fill = set => {
    if (filled === set) return;
    filled = set;
    animSel.innerHTML = '';
    if (set === OWN_SET) { for (const [v, l] of ANIMATIONS) animSel.add(new Option(l, v)); return; }
    for (const g of gameAnimGroups(set)) {
      const og = document.createElement('optgroup');
      og.label = g.title;
      for (const [v, l] of g.items) og.appendChild(new Option(l, v));
      animSel.appendChild(og);
    }
  };
  const sync = () => {
    const id = get();
    const set = setOf(id);
    setSel.value = set;
    fill(set);
    animSel.value = id;
  };
  setSel.addEventListener('change', () => {
    fill(setSel.value);
    choose(setSel.value === OWN_SET ? 'parado' : `jogo:${setSel.value}:idle`);
  });
  animSel.addEventListener('change', () => choose(animSel.value));
  return sync;
}

// Texto de ajuda da animação atual (duração, fases e contatos do golpe).
export function animDescription(id) {
  const info = parseGameAnim(id) ? gameAnimInfo(id) : null;
  if (!info) return 'O ciclo se ajusta à duração do efeito. Camadas presas a mãos e pés acompanham o movimento.';
  const f = v => v.toFixed(2).replace('.', ',');
  const parts = [`${info.loop ? 'Em laço' : 'Golpe'} de ${f(info.duration)} s`];
  if (info.phases) parts.push(`preparação/ativo/recuperação: ${info.phases.join('/')} ticks (60 por segundo)`);
  const hits = info.events.filter(e => e.type !== 'react');
  if (hits.length) parts.push('contato em ' + hits.map(e => f(e.from) + ' s').join(', '));
  return parts.join(' · ') + '. Animação do FrutoPerdido Arena aplicada ao manequim.';
}

export { gameAnimInfo, gameAnimExists };
