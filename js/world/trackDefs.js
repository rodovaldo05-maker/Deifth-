// Definições de pistas: pontos de controle [x, z, elevação, meia-largura]
export const TRACKS = [
  {
    id: 'distrito_neon',
    name: 'Distrito Neon',
    region: 'Metrópole noturna',
    desc: 'Circuito urbano noturno: reta longa de 720 m, chicane, viaduto elevado, túnel, hairpin e sequência de S para drift.',
    subtitle: 'Circuito urbano noturno',
    theme: 'city', time: 'Noite',
    runoff: 3.5, wallH: 1.1, bank: 5, kerbCurv: 1 / 90, surfaceRunoff: 4, groundY: 0, ambient: 18,
    points: [
      [0, -300, 0, 7.5], [0, -100, 0, 7.5], [0, 100, 0, 7.5], [0, 300, 0, 7.5],
      [30, 440, 0.5, 7], [120, 520, 1, 7],
      [250, 540, 2, 8], [300, 551, 2, 8.5], [350, 537, 2, 8.5], [400, 546, 2.5, 8], // chicane suavizada (v0.12: raio mínimo ~45 m)
      [520, 548, 6, 7.5], [640, 505, 10, 7.5], [715, 420, 11, 7.5], [742, 290, 10, 7.5],
      [745, 120, 5, 7], [742, -60, 1, 7], [738, -200, 0, 7],
      [728, -300, 0, 7.5], [700, -352, 0, 8], [655, -362, 0, 8], [626, -322, 0, 7.5], [622, -240, 0, 7.5],
      [575, -150, 0, 10], [495, -178, 0, 10], [420, -122, 0, 10], [340, -172, 0, 10], [260, -122, 0, 10], // S de drift mais aberto (raio mínimo ~30 m)
      [170, -170, 0, 8], [125, -320, 0, 7.5], [100, -415, 0, 7.5], [45, -455, 0, 7.5], [5, -425, 0, 7.5],
    ],
    zones: [
      { type: 'tunnel', from: [745, 175], to: [740, -110] },
      { type: 'viaduct', from: [480, 548], to: [745, 200] },
      { type: 'drift', from: [590, -160], to: [250, -115] },
    ],
    sectors: [0.33, 0.66],
    laps: 3,
  },
  {
    id: 'deserto_rubro',
    name: 'Deserto Rubro',
    region: 'Deserto ao entardecer',
    subtitle: 'Alta velocidade / cânion',
    desc: 'Rodovia de deserto ao pôr do sol: reta de 800 m em subida, curvas rápidas entre dunas, cânion de rocha vermelha em S e um grampo largo. Fora do asfalto há areia fofa.',
    theme: 'desert', time: 'Entardecer',
    runoff: 5, wallH: 0.9, bank: 4, kerbCurv: 1 / 120, surfaceRunoff: 5, groundY: -2, ambient: 34,
    points: [
      [0, -600, 0, 8], [0, -200, 2, 8], [0, 200, 6, 8],
      [60, 420, 8, 8], [220, 520, 6, 8],
      [450, 500, 3, 8], [650, 560, 0, 8], [820, 480, -1, 8],
      [900, 300, 1, 8], [880, 80, 4, 7.5], [930, -80, 6, 7.5], [860, -240, 5, 7.5],
      [760, -380, 2, 8], [600, -440, 0, 8], [420, -380, 0, 8],
      [300, -520, 0, 8.5], [220, -640, 0, 8.5], [120, -700, 0, 8.5], [40, -680, 0, 8],
    ],
    zones: [
      { type: 'canyon', from: [905, 260], to: [800, -320] },
    ],
    sectors: [0.33, 0.66],
    laps: 3,
  },
  {
    id: 'serra_verde',
    name: 'Serra Verde',
    region: 'Floresta de montanha',
    subtitle: 'Estrada de serra / técnica',
    desc: 'Estrada de serra entre pinheiros: subida de 40 m em curvas encadeadas, grampos no alto do morro e descida rápida. Guard-rails e grama na beira da pista.',
    theme: 'forest', time: 'Tarde',
    runoff: 3, wallH: 0.8, bank: 6, kerbCurv: 1 / 90, surfaceRunoff: 2, groundY: -5, ambient: 22,
    points: [
      [0, -250, 0, 6.5], [0, -50, 3, 6.5], [0, 150, 8, 6.5],
      [50, 280, 14, 6], [170, 330, 20, 6], [300, 300, 26, 6], [380, 200, 30, 6],
      [380, 60, 34, 6], [330, -30, 36, 6.5], [400, -120, 38, 6.5],
      [470, -90, 40, 7], [500, -160, 40, 7], [450, -230, 38, 6.5],
      [340, -260, 32, 6], [250, -200, 26, 6], [160, -280, 18, 6], [80, -360, 10, 6.5], [20, -360, 4, 6.5],
    ],
    zones: [],
    sectors: [0.33, 0.66],
    laps: 3,
  },
];
export const TRACK_BY_ID = Object.fromEntries(TRACKS.map((t) => [t.id, t]));
