# OVERDRIVE — Relatório da etapa: DNA automotivo (Guia V2)

Versão do jogo: **0.7.0**. Este relatório cobre as etapas **A, B e C** da seção 10 do guia e as etapas **A e B** da seção 11 (modelos/texturas). O que não está aqui **não foi feito** e está listado em *Pendências*.

## A. Inventário

### Veículos no catálogo (8)

| id | Marca | Categoria | Motor | Tração / dif. | Massa | Modo da marca |
|---|---|---|---|---|---|---|
| atlas_mille | Atlas | Compacto BR (hatch) | I4 1.4 turbo | FWD / aberto | 930 kg | Street Boost |
| grandal_ss6 | Grandal | Clássico BR (cupê) | I6 4.1 aspirado | RWD / autoblocante | 1240 kg | Torque Reserve |
| kaze_sora | Kaze | Esportivo JDM (cupê) | I4 2.0 turbo | RWD / autoblocante | 1250 kg | Drift Master |
| corvara_taurion | Corvara | Supercarro | V10 5.2 aspirado | AWD / autoblocante | 1430 kg | Aero Attack |
| aurex_tempesta | Aurex | Hipercarro | W16 8.0 quadriturbo | AWD / autoblocante | 1995 kg | Hyper Speed |
| tempest_trovoada | TEMPEST | Hipercupê | V12 6.5 aspirado | RWD | 1550 kg | Thunder Overdrive (velocidade) |
| tempest_estrondo | TEMPEST | Sedã de luxo | V12 6.8 biturbo | AWD | 2450 kg | Thunder Overdrive (sustentado) |
| tempest_exorcista | TEMPEST | Muscle blindado | V8 6.2 compressor | RWD | 1850 kg | Thunder Overdrive (arrancada) |

Modelos: gerados por código (`js/render/carModel.js`: loft de seções, decalques de faróis/lanternas/grades, aros extrudados). Não há arquivos GLB, UVs editáveis nem mapas PBR separados.

### Assets das marcas
- `assets/brands/<id>/symbol.webp` — os 18 símbolos oficiais do ZIP, convertidos de PNG para WebP (384 px) sem redesenho.
- `assets/brands/tempest/kirin_decal.webp` — decalque do Kirin (portas TEMPEST).
- O brasão TEMPEST foi removido do jogo a pedido do autor (v0.6.1).

### Conflitos e limitações encontrados
1. **12 das 18 marcas não têm carros** (Navor, Rotek, Borevan, Mordrak, Westforge, Veltrix, Rhevon, Solvane, Nordvex, Elytron, Terravox, Luminor). As tecnologias delas foram cadastradas, mas não há veículo para testar. A etapa C do guia pede protótipos de **Elytron** e a 11.B pede **Mordrak** e **Elytron**: impossível sem criar carros novos (o guia proíbe mudar o catálogo sem registro). Ficou pendente para aprovação.
2. **Não existe trem de força elétrico** na física (bateria, regeneração, motor sem câmbio). O Electric Surge fica "indisponível: requer trem de força elétrico" até isso existir.
3. **Não existe temperatura de motor** na física. Os modos usam uma **reserva térmica do sistema** (0–1): sobe enquanto o modo está ativo, esfria 0,04/s e bloqueia em 1. Isso está documentado como simplificação.
4. **`OVERDRIVE_AUDIO_PACK_V1` não foi enviado.** O áudio continua sintetizado e as assinaturas sonoras ficam só no registro, sem mudança audível nesta etapa.
5. **Danos são só numéricos**: o bloqueio por dano usa `damage ≥ 0,6`. Não há perda visual de aerofólio nem de suspensão.
6. O guia cita `symbol.png`; o jogo usa `symbol.webp`, convertido do mesmo arquivo, com caminhos em minúsculas.

## B. Registros (`js/data/dna.js`)

