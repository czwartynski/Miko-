import { norm, getJson } from './util.js';
import { settings } from '../settings.js';
import { cityFrom, cityCandidates } from './weather.js';
import { readsFeeds, nativeText } from '../native.js';

const FEEDS = [['Polsat News', 'https://www.polsatnews.pl/rss/wszystkie.xml'], ['TVN24', 'https://tvn24.pl/najnowsze.xml'], ['RMF24', 'https://www.rmf24.pl/feed']];
const googleNews = q => `https://news.google.com/rss/search?${new URLSearchParams({ q: `${q} when:3d`, hl: 'pl', gl: 'PL', ceid: 'PL:pl' })}`;
export function parseRss(xml, source, limit = 15) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  return [...doc.querySelectorAll('item')].slice(0, limit).map(i => {
    const from = i.querySelector('source')?.textContent.trim() ?? source;
    let title = i.querySelector('title')?.textContent.trim() ?? '';
    if (from && title.endsWith(` - ${from}`)) title = title.slice(0, -from.length - 3);
    return { title, source: from, url: i.querySelector('link')?.textContent.trim() ?? '' };
  }).filter(n => n.title);
}
// APK i wersja na komputer czytają RSS wprost. Przeglądarka na to nie pozwala (CORS), więc PWA pyta otwarty indeks GDELT.
export const unique = list => { const seen = new Set(); return list.filter(n => { const k = norm(n.title).slice(0, 40); return !seen.has(k) && seen.add(k); }); };
export async function headlines(query) {
  if (readsFeeds) {
    if (query) return parseRss(await nativeText(googleNews(query)));
    const lists = (await Promise.all(FEEDS.map(([s, u]) => nativeText(u).then(x => parseRss(x, s)).catch(() => [])))).filter(l => l.length);
    if (!lists.length) throw new Error('brak kanałów');
    return Array.from({ length: 15 }, (_, i) => lists.map(l => l[i])).flat().filter(Boolean); // na zmianę z każdej redakcji
  }
  const d = await getJson(`https://api.gdeltproject.org/api/v2/doc/doc?${new URLSearchParams({ query: `${query ? `"${query}" ` : ''}sourcecountry:PL sourcelang:polish`, mode: 'artlist', format: 'json', sort: 'datedesc', timespan: query ? '3d' : '24h', maxrecords: '40' })}`);
  return (d.articles ?? []).map(a => ({ title: a.title.replace(/\s+([,.:;!?])/g, '$1').trim(), source: a.domain, url: a.url }));
}
const SUBJECT = { sporcie: 'sport', polityce: 'polityka', kulturze: 'kultura', nauce: 'nauka', technologii: 'technologia', gospodarce: 'gospodarka', motoryzacji: 'motoryzacja', filmie: 'film', muzyce: 'muzyka', zdrowiu: 'zdrowie' };
export default {
  name: 'wiadomosci', online: true, viaAI: !readsFeeds, // w przeglądarce AI ma lepsze źródła niż GDELT
  description: 'Najnowsze nagłówki z polskich mediów: ogólne, lokalne dla miasta albo na wybrany temat.',
  inputSchema: { type: 'object', properties: { topic: { type: 'string', description: 'opcjonalny temat' }, city: { type: 'string', description: 'miasto w mianowniku, dla wiadomości lokalnych' } }, additionalProperties: false },
  match(text) {
    const t = norm(text), local = /lokaln|w okolicy|w moim miescie|z okolicy/.test(t);
    const about = t.match(/^co (?:nowego|slychac|sie dzieje) w (\w+)$/); if (about && SUBJECT[about[1]]) return { topic: SUBJECT[about[1]] };
    if (!local && !/wiadomosc|newsy|naglowk|prasowk|przeglad prasy|co (nowego|slychac|sie dzieje) (na|w) (swiecie|polsce|kraju)|najnowsze informacje|aktualnosci/.test(t)) return null;
    if (/^(napisz|wyslij|zanotuj)/.test(t)) return null;
    const named = text.match(/(?:[Ww]iadomości|[Nn]ewsy|[Aa]ktualności|[Nn]agłówki|[Ii]nformacje|[Pp]rasówk[aęi])(?:\s+lokalne)?\s+(?:z|ze|dla|w)\s+(\p{Lu}[\p{L}-]+(?:\s\p{Lu}[\p{L}-]+)?)/u)?.[1] ?? (local ? cityFrom(text) : null);
    const foreign = named && /^(polsk|swiat|europ|kraj)/.test(norm(named));
    return { topic: text.match(/(?:wiadomości|newsy|informacje|nagłówki)\s+o\s+(\p{L}+)/iu)?.[1], city: foreign ? undefined : named ?? undefined, local, press: /prasowk|przeglad prasy/.test(t) };
  },
  async run({ topic, city, local, press }) {
    if (local && !city) city = settings.city;
    if (local && !city) return { say: 'Wpisz swoje miasto w ustawieniach, wtedy sprawdzę lokalne wiadomości.' };
    const place = city ? cityCandidates(city)[0] : null;
    let list;
    try { list = await headlines(place ?? topic); }
    catch { return { say: 'Serwis z nagłówkami teraz nie odpowiada. Otwórz wiadomości z odnośników poniżej.', links: FEEDS.map(([title, u]) => ({ title, url: new URL(u).origin })) }; }
    list = unique(list).slice(0, press ? 8 : 5);
    if (!list.length) return { say: place ? `Nie znalazłem świeżych wiadomości dla miejscowości ${place}.` : 'Nie znalazłem teraz świeżych wiadomości.' };
    const intro = place ? `Wiadomości lokalne, ${place}.` : press ? 'Przegląd prasy.' : 'Najnowsze nagłówki.';
    return { say: `${intro} ${list.slice(0, press ? 6 : 3).map(n => `${press && n.source ? `${n.source}: ` : ''}${n.title.replace(/[.!?]*$/, '.')}`).join(' ')}`, data: list, links: list.map(n => ({ url: n.url, title: n.title })) };
  },
};
