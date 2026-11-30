// OVERDRIVE — DNA automotivo das 18 fabricantes (Guia DNA Automotivo V2).
// Três registros separados, só com dados estáticos (o estado de corrida fica no Vehicle):
//   BRAND_DNA      — filosofia, linguagem visual, motores, passiva, tecnologia, modo, nitro, áudio, divisão, fraqueza
//   TECHNOLOGIES   — modos de desempenho: requisitos, parâmetros, duração, recuperação, custo térmico
//   VEHICLE_DNA    — cada carro do catálogo: motor, chassi, equipamentos, modo e variante
// Regras do guia aplicadas: nada de bônus por logotipo. Um modo só existe se o equipamento físico do carro
// o suporta (turbo, autoblocante, asa ativa…), e o efeito é aplicado nos parâmetros físicos correspondentes
// (pressão do turbo, mapa de torque, bloqueio do diferencial, coeficientes aerodinâmicos). Nenhum modo
// aumenta o atrito do pneu. Valores iniciais de balanceamento: 5–12 % de torque, 3–8 s ativos, 15–35 s de recuperação.
import { BRAND_BY_ID } from './brands.js';

// ---------------------------------------------------------------- fabricantes
export const BRAND_DNA = {
  atlas: {
    tech: 'Modular Drive', mode: 'street_boost', division: 'Atlas Performance',
    philosophy: 'Compactos modulares, leves e baratos de manter.',
    visual: 'Chassi compacto modular, linhas geométricas, azul-petróleo e prata.',
    engines: '4 cilindros aspirado ou turbo', passive: 'Compatibilidade ampliada de peças e manutenção econômica.',
    adaptive: 'ECU ajusta a resposta à carga e ao conjunto instalado.',
    nitro: { color: '#1aa3c4', style: 'Pulsos azul-petróleo, impulso moderado e longo' },
    audio: 'Ronco metálico leve, turbo audível.',
    strengths: ['Leve', 'Barato de preparar', 'Turbo responsivo'], weakness: 'Menor potência e estabilidade em alta velocidade.',
  },
  grandal: {
    tech: 'Heavy Torque', mode: 'torque_reserve', division: 'Grandal Heritage Racing',
    philosophy: 'Torque de baixa rotação e tradição de cupês clássicos.',
    visual: 'Cupês clássicos robustos, bronze e grafite, capô longo.',
    engines: '6 cilindros em linha ou V8', passive: 'Curva de torque forte em baixa rotação.',
    adaptive: 'Controle de entrega de torque em retomadas.',
    nitro: { color: '#c9883f', style: 'Chamas bronze, impulso forte inicial' },
    audio: 'Grave pulsante, escapamento encorpado.',
    strengths: ['Torque em baixa', 'Retomadas'], weakness: 'Massa e consumo elevados; mudanças de direção lentas.',
  },
  kaze: {
    tech: 'Drift Flow', mode: 'drift_master', division: 'Kaze Racing Division',
    philosophy: 'Controle e agilidade: o carro conversa com o piloto de lado.',
    visual: 'Carroceria baixa, linhas fluidas, ciano e branco.',
    engines: '4 ou 6 cilindros turbo', passive: 'Geometria de direção favorável a grandes ângulos.',
    adaptive: 'Controle de torque lateral e recuperação progressiva de aderência.',
    nitro: { color: '#00d9ff', style: 'Correntes de vento ciano, entrega progressiva' },
    audio: 'Turbo agudo e válvula de alívio.',
    strengths: ['Drift', 'Esterço amplo', 'Equilíbrio'], weakness: 'Menor eficiência em reta com acerto de drift; desgaste lateral.',
  },
  corvara: {
    tech: 'Aero Pulse', mode: 'aero_attack', division: 'Corvara Corse',
    philosophy: 'Explosão e velocidade com carga aerodinâmica real.',
    visual: 'Linhas cortantes vermelhas, entradas de ar e prata.',
    engines: 'V8 ou V10 de alta rotação', passive: 'Carroceria otimizada para carga aerodinâmica.',
    adaptive: 'Aerofólio e flaps ajustam a carga conforme velocidade e curva.',
    nitro: { color: '#e0262e', style: 'Cortes vermelhos, impulso curto' },
    audio: 'Ronco agudo e metálico.',
    strengths: ['Curvas rápidas', 'Frenagem estável'], weakness: 'Mais arrasto no modo de curva; sensível a danos aerodinâmicos.',
  },
  aurex: {
    tech: 'Hyper Velocity', mode: 'hyper_speed', division: 'Aurex Hyper Engineering',
    philosophy: 'Velocidade extrema acima de tudo.',
    visual: 'Hipercarros alongados, dourado e azul-escuro.',
    engines: 'W16 sobrealimentado', passive: 'Baixo arrasto e relações longas.',
    adaptive: 'Controle de estabilidade e aerodinâmica em alta velocidade.',
    nitro: { color: '#e3c77a', style: 'Rastros dourados, impulso prolongado' },
    audio: 'Ronco profundo multicilíndrico e turbinas.',
    strengths: ['Velocidade final', 'Estabilidade em reta'], weakness: 'Peso, custo, distância de frenagem e calor elevados.',
  },
  navor: {
    tech: 'Traction Sync', mode: 'sync_launch', division: 'Navor Dynamics',
    philosophy: 'Tração e precisão em qualquer piso.', visual: 'Zigue-zague azul e prata, esportivos técnicos.',
    engines: '6 cilindros turbo', passive: 'Tração integral nos modelos compatíveis.',
    adaptive: 'Distribuição de torque conforme o escorregamento de cada eixo.',
    nitro: { color: '#1e5bff', style: 'Pulsos azuis alternados, impulso progressivo' }, audio: 'Seis cilindros encorpado e turbo.',
    strengths: ['Arrancada', 'Saída de curva'], weakness: 'Perdas de transmissão, massa e menos liberdade de drift.',
  },
  rotek: {
    tech: 'Rotary Core', mode: 'rotor_rush', division: 'Rotek Rotor Lab',
    philosophy: 'Alta rotação e leveza.', visual: 'Triângulos rotativos, violeta e prata.',
    engines: 'Rotativo Wankel', passive: 'Baixa inércia rotacional e faixa de giro ampla.',
    adaptive: 'Gerenciamento térmico e pressão de turbo.',
    nitro: { color: '#7b3fd1', style: 'Espirais violetas, impulso crescente' }, audio: 'Ronco rotativo agudo e contínuo.',
    strengths: ['Giro alto', 'Leveza'], weakness: 'Pouco torque em baixa e calor elevado.',
  },
  borevan: {
    tech: 'Boxer Balance', mode: 'rally_grip', division: 'Borevan Rally Works',
    philosophy: 'Aderência e equilíbrio em piso irregular.', visual: 'Linhas horizontais, azul-gelo e grafite.',
    engines: 'Boxer 4 ou 6 cilindros', passive: 'Centro de gravidade baixo.',
    adaptive: 'Distribuição de torque e amortecimento em irregularidades.',
    nitro: { color: '#8fd3f0', style: 'Ondas azul-gelo, impulso controlado' }, audio: 'Pulsação boxer característica.',
    strengths: ['Piso solto', 'Equilíbrio'], weakness: 'Arrasto e perdas da tração integral.',
  },
  mordrak: {
    tech: 'Brutal Torque', mode: 'brutal_launch', division: 'Mordrak Hellforge',
    philosophy: 'Torque brutal de muscle car.', visual: 'Muscle cars largos, preto e laranja.',
    engines: 'V8 supercharger', passive: 'Torque elevado e pneus traseiros largos.',
    adaptive: 'Controle de patinagem na arrancada.',
    nitro: { color: '#c24e0e', style: 'Explosões alaranjadas, impulso curto e forte' }, audio: 'V8 grave e compressor estridente.',
    strengths: ['Arrancada', 'Torque'], weakness: 'Consumo, calor e desgaste de pneus elevados.',
  },
  westforge: {
    tech: 'Muscle Endurance', mode: 'endurance_drive', division: 'Westforge Endurance',
    philosophy: 'Potência sustentada em provas longas.', visual: 'Cupês musculosos, vermelho-escuro e aço.',
    engines: 'V8 robusto', passive: 'Refrigeração e componentes resistentes.',
    adaptive: 'Gerenciamento térmico sustenta a potência em corridas longas.',
    nitro: { color: '#b0182e', style: 'Chamas vermelho-escuro, impulso longo' }, audio: 'V8 grave e regular.',
    strengths: ['Resistência', 'Constância'], weakness: 'Peso adicional e menor pico que rivais de arrancada.',
  },
  veltrix: {
    tech: 'Precision Control', mode: 'precision_attack', division: 'Veltrix Motorsport',
    philosophy: 'Equilíbrio e precisão alemã.', visual: 'Geometria de turbina, prata e grafite.',
    engines: '4 ou 6 cilindros turbo', passive: 'Direção precisa e frenagem progressiva.',
    adaptive: 'Controle de pressão e amortecimento em frenagem.',
    nitro: { color: '#c9d0d8', style: 'Vórtices prateados, impulso preciso' }, audio: 'Turbo limpo e engrenagens audíveis.',
    strengths: ['Precisão', 'Frenagem'], weakness: 'Peças complexas; menor tolerância a ajustes extremos.',
  },
  rhevon: {
    tech: 'Track Master', mode: 'track_attack', division: 'Rhevon Circuit Lab',
    philosophy: 'Controle técnico de circuito.', visual: 'Velocímetro vermelho; branco e vermelho; carroceria de pista.',
    engines: '4 ou 6 cilindros de alta resposta', passive: 'Baixa massa e freios de competição.',
    adaptive: 'Ajuste de distribuição de frenagem e carga aerodinâmica.',
    nitro: { color: '#e0263a', style: 'Pulsos vermelhos, impulso curto repetível' }, audio: 'Motor de giro alto e transmissão esportiva.',
    strengths: ['Circuito', 'Freios'], weakness: 'Suspensão rígida prejudica piso irregular.',
  },
  solvane: {
    tech: 'Adaptive Luxury', mode: 'grand_touring', division: 'Solvane Grand Touring',
    philosophy: 'Luxo e potência em longas distâncias.', visual: 'Asas douradas, âmbar e preto, carroceria elegante.',
    engines: 'V8 ou V12', passive: 'Isolamento acústico e suspensão confortável.',
    adaptive: 'Amortecimento e altura adaptativos.',
    nitro: { color: '#e09a2a', style: 'Fluxos dourados suaves, impulso longo' }, audio: 'Ronco refinado e abafado no interior.',
    strengths: ['Estabilidade', 'Retomadas'], weakness: 'Massa, preço e menor agilidade em curvas fechadas.',
  },
  nordvex: {
    tech: 'Twin Surge', mode: 'twin_surge', division: 'Nordvex Cryo Engineering',
    philosophy: 'Engenharia extrema e leveza estrutural.', visual: 'Cristal geométrico ciano, titânio e carbono.',
    engines: 'V8 biturbo', passive: 'Estrutura leve e refrigeração avançada.',
    adaptive: 'Controle de pressão por estágio e temperatura.',
    nitro: { color: '#12d9f2', style: 'Fragmentos ciano, impulso progressivo forte' }, audio: 'Turbinas duplas e V8 agressivo.',
    strengths: ['Potência', 'Leveza'], weakness: 'Custo de reparo e sensibilidade a impactos estruturais.',
  },
  elytron: {
    tech: 'Instant Power', mode: 'electric_surge', division: 'Elytron Volt Labs',
    philosophy: 'Aceleração instantânea elétrica.', visual: 'Pulso verde, preto, carroceria limpa sem escapamentos.',
    engines: 'Motores elétricos', passive: 'Torque instantâneo e regeneração.',
    adaptive: 'Distribuição de torque e gerenciamento de bateria.',
    nitro: { color: '#6ef51a', style: 'Descargas verdes estilizadas, impulso elétrico imediato (sem óxido nitroso)' }, audio: 'Assobio de inversor e motores elétricos (sem escapamento).',
    strengths: ['Arrancada', 'Resposta'], weakness: 'Massa da bateria; perde potência com calor ou carga baixa.',
  },
  terravox: {
    tech: 'Terrain Adapt', mode: 'terrain_lock', division: 'Terravox Expedition',
    philosophy: 'Resistência em qualquer terreno.', visual: 'Montanhas douradas, areia e grafite, proteção inferior.',
    engines: 'Diesel ou gasolina turbo', passive: 'Curso de suspensão longo e proteção inferior.',
    adaptive: 'Tração e amortecimento ajustados ao terreno.',
    nitro: { color: '#cfa74e', style: 'Ondas douradas de impacto, impulso controlado' }, audio: 'Motor grave, pneus e cascalho.',
    strengths: ['Terra', 'Durabilidade'], weakness: 'Centro de gravidade alto e arrasto em asfalto rápido.',
  },
  luminor: {
    tech: 'Featherweight', mode: 'agility_rush', division: 'Luminor Sprint',
    philosophy: 'Agilidade de compacto leve.', visual: 'Setas amarelas e azuis, compactos leves.',
    engines: '3 ou 4 cilindros esportivo', passive: 'Baixa massa e baixa inércia de guinada.',
    adaptive: 'Resposta de direção ajustada à velocidade.',
    nitro: { color: '#ffe11a', style: 'Rastros amarelos direcionais, impulso breve' }, audio: 'Ronco leve e vivo.',
    strengths: ['Curvas fechadas', 'Leveza'], weakness: 'Menor resistência estrutural e potência absoluta.',
  },
  desordem: {
    tech: 'Abyss Predator', mode: 'hunter_instinct', division: 'Desordem Abyss Engineering',
    philosophy: 'Agressividade, perseguição e potência: o Apocalipse nasceu para destruir limites; o Caçador evoluiu para perseguir e ultrapassar.',
    visual: 'Lobo negro predador; preto abissal, roxo apocalipse, grafite e titânio; placas segmentadas, espinhos e emissivos violetas localizados.',
    engines: 'Abyss Fang V8 com compressor (8.4 L e 9.0 L)', passive: 'Symbiote Armor: painéis de carbono e titânio reforçados — mais resistência com custo de massa.',
    adaptive: 'Hunter Traction / Brutal Torque conforme o modelo; refrigeração reforçada.',
    nitro: { color: '#a000ff', style: 'Rosnado crescente e chamas violetas estilizadas' },
    audio: 'V8 grave com assobio do compressor, estalos nas trocas e estrondos na desaceleração (sintetizado).',
    strengths: ['Arrancada explosiva', 'Velocidade final', 'Carroceria reforçada', 'Nitro agressivo'],
    weakness: 'Consumo e calor elevados, desgaste de pneus, piso molhado difícil, manutenção cara e tendência ao sobresterço.',
  },
  minogon: {
    tech: 'Forge Core', mode: 'flame_dominion', division: 'Minogon Forge Works',
    philosophy: 'Fogo e forja: o Minotauro resiste, o Dragão controla, o Brasa explode. Cada um cede em alguma área.',
    visual: 'Preto metálico, vermelho fogo, laranja e dourado; emblema de cristal facetado em chama; minotauro e dragão como pintura, chamas no Brasa.',
    engines: 'Forge Core: Bull V16 8.0 biturbo, Wyrm V12 6.6 biturbo, Ember V10 6.8 biturbo', passive: 'Forge Core: refrigeração de óleo, líquido e ar de admissão; proteção térmica e torque progressivo (sem imunidade a calor ou dano).',
    adaptive: 'Forge AWD / Dragon Vector / Ember Launch conforme o modelo.',
    nitro: { color: '#ff6a10', style: 'Jato de chama laranja e dourado' },
    audio: 'Fire Engine: crepitação de brasas e sopro de chama fundidos à combustão; explosão única na largada efetiva (sintetizado).',
    strengths: ['Torque brutal', 'Tração integral', 'Largada'], weakness: 'Massa, calor e desgaste; o Brasa é frágil, o Minotauro é lento para frear e virar.',
  },
  celeste: {
    tech: 'Celestial Adaptive Drive', mode: 'ascension_divine', division: 'Celeste Sky Works',
    philosophy: 'Três céus: Golden Sky domina drift e resistência em velocidade, Black Sky curvas e recuperação direcional, Underworld retomadas e contato.',
    visual: 'Asas e estrela de quatro pontas; Golden branco fosco e ouro, Black preto fosco e prata, Underworld vinho, branco pálido e grafite.',
    engines: 'Celestial V12 6.8 biturbo (2250 / 2320 / 2380 cv)', passive: 'Tração FWD/RWD/AWD selecionável (troca interpolada em 0,8 s, intervalo de 1,5 s); Celestial Wings ativas; nitro duplo (reserva única).',
    adaptive: 'Golden Ascension / Black Wind Cleaver / Lamento das Almas + Rejeição Infernal conforme o modelo.',
    nitro: { color: '#ffc64a', style: 'Dois cilindros de nitro; chama dourada, prata ou vermelha conforme o modelo' },
    audio: 'V12 com assinatura própria: harmônicos celestiais (Golden), vento cortado (Black), gritos espectrais sintetizados (Underworld).',
    strengths: ['Potência', 'Tração selecionável', 'Aerodinâmica ativa'], weakness: 'Potências nominais muito altas para as classes: calor, consumo e desgaste; cada modelo cede em alguma área.',
  },
  eclipse: {
    tech: 'Chaos Balance', mode: 'chaos_absolute', division: 'Eclipse Chaos Works',
    philosophy: 'Instabilidade controlada: derrapagens extremas e transições agressivas com a melhor recuperação de equilíbrio do jogo — sem confundir com perda de controle.',
    visual: 'Verde metálico, preto quadriculado e rosa vibrante; faixa rosa central, grafismos ECLIPSE, rodas cromadas e iluminação rosa.',
    engines: 'Eclipse Chaos V8 6.8 (1920 cv, 3050 N·m)', passive: 'Seis rodas em três eixos com esterço nos três (70/15/30°), tração 6x4 adaptativa, suspensão ativa nas seis rodas, aerofólio retrátil.',
    adaptive: 'Chaos Balance: até 85° de ângulo com comando coerente; correção progressiva de guinada ao soltar o comando ou em giro involuntário (início em até 0,35 s).',
    nitro: { color: '#ff2aa8', style: 'Descarga rosa e verde; +18 % por 8 s (soma com o Overdrive limitada a +25 %)' },
    audio: 'V8 grave pulsante com admissão metálica das quatro cornetas, estalos de escape; pulsação frenética no Overdrive (sintetizado).',
    strengths: ['Recuperação', 'Curvas fechadas', 'Drift', 'Transições'], weakness: 'Reta: perde para Trovoada, Desintegração e Brasa; seis pneus = mais arrasto, desgaste e calor; resistência estrutural mediana.',
  },
  tempest: {
    tech: 'Thunder Core', mode: 'storm_dominion', division: 'Tempest Thunder Works',
    philosophy: 'Tempestade elétrica com vocações distintas: Exorcista domina controle e equilíbrio, Estrondo domina resistência e peso, Trovoada domina velocidade e explosão.',
    visual: 'Kirin dos relâmpagos e emblema T; azul elétrico #087BFF, preto #090D14, branco #F3F6FA, titânio #BFC9D5 e dourado #C9A34E.',
    engines: 'Thunder Core: Destroyer V8 8.8 SC, Titan V12 9.0 biturbo, Sovereign V12 8.0 aspirado', passive: 'Storm Armor: Combat (Exorcista), Fortress (Estrondo) e Light (Trovoada).',
    adaptive: 'Storm Balance / Royal Suspension / Lightning Wings conforme o modelo.',
    nitro: { color: '#087bff', style: 'Descarga elétrica crescente' },
    audio: 'Thunder Engine: trovões e relâmpagos com timbre próprio por modelo (sintetizado).',
    strengths: ['Potência', 'Vocações claras por modelo'], weakness: 'Consumo, calor e custo; cada modelo cede em alguma área.',
  },
};