- **BRAND_DNA** (18): filosofia, DNA visual, família de motores, passiva, tecnologia adaptativa, modo, assinatura de nitro (cor e estilo), áudio, divisão esportiva, pontos fortes e fraqueza.
- **TECHNOLOGIES** (18 modos): requisitos físicos, parâmetros, duração, recuperação e custo térmico. A TEMPEST tem três variantes, uma por modelo.
- **VEHICLE_DNA** (8): motor, chassi, equipamentos e modo/variante de cada carro.
- `buildRuntime` resolve o modo e verifica o equipamento instalado (`rt.mode`). Se falta o componente, o modo fica indisponível com o motivo.
- **Save v5** (migração 4→5): `settings.brandModes = true` e a tecla `M`. Saves antigos são preservados.

## C. Modos de desempenho (física)

Máquina de estados no passo físico fixo, independente do FPS: **indisponível → pronto → ativo → recuperação → pronto**, mais **bloqueado** (por temperatura ou dano). O modo desliga ao cruzar a chegada, ao reposicionar o carro e, no Hyper Speed, ao esterçar ou frear (reta segura). A IA usa as mesmas regras e custos e só decide quando acionar. Nas configurações, "Modos das fabricantes" desliga os modos para todos.

| Modo | O que muda na física | Ativo / recarga / calor por s |
|---|---|---|
| Street Boost (Atlas) | pressão-alvo do turbo ×1,25 | 6 s / 25 s / 0,12 |
| Torque Reserve (Grandal) | +8 % de torque até 65 % do corte | 6 / 20 / 0,10 |
| Drift Master (Kaze) | autoblocante +0,30 de travamento e +80 N·m de pré-carga; TCS não corta potência com o carro de lado | 8 / 25 / 0,06 |
| Aero Attack (Corvara) | apoio ×1,25, arrasto ×1,08 | 8 / 25 / 0,04 |
| Hyper Speed (Aurex) | arrasto ×0,90, apoio ×0,75; só em reta | 8 / 30 / 0,05 |
| Thunder Overdrive — Trovoada | +8 % de torque de 50 % ao corte | 6 / 30 / 0,14 |
| Thunder Overdrive — Estrondo | +5 % de torque em toda a faixa | 8 / 25 / 0,08 |
| Thunder Overdrive — Exorcista | +10 % de torque até 80 % do corte | 4 / 20 / 0,20 |

Nenhum modo mexe no atrito dos pneus. O nitro universal continua separado.

### Interface
- **HUD**: ícone, nome, estado, tempo restante ou recarga, barra de reserva térmica e motivo de bloqueio.
- **Comandos**: botão **MODO** no toque, tecla **M** (remapeável) e **L3/R3** no controle.
- **Concessionária**: bloco DNA com tecnologia, filosofia, modo, pontos fortes e fraqueza.
- **Garagem**: aba **DNA** com a ficha completa, os equipamentos e a **medição antes/depois** feita pela física (60 e 150 km/h).
- **Fabricantes**: o painel mostra a tecnologia e a divisão de cada uma das 18.

## Seção 11 — Etapas A e B (modelos)

- **Proteção TEMPEST**:
  - teste automatizado com hash SHA-256 dos dados dos três modelos e dos arquivos da marca;
  - comparação pixel a pixel dos três carros em quatro ângulos antes e depois: diferença máxima de 8/255 (ruído de renderização), nenhum pixel acima de 16/255;
  - a pintura original da TEMPEST continua em `drawLivery`, sem alterações; as demais marcas usam uma função separada (`drawBrandLivery`).
- **Protótipo ATLAS**:
  - silhueta de hatch, com vidro traseiro inclinado no lugar da traseira de perua;
  - faróis trapezoidais com DRL em "A" abstrato e projetor retangular;
  - grade estreita com moldura prata, filete azul-petróleo e símbolo oficial;
  - lanternas verticais segmentadas;
  - rodas de cinco raios robustos;
  - prata acetinada com lâminas azul-petróleo e soleira grafite (pintura "Original Atlas").
