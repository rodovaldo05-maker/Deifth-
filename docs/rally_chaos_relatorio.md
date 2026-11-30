# Rally Chaos V2 — Território do Caos: relatório de implementação e testes (v0.17)

Ficha: `OVERDRIVE_Rally_Chaos_V2_Campo_Aberto`. O modo é **separado** (pasta `js/chaos/`). Não muda corridas, fichas, carros nem controles dos outros modos: a pista atual fica escondida durante a partida e volta ao sair. Todo o armamento é fictício (parâmetros de videogame).

## Onde está cada parte

| Sistema da ficha | Arquivo |
|---|---|
| Arena 5 × 5 km por semente: relevo, superfícies, rochas, colisores, suprimentos, pontos de reaparecimento, validação | `js/chaos/arena.js` |
| Streaming visual: setores de 250 m (grade 20 × 20), pré-carga na direção do movimento, terreno distante em baixa resolução, rochas instanciadas | `js/chaos/arenaRender.js` |
| Armas, munição, recarga, calor, montagem | `js/chaos/weapons.js` |
| Pontuação, combo, regras anti-abuso, drift válido | `js/chaos/score.js` |
| Partida | `js/chaos/session.js` |
| IA de combate | `js/chaos/ai.js` |
| Efeitos de combate (pool) e céu | `js/chaos/visuals.js` |
| Menu, HUD e tela final | `js/chaos/ui.js` |
| Integração com o app | `js/chaos/appChaos.js` |

A partida (`session.js`) reúne:
- dano por zonas;
- armas e projéteis;
- colisões ofensivas;
- reaparecimento;
- diretor de partida;
- suprimentos;
- eventos;
- chefe;
- placar e desempates.

A física é a mesma dos outros modos (`Vehicle`), em passo fixo de 60 Hz, com interpolação visual e até 5 passos acumulados por quadro. O Eclipse usa os seis contatos de roda normalmente. As superfícies novas ficaram em `tire.js` (terra 1,00, cascalho 0,80, areia 0,65, rocha 0,90 e gramado 0,75, relativos à terra). A aderência é interpolada na transição entre manchas (`rayOut.gmul` no veículo). Marcas e poeira saem por roda; a chave de efeitos passou a comportar 6 rodas.

## Implementado

### Modalidades e regras
- **Modalidades:** todos contra todos, equipes 4×4, sobrevivência (sem reaparecimento), caça ao chefe e modo livre.
- **Duração:** 5, 10 ou 15 minutos, ou sem limite.
- **Veículos:** de 8 a 32. O padrão é 24 no PC, 12 no celular e 8 no modo Mínimo.
- **Desempate:** pontos, depois destruições, depois menos derrotas.
- **Reaparecimento:** depois de 5 s, fora da visão imediata do jogador, com proteção de 3 s que é cancelada ao atacar.

### Arena
- Terra compactada predomina. Há manchas de areia com dunas, cascalho, solo rochoso e gramado seco.
- Montanhas na periferia fecham o mapa, com aviso de limite antes da borda.
- Relevo: 68 crateras e rampas naturais.
- Rochas: 2.797 no total. As 706 grandes e médias têm colisor e ficam em grupos nas regiões externas, com corredores de pelo menos 11 m; o centro tem poucas.
- 4 suprimentos (reparo e munição) e 64 pontos de reaparecimento validados.

### Pontuação
Valores da seção 4 da ficha:
- **Ações:**
  - drift 20/s, ou 60/s no extremo (contado por segundo);
  - proximidade em drift +150, uma vez por passagem;
  - salto com aterrissagem válida +200;
  - acerto +25, no máximo 4 por segundo por alvo;
  - colisão ofensiva +100, uma vez por par a cada 3 s e com impacto mínimo;
  - componente destruído +250.
- **Destruições:** IA +1000; competidor +1500; dupla destruição +2500 (uma por janela de 4 s); chefe +5000; assistência vale 30% da destruição.
- **Multiplicador:** sobe +0,25 por ação diferente da anterior, até 10×; expira após 5 s sem ação e zera na derrota.
- **Não pontuam:** aliados, autoataques, alvos protegidos e rochas.
- **Evento de dano:** cada dano gera um evento único com id, tick, atacante, alvo, dano efetivo e tipo, e a pontuação deduplica por esse id.