// ---------------------------------------------------------------- tecnologias / modos
// fx: tq = torque extra (fração) dentro da janela de rotação [lo, hi] (fração do corte);
//     boostMul = multiplica a pressão-alvo do turbo/compressor; lockAdd/preAdd = autoblocante;
//     clMul/cdMul = coeficientes aerodinâmicos; tcsDrift = TCS não corta potência com o carro de lado;
//     straightOnly = o modo se desliga se o piloto esterçar/frear forte (reta segura).
// heat = fração da reserva térmica consumida por segundo ativo (1 = bloqueio por temperatura).
const req = {
  turbo: (rt) => (rt.engine.turbo ? null : 'Requer turbo ou compressor instalado'),
  lsdRwd: (rt) => (rt.drive === 'FWD' ? 'Requer tração traseira ou integral' : rt.diff.type === 'open' ? 'Requer diferencial autoblocante' : null),
  downforce: (rt) => ((rt.aero.ClAf + rt.aero.ClAr) > 0.2 ? null : 'Requer carroceria com carga aerodinâmica'),
  activeWing: (rt) => (rt.aero.active ? null : 'Requer asa ativa'),
  awd: (rt) => (rt.drive === 'AWD' ? null : 'Requer tração integral'),
  electric: (rt) => (rt.engine.electric ? null : 'Requer trem de força elétrico'),
  none: () => null,
};
export const TECHNOLOGIES = {
  street_boost: { brand: 'atlas', name: 'Street Boost', icon: 'turbo', desc: 'Pressão temporária extra do turbo (ECU), com custo térmico.', duration: 6, recovery: 25, heat: 0.12, requires: req.turbo, fx: { boostMul: 1.25 } },
  torque_reserve: { brand: 'grandal', name: 'Torque Reserve', icon: 'engine', desc: 'Mapa com mais torque em baixa e média rotação.', duration: 6, recovery: 20, heat: 0.1, requires: req.none, fx: { tq: 0.08, lo: 0, hi: 0.65 } },
  drift_master: { brand: 'kaze', name: 'Drift Master', icon: 'diff', desc: 'Autoblocante mais travado e TCS liberado de lado para sustentar o ângulo. Não aumenta potência.', duration: 8, recovery: 25, heat: 0.06, requires: req.lsdRwd, fx: { lockAdd: 0.3, preAdd: 80, tcsDrift: true } },
  aero_attack: { brand: 'corvara', name: 'Aero Attack', icon: 'aero', desc: 'Flaps em carga máxima: +25 % de apoio e +8 % de arrasto.', duration: 8, recovery: 25, heat: 0.04, requires: req.downforce, fx: { clMul: 1.25, cdMul: 1.08 } },
  hyper_speed: { brand: 'aurex', name: 'Hyper Speed', icon: 'aero', desc: 'Configuração de baixo arrasto em reta segura (−10 % de arrasto, −25 % de apoio). Desliga ao esterçar ou frear.', duration: 8, recovery: 30, heat: 0.05, requires: req.activeWing, fx: { cdMul: 0.9, clMul: 0.75, straightOnly: true } },
  sync_launch: { brand: 'navor', name: 'Sync Launch', icon: 'diff', desc: 'Otimiza arrancada e saída de curva na tração integral.', duration: 5, recovery: 20, heat: 0.06, requires: req.awd, fx: { lockAdd: 0.25 } },
  rotor_rush: { brand: 'rotek', name: 'Rotor Rush', icon: 'engine', desc: 'Mapa de resposta em alta rotação.', duration: 5, recovery: 25, heat: 0.16, requires: req.none, fx: { tq: 0.08, lo: 0.6, hi: 1.05 } },
  rally_grip: { brand: 'borevan', name: 'Rally Grip', icon: 'diff', desc: 'Mapa de tração para piso irregular.', duration: 8, recovery: 25, heat: 0.05, requires: req.awd, fx: { lockAdd: 0.2, preAdd: 60 } },
  brutal_launch: { brand: 'mordrak', name: 'Brutal Launch', icon: 'engine', desc: 'Entrega máxima em baixa, dentro do limite de aderência.', duration: 4, recovery: 20, heat: 0.2, requires: req.none, fx: { tq: 0.1, lo: 0, hi: 0.55 } },
  endurance_drive: { brand: 'westforge', name: 'Endurance Drive', icon: 'engine', desc: 'Mapa sustentado com margem térmica.', duration: 8, recovery: 20, heat: 0.04, requires: req.none, fx: { tq: 0.05, lo: 0, hi: 1.05 } },
  precision_attack: { brand: 'veltrix', name: 'Precision Attack', icon: 'suspension', desc: 'Mapa de resposta e estabilidade.', duration: 6, recovery: 20, heat: 0.05, requires: req.none, fx: { tq: 0.05, lo: 0.3, hi: 0.9 } },
  track_attack: { brand: 'rhevon', name: 'Track Attack', icon: 'aero', desc: 'Mapa de resposta para circuito.', duration: 5, recovery: 15, heat: 0.08, requires: req.downforce, fx: { clMul: 1.15, cdMul: 1.05 } },
  grand_touring: { brand: 'solvane', name: 'Grand Touring', icon: 'suspension', desc: 'Prioriza estabilidade e retomadas.', duration: 8, recovery: 25, heat: 0.04, requires: req.none, fx: { tq: 0.06, lo: 0.2, hi: 0.7 } },
  twin_surge: { brand: 'nordvex', name: 'Twin Surge', icon: 'turbo', desc: 'Eleva a pressão dentro dos limites térmicos.', duration: 6, recovery: 30, heat: 0.15, requires: req.turbo, fx: { boostMul: 1.2 } },
  electric_surge: { brand: 'elytron', name: 'Electric Surge', icon: 'nitro', desc: 'Potência elétrica temporária limitada pela bateria.', duration: 5, recovery: 25, heat: 0.12, requires: req.electric, fx: { tq: 0.1, lo: 0, hi: 1.05 } },
  terrain_lock: { brand: 'terravox', name: 'Terrain Lock', icon: 'diff', desc: 'Otimiza a tração em piso solto.', duration: 8, recovery: 25, heat: 0.04, requires: req.none, fx: { lockAdd: 0.35, preAdd: 100 } },
  agility_rush: { brand: 'luminor', name: 'Agility Rush', icon: 'suspension', desc: 'Resposta rápida em curvas fechadas.', duration: 5, recovery: 15, heat: 0.06, requires: req.none, fx: { tq: 0.05, lo: 0.4, hi: 1.0 } },
  // DESORDEM (ficha exclusiva do autor): exigem reserva de nitro e temperatura segura, consomem nitro,
  // entram de forma progressiva e têm o torque final limitado (cap) — não somam multiplicadores sem limite.
  fury_abyss: { brand: 'desordem', name: 'Fúria Abissal', icon: 'nitro', desc: 'Até +15 % de potência com entrada progressiva e sustentada; consome nitro e acumula calor.', duration: 12, recovery: 45, heat: 0.07, requires: req.turbo,
    fx: { tq: 0.15, lo: 0, hi: 1.05, cap: 0.15 }, rampIn: 2.5, rampOut: 1.0, nitroMin: 0.3, nitroCost: 0.03, fov: 4, flames: 'abyss' },
  hunter_instinct: { brand: 'desordem', name: 'Instinto do Caçador', icon: 'turbo', desc: 'Compressor até +15 % de pressão e mapa agressivo: até +20 % de potência, resposta 25 % mais rápida; consome nitro e gera calor.', duration: 8, recovery: 35, heat: 0.1, requires: req.turbo,
    fx: { tq: 0.14, lo: 0, hi: 1.05, boostMul: 1.15, lagMul: 1.25, cap: 0.2 }, rampIn: 0.8, rampOut: 0.6, nitroMin: 0.35, nitroCost: 0.06, fov: 6, flames: 'hunter' },
  // V5: DESORDEM Desintegração e MINOGON — mesmas regras (reserva e consumo de nitro, calor, entrada progressiva, limite de torque)
  void_rupture: { brand: 'desordem', name: 'Ruptura do Vazio', icon: 'nitro', desc: 'Até +15 % de potência (teto 2300 cv) por 6 s; limitada por temperatura e energia; não acumula com nitro.', duration: 6, recovery: 55, heat: 0.12, requires: req.turbo,
    fx: { tq: 0.15, lo: 0, hi: 1.05, cap: 0.15 }, rampIn: 0.7, rampOut: 0.5, nitroMin: 0.35, nitroCost: 0.07, fov: 6, flames: 'abyss' },
  forge_charge: { brand: 'minogon', name: 'Investida da Forja', icon: 'engine', desc: 'Até +12 % de potência (teto 2184 cv) por 14 s, priorizando torque utilizável; sem força de colisão artificial.', duration: 14, recovery: 50, heat: 0.05, requires: req.turbo,
    fx: { tq: 0.12, lo: 0, hi: 1.05, cap: 0.12 }, rampIn: 2.0, rampOut: 1.0, nitroMin: 0.3, nitroCost: 0.02, fov: 3, flames: 'forge' },
  flame_dominion: { brand: 'minogon', name: 'Domínio das Chamas', icon: 'diff', desc: 'Até +12 % de potência (teto 2150 cv) por 9 s com entrega otimizada por aderência (autoblocante +0,1).', duration: 9, recovery: 45, heat: 0.07, requires: req.turbo,
    fx: { tq: 0.12, lo: 0, hi: 1.05, cap: 0.12, lockAdd: 0.1 }, rampIn: 1.0, rampOut: 0.7, nitroMin: 0.3, nitroCost: 0.04, fov: 4, flames: 'forge' },
  forge_detonation: { brand: 'minogon', name: 'Detonação da Forja', icon: 'nitro', desc: 'Até +15 % de potência (teto 2472 cv) por 5 s; chama breve nos escapes; sem dano a rivais nem impulso gratuito.', duration: 5, recovery: 60, heat: 0.16, requires: req.turbo,
    fx: { tq: 0.15, lo: 0, hi: 1.05, cap: 0.15 }, rampIn: 0.4, rampOut: 0.4, nitroMin: 0.35, nitroCost: 0.08, fov: 6, flames: 'forge' },
  // V6: CELESTE — Overdrives (+15 %), mesmas regras; proteção e arrasto com tetos independentes (js/physics/celeste.js)
  ascension_divine: { brand: 'celeste', name: 'Ascensão Divina', icon: 'nitro', desc: 'Até +15 % de potência por 12 s e até +10 pontos de proteção (teto 50 %), somente com a velocidade; recarga 50 s.', duration: 12, recovery: 50, heat: 0.06, requires: req.turbo,
    fx: { tq: 0.15, lo: 0, hi: 1.05, cap: 0.15, protAdd: 0.1 }, rampIn: 1.2, rampOut: 0.8, nitroMin: 0.3, nitroCost: 0.03, fov: 4, flames: 'golden' },
  atmospheric_rupture: { brand: 'celeste', name: 'Ruptura Atmosférica', icon: 'aero', desc: 'Até +15 % de potência por 9 s; arrasto reduzido em reta segura (com o Wind Cleaver, redução total limitada a 20 %).', duration: 9, recovery: 50, heat: 0.08, requires: req.turbo,
    fx: { tq: 0.15, lo: 0, hi: 1.05, cap: 0.15, cdMul: 0.94, cdSafe: true }, rampIn: 0.8, rampOut: 0.6, nitroMin: 0.3, nitroCost: 0.05, fov: 5, flames: 'silver' },
  souls_inferno: { brand: 'celeste', name: 'Inferno das Almas', icon: 'engine', desc: 'Até +15 % de potência por 8 s; não soma com a descarga do Lamento (vale o maior bônus, teto 35 %); recarga 60 s.', duration: 8, recovery: 60, heat: 0.14, requires: req.turbo,
    fx: { tq: 0.15, lo: 0, hi: 1.05, cap: 0.15 }, rampIn: 0.6, rampOut: 0.5, nitroMin: 0.35, nitroCost: 0.06, fov: 6, flames: 'inferno' },
  // ECLIPSE: Overdrive Caos Absoluto (+12 % por 15 s, recarga 55 s; correção de equilíbrio mais rápida, início em 0,20 s)
  chaos_absolute: { brand: 'eclipse', name: 'Caos Absoluto', icon: 'diff', desc: '+12 % de potência (2150 cv) por 15 s; eixos, suspensão e aerofólio coordenados com mais força e correção de derrapagem iniciando em até 0,20 s. Sem imunidade; não renova por colisão ou drift; recarga 55 s.', duration: 15, recovery: 55, heat: 0.05, requires: req.none,
    fx: { tq: 0.12, lo: 0, hi: 1.05, cap: 0.12, chaos: 1 }, rampIn: 0.8, rampOut: 0.6, nitroMin: 0.3, nitroCost: 0.03, fov: 5, flames: 'chaos' },
  // ECLIPSE PULSAR: Overdrive Supernova — 0 s 3280 cv; 0,5 s ≈ 4100; 1–3 s 4756 (+45 %); 4 s ≈ 4100; 5 s 3280.
  // Substitui os demais bônus (Burst/Twin Nitro), consome carga e nitro, libera 450 km/h temporários; recarga 65 s.
  supernova: { brand: 'eclipse', name: 'Supernova', icon: 'nitro', desc: 'Pico de +45 % (4756 cv) por 5 s com subida e descida suaves; substitui Burst e Twin Nitro (sem multiplicar), libera 450 km/h temporários e consome nitro. Menos entrega com superaquecimento, perda de contato ou dano. Recarga 65 s.', duration: 3, recovery: 65, heat: 0.08, requires: req.none,
    fx: { tq: 0.45, lo: 0, hi: 1.05, cap: 0.45, supernova: 1 }, rampIn: 1, rampOut: 2, nitroMin: 0.3, nitroCost: 0.06, fov: 7, flames: 'pulsar' },
  // TEMPEST (ficha de identidade sonora): três Overdrives distintos; consomem nitro, têm recarga, bloqueio térmico e limite de torque
  storm_dominion: { brand: 'tempest', name: 'Domínio da Tempestade', icon: 'diff', desc: 'Até +20 % de potência com entrada progressiva, autoblocante e vetorização mais ativos (Storm Balance).', duration: 12, recovery: 40, heat: 0.07, requires: req.none,
    fx: { tq: 0.2, lo: 0, hi: 1.05, cap: 0.2, lockAdd: 0.15 }, rampIn: 1.5, rampOut: 0.8, nitroMin: 0.3, nitroCost: 0.03, fov: 4, flames: 'thunderDry' },
  imperial_thunder: { brand: 'tempest', name: 'Estrondo Imperial', icon: 'turbo', desc: 'Até +15 % de potência (torque adicional máx. 12 %) por 15 s; proteção estrutural extra de até 15 % (regra de jogo configurável).', duration: 15, recovery: 45, heat: 0.05, requires: req.turbo,
    fx: { tq: 0.12, lo: 0, hi: 1.05, boostMul: 1.05, cap: 0.15, armorMul: 0.85 }, rampIn: 2.0, rampOut: 1.2, nitroMin: 0.3, nitroCost: 0.02, fov: 3, flames: 'thunderLong' },
  celestial_rupture: { brand: 'tempest', name: 'Ruptura Celestial', icon: 'nitro', desc: 'Até +30 % de potência por 8 s e até −12 % de arrasto em reta quando seguro; impulso intenso e curto.', duration: 8, recovery: 40, heat: 0.14, requires: req.none,
    fx: { tq: 0.3, lo: 0, hi: 1.05, cap: 0.3, cdMul: 0.88, cdSafe: true }, rampIn: 0.6, rampOut: 0.5, nitroMin: 0.35, nitroCost: 0.06, fov: 6, flames: 'lightning' },
};