- **Protótipo KAZE**:
  - faróis afilados curvos com sobrancelha de LED;
  - entrada de ar baixa e curva com filete ciano;
  - lanternas em arcos concêntricos;
  - aros leves de 12 raios;
  - branco perolado com linhas de fluxo ciano (pintura "Original Kaze").
- A física, os preços e as classes de Atlas e Kaze não mudaram (testes de desempenho medidos inalterados). Saves existentes mantêm a pintura escolhida; a nova pintura de fábrica aparece em "Pintura → Original".
- Imagens de comparação: `docs/img/cmp_atlas_kaze.webp`.

## Testes executados (`npm test`: 68 passaram, 0 falharam)

23 testes novos, além dos 45 anteriores, que continuam passando:
- 18 marcas com DNA e tecnologia; ids estáveis.
- Os 8 carros com modo disponível e dentro das faixas do guia (3–8 s ativo, 15–35 s de recarga, 5–12 % de torque).
- Requisitos físicos: Drift Master exige tração traseira e autoblocante; Street Boost exige turbo.
- Modo não acionado = física idêntica, bit a bit, a modos desligados.
- Ganho medido com o modo ligado:

  | Carro | Cenário | Ganho |
  |---|---|---|
  | Atlas | 60 km/h | ~+5 % |
  | Grandal | retomada em 4ª a 60 km/h | ~+9 % |
  | Trovoada | 180 km/h | ~+5 % |
  | Estrondo | 60 km/h | ~+3 % |
  | Exorcista | 140 km/h | ~+2 %; limitado pela tração até ~140 km/h, então o torque extra quase não aparece (correto: o modo não cria aderência) |

- Drift Master não aumenta a aceleração em reta (±1 %).
- Aero Attack: +25 % de apoio e +8 % de arrasto medidos. Hyper Speed: −10 % de arrasto medido, e desliga ao esterçar.
- Ciclo completo de estados com duração e recarga exatas (±0,05 s); bloqueio por temperatura e por dano; reposicionar encerra o modo.
- Hash da TEMPEST e migração de save v4→v5.
- Teste manual no navegador (renderização por software):
  - corrida com o Street Boost ativado pela tecla M, com o HUD mostrando "Ativo 6 s";
  - a IA ativou o Torque Reserve por conta própria;
  - concessionária e aba DNA conferidas por captura de tela.

## Pendências (não feito nesta etapa)

1. **Aprovação visual** de Atlas e Kaze (seção 11.6 C) antes de aplicar a linguagem às outras marcas com carros (Grandal, Corvara, Aurex).
2. **Carros para as 12 marcas sem modelo**, entre eles Mordrak e Elytron, pedidos como protótipos. Elytron exige trem de força elétrico (bateria, regeneração, sem escapamento, impulso elétrico no lugar do nitro).
3. **Efeitos de nitro por marca** (cor e estilo cadastrados, ainda não aplicados às partículas), animação de ignição e painel por marca.
4. **Áudio por marca**: depende do `OVERDRIVE_AUDIO_PACK_V1`.
5. **Seção 8 do guia**: reputação por fabricante, divisões com peças exclusivas e eventos por marca.
6. **Danos visuais** (perda de aerofólio, suspensão) e bloqueio do modo por componente perdido.
7. **Modelos GLB/PBR**: o pipeline atual é procedural. Mapas PBR separados exigem modelagem externa (Blender), porque o SpriteCook gera imagens 2D, não modelos nem mapas PBR utilizáveis.
8. **Medição em Android real** (FPS e memória). Tudo aqui foi medido em renderização por software.

## Como reproduzir
```bash
npm test                     # 68 testes
npm start                    # http://localhost:8080 — corrida: tecla M ativa o modo; Garagem → aba DNA
# comparação visual: dev/showroom.html?cars=atlas_mille,kaze_sora&az=35
```
