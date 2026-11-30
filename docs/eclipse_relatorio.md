# ECLIPSE (veículo 57) — relatório de implementação e testes

Fichas: `OVERDRIVE_ECLIPSE_Ficha_Balanceada_2` e `OVERDRIVE_Manual_Fisica_Componentes_Drift1` (seção 12). Arte do autor em `assets/art/eclipse_ref.webp`; símbolo em `assets/brands/eclipse/symbol.webp`. Os carros anteriores não mudaram: as fichas, as potências e os IDs continuam iguais, e o teste de hash da TEMPEST passa.

## O que foi feito

| Item | Onde |
|---|---|
| Ficha (ID `eclipse_chaos`, fabricante **ECLIPSE**, modelo exibido como "Eclipse Chaos", classe X, Mítica, R$ 1.715.000 após a revisão de economia da v0.16 — ficha: R$ 9.800.000) | `js/data/cars_eclipse.js`, `brands.js`, `dna.js`, `audioProfiles.js` |
| Eixos genéricos: `car.axles` (z relativo ao CG, carga, limite de esterço, motriz), freio por roda (`brakeShare`), barras por eixo e divisão de torque com N eixos. Carros de 4 rodas: comportamento idêntico (testes) | `js/data/parts.js`, `js/physics/vehicle.js` |
| Seis rodas em três eixos, com contato, suspensão, freio, temperatura, rotação e esterço independentes | `vehicle.js` (os laços já eram por roda) |
| Esterço nos três eixos por um centro instantâneo de rotação (CIR) comum | `js/physics/eclipse.js` |
| Tração 6x4 adaptativa: os dois eixos traseiros tracionam, 50/50 nominal, até ±15 % conforme o deslizamento; a divisão soma sempre 1 | `eclipse.js` |
| Chaos Balance | `eclipse.js` |
| Overdrive **Caos Absoluto** | `dna.js` |
| Nitro +18 % por 8 s; teto de +25 % para nitro e Overdrive juntos (não se multiplicam) | `vehicle.js` (`bonusCap`) |
| Aerofólio retrátil: recolhido em reta, elevado em curva, drift e frenagem | dados `aero.active`, modelo anima a altura e o ângulo |
| Modelo 3D modular | `js/render/kits/eclipse.js`, `kits/mods.js`, `carModel.js`, `textures.js` |
| Áudio: V8 sintetizado com assinatura `chaos` | `js/game/audio.js` |
| IA: fator `aiGrip` 0,96 (aderência efetiva do conjunto de 6 rodas para o perfil de velocidade) | `js/game/ai.js` |

**Esterço nos três eixos.** Limites de 70° na dianteira, 15° no eixo intermediário e 30° no traseiro.
- A dianteira usa os 70° só quase parada; cai para cerca de 30° a partir de 45 km/h e depois segue o limite geral, que diminui com a velocidade.
- Em baixa velocidade, o CIR fica no centro de carga dos eixos traseiros: o traseiro esterça contra a dianteira e o carro faz curvas fechadas.
- Acima de cerca de 130 km/h, o CIR recua para trás do carro: todos os eixos esterçam no mesmo sentido, com pouca amplitude, como numa troca de faixa.
- O Ackermann de cada roda sai do próprio CIR.

**Chaos Balance.** Estados *grip*, *sustain* e *recovery*.
- O drift intencional (acelerador com contraesterço, ou freio de mão) é preservado. Acima de cerca de 120 km/h, só conta como intencional o drift iniciado com o freio de mão.
- Ao soltar o comando, num giro involuntário ou além do limite arcade de 85° (que encolhe em alta velocidade), entra uma correção de guinada PD em rampa:
  - limitada pelo orçamento de aderência (μ·carga·braço × fração de rodas no chão);
  - com ganhos de 85 % no sobreesterço e 80 % no subesterço;
  - com alívio parcial de torque.
- O ESC comum continua valendo, exceto durante o drift intencional. Sem pelo menos 3 rodas no chão, não há assistência.
- Não altera o quaternion nem zera a velocidade lateral.

**Caos Absoluto.** +12 % de potência (2150 cv) por 15 s, recarga de 55 s; a correção começa em até 0,20 s.

**Modelo 3D:**
- Carroceria inspirada num sedã clássico arredondado, alongada e baixa, com teto arredondado e traseira em queda contínua.
- Seis caixas de roda recortadas na própria malha.
- V8 parcialmente exposto: uma abertura real é recortada no capô, o bloco fica no cofre e o plenum e as quatro bocas cromadas saem pela abertura.
- Peças: para-choque e splitter com LEDs rosa, seis para-lamas, saias com LED, aerofólio retrátil com placas rosa, difusor, tomadas no teto, faixa ECLIPSE no para-brisa, emblema e frisos das tampas dos dois porta-malas.
- Pintura: verde metálico, blocos pretos quadriculados, faixa rosa central e cortes rosa.
- Faróis com anel e sobrancelha rosa; lanternas rosa.
- Rodas nomeadas FL/FR/ML/MR/RL/RR no manifesto (`assets/vehicles/eclipse_chaos/manifest.json`).

**Áudio.** Admissão metálica com ressonância que sobe com o RPM; pulsação sincronizada no Overdrive; estalo mecânico e descarga pneumática discreta quando a recuperação começa.

