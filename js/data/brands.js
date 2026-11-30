// OVERDRIVE — Fabricantes fictícias. Símbolos autorais em caminhos SVG (viewBox 0 0 100 100),
// usados tanto na interface (SVG) quanto nas texturas dos carros (Path2D). Nenhuma marca real.
export const BRANDS = [
  {
    proposed: ['Mille Turbo', 'Vértice 1.6', 'Rastro GT'],
    id: 'atlas', image: 'assets/brands/atlas/symbol.webp', displayName: 'Atlas', segment: 'Compactos brasileiros', personality: 'Acessível, leve, técnico',
    colors: { primary: '#176B82', secondary: '#C5CED6' },
    concept: 'Dois trapézios deslocados formando um A aberto',
    symbol: 'M12 88 L42 12 L58 12 L30 88 Z M56 38 L66 12 L74 12 L90 88 L72 88 Z',
  },
  {
    proposed: ['SS6 4.1', 'SS6 4.7', 'Brasa V8'],
    id: 'grandal', image: 'assets/brands/grandal/symbol.webp', displayName: 'Grandal', segment: 'Clássicos brasileiros', personality: 'Torque e tradição',
    colors: { primary: '#B07A45', secondary: '#3A3F46' },
    concept: 'Três lâminas horizontais formando um G abstrato',
    symbol: 'M12 14 H88 L80 28 H12 Z M12 34 H24 V66 H12 Z M48 42 H88 V86 H12 V72 H74 V56 H44 Z',
  },
  {
    proposed: ['Sora RS', 'Sora R', 'Hayate GT'],
    id: 'kaze', image: 'assets/brands/kaze/symbol.webp', displayName: 'Kaze', segment: 'Esportivos japoneses de drift', personality: 'Controle e agilidade',
    colors: { primary: '#00D9FF', secondary: '#F3F6FA' },
    concept: 'Duas lâminas curvas assimétricas em fluxo',
    symbol: 'M8 66 C26 30 58 14 92 16 C64 26 42 42 28 72 Z M26 90 C44 62 68 48 94 44 C74 58 60 72 52 90 Z',
  },
  {
    proposed: ['Taurion V10', 'Taurion V12', 'Scatto R'],
    id: 'corvara', image: 'assets/brands/corvara/symbol.webp', displayName: 'Corvara', segment: 'Superesportivos', personality: 'Explosão e velocidade',
    colors: { primary: '#E0262E', secondary: '#C9D0D8' },
    concept: 'Losango aberto com três cortes diagonais',
    symbol: 'M50 6 L94 50 L50 94 L6 50 L36 20 L46 30 L24 50 L50 76 L76 50 L58 32 L68 22 Z M34 58 L52 40 L60 40 L42 58 Z M44 66 L62 48 L70 48 L52 66 Z M40 48 L52 36 L58 36 L46 48 Z',
  },
  {
    proposed: ['Tempesta W16', 'Zenith R', 'Stratum X'],
    id: 'aurex', image: 'assets/brands/aurex/symbol.webp', displayName: 'Aurex', segment: 'Hipercarros europeus', personality: 'Velocidade extrema',
    colors: { primary: '#E3C77A', secondary: '#14255A' },
    concept: 'Hexágono alongado com núcleo deslocado',
    symbol: 'M18 28 L50 8 L82 28 L82 72 L50 92 L18 72 Z M30 35 L30 65 L50 78 L70 65 L70 35 L50 22 Z M52 38 L64 45 L64 59 L52 66 L42 59 L42 45 Z',
    evenodd: true,
  },
  {
    proposed: ['Trovoada', 'Estrondo', 'Exorcista'],
    id: 'tempest', image: 'assets/brands/tempest/symbol.webp', displayName: 'TEMPEST', segment: 'Independente — cupês, sedãs e muscle', personality: 'Tempestade elétrica',
    colors: { primary: '#087BFF', secondary: '#C9A34E', dark: '#090D14', light: '#F3F6FA', silver: '#BFC9D5' },
    concept: 'Monograma T angular (grade, volante, rodas, bancos); Kirin de relâmpago no brasão',
    symbol: 'M6 14 L94 14 L86 30 L60 30 L56 58 L64 58 L48 92 L50 66 L42 66 L40 30 L14 30 Z',
    decal: 'assets/brands/tempest/kirin_decal.webp',
  },
  {
    proposed: ['Apocalipse', 'Caçador'],
    id: 'desordem', image: 'assets/brands/desordem/symbol.webp', displayName: 'DESORDEM', segment: 'Predadores blindados (Apocalipse e Caçador)', personality: 'Agressividade, perseguição e potência',
    colors: { primary: '#A000FF', secondary: '#A8A8B2', dark: '#090909', graphite: '#35343B', energy: '#E000FF' },
    concept: 'Cabeça de lobo angular com olhos roxos (arte do autor)', decal: 'assets/brands/desordem/wolf_side.webp',
  },
  {
    proposed: ['Minotauro', 'Dragão', 'Brasa'],
    id: 'minogon', image: 'assets/brands/minogon/symbol.webp', displayName: 'MINOGON', segment: 'Forja mitológica — SUV, hipercarro e arrancada', personality: 'Fogo, força e forja',
    colors: { primary: '#FF6A10', secondary: '#D4A23A', dark: '#0B0B0D', fire: '#E23A14', gold: '#F2C14E' },
    concept: 'Cristal facetado laranja em forma de chama (emblema único da marca)', decal: 'assets/brands/minogon/flames_side.webp',
    decals: { minotauro: 'assets/brands/minogon/minotaur_side.webp', dragao: 'assets/brands/minogon/dragon_side.webp', brasa: 'assets/brands/minogon/flames_side.webp' },
  },
  {
    proposed: ['Golden Sky', 'Black Sky', 'Underworld'],
    id: 'celeste', image: 'assets/brands/celeste/symbol.webp', displayName: 'CELESTE', segment: 'Hipercarros celestiais — drift, aerodinâmica e explosão', personality: 'Céu, asas e inferno',
    colors: { primary: '#E3B341', secondary: '#E8ECF2', dark: '#0B0B0D', wine: '#5A0F1C', silver: '#C9D0D8' },
    concept: 'Asas abertas com estrela de quatro pontas dourada ao centro (desenho original)',
  },
  {
    proposed: ['Eclipse'],
    id: 'eclipse', image: 'assets/brands/eclipse/symbol.webp', displayName: 'ECLIPSE', segment: 'Drift e controle extremo — seis rodas', personality: 'Instabilidade controlada',
    colors: { primary: '#FF2AA8', secondary: '#4BE01E', dark: '#0B0B0D', chrome: '#DFE3E8' },
    concept: 'Anel metálico com dois arcos de luz em espiral, rosa e verde (símbolo enviado pelo autor)',
  },
  // ---- fabricantes do guia ainda sem modelos no catálogo (símbolos oficiais enviados pelo autor) ----
  { id: 'navor', image: 'assets/brands/navor/symbol.webp', displayName: 'Navor', segment: 'Sedãs esportivos japoneses', personality: 'Tração e precisão', colors: { primary: '#1E5BFF', secondary: '#9AA3AD' }, concept: 'Três chevrons interligados assimetricamente', proposed: ['Raiden 6T', 'Riku AWD', 'Nami RS'] },
  { id: 'rotek', image: 'assets/brands/rotek/symbol.webp', displayName: 'Rotek', segment: 'Esportivos de motor rotativo', personality: 'Alta rotação', colors: { primary: '#7B3FD1', secondary: '#C9D0D8' }, concept: 'Triângulo vazado de lados côncavos com corte lateral', proposed: ['Vortex R2', 'Vortex R3'] },
  { id: 'borevan', image: 'assets/brands/borevan/symbol.webp', displayName: 'Borevan', segment: 'Esportivos boxer e rally', personality: 'Aderência', colors: { primary: '#8FD3F0', secondary: '#3A4048' }, concept: 'Duas formas opostas em equilíbrio', proposed: ['Frost AWD', 'Frost Rally'] },
  { id: 'mordrak', image: 'assets/brands/mordrak/symbol.webp', displayName: 'Mordrak', segment: 'Muscle cars americanos', personality: 'Torque brutal', colors: { primary: '#C24E0E', secondary: '#111318' }, concept: 'Bloco angular com entalhe central', proposed: ['Hammer V8', 'Hammer SC', 'Titan 7'] },
  { id: 'westforge', image: 'assets/brands/westforge/symbol.webp', displayName: 'Westforge', segment: 'Cupês americanos', personality: 'Explosão', colors: { primary: '#B0182E', secondary: '#9AA3AD' }, concept: 'Duas vigas inclinadas formando um W abstrato', proposed: ['Falconer GT', 'Iron GT', 'Iron XR'] },
  { id: 'veltrix', image: 'assets/brands/veltrix/symbol.webp', displayName: 'Veltrix', segment: 'Esportivos alemães', personality: 'Equilíbrio', colors: { primary: '#C9D0D8', secondary: '#3A3F46' }, concept: 'Quatro segmentos radiais não circulares', proposed: ['Axis RS', 'Axis GT', 'Axis Touring'] },
  { id: 'rhevon', image: 'assets/brands/rhevon/symbol.webp', displayName: 'Rhevon', segment: 'Esportivos boxer de pista', personality: 'Controle técnico', colors: { primary: '#E0263A', secondary: '#F3F6FA' }, concept: 'Arco segmentado com eixo diagonal', proposed: ['Crest GT6', 'Crest Track'] },
  { id: 'solvane', image: 'assets/brands/solvane/symbol.webp', displayName: 'Solvane', segment: 'Gran turismos e supercarros', personality: 'Luxo e potência', colors: { primary: '#E09A2A', secondary: '#111318' }, concept: 'Dois raios geométricos divergentes', proposed: ['Solaris V12', 'Ember GT'] },
  { id: 'nordvex', image: 'assets/brands/nordvex/symbol.webp', displayName: 'Nordvex', segment: 'Hipercarros nórdicos', personality: 'Engenharia extrema', colors: { primary: '#12D9F2', secondary: '#8C949C' }, concept: 'Cristal angular aberto com três faces', proposed: ['Glacier V8T', 'Axiom X'] },
  { id: 'elytron', image: 'assets/brands/elytron/symbol.webp', displayName: 'Elytron', segment: 'Hipercarros elétricos', personality: 'Aceleração instantânea', colors: { primary: '#6EF51A', secondary: '#0B0E14' }, concept: 'Pulso angular interrompido por espaço negativo', proposed: ['Pulse E4', 'Ion X', 'Voltaris GT'] },
  { id: 'terravox', image: 'assets/brands/terravox/symbol.webp', displayName: 'Terravox', segment: 'Utilitários e off-road', personality: 'Resistência', colors: { primary: '#CFA74E', secondary: '#2B2F35' }, concept: 'Dois picos geométricos com base deslocada', proposed: ['Ridge 4x4', 'Canyon Raid'] },
  { id: 'luminor', image: 'assets/brands/luminor/symbol.webp', displayName: 'Luminor', segment: 'Compactos europeus esportivos', personality: 'Agilidade', colors: { primary: '#FFE11A', secondary: '#0E1B3A' }, concept: 'Duas barras luminosas convergentes', proposed: ['Spark GT', 'Metro RS'] },
];
export const BRAND_BY_ID = Object.fromEntries(BRANDS.map((b) => [b.id, b]));