// ---------------------------------------------------------------- veículos do catálogo
// chassis/armor = proposta de design documentada (não altera massa já calibrada: a massa do carro já inclui o reforço).
export const VEHICLE_DNA = {
  atlas_mille: { engineId: 'atlas_i4_14t', chassisId: 'atlas_mod_a', equipment: ['turbo', 'ecu_adaptativa'], mode: 'street_boost' },
  grandal_ss6: { engineId: 'grandal_i6_41', chassisId: 'grandal_classic', equipment: ['eixo_rigido', 'autoblocante'], mode: 'torque_reserve' },
  kaze_sora: { engineId: 'kaze_i4_20t', chassisId: 'kaze_fr', equipment: ['turbo', 'autoblocante', 'geometria_drift'], mode: 'drift_master' },
  corvara_taurion: { engineId: 'corvara_v10_52', chassisId: 'corvara_mid', equipment: ['efeito_solo', 'flaps'], mode: 'aero_attack' },
  aurex_tempesta: { engineId: 'aurex_w16_80', chassisId: 'aurex_hyper', equipment: ['quadriturbo', 'asa_ativa'], mode: 'hyper_speed' },
  desordem_desintegracao: { engineId: 'abyss_void_v16_160qt', chassisId: 'abyss_void_carbono_titanio', equipment: ['abyss_devourer', 'void_aero', 'abyss_torque_guard', 'aero_ativa', 'freios_carbono_ceramica'], mode: 'void_rupture', armor: 'Monocoque carbono/titânio (dano acumula a 85 %)' },
  celeste_golden_sky: { engineId: 'celestial_v12_68tt_golden', chassisId: 'celeste_sky', equipment: ['celestial_adaptive_drive', 'celestial_wings', 'golden_ascension', 'nitro_duplo', 'freios_carbono_ceramica'], mode: 'ascension_divine', armor: 'Golden Ascension: proteção 0–40 % pela velocidade (dano base a 75 %)' },
  celeste_black_sky: { engineId: 'celestial_v12_68tt_black', chassisId: 'celeste_sky_low', equipment: ['celestial_adaptive_drive', 'celestial_wings', 'black_wind_cleaver', 'nitro_duplo', 'freios_carbono_ceramica'], mode: 'atmospheric_rupture', armor: 'Leve (dano acumula a 110 %)' },
  celeste_underworld: { engineId: 'celestial_v12_68tt_underworld', chassisId: 'celeste_underworld', equipment: ['celestial_adaptive_drive', 'celestial_wings', 'lamento_das_almas', 'rejeicao_infernal', 'nitro_duplo', 'freios_carbono_ceramica'], mode: 'souls_inferno', armor: 'Reforçado (dano acumula a 70 %; Rejeição Infernal −85 % contra rivais)' },
  minogon_minotauro: { engineId: 'forge_bull_v16_80tt', chassisId: 'minogon_bull_frame', equipment: ['bull_frame', 'forge_awd', 'heavy_duty_cooling', 'forge_core'], mode: 'forge_charge', armor: 'Bull Frame (dano acumula a 55 %)' },
  minogon_dragao: { engineId: 'forge_wyrm_v12_66tt', chassisId: 'minogon_scale_frame', equipment: ['dragon_vector', 'wing_control', 'scale_frame', 'forge_core', 'aero_ativa'], mode: 'flame_dominion', armor: 'Scale Frame (dano acumula a 80 %)' },
  minogon_brasa: { engineId: 'forge_ember_v10_68tt', chassisId: 'minogon_ember', equipment: ['ember_launch', 'flame_flow', 'burst_cooling', 'forge_core'], mode: 'forge_detonation', armor: 'Leve (dano acumula a 110 %)' },
  desordem_apocalipse: { engineId: 'abyss_fang_v8_mk1_90sc', chassisId: 'abyss_juggernaut', equipment: ['symbiote_armor_mk_i', 'brutal_torque', 'impact_guard', 'heavy_grip', 'abyss_wings', 'endurance_boost', 'autoblocante_mecanico', 'freios_carbono_ceramica'], mode: 'fury_abyss', armor: 'Symbiote Armor MK I (dano acumula a 60 %)' },
  desordem_cacador: { engineId: 'abyss_fang_v8_84sc', chassisId: 'abyss_predator_carbono_titanio', equipment: ['symbiote_armor', 'predator_wings', 'hunter_traction', 'apocalypse_overdrive', 'autoblocante_eletronico', 'aero_ativa', 'freios_carbono_ceramica'], mode: 'hunter_instinct', armor: 'Symbiote Armor (dano acumula a 80 %)' },
  tempest_trovoada: { engineId: 'thunder_sovereign_v12_80', chassisId: 'tempest_coupe_carbono', equipment: ['lightning_surge', 'lightning_wings', 'storm_armor_light', 'lightning_shift', 'autoblocante_eletronico', 'freios_carbono_ceramica'], mode: 'celestial_rupture', armor: 'Storm Armor Light (dano a 115 %)' },
  tempest_estrondo: { engineId: 'thunder_titan_v12_90tt', chassisId: 'tempest_sedan_fortress', equipment: ['storm_armor_fortress', 'royal_suspension', 'thunder_awd', 'storm_cooling', 'biturbo', 'limitador_300'], mode: 'imperial_thunder', armor: 'Storm Armor Fortress (dano a 55 %)' },
  eclipse_pulsar: { engineId: 'pulsar_dual_core_2x_v8_74tt', chassisId: 'eclipse_pulsar_carbono', equipment: ['dual_core', 'pulsar_burst', 'twin_nitro', 'estabilizadores_retrateis', 'aerofolio_ativo', 'difusor_efeito_solo', 'freios_ceramicos', 'refrigeracao_dupla', 'diferenciais_eletronicos', 'controle_de_largada'], mode: 'supernova', armor: 'Leve (dano acumula a 112 %)' },
  eclipse_chaos: { engineId: 'eclipse_chaos_v8_68', chassisId: 'eclipse_tri_axle', equipment: ['chaos_balance', 'esterco_tres_eixos', 'tracao_6x4_adaptativa', 'suspensao_ativa_6', 'aerofolio_retratil', 'freios_individuais', 'diferenciais_eletronicos'], mode: 'chaos_absolute', armor: 'Normal (dano acumula a 100 %)' },
  tempest_exorcista: { engineId: 'thunder_destroyer_v8_88sc', chassisId: 'tempest_muscle_carbono_titanio', equipment: ['storm_balance', 'war_suspension', 'storm_armor_combat', 'thunder_grip', 'awd_vetorizacao', 'compressor', 'limitador_335'], mode: 'storm_dominion', armor: 'Storm Armor Combat (dano a 75 %)' },
};

// modo resolvido para um runtime: { id, name, duration, recovery, heat, fx, variant } ou { id, unavailable: motivo }
export function resolveMode(car, rt) {
  const vd = VEHICLE_DNA[car.id];
  const id = vd?.mode || BRAND_DNA[car.brand]?.mode;
  const T = id && TECHNOLOGIES[id];
  if (!T) return { id: null, name: '—', unavailable: 'Sem tecnologia cadastrada' };
  const V = (vd?.variant && T.variants?.[vd.variant]) || null;
  const base = { id, name: T.name, brand: T.brand, icon: T.icon, desc: T.desc, variant: V?.label || null, duration: V?.duration ?? T.duration, recovery: V?.recovery ?? T.recovery, heat: V?.heat ?? T.heat, fx: { ...(V?.fx || T.fx) },
    rampIn: T.rampIn || 0, rampOut: T.rampOut || 0, nitroMin: T.nitroMin || 0, nitroCost: T.nitroCost || 0, fov: T.fov || 0, flames: T.flames || null };
  const why = T.requires(rt);
  if (why) base.unavailable = why;
  return base;
}

export function brandColor(id) { return BRAND_BY_ID[id]?.colors?.primary || '#00d9ff'; }
