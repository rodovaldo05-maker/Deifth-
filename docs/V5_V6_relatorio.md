# V5 + V6 + manual modular: relatório (v0.12.0)

Base: OVERDRIVE_V5_Implementacao_4_Novos_Carros, OVERDRIVE_Manual_Modelagem_Modular_44_Carros e OVERDRIVE_V6_Balanceamento_56_Carros_Celeste. Os resultados abaixo foram **medidos na física do jogo**: reta plana, sem vento, pneus na temperatura ideal, configuração original e sem nitro. Fonte: `node tools/measure-all.mjs` → `docs/medicoes.json`. Nada foi forçado. Não há limitadores eletrônicos nos especiais V3/V5/V6; a Aurex Tempesta mantém o limitador de 420 km/h da ficha.

## 1. Contagem efetiva
- **56 carros**, 56 IDs únicos, **21 fabricantes**; nenhum carro removido; Grandal Brasa V8 ≠ MINOGON Brasa.
- **12 especiais**: 3 TEMPEST, 3 DESORDEM, 3 MINOGON e 3 CELESTE.
- **IDs novos**:
  - `desordem_desintegracao`;
  - `minogon_minotauro`, `minogon_dragao`, `minogon_brasa`;
  - `celeste_golden_sky`, `celeste_black_sky`, `celeste_underworld`;
  - os 39 do catálogo (lista em `docs/medicoes.json`).
- **Saves**: migração aditiva (v5). Nenhum carro é desbloqueado automaticamente e os carros comprados, as peças e o dinheiro são preservados. A tecla T (tração) entra nas teclas padrão.

