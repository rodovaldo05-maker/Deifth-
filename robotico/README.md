# ROBÓTICO — combate de robôs mecânicos em 3D (navegador)

Jogo 3D de combate entre robôs mecânicos, feito com Three.js (WebGL) e módulos ES sem etapa de build.
Segue o documento `docs/GUIA_MESTRE_v2.txt` e as folhas de referência em `refs/`.

> **Estado: em desenvolvimento.** `index.html` já abre jogável: título, hangar, configurações, modo
> TREINAMENTO (alvos e drones sentinela), HUD e controles de toque. A BATALHA contra o Titã Invokar ainda
> não foi implementada (o botão aparece desativado). O que está pronto e o que falta está listado abaixo.

## Como rodar

Qualquer servidor HTTP estático na pasta do projeto, por exemplo:

```bash
python3 -m http.server 8000
# abra http://localhost:8000/index.html
```

Páginas:

| Página | O que mostra |
|---|---|
| `index.html` | O jogo: título, hangar, configurações, treinamento, pausa, manutenção. Parâmetros: `touch=1\|0` (força o modo de toque), `q=baixo\|medio\|alto\|ultra`, `hitbox=1` |
| `tools/playtest.html` | Arena + Vanguard controlável (teclado/mouse/gamepad). Parâmetros: `noboot=1`, `hitbox=1` (mostra as caixas de colisão das peças; tecla **H** alterna), `selfcol=0` (desliga a autocolisão, para comparar), `w=lamina,fuzil,canhao`, `core=ignis\|cryon\|voltrix\|aegiron\|nexoris`, `q=baixo\|medio\|alto\|ultra`, `camdist=0.6` |
| `tools/modelsheet.html` | Folha do modelo Vanguard (`?view=weapons` para as armas) |
| `tools/rigview.html` | Esqueleto e articulações |

Controles no PC: WASD move, mouse gira a câmera, botão esquerdo ataca, direito mira, Espaço pula,
Shift/Q dash (ou toque duplo numa direção), C defende, E habilidade do núcleo, R troca de arma (1–3 direto),
T trava alvo, F interage, V câmera, Esc pausa. Gamepad também funciona.

No celular (tela deitada): joystick à esquerda (arrastar rápido até a borda = dash na direção), arrastar em
qualquer área livre gira a câmera, ATAQUE (segurar = carga), INTERAGIR (só acende com alvo), PULO, DASH,
HABILIDADE, DEFESA (segurar), MIRA (alterna), TRAVA. Mover, mirar e atacar ao mesmo tempo (multitoque).
Os botões podem ser reposicionados em Configurações → Controles → Editar.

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
- **HUD** conforme `refs/hud_batalha.webp`: HP, ENERGIA e TEMPERATURA (valor + texto de alerta) no canto superior esquerdo,
  pressão e condição das peças, armas 1–3 + TROCA, botões e radar no canto superior direito, mira, travamento,
  números de dano, avisos (energia/calor/pressão/recarga/sem alvo), barras dos inimigos. Sem botão de disparo separado e sem hotbar.
- **Controles de toque** multitoque com área livre de câmera, dash por gesto, vibração, áreas seguras e reposicionamento salvo.
- **Menus**: título, hangar (chassis, atributos e derivados, 5 núcleos, ordem das armas, módulos com orçamento 6 pontos/3 módulos),
  configurações (Gráficos, Controles, Câmera, Áudio, Acessibilidade, Dados), pausa, equipamento, manutenção
  (abrir placas → remover → instalar → soldar → testar → reiniciar), resultados, referências e créditos.
- **Treinamento**: 3 alvos hidráulicos (balançam, tombam e se reerguem) e drones sentinela feitos de peças separadas
  (orbitam, mantêm linha de visão, sinalizam o disparo, atiram projéteis esquiváveis, caem e se desmontam em peças).
- Laço principal com simulação fixa de 60 Hz e renderização interpolada (opção 30 FPS), pausa ao perder foco,
  retrato do robô no HUD gerado do próprio modelo 3D, salvamento validado de equipamento, configurações e progresso.

## O que falta (próximas etapas)

Titã Invokar (modelo pela folha definitiva, locomoção quadrúpede, 10 ataques, 3 fases em 70% e 35%, IA, pontos fracos)
e o modo BATALHA. Depois: polimento de arena/efeitos/áudio. Os outros 7 chassis só depois de todo o conteúdo do guia.

## Testes

```bash
# testes de unidade (matemática da autocolisão)
node --import ./tests/three-loader.mjs --test tests/*.test.mjs
# autocolisão no navegador (Playwright + Chromium): sequência com todas as ações, correção ligada (1) ou desligada (0)
node tools/selfcol_test.mjs 1
node tools/selfcol_test.mjs 0
# fumaça do jogo completo (index.html): título, hangar, configurações, treinamento, entrada, pausa; capturas no diretório
node tools/smoke.mjs /tmp/robotico_smoke
node tools/smoke.mjs /tmp/robotico_smoke --touch
```

## Estrutura

```
js/core      matemática, registro de assets, save
js/data      chassis, núcleos, armas, módulos
js/physics   mundo físico e ragdoll
js/mech      rig, modelo do Vanguard, animador, IK, autocolisão, armas 3D, mecanismos
js/game      ator (robô), sistemas internos, combate, núcleos, câmera, entrada, áudio, alvos e drones
js/ui        HUD, controles de toque, menus, ícones
js/main.js   laço principal e roteamento de eventos
js/render    renderizador, arena, efeitos visuais
tools        bancadas de teste e scripts de captura/medição
vendor       Three.js r170 e addons (cópia local)
refs         folhas de referência aprovadas
```
