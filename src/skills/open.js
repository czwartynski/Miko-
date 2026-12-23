const q = encodeURIComponent;
export default {
  name: 'otworz',
  description: 'Przygotowuje odnośnik do trasy w Mapach Google albo do wyników w YouTube. Użytkownik otwiera go dotknięciem.',
  inputSchema: { type: 'object', properties: { app: { type: 'string', enum: ['mapy', 'youtube'] }, query: { type: 'string', description: 'cel podróży albo czego szukać' } }, required: ['app', 'query'], additionalProperties: false },
  match(text) {
    const map = text.match(/^(?:nawiguj|prowadź|zaprowadź mnie|pokaż (?:mi )?(?:trasę|drogę)|jak dojechać|jak dojść)\s+(?:do|na)\s+(.+?)[?.!]*$/iu);
    if (map) return { app: 'mapy', query: map[1] };
    const yt = text.match(/^(?:włącz|puść|znajdź|pokaż)\s+(?:mi\s+)?(?:na youtub(?:e|ie)\s+(.+?)|(.+?)\s+na youtub(?:e|ie))[?.!]*$/iu);
    return yt ? { app: 'youtube', query: yt[1] ?? yt[2] } : null;
  },
  run({ app, query }) {
    const link = app === 'mapy' ? { url: `https://www.google.com/maps/dir/?api=1&destination=${q(query)}`, title: `Trasa: ${query}` } : { url: `https://www.youtube.com/results?search_query=${q(query)}`, title: `YouTube: ${query}` };
    return { say: app === 'mapy' ? 'Trasa gotowa, dotknij odnośnika.' : 'Mam to, dotknij odnośnika.', links: [link], data: link };
  },
};