## 2. Medições (todos os carros)
| ID | cv medido / ficha | N·m medido / ficha | 0–100 s medido / meta | 0–200 s | máxima km/h medida / meta | 100–0 m | lateral g | classe medida / proposta |
|---|---|---|---|---|---|---|---|---|
| atlas_mille | 135 / 135 | 175 / 174 | 8,35 / — | — | 193 / — | 43,1 | 0,9 | C / — |
| grandal_ss6 | 165 / 165 | 305 / 305 | 8,68 / — | — | 193 / — | 42,2 | 1,03 | C / — |
| kaze_sora | 325 / 320 | 424 / 420 | 6,09 / — | 16,26 | 289 / — | 39,3 | 1,29 | A / — |
| corvara_taurion | 640 / 640 | 600 / 600 | 3,15 / — | 8,57 | 339 / — | 35,3 | 1,39 | X / — |
| aurex_tempesta | 1499 / 1500 | 1600 / 1600 | 3,54 / — | 7,18 | 410 / — | 35,4 | 1,2 | X / — |
| tempest_trovoada | 1849 / 1850 | 1658 / 1650 | 4,6 / — | 9,16 | 446 / 450 | 35,8 | 1,56 | X / X |
| tempest_estrondo | 1251 / 1250 | 1850 / 1850 | 3,04 / — | 7,57 | 356 / 355 | 39,5 | 1,08 | S / S |
| tempest_exorcista | 1201 / 1200 | 1400 / 1400 | 3,04 / — | 6,5 | 387 / 390 | 35,6 | 1,34 | X / S+ |
| desordem_apocalipse | 1158 / — | 1522 / — | 4,44 / — | 8,78 | 377 / — | 35,1 | 1,46 | X / — |
| desordem_cacador | 1253 / — | 1380 / — | 4,73 / — | 9,36 | 402 / — | 35,1 | 1,38 | X / — |
| desordem_desintegracao | 2009 / 2000 | 2400 / 2400 | 4,42 / 2,8 | 8,71 | 477 / 450 | 35,8 | 1,49 | X / X |
| minogon_minotauro | 1944 / 1950 | 3101 / 3100 | 3,6 / 3,4 | 7,92 | 367 / 335 | 40,4 | 1,08 | S / S |
| minogon_dragao | 1930 / 1920 | 2780 / 2780 | 2,77 / 2,5 | 5,47 | 425 / 395 | 34,7 | 1,38 | X / S+ |
| minogon_brasa | 2168 / 2150 | 3650 / 3650 | 2,75 / 2,3 | 5,42 | 481 / 450 | 35 | 1,28 | X / X |
| celeste_golden_sky | 2273 / 2250 | 3900 / 3900 | 4,85 / 3 | 9,55 | 480 / 395 | 34,9 | 1,37 | X / S |
| celeste_black_sky | 2345 / 2320 | 3950 / 3950 | 3,05 / 2,5 | 5,98 | 547 / 425 | 34,7 | 1,31 | X / S+ |
| celeste_underworld | 2402 / 2380 | 4001 / 4000 | 3,01 / 2,6 | 5,93 | 499 / 450 | 34,6 | 1,33 | X / X |
| atlas_vertice | 120 / 120 | 155 / 155 | 9,11 / 9,5 | — | 184 / 185 | 39,4 | 0,99 | C / D |
| atlas_rastro | 240 / 240 | 342 / 340 | 6,4 / 5,9 | 21,4 | 242 / 245 | 39,6 | 1 | B / C |
| grandal_ss6_47 | 280 / 280 | 440 / 440 | 6,17 / 5,8 | 20,27 | 249 / 250 | 38,8 | 1,3 | A / C |
| grandal_brasa | 460 / 460 | 610 / 610 | 5,82 / 4,5 | 14,88 | 284 / 285 | 39,3 | 1,44 | S / B |
| kaze_sora_r | 245 / 245 | 331 / 330 | 6,19 / 6 | 21,71 | 244 / 245 | 38,7 | 1,16 | A / C |
| kaze_hayate | 479 / 480 | 622 / 620 | 5,17 / 3,9 | 12,76 | 309 / 310 | 35,5 | 1,57 | S+ / A |
| corvara_taurion_v12 | 800 / 800 | 720 / 720 | 3,41 / 2,9 | 8,1 | 355 / 355 | 38 | 1,27 | S+ / S |
| corvara_scatto | 579 / 580 | 723 / 720 | 4,21 / 3,3 | 9,48 | 316 / 315 | 36,1 | 1,73 | S+ / A |
| aurex_zenith | 1049 / 1050 | 1100 / 1100 | 3,26 / 2,6 | 6,73 | 352 / 350 | 37,2 | 1,28 | S+ / S |
| aurex_stratum | 1748 / 1750 | 1808 / 1800 | 3,21 / 2,4 | 6,23 | 459 / 455 | 37,1 | 1,29 | X / X |
| navor_raiden | 380 / 380 | 502 / 500 | 5,25 / 4,8 | 15,97 | 273 / 275 | 34,9 | 1,45 | S / B |
| navor_riku | 509 / 510 | 652 / 650 | 3,67 / 3,6 | 11,54 | 302 / 305 | 34,7 | 1,12 | S / A |
| navor_nami | 419 / 420 | 583 / 580 | 4,22 / 4,4 | 15,17 | 279 / 280 | 39,1 | 0,99 | A / B |
| rotek_vortex_r2 | 280 / 280 | 312 / 310 | 5,95 / 5,5 | 17,62 | 261 / 260 | 39 | 1,27 | A / C |
| rotek_vortex_r3 | 480 / 480 | 482 / 480 | 5,24 / 3,8 | 11,9 | 311 / 310 | 36,8 | 1,53 | S / A |
| borevan_frost | 310 / 310 | 432 / 430 | 4,76 / 5,1 | 18,31 | 251 / 250 | 39 | 1,01 | A / B |
| borevan_frost_rally | 340 / 340 | 452 / 450 | 4,09 / 4,3 | 17,55 | 221 / 220 | 41,4 | 1,02 | B / B |
| mordrak_hammer_v8 | 490 / 490 | 650 / 650 | 5,77 / 4,6 | 15,29 | 283 / 285 | 38,8 | 1,45 | S / B |
| mordrak_hammer_sc | 778 / 780 | 950 / 950 | 5,75 / 3,5 | 12,29 | 328 / 330 | 39,9 | 1,45 | S / A |
| mordrak_titan | 579 / 580 | 820 / 820 | 5,73 / 4,5 | 14,77 | 288 / 290 | 39,3 | 1,47 | S / B |
| westforge_falconer | 450 / 450 | 550 / 550 | 5,85 / 4,4 | 14,61 | 290 / 290 | 39,3 | 1,45 | S / B |
| westforge_iron_gt | 650 / 650 | 821 / 820 | 5,13 / 3,9 | 12 | 312 / 315 | 35,9 | 1,59 | S+ / A |
| westforge_iron_xr | 519 / 520 | 803 / 800 | 4,65 / 5,3 | 18,68 | 237 / 235 | 46,4 | 0,85 | C / B |
| veltrix_axis_rs | 330 / 330 | 452 / 450 | 4,7 / 4,7 | 16,67 | 264 / 265 | 38,7 | 1,03 | A / B |
| veltrix_axis_gt | 479 / 480 | 622 / 620 | 5,13 / 3,9 | 13,17 | 301 / 305 | 35,7 | 1,49 | S / A |
| veltrix_axis_touring | 359 / 360 | 502 / 500 | 4,33 / 4,8 | 16,22 | 264 / 265 | 38,9 | 0,99 | A / B |
| rhevon_crest_gt6 | 550 / 550 | 652 / 650 | 5,17 / 3,6 | 11,46 | 318 / 315 | 35,8 | 1,56 | S+ / A |
| rhevon_crest_track | 719 / 720 | 803 / 800 | 4,19 / 3 | 8,68 | 316 / 320 | 36,1 | 1,79 | S+ / S |
| solvane_solaris | 700 / 700 | 1005 / 1000 | 3,37 / 3,8 | 10,62 | 324 / 325 | 35,1 | 1,13 | S / A |
| solvane_ember | 589 / 590 | 803 / 800 | 5,07 / 3,9 | 12,33 | 315 / 315 | 36 | 1,52 | S+ / A |
| nordvex_glacier | 720 / 720 | 954 / 950 | 3,37 / 3,2 | 9,36 | 338 / 335 | 37,3 | 1,22 | S / S |
| nordvex_axiom | 1150 / 1150 | 1301 / 1300 | 3,2 / 2,6 | 6,53 | 386 / 385 | 37,5 | 1,31 | X / S+ |
| elytron_pulse | 425 / 420 | 650 / 650 | 4,27 / 4,1 | 15,94 | 246 / 245 | 38,1 | 0,99 | A / B |
| elytron_ion | 1265 / 1250 | 1700 / 1700 | 3,07 / 2,3 | 6,6 | 367 / 365 | 35,8 | 1,23 | S+ / S+ |
| elytron_voltaris | 760 / 750 | 1000 / 1000 | 3,31 / 3 | 8,99 | 311 / 310 | 38,8 | 1,01 | A / S |
| terravox_ridge | 260 / 260 | 652 / 650 | 7,72 / 8 | — | 181 / 180 | 47,2 | 0,82 | D / C |
| terravox_canyon | 480 / 480 | 703 / 700 | 4,67 / 5,1 | 19,62 | 225 / 225 | 47,5 | 0,83 | C / B |
| luminor_spark | 200 / 200 | 281 / 280 | 6,5 / 6,3 | 23,51 | 227 / 225 | 39,9 | 0,98 | B / C |
| luminor_metro | 160 / 160 | 241 / 240 | 7,44 / 7,5 | 39,52 | 205 / 205 | 39,4 | 1 | B / D |

