# Forja VFX: resumo para continuar em outro chat

Editor de efeitos visuais 3D em português, feito com Three.js r170. Funciona offline.

## Como abrir
- **Sem instalar nada:** abra `standalone/forja-vfx.html` no navegador. Funciona também no celular.
- **Para desenvolver:** rode `npm install`, depois `npm start` (abre o servidor local) e acesse o endereço que ele mostrar.
- **Testes:**
  - `npm test`: 23 testes em Node;
  - `npm run test:browser`: teste completo no navegador, usa Playwright;
  - `npm run build:standalone`: gera de novo o arquivo único.

## O que já existe
- **Efeitos por camadas:** partículas, aura, raios, chamas, cristais, fitas, lava, ondas, esferas, rastros, rajadas, cortes e escudos.
- **Biblioteca com 52 efeitos prontos** (`assets/presets/presets.js`), filtrados por categoria. Ela também traz os golpes dos personagens do jogo FrutoPerdido Arena (Cavalo Demônio, Besta e Tigre Branco), um efeito separado por golpe.
- **Manequim com 36 animações próprias** (`src/engine/animations.js`), mais as animações dos personagens do jogo (`src/jogo/`, `src/engine/game-anims.js`).
- **Efeitos de habilidade do jogo**, tocados junto com a animação: `src/engine/game-fx.js` e `src/jogo/combat/fx.js`.
- **Simulação determinística:** roda a 60 passos por segundo e o scrub é previsível.
- **Arquivos:** salvar e abrir projetos em JSON; exportar.

## Formato das animações do manequim (`src/engine/animations.js`)
- **Canais** (rotações em radianos, `[x, y, z]`):
  - braços `aL`, `aR`; antebraços `fL`, `fR`;
  - pernas `lL`, `lR`; joelhos `kL`, `kR`;
  - tronco `tor`, cabeça `hd`, inclinação do corpo `body`;
  - `bob` (altura em metros) e `spin` (giro).
- **Convenções:**
  - braço com x negativo vai para frente; z positivo abre o braço direito;
  - perna com x negativo levanta à frente; joelho com x positivo dobra.
- **Cada clipe** tem `period` (duração de um ciclo, em segundos) e `keys`, uma lista de pares [fase de 0 a 1, pose].
- **Âncoras** onde os efeitos podem ser presos: cabeca, olhos, boca, peito, costas, cintura, maoE, maoD, maos, peE, peD.

## Regras combinadas
- Usar só animações; nada de corpos ou modelos novos do jogo.
- Cada golpe do jogo é um efeito separado na biblioteca.
- Branch de trabalho: `claude/new-session-vh922w` no repositório rodovaldo05-maker/Deifth-.

## Últimos pedidos atendidos
- Mais animações: 14 novas, total de 36.
- Mais efeitos: 14 novos, um para cada animação nova, total de 52.
- Sugestões em aberto:
  - deixar a "Saudação estelar" mais brilhante;
  - deixar o vapor da "Exaustão" mais leve.
