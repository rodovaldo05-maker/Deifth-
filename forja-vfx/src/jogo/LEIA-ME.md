# Animações e efeitos das habilidades do FrutoPerdido Arena

As **animações** e os **efeitos das habilidades** do FrutoPerdido Arena 0.2.0, aplicados ao
manequim do Forja. Nenhum corpo, malha ou material de personagem do jogo é usado.

Cópia literal, sem alterações, de `assets/public/js` do APK:

- `characters/anim.js` e `characters/kit.js`: classe `Pose` e clipes de exibição (`bipedClips`).
- `combat/`: coreografias em ticks de 60 Hz (`poses-*.js`), tabelas de golpes (`moves*.js`,
  `rules.js`), IK de pernas (`plant.js`) e o catálogo com o avanço de cada golpe (`guide.js`).
- `combat/fx.js`: o sistema de efeitos do jogo (partículas, fitas nos membros, anéis, avisos de área,
  fissuras, colunas, cones, feixes, crescentes, selos, constelação, luzes curtas).
- `combat/fx-cues.js`: as pistas de efeito de cada animação, nos ticks do jogo.

A única exceção é `combat/fx-spirit.js`, que **não** é o do jogo. O original monta um segundo
corpo de tigre para a manifestação de Baihu no golpe fatal do Tigre Branco. Aqui ele foi trocado por
um substituto que não mostra nada, e o restante do fatal continua.

Para atualizar, copie de novo esses mesmos arquivos do jogo e mantenha o `fx-spirit.js` daqui.

As pontes com o editor ficam em `src/engine/game-anims.js` (pose) e `src/engine/game-fx.js` (efeitos). Ela amostra a pose do jogo e a
converte para as articulações do manequim. O mapeamento é este:

| Ossos do jogo | Articulação do manequim |
|---|---|
| root | corpo |
| hips | pelve |
| spine, spine1, chest | tronco |
| neck, head | pescoço/cabeça |
| clavicle, upperArm | braço |
| foreArm | antebraço |
| thigh | coxa |
| shin | joelho |

O IK das pernas é resolvido com as proporções do manequim. O lado `_L` do jogo vai para o
lado +x do manequim. Dedos, pés, mandíbula, cabelo, cauda e as formas quadrúpedes (fera) ficam
de fora.

Os efeitos procuram os ossos pelo nome. Cada nome vira um marcador invisível na articulação
correspondente do manequim, na escala do jogo. Eles avançam no passo de 1/60 s da simulação
do Forja e usam um gerador com a semente do projeto no lugar de `Math.random`, então o scrub
repete sempre o mesmo resultado. Som e tremor de câmera ficam de fora.