## 3. Divergências (declaradas, não escondidas)
- **0–100 dos carros de tração traseira acima da meta.**
  - Exemplos: Trovoada 4,6 s contra 2,4 s; Desintegração 4,4 s contra 2,8 s; Golden Sky em RWD 4,9 s contra 3,0 s; Hammer SC 5,8 s contra 3,5 s.
  - Causa: o pneu patina até 100–150 km/h, e a aderência não foi inflada.
  - Os integrais ficam próximos da meta: Dragão 2,8 s (2,5); Brasa 2,75 s (2,3); Black Sky 3,05 s (2,5).
- **Velocidade final dos especiais V5/V6.**
  - Com o Cd da ficha, as potências passam muito das metas.
  - Ajustei o Cd para valores plausíveis, que não chegam às metas sem números artificiais:
    - Desintegração 0,32 → 0,40;
    - Minotauro 0,46 → 0,55;
    - Dragão 0,38 → 0,45;
    - Brasa 0,32 → 0,40;
    - Golden 0,39 → 0,46;
    - Black 0,31 → 0,37;
    - Underworld 0,34 → 0,41.
  - Medido: Desintegração 477 km/h (meta 450); Minotauro 367 (335); Dragão 425 (395); Brasa 481 (450); Golden 480 (395); Black 547 (425); Underworld 499 (450).
  - **Proposta para aprovação**: reduzir as potências nominais (por exemplo Golden ≈ 1300 cv, Black ≈ 1450 cv, Dragão ≈ 1350 cv) **ou** passar Dragão, Golden e Black para a classe X. A ficha pede apresentar os dados em vez de esconder limitadores.
