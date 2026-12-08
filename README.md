# OVERDRIVE

Jogo de corrida 3D original (HTML5 + WebGL2 + Three.js) focado em drift técnico, velocidade e preparação. Funciona offline, sem build, em PC e celular (paisagem).

## Como rodar

```bash
npm start          # servidor estático em http://localhost:8080
npm test           # 255 testes automatizados (física, suspensão, aero, pista, drift, saves, personagens, animações dos guias)
```

Módulos ES exigem `http://` (abrir o `index.html` direto do disco não funciona). Qualquer servidor estático serve.

## APK Android

O APK pronto fica em `dist/OVERDRIVE-<versão>-debug.apk` (anexado aos releases/arquivos do projeto; não é versionado no git).
Para gerar de novo (Capacitor 7 + Android SDK 35 + JDK 21):

```bash
npm install
export ANDROID_HOME=/caminho/android-sdk   # ou crie android/local.properties com sdk.dir=...
npm run android:apk                        # copia o jogo para www/, sincroniza e roda ./gradlew assembleDebug
# saída: android/app/build/outputs/apk/debug/app-debug.apk
```

O app abre em paisagem, tela cheia imersiva, mantém a tela ligada e libera áudio sem gesto extra. O ícone é o emblema OVERDRIVE fornecido pelo autor (ícone adaptativo com fundo #0A1230). O APK de depuração é assinado com a chave de debug padrão — serve para instalar direto no aparelho (habilite "instalar apps de fontes desconhecidas"). Para publicar na loja é preciso gerar um build de release assinado com sua própria keystore.

## Artes

Fundos (menu, carregamento, garagem), artes dos cartões de modo e os 10 ícones de peças foram gerados com SpriteCook para este projeto (`assets/art`, `assets/icons`). Os carros das artes são genéricos/fictícios, sem marcas. O ícone do app (`assets/icon-*.png`, `assets/logo-badge.png`) é a arte enviada pelo autor.

## Controles

| Ação | Teclado | Gamepad |
|---|---|---|
| Acelerar / Frear-ré | W / S (setas) | RT / LT |
| Direção | A / D (setas) | Analógico esquerdo |
| Freio de mão | Espaço | A |
| Nitro | Shift / N | X |
| Embreagem (clutch kick) | C | B |
| Marchas (ativa câmbio manual) | Q / E | LB / RB |
| Modo da fabricante | M | L3 / R3 |
| Tração FWD/RWD/AWD (CELESTE) | T | — |
| Ligar o motor no grid | I (botão MOTOR) | — |
| Câmera / olhar para trás | V / B | Y |
| Reposicionar / Pausa | R / Esc | Select / Start |

Teclas remapeáveis em Configurações → Controles. No celular: **volante na tela** (gire com o dedo; volta ao centro ao soltar; giro ajustável), **pedais analógicos** (a força depende da altura do dedo no pedal), setas ou giroscópio. Pausa → **Modo foto** (câmera livre, lentes, salvar imagem).

Dirigibilidade testada em todos os carros até a velocidade máxima: [`docs/DIRIGIBILIDADE_relatorio.md`](docs/DIRIGIBILIDADE_relatorio.md).

## O que está implementado

- **Física** (`js/physics`): corpo rígido 6DOF a 120 Hz fixos (60 Hz no modo econômico) com interpolação visual; suspensão raycast por roda (mola, amortecedor compressão/retorno com faixas lenta/rápida, batente progressivo, barras estabilizadoras, pré-carga); pneus com curva de pico e queda, elipse de atrito, sensibilidade à carga, relaxação, temperatura, pressão e compostos; motor com curva de torque, turbo com lag e válvula de alívio, embreagem por fricção implícita (clutch kick), câmbio auto/manual, diferencial aberto/autoblocante/soldado, FWD/RWD/AWD; freios com balanço, temperatura e fadiga; ABS/TCS/estabilidade/assistência de contraesterço configuráveis; arrasto `0,5·ρ·CdA·v²`, carga aerodinâmica por eixo, asa ativa com freio aerodinâmico; Ackermann, convergência, cambagem estática/dinâmica e cáster; nitro limitado.
- **Carros** (`js/render/carModel.js`): 5 plataformas fictícias com proporções e comportamento próprios — Atlas Mille Turbo (hatch BR), Grandal SS6 4.1 (cupê clássico, eixo rígido), Kaze Sora RS (JDM drift), Corvara Taurion V10 (supercarro AWD), Aurex Tempesta W16 (hipercarro). Carroceria gerada por loft de seções com caixas de roda recortadas, vidros/colunas por região, linhas de painel e maçanetas, faróis/lanternas/grades/placas projetados na superfície (decalques), rodas com raios extrudados, pneus com banda e flanco, discos que aquecem, pinças, molas/amortecedores e braços animados pela física, interior, retrovisores, escapes, difusores, asa ativa animada, chamas de nitro.
- **Pistas** (spline com largura, elevação, inclinação transversal, zebras, linha ideal e velocidade-alvo para a IA):
  - **Distrito Neon** (3,6 km, noite): cidade com prédios iluminados, letreiros, muros com neon, túnel, viaduto, postes e poças de luz.
  - **Deserto Rubro** (3,8 km, entardecer): terreno de dunas, cânion de rocha vermelha, mesetas no horizonte, cactos, rochas e arbustos; areia fofa fora do asfalto (aderência 0,58).
  - **Serra Verde** (2,2 km, tarde): estrada de serra com 40 m de desnível e grampos, pinheiros e árvores de copa, montanhas, guard-rails e grama fora da pista.
  Cada cenário tem céu, névoa, luz do sol, reflexos e sombras próprios, e é montado sob demanda (o anterior é liberado da memória).
- **Modos**: corrida em circuito (até 7 rivais com 6 perfis de IA usando a mesma física), drift solo (ângulo, velocidade, transições, proximidade do muro, cadeia e anti-exploração), contra-relógio e treino livre.
- **Garagem/oficina**: peças por nível (motor, turbo, transmissão, freios, peso, suspensão, aero, nitro, pneus, diferencial) com prévia, comparação medida e instalação transacional com rollback; ajustes com unidades, faixa, valor original e valores derivados (N/mm, N·s/m, afundamento, Ackermann, carga aero); pintura (8 acabamentos, faixas, número, rodas, pinças, neon, película); dinamômetro e testes medidos (0–100, 0–200, 402 m, final, 100–0, g lateral); presets.
- **Classe/PI e especializações** calculadas a partir dos testes físicos, não de etiquetas.
- **Áudio**: motor sintetizado por camadas de RPM/carga, turbo, estouros, pneus, vento, nitro, rival com Doppler; **trilha sonora** com as 5 faixas do projeto em `assets/music/` tocando em ordem aleatória (volume e próxima faixa em Configurações → Áudio).
- **Persistência**: save local versionado com migração, backup automático, exportação/importação.

## Vitrine (menu, garagem, concessionária)

Estúdio escuro sem luminárias de teto (`js/render/showroom.js`): piso espelhado com reflexo real e desfocado do carro (Reflector a meia resolução; desligado nas qualidades "baixo"/"muito baixo"), plataforma embutida com anel de LED, parede de painéis com frisos e sanca de LED, halo que fica sempre atrás do carro para recortar a silhueta, luz principal e contraluzes que acompanham a órbita da câmera, sombra de contato e poeira em suspensão. A cor de destaque da sala muda para a cor da fabricante do carro exibido (TEMPEST azul, Corvara vermelho, Aurex dourado…). O enquadramento é calculado pelo tamanho do carro e pelo espaço livre entre os painéis de cada tela (PC e celular). Nos menus o bloom é mais contido e a vinheta mais forte.

## DESORDEM — Apocalipse e Caçador (carros por componentes)

19ª fabricante (lobo negro do autor), com dois modelos montados por **componentes separados** sobre uma carroceria-base widebody (`js/render/kits/desordem.js`; vista explodida em `dev/showroom.html?cars=desordem_cacador&explode=0.6`):

- **Apocalipse** (1ª geração, R$ 2,8 mi, Lendária): Abyss Fang V8 MK I 9.0 com compressor — 1158 cv / 1522 N·m medidos, 1820 kg, sequencial 7, blindagem Symbiote MK I. Modo **Fúria Abissal** (12 s, até +15 %, entrada progressiva, exige nitro).
- **Caçador** (2ª geração, R$ 3,5 mi, Lendária): Abyss Fang V8 8.4 com compressor — 1253 cv / 1380 N·m medidos, 1580 kg, sequencial 8, aerofólio segmentado ativo (Predator Wings), rodas em garra, olhos predadores. Modo **Instinto do Caçador** (8 s, até +20 % com limite de torque, exige nitro).

Medido: Apocalipse 377 km/h e 0–300 em 16,4 s; Caçador 402 km/h e 0–300 em 15,3 s. O 0–100 (4,4 s / 4,7 s) fica acima das metas da ficha (3,0 s / 2,7 s) porque os dois são de tração traseira e patinam — a aderência não foi inflada. Detalhes, testes e pendências em [`docs/DESORDEM_relatorio.md`](docs/DESORDEM_relatorio.md).

## Identidade sonora

Áudio **100 % sintetizado** (Web Audio) com perfis por carro em `js/data/audioProfiles.js`: harmônicos de combustão (ignição = cilindros·RPM/120), três timbres por rotação com crossfade equal-power, carga × desaceleração, turbo/compressor só quando instalados, transientes, TEMPEST com trovões e relâmpagos (seco / longo / relâmpago) e DESORDEM com rosnado e uivo. Bancada offline em `dev/audiotest.html`. Relatório da TEMPEST rebalanceada e do áudio: [`docs/TEMPEST_AUDIO_relatorio.md`](docs/TEMPEST_AUDIO_relatorio.md).

## DNA das fabricantes e modos de desempenho

Cada uma das 18 fabricantes tem tecnologia, filosofia, divisão esportiva, pontos fortes e fraqueza (`js/data/dna.js`). Cada carro tem um **modo** (tecla **M**, botão **MODO** no toque, L3/R3 no controle) que muda parâmetros físicos reais por alguns segundos, com recarga e limite térmico — Street Boost (Atlas), Torque Reserve (Grandal), Drift Master (Kaze), Aero Attack (Corvara), Hyper Speed (Aurex) e Thunder Overdrive (TEMPEST, um mapa por modelo). Nenhum modo aumenta a aderência dos pneus; a IA usa as mesmas regras. Detalhes, medições e pendências em [`docs/DNA_relatorio.md`](docs/DNA_relatorio.md).

## Fabricantes e catálogo (56 carros, 21 fabricantes)

21 fabricantes fictícias (18 do guia + **DESORDEM**, **MINOGON** e **CELESTE**), com os símbolos enviados pelo autor (o emblema da CELESTE, asas e estrela, foi desenhado para o projeto). Todas têm carros:

- **10 originais** (Atlas Mille, Grandal SS6 4.1, Kaze Sora RS, Corvara Taurion V10, Aurex Tempesta W16, TEMPEST Trovoada/Estrondo/Exorcista, DESORDEM Apocalipse/Caçador). Números V2/V3 aplicados em `js/data/balanceV6.js` sem tocar na arte: Mille 135 cv, Sora RS com I6 2.5 turbo de 320 cv, Trovoada com V12 biturbo de 1850 cv.
- **39 do catálogo** (`js/data/catalog.js`): gerados das fichas V2, com as dimensões, portas, escapes, aerofólio e aro do *Manual de Modelagem Modular* (`js/data/modelManual.js`). As peças vêm da biblioteca reaproveitável `js/render/kits/common.js`: bagageiro, faróis auxiliares, estepe, canards, capô ventilado, tomada, compressor, para-barros, proteção inferior, dutos laterais, carenagem, splitter e gaiola.
- **V5**: DESORDEM **Desintegração** (V16 16.0 quadriturbo, 2000 cv) e MINOGON **Minotauro**, **Dragão** e **Brasa** (`js/data/cars_v5.js`, kits `js/render/kits/minogon.js`).
- **V6**: CELESTE **Golden Sky**, **Black Sky** e **Underworld** (`js/data/cars_v6.js`, kit `js/render/kits/celeste.js`, física `js/physics/celeste.js`):
  - **Tração FWD/RWD/AWD selecionável** (tecla **T** ou botão **4×4**);
  - Celestial Wings;
  - Golden Ascension;
  - Black Wind Cleaver;
  - Lamento das Almas (+35 % a cada 20 km);
  - Rejeição Infernal.

Todas as medições (potência, torque, 0–100, 0–200, máxima, frenagem, aceleração lateral e classe) estão em [`docs/medicoes.json`](docs/medicoes.json). Relatório da versão: [`docs/V5_V6_relatorio.md`](docs/V5_V6_relatorio.md).

## Personagens 3D — Humano, Híbrido e Fera (modelados em código)

Três formas do mesmo guerreiro, geradas 100% por código em Three.js (sem arquivos de modelo externos), no estilo low-poly facetado das artes de referência:

- **Humano** (`js/characters/biped.js`): armadura escura com frisos ciano luminosos e rachaduras vermelhas, ombreiras/braçais/joelheiras/grevas com espinhos, cristal no peito, cinto com emblema do cavalo, rosto esculpido (olhos ciano, cicatriz), cabelo raspado nas laterais com mechas e coque. 16 mil triângulos, 56 ossos (mandíbula, coque e 15 falanges por mão).
- **Híbrido**: mesma armadura, pele azul-violeta, chifres, orelhas pontudas, barba, presas, garras ciano nas mãos e pés de fera, aura e cauda de chamas animadas. 24 mil triângulos, 63 ossos (+ cauda com 6 segmentos e aura).
- **Fera** (`js/characters/beast.js`): quadrúpede com crina de chamas da cabeça à garupa, espinhos com rachaduras vermelhas, patas escuras com veias ciano e garras, boca com fileiras de dentes. 25 mil triângulos, 35 ossos.

Pele com pesos automáticos por distância aos ossos (juntas suaves), peças de armadura rígidas ou mescladas entre dois ossos, chamas com tremulação no shader. Animações (`js/characters/anim.js`), todas em ciclo ou com retorno ao repouso:
parado, andar, correr, ataque (socos jab/direto/gancho no humano; garras no híbrido; mordida na fera), golpe pesado, bote (fera), dano, rugido, pose de força, morte e transformação.

### Besta — humana, híbrida e completa

![Besta](docs/img/besta.png)

Mesmo estilo facetado e os mesmos esqueletos (logo, as mesmas animações), em `js/characters/besta.js`, com materiais do tema `besta` (esmalte branco, preto, vermelho; energia da fúria **branca e vermelha**, nunca fogo):

- **Humana**: peitoral branco com V preto e gema vermelha, colarinho preto, abdômen segmentado, ombreiras brancas em três lâminas com frisos vermelhos e aletas, braçais pretos com espinhos vermelhos, faixa vermelha na cintura com nó e pontas, fivela com gema, faldas, joelheiras e grevas brancas, botas com biqueira; cabelo prateado espetado com pontas vermelhas, olhos vermelhos e marcas vermelhas no rosto. 17 mil triângulos, 56 ossos.
- **Híbrida**: a mesma armadura + chifres vermelhos anelados, juba e barba brancas, presas, braços e mãos de pelo branco com garras de marfim, pés de fera e cauda branca com espinhos vermelhos. 21 mil triângulos, 63 ossos.
- **Completa** (segue a folha de referência frente/lado/costas): leão branco robusto, de peito fundo e postura larga; chifres vermelhos em crescente com anéis; placa de diamante branca com borda vermelha na testa, crista de espinhos brancos, sobrancelhas em V e olhos vermelho-amarelos; mandíbula aberta com presas; juba de cinco anéis de tufos facetados com mechas vermelhas; armaduras brancas com friso vermelho (peitoral em V, ombreiras com espinhos, placas dos quadris e da garupa); lâminas vermelhas ao longo da espinha e crista de energia; cauda cheia que sobe e se enrola, com franja vermelha por fora e chama na ponta; patas grossas com cotoveleiras de espinhos, braçadeiras vermelhas, boletos peludos e garras de marfim. 36 mil triângulos, 35 ossos (cabeça, pescoço, patas e cauda reposicionados para a silhueta leonina).

- **Visualizador:** `npm start` e abra `http://localhost:8080/dev/personagens.html`: escolha o personagem (Cavalo Demônio ou Besta) e a forma, botão **Transformar** (humana → híbrida → completa, com efeito de energia na cor do personagem), todas as animações, esqueleto, aramado e exportação.
- **Teste das animações dos guias V5.1** (painel à direita do visualizador; no celular, botão **🎬 Testes**): para cada personagem e forma, botões agrupados como nos dois guias — *Locomoção*, *Defesa e reações*, *Dash* (5), *Golpes físicos* (12 famílias, 16 golpes: A1/A2/A3, →/←/↑/↓ + Ataque, Ataque no ar, F1/F2/F3, →/←/↑/↓ + Forte, Forte no ar), *Especiais* (7, com os IDs FP-22-H/I/C e FP-16-H/I/C), *Transformação e despertar* (T_out 19 + T_in 20 ticks com troca de forma) e *Golpe fatal* (Cavalgada do Fim dos Mundos, 780 ticks; Extinção dos Soberanos, 840 ticks; nas formas bípedes a completa entra no tick 120). Linha do tempo com as fases preparação/ativo/recuperação nos ticks da ficha, eventos de contato (contato, área, investida, pouso, reação, rajada com pulsos, captura) e marcos do fatal; tocar/pausar, tick a tick, arrastar a linha do tempo, velocidade 0,1×–1×, repetir, **▶ todos** por seção, volumes de contato (hitboxes) e deslocamento do corpo (avanços, salto balístico e pouso). Clipes cozidos sob demanda a 60 quadros por segundo (um por tick) com IK: pés e patas apoiados não deslizam (`js/combat/plant.js` nas quadrúpedes). Código: `js/combat/guide.js` (catálogo e cozimento), `guide-panel.js` (painel), `poses-biped.js`, `poses-besta.js` e `poses-quad.js` (coreografias), `moves.js` e `moves-besta.js` (fichas).
- **Arquivos GLB** (malha + esqueleto + animações): `models/personagens/{humano,hibrido,fera,besta_humano,besta_hibrido,besta_fera}.glb`. Para gerar de novo: `node --import ./tests/register.mjs tools/export-characters.mjs`.

## Rally Chaos ONLINE (v0.21)

- Aba **ONLINE** do Rally Chaos: **Criar sala** gera um código de 5 letras (botão Enviar convite / Copiar); o amigo digita o código em **Entrar** e cai na sala. Até 8 jogadores; as vagas restantes viram IA. O anfitrião define as regras (as da aba OFFLINE: modalidade, duração, veículos, dificuldade, eventos) e toca **Iniciar partida**. Cada jogador usa o próprio carro e armas.
- Funcionamento: o **anfitrião** processa a partida (IA, armas, projéteis, dano, pontos, eventos, chefe, reaparecimento); cada **convidado** dirige o próprio carro no aparelho dele (sem atraso na direção) e envia posição, gatilhos e mira ~20×/s; o anfitrião envia o estado de todos ~15×/s (≈ 18 kB/s com 8 carros). Drift/saltos medidos pelo convidado passam por teto no anfitrião.
- Quem sai vira IA; se o anfitrião sair, a partida termina. No fim, o anfitrião toca **Jogar de novo** e todos entram na revanche. Online a partida não pausa. Eventos online: zona, caça ao líder e tempestade (corrida improvisada e comboio só no offline). Em equipes, os jogadores são distribuídos alternadamente entre os dois times.
- HUD do Rally Chaos ajustado para celular deitado (telas baixas): botão FOGO ao lado dos pedais, armas abaixo do minimapa, nada sobreposto.

## Drift até 90° pelo volante (v0.20)

- Com a assistência de drift em **Arcade** (padrão) ou **Iniciante**, o ângulo do drift agora segue o volante: centralizado ≈ 20–40°, metade ≈ 50–65°, **volante todo ≈ 80–90°** em baixa velocidade. O teto cai com a velocidade (≈ 60° a 100 km/h, ≈ 45° acima de 150 km/h) para o carro não atravessar de lado em alta.
- Quanto maior o ângulo, mais fechada a curva: o carro é puxado para dentro e mantém o embalo com o acelerador. Carros fracos de tração dianteira perdem velocidade e fazem um pivô.
- Contraesterço tira do drift em ≈ 1 s. O controle usa o ângulo real (−180..180°), então o carro não passa de 90° nem roda.
- Pontuação de drift: a cadeia não quebra de lado a 90°; os pontos continuam contando o ângulo até 75°.
- Medições (Tempest Trovoada, 40 km/h, ângulo médio do drift / raio mínimo da curva): volante 0 → 42° / 21 m; metade → 65° / 10 m; todo → 81° / 6 m. Volta no Distrito Neon sem mudança (direção normal não foi afetada). No modo **Profissional** e na IA nada muda.

## Correção: telas cortadas no celular (v0.19.1)

- Em celulares deitados (tela baixa), a tela do Rally Chaos cortava a parte de baixo e não rolava, então o botão **Entrar no Território do Caos** ficava inacessível. Agora a tela rola e o botão fica fixo no rodapé, sempre visível.
- A tela Online tinha o mesmo defeito (botões **Criar sala** / **Entrar com código**); corrigida do mesmo jeito.

## Rally Chaos OFFLINE completo (v0.19)

- A tela do Rally Chaos agora tem duas abas: **OFFLINE** (contra a IA, completo) e **ONLINE** (próxima etapa, ainda "em breve").
- **Comboio inimigo:** 3 blindados (vida 1400, torreta + minas) atravessam a arena entre dois pontos por até 90 s; cada um destruído vale +500 (teto 1500). Não entram no ranking e somem no fim do evento.
- **Música rock dinâmica** sintetizada (bateria, baixo, guitarra distorcida, solo): as camadas entram com o combo, inimigos perto, vida baixa e chefe. Pode ser desligada na tela do modo.
- **Arena com pontos de referência:** Arco do Caos, agulhas de pedra, Morro do Vigia, Cratera Gigante e Parque de Saltos; faixa com o nome da região ao entrar e marcas no minimapa. Vegetação (cactos, arbustos, árvores secas) e rochas com formato mais natural.

## ECLIPSE PULSAR — veículo 58 (v0.18)

- **Eclipse Pulsar** (`eclipse_pulsar`, classe X, Mítica): **Dual Core** — dois V8 7.4 biturbo, um por eixo, com rotação, temperatura e integridade próprias (3280 cv / 4950 N·m combinados), AWD e 9 marchas sincronizadas.
- Habilidades: **Pulsar Burst** (botão BURST / tecla T, +25 % por 3 s, carga por condução), **Twin Nitro** (toque = traseiro +15 % ou dianteiro +10 %; segundo toque = sincronizado +25 %) e **Supernova** (Overdrive M, pico +45 %, 450 km/h temporários). Estabilizadores traseiros retráteis animados.
- Medido: 0–100 2,62 s, 0–300 7,79 s, 425 km/h (450 na Supernova); paridade de voltas na classe X −1,58 % em média. Detalhes e divergências: `docs/pulsar_relatorio.md`.

## Rally Chaos — Território do Caos (v0.17)

- Novo modo **separado** (menu › Rally Chaos): combate veicular arcade em campo aberto de **5 × 5 km** gerado por semente fixa (terra, areia com dunas, cascalho, rocha, gramado seco; crateras, rampas naturais, ~2800 rochas — 706 com colisor —, montanhas na borda, 4 suprimentos), com streaming por setores de 250 m.
- Modalidades: todos contra todos, equipes 4×4, sobrevivência, caça ao chefe e modo livre; 5/10/15 min ou sem limite; 8 a 32 veículos.
- 8 armas **fictícias** com os parâmetros da ficha (munição, recarga, calor, teto de dano/s), vida 1000 com zonas de dano, pontuação com combo e regras anti-abuso, IA de combate com estados e as mesmas regras do jogador, eventos e chefe com fases.
- Controles: mouse/F dispara, G secundária, R recarrega, Tab troca alvo; controle RB/LB; celular FOGO/SEC/ALVO.
- Detalhes, medições e o que não foi feito (multijogador online): `docs/rally_chaos_relatorio.md`.

## Economia revisada (v0.16)

- **Preços:** carros até R$ 100 mil continuam iguais; acima disso a curva foi comprimida (`economyPrice` em `js/data/cars.js`). Ex.: R$ 200 mil → 155 mil, R$ 1,1 mi → 440 mil, R$ 2,8 mi → 790 mil, R$ 9,8 mi → 1,715 mi. O custo das peças continua pela faixa do preço de ficha (`priceOrig`).
- **Bônus de classe nas recompensas** (corrida, drift e contra-relógio), pela classe medida do carro usado: D ×1 · C ×1,25 · B ×1,6 · A ×2,2 · S ×3 · S+ ×3,8 · X ×4,5. Vitória no Normal com 5 rivais: R$ 16.800 (D) até R$ 75.600 (X); no Lenda com 7 rivais, até ~R$ 165 mil. O resultado mostra o bônus aplicado. Os prêmios do Amistoso continuam os combinados (5k/4k/2,5k/1k e 10k/8k/5k/2k).

## ECLIPSE — veículo 57, seis rodas (v0.15)

- **ECLIPSE Chaos** (`eclipse_chaos`, classe X, Mítica): V8 6,8 L de 1920 cv e 3050 N·m, 1820 kg, sequencial de 8, **seis rodas em três eixos** com esterço nos três (70/15/30°, por um centro de rotação comum), **tração 6x4** nos dois eixos traseiros e **Chaos Balance** (drift até 85° com comando coerente; correção automática de guinada ao soltar o comando, iniciando em 0,28 s; 0,20 s no Overdrive **Caos Absoluto**, que dá +12 % de potência por 15 s).
- A física passou a aceitar N eixos (`car.axles`); os carros de quatro rodas continuam idênticos.
- Medições, comparação com os rivais X (+1,34 % de tempo de volta em média) e limitações: `docs/eclipse_relatorio.md`.

## Salas com código curto e modo para celular fraco (v0.14)

- **Online › Criar sala** gera um código de 5 letras (ex.: `K7QPX`) e o botão **Enviar convite** abre o compartilhamento (WhatsApp etc.). O amigo toca em **Online › Entrar com código**, digita as 5 letras e entra sozinho; o anfitrião vê a lista de jogadores e toca em **Iniciar corrida**. Dá para mudar pista/carro sem fechar a sala.
- A apresentação dos aparelhos usa a biblioteca **PeerJS** (MIT, em `js/vendor/peerjs/`) com o servidor público gratuito `0.peerjs.com`; a corrida em si continua direto entre os aparelhos (WebRTC). Se esse servidor estiver fora do ar, a opção **"Não conecta? Usar código longo"** mantém o método antigo, que não depende de servidor.
- Testado com duas janelas e um servidor PeerJS local (a rede deste ambiente de desenvolvimento não permite WebSocket para o servidor público). Sem TURN, algumas redes 4G restritas podem não conectar.
- **Qualidade › Mínimo (celular fraco):** resolução 0,45×, sem antisserrilhado (vale ao reabrir o jogo), sem sombras, brilho, desfoque e linhas de velocidade, desenho direto sem pós-processamento, limite de ~30 qps, física a 60 Hz, cenário com ~30% da vegetação/objetos, terreno mais simples, neblina mais densa com alcance de visão menor, carros rivais sempre simplificados e no máximo 3 rivais de IA. Medido no mesmo trecho: ~3,4× menos tempo por quadro e ~70% menos triângulos que o "Alto". Na primeira abertura num celular com ≤3 GB de RAM ou ≤4 núcleos o jogo já começa nesse modo.

## Amistoso, online P2P, tela dividida e Tríplice Fronteira (v0.13)

- **Modo Amistoso**, com duas variantes:

  | Variante | Carros | 1º | 2º | 3º | Demais |
  |---|---|---|---|---|---|
  | Todos liberados | qualquer carro, de fábrica | R$ 5.000 | R$ 4.000 | R$ 2.500 | R$ 1.000 |
  | Meus carros | os da sua garagem, com as peças | R$ 10.000 | R$ 8.000 | R$ 5.000 | R$ 2.000 |

  Dá para correr contra a IA ou online.
- **Online básico P2P (WebRTC)**, sem servidor:
  - O anfitrião toca em **ONLINE → Criar sala** e envia o código de convite por mensagem.
  - O convidado toca em **Entrar em sala**, cola o convite e devolve o código de resposta.
  - O anfitrião cola a resposta e inicia; é possível convidar vários jogadores.
  - Pista, voltas e variante são as do anfitrião.
  - Os jogadores remotos aparecem como fantasmas (sem colisão), com a posição enviada a ~15 Hz.
  - Cada aparelho paga o próprio prêmio pela posição de chegada.
  - Limite: sem servidor TURN, algumas redes (NAT simétrico, alguns 4G) não conectam.
- **Tela dividida**: com 2 controles, escolha "Jogadores: 2" na seleção de corrida.
  - O jogador 2 usa o último controle conectado e escolhe o próprio carro.
  - A tela divide em cima/embaixo, cada metade com seu HUD.
  - Sem pós-processamento nesse modo, para manter o FPS.
- **Pista Tríplice Fronteira** (~6,9 km), com três biomas:
  - **Deserto**: dunas, rampas de salto e asfalto com areia.
  - **Gelo**: aderência 0,6 e S de drift.
  - **Floresta**: morros, rampa e trecho rápido com radar.
  - Desafios mostrados no resultado: maior salto (deserto), drift no gelo e velocidade no radar.
- **Drift**: o Arcade volta a ser o padrão, com ~30° sustentados.
  - Durante o drift, a trajetória é puxada para o centro da curva, então o carro desliza menos para fora, rumo ao muro.
  - Ângulo travado em ~45°.
  - Acima de ~120 km/h, o drift só começa com o freio de mão.
- **Botões de toque**: coluna FM/NITRO/MODO com a altura dos pedais, painel do modo acima do grupo da direita, velocímetro compacto no centro.

## Rivais e dificuldade (v0.12.5)

- **Escolha dos rivais:** pelo desempenho real do seu carro (potência/massa, com as peças instaladas), e não pela ordem do catálogo. Nunca entram carros muito mais rápidos que o alvo da dificuldade; faltando candidatos, o grid é completado com o seu próprio carro.
- **Dificuldade:** age só nas decisões da IA (velocidade nas curvas e uso do acelerador), sem bônus de física.

| Dificuldade | Rivais | Ritmo da IA | Largada |
|---|---|---|---|
| Fácil | ~20 % mais fracos | ~17 % mais lenta que uma volta perfeita | 2º lugar |
| Normal | ~8 % mais fracos | ~8 % mais lenta | meio do grid |
| Difícil | equivalentes | ~2–3 % mais lenta | atrás |
| Lenda | ~5 % mais fortes | volta perfeita | atrás |

- **Folga no Fácil e no Normal:** um rival muito à frente alivia o ritmo nas curvas. Não há o contrário: rival atrás não ganha velocidade extra.

## Peças que aparecem no carro (v0.12.4)

- **Troca de motor** (garagem → Desempenho): I6 3.0 biturbo, V8 6.2 com compressor, V10 5.2, V12 6.5 e W16 8.0 quadriturbo.
  - Muda curva, potência, massa, indução e o som.
  - Motor maior que o cofre original: **a chapa do capô é recortada** (ou a tampa traseira, nos carros de motor central). O motor fica **dentro** do cofre, que é escuro e tem paredes, e só a admissão passa um pouco pela abertura.
  - Peças à mostra por motor: tampas de válvulas por arquitetura; cornetas cromadas no aspirado; blower com borboletas no compressor; turbinas e tubulação no turbo.
  - Na garagem, ⬆ indica "aparente".
- **Preparação do motor**: saídas de ar no capô (Sport+), pinos de capô (Extreme) e ponteiras maiores (Racing+).
- **Turbo médio ou maior**: intercooler aparente na grade.
- **Freios**: disco maior a cada nível; carbono-cerâmica no último.
- **Pneus**: a largura extra aparece nas rodas.
- **Redução de peso**: capô de carbono (Racing) e teto de carbono (Extreme).
- **Nitro**: dois cilindros azuis atrás dos bancos.
- **Pintura → Rodas**: 12 modelos de roda e aro original, +1" ou +2".
- Tudo aparece na prévia da garagem antes de comprar e na corrida (peça `preparacao` no manifesto).
- Para ver no showroom de desenvolvimento: `dev/showroom.html?cars=atlas_mille&swap=2`.

## Grid de largada (v0.12.3)

Nas corridas, os carros ficam **10 segundos parados no grid com o motor desligado**.
- **Ligar o motor:** tecla **I** ou botão **MOTOR**. O motor de arranque gira ~0,9 s e o motor pega.
- **Provocar:** com o motor ligado, acelere em ponto morto. A embreagem fica aberta e o carro não anda.
- **Largar sem ligar:** quem chega ao "VAI!" com o motor desligado dá a partida só nessa hora e perde ~1 s.
- **IA:** liga os motores em momentos diferentes e dá aceleradas de provocação; você ouve o arranque dos rivais.
- **Test drive e modo livre:** começam direto, com o motor ligado.

## Sensação de velocidade (v0.12.2)

- **FOV** abre mais cedo (81° a 100 km/h, 96° a 200 km/h, até 114°), com a aceleração e mais forte no nitro.
- **Câmera** desce e se aproxima em alta velocidade, e vibra a partir de 90 km/h.
- **Desfoque radial** começa em 70 km/h e é mais forte.
- **Linhas de velocidade** na periferia a partir de 150 km/h (desligáveis em Configurações).
- **Balizadores refletivos** a cada 15 m nas bordas de todas as pistas.
- **Vento** mais presente no áudio.
- **Celular sem fôlego:** se não aguentar 120 Hz de física, a corrida passa sozinha para 60 Hz para não rodar em câmera lenta.

## Carros por peças

Todo carro é montado em **peças nomeadas** (`peça:carroceria`, `chassi`, `caixas_de_roda`, `para_choque_dianteiro`, `farois`, `lanternas`, `retrovisores`, `vidros`, `escapamentos`, `difusor`, `aero`, `cockpit`, `kit` com um grupo por componente, `roda_DE/DD/TE/TD` e `suspensao`), seguindo as etapas P01–P16 do manual. Para refazer uma peça, ela é trocada sem mexer nas outras, e um carro semelhante reaproveita o mesmo molde (`model.template`) e as mesmas peças da biblioteca.

- Vista explodida: `dev/showroom.html?cars=<id>&parts=0.6`.
- Isolar peças: `dev/showroom.html?cars=<id>&only=carroceria+aero`.
- Manifesto de cada carro (peças, malhas, triângulos, materiais e caixas): `assets/vehicles/<id>/manifest.json`, gerado por `node tools/export-manifests.cjs`.

## Estabilidade e controle de drift

- O ESC amortece a deriva residual quando você solta o volante: o carro não fica "escorregando" em alta.
- Os limites de deriva diminuem com a velocidade.
- A TEMPEST tem **Storm Balance**:
  - vetorização de guinada;
  - **controle de drift** que segura o ângulo entre ~20° e 38° conforme o volante, sem cortar potência (indicador "CONTROLE DE DRIFT" no HUD).
  - O Caçador (Hunter Traction) e os CELESTE também têm o controle de drift.
- No Distrito Neon, a chicane e o S de drift foram abertos e alargados.
- Paridade dos especiais medida com voltas da IA em 3 pistas (`node tools/parity.mjs`). Classes S e S+ dentro de 2 %; na X, Trovoada a 2,4 % e Desintegração a 4,4 %. Caçador, Trovoada e Desintegração usam pneu slick de pista, que piora na chuva.
- Bancada: [`docs/DIRIGIBILIDADE_relatorio.md`](docs/DIRIGIBILIDADE_relatorio.md) e [`docs/V5_V6_relatorio.md`](docs/V5_V6_relatorio.md).

Origem das artes: símbolos das fabricantes = imagens do autor; decalque do Kirin nas portas da TEMPEST gerado no SpriteCook (`kirin_decal.webp`); fundos/ícones/artes de pista gerados no SpriteCook para o projeto. Nenhum nome ou símbolo foi verificado juridicamente.

## Limitações conhecidas (declaradas)

- Online: amistoso P2P básico, sem servidor autoritativo, ranking ou anticheat. Os jogadores remotos não colidem.
- Três pistas (cidade, deserto, serra); horário fixo por pista. Porto industrial, litoral, aeroporto e tráfego: pendentes. Chuva reduz aderência e adiciona gotas, sem spray por roda.
- Catálogo de 56 carros. Os carros do catálogo usam carrocerias procedurais escaladas de moldes (sem malhas GLB/PBR próprias nem portas/capô móveis). A física e as metas divergem em vários 0–100 de tração traseira e nas velocidades finais dos especiais V5/V6 (ver relatório).
- Suspensão raycast sem massa não suspensa como grau de liberdade; eixo rígido modelado por cambagem acoplada e centro de rolagem alto; centro de rolagem aplicado como altura da força lateral.
- Danos apenas numéricos (sem deformação visual); replay, foto, tandem/drift da IA, editor de envelopamento por camadas, editor de posição dos botões de toque, vista explodida e animações de instalação: pendentes.
- Fonte OVERDRIVE VECTOR não foi criada; usa-se fallback do sistema.
- Desempenho medido apenas em renderização por software (headless); não houve teste em Android físico.
