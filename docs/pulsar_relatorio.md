# ECLIPSE PULSAR (veículo 58): relatório de implementação e testes (v0.18)

Ficha usada: `OVERDRIVE_ECLIPSE_PULSAR_Ficha_Balanceada`, com a arte do autor. Os outros carros não mudaram; os testes de regressão e o hash da TEMPEST passam.

## Ficha registrada

| Item | Valor |
|---|---|
| ID | `eclipse_pulsar` |
| Fabricante / modelo | ECLIPSE / Pulsar |
| Classe / raridade | X, Mítica |
| Preço na ficha | R$ 9.800.000 |
| Preço no jogo | R$ 1.715.000, pela curva de economia da v0.16 (a mesma dos outros carros de topo) |
| Motores | 2× V8 7.4 biturbo: 1640 cv e 2475 N·m cada, 3280 cv e 4950 N·m combinados (medido: 3297 cv) |
| Rotação máxima | 10.200 rpm |
| Massa | 1695 kg |
| Tração | AWD |
| Câmbio | 9 marchas, duas transmissões sincronizadas |
| Escapes | 8 (4 traseiros e 4 laterais) |

## Dual Core

Arquivos: `js/physics/pulsar.js` e as unidades motrizes em `js/physics/vehicle.js`.

- **Unidades motrizes:** o trem de força passou a trabalhar com "unidades motrizes". Um carro comum tem 1 unidade, que aciona todos os eixos, e o código é o mesmo de antes. No Pulsar:
  - o motor **dianteiro** aciona o eixo dianteiro e o **traseiro**, o eixo traseiro;
  - cada um tem rotação, turbo, limitador, embreagem, temperatura e integridade próprios;
  - as rotações **não** são forçadas iguais; cada uma segue o próprio eixo.
- **Torque nas rodas:** passa por marcha, diferencial e eficiência, limitado pela aderência. Nunca é aplicado direto ao chassi.
- **Controle de tração por eixo:** cada motor reage só ao deslizamento das rodas que aciona. É um controle de largada com corte fino.
  - Antes disso, a dianteira, mais leve, patinava e o controle cortava os dois motores.
  - O 0–100 caiu de 3,2 s para 2,6 s com essa mudança.
- **Falha de um motor:** o motor avariado entrega pouco e a central passa a demanda que sobra ao outro, até o limite dele. Isso aparece em carga parcial.
  - Com o motor dianteiro a 20% de integridade, o 0–200 fica mais de 5% mais lento (teste automático).
- **Temperatura:** cada motor tem a sua. Acima de ~112 °C a entrega cai.
- **Triplo compressor:** representado pela resposta rápida do turbo. Não multiplica a potência nominal.

## Habilidades

| Habilidade | Comando | Regras | Medido |
|---|---|---|---|
| **Pulsar Burst** | botão BURST / tecla T | Carrega só em condução válida (andando, rodas no chão, fora da própria descarga); ativa com 100%; +25% por 3 s; ciclo mínimo de 30 s | Carga completa em ~35 s andando; 0% parado |
| **Twin Nitro** | 1º toque: traseiro (ou dianteiro se o traseiro estiver vazio); 2º toque com o outro disponível: sincronizado | Traseiro +15% / 6 s; dianteiro +10% / 8 s; sincronizado +25% / 4 s consumindo os dois; sem reserva negativa nem reativação gratuita | Duas barras no HUD |
| **Supernova** (Overdrive, tecla M) | tecla M | Pico +45% (4756 cv); substitui Burst e nitro (sem multiplicar, teto 45%); 450 km/h temporários e volta gradual a 425 (~6 km/h por segundo); consome nitro; recarga 65 s; menos entrega com superaquecimento, perda de contato ou dano | +23% em 0,5 s, +45% de 1 a 3 s, +23% em 4 s, 0% em 5 s; máxima 450,9 km/h |

Na Supernova os 1–3 s ficam em 4756 cv exatos. Em 0,5 s e 4 s ela entrega ~4020 cv, um pouco abaixo dos 4100 da ficha, porque a rampa é linear.

**Estabilizadores traseiros retráteis:**
- Abrem em arrancadas e retas, e também no Burst e na Supernova, e amortecem a guinada.
- Recolhem em curva fechada e no drift intencional.
- Fazem som hidráulico ao abrir e fechar.
- No Rally Chaos, ficam recolhidos se a traseira for destruída.

## Modelo, som e HUD

