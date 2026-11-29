# Dirigibilidade: teste de todos os carros (v0.10.0)

Bancada automática com as assistências padrão do jogador (ABS, TCS, câmbio automático, drift Profissional e estabilidade Arcade), em pista plana e com os pneus na temperatura ideal:

- **c90 / c60 / c40:** curva com o volante a 50 % / 60 % / 100 % e acelerador a 60 %, por 2 s, em 90 % / 60 % / 40 % da velocidade máxima. A célula mostra o maior ângulo de deriva. GIRO = passou de 29°; NR = não se recuperou em 2 s depois de soltar o volante.
- **desvio:** troca de faixa a 95 % da velocidade máxima.
- **drift:** 90 km/h, freio de mão com o volante virado por 0,4 s e depois contraesterço simples.

## Antes (v0.9.0)
| carro | máx | c90 | c60 | c40 | desvio | drift |
|---|---|---|---|---|---|---|
| Atlas | 193 | 10° | 7° | 3° | 32° | 52° |
| Grandal | 192 | 26° NR | 22° NR | 5° | 29° NR | 41° |
| Kaze | 263 | 14° | 16° NR | 4° | 12° | 36° |
| Corvara | 339 | 31° GIRO | 29° GIRO | 7° | 35° NR | 38° |
| Aurex | 409 | 7° | 9° | 12° NR | 47° NR | 3° (não girou) |
| Trovoada | 369 | 33° GIRO | 54° GIRO | 54° GIRO | 44° NR | 46° |
| Estrondo | 301 | 17° | 17° NR | 8° | 14° NR | 25° |
| Exorcista | 334 | 9° | 37° GIRO | 40° GIRO | 13° NR | 41° |
| Apocalipse | 379 | 8° | 42° GIRO | 48° GIRO | 55° NR | 38° |
| Caçador | 402 | 5° | 39° GIRO | 48° GIRO | 58° NR | 37° |

## Depois (v0.10.0)
| carro | máx | c90 | c60 | c40 | desvio | drift | frenagem da máxima |
|---|---|---|---|---|---|---|---|
| Atlas | 193 | 7° | 6° | 3° | 9° | 67° | 144 m |
| Grandal | 193 | 9° | 15° | 8° | 8° | 40° | 141 m |
| Kaze | 264 | 7° | 7° | 4° | 9° | 35° | 238 m |
| Corvara | 339 | 7° | 7° | 5° | 8° | 35° | 319 m |
| Aurex | 410 | 4° | 5° | 7° | 6° | 23° | 385 m |
| Trovoada | 370 | 6° | 9° | 13° | 8° | 41° | 358 m |
| Estrondo | 302 | 7° | 7° | 7° | 7° | 33° | 305 m |
| Exorcista | 334 | 4° | 8° | 14° | 7° | 39° | 314 m |
| Apocalipse | 379 | 4° | 8° | 12° | 7° | 36° | 372 m |
| Caçador | 403 | 3° | 7° | 11° | 6° | 35° | 360 m |

Nenhum carro gira e todos se recuperam, sem perder o drift de freio de mão. A frenagem a partir da velocidade máxima ficou reta (0° de deriva) em todos.

## O que mudou
1. **Controle de estabilidade (ESC) por guinada.** Compara a rotação do carro com a pedida pelo volante (limitada pela aderência). Se o carro gira demais, aplica um torque corretivo, como a frenagem seletiva de um ESC real, e corta o acelerador. O ângulo de deriva permitido cai com a velocidade: perto de 24° em baixa e 6° em alta, no modo Arcade.
2. **O drift continua possível.** O freio de mão (e depois o contraesterço com acelerador, abaixo de ~160 km/h) indica intenção de drift, e o ESC passa a só evitar o giro completo (49–60°).
3. **Pneus mais progressivos depois do limite.** A aderência ao derrapar cai menos que antes (de 76 % para cerca de 89 % do pico, no semislick), sem mudar a aderência máxima. As derrapagens ficam mais controláveis e mais fáceis de recuperar.
4. **Tração integral e dianteira** ganham um pequeno impulso de rotação no freio de mão no modo Profissional (o Aurex agora entra de lado).
5. **Ré:** segurar o freio parado engata a ré também no câmbio manual. Antes, tocar em + ou − mudava o câmbio para manual de vez e a ré nunca engatava. A ré fica limitada a cerca de 36 km/h.
