# Forja VFX Studio — Etapas 1 e 3

Editor de efeitos visuais 3D para jogos, em HTML + JavaScript modular + Three.js (r170, WebGL 2), com prévia em tempo real. Funciona **offline**: todas as dependências estão em `libs/`, sem CDN.

## Como abrir

**Arquivo único (mais simples):** abra `standalone/forja-vfx.html` com duas cliques no navegador (Chrome, Edge, Firefox ou o navegador do Android). Ele tem todo o editor e a Three.js embutidos; não precisa de servidor nem de internet.

**Código modular (para desenvolver):** módulos ES exigem `http://`, então use o servidor local:

```bash
cd forja-vfx
npm start                 # http://localhost:8090
npm test                  # 23 testes de simulação, animações, presets e importação/exportação (Node, sem navegador)
npm install               # só para os comandos abaixo (instala o esbuild)
npm run build:standalone  # regera standalone/forja-vfx.html a partir de src/
npm run test:browser      # teste de ponta a ponta no Chromium (precisa do Playwright)
```

## Uso

1. Escolha um efeito na **biblioteca** (painel esquerdo). Ele carrega uma cópia editável.
   Os **golpes dos personagens do FrutoPerdido Arena** também estão na biblioteca, cada um como um efeito separado. Os chips Cavalo Demônio, Besta e Tigre Branco filtram por personagem, e as seções separam forma (humana ou híbrida) e tipo: especiais, despertar e golpe fatal, golpes físicos. A busca aceita várias palavras, por exemplo "tigre S3". Carregar um golpe cria um projeto com a animação no manequim, os efeitos da habilidade e a duração do golpe. Camadas do Forja podem ser somadas por cima.
2. Selecione uma **camada** e ajuste as **propriedades** (painel direito). Os controles mostram só o que se aplica ao tipo; o resto fica em **Avançado**.
3. Use **+ Camada** para somar qualquer um dos 13 tipos de camada ao efeito.
4. Escolha uma **animação do manequim** nos dois seletores ao lado do tempo. O primeiro escolhe o conjunto: as 36 do Forja (parado, soco, combo de socos, gancho, chute, chute giratório, chute machado, joelhada, voadora, rasteira giratória, golpe diagonal, estocada, corte horizontal, salto e esmagar o chão, pular, correr, defender, esquivar, lançar magia, carregar e disparar rajada, apontar e disparar, arremessar, empurrar e puxar à distância, invocar, despertar de poder, levitar, comemorar, provocar, acenar, reverência, receber golpe, cair e levantar, ofegante, andar, girar) ou as de um personagem do **FrutoPerdido Arena** (Cavalo Demônio, Besta ou Tigre Branco, forma humana ou híbrida, e os clipes de exibição). O segundo escolhe a animação. Camadas presas às mãos e pés acompanham o movimento. Nos golpes do jogo, a régua marca em vermelho o instante de contato, e os **efeitos das habilidades** do jogo tocam junto (dá para desligar no painel do efeito).
5. Teste na **linha do tempo**: reproduzir, pausar, reiniciar, loop e arrastar o cursor (scrub).
6. **Salvar** gera um arquivo `.forja.json`; **Abrir** lê esse arquivo de volta.

Câmera: arrastar orbita; roda do mouse ou pinça aproxima; botão direito ou dois dedos deslocam. Atalhos: `Espaço` reproduz ou pausa, `Home` volta ao início, `Ctrl+S` salva, `Esc` fecha as gavetas e tira a seleção.

Presets de golpes para a frente (rajada, soco, chute) abrem com a câmera em 3/4 de lado; o botão de enquadrar volta a essa vista.

No celular deitado, os painéis laterais viram gavetas (botões ☰ e ajustes na barra superior), e o viewport fica com o espaço central. Em telas de toque o editor começa sem bloom e com resolução 1×.

## O que já está pronto (Etapas 1 e 3)

