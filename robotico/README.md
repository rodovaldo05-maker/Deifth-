# ROBÓTICO — combate de robôs mecânicos em 3D (navegador)

Jogo 3D de combate entre robôs mecânicos, feito com Three.js (WebGL) e módulos ES sem etapa de build.
Segue o documento `docs/GUIA_MESTRE_v2.txt` e as folhas de referência em `refs/`.

> **Estado: em desenvolvimento.** `index.html` já abre jogável: título, hangar, configurações, modo
> TREINAMENTO (alvos e drones sentinela), modo BATALHA contra o Titã Invokar, HUD e controles de toque.
> O que está pronto e o que falta está listado abaixo.

## Como rodar

Qualquer servidor HTTP estático na pasta do projeto, por exemplo:

```bash
python3 -m http.server 8000
# abra http://localhost:8000/index.html
```

A Three.js r170 fica em `vendor/three/` e é carregada pelo importmap (`three` e `three/addons/`). Para publicar como
artefato (página hospedada), a cópia publicada usa o mesmo importmap apontando para
`https://cdn.jsdelivr.net/npm/three@0.170.0/` (`build/three.module.min.js` e `examples/jsm/`), arquivos idênticos byte a byte
aos de `vendor/` (conferido com `cmp`); o restante (`index.html`, `css/`, `js/`) vai sem alteração.

Páginas:

| Página | O que mostra |
|---|---|
| `index.html` | O jogo: título, hangar, configurações, treinamento, batalha contra o Titã Invokar, pausa, manutenção. Parâmetros: `touch=1\|0` (força o modo de toque), `q=baixo\|medio\|alto\|ultra`, `hitbox=1` |
| `tools/playtest.html` | Arena + Vanguard controlável (teclado/mouse/gamepad). Parâmetros: `noboot=1`, `hitbox=1` (mostra as caixas de colisão das peças; tecla **H** alterna), `selfcol=0` (desliga a autocolisão, para comparar), `w=lamina,fuzil,canhao`, `core=ignis\|cryon\|voltrix\|aegiron\|nexoris`, `q=baixo\|medio\|alto\|ultra`, `camdist=0.6` |
| `tools/modelsheet.html` | Folha do modelo Vanguard (`?view=weapons` para as armas; `?view=core&core=<id>` mostra o núcleo encaixado no peito) |
| `tools/coreview.html` | Os 5 núcleos 3D. Parâmetros: `core=ignis\|cryon\|voltrix\|aegiron\|nexoris`, `yaw`, `boost=0..1` (abre os mecanismos), `t` (segundos de animação), `chest=1` (escala do soquete), `w`, `h` |
| `tools/rigview.html` | Esqueleto e articulações |

Controles no PC: WASD move, mouse gira a câmera, botão esquerdo ataca, direito mira, Espaço pula,
Shift/Q dash (ou toque duplo numa direção), C defende (pressionar de novo logo antes do impacto = defesa
perfeita; ATAQUE em seguida = contra-ataque), E habilidade do núcleo, R troca de arma (1–3 direto, 4/0
desarmado), T trava alvo, F interage, G provocação, V câmera, Esc pausa. Gamepad também funciona.
No treinamento, ficar em guarda perto de um alvo faz ele atacar com o aríete (treino da defesa perfeita).
Alvo com integridade crítica (12% ou menos) a até 2 m: INTERAGIR (F) vira FINALIZAR e executa o
"Protocolo de Desativação"; um impacto forte antes do commit interrompe a finalização. Contra o Titã
Invokar, na fase 3 com integridade crítica ele ajoelha com o núcleo exposto: perto de uma pata dianteira,
FINALIZAR executa o "Protocolo Colossal".

No celular (tela deitada): joystick à esquerda (arrastar rápido até a borda = dash na direção), arrastar em
qualquer área livre gira a câmera, ATAQUE (segurar = carga), INTERAGIR (só acende com alvo), PULO, DASH,
HABILIDADE, DEFESA (segurar), MIRA (alterna), TRAVA. Mover, mirar e atacar ao mesmo tempo (multitoque).
Os botões podem ser reposicionados em Configurações → Controles → Editar.

## Android (APK)

