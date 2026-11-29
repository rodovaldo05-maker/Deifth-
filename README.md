# OVERDRIVE

Jogo de corrida 3D original (HTML5 + WebGL2 + Three.js) focado em drift técnico, velocidade e preparação. Funciona offline, sem build, em PC e celular (paisagem).

## Como rodar

```bash
npm start          # servidor estático em http://localhost:8080
npm test           # 71 testes automatizados (física, suspensão, aero, pista, drift, saves)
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
| Câmera / olhar para trás | V / B | Y |
| Reposicionar / Pausa | R / Esc | Select / Start |

Teclas remapeáveis em Configurações → Controles. No celular: botões multitoque (pointerId) ou giroscópio.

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

## DESORDEM Apocalipse (carro por componentes)

19ª fabricante, criada a partir do logotipo do lobo e da folha de referência do autor. O Apocalipse é montado em duas camadas:

1. **Carroceria-base** widebody de capô longo (mesmo loft dos outros carros, `js/data/cars.js`).
2. **Kit de componentes** em `js/render/kits/desordem.js`: cada peça é uma função própria — para-lamas blindados (arcos de aço facetados, rebites e LED), placas rebitadas, espinhos da "juba" com lâmina roxa, capô com elevação central iluminada e extratores, frente (nariz em V com o lobo, splitter com presas, aletas de LED e canards), laterais (saias, guelras e tomada de ar), asa pescoço de cisne com placas laterais do lobo, traseira (difusor com aletas de LED, barra roxa, molduras dos escapes duplos) e interior roxo. O montador junta tudo sobre a carroceria e guarda a direção de cada peça para a **vista explodida** (`dev/showroom.html?cars=desordem_apocalipse&az=35&explode=0.6`).

Peças desenhadas para ele: faróis "olho de lobo", lanternas angulares, entrada em colmeia e aros de 10 raios duplos com anel roxo. Pintura original: placas de aço pintadas, raios roxos, lobo rosnando (gerado no SpriteCook com a folha do autor como referência), DESORDEM / APOCALIPSE e "///". Os LEDs pulsam com o modo **Wolf Fury** (sobrepressão dos turbos). Ficha: V8 5.8 biturbo, 891 cv / 992 N·m medidos, RWD, DCT 7, 1720 kg, 0–100 em 5,2 s e 352 km/h medidos (os números de desempenho são proposta do jogo: a folha não traz ficha técnica).

## DNA das fabricantes e modos de desempenho

Cada uma das 18 fabricantes tem tecnologia, filosofia, divisão esportiva, pontos fortes e fraqueza (`js/data/dna.js`). Cada carro tem um **modo** (tecla **M**, botão **MODO** no toque, L3/R3 no controle) que muda parâmetros físicos reais por alguns segundos, com recarga e limite térmico — Street Boost (Atlas), Torque Reserve (Grandal), Drift Master (Kaze), Aero Attack (Corvara), Hyper Speed (Aurex) e Thunder Overdrive (TEMPEST, um mapa por modelo). Nenhum modo aumenta a aderência dos pneus; a IA usa as mesmas regras. Detalhes, medições e pendências em [`docs/DNA_relatorio.md`](docs/DNA_relatorio.md).

## Fabricantes

19 fabricantes fictícias com os símbolos oficiais enviados pelo autor (18 do guia + DESORDEM) (`assets/brands/<id>/symbol.webp`, `js/data/brands.js`); 7 delas têm carros no catálogo: Atlas, Grandal, Kaze, Corvara, Aurex, **TEMPEST** e **DESORDEM**. Os símbolos aparecem nos filtros da concessionária, no painel "Todas as fabricantes", na garagem, no menu, na seleção de corrida, nos emblemas traseiros e nos centros de roda.

**TEMPEST** (18ª fabricante do guia, independente da Aurex Tempesta) — três modelos jogáveis feitos a partir das referências do autor:

| Modelo | Motor | Tração | Massa | Potência / torque medidos | Final medida | 0–100 medido |
|---|---|---|---|---|---|---|
| Trovoada (cupê, 6 faróis redondos, asa alta) | V12 6.5 aspirado, DCT 8 | RWD | 1550 kg | 1059 cv / 950 N·m | 369 km/h | 4,6 s |
| Estrondo (sedã de luxo, grade monumental, ornamento) | V12 6.8 biturbo, automático 8 | AWD | 2450 kg | 899 cv / 1296 N·m | 301 km/h | 3,3 s |
| Exorcista (muscle blindado, placas rebitadas, ganchos) | V8 6.2 com compressor, automático 8 | RWD | 1850 kg | 969 cv / 1147 N·m | 334 km/h | 5,0 s |

Os 0–100 alvo do guia (2,8 s e 3,2 s) não são alcançáveis com tração traseira nesta física sem forçar o resultado; os valores acima são medidos. Pintura original com Kirin nas portas (opção "Original Tempest" na pintura), anel de LED azul nas rodas, monograma T nas grades/rodas/traseira, LEDs nas soleiras e ornamento do capô removível no Estrondo.

Origem das artes: símbolos das fabricantes = imagens do autor; decalque do Kirin nas portas da TEMPEST gerado no SpriteCook (`kirin_decal.webp`); fundos/ícones/artes de pista gerados no SpriteCook para o projeto. Nenhum nome ou símbolo foi verificado juridicamente.

## Limitações conhecidas (declaradas)

- Online/multiplayer **não implementado** (exige servidor autoritativo); a tela informa isso.
- Três pistas (cidade, deserto, serra); horário fixo por pista. Porto industrial, litoral, aeroporto e tráfego: pendentes. Chuva reduz aderência e adiciona gotas, sem spray por roda.
- Catálogo de 8 carros (5 originais + 3 TEMPEST); marcas reais não são usadas. As outras 12 fabricantes do guia aparecem só no painel de fabricantes (símbolo e modelos propostos), ainda sem carros.
- Suspensão raycast sem massa não suspensa como grau de liberdade; eixo rígido modelado por cambagem acoplada e centro de rolagem alto; centro de rolagem aplicado como altura da força lateral.
- Danos apenas numéricos (sem deformação visual); replay, foto, tandem/drift da IA, editor de envelopamento por camadas, editor de posição dos botões de toque, vista explodida e animações de instalação: pendentes.
- Fonte OVERDRIVE VECTOR não foi criada; usa-se fallback do sistema.
- Desempenho medido apenas em renderização por software (headless); não houve teste em Android físico.
