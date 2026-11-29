// Definições de pistas: pontos de controle [x, z, elevação, meia-largura]
export const TRACKS = [
  {
    id: 'distrito_neon',
    name: 'Distrito Neon',
    region: 'Metrópole noturna',
    desc: 'Circuito urbano noturno: reta longa de 720 m, chicane, viaduto elevado, túnel, hairpin e sequência de S para drift.',
    theme: 'city',
    runoff: 3.5, wallH: 1.1, bank: 5, kerbCurv: 1 / 90, surfaceRunoff: 4, groundY: 0, ambient: 18,
    points: [
      [0, -300, 0, 7.5], [0, -100, 0, 7.5], [0, 100, 0, 7.5], [0, 300, 0, 7.5],
      [30, 440, 0.5, 7], [120, 520, 1, 7],
      [250, 540, 2, 7], [300, 556, 2, 7], [350, 532, 2, 7], [400, 548, 2.5, 7],
      [520, 548, 6, 7.5], [640, 505, 10, 7.5], [715, 420, 11, 7.5], [742, 290, 10, 7.5],
      [745, 120, 5, 7], [742, -60, 1, 7], [738, -200, 0, 7],
      [728, -300, 0, 7.5], [700, -352, 0, 8], [655, -362, 0, 8], [626, -322, 0, 7.5], [622, -240, 0, 7.5],
      [575, -150, 0, 9], [495, -185, 0, 9], [420, -110, 0, 9], [340, -180, 0, 9], [260, -110, 0, 9],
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
];
export const TRACK_BY_ID = Object.fromEntries(TRACKS.map((t) => [t.id, t]));