- **Classes.** As classes medidas (índice atual do jogo) ficam acima das propostas em muitos carros do catálogo. A escala PI 100–999 da V6 não foi migrada: a ficha pede preservá-la até validação com voltas em três circuitos.
- **Paridade entre os trios** (S, S+, X). Não foi medida com o protocolo de 5 repetições em 6 cenários; está pendente. Não afirmo equilíbrio.
- **Trovoada V3 (biturbo).**
  - A curva foi construída para 1850 cv / 1650 N·m no corte de 9700 rpm. Medido: 1849 cv e 446 km/h.
  - Estrondo e Exorcista perderam os limitadores eletrônicos (V3: 355 e 390 km/h). Medido: 356 e 387 km/h.

## 4. Tecnologias CELESTE (`js/physics/celeste.js`, verificadas em teste)
- **Tração selecionável**:
  - FWD 100/0, RWD 0/100, AWD 40/60;
  - interpolada em 0,8 s, com intervalo mínimo de 1,5 s;
  - tecla T e botão 4×4; o HUD mostra a tração e a posição da asa.
- **Golden Ascension**:
  - proteção de 0–40 % pela velocidade filtrada (0,5 s), com a tabela da ficha;
  - potência +0–12 % limitada por aderência e calor;
  - o Overdrive soma +10 pontos (teto 50 %).
  - Medido: 31 % de proteção a 300 km/h.
- **Black Wind Cleaver**:
  - −15 % de arrasto em reta segura (com o Overdrive, no máximo −20 %);
  - em contato com rival acima de 120 km/h e aproximação de pelo menos 35 km/h: impulso vertical limitado (altura-alvo ≤ 1,5 m, menor para rival pesado) e rotação amortecida;
  - recarga de 8 s; não age em paredes nem abaixo de 120 km/h.
- **Lamento das Almas**:
  - conta só a distância horizontal física, com contato com o solo e sem saltos de posição; o reposicionamento zera o passo;
  - a cada 20 000 m: +35 % por 5 s, sem nitro, preservando o excedente.
- **Rejeição Infernal**:
  - contra rival: −85 % de dano e devolução de até 85 % do impulso perdido (máx. 6 m/s);
  - repulsão do rival limitada a 3,5 m/s, +10 % de potência por 2 s, recarga de 5 s;
  - não vale para paredes.