```bash
tools/build_apk.sh            # gera android/build/robotico.apk (JDK 17+, Android SDK: platforms;android-34 e build-tools;35.0.0)
```
O APK é uma WebView em tela cheia (paisagem, imersiva) que serve o jogo de dentro do próprio pacote, em `https://robotico.app/`, sem internet. O botão voltar equivale à tecla Esc (pausa e menus). A assinatura usa uma chave de depuração local (`android/debug.keystore`, senha `android`), criada pelo script se não existir e fora do git (`*.keystore` é ignorado). Serve para instalar manualmente, não para publicar na loja. APKs gerados com outra chave exigem desinstalar a versão anterior antes de instalar.

## O que já existe

- **Vanguard modular** (`js/mech/limbs/`, referência `refs/vanguard_v3/`). Cada membro é um módulo próprio:
  - `torso.js`, `head.js`, `arm.js` e `leg.js` são montados por `js/mech/models/vanguard.js`;
  - as peças são retas e facetadas (chanfros, placas em camadas, pistões, cabos, falanges, luzes);
  - o chassi ficou mais largo;
  - cores das folhas v3: armação preta em placas hexagonais (material `hex`), placas brancas, vermelho e faixas laranja emissivas;
  - o esquema de cores é aplicado por regras de nome (`rig.repaint`) e o volume por segmento (`rig.bulk`), para reaproveitar os membros nos próximos chassis.
- **Razor modular** (referência nova `refs/razor_v2/`: imagem 3/4 e folha frente/3-4/lado/costas). Módulos próprios:
  - `razor_torso.js`, `razor_head.js`, `razor_arm.js` e `razor_leg.js` montados por `js/mech/models/razor.js`;
  - armadura prata em placas angulares com frisos amarelos, armação grafite;
  - peito com duas lâmpadas amarelas e sensor central (núcleo);
  - ombreiras com asas varridas para trás;
  - mochila com dois propulsores que acendem no dash e no salto, e aletas dorsais em V;
  - coxas e canelas robustas, faixa amarela em V nas canelas;
  - volume medido contra a folha: coxas ~1,5×, canelas ~1,6×, pés ~1,4×, manoplas ~1,2× (`rig.bulk`), saias, tassets, ombreiras e joelheiras ampliadas, base das pernas mais larga (hipW 0,27);
  - pontos de guarda das armas nas costas afastados da mochila; caminho da mão na troca contorna o tronco (`gait.swapOut`).
  - As referências antigas dos outros corpos estão marcadas como obsoletas (o usuário reenvia cada uma na vez do corpo).
  - `tools/playtest.html?ch=razor` e `CH=razor node tools/selfcol_test.mjs` testam o Razor.
- **Bastion modular** (referência nova `refs/bastion_v2/`: folha frente/3-4/lado/costas). Módulos próprios:
  - `bastion_torso.js`, `bastion_head.js`, `bastion_arm.js` e `bastion_leg.js` montados por `js/mech/models/bastion.js`;
  - blindagem verde em blocos largos, placas cinza claro (esterno, frente das coxas, face das ombreiras, panturrilhas), armação grafite, luzes verdes no peito;
  - torres de ventilação ao lado da cabeça, capuz, mochila com placa octogonal e dois propulsores;
  - ombreiras em caixa com placa sextavada, manoplas largas, mãos grafite de dedos grossos;
  - joelhos com disco lateral, canelas largas, pés em bloco grafite com três dedos;
  - `tools/playtest.html?ch=bastion` e `CH=bastion node tools/selfcol_test.mjs` testam o Bastion.
- **Caminhada e corrida** (`js/mech/animator.js`, todos os chassis):
  - passada limitada pelo tamanho da perna (ciclo ≤ ~1,45 perna andando, ~1,9 correndo): a cadência sobe quando a velocidade pediria passos longos demais;
  - corrida: o calcanhar sobe atrás no início do balanço, o joelho conduz o pé à frente alto e ele desce estendido; ponta do pé cai atrás e nivela para o contato; tronco projeta um pouco mais à frente (`gait.runLift` regula por chassis; Bastion 0,35);
  - caminhada com sola: contato leve de calcanhar que a carga achata no apoio.