### Drift válido
- Acima de 35 km/h, com ângulo de 15° a 85°, por pelo menos 0,5 s e com metade das rodas no chão.
- Conta como extremo acima de 45°. Há histerese na entrada e na saída.
- Não pontua de ré, no ar, nem até 1,5 s depois de um impacto.

### Armas
- Os 8 tipos da ficha, com os valores dela.
- Montagem: dois leves, ou um pesado mais um utilitário. A massa do equipamento entra na massa e na inércia do carro.
- Montagem no teto, na frente ou nas laterais. A torreta gira com interpolação, e o disparo sai do emissor calculado pela pose física.
- **Calor:** sobe a cada disparo e trava acima do limite.
- **Teto de dano por segundo:** 90 por atacante por alvo; nenhuma eliminação instantânea.
- **EMP:** sem dano direto; −20% de potência e menos assistência por 2 s.
- **Minas:** duram 15 s, no máximo 3.

### Dano
- Vida de 1000. A mitigação vem da blindagem da ficha de cada carro, com teto de 65%.
- Zonas com efeito progressivo, sem nunca tirar todo o controle:
  - motor reduz o torque em até 45%;
  - pneus perdem até 22% de aderência;
  - laterais fazem o carro puxar levemente para o lado.
- Colisões usam o impulso do solver, sem força duplicada.
- Destruição gera destroços visuais e desativa o carro.
- O reparo recupera 25% em 4 s e é interrompido por dano. Os suprimentos voltam em 30 s.

### IA e diretor de partida
- **IA:** estados de explorar, perseguir, atacar, esquivar, recuperar, reparar, fugir e disputar objetivo. Decide a ~5–10 Hz, conforme a dificuldade.
- **Papéis:** leve, interceptador, pesado, atirador e chefe.
- **Mesmas regras do jogador:** munição, calor, aderência, dano e linha de visada pelo relevo e pelas rochas. A dificuldade muda só reação, precisão e agressividade.
- **Pilotagem:** desvia de rochas, mantém distância de outros carros e dá ré quando fica presa.
- **Diretor de partida:** mede o tempo sem encontros. Se a arena fica vazia, manda parte da IA para a região do jogador, sem teleportar carros visíveis. A IA também ruma para rivais detectados a até ~700 m, formando grupos que se movem.

### Eventos e chefe
- **Eventos:** zona de pontuação, caça ao líder, tempestade de areia (neblina, e a IA enxerga menos) e corrida improvisada.
- Cada evento é anunciado 5 s antes, tem recompensa limitada e pode ser desligado.
- **Chefe:** 3500 de vida e 3 fases anunciadas. Faz barragem de foguetes com aviso de 2 s. O motor é o ponto vulnerável (+50% de dano).

### Controles
- **PC:** WASD, Espaço freio de mão, mouse mira, botão esquerdo ou F dispara, direito ou G secundária, R recarrega, Tab troca o alvo, Shift nitro, Backspace desatola.
- **Controle:** RB dispara, LB secundária, direcional ↓ recarrega, → troca o alvo.
- **Celular:** botões FOGO, SEC e ALVO à direita, com mira assistida. A mira assistida não atravessa obstáculos.

### HUD
- Velocímetro, vida, blindagem, zonas e status (protegido, EMP, reparando, drift).
- Armas: munição, recarga e calor.
- Placar, posição, cronômetro e combo com barra de expiração.
- Minimapa: adversários detectados, aliados, suprimentos, evento e limite do mapa.
- Feed de destruições, retículo discreto com confirmação de acerto e indicador de dano direcional.
- Marcadores de inimigos com nome, distância e vida; pontos flutuantes agrupados; barra do chefe; avisos.

### Tela final
- Pontos por categoria, destruições, derrotas, assistências, drift máximo, distância e placar.
- A recompensa usa o mesmo bônus de classe das corridas.

