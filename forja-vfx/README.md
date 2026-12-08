# Forja VFX Studio — Etapas 1 e 3

Editor de efeitos visuais 3D para jogos, em HTML + JavaScript modular + Three.js (r170, WebGL 2), com prévia em tempo real. Funciona **offline**: todas as dependências estão em `libs/`, sem CDN.

## Como abrir

**Arquivo único (mais simples):** abra `standalone/forja-vfx.html` com duas cliques no navegador (Chrome, Edge, Firefox ou o navegador do Android). Ele tem todo o editor e a Three.js embutidos; não precisa de servidor nem de internet.

**Código modular (para desenvolver):** módulos ES exigem `http://`, então use o servidor local:

```bash
cd forja-vfx
npm start                 # http://localhost:8090
npm test                  # 20 testes de simulação, presets e importação/exportação (Node, sem navegador)
npm install               # só para os comandos abaixo (instala o esbuild)
npm run build:standalone  # regera standalone/forja-vfx.html a partir de src/
npm run test:browser      # teste de ponta a ponta no Chromium (precisa do Playwright)
```

## Uso

1. Escolha um efeito na **biblioteca** (painel esquerdo). Ele carrega uma cópia editável.
2. Selecione uma **camada** e ajuste as **propriedades** (painel direito). Os controles mostram só o que se aplica ao tipo; o resto fica em **Avançado**.
3. Use **+ Camada** para somar qualquer um dos 9 tipos de camada ao efeito.
4. Teste na **linha do tempo**: reproduzir, pausar, reiniciar, loop e arrastar o cursor (scrub).
5. **Salvar** gera um arquivo `.forja.json`; **Abrir** lê esse arquivo de volta.

Câmera: arrastar orbita; roda do mouse ou pinça aproxima; botão direito ou dois dedos deslocam. Atalhos: `Espaço` reproduz ou pausa, `Home` volta ao início, `Ctrl+S` salva, `Esc` fecha as gavetas e tira a seleção.

No celular deitado, os painéis laterais viram gavetas (botões ☰ e ajustes na barra superior), e o viewport fica com o espaço central. Em telas de toque o editor começa sem bloom e com resolução 1×.

## O que já está pronto (Etapas 1 e 3)

| Área | Implementado |
|---|---|
| Interface | Tema grafite e ciano; barra superior (Novo, Abrir, Salvar, Configurações); biblioteca com busca e categorias; lista de camadas (selecionar, ocultar, excluir, adicionar); painel de propriedades gerado pelo esquema; linha do tempo com régua, cursor e trilhas por camada. |
| Viewport | Piso com grade, iluminação neutra, manequim opcional, câmera orbital (mouse e toque), fundo claro ou escuro, marcadores dos pontos de emissão, enquadrar câmera, bloom opcional, contador de FPS, partículas vivas e draw calls. |
| Manequim | Corpo articulado portado de `corpo_base.html` (mesmas proporções e pivôs; mãos com dedos), com aparência neutra e cerca de 1,8 m. Pontos de ligação: cabeça, olhos, boca, peito, costas, cintura, mãos e pés. As caixas imóveis são unidas por material, o que reduz as draw calls. |
| Partículas | Pool fixo; emissores ponto, esfera, cone e caixa; emissão contínua ou em explosão (com repetição); vida, velocidade, direção (para cima, para baixo, para frente, radial, **para dentro**) e abertura, gravidade, arrasto, giro; gradiente de cor e de tamanho; formatos **brilho suave, faísca, fragmento, fumaça e gota**; mistura aditiva ou normal. |
| Aura | Cascas de chama em shader GLSL (ruído simplex, fresnel e recorte de línguas), pulsação e anel no chão. |
| Raios | Arcos subdivididos por deslocamento do ponto médio, com ramificações, núcleo claro e halo, faixas voltadas para a câmera, troca temporal (flicker) e anel no chão. Dois modos: ao redor do corpo ou radial a partir do ponto. |
| Chamas | Quadros que giram só no eixo vertical, com shader de fogo: línguas ascendentes que se soltam nas pontas, núcleo claro, corpo e ponta com cores próprias, tremulação. Chama única, anel ou fogueira. |
| Cristais | Cristais facetados (instâncias) que crescem do chão com atraso entre eles, brilho nas arestas, geada no chão e derretimento no fim. Anel, aglomerado ou espinhos radiais. |
| Fitas | Hélices calculadas na GPU (sem estado), voltadas para a câmera. Estilos água (reflexos correndo e espuma na borda), vento (traço fino) e energia. Abertura no topo para formar tornado. |
| Lava | Poça com relevo que borbulha, placas de crosta escura (Voronoi) sobre líquido incandescente, borda irregular; espalha no início e esfria no fim. Sem chamas. |
| Onda de choque | Anéis que se expandem e dissipam, cúpula de energia e clarão central; no chão ou de frente; repetição por intervalo. |
| Orbe de energia | Núcleo com plasma na superfície, halo, anéis orbitando em eixos diferentes e pulsação. |
| Tempo | Duração do efeito separada da vida das partículas; início e fim por camada; semente controlada. Voltar no tempo reconstrói a simulação desde o início em passos fixos de 1/60 s, então o scrub é previsível. |
| Arquivos | Projeto JSON versionado (`schemaVersion: 1`); a importação é validada (limite de 2 MB e de 32 camadas, valores corrigidos para o intervalo permitido, tipos desconhecidos ignorados com aviso, mensagens em português). |
| Robustez | Passo de tempo limitado; aba inativa não acumula tempo; perda do contexto WebGL avisa e tenta restaurar; falta de WebGL 2 mostra uma tela de erro clara; geometrias e materiais são liberados ao trocar de efeito. |

