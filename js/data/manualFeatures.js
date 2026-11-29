// Leitura das descrições do manual de modelagem modular → portas, escapes, aerofólio e lista de peças da biblioteca
// (js/render/kits/common.js). Mantido em dados para funcionar no Node (testes, calibração).
// leitura das descrições do manual → portas, escapes, aerofólio e peças
export function featuresFromManual(e) {
  if (!e) return null;
  const txt = [e.concept, e.body, e.front, e.rear].join(' ').toLowerCase();
  const has = (...w) => w.some((x) => txt.includes(x));
  const doors = has('cinco portas', 'quatro portas', 'perua', 'sedã') ? 4 : 2;
  const exhaust = has('sem escape', 'elétric') ? 0 : has('seis escapes', 'seis saídas') ? 6 : has('quatro escapes', 'quatro saídas', 'quatro ponteiras') ? 4
    : has('escape simples', 'escape lateral', 'escape deslocado') ? 1 : 2;
  const spoiler = has('asa alta', 'asa fixa', 'asa ajustável', 'asa moderada') ? 'gtwing' : has('asa ativa') ? 'active'
    : has('ducktail') ? 'ducktail' : has('spoiler de teto', 'asa de teto', 'spoiler duplo', 'spoiler tipo') ? 'roof'
    : has('retrátil', 'spoiler integrado', 'spoiler baixo', 'spoiler curto', 'spoiler discreto') ? 'lip' : null;
  const acc = [];
  if (has('bagageiro')) acc.push('roofRack');
  if (has('faróis auxiliares')) acc.push('auxLights');
  if (has('estepe')) acc.push('spareTire');
  if (has('canards')) acc.push('canards');
  if (has('capô ventilado', 'saídas no capô', 'capô com saídas', 'capô com ventilação')) acc.push('hoodVents');
  if (has('ressalto do compressor')) acc.push('blower'); else if (has('dois dutos de capô', 'capô com dois dutos')) acc.push('hoodScoopTwin'); else if (has('tomada central', 'tomada de capô', 'capô com tomada', 'capô baixo com tomada', 'ressalto central', 'entrada de ar')) acc.push('hoodScoop');
  if (has('para-barros')) acc.push('mudFlaps');
  if (has('proteção inferior', 'skid plate', 'protetores inferiores')) acc.push('skidPlate');
  if (has('dutos laterais', 'tomada atrás da porta', 'dutos atrás das portas', 'canais laterais', 'tomadas laterais', 'entradas laterais', 'dutos de refrigeração laterais')) acc.push('sideDucts');
  if (has('carenad')) acc.push('wheelCovers');
  if (has('splitter')) acc.push('splitter');
  if (has('gaiola')) acc.push('rollCage');
  return { doors, exhaust, spoiler, accessories: acc };
}
