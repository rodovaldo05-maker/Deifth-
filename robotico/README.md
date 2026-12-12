# ROBÓTICO — combate de robôs mecânicos em 3D (navegador)

Jogo 3D de combate entre robôs mecânicos, feito com Three.js (WebGL) e módulos ES sem etapa de build.
Segue o documento `docs/GUIA_MESTRE_v2.txt` e as folhas de referência em `refs/`.

> **Estado: em desenvolvimento.** A entrada jogável final (`index.html` com HUD, menus e o chefe Titã Invokar)
> ainda não está pronta. Hoje o que roda é a bancada de testes `tools/playtest.html` (arena + robô Vanguard
> controlável) e as páginas de visualização de modelo. O que está pronto e o que falta está listado abaixo.

## Como rodar

Qualquer servidor HTTP estático na pasta do projeto, por exemplo:

```bash
python3 -m http.server 8000
# abra http://localhost:8000/tools/playtest.html?noboot=1
```

Páginas:

| Página | O que mostra |
|---|---|
| `tools/playtest.html` | Arena + Vanguard controlável (teclado/mouse/gamepad). Parâmetros: `noboot=1`, `hitbox=1` (mostra as caixas de colisão das peças; tecla **H** alterna), `selfcol=0` (desliga a autocolisão, para comparar), `w=lamina,fuzil,canhao`, `core=ignis\|cryon\|voltrix\|aegiron\|nexoris`, `q=baixo\|medio\|alto\|ultra`, `camdist=0.6` |
| `tools/modelsheet.html` | Folha do modelo Vanguard (`?view=weapons` para as armas) |
| `tools/rigview.html` | Esqueleto e articulações |

Controles no PC: WASD move, mouse gira a câmera, botão esquerdo ataca, direito mira, Espaço pula,
Shift/Q dash, C defende, E habilidade do núcleo, R troca de arma (1–3 direto), T trava alvo, F interage, V câmera.

## O que já existe

- **Vanguard** com corpo detalhado e todas as peças separadas (placas, pistões, engrenagens, dedos articulados), rig próprio.
- **Autocolisão das peças**: cada segmento do corpo tem cápsulas de colisão ajustadas aos vértices das próprias peças
  (`js/mech/selfcollide.js`). Depois da pose, pares não adjacentes que se interpenetram (braço x tronco, braço x perna,
  perna x perna, arma x corpo, armas guardadas x membros) são corrigidos girando a articulação-raiz; quando a mão ou o pé
  está preso (empunhadura, pé plantado), gira-se só o cotovelo/joelho em torno do eixo ombro→punho / quadril→tornozelo,
  sem tirar a mão ou o pé do lugar. Cotovelo e joelho têm ângulo mínimo de dobra. O ragdoll usa as mesmas cápsulas
  (membros não atravessam o tronco nem uns aos outros durante a queda).
- Física própria (colisores, consultas, corpos dinâmicos quebráveis, água, plataforma móvel), ragdoll Verlet com recuperação contextual.
- Animação procedural: passada com IK e pés plantados, giro, salto (preparação/ar/aterrissagem), dash, combos de lâmina,
  ataque pesado, mira e tiro (fuzil/canhão com carga e recuo), defesa, troca de arma com encaixe, interação, habilidade.
- Sistemas internos: energia, temperatura por zonas com histerese crítica, pressão hidráulica, condição por parte, módulos, núcleos.
- Combate: varredura contínua da lâmina, projéteis com colisão e linha de visão, explosões, esquiva por dash, defesa.
- Arena (ruínas, cachoeira, plataforma, elevador, estação de manutenção, objetos destrutíveis), renderização com pós-processamento,
  câmera de terceira pessoa com colisão, efeitos visuais em pool, áudio procedural.

## O que falta (próximas etapas)

HUD conforme `refs/hud_batalha.webp` e controles de toque, menus/hangar/configurações, laço principal (`js/main.js`),
drones e alvos de treino, Titã Invokar (10 ataques, 3 fases), testes de fumaça do jogo completo.
Os outros 7 chassis só depois de todo o conteúdo do guia estar implementado.

## Testes

```bash
# testes de unidade (matemática da autocolisão)
node --import ./tests/three-loader.mjs --test tests/*.test.mjs
# autocolisão no navegador (Playwright + Chromium): sequência com todas as ações, correção ligada (1) ou desligada (0)
node tools/selfcol_test.mjs 1
node tools/selfcol_test.mjs 0
```

## Estrutura

```
js/core      matemática, registro de assets, save
js/data      chassis, núcleos, armas, módulos
js/physics   mundo físico e ragdoll
js/mech      rig, modelo do Vanguard, animador, IK, autocolisão, armas 3D, mecanismos
js/game      ator (robô), sistemas internos, combate, núcleos, câmera, entrada, áudio
js/render    renderizador, arena, efeitos visuais
tools        bancadas de teste e scripts de captura/medição
vendor       Three.js r170 e addons (cópia local)
refs         folhas de referência aprovadas
```
