# Vanguard — registro de animações (Bíblia de animações, cap. 01 e 24)

Este arquivo registra o que existe de fato no código, e não uma lista de nomes. Para validar visualmente, abra `tools/animview.html`: tem cenário neutro, sem efeitos de combate, câmera lateral/frontal/traseira/3/4 e roteiros repetíveis.

**Legenda**
- **OK**: implementado e coberto por teste automático, além de revisão visual.
- **PARCIAL**: existe uma versão procedural que ainda não segue os quadros do TXT.
- **FALTA**: não implementado.

Referência visual atual: `refs/vanguard_v3/` (corpo, cabeça, tronco, pernas, braços, mãos, pés).

## Etapa 1 — Locomoção (em validação)

| Ação | Estado | Notas |
|---|---|---|
| Idle base (microcorreções de servo, varredura de sensores) | OK | `_body` micro, `_head` varredura |
| Andar / correr para a frente | OK | ver "Ciclo do Vanguard" abaixo |
| Arranque (compressão antes da 1ª passada) | OK | O pé sai no mesmo tick do comando; a pelve afunda por mola |
| Frenagem (amortecimento proporcional à velocidade) | OK | Os pistões cedem sem travar o joelho; o tronco inclina para trás pela desaceleração |
| Giro 90/180 (cabeça antecipa, pés se reposicionam) | PARCIAL | Os passos de acomodação reorientam os pés; ainda falta pivô dedicado no pé externo |
| Strafe / recuo / diagonais com mira | OK | O tronco segue a mira e quadril e pés fazem o strafe; controltest cobre trava + joystick |
| Passo corretivo (equilíbrio) | OK | `_forceStep` |
| Salto (preparação, ar, pré-contato, aterrissagem) | OK | Altura derivada da física |
| Dash frente/trás/laterais (poses distintas) | OK | Sem dash aéreo dedicado |
| Subida e descida de rampa/escada | PARCIAL | IK de pé com raycast no chão real, sem clipe próprio |
| Defesa (guarda, base alarga) | OK | Sem defesa perfeita |

### Ciclo do Vanguard: "passadas firmes, giro controlado"

- Contato de calcanhar (−0,24 rad). A sola desce sob carga logo após o contato, e o calcanhar sobe no fim do apoio (desprendimento do antepé).
- Pelve:
  - transfere o peso para o pé de apoio (5,5 cm);
  - o quadril do lado em balanço cai (0,06 rad);
  - o quadril avança com a perna da frente, calculado a partir da posição real dos pés.
- Peito: contra-gira e nivela os ombros.
- Braços: balançam em oposição às pernas, a partir da diferença real entre os pés.
- Pé em balanço:
  - descola primeiro, com pico de altura em cerca de 42% do balanço;
  - faz um arco lateral para fora (4 cm), o que evita raspar no tornozelo de apoio, já que o chassi ficou mais largo;
  - a ponta sobe no meio do balanço.
- Pelve mais baixa no duplo apoio ao andar; na corrida, mais baixa no meio do apoio.
- Parâmetros em `js/data/chassis.js` → `gait`: `sway`, `hipRoll`, `swingOut`, `armOut`, `startDip`. Cada chassi terá valores próprios, para ser reconhecível só pelo ritmo e pela silhueta.

## Etapas seguintes (ordem do cap. 26-B)