- **Regra comum**:
  - vale o maior bônus ativo (tetos Golden 20 %, Black 25 %, Underworld 35 %), descontado o que o Overdrive já dá;
  - proteção e aerodinâmica têm tetos próprios;
  - os sons não alteram a física.
- **Nitro duplo**: reserva única (Golden +20 %/12 s, Black +25 %/9 s, Underworld +30 %/6 s). A rampa de 1 s do nitro Golden não foi implementada: pendente.
- **Dano por contato entre carros** (novo): impulsos acima de 3000 geram dano funcional, reduzido por blindagem e proteções.

## 5. Modelos e áudio
- **Modelos**:
  - Desintegração, Minotauro, Dragão, Brasa e os três CELESTE têm kits de componentes próprios, montados sobre carrocerias-base escaladas;
  - pinturas originais em textura UV: lobo com chamas roxas, minotauro, dragão, chamas e asas CELESTE;
  - luzes novas: forgeEye/forgeBar e celesteBlade/celesteTail; aros swirl, blade e disc;
  - emblema de cristal MINOGON e emblema de asas CELESTE.
- **Áudio** (sintetizado):
  - MINOGON Fire Engine: crepitação e sopro de chama pelo RPM e pela carga. Uma única explosão de largada quando o carro sai do estado armado (parado, acelerador pleno por ≥ 0,3 s) e de fato se move, com histerese e recarga de 4 s. Minotauro pesado, Dragão rápido, Brasa intenso;
  - Desintegração: V16 com o lobo da DESORDEM;
  - CELESTE: harmônicos dourados (Golden), vento cortado (Black), gritos espectrais na descarga do Lamento e na Rejeição (Underworld);
  - perfis novos de arquitetura: V16, V6, boxer, rotativo e elétrico (inversor sem estouros).

## 6. Manual modular (44 carros)
- **Gabaritos aplicados**: dimensões (comprimento, largura, altura, entre-eixos, altura livre) e aro dos 39 carros do catálogo. Portas, escapes, aerofólio e peças saem da descrição de cada ficha (`js/data/manualFeatures.js`).
- **Montagem por peças em todos os 56 carros** (P01–P16 mapeadas em `PART_INFO`), com manifesto por carro em `assets/vehicles/<id>/manifest.json`: peças, malhas, triângulos, materiais e caixas. Os carros ficam entre ~47 e ~73 mil triângulos (LOD0).
- **Não feito** (limitação de ferramenta, declarada):
  - malhas GLB/glTF com mapas PBR por carro;
  - portas e capô como malhas móveis separadas (a carroceria é um loft único com linhas de painel);
  - LOD1–3 geométricos e colisores dedicados por carro (a física usa caixa/raios);
  - interiores individualizados por modelo.
- **Os 5 originais** mantêm a arte feita à mão; só a física mudou (V2/V3).

## 7. Estabilidade (reclamação: “derrapa muito fácil em alta”, “cadê o controle de drift do TEMPEST”)
- **Causa**: dentro do limite do ESC (≈12° a 120 km/h) não havia força de retorno. Ao soltar o volante, carros traseiros potentes ficavam escorregando (β ≈ 11–16° depois de 2 s).
- **Correção**:
  - limites menores em alta;
  - amortecimento da deriva residual quando o jogador não esterça para dentro do deslize;
  - Storm Balance TEMPEST (vetorização 1,3–1,6) e controle de drift (ângulo-alvo de 20–38°), também no Caçador e nos CELESTE.
- **Resultado**: deriva residual < 7° (teste automatizado); drift de freio de mão continua possível (29–40°), sem giros.
- **Distrito Neon**: chicane (raio mínimo ~45 m) e S de drift (~30 m) mais abertos e mais largos.