- **Telas no celular deitado** (`css/style.css`, altura ≤ 480 px): menu inicial e pausa cabem inteiros (título menor, botões compactos, rolagem se faltar espaço) e as abas de configuração ficam em uma linha.
- **API de membros** (`js/mech/rig.js`), base para troca de membros, finalizações que arrancam peças e dano visual:
  - cada peça sabe seu segmento (`pelve`, `abdomen`, `torax`, `cabeca`, `ombro`, `braco`, `antebraco`, `mao`, `coxa`, `canela`, `pe`);
  - `rig.detachSegment(grupo, segmento)` arranca o segmento e os seguintes da cadeia, devolvendo cópias soltas no mundo;
  - `rig.setDamage(grupo, 0..1)` aplica 4 níveis: queimado, placas tortas e placas que caem;
  - `rig.restoreLimbs()` desfaz o dano.
- **Caminhada** com transferência de peso sobre o pé de apoio:
  - quadril e braços calculados a partir da posição real dos pés;
  - contato calcanhar → sola → antepé;
  - pé que descola antes de avançar, com arco lateral;
  - arranque com compressão hidráulica e frenagem amortecida;
  - cabeça que antecipa o giro.
  Os detalhes e o estado de cada ação estão em `docs/VANGUARD_ANIMACOES.md`.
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
- Núcleos pelo cap. 09: uma ativa e uma passiva cada (Sobrecarga de Atuadores, Resfriamento Forçado, Impulso de Alta
  Frequência, Blindagem Adaptativa, Inversão de Polaridade), com fases de entrada/sustentação/saída nos mecanismos do corpo.
- Combate: varredura contínua da lâmina, projéteis com colisão e linha de visão, explosões, esquiva por dash, defesa.
- Texturas do cenário refeitas com ruído fractal e relevo, em famílias distintas: plataforma metálica com linhas de
  energia vermelhas (ref. `refs/mapa_invokar.webp`), rocha basáltica, ruínas em arenito, grama.
- Arena (ruínas, cachoeira, plataforma, elevador, estação de manutenção, objetos destrutíveis), renderização com pós-processamento,
  câmera de terceira pessoa com colisão, efeitos visuais em pool, áudio procedural.
- Mapa do Titã Invokar em níveis (`js/render/zones.js`, ref. `refs/mapa_invokar.webp`): a arena fica num platô
  (r 84 m) com 5 portões e rampas — Sul: Passagem Elevada (ponte com parapeitos) até as Arenas Abertas (−3 m), com rota
  inferior descendo ao Setor Inferior/Cânion (−16 m, rio e cachoeiras); Leste: Setor de Manutenção (hangares, estação de
  reparo); Nordeste: Núcleo de Energia (reator pulsante); Noroeste: Zona de Resfriamento (torres com ventoinhas,
  cachoeiras azuis); Oeste: Ruínas Mecânicas (−5 m). O nome da área aparece ao entrar nela. No combate contra o Titã
  os portões ficam lacrados por campos de energia. Cair no vazio devolve ao ponto de partida.
  Passarela Oeste: liga o lado sul das Ruínas (−5 m) ao lado oeste das Arenas Abertas (−3 m) por fora do cânion
  (trecho sul em leve subida + trecho leste, corrimão com colisão alta, pilares até o vale, pórticos nas pontas),
  fechando o circuito platô → ponte → terraço → passarela → ruínas → platô.
  Emboscada na passarela: uma vez por entrada no treino, no meio do trecho sul, 4 drones sobem do vão dos dois
  lados (à frente e atrás) e chegam atirando; o HUD mostra a emboscada em vermelho e repeli-la repara 15%.
  A guarda invisível dos corrimãos (1–4 m) segura o robô mas não bloqueia visão, mira nem projéteis.
  Deslizamento na rota inferior: uma vez por entrada no treino, ao descer a rampa do terraço para o cânion, a
  encosta leste cede e rochas caem sobre a rampa (uma em cada três mira a posição prevista do jogador, as outras
  caem à frente); cada queda é anunciada por um anel vermelho no chão 1,25 s antes, esquiva do dash e defesa valem.
  Chegar ao leito do cânion encerra o evento; descer sem ser atingido repara 15% (`js/game/rockfall.js`).
  Sobrecarga no Setor de Manutenção: reativar os dois terminais devolve a energia de uma vez e o piso do setor
  (20 placas) eletrifica em padrões — aleatório com a placa do jogador, xadrez alternado e onda de fileiras. Cada
  placa pisca em amarelo 1 s antes e dá choque (dano e calor) a quem pisa nela enquanto está viva; no ar não há
  choque. Desligar o disjuntor entre os hangares (INTERAGIR; a placa dele nunca eletrifica) encerra o evento:
  integridade +10% e energia cheia. Sair do setor isola a rede sem recompensa (`js/game/overload.js`).