| Área | Implementado |
|---|---|
| Interface | Tema grafite e ciano; barra superior (Novo, Abrir, Salvar, Configurações); biblioteca com busca e categorias; lista de camadas (selecionar, ocultar, excluir, adicionar); painel de propriedades gerado pelo esquema; linha do tempo com régua, cursor e trilhas por camada. |
| Viewport | Piso com grade, iluminação neutra, manequim opcional, câmera orbital (mouse e toque), fundo claro ou escuro, marcadores dos pontos de emissão, enquadrar câmera, bloom opcional, contador de FPS, partículas vivas e draw calls. |
| Manequim | Corpo articulado portado de `corpo_base.html` (mesmas proporções e pivôs; mãos com dedos), com aparência neutra e cerca de 1,8 m. Pontos de ligação: cabeça, olhos, boca, peito, costas, cintura, mãos, pés e **entre as mãos**. As caixas imóveis são unidas por material, o que reduz as draw calls. |
| Animações | 36 clipes por poses-chave (ombro, cotovelo, quadril, joelho, cintura, pescoço, inclinação do corpo, altura e giro). Nos agachamentos, o quadril desce o quanto as pernas encurtam, então os pés ficam no chão. A pose é função do tempo do efeito: o ciclo se ajusta para caber um número inteiro de vezes na duração, repete sem emenda no loop e o scrub continua previsível. A pose é aplicada antes de cada passo da simulação, então partículas e rastros presos à mão seguem o golpe. Fica salva no projeto (`animation`). |
| Animações do jogo | Cerca de 70 por conjunto, vindas do FrutoPerdido Arena 0.2.0: locomoção, defesa e reações, dashes, os 16 golpes físicos, os 7 especiais, partes da transformação e do golpe fatal, mais 10 clipes de exibição. Só os movimentos são usados; os corpos do jogo não entram. A pose do jogo é calculada no tick e convertida para as articulações do manequim, com o IK das pernas resolvido nas proporções dele e o avanço de cada golpe. Golpes tocam uma vez e seguram a pose final; se o efeito for mais curto que o golpe, a duração é estendida. Ficam salvas como `jogo:<personagem>:<forma>:<chave>` (por exemplo `jogo:cavalo:humano:A1`). Os arquivos originais ficam em `src/jogo/` e a ponte em `src/engine/game-anims.js`. |
| Efeitos das habilidades | O sistema de efeitos do jogo (`fx.js`) e as pistas de cada animação (`fx-cues.js`), usados como vieram. Cobre chamas azuis do Cavalo Demônio, energia branca e vermelha da Besta e metal celestial do Tigre Branco: fitas que seguem os membros, anéis e faíscas de contato, avisos de área, fissuras, erupções, poeira, pegadas, colunas, cones, feixes, crescentes de corte, selos, lâminas de solo e constelação. Os ossos que o jogo procura viram marcadores nas articulações do manequim. Os efeitos andam no passo de 1/60 s da simulação, com a semente do projeto, e o scrub é determinístico (conferido nas 365 animações). Enquanto eles estão na tela, o bloom usa os valores do jogo. Ficam salvos como `gameFx` no projeto. |
| Partículas | Pool fixo; emissores ponto, esfera, cone e caixa; emissão contínua ou em explosão (com repetição); vida, velocidade, direção (para cima, para baixo, para frente, radial, **para dentro**) e abertura, gravidade, arrasto, giro; gradiente de cor e de tamanho; formatos **brilho suave, faísca, fragmento, fumaça, gota e risco vertical (chuva)**; mistura aditiva ou normal. |
| Aura | Cascas de chama em shader GLSL (ruído simplex, fresnel e recorte de línguas), pulsação e anel no chão. |
| Raios | Arcos subdivididos por deslocamento do ponto médio, com ramificações, núcleo claro e halo, faixas voltadas para a câmera, troca temporal (flicker) e anel no chão. Dois modos: ao redor do corpo ou radial a partir do ponto. |
| Chamas | Quadros que giram só no eixo vertical, com shader de fogo: línguas ascendentes que se soltam nas pontas, núcleo claro, corpo e ponta com cores próprias, tremulação. Chama única, anel ou fogueira. |
| Cristais | Cristais facetados (instâncias) que crescem do chão com atraso entre eles, brilho nas arestas, geada no chão e derretimento no fim. Anel, aglomerado ou espinhos radiais. |
| Fitas | Hélices calculadas na GPU (sem estado), voltadas para a câmera. Estilos água (reflexos correndo e espuma na borda), vento (traço fino) e energia. Abertura no topo para formar tornado. |
| Lava | Poça com relevo que borbulha, placas de crosta escura (Voronoi) sobre líquido incandescente, borda irregular; espalha no início e esfria no fim. Sem chamas. |
| Onda de choque | Anéis que se expandem e dissipam, cúpula de energia e clarão central; no chão ou de frente; repetição por intervalo. |
| Orbe de energia | Núcleo com plasma na superfície, halo, anéis orbitando em eixos diferentes e pulsação. |
| Rastro | Faixa voltada para a câmera que guarda o caminho do ponto de ligação (até 2 s), com afinamento, gradiente da ponta à cauda e estilo brilho ou lâmina. |
| Rajada | Feixe cilíndrico que se estende a partir do ponto, com núcleo claro, energia correndo, largura pulsando, instabilidade e clarões na origem e na ponta; para frente, para cima ou para baixo. |
| Corte | Arco em crescente que varre o ângulo rapidamente e some deixando a cauda; plano horizontal, diagonal ou vertical; sentido, rotação, abertura e repetição. |
| Escudo | Esfera ou cúpula de hexágonos com borda brilhante, cintilação por célula, ondas de impacto de direções sorteadas pela semente, formação com leve rebote e dissolução célula a célula. |
| Tempo | Duração do efeito separada da vida das partículas; início e fim por camada; semente controlada. Voltar no tempo reconstrói a simulação desde o início em passos fixos de 1/60 s, então o scrub é previsível. |
| Arquivos | Projeto JSON versionado (`schemaVersion: 1`); a importação é validada (limite de 2 MB e de 32 camadas, valores corrigidos para o intervalo permitido, tipos desconhecidos ignorados com aviso, mensagens em português). |
| Robustez | Passo de tempo limitado; aba inativa não acumula tempo; perda do contexto WebGL avisa e tenta restaurar; falta de WebGL 2 mostra uma tela de erro clara; geometrias e materiais são liberados ao trocar de efeito. |