| Etapa | Estado |
|---|---|
| 2. Queda e recuperação (mão e joelho, parede; variantes de bruços, costas e lado) | EM VALIDAÇÃO: leitura do terreno no início (inclinação, degraus, destroços, atrito) e de danos. Cada apoio é testado antes de receber carga (material e corpo solto; ponto plano, firme e ao alcance do ombro/quadril; anéis de 13 e 26 cm para replanejar) e fica preso à superfície (coordenadas locais do colisor) até o membro sair do apoio; troca de apoio por passo em arco. De costas/lado: o braço de baixo apoia o antebraço junto ao tronco e o de cima cruza no giro (quadros 4–32). Mão e joelho: palmas no chão 29–45, a palma D sai e empurra a coxa logo acima do joelho da frente 46–74. Rampa: tronco inclina para o lado de subida (metade da inclinação), pé acompanha a normal e o ritmo fica mais lento. Escada: mãos e pés em degraus distintos, sem apoiar na borda; a base da pelve segue a altura real dos pés. Destroços: apoio frágil é testado (o destroço solto cede) e rejeitado. Sem apoio firme para as duas mãos: rasteja 0,38 m por ciclo e replaneja (no máximo 2 ciclos); com a frente bloqueada procura outra direção livre e, cercado, levanta devagar com apoio fraco. Sem espaço para ficar de pé (destroço sobre o corpo, vão estreito): rasteja até um ponto onde a cápsula do corpo cabe. A transferência de peso espera a mão pousar no apoio firme (replanejamento) e a palma plantada vai direto ao ponto, sem mola; a mão solta a 97% do alcance real do braço (antes era arrastada). Queda (ragdoll): arremesso proporcional ao golpe (golpe médio ~3 m, pesado ~5 m; antes ~8 m em qualquer queda), perda de energia ao tombar e motores internos que não movem o centro de massa (antes o corpo travado entre degraus se autopropulsionava). Perna danificada (≤ 25%): fica atrás e aberta, a perna boa assume o passo, a pelve desloca para o lado bom e os propulsores auxiliam se houver energia. Parede só vale se continuar 0,7 m acima do ponto (espelho de degrau não conta). Câmera sobe como grua quando encurralada. Ver `js/mech/recovery.js`, `startRecovery`/`_recover` em `js/mech/animator.js` e o cenário `recovery` de `tools/controltest.mjs` (REC_SHOTS=1 gera capturas) |
| 3. Combo desarmado de 6 golpes (6+3 ticks) | EM VALIDAÇÃO: soco E, soco D, chute lateral, cruzado, chute frontal, golpe hidráulico. Janela de contato nos quadros 2–5; anda enquanto golpeia; tecla 4/0 ou chip sob o botão de troca |
| 4. Armas: cadência, cargas 12/24/4 e recargas de 72/108/168 ticks | EM VALIDAÇÃO: lâmina com corrente de 5 cortes a cada 9 ticks; fuzil a cada 0,22 s; canhão em ciclo de 54 ticks com carga de 26. Recarga estilizada em 6 fases (EMPTY → OPEN → CELL_REMOVED → CELL_INSERTED → SEALED → READY) com célula que passa da arma para a mão e para o quadril; troca, dash, defesa ou queda pausam e a recarga retoma no início da fase. Ver `js/mech/reload.js` e as clipes `*_recarga` em `tools/animview.html` |
| 5. Defesa perfeita e contra-ataque "Reversão Mecânica" (18f) + 3 contras armados | EM VALIDAÇÃO: janela de 4 ticks antes do impacto real (8 com a opção de acessibilidade), nova pressão obrigatória e antispam de 14 ticks; token preso à recuperação real do atacante (alvo de treino: aríete 44–74; Titã: garras 35–55); ATAQUE vira CONTRA-ATAQUE. Reversão 18f com passo curto de aproximação, soco cruzado (F4–7) e chute frontal (F8–12), 8 UE, dano dividido 45/55. Lâmina 15f (1 carga), fuzil 16f (tiro no F10), canhão 30f (emissão no F21); arma sem carga ou canhão em cadência usa a Reversão espelhada com a mão livre. Ver `js/mech/counter.js` e as clipes `contra_*` |
| 6. Idle longo "Calibração geral" (216f) | EM VALIDAÇÃO: inicia após 8–14 s sem comando em situação segura, repete com intervalo mínimo de 14 s, cancela no primeiro comando ou dano. Postura, giro de cintura, alinhamento dos ombros, dedos em cascata, varredura do visor com pulso do núcleo, dois toques do calcanhar D sem deslizar |
| 7. Emote "Venha enfrentar" (300f) | EM VALIDAÇÃO: botão PROVOCAÇÃO acima do joystick (tecla G), recarga de 15 s, evento de ameaça no F90 (drones entram em combate), dedos da mão E chamam duas vezes em cascata, punho D bate na palma no F242 (som metálico, sem volume de dano). Armado: só a mão livre gesticula |
| 8. Finalização "Protocolo de Desativação" (240f) | EM VALIDAÇÃO (alvo de treino): INTERAGIR vira FINALIZAR com alvo hostil a até 2 m, HP <= 12% e trajetória livre; confirmação manual (F / INTERAGIR). Alvo reservado por ID (para de revidar). F1–32 aproxima por passadas reais até 0,95 m da base (sem teleporte) e o antebraço E desvia; F41–47 soco E e F56–62 soco D nas placas frontais; F84–114 apoio na perna E e chute frontal D (F96–103), a coluna hidráulica do alvo cede; F121–165 a mão E prende a borda da placa danificada (IK no ponto real), dedos fecham em cascata, tração na dobradiça e a placa sai no F158 e fica na mão; F166–184 pulsos do núcleo pelo ombro D e o pistão acumula; commit no contato do golpe hidráulico (janela F185–194): destruição única e apagamento dos circuitos da frente para as costas; F206 solta a placa (cai no piso), F208–228 passo curto para trás, guarda no F240. Antes do commit o alvo fica com HP mínimo 1; impacto forte no jogador aborta e libera a reserva com o HP real. Armado: a arma vai ao encaixe (F0–10) e volta à mão (F212–222). Câmera diagonal com aproximação no último contato e recuo (opção “Câmera cinematográfica nas finalizações”). Ver `js/mech/finisher.js` e o cenário `finisher` de `tools/controltest.mjs` (FIN_SHOTS=quadros gera capturas) |
| 9. Finalização contra o Invokar "Protocolo Colossal" (540f) | EM VALIDAÇÃO: evento de vulnerabilidade final do Titã (fase 3 com integridade <= 12%: ajoelha com o núcleo exposto por até 10 s; depois também vale na desestabilização da fase 3). INTERAGIR vira FINALIZAR a até 4,5 m da posição de apoio da pata dianteira mais próxima, com rota livre. F1–80 passadas até a pata; F95–101 soco E, F109–115 soco D e F137–144 golpe duplo coordenado na junta (pulso da pata); a pata perde apoio e o peso passa às outras três; F166–236 recua e o peito desce; F241–262 vai diante da pétala inferior; F262–330 as duas mãos seguram a pétala (IK nos pontos da borda, dedos em cascata) e a alavanca limitada abre o acesso; F334–362 passo até o núcleo, pulsos do núcleo do Vanguard pelo braço D; commit no contato com o núcleo (janela F396–408, medido no F396): primeiro a perda de potência (olhos, núcleo e linhas de energia apagam em 2,2 s) e só depois o colapso; F426–476 recua da queda e volta à guarda. Antes do commit o Titã fica com HP mínimo 1; abortar devolve o Titã à desestabilização com o HP real. A câmera fica do lado externo e não entra no corpo do Titã durante a coreografia. Ver `FINISHER_VANGUARD_TITAN` em `js/mech/finisher.js`, os métodos `finisher*` de `js/boss/invokar.js` e a seção "protocolo colossal" de `tools/bosstest.mjs` (capturas `col_*.png`) |

## Conflitos com versões anteriores, a confirmar

- Núcleos: os nomes e valores do TXT (cap. 09) substituíram os antigos em `js/data/equipment.js`:
  - Ignis: Sobrecarga de Atuadores.
  - Cryon: Resfriamento Forçado; não desacelera mais os inimigos.
  - Voltrix: Impulso de Alta Frequência.
  - Aegiron: Blindagem Adaptativa; sem barreira.
  - Nexoris: Inversão de Polaridade; só atrai metal.
  - Passivas novas: Recuperação Termoenergética, Eficiência Térmica, Recuperação Cinética, Absorção de Impacto e Ancoragem Eletromagnética.
  - Entrada, sustentação e saída em quadros alimentam os mecanismos do corpo: anéis, válvulas, ventilação, placas, capacitores, bobinas, bocais, emissores, radiadores e base.
  - Ver `js/game/cores.js` e o cenário `cores` de `tools/controltest.mjs`.
- Cor do Voltrix: o TXT fala em losangular amarelo e a referência visual enviada antes era violeta. Decisão do usuário: amarelo (modelo 3D, janela de energia, arcos do dash e da habilidade, ícone do hangar). A forma continua a da referência.