- Vale e relevo: lago turquesa no vale, cachoeiras nas ilhas e nos drenos de metal do platô, névoa nas quedas e
  sobre a água; rochas em estratos sem frestas (`js/render/terrain.js`): agulhas na borda do platô e no vale,
  ilhas em mesa e cordilheira distante em duas camadas (maciços e agulhas altas na névoa).
- Objetivos das zonas (`js/game/missions.js`, no Treinamento): cada zona tem um objetivo, e os inimigos e objetos
  só aparecem quando o robô entra nela — Passagem Elevada: abater 2 drones; Arenas Abertas: derrubar 2 sentinelas de
  combate e 2 drones; Ruínas: 3 drones e 1 sentinela; Cânion: recuperar 3 células de energia (com 2 drones de guarda);
  Manutenção: reativar os 2 terminais dos hangares (INTERAGIR); Núcleo de Energia: destruir 3 capacitores instáveis
  (o reator volta a pulsar estável); Resfriamento: religar as 3 torres (as ventoinhas voltam a girar). Zona concluída
  repara 25% da integridade; as 7 asseguram o setor. O painel abaixo do radar mostra o objetivo e o progresso; o radar
  marca os alvos (losango dourado) e o caminho até a próxima zona (anel dourado: portão, ponte, rampa inferior,
  ou a passarela oeste quando é mais curta).
  Os drones das zonas mantêm a altura do jogador sobre vãos e pontes (não afundam no cânion).
- Cap. 12 (efeitos e áudio): distorção de calor/energia limitada a 4 fontes por quadro (saídas traseiras acima de 60 °C,
  núcleo em uso, carga do canhão, Invokar ventilando, explosões), desligada em "Baixo" e pela opção "Distorção de calor";
  servo contínuo cujo nível e afinação seguem a velocidade angular das articulações; timbre do reator por núcleo
  (Ignis estala, Cryon chia, Voltrix zumbido elétrico com tremolo, Aegiron zumbido grave, Nexoris pulso lento);
  prioridade de vozes (passos e servos pontuais cedem lugar acima de 70% do limite de 28 vozes).
- **HUD** conforme `refs/hud_batalha.webp`: HP, ENERGIA e TEMPERATURA (valor + texto de alerta) no canto superior esquerdo,
  pressão e condição das peças, armas 1–3 + TROCA, botões e radar no canto superior direito, mira, travamento,
  números de dano, avisos (energia/calor/pressão/recarga/sem alvo), barras dos inimigos. Sem botão de disparo separado e sem hotbar.
- **Controles de toque** multitoque com área livre de câmera, vibração, áreas seguras e reposicionamento salvo. O dash
  fica no botão; o gesto no joystick é opcional e vem desligado (quando ligado, exige o polegar parado no centro por
  140 ms antes do empurrão, para que tocar e empurrar para andar nunca dispare dash; saves antigos são migrados).
- **Giro no lugar (90°/180°)**: parado, um comando a mais de 50° da frente gira em duas fases — por 0,15 s só
  cabeça/sensores e tronco viram (tronco até ~57°, cabeça à frente dele), depois quadril e pés reposicionam com
  passos. Toque curto no joystick apenas gira; segurando (0,22 s) o robô gira e depois sai andando. Comando para
  a frente anda na hora. Em inversão correndo, o tronco também antecipa o giro enquanto o quadril freia.
