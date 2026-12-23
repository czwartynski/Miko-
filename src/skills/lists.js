import { norm, plural } from './util.js';
import { store } from '../settings.js';
const NAMES = { zadania: 'zadań', zakupy: 'zakupów' };
const split = s => s.split(/\s*,\s*|\s+(?:i|oraz)\s+/).map(x => x.trim()).filter(Boolean);
export default {
  name: 'listy', direct: true,
  description: 'Listy zapisane w telefonie: „zadania” (rzeczy do zrobienia) i „zakupy”. Dodaje, odczytuje, odhacza i czyści pozycje.',
  inputSchema: { type: 'object', properties: { list: { type: 'string', enum: ['zadania', 'zakupy'] }, action: { type: 'string', enum: ['add', 'list', 'done', 'clear'] }, items: { type: 'array', items: { type: 'string' }, description: 'pozycje do dodania lub odhaczenia' } }, required: ['list', 'action'], additionalProperties: false },
  match(text) {
    if (/^(prosze )?((otworz|pokaz)( mi)? )?(moje |swoje )?listy[.]?$/.test(norm(text))) return { action: 'open' };
    const t = norm(text), list = /zakup|kupic/.test(t) ? 'zakupy' : /zada(n|c)/.test(t) || /do zrobienia/.test(t) ? 'zadania' : null;
    if (!list) return null;
    const add = text.match(/^(?:proszę\s+)?(?:dodaj|dopisz|wpisz)\s+(?:mi\s+)?(?:(?:do|na)\s+(?:listy|listę)?\s*(?:zakupów|zadań|zakupy|zadania)\s*:?\s*(.+)|(.+?)\s+(?:do|na)\s+(?:listy|listę)?\s*(?:zakupów|zadań|zakupy|zadania))[.!]?$/iu);
    if (add) return { list, action: 'add', items: list === 'zakupy' ? split(add[1] ?? add[2]) : [add[1] ?? add[2]] };
    if (/(wyczysc|usun|skasuj).*(list|zakup|zadan)/.test(t)) return { list, action: 'clear' };
    if (/(jak|co|pokaz|przeczytaj|moj)\w*\b.*(liscie|list[ae]|zadania|zakupy|zakupow|do zrobienia|mam kupic)/.test(t)) return { list, action: 'list' };
    const done = text.match(/^(?:odhacz|skreśl|zrobione:?|zrobiłem|zrobiłam|kupiłem|kupiłam)\s+(.+?)(?:\s+z\s+(?:listy|zakupów|zadań).*)?[.!]?$/iu);
    return done && /list|zakupow|zadan/.test(t) ? { list, action: 'done', items: split(done[1]) } : null;
  },
  run({ list, action, items = [] }, ctx) {
    if (action === 'open') { ctx?.openLists?.(); return { say: 'Oto Twoje listy.' }; }
    if (!NAMES[list]) return { say: 'Nie mam takiej listy.' };
    const key = `list-${list}`; let all = store.get(key, []);
    items = items.filter(i => typeof i === 'string' && i.trim()).map(i => i.trim());
    if (action === 'add' && items.length) { all.push(...items); store.set(key, all); return { say: `Dopisałem do listy ${NAMES[list]}: ${items.join(', ')}.`, data: all, gesture: 'nod' }; }
    if (action === 'done') {
      const hit = all.filter(a => items.some(i => norm(a).includes(norm(i)) || norm(i).includes(norm(a))));
      if (!hit.length) return { say: `Nie widzę tego na liście ${NAMES[list]}.`, data: all };
      all = all.filter(a => !hit.includes(a)); store.set(key, all); store.set(`done-${list}`, [...store.get(`done-${list}`, []), ...hit].slice(-50));
      return { say: `Odhaczone: ${hit.join(', ')}. ${all.length ? `Zostało ${all.length}.` : 'Lista jest pusta, brawo!'}`, data: all, gesture: 'happy' };
    }
    if (action === 'clear') { store.remove(key); return { say: `Lista ${NAMES[list]} jest pusta.`, data: [] }; }
    return all.length ? { say: `Na liście ${NAMES[list]} ${plural(all.length, 'jest', 'są', 'jest')} ${all.length} ${plural(all.length, 'pozycja', 'pozycje', 'pozycji')}: ${all.join(', ')}.`, data: all } : { say: `Lista ${NAMES[list]} jest pusta.`, data: [] };
  },
};