Presets funcionais (14), cada um com várias camadas editáveis e comportamento próprio:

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

## Testes realizados (com evidência)

- `npm test`: **20 de 20 passando**. Cobrem determinismo do gerador e da simulação, reconstrução após reset, taxa de emissão e vida, limite do pool, explosão e repetição, intervalo ativo, gravidade, saneamento de parâmetros, forma e tempo dos raios, ida e volta salvar/abrir, o JSON de exemplo do documento do projeto, mensagens de erro, normalização, nome de arquivo, a direção "para dentro", e se todos os presets são válidos, distintos e cobrem todos os tipos de camada.
- `npm run test:browser` (Chromium headless, WebGL por SwiftShader): **OK**. Verifica:
  - os três presets renderizam sem erro no console;
  - scrub idêntico depois de ir e voltar no tempo;
  - trocar a cor muda a imagem;
  - salvar e reabrir mantém os dados;
  - um JSON quebrado mostra uma mensagem clara;
  - adicionar, ocultar e excluir camadas funciona;
  - 70 trocas extras entre os 14 efeitos não aumentam geometrias, texturas nem programas de shader;
  - layout de celular deitado (Pixel 7) sem erros.
- Teste extra de memória: 6 rodadas pelos 14 presets (84 trocas). Geometrias (28), texturas (14) e programas de shader (16) ficaram estáveis.
- Cada efeito novo foi conferido isoladamente por captura de tela, num instante fixo da linha do tempo.
- `standalone/forja-vfx.html` aberto via `file://` com o navegador em modo offline: funciona, com **zero requisições externas**.

**Ainda não medido:** desempenho em aparelhos reais. O FPS mostrado nos testes vem de renderização por software (SwiftShader) e não representa PC nem Android. As metas de 30 FPS no Android de entrada e 60 no PC ainda precisam ser medidas em hardware real.

## Pendente (não implementado ainda)

- **Etapa 2:** desfazer e refazer; duplicar, renomear pela lista e reordenar camadas; arrastar início e fim das camadas na linha do tempo; rascunho automático no IndexedDB; keyframes (o campo existe no JSON, mas ainda é ignorado pelo motor).
- **Etapa 4:** runtime independente (`createEffect`, `play`, `update`, `setAnchor`, `stop`, `dispose`), exportação em ZIP e página de teste. O botão **Exportar** está desabilitado.
- **Etapa 5:** arena com alvo e colisão (o impacto hoje é posicionado à frente do manequim, sem colisão), trilhas presas a pontos móveis, rajadas (beam) entre origem e alvo, distorção de tela, perfis gráficos completos (hoje o "orçamento de partículas" só mostra um aviso ⚠), checkpoints de simulação para efeitos longos e otimização móvel medida em aparelho.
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