- **Firmeza da locomoção**: girando o joystick ou mudando de direção bruscamente, o pé que fica fora do alcance da
  perna é o próximo a dar passo (cadência sobe em giro rápido) e a pelve cede no máximo 20% da perna — o corpo não
  desaba. Impactos leves (tiro de drone, choque do piso) acumulam desequilíbrio só até 90 e nunca derrubam; depois de
  um cambaleio há 1 s de firmeza contra novos cambaleios leves; o equilíbrio recupera 40/s após 0,35 s sem impacto.
- **Menus**: título, hangar (chassis, atributos e derivados, 5 núcleos, ordem das armas, módulos com orçamento 6 pontos/3 módulos),
  configurações (Gráficos, Controles, Câmera, Áudio, Acessibilidade, Dados), pausa, equipamento, manutenção
  (abrir placas → remover → instalar → soldar → testar → reiniciar), resultados, referências e créditos.
- **Treinamento**: 3 alvos hidráulicos (balançam, tombam e se reerguem) e drones sentinela opcionais (desligados por padrão; o painel
  "DRONES SENTINELA" ao lado do ponto de partida liga/desliga e a escolha fica salva), feitos de peças separadas
  (orbitam, mantêm linha de visão, sinalizam o disparo, atiram projéteis esquiváveis, caem e se desmontam em peças).
- Laço principal com simulação fixa de 60 Hz e renderização interpolada (opção 30 FPS), pausa ao perder foco,
  salvamento validado de equipamento, configurações e progresso.
- **Kit de interface do usuário** (`assets/ui`, 56 webp) aplicado ao HUD: molduras das barras com preenchimento recortado
  pelo valor (HP, energia, temperatura, pressão em segmentos), rótulos de estado (Normal/Atenção/Crítico/Esgotado,
  Cheia/Média/Baixa/Zerada, Fria/Normal/Alta/Crítica, Estável/Elevada/Sobrecarga), escudo e estabilidade, botões
  (ataque com estados normal/pressionado/bloqueado, pulo, dash, defesa, trava, interagir, troca), ícone da habilidade
  do núcleo, joystick com manopla e placas das armas. Retratos dos 9 chassis (`assets/retratos`) no HUD e no hangar.
- **Núcleos 3D** (`js/mech/cores3d.js`) refeitos a partir das referências: Ignis (câmaras de fogo, braços de
  fixação), Cryon (estrutura hexagonal, tanques com flocos, gelo), Voltrix (losango, capacitores, arcos elétricos),
  Aegiron (octógono, escudo, placas que travam), Nexoris (triângulo, centro suspenso, órbitas); mecanismos animados
  que se abrem com o impulso da habilidade.

- **Titã Invokar** (folha definitiva): quadrúpede de peças rígidas presas a 40 ossos (coluna segmentada, pescoço,
  cabeça com mandíbula articulada, cauda de 9 segmentos, 4 patas com IK), peças móveis com pivô próprio (garras,
  placas dorsais, radiadores deslizantes, escotilhas de mísseis, pétalas do núcleo).
  - Locomoção procedural: sequência lateral ao andar, pares diagonais no trote, pés plantados até a necessidade de
    passo, poeira/som/tremor no contato real, coluna flexiona na corrida, cauda como contrapeso, cabeça segue o alvo.
  - 10 ataques da folha com os quadros do guia (escalados pela fase): investida demolidora, golpe de garras,
    martelada sísmica (onda que pode ser pulada e é bloqueada por obstáculos), ondas de impacto (faixas seguras
    marcadas em azul), raio do núcleo (giro limitado, linha de visão), chuva de mísseis (áreas marcadas antes, uma
    lacuna de fuga), área de supressão (anel com limites legíveis), pilares de energia (espaços seguros entre eles),
    explosão do núcleo (aviso inequívoco, colunas protegem) e rugido de dominância. Salto como deslocamento.
  - 3 fases (70% e 35%): o dano não atravessa uma fase de uma vez; transição sinalizada, sem dano (só empurrão).
    Fase 2 abre radiadores; fase 3 expõe o núcleo. IA por distância, ângulo, linha de visão, temperatura,
    estabilidade, energia e histórico (evita repetir, janelas de resposta após cada ataque).
  - Calor (superaquecimento abre radiadores por 3,5 s; golpes Ignis aquecem; Cryon causa choque térmico),
    estabilidade (desestabilização de 4 s expõe núcleo e cabeça) e pontos fracos multiplicadores.
  - Colisores cinemáticos (tronco + patas) bloqueiam o jogador e empurram caixas; tiros usam só as esferas de dano.

