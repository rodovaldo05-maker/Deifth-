// OVERDRIVE — Fabricantes fictícias. Símbolos autorais em caminhos SVG (viewBox 0 0 100 100),
// usados tanto na interface (SVG) quanto nas texturas dos carros (Path2D). Nenhuma marca real.
export const BRANDS = [
  {
    id: 'atlas', displayName: 'Atlas', segment: 'Compactos brasileiros', personality: 'Acessível, leve, técnico',
    colors: { primary: '#176B82', secondary: '#C5CED6' },
    concept: 'Dois trapézios deslocados formando um A aberto',
    symbol: 'M12 88 L42 12 L58 12 L30 88 Z M56 38 L66 12 L74 12 L90 88 L72 88 Z',
  },
  {
    id: 'grandal', displayName: 'Grandal', segment: 'Clássicos brasileiros', personality: 'Torque e tradição',
    colors: { primary: '#B07A45', secondary: '#3A3F46' },
    concept: 'Três lâminas horizontais formando um G abstrato',
    symbol: 'M12 14 H88 L80 28 H12 Z M12 34 H24 V66 H12 Z M48 42 H88 V86 H12 V72 H74 V56 H44 Z',
  },
  {
    id: 'kaze', displayName: 'Kaze', segment: 'Esportivos japoneses de drift', personality: 'Controle e agilidade',
    colors: { primary: '#00D9FF', secondary: '#F3F6FA' },
    concept: 'Duas lâminas curvas assimétricas em fluxo',
    symbol: 'M8 66 C26 30 58 14 92 16 C64 26 42 42 28 72 Z M26 90 C44 62 68 48 94 44 C74 58 60 72 52 90 Z',
  },
  {
    id: 'corvara', displayName: 'Corvara', segment: 'Superesportivos', personality: 'Explosão e velocidade',
    colors: { primary: '#E0262E', secondary: '#C9D0D8' },
    concept: 'Losango aberto com três cortes diagonais',
    symbol: 'M50 6 L94 50 L50 94 L6 50 L36 20 L46 30 L24 50 L50 76 L76 50 L58 32 L68 22 Z M34 58 L52 40 L60 40 L42 58 Z M44 66 L62 48 L70 48 L52 66 Z M40 48 L52 36 L58 36 L46 48 Z',
  },
  {
    id: 'aurex', displayName: 'Aurex', segment: 'Hipercarros europeus', personality: 'Velocidade extrema',
    colors: { primary: '#E3C77A', secondary: '#14255A' },
    concept: 'Hexágono alongado com núcleo deslocado',
    symbol: 'M18 28 L50 8 L82 28 L82 72 L50 92 L18 72 Z M30 35 L30 65 L50 78 L70 65 L70 35 L50 22 Z M52 38 L64 45 L64 59 L52 66 L42 59 L42 45 Z',
    evenodd: true,
  },
  {
    id: 'tempest', displayName: 'TEMPEST', segment: 'Independente — cupês, sedãs e muscle', personality: 'Tempestade elétrica',
    colors: { primary: '#087BFF', secondary: '#C9A34E', dark: '#090D14', light: '#F3F6FA', silver: '#BFC9D5' },
    concept: 'Monograma T angular (grade, volante, rodas, bancos); Kirin de relâmpago no brasão',
    symbol: 'M6 14 L94 14 L86 30 L60 30 L56 58 L64 58 L48 92 L50 66 L42 66 L40 30 L14 30 Z',
    crest: 'assets/brands/tempest/crest.webp', decal: 'assets/brands/tempest/kirin_decal.webp',
  },
];
export const BRAND_BY_ID = Object.fromEntries(BRANDS.map((b) => [b.id, b]));

// SVG inline do símbolo (fill configurável). size em px.
export function symbolSvg(id, size = 24, fill = 'currentColor', title = true) {
  const b = BRAND_BY_ID[id];
  if (!b) return '';
  return `<svg class="brand-sym" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${b.displayName}">${title ? `<title>${b.displayName}</title>` : ''}<path d="${b.symbol}" fill="${fill}" fill-rule="${b.evenodd ? 'evenodd' : 'nonzero'}"/></svg>`;
}

// desenha o símbolo num canvas 2D (emblemas, centros de roda, grades)
export function drawSymbol(g, id, cx, cy, size, fill) {
  const b = BRAND_BY_ID[id];
  if (!b || typeof Path2D === 'undefined') return;
  g.save();
  g.translate(cx - size / 2, cy - size / 2); g.scale(size / 100, size / 100);
  g.fillStyle = fill;
  g.fill(new Path2D(b.symbol), b.evenodd ? 'evenodd' : 'nonzero');
  g.restore();
}