**Modelo:**
- Carroceria baixa e larga sobre o gabarito de hipercarro.
- Pintura preta com cortes verde-limão e rosa: ECLIPSE nas portas e PULSAR nas saias.
- Motor dianteiro exposto por uma abertura real no capô, com as **três** entradas de ar da arte.
- Motor traseiro sob grelha.
- 8 escapes, com chamas verdes ou rosas proporcionais à carga.
- Frente em lâminas com LEDs.
- Aerofólio articulado, que gira e sobe com a física.
- Estabilizadores animados.
- Difusor, saias com LED, faróis angulares rosa, pinças verdes e emblema.
- Manifesto com 23 peças em `assets/vehicles/eclipse_pulsar/`.

**Som:**
- Dois roncos com rotações próprias.
- Estalos duplos nas trocas.
- Nitro dianteiro agudo e traseiro grave.
- Pulsação no Burst e na Supernova.

**HUD:** duas barras de nitro, carga do Burst, temperatura dos dois motores e estado dos estabilizadores. No celular aparece o botão BURST.

**Rally Chaos:**
- O dano na zona do motor atinge o motor dianteiro e o dano na traseira atinge o motor traseiro e os estabilizadores.
- As armas somam massa, como nos outros carros.
- As regras de pontuação ficaram iguais.

## Medições

**Aceleração** (asfalto seco, assistências padrão):

| Carro | 0–100 | 0–200 | 0–300 | 200–300 | 300–400 | Máxima |
|---|---|---|---|---|---|---|
| **Pulsar** | **2,62 s** | **5,16 s** | **7,79 s** | **2,63 s** | **3,58 s** | 425 km/h (450 na Supernova) |
| Brasa | 2,80 | 5,51 | 9,06 | 3,55 | 6,91 | 483 |
| Underworld | 3,05 | 6,03 | 9,14 | 3,12 | 5,17 | 501 |
| Trovoada | 4,48 | 8,73 | 13,02 | 4,28 | 8,44 | 448 |
| Desintegração | 4,27 | 8,23 | 12,48 | 4,26 | 7,78 | 479 |

As metas da ficha eram 1,8 s, 4,2 s e 8,5 s:
- **0–300:** 7,79 s, melhor que a meta de 8,5 s.
- **0–100 e 0–200:** 2,62 s e 5,16 s, acima das metas de 1,8 s e 4,2 s.

O limite é a aderência dos 4 pneus: com 1695 kg, 1,8 s exigiria ~1,6 g contínuos. Os outros carros X também ficam acima das metas de 0–100 nesta mesma física.

Pneu: o slick deixava o Pulsar ~5% mais rápido por volta que a média X. Com semislick as voltas ficaram dentro da faixa e o 0–100 ainda é o melhor da classe (2,62 s contra 2,80 s do Brasa).

**Paridade da classe X** (`tools/parity.mjs`: IA equivalente, 3 voltas por pista, nitro e modos desligados):

| Pista | Média X | Pulsar | Diferença |
|---|---|---|---|
| Distrito Neon | 92,39 s | 90,83 s | −1,7% |
| Deserto Rubro | 83,63 s | 82,64 s | −1,2% |
| Serra Verde | 68,86 s | 68,12 s | −1,1% |
| Tríplice | 170,06 s | 166,05 s | −2,4% |
| **Média** | | | **−1,58%** (meta: até 2%) |

As batidas do Pulsar na IA ficaram no nível dos rivais.

**Rally Chaos:** 2 minutos com 12 carros, sem valores inválidos e sem travar.

**Testes:** 5 testes automáticos novos do Pulsar. A suíte tem 213 testes, todos passando.

## Divergências e limitações

- **Aceleração sustentada.** A ficha diz que o Brasa mantém vantagem em aceleração sustentada. Com 3280 contra 2168 cv, o Pulsar vence todos os intervalos até o limite de 425 km/h. O Brasa só leva vantagem acima disso (continua até 483 km/h). Não cortei potência sem autorização. Opções para decidir:
  - (a) Perda térmica mais forte em acelerador cheio prolongado. Contradiz a "refrigeração 97" da ficha.
  - (b) Mais arrasto em alta velocidade. Contradiz a "aerodinâmica 96".
  - (c) Aceitar que "sustentada" vale acima de 425 km/h.
- **Transmissões:** as duas usam a mesma marcha (sincronizadas pela central). Não há trocas defasadas entre elas.
- **Interior:** o interior digital com telemetria dupla usa o interior genérico, sem painel próprio.
- **Colisor:** é a caixa padrão do carro.
- **Aparelho real:** não houve teste num Android físico.