### Áudio e efeitos
- Disparos e impactos sintetizados, explosões, recarga, avisos e EMP; volume pela distância.
- Rastros, projéteis, minas, destroços e clarões em pool, com orçamento fixo. A opção "reduzir movimento" diminui os clarões.

## Medições

### Arena (`validateArena`, grade de 10 m)

| Métrica | Valor |
|---|---|
| Livre | 99,2% |
| Ocupado por rocha sólida | 0,8% |
| Área livre alcançável a partir do centro | 100% |
| Suprimentos acessíveis | 4/4 |
| Pontos de reaparecimento acessíveis | 64/64 |
| Geração | 22 ms |
| Custo da consulta de chão | ~2,7 µs por raio |

As zonas de obstáculos e relevo (grupos de rochas, crateras e rampas) somam ~12–15% do mapa. A área realmente bloqueada é bem menor, como a ficha pede.

Testes automáticos da arena:
- semente determinística;
- sem degraus: no máximo 0,6 m de desnível a cada 1 m;
- aderência sem saltos na transição: no máximo 0,08 a cada 1 m.

### Partidas simuladas (sem tela, 60 Hz)

| Configuração | Custo da física | Resultado |
|---|---|---|
| 12 carros, 5 min | 0,63 ms por passo | 3–4 destruições na partida |
| 24 carros, 5 min | 1,28 ms por passo | 21 destruições na partida |

Em todas: nenhum valor inválido e nenhuma IA travada no fim. Equipes, sobrevivência, chefe e modo livre rodaram sem erro.

### Navegador (renderização por software deste ambiente)

| Modo | Draw calls | Triângulos | Setores carregados | Física | Heap JS |
|---|---|---|---|---|---|
| Normal, 12 carros | 407 | 258 mil | 37 | 1,1 ms por passo | 72 MB |
| Mínimo, 8 carros | 421 | 176 mil | 21 | 0,7 ms por passo | — |

Quase todos os draw calls vêm dos modelos detalhados dos carros. Os quadros por segundo daqui não representam um aparelho real, por isso não estão no relatório.

### Comparação por fabricante

Configuração: 4 partidas de 3 minutos por carro, 12 carros, mesmo piloto automático e mesmas sementes.

| Carro | Pontos/min | Destruições por partida | Vitórias |
|---|---|---|---|
| Caçador | 2783 | 0 | 1/4 |
| Kaze Sora | 2514 | 0,5 | 1/4 |
| Exorcista | 1510 | 0 | 1/4 |
| Dragão | 1429 | 0,25 | 1/4 |
| Minotauro | 1383 | 0,5 | 1/4 |
| Black Sky | 1210 | 0 | 1/4 |
| Eclipse | 1206 | 0 | 1/4 |

A diferença passa de 10% entre carros equivalentes. Abrindo os pontos por categoria, o drift ficou parecido entre eles: 964, 600 e 573 pontos/min para Caçador, Black Sky e Exorcista. A diferença está no número de confrontos: acertos de 1008 contra 249 pontos/min, além de colisões e proximidade. Com 4 partidas por carro, o acaso de quem encontra quem pesa muito. Não mudei nenhum atributo de fabricante por causa disso; antes seria preciso testar com mais partidas e com jogadores reais.

### Testes automáticos

A suíte tem 7 testes novos do Rally Chaos e passa inteira (206/206). Eles cobrem arena, armas e montagem, regras de dano, regras de pontuação, destruição, dupla e assistência, drift válido, e uma partida de 90 s com reaparecimento.

## Não implementado ou simplificado

