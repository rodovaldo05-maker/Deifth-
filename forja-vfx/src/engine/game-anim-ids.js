// Identificadores das animações vindas do FrutoPerdido Arena (src/jogo). Puro: usado
// pela validação de projeto no Node, sem carregar as coreografias.
//
// Formato: jogo:<conjunto>:<forma>:<animação>
//   conjunto: cavalo | besta | tigre (coreografias de combate) ou vitrine (clipes de exibição)
//   forma: humano | hibrido (só as formas bípedes: o manequim não tem quatro patas)

export const GAME_SETS = [
  ['cavalo:humano', 'Cavalo Demônio · Humano'],
  ['cavalo:hibrido', 'Cavalo Demônio · Híbrido'],
  ['besta:humano', 'Besta · Humana'],
  ['besta:hibrido', 'Besta · Híbrida'],
  ['tigre:humano', 'Tigre Branco · Humana'],
  ['tigre:hibrido', 'Tigre Branco · Híbrida'],
  ['vitrine:humano', 'Vitrine do jogo · Humano'],
  ['vitrine:hibrido', 'Vitrine do jogo · Híbrido'],
];
export const GAME_SET_IDS = GAME_SETS.map(s => s[0]);

const RE = /^jogo:(cavalo|besta|tigre|vitrine):(humano|hibrido):([A-Za-z][\w]{0,31})$/;

export function parseGameAnim(id) {
  const m = typeof id === 'string' ? RE.exec(id) : null;
  return m ? { char: m[1], form: m[2], key: m[3], set: `${m[1]}:${m[2]}` } : null;
}
export const isGameAnim = id => !!parseGameAnim(id);
export const gameAnimId = (set, key) => `jogo:${set}:${key}`;