Presets funcionais (52), cada um com várias camadas editáveis e comportamento próprio:

| Preset | Camadas |
|---|---|
| Partículas | fonte de faíscas saindo da mão direita + poeira luminosa |
| Aura | aura dourada + brasas subindo |
| Raios | campo elétrico + arcos ramificados + faíscas |
| Fogo | anel de chamas + chama na mão + brasas + fumaça |
| Gelo | cristais brotando + fragmentos estilhaçados + névoa fria |
| Água | fitas de água em espiral + ondas no chão + gotas |
| Magma | poça de magma com crostas + respingos + brilho de calor (sem chamas) |
| Vento | correntes em fitas finas + partículas arrastadas |
| Energia | núcleo com halo e anéis + absorção (partículas convergindo) + descargas |
| Impacto | onda de choque com cúpula e clarão + fragmentos + faíscas + poeira (repete a cada 1,5 s) |
| Fumaça | coluna de fumaça densa |
| Tornado | funil de vento + detritos girando + poeira na base |
| Nevasca | flocos caindo de uma área acima do personagem |
| Cura | espiral de energia verde + aura suave + luzes |
| Rajada de energia | *lançar magia:* carga entre as mãos + partículas absorvidas + feixe + onda do disparo |
| Corte de lâmina | *golpe diagonal:* arco do corte + rastro na mão + faíscas |
| Soco flamejante | *soco:* punho em chamas + rastro de fogo + onda de impacto + brasas |
| Chute de vento | *chute:* rastro no pé + lufada + correntes de ar + poeira |
| Giro de lâminas | *girar:* rastros nas duas mãos + vento em volta + poeira |
| Escudo | barreira de hexágonos com impactos + onda de formação + partículas de luz |
| Vórtice gravitacional | núcleo violeta + disco em espiral + matéria sugada |
| Veneno | poça tóxica + vapor verde + bolhas |
| Chuva | *andar:* chuva em riscos + ondulações no chão + névoa baixa |
| Despertar de poder | *despertar:* aura dourada + raios + onda no chão + pedras subindo |
| Combo relâmpago | *combo de socos:* rastros elétricos nas duas mãos + onda em cada acerto + estalo de raios e faíscas no gancho |
| Gancho ascendente | *gancho:* punho carregado + rastro de fogo + coluna de energia para o alto + onda no chão + brasas |
| Chute tufão | *chute giratório:* rastro no pé + redemoinho de vento + anel no chão + poeira girando |
| Impacto sísmico | *salto e esmagar o chão:* rastro da queda + onda com cúpula + rochas saltando + terra rachada em brasa + poeira + cascalho |
| Rajada carregada | *carregar e disparar:* esfera de carga junto ao quadril + absorção + descargas + aura + feixe largo + onda do disparo |
| Raio do dedo | *apontar e disparar:* brilho na mão + feixe fino violeta + faíscas |
| Arremesso de fogo | *arremessar:* chama na mão + rastro + bolas de fogo que voam e explodem à frente + brasas + fumaça |
| Meditação celestial | *levitar:* espiral dourada + aura suave + luzes subindo + ondas lentas no chão |
| Fogos da vitória | *comemorar:* rastro do punho + fogos dourados e rosa + confete |
| Bloqueio de energia | *defender:* cúpula de hexágonos à frente + golpe recebido + faíscas |
| Esquiva sombria | *esquivar:* rastros violeta na cabeça e nas mãos + sopros de fumaça escura em cada esquiva |
| Choque elétrico | *receber golpe:* raios envolvendo o corpo + faíscas do peito + fio de fumaça |
| Queda pesada | *cair e levantar:* baque no chão + poeira + cascalho + aura ao levantar |
| Salto de vento | *pular:* anel do impulso + corrente de ar + poeira + onda do pouso |
| Corrida relâmpago | *correr:* rastros elétricos nos pés + faíscas a cada passada + raios no corpo |
| Machado de gelo | *chute machado:* rastro gelado no pé + névoa + espinhos de gelo à frente + onda + lascas |
| Joelhada explosiva | *joelhada:* rastro da perna + onda e clarão no contato + estilhaços |
| Voadora meteoro | *voadora:* pé em chamas + rastro de fogo + onda na decolagem + onda e poeira no pouso |
| Rasteira de areia | *rasteira giratória:* rastro do pé + varrida circular rente ao chão + areia + anel de vento |
| Estocada perfurante | *estocada:* rastro da mão + lança curta de luz + anel de ar |
| Meia-lua cortante | *corte horizontal:* rastro das mãos + arco horizontal vermelho + faíscas |
| Empurrão de força | *empurrar:* carga nas mãos + três ondas de força em sequência + jato de partículas |
| Puxão gravitacional | *puxar:* núcleo violeta à frente sugando partículas + energia correndo até as mãos |
| Invocação de cristais | *invocar:* aura + feixe ao céu + golpe no chão + anel de cristais |
| Grito de guerra | *provocar:* onda em cada batida no peito + aura de fúria + explosão no chão + brasas |
| Saudação estelar | *acenar:* rastro dourado da mão + brilho + chuva de estrelinhas |
| Reverência das pétalas | *reverência:* pétalas caindo + brisa + anel suave no chão |
| Exaustão | *ofegante:* vapor subindo das costas + sopro a cada respiração + gotas de suor |