- **Multijogador:** implementado na v0.21 (ver abaixo), em P2P com anfitrião autoritativo; não há servidor dedicado.
- **Colisores:** são circulares no plano, em 3 círculos por carro, igual ao modo corrida. Não há colisores convexos compostos nem CCD dedicado. Rochas pequenas são só visuais; as rampas fazem parte do relevo, então rochas inclinadas não servem de rampa.
- **Centro de massa:** a massa do equipamento atualiza massa e inércia, mas não a altura do centro de massa.
- **Dano de suspensão:** aparece como puxada lateral da direção, sem alterar a geometria.
- **Foguetes:** sem dano em área. O dano é só no alvo atingido.
- **Mira pelo mouse:** a direção horizontal segue a posição do mouse; não há mira vertical livre.
- **Alvos de desempenho:** 30 FPS no Android e 60 FPS no PC não foram verificados. Não houve teste num aparelho real; os números acima são deste ambiente.
- **Assistência:** vale para quem causou pelo menos 100 de dano nos 10 s anteriores à destruição.

## v0.19 — Modo OFFLINE completo

- **Abas OFFLINE / ONLINE** na tela do modo (`js/chaos/ui.js`). O online virá depois.
- **Comboio inimigo** (`session.js` `spawnConvoy`/`removeConvoy`, `ai.js`): 3 blindados da equipe 98, hostis a todos, seguem até o destino e revidam quem se aproxima. +500 por destruição, teto 1500; sem reaparecimento; fora do ranking. Com ele, os 5 eventos da ficha existem (zona, caça ao líder, tempestade, corrida, comboio), mais o chefe como modalidade.
- **Música dinâmica** (`js/chaos/music.js`): rock sintetizado a 142 BPM com 4 camadas agendadas pelo relógio do áudio; a intensidade sobe com o combo, inimigos a menos de 120 m, vida baixa e chefe. A trilha do menu pausa durante a partida e volta no fim.
- **Pontos de referência** (`arena.js` `regionAt`, `arenaRender.js`): Arco do Caos, agulhas, Morro do Vigia, Cratera Gigante e Parque de Saltos, com faixa de região e marcas no minimapa. Vegetação mesclada por setor e rochas com ruído (menos facetadas).
- Correção: o "VAI!" da contagem não sumia no Rally Chaos.
- Testes: +1 (comboio). Suíte 214/214.

## v0.21 — Modo ONLINE

- **Arquivos:** `js/chaos/net.js` (ChaosHostNet / ChaosGuestNet), ganchos em `session.js` (`netRole`, `rosterList`, `buildFromRoster`, `guestStep`, `applyRemoteState`/`stepRemote`, `collideLocal`, `pev`, `netInbox`), aba e sala em `ui.js` (`onlineHtml`, `wireOnline`, `hostStart`), integração em `appChaos.js`. Canal e sala por código: `js/net/p2p.js` (o mesmo do Amistoso).
- **Autoridade:** o anfitrião simula tudo, menos a física dos carros dos convidados. Cada convidado simula só o próprio carro e envia pose, gatilhos, mira, alvo, recarga, pontos de condução e batidas em rocha. Dano, acertos, destruições, assistências, eventos e reaparecimento são decididos no anfitrião.
- **Mensagens:** `cstart` (lista de carros na mesma ordem para todos e posições iniciais), `cs` a 15 Hz (pose, vida e estado de todos os carros, placar, detalhes de cada jogador, projéteis, minas, suprimentos, evento, feed, efeitos e eventos pessoais), `ctp` (teleporte de reaparecimento) e `cst` do convidado a 20 Hz.
- **Anti-trapaça básica:** pontos do convidado só nas categorias drift/proximidade/salto, com teto por item (60/150/200) e por segundo (700).
- **Saídas:** convidado que sai vira IA; anfitrião que sai encerra a partida dos convidados.
- **Medições:** em rede simulada, a pose do convidado no anfitrião ficou a 0,07 m da posição real (máximo). O tráfego anfitrião → convidado foi ≈ 18 kB/s com 8 carros. Num teste com dois navegadores e servidor de salas local, a sala, a entrada pelo código, a partida, os disparos, o fim e a revanche funcionaram.
- **Testes:** +6 (rede em memória). Suíte 221/221.
- **Limites:** sem previsão/rollback. Os carros dos outros aparecem com ~100–200 ms de atraso, então acertos dependem da posição vista pelo anfitrião. Colisão entre carros: cada lado empurra só o próprio carro. Não foi testado com celulares reais nem no servidor público de salas (este ambiente bloqueia WebSocket externo).
