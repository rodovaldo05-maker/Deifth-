# Animações do FrutoPerdido Arena

Só as **animações** do FrutoPerdido Arena 0.2.0, aplicadas ao manequim do Forja. Nenhum corpo,
malha ou material do jogo é usado.

Cópia literal, sem alterações, de `assets/public/js` do APK:

- `characters/anim.js` e `characters/kit.js`: classe `Pose` e clipes de exibição (`bipedClips`).
- `combat/`: coreografias em ticks de 60 Hz (`poses-*.js`), tabelas de golpes (`moves*.js`,
  `rules.js`), IK de pernas (`plant.js`) e o catálogo com o avanço de cada golpe (`guide.js`).

Para atualizar, copie de novo esses mesmos arquivos do jogo.

A ponte com o editor fica em `src/engine/game-anims.js`. Ela amostra a pose do jogo e a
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
