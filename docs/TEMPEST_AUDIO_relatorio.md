# TEMPEST (rebalanceamento) e identidade sonora: relatório (v0.11.0)

## 1. TEMPEST: física nova, arte preservada
- **Arte:** o bloco `model` dos três carros, o Kirin e o símbolo não mudaram. O teste confere por hash.
- **Renders:** comparados a v0.10.0, diferem por deslocamento de 1–5 px. A nova distribuição de peso move o centro de gravidade na cena e a suspensão assenta diferente. Depois de alinhar as imagens, sobram 0,5–1,6 % de pixels diferentes, quase todos nas rodas.
- **Física:** motores, câmbios, massas, tração, aerodinâmica, nitro, blindagem e modos foram trocados pela ficha. Os resultados abaixo são **medidos** na física do jogo (pista plana, pneus na temperatura ideal).

| | Exorcista (ficha → medido) | Estrondo (ficha → medido) | Trovoada (ficha → medido) |
|---|---|---|---|
| Motor | Thunder Destroyer V8 8.8 com compressor | Thunder Titan V12 9.0 biturbo | Thunder Sovereign V12 8.0 aspirado |
| Potência / torque | 1000 cv / 1150 N·m → **1002 / 1150** | 900 / 1300 → **903 / 1299** | 1050 / 950 → **1065 / 950** |
| Limite | 8200 rpm | 7200 rpm | 10 000 rpm |
| Massa, distribuição, tração | 1850 kg, 51/49, AWD (25/75 → 30/70) | 2450 kg, 53/47, AWD | 1550 kg, 48/52, RWD |
| Câmbio | sequencial 8 com as relações da ficha (final 3,73) | automático 9 (final 3,45) | sequencial 8 (final 3,85) |
| 0–100 | 3,2 → **2,9 s** | 3,8 → **3,2 s** | 2,8 → **4,6 s** |
| 0–200 | 8,6 → 7,3 s | 10,8 → 9,5 s | 7,4 → 9,0 s |
| 0–300 | 22 → 18,7 s | ~29,5 → 25,1 s | 17,8 → **16,4 s** |
| Velocidade final | 335 → **335** (limitador eletrônico) | 300 → **300** (limitador eletrônico) | 365 → **374 km/h** |
| Preço / raridade | R$ 2.750.000, Lendária | R$ 2.400.000, Lendária | R$ 2.950.000, Lendária |
| Blindagem (acúmulo de dano) | Combat: 75 % | Fortress: 55 % | Light: 115 % |

**Notas honestas**
- **Arrasto:**
  - **Exorcista:** com o Cd 0,39 da ficha e 1000 cv, o carro passaria de 380 km/h. O Cd efetivo ficou em 0,50 (A = 2,3 m²: placas, ganchos e aerofólio robusto), o que leva o 0–300 para perto da meta, e há um limitador eletrônico de 335 km/h.
  - **Estrondo:** mantém o Cd 0,36 e é limitado eletronicamente a 300 km/h. Sem o limitador, chegaria a ~360.
  - **Trovoada:** tem asa ativa (Lightning Wings). O Cd base é 0,30 e sobe com a asa em alta velocidade, chegando a 374 km/h.
- **0–100 da Trovoada:** 4,6 s contra 2,8 s. É tração traseira com 1065 cv: patina até ~140 km/h, e a aderência não foi inflada. Ela vence os outros dois na velocidade final e no 0–300, como a ficha pede.
- **0–100 de Exorcista e Estrondo:** como têm tração integral, arrancam mais rápido que a Trovoada.
- **Índices da tela (0–100):** saem da física. A ordem da ficha (Exorcista com controle 100 etc.) não foi forçada:
  - classes medidas: Exorcista **S+**, Estrondo **S**, Trovoada **X**;
  - especializações calculadas: Exorcista Explosão/Resistência, Estrondo Explosão/Resistência, Trovoada Explosão/Controle.
- **Pneus da ficha:** foram mantidos os raios atuais para não alterar a arte. As medidas da ficha dão raios até 7 mm diferentes.
- **Dirigibilidade:** a bancada com os três novos não teve giros. Deriva máxima de 4–13°; desvio de faixa na máxima de 6–7°; drift de freio de mão de 30–42°.

### Overdrives (tecla M ou botão MODO; consomem nitro, têm recarga, bloqueio térmico e limite de torque)

| | Duração / recarga | Efeito na física |
|---|---|---|
| **Domínio da Tempestade** (Exorcista) | 12 s / 40 s | até +20 % de potência, com entrada progressiva em 1,5 s; autoblocante +0,15 (Storm Balance) |
| **Estrondo Imperial** (Estrondo) | 15 s / 45 s | até +15 % de potência e no máximo +12 % de torque no mapa. Proteção estrutural extra: o dano acumula a 85 % (regra de jogo, desligável em Configurações → Física e assistências) |
| **Ruptura Celestial** (Trovoada) | 8 s / 40 s | até +30 % de potência; arrasto −12 % só em reta segura (volante centrado, sem freio e sem deriva) |

