# DESORDEM — Apocalipse e Caçador: o que foi implementado (v0.9.0)

Baseado na ficha *OVERDRIVE_Desordem_Apocalipse_e_Cacador* e nas duas artes oficiais do autor. Os números de desempenho abaixo são **medidos pela física do jogo** (mundo plano, pneus na temperatura ideal), sem velocidade imposta. A TEMPEST não foi alterada: o hash dos dados e arquivos é verificado em teste, e a comparação de pixels dos três modelos em 4 ângulos deu diferença máxima de 8/255, que é ruído de renderização.

## Fabricante
Uma única fabricante, `desordem`, com dois veículos: `desordem_apocalipse` (1ª geração) e `desordem_cacador` (2ª geração). Compartilham o símbolo do lobo e a paleta (#090909, #A000FF, #35343B, #A8A8B2, #E000FF). Modelos, pinturas, sons, física e modos são separados. DNA: **Abyss Predator** e divisão **Desordem Abyss Engineering**. Na concessionária aparecem a raridade (**Lendária**) e a geração.

## Fichas: proposta da ficha × medido

| | Apocalipse (ficha) | Apocalipse (medido) | Caçador (ficha) | Caçador (medido) |
|---|---|---|---|---|
| Motor | Abyss Fang V8 MK I 9.0 com compressor | igual | Abyss Fang V8 8.4 com compressor | igual |
| Potência / torque | 1150 cv / 1520 N·m | **1158 cv / 1522 N·m** | 1250 cv / 1380 N·m | **1253 cv / 1380 N·m** |
| Limite / câmbio | 8000 rpm, sequencial 7 | igual | 8500 rpm, sequencial 8 | igual |
| Massa / distribuição | 1820 kg, a calibrar | 1820 kg, 46/54 | 1580 kg, 49/51 | igual |
| 0–100 | 3,0 s | **4,4 s** | 2,7 s | **4,7 s** |
| 0–200 | 7,5 s | 8,8 s | 6,8 s | 9,4 s |
| 0–300 | 17,4 s | **16,4 s** | 15,2 s | **15,3 s** |
| Velocidade final | 380 km/h | **377 km/h** | 395 km/h | **402 km/h** |
| Preço | R$ 2.800.000 | igual | R$ 3.500.000 | igual |
| Especialização | Resistência / Explosão | **Resistência / Explosão** | Velocidade / Drift | **Velocidade / Drift** |
| Classe | S | X (PI 841) | S+ | X (PI 838) |

Por que o 0–100 não bate: com 1150–1250 cv só na tração traseira, os dois patinam até cerca de 140 km/h (Apocalipse) e 200 km/h (Caçador) nesta física. A única forma de chegar a 2,7–3,0 s seria aumentar a aderência dos pneus só para esses carros, e a ficha pede "sem impor artificialmente". As metas de 0–300 e de velocidade final foram atingidas por motor, câmbio e aerodinâmica.

Pela mesma razão, o Apocalipse arranca um pouco melhor que o Caçador: tem mais peso na traseira e mais torque em baixa. O Caçador passa à frente a partir de 200 km/h.

A classe sai X porque a escala do jogo é calculada por PI (D, C, B, A, S, S+, X), e os dois ficam acima do limite de 810.

## Tecnologias (o que cada uma faz na física)

**Apocalipse**
- **Symbiote Armor MK I / Impact Guard:** o dano acumula a 60 % (`armor: 0.6`). Os impulsos da batida continuam iguais.
- **Brutal Torque:** curva com 1386 N·m já a 2000 rpm.
- **Heavy Grip:** molas e amortecedores mais firmes e mais curso até o batente.
- **Abyss Wings:** asa fixa com ClA traseiro 0,60.
- **Endurance Boost:** nitro de 100 kW por 8 s.

**Caçador**
- **Symbiote Armor:** o dano acumula a 80 %.
- **Predator Wings:** aerofólio ativo de 3 segmentos. O ângulo muda com a velocidade, a frenagem (freio aerodinâmico) e as retas (baixo arrasto), e os segmentos 3D giram junto.
- **Hunter Traction:** autoblocante com 0,55 de travamento e controle de largada. Não anula o sobresterço.
- **Nitro:** 160 kW por 4,5 s.

## Modos especiais (tecla M, botão MODO ou L3/R3; IA com as mesmas regras)

| | Fúria Abissal (Apocalipse) | Instinto do Caçador |
|---|---|---|
| Duração / recarga | 12 s / 45 s | 8 s / 35 s |
| Efeito | até +15 % de torque, com entrada progressiva em 2,5 s | compressor +15 % de pressão, mapa +14 %, resposta do compressor 25 % mais rápida, entrada em 0,8 s |
| Limite | torque final ≤ 1,15 × o nominal | torque final ≤ 1,20 × o nominal (os multiplicadores não se somam além disso) |
| Ativação | exige 30 % de nitro e temperatura segura | exige 35 % de nitro e temperatura segura |
| Custo | 3 % de nitro/s, calor 0,07/s | 6 % de nitro/s, calor 0,10/s |
| Ganho medido (onde há tração) | +8,7 % de aceleração a 200 km/h | +17,7 % a 250 km/h |
| Efeitos | LEDs violetas crescem com a entrada, chamas violetas, FOV +4°, rugido grave sintetizado | o mesmo, com FOV +6° e rugido mais agudo |

Nenhum modo altera a velocidade diretamente nem dá invulnerabilidade. Os dois são bloqueados por temperatura ou dano e se desligam na chegada ou ao reposicionar o carro.

## Modelos 3D (componentes separados e montados)
`js/render/kits/desordem.js` traz um construtor por componente e um montador para cada carro. Em `dev/showroom.html?cars=desordem_cacador&explode=0.6` dá para ver a vista explodida.

**Apocalipse**
- para-lamas blindados, placas rebitadas e espinhos;
- capô com elevação central;
- frente com nariz em V e presas;
- laterais e tomadas de ar;
- asa com dois suportes e extremidades angulares;
- difusor multicanal com LED e quatro escapamentos circulares;
- aletas fixas no teto e interior roxo;
- rodas de 10 raios duplos com aro violeta;
- faróis com múltiplos projetores e lanternas vermelhas segmentadas.

**Caçador**
- para-lamas em garra;
- placas segmentadas de titânio;
- espinhos laterais e dorsais (teto até o deck);
- capô com vincos em V e entradas de ar;
- frente "cabeça de lobo" com presas longas e sobrancelhas de LED sobre os faróis;
- lâminas iluminadas atrás da roda;
- aerofólio segmentado ativo com placas em garra e o lobo;
- difusor com presas de LED e quatro escapamentos circulares;
- rodas de 7 raios curvos em garra com pontas iluminadas;
- olhos predadores (íris violeta com pupila em fenda) e lanternas predadoras.

**Pinturas (textura UV)**
- **Apocalipse:** placas de aço, raios roxos, lobo, DESORDEM / APOCALIPSE e "///".
- **Caçador:** preto abissal fosco, placas segmentadas, lâminas de simbionte roxas, três marcas de garra, lobo, DESORDEM / CAÇADOR e "V8".

## Áudio (sintetizado, não é gravação)
- Assobio do compressor que acompanha o giro.
- Estalos secos nas trocas.
- Estrondos na desaceleração (sistema existente).
- Rugido sintetizado ao ativar o modo e ao ligar o nitro.
- Timbres diferentes: o Apocalipse é mais grave e pesado; o Caçador, mais agudo.

## Testes executados (`npm test`: 78 passaram)
- **Curvas de motor:** potência e torque dos dois carros batem com a ficha.
- **Comparativo:** o Caçador tem velocidade final maior; o Apocalipse tem mais torque, mais massa e mais blindagem.
- **Ganho dos modos:** Fúria Abissal até 15 % e Instinto do Caçador até 20 %; a entrada é progressiva.
- **Regras dos modos:** reserva de nitro, consumo de nitro e bloqueio por temperatura.
- **Proteção:** hash da TEMPEST conferido; migração de saves inalterada (nenhum campo novo obrigatório).
- **No navegador, com renderização por software:** concessionária e test drive do Caçador com o Instinto ativo (HUD, consumo de nitro, FOV +6°), e uma corrida com a IA usando carros DESORDEM.

## Pendente / limitações declaradas
- **Mapas PBR separados** (normal, rugosidade, metalicidade, AO): o jogo gera carros por código, sem GLB e sem UVs editáveis. Os materiais são PBR do Three.js com cor, metalicidade e rugosidade por peça, e os emissivos ficam só nos LEDs. Não há mapa normal pintado.
- **Danos visuais e peças que soltam:** não implementados. Os danos são numéricos; a blindagem só reduz o acúmulo.
- **LODs por componente:** as peças pequenas (rebites) somem na distância; não há malhas simplificadas por peça.
- **Desempenho em Android real:** não medido (só renderização por software).
- **Motor visível:** o motor da arte não aparece no jogo.
- **Áudio próprio por gravação:** não existe; tudo é sintetizado.
- **Catálogo:** o planejado é de 49 carros. Neste APK existem **10** (8 anteriores + Apocalipse + Caçador).
