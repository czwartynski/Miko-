import { core } from './util.js';
const q = encodeURIComponent;
const APPS = { youtube: ['YouTube', 'https://www.youtube.com/'], mapy: ['Mapy Google', 'https://www.google.com/maps'], gmail: ['Gmail', 'https://mail.google.com/'], google: ['Google', 'https://www.google.com/'], facebook: ['Facebook', 'https://www.facebook.com/'], instagram: ['Instagram', 'https://www.instagram.com/'], messenger: ['Messenger', 'https://www.messenger.com/'], whatsapp: ['WhatsApp', 'https://web.whatsapp.com/'], spotify: ['Spotify', 'https://open.spotify.com/'], netflix: ['Netflix', 'https://www.netflix.com/'], allegro: ['Allegro', 'https://allegro.pl/'], olx: ['OLX', 'https://www.olx.pl/'], muzyka: ['YouTube Music', 'https://music.youtube.com/'], radio: ['Radio Garden', 'https://radio.garden/'] };
const ALIAS = { mape: 'mapy', mapa: 'mapy', muzyke: 'muzyka', 'cos do sluchania': 'muzyka', 'mapy google': 'mapy', yt: 'youtube' };
export default {
  name: 'otworz',
  description: 'Przygotowuje odnośnik do trasy w Mapach Google albo do wyników w YouTube lub Google. Użytkownik otwiera go dotknięciem.',
  inputSchema: { type: 'object', properties: { app: { type: 'string', enum: ['mapy', 'youtube', 'google'] }, query: { type: 'string', description: 'cel podróży albo czego szukać' } }, required: ['app', 'query'], additionalProperties: false },
  match(text) {
    const map = text.match(/^(?:nawiguj|prowadź|zaprowadź mnie|pokaż (?:mi )?(?:trasę|drogę)|jak dojechać|jak dojść)\s+(?:do|na)\s+(.+?)[?.!]*$/iu);
    if (map) return { app: 'mapy', query: map[1] };
    const yt = text.match(/^(?:włącz|puść|znajdź|pokaż)\s+(?:mi\s+)?(?:na youtub(?:e|ie)\s+(.+?)|(.+?)\s+na youtub(?:e|ie))[?.!]*$/iu);
    const app = core(text).match(/^(?:otworz|wlacz|pusc|uruchom|odpal) (?:strone |aplikacje |jakas |jakies )?(.+)$/)?.[1], key = ALIAS[app] ?? app; if (key && Object.hasOwn(APPS, key)) return { site: key };
    const film = text.match(/^(?:znajdź|pokaż|poszukaj)(?:\s+mi)?\s+(?:film|filmik|filmy|wideo)\s+(?:o |z |jak )?(.+?)[?.!]*$/iu); if (film) return { app: 'youtube', query: film[1] };
    const web = text.match(/^(?:wygoogluj|wygugluj|wyszukaj(?! (?:wiadomo|informac|news|moje|najciekaw|najnowsz))(?: w (?:internecie|google))?|znajdź w (?:internecie|google))(?:\s+mi)?\s+(.{2,}?)[?.!]*$/iu) ?? text.match(/^(?:znajdź|poszukaj)(?:\s+mi)?\s+(przepis(?:u|y)? (?:na )?.{2,}?)[?.!]*$/iu); if (web && !yt) return { app: 'google', query: web[1] };
    return yt ? { app: 'youtube', query: yt[1] ?? yt[2] } : null;
  },
  run({ app, query, site }) {
    if (site) { const [title, url] = APPS[site]; return { say: `Dotknij, a otworzę: ${title}.`, links: [{ url, title: `Otwórz ${title}` }] }; }
    if (app === 'google') { const link = { url: `https://www.google.com/search?q=${q(query)}`, title: `Google: ${query}` }; return { say: 'Mam to, dotknij odnośnika.', links: [link], data: link }; }
    const link = app === 'mapy' ? { url: `https://www.google.com/maps/dir/?api=1&destination=${q(query)}`, title: `Trasa: ${query}` } : { url: `https://www.youtube.com/results?search_query=${q(query)}`, title: `YouTube: ${query}` };
    return { say: app === 'mapy' ? 'Trasa gotowa, dotknij odnośnika.' : 'Mam to, dotknij odnośnika.', links: [link], data: link };
  },
};
