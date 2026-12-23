// name: w menu, to: „na …”, stem: rozpoznawanie w poleceniu głosowym
export const LANGS = [
  ['pl-PL', 'Polski', 'polski'], ['en-GB', 'Angielski', 'angielski'], ['de-DE', 'Niemiecki', 'niemiecki'], ['uk-UA', 'Ukraiński', 'ukraiński'], ['fr-FR', 'Francuski', 'francuski'], ['es-ES', 'Hiszpański', 'hiszpański'], ['it-IT', 'Włoski', 'włoski'],
  ['cs-CZ', 'Czeski', 'czeski'], ['sk-SK', 'Słowacki', 'słowacki'], ['nl-NL', 'Niderlandzki', 'niderlandzki'], ['nb-NO', 'Norweski', 'norweski'], ['sv-SE', 'Szwedzki', 'szwedzki'], ['pt-PT', 'Portugalski', 'portugalski'], ['ru-RU', 'Rosyjski', 'rosyjski'],
].map(([code, name, to]) => ({ code, name, to }));
export const langOf = word => { const w = word.toLowerCase(); return LANGS.find(l => l.to === w || (w === 'holenderski' && l.code === 'nl-NL'))?.code ?? null; };