## Testes realizados (com evidência)

- `npm test`: **23 de 23 passando**. Cobrem determinismo do gerador e da simulação, reconstrução após reset, taxa de emissão e vida, limite do pool, explosão e repetição, intervalo ativo, gravidade, saneamento de parâmetros, forma e tempo dos raios, ida e volta salvar/abrir, o JSON de exemplo do documento do projeto, mensagens de erro, normalização, nome de arquivo, a direção "para dentro", as animações (determinísticas e sem salto na emenda do loop em todas as durações testadas), a validação do campo `animation` (inclusive os identificadores `jogo:`), e se todos os presets são válidos, distintos e cobrem todos os tipos de camada.
- `npm run test:browser` (Chromium headless, WebGL por SwiftShader): **OK**. Verifica:
  - os três presets renderizam sem erro no console;
  - scrub idêntico depois de ir e voltar no tempo;
  - trocar a cor muda a imagem;
  - salvar e reabrir mantém os dados;
  - um JSON quebrado mostra uma mensagem clara;
  - adicionar, ocultar e excluir camadas funciona;
  - com a animação "girar", a mão muda de posição ao longo do tempo, o rastro sai idêntico depois de ir e voltar no tempo, e o seletor de animação grava no projeto;
  - com as animações do jogo: escolher o conjunto passa para a espera do personagem, o golpe A1 move a mão, o scrub é determinístico, o contato aparece na régua, os efeitos da habilidade aparecem, repetem iguais no scrub e somem ao desligar, o filtro do Tigre lista os golpes dele e carregar um golpe da biblioteca traz a animação e os efeitos, e voltar ao conjunto do Forja restaura "parado";
  - 70 trocas extras entre os 24 efeitos não aumentam geometrias, texturas nem programas de shader;
  - layout de celular deitado (Pixel 7) sem erros. O celular em pé foi conferido à parte: a barra de transporte quebra em duas linhas e nada passa da largura da tela.
