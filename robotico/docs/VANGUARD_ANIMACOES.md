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
| 2. Queda e recuperação (mão e joelho, parede; variantes de bruços, costas e lado) | PARCIAL: ragdoll ativo e recuperação com mão/joelho/parede existentes; faltam variantes de escada, rampa, destroços e membro danificado |
| 3. Combo desarmado de 6 golpes (6+3 ticks) | EM VALIDAÇÃO: soco E, soco D, chute lateral, cruzado, chute frontal, golpe hidráulico. Janela de contato nos quadros 2–5; anda enquanto golpeia; tecla 4/0 ou chip sob o botão de troca |
| 4. Armas: cadência, cargas 12/24/4 e recargas de 72/108/168 ticks | EM VALIDAÇÃO: lâmina com corrente de 5 cortes a cada 9 ticks; fuzil a cada 0,22 s; canhão em ciclo de 54 ticks com carga de 26. Recarga estilizada em 6 fases (EMPTY → OPEN → CELL_REMOVED → CELL_INSERTED → SEALED → READY) com célula que passa da arma para a mão e para o quadril; troca, dash, defesa ou queda pausam e a recarga retoma no início da fase. Ver `js/mech/reload.js` e as clipes `*_recarga` em `tools/animview.html` |
| 5. Defesa perfeita e contra-ataque "Reversão Mecânica" (18f) + 3 contras armados | FALTA |
| 6. Idle longo "Calibração geral" (216f) | FALTA |
| 7. Emote "Venha enfrentar" (300f) | FALTA |
| 8. Finalização "Protocolo de Desativação" (240f) | FALTA. A base existe: `rig.detachSegment` / `rig.setDamage` para arrancar placas e membros |
| 9. Finalização contra o Invokar "Protocolo Colossal" (540f) | FALTA. Depende da validação do rig do Invokar |

## Conflitos com versões anteriores, a confirmar

- As habilidades dos núcleos no TXT (cap. 09) diferem dos valores atuais em `js/data/equipment.js`. Exemplos:
  - Ignis: +35% de força e +25% de estabilidade, em vez de +35% de dano e +10% de movimento.
  - Cryon: até −40 °C, em vez de −35 °C com onda lenta.
- Pela regra do TXT, os nomes e valores novos substituem os antigos. A troca será aplicada na etapa de combate.