## 2. Identidade sonora (Web Audio, **100 % sintetizada**)
O projeto **não contém gravações** de motor. Os perfis ficam em `js/data/audioProfiles.js`, separados do motor de áudio (`js/game/audio.js`). Não foi criada a pasta `assets/audio`, porque não há arquivos; se forem acrescentadas amostras licenciadas, elas entram pelos perfis.

**Motor**
- Harmônicos de combustão (PeriodicWave). A frequência de ignição segue cilindros·RPM/120, sem fator de tom.
- Ordens por arquitetura: I4, I6, V8 de virabrequim cruzado (borbulho de meia ordem), V10, V12 e W16.
- Três timbres (baixa, média e alta rotação) com crossfade equal-power.
- Caminhos separados de **carga** (saturado e brilhante) e **desaceleração** (abafado).
- Escape, admissão e câmbio (engrenagens retas nos sequenciais).
- Turbo e compressor **só soam se instalados no runtime**: a Trovoada aspirada não tem assobio, e instalar turbo num Grandal faz ele aparecer.

**Transientes** (com variação e cooldown)
- partida (motor de arranque, pega e assinatura da marca);
- troca (corte, estalo e assinatura), redução com blip, estouros na desaceleração e corte de giro;
- nitro (início, sustentação e fim) e desligamento (último pulso).

**TEMPEST: Thunder Engine**
- Trovão na partida e trovão distante, esparso, na marcha lenta.
- Descargas elétricas proporcionais à carga em média e alta rotação.
- Trovão curto na redução, estrondos esparsos na desaceleração (cooldown de 1,6–2,5 s) e descarga crescente no nitro.
- O Overdrive intensifica as descargas e solta um trovão maior.
- Timbres por modelo:
  - Exorcista: trovão seco e preciso, descargas regulares;
  - Estrondo: trovão longo, grave e reverberante, com biturbo discreto;
  - Trovoada: relâmpagos rápidos e agudos, com corte de giro elétrico.

**DESORDEM: Abyss Wolf**
- Rosnado (AM áspero com formantes) em baixa rotação e carga.
- Uivo (formantes que sobem com o RPM) em alta rotação.
- Respiração na admissão.
- Estalo de escape como rosnado interrompido.
- Transientes:
  - mordida seca na troca;
  - rosnado descendente na redução;
  - uivo e rugido no nitro e no modo;
  - rosnado dissipado ao desligar.
- Timbres por modelo: Apocalipse com rosnado mais grave e longo e uivo baixo; Caçador com rosnado curto e uivo mais agudo.

**Efeitos**
- **Pneus:** escorregamento com tom pelo ângulo de drift, travamento, rolagem e cascalho.
- **Suspensão:** batente e aterrissagem.
- **Freios:** chiado com o disco quente em baixa velocidade e pulsos de ABS.
- **Colisões:** a energia define o volume e as camadas (pancada, metal ressonante e vidro nos impactos fortes).
- **Ambiente:** vento, chuva e reverberação no túnel (Distrito Neon).

**Mixagem**
- Buses separados (motor, efeitos, **ambiente**, música e interface), compressor e limitador.
- Opção **"Reduzir graves e estrondos"**.
- Câmera cockpit abafa os agudos e reforça a vibração.
- Doppler no rival mais próximo.
- O áudio é suspenso com o app em segundo plano.

### Testes de áudio executados (bancada offline `dev/audiotest.html`, todos os 10 carros)
Varredura de 7 s por carro: marcha lenta, aceleração plena até o corte, corte e desaceleração, com uma troca, uma redução e um estouro.
- **Clipping:** nenhum (pico de 0,48–0,66 com limitador).
- **Valores inválidos:** nenhum.
- **Nível:** RMS parecido entre os carros (0,106–0,125).
- **Frequência dominante na marcha lenta = frequência de ignição:** Atlas 28 Hz, Grandal 35, Kaze 30, Aurex 120, Estrondo 65, Exorcista 57, Apocalipse 53. Os outros mostram o 2º harmônico ou a meia ordem do V8 cruzado, como esperado.
- **Espectrogramas** conferidos: harmônicos acompanham o RPM, transientes aparecem nas trocas e no estouro, e a Trovoada é mais brilhante, com descargas.
- **Jogo no navegador:** test drive da Trovoada, com perfil "relâmpago", sem turbo, e Overdrive ativo sem erros.
- As amostras renderizadas estão em `OVERDRIVE_amostras_motor.zip` (WAV): são a síntese real do jogo.

## 3. Pendências (não feitas)
- **Gravações:** não há; tudo é sintetizado. Os loops por gravação, a síntese granular e o catálogo sonoro dos 44 modelos planejados ficam para quando esses carros existirem.
- **Áudio por dano e oclusão:** não implementados.
- **Vozes de rivais:** só a do rival mais próximo tem voz.
- **Itens da ficha que o jogo ainda não tem:** malhas PBR com mapas, danos localizados, replay e multiplayer.
- **Celular:** a escuta e o desempenho num Android real não foram testados.