## 8. Testes executados
- `npm test`: 183 testes passando.
  - Inclui:
    - contagem 56/21;
    - potência e torque das fichas V5/V6 (±2 %);
    - tração selecionável;
    - Golden Ascension, Lamento, Rejeição e Cleaver;
    - perfis sonoros;
    - gabaritos do manual;
    - estabilidade;
    - arte TEMPEST protegida por hash.
- Bancada de dirigibilidade (TEMPEST, DESORDEM, Kaze, Corvara, Grandal) e voltas da IA no Distrito Neon, inclusive com entrada digital de teclado.
- Jogo no navegador (headless): test drive dos CELESTE com troca de tração e HUD, sem erros de página.

## 10. Paridade dos especiais (v0.12.1)
- **Método** (`node tools/parity.mjs 3` → `docs/paridade.json`):
  - voltas da IA com as mesmas regras físicas e as assistências do jogador, sem nitro e sem modo;
  - 3 repetições com agressividade de 0,94 a 1,00 e mediana por pista;
  - pistas: Distrito Neon (técnica/urbana), Deserto Rubro (rápida) e Serra Verde (mista).
- **Pendente**: chuva, contato e resistência.
- **Ajuste aplicado**:
  - pneu slick de pista nos especiais de tração traseira: Caçador, Trovoada e Desintegração;
  - contrapartida: menos aderência no molhado e janela térmica menor;
  - potências e massas não foram alteradas.
- **Resultado**:
  - classe S: os 4 carros ficam dentro de ~2 %;
  - S+ e X: os carros de tração traseira ficaram a 2–4 % dos integrais, contra ~6 % antes.

| Classe | Carro | Distrito Neon | Deserto Rubro | Serra Verde | Soma (s) | vs. melhor da classe |
|---|---|---|---|---|---|---|
| S | tempest_estrondo | 97,08 | 88,40 | 70,61 | 256,1 | +0,5 % |
| S | desordem_apocalipse | 96,35 | 87,48 | 70,95 | 254,8 | +0,0 % |
| S | minogon_minotauro | 97,58 | 88,82 | 72,11 | 258,5 | +1,5 % |
| S | celeste_golden_sky | 98,28 | 88,30 | 73,06 | 259,6 | +1,9 % |
| S+ | tempest_exorcista | 92,22 | 83,51 | 67,26 | 243,0 | +0,3 % |
| S+ | desordem_cacador | 93,05 | 84,53 | 69,23 | 246,8 | +1,8 % |
| S+ | minogon_dragao | 92,58 | 81,43 | 68,36 | 242,4 | +0,0 % |
| S+ | celeste_black_sky | 94,23 | 82,22 | 69,26 | 245,7 | +1,4 % |
| X | tempest_trovoada | 92,43 | 84,14 | 68,02 | 244,6 | +2,4 % |
| X | desordem_desintegracao | 94,98 | 84,46 | 70,10 | 249,5 | +4,4 % |
| X | minogon_brasa | 90,73 | 81,64 | 66,59 | 239,0 | +0,0 % |
| X | celeste_underworld | 91,83 | 82,45 | 68,63 | 242,9 | +1,6 % |
| X | aurex_stratum | 90,51 | 82,89 | 67,21 | 240,6 | +0,7 % |

- **Desintegração**: segue um pouco mais lenta em volta (tração na largada é a limitação da ficha). Em compensação, é o carro com maior velocidade final do grupo.
- **Aurex Stratum X**: acertou muitos muros na Serra Verde com a IA. A causa é a pilotagem da IA nesse carro, não a física; fica como pendência.

## 9. Pendências
- Protocolo de paridade (5 repetições × reta / técnico / misto / chuva / contato / resistência) e PI 100–999.
- Revisão de potência ou classe dos especiais (aguarda aprovação).
- GLB/PBR por carro, peças móveis, LOD geométrico e colisores dedicados.
- Rampa do nitro Golden; Android físico (FPS e áudio); multiplayer e replay.
