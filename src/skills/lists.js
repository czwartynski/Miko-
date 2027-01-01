import { core, norm, plural } from './util.js';
import { store } from '../settings.js';
import { isNative } from '../native.js';
import { canShare, listText, offerList, parseList, pasted, sendToPerson, shareText } from '../share-list.js';
import { smsPicks, smsTo } from './phone.js';
const NAMES = { zadania: 'zadań', zakupy: 'zakupów' };
const split = s => s.split(/\s*,\s*|\s+(?:i|oraz)\s+/).map(x => x.trim()).filter(Boolean);
export default {
  name: 'listy', direct: true,
  description: 'Listy zapisane w telefonie: „zadania” (rzeczy do zrobienia) i „zakupy”. Dodaje, odczytuje, odhacza i czyści pozycje.',
  inputSchema: { type: 'object', properties: { list: { type: 'string', enum: ['zadania', 'zakupy'] }, action: { type: 'string', enum: ['add', 'list', 'done', 'clear'] }, items: { type: 'array', items: { type: 'string' }, description: 'pozycje do dodania lub odhaczenia' } }, required: ['list', 'action'], additionalProperties: false },
  match(text) {
    if (/^(prosze )?((otworz|pokaz)( mi)? )?(moje |swoje )?listy[.]?$/.test(norm(text))) return { action: 'open' };
    const raw = text.normalize('NFC').trim().replace(/[.!?]+$/, ''), sms = raw.match(/^(?:(?:miko|proszę)[, ]+)*(?:wyślij|prześlij|podeślij|udostępnij)(?:\s+(?!list|zakup|moj)(\p{L}+))?\s+(?:moją\s+)?(?:list[ęe](?:\s+zakupów)?|zakupy)(?:\s+(?:przez\s+)?sms(?:-?em)?)?(?:\s+(?:do|dla)\s+(.+?))?(?:\s+sms(?:-?em)?)?$/iu);
    if (/^(?:(?:miko|proszę)[, ]+)*(?:wklej|zaimportuj|importuj|wczytaj)(?: mi)? (?:list[ęe](?: zakupów)?|zakupy)(?: ze schowka)?$/iu.test(raw)) return { list: 'zakupy', action: 'paste' };
    const got = /\n|:/.test(text) && !/^\s*(?:dodaj|dopisz|zapisz|wpisz|miko)/iu.test(text) ? parseList(text) : null; if (got) return { list: 'zakupy', action: 'offer', items: got };
    if (sms) { const who = sms[2] ?? (sms[1] && !/^(mi|proszę)$/i.test(sms[1]) ? sms[1] : null); return { list: 'zakupy', action: 'send', ...(who ? { who } : {}) }; }
    const q = core(text), low = text.trim().replace(/[.!]$/, ''), has = (k, i) => store.get(`list-${k}`, []).some(a => norm(a).includes(norm(i)));
    if (/^(lista( zakupow)?|co (jest |mam )?(jeszcze )?(na )?liscie( zakupow)?|zakupy|co (trzeba |musze )(jeszcze )?kupic)$/.test(q)) return { list: 'zakupy', action: 'list' };
    // „Kup mleko”, „muszę kupić masło i jajka”; dłuższe zdania i pytania zostawiam innym
    const buy = low.match(/^(?:miko[, ]+)?(?:kup(?: mi)?|(?:trzeba|muszę|musimy|mam|pamiętaj,? żeby) (?:jeszcze )?kupić)\s+(.+)$/iu);
    if (buy && buy[1].split(' ').length <= 8 && !/\b(czy|jaki|jaka|jakie|gdzie|ile|ale|bo|przypomnij|jutro|o \d+)\b/.test(norm(buy[1]))) return { list: 'zakupy', action: 'add', items: split(buy[1]) };
    const put = low.match(/^(?:dopisz|dodaj|wpisz|zapisz)\s+(?:mi\s+)?(?:(?:na|do) (?:liście|listy|listę) (?:zakupów )?(.+)|(.+?) (?:na|do) (?:listy|listę|liście))$/iu);
    if (put && !/\b(zada[nń]|zadania)\b/i.test(low) && !/\b(do|na) list\w* (gosci|zyczen|prezentow|obecnosci|kontaktow|plac|ksiazek|filmow)\b/.test(norm(low))) return { list: 'zakupy', action: 'add', items: split(put[1] ?? put[2]) };
    const todo = low.match(/^(?:(?:dodaj|dopisz|zapisz|nowe) zadanie|mam do zrobienia)\s*:?\s+(.+)$/iu); if (todo) return { list: 'zadania', action: 'add', items: [todo[1]] };
    const off = low.match(/^(?:odhacz|skreśl|usuń|skasuj|wykreśl|kupiłem|kupiłam|zrobiłem|zrobiłam)\s+(.+?)(?:\s+z\s+(?:listy|zakupów|zadań).*)?$/iu);
    if (off) { const items = split(off[1]), k = ['zakupy', 'zadania'].find(n => items.some(i => has(n, i))); if (k) return { list: k, action: 'done', items }; if (/ z (listy|zakupow|zadan)/.test(norm(low)) || /^(skresl|wykresl) /.test(norm(low))) return { list: /zadan/.test(norm(low)) ? 'zadania' : 'zakupy', action: 'done', items }; }
    const t = norm(text), list = /zakup|kupic/.test(t) ? 'zakupy' : /zada(n|c)/.test(t) || /do zrobienia/.test(t) ? 'zadania' : null;
    if (!list) return null;
    const add = text.match(/^(?:proszę\s+)?(?:dodaj|dopisz|wpisz)\s+(?:mi\s+)?(?:(?:do|na)\s+(?:listy|listę)?\s*(?:zakupów|zadań|zakupy|zadania)\s*:?\s*(.+)|(.+?)\s+(?:do|na)\s+(?:listy|listę)?\s*(?:zakupów|zadań|zakupy|zadania))[.!]?$/iu);
    if (add) return { list, action: 'add', items: list === 'zakupy' ? split(add[1] ?? add[2]) : [add[1] ?? add[2]] };
    if (/(wyczysc|usun|skasuj).*(list|zakup|zadan)/.test(t)) return { list, action: 'clear' };
    if (/(jak|co|pokaz|przeczytaj|moj)\w*\b.*(liscie|list[ae]|zadania|zakupy|zakupow|do zrobienia|mam kupic)/.test(t)) return { list, action: 'list' };
    const done = text.match(/^(?:odhacz|skreśl|zrobione:?|zrobiłem|zrobiłam|kupiłem|kupiłam)\s+(.+?)(?:\s+z\s+(?:listy|zakupów|zadań).*)?[.!]?$/iu);
    return done && /list|zakupow|zadan/.test(t) ? { list, action: 'done', items: split(done[1]) } : null;
  },
  async run({ list, action, items = [], who }, ctx) {
    if (action === 'open') { ctx?.openLists?.(); return { say: 'Oto Twoje listy.' }; }
    if (!NAMES[list]) return { say: 'Nie mam takiej listy.' };
    const key = `list-${list}`; let all = store.get(key, []);
    if (action === 'offer') return offerList(items, ctx);
    if (action === 'paste') { try { const got = parseList(await pasted(), true); return got ? offerList(got, ctx) : { say: 'W schowku nie ma listy zakupów.' }; } catch (e) { return { say: e.message }; } }
    if (action === 'send') {
      if (!all.length) return { say: 'Lista zakupów jest pusta, nie ma czego wysłać.' };
      let to; try { to = await smsTo(who); } catch (e) { return { say: e.message }; }
      return { say: `Lista gotowa: ${all.length} ${plural(all.length, 'pozycja', 'pozycje', 'pozycji')}. Wybierz, jak ją wysłać.`, lines: [all.join(', ')], picks: [...(isNative && !to ? [{ label: 'Wybierz osobę', run: () => sendToPerson(listText(all)).catch(e => ctx.reply({ say: e.message })) }] : []), ...(canShare ? [{ label: isNative ? 'Inna aplikacja' : 'Udostępnij', run: () => shareText(listText(all)).catch(e => ctx.reply({ say: e.message })) }] : []), ...smsPicks(listText(all), to, ctx).slice(isNative && !to ? 1 : 0)] };
    }
    items = items.filter(i => typeof i === 'string' && i.trim()).map(i => i.trim());
    const back = (put, drop = []) => () => { const now = store.get(key, []); for (const x of drop) { const i = now.lastIndexOf(x); if (i >= 0) now.splice(i, 1); } store.set(key, [...now, ...put]); return 'Cofnięte.'; };
    if (action === 'add' && items.length) { all.push(...items); store.set(key, all); return { say: `Dopisałem do listy ${NAMES[list]}: ${items.join(', ')}.`, data: all, gesture: 'nod', undo: back([], items) }; }
    if (action === 'done') {
      const hit = all.filter(a => items.some(i => norm(a).includes(norm(i)) || norm(i).includes(norm(a))));
      if (!hit.length) return { say: `Nie widzę tego na liście ${NAMES[list]}.`, data: all };
      all = all.filter(a => !hit.includes(a)); store.set(key, all); store.set(`done-${list}`, [...store.get(`done-${list}`, []), ...hit].slice(-50));
      return { say: `Odhaczone: ${hit.join(', ')}. ${all.length ? `Zostało ${all.length}.` : 'Lista jest pusta, brawo!'}`, data: all, gesture: 'happy', undo: back(hit) };
    }
    if (action === 'clear') { const was = all; store.remove(key); return { say: `Lista ${NAMES[list]} jest pusta.`, data: [], ...(was.length ? { undo: back(was) } : {}) }; }
    return all.length ? { say: `Na liście ${NAMES[list]} ${plural(all.length, 'jest', 'są', 'jest')} ${all.length} ${plural(all.length, 'pozycja', 'pozycje', 'pozycji')}: ${all.join(', ')}.`, data: all } : { say: `Lista ${NAMES[list]} jest pusta.`, data: [] };
  },
};