// SVG inline do símbolo (fill configurável). size em px.
export function symbolSvg(id, size = 24, fill = 'currentColor', title = true) {
  const b = BRAND_BY_ID[id];
  if (!b) return '';
  // símbolo oficial (imagem do autor); o caminho SVG fica como reserva
  if (b.image) return `<img class="brand-sym" src="${b.image}" width="${size}" height="${size}" alt="${title ? b.displayName : ''}" loading="lazy" decoding="async">`;
  return `<svg class="brand-sym" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${b.displayName}">${title ? `<title>${b.displayName}</title>` : ''}<path d="${b.symbol}" fill="${fill}" fill-rule="${b.evenodd ? 'evenodd' : 'nonzero'}"/></svg>`;
}

// desenha o símbolo num canvas 2D (emblemas, centros de roda, grades)
export function drawSymbol(g, id, cx, cy, size, fill, img) {
  const b = BRAND_BY_ID[id];
  if (img) { g.drawImage(img, cx - size / 2, cy - size / 2, size, size); return; }
  if (!b || !b.symbol || typeof Path2D === 'undefined') return;
  g.save();
  g.translate(cx - size / 2, cy - size / 2); g.scale(size / 100, size / 100);
  g.fillStyle = fill;
  g.fill(new Path2D(b.symbol), b.evenodd ? 'evenodd' : 'nonzero');
  g.restore();
}