## O que falta (próximas etapas)

Seguir a ordem da Bíblia de animações (`docs/BIBLIA_ANIMACOES_v1.txt`, cap. 26), um chassi por vez: Vanguard
(locomoção, combo desarmado, armas/recarga, defesa perfeita/contra, idle longo, emote e as finalizações
"Protocolo de Desativação" e "Protocolo Colossal", e a recuperação contextual de queda — chão, parede, rampa,
escada, destroços, perna danificada e rastejar sem apoio — estão em validação). Efeitos e áudio do cap. 12 entraram (ver acima); o mapa multinível do Titã foi montado a partir da vista aérea (faltam vistas ao nível do chão para os detalhes); validação jogada à mão do equilíbrio do boss (os números de dano,
tempos e velocidades são propostas iniciais). Os outros 7 chassis só depois de todo o conteúdo do guia.

## Testes

```bash
# testes de unidade (matemática da autocolisão; física de corpos: repouso sem deriva, pilha de caixas, atrito, tombamento)
node --import ./tests/three-loader.mjs --test tests/*.test.mjs
# autocolisão no navegador (Playwright + Chromium): sequência com todas as ações, correção ligada (1) ou desligada (0)
node tools/selfcol_test.mjs 1
node tools/selfcol_test.mjs 0
# fumaça do jogo completo (index.html): título, hangar, configurações, treinamento, entrada, pausa; capturas no diretório
node tools/smoke.mjs /tmp/robotico_smoke
node tools/smoke.mjs /tmp/robotico_smoke --touch
# Titã Invokar: força os 10 ataques (com o jogador na área e na rota de fuga), fases, desestabilização,
# superaquecimento, morte/resultados e 60 s de IA; JSON no stdout e capturas no diretório
node tools/bosstest.mjs /tmp/robotico_boss
# controles e animação no jogo completo com toques reais (CDP multitoque) e teclado: trava de mira + joystick
# (frente/lados/trás, encostado no alvo, drone acima), pernas após dash (botão, gesto, travado, no ar, seguidos),
# ações em movimento, empurrar a pilha de caixas, movimentação (giro do joystick, tocar para andar sem dash, rajada de
# impactos leves), giro 180 no lugar e resolução adaptativa. ONLY=lock,dash,actions,props,movimento,giro180,quality
node tools/controltest.mjs /tmp/robotico_controles
# validação de animações sem efeitos (cenário neutro, câmera side|front|back|q34, roteiros repetíveis):
#   tools/animview.html?clip=andar|correr|arranque_frenagem|giro_90|giro_180|strafe_mira|recuo_mira|diagonal|salto|dash_4|defesa|idle&cam=side
# visualizador do modelo do boss (vistas e poses): tools/bossview.html?grid=1  ·  ?pose=open|roar|rear|claw|walk
```

## Estrutura

```
js/core      matemática, registro de assets, save
js/boss      Titã Invokar: modelo, rig/IK quadrúpede, entidade (IA, ataques, fases)
js/data      chassis, núcleos, armas, módulos
js/physics   mundo físico e ragdoll
js/mech      rig (API de membros), limbs/ (módulos de membro), models/ (montagem), animador, animador, IK, autocolisão, armas 3D, mecanismos
js/game      ator (robô), sistemas internos, combate, núcleos, câmera, entrada, áudio, alvos e drones
js/ui        HUD, controles de toque, menus, ícones, kit de interface (kit.js)
js/main.js   laço principal e roteamento de eventos
js/render    renderizador, arena, efeitos visuais
tools        bancadas de teste e scripts de captura/medição
vendor       Three.js r170 e addons (cópia local)
refs         folhas de referência aprovadas (Vanguard v3 por peça, 5 núcleos, mapa do Invokar)
docs         guia mestre, bíblia de animações, registro de animações do Vanguard, renders
assets       kit de interface e retratos enviados pelo usuário (webp)
```
