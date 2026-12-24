import { norm, getJson } from './util.js';
const RE = /^(?:powiedz mi |a |hej )?(?:gdzie (?:leży|jest|znajduje się)(?= \p{Lu})|kto to(?: jest| był| była)?|co to(?: jest| są| znaczy)?|kim (?:jest|był|była)|czym (?:jest|są)|opowiedz(?: mi)? o|sprawdź(?: w wikipedii)?|poszukaj|znajdź)\s+(.{2,80}?)[?.!\s]*$/iu;
export default {
  name: 'wikipedia', online: true,
  description: 'Szuka hasła w polskiej Wikipedii i zwraca krótkie streszczenie. Dobre do definicji, osób, miejsc i historii.',
  inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'hasło w mianowniku' } }, required: ['query'], additionalProperties: false },
  match(text) { const m = text.trim().match(RE); return m && !/^(ty|jestes|twoj)/.test(norm(m[1])) ? { query: m[1] } : null; },
  async run({ query }) {
    const p = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'search', gsrsearch: query, gsrlimit: '1', prop: 'extracts|info', inprop: 'url', exintro: '1', explaintext: '1', exsentences: '3', redirects: '1' });
    const page = (await getJson(`https://pl.wikipedia.org/w/api.php?${p}`)).query?.pages?.[0];
    if (!page?.extract) return { say: `Nie znalazłem nic o: ${query}.` };
    const say = page.extract.replace(/\s*\([^()]*\)/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);
    return { say, data: { tytul: page.title, tekst: page.extract }, links: [{ url: page.fullurl, title: `Wikipedia: ${page.title}` }] };
  },
};