## Medições (física a 120 Hz, assistências padrão)

### Reta

| Métrica | Medido | Meta |
|---|---|---|
| Potência máxima | 1921 cv | 1920 cv |
| Torque máximo | 3050 N·m | 3050 N·m |
| 0–100 km/h | 3,43 s (`measure-all`) / 3,6 s (largada sem controle de largada) | 2,8 s |
| 0–200 km/h | 7,1 s | — |
| Velocidade final | 383–384 km/h | 385 km/h |
| Carga estática por eixo | 36 / 33 / 31 % (soma = m·g) | — |

O 0–100 fica acima da meta porque só os quatro pneus traseiros tracionam, cerca de 64 % do peso. A aceleração fica limitada pela aderência e não pela potência. Para chegar perto da meta seria preciso mudar a tração ou a potência, o que a ficha não autoriza. Os outros carros X também ficam acima do 0–100 das próprias fichas nesta mesma ferramenta: Desintegração 4,11 s contra 2,8 s; Brasa 2,75 s contra 2,3 s.

### Recuperação

Cenário: 75 km/h, volante cheio com freio de mão, 2 s de drift sustentado com contraesterço e acelerador a 85 %; depois volante ao centro e acelerador a 30 %.

| Carro | Drift médio / máx. | Início da correção | Alinhado (< 6°) | Saída |
|---|---|---|---|---|
| **Eclipse** | 30° / 62° | **0,28 s** (meta ≤ 0,35) | **0,58 s** | 162 km/h |
| **Eclipse no Caos Absoluto** | 34° / 66° | **0,20 s** (meta ≤ 0,20) | **0,57 s** | 188 km/h |
| Trovoada / Caçador / Desintegração | 32–33° / 48–51° | — | **> 4 s** (continuam de lado) | 65–77 km/h |
| Black Sky / Underworld | 15° / 34° (não sustentam drift com os mesmos comandos) | — | — | — |

### Curva fechada

Volante cheio, velocidade mantida.

| Carro | 30 km/h: raio da trajetória | 50 km/h: 180° em |
|---|---|---|
| **Eclipse** | **2,8 m** | **4,82 s** |
| Brasa / Trovoada / Underworld / Black Sky / Kaze | 6,9–9,8 m | 5,28–6,09 s |

### Estabilidade e física

- **Alta velocidade** (acelerador cheio e volante a 120, 180 e 240 km/h): β máximo de 5–10°, e o carro recupera. Trovoada: 9–15°. Caçador: 9–16°.
- **Slalom a 120 km/h:** β máximo de 5°.
- **60 Hz contra 120 Hz:** 0–100 3,62 / 3,61 s, final 381,1 / 381,2 km/h, slalom com diferença de 0,13 m. Abaixo de 1 %.
- **Rodas no ar:** força de pneu e assistência zeradas (teste automático).

### Paridade com os rivais X

Ferramenta `tools/parity.mjs`: IA equivalente, 3 voltas por pista, nitro e modos desligados. Rivais: Trovoada, Desintegração, Brasa, Underworld e Stratum.

| Pista | Média dos rivais | Eclipse | Diferença | Batidas (Eclipse) | Batidas (rivais) |
|---|---|---|---|---|---|
| Distrito Neon | 92,06 s | 93,48 s | +1,5 % | 3/4/11 | 0–1 |
| Deserto Rubro | 83,40 s | 84,41 s | +1,2 % | 0/0/0 | 0–20 |
| Serra Verde | 68,69 s | 69,60 s | +1,3 % | 59/93/95 | 0–52 |
| Tríplice | 169,57 s | 171,78 s | +1,3 % | 8–12 | 0–42 |
| **Média** | | | **+1,34 %** (meta ≤ 2 %) | | |

Como a ficha pede, o Eclipse não lidera em tempo total: lidera na recuperação e nas curvas fechadas.

## Limitações declaradas (não implementado ou simplificado)

- **Tração alternativa:** a configuração com eixo dianteiro + um eixo traseiro não foi implementada; só o 6x4 padrão, nos dois eixos traseiros.
- **Freio seletivo e vetorização:** aplicados como torque de guinada limitado pela aderência, mais corte de torque. Não há modulação de pressão roda a roda.
- **Suspensão ativa:** usa as molas, os amortecedores e as barras do motor existente, sem lei de controle ativo própria.
- **Aerofólio:** sem ajuste assimétrico no drift (o aerofólio é simétrico).
- **Porta-malas:** os dois aparecem como tampas com frisos; não há compartimentos funcionais nem abertura de tampas.
- **Colisor:** a caixa de colisão é a mesma dos demais carros (dimensões do Eclipse), sem colisores compostos por peça.
- **IA:** a IA raspa muito o muro numa curva longa da Serra Verde; o tempo de volta fica dentro da paridade, e outros carros X também batem ali.
- **Atributos de apresentação:** controle, drift, agilidade e estabilidade usam os valores da ficha (100/100/98/100), porque as fórmulas genéricas de 4 rodas não enxergam três eixos nem o Chaos Balance. Velocidade, aceleração, frenagem, aderência e resistência continuam medidas pela física.
- **Aparelho real:** não houve teste num Android físico. O desempenho no celular não foi medido.