- Teste extra de memória: 6 rodadas pelos 14 presets (84 trocas). Geometrias (28), texturas (14) e programas de shader (16) ficaram estáveis.
- Cada efeito e preset novo foi conferido isoladamente por captura de tela, num instante fixo da linha do tempo.
- `standalone/forja-vfx.html` aberto via `file://` com o navegador em modo offline: funciona, com **zero requisições externas**.

**Ainda não medido:** desempenho em aparelhos reais. O FPS mostrado nos testes vem de renderização por software (SwiftShader) e não representa PC nem Android. As metas de 30 FPS no Android de entrada e 60 no PC ainda precisam ser medidas em hardware real.

## Pendente (não implementado ainda)

- **Etapa 2:** desfazer e refazer; duplicar, renomear pela lista e reordenar camadas; arrastar início e fim das camadas na linha do tempo; rascunho automático no IndexedDB; keyframes (o campo existe no JSON, mas ainda é ignorado pelo motor).
- **Etapa 4:** runtime independente (`createEffect`, `play`, `update`, `setAnchor`, `stop`, `dispose`), exportação em ZIP e página de teste. O botão **Exportar** está desabilitado.
- **Etapa 5:** arena com alvo e colisão (o impacto hoje é posicionado à frente do manequim, sem colisão), rajadas (beam) entre origem e alvo (hoje o feixe vai numa direção fixa do mundo e não acompanha o giro do corpo), distorção de tela, perfis gráficos completos (hoje o "orçamento de partículas" só mostra um aviso ⚠), checkpoints de simulação para efeitos longos e otimização móvel medida em aparelho.
- **Animações:** são clipes fixos; não há editor de poses, mistura entre clipes, nem importação de animações (FBX/GLB). Das animações do jogo ficam de fora a forma completa (quadrúpede), os dedos, os pés, a mandíbula e a cauda. Os clipes de exibição não usam IK, então os pés podem deslizar um pouco. Dos efeitos ficam de fora o som, o tremor de câmera e a manifestação de Baihu no fatal do Tigre (que exige o corpo do tigre). Eles também não são editáveis: não viram camadas. Deitado, o manequim é erguido para não atravessar o chão, porque é mais grosso que os corpos do jogo.
- **Etapas 6 e 7:** editor de nós, shaders avançados, captura em PNG/WEBM, GLB e empacotamento Android (APK exige Android SDK/Gradle e compilação real).

## Organização

```
index.html                editor (versão modular)
standalone/forja-vfx.html editor em arquivo único (gerado)
src/editor/               interface, estado, propriedades, linha do tempo, CSS
src/engine/               viewport, manequim, simulação, gerador de raios, camadas e shaders
src/io/                   formato do projeto e validação
assets/presets/           biblioteca de presets
libs/three/               Three.js r170 + OrbitControls e pós-processamento (licença MIT)
tests/                    testes Node e de navegador
tools/                    servidor local e build do arquivo único
```

O motor (`src/engine`) não depende da interface. A simulação (`particle-sim.js`), os raios (`lightning-gen.js`), os tipos de camada e a validação são módulos puros, testados no Node, e servirão de base para o runtime da Etapa 4.
