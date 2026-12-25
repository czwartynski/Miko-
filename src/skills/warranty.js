// „Kupiłem pralkę, gwarancja 2 lata”, „Gdzie mam paragon za pralkę?”, „Do kiedy mam gwarancję na pralkę?”, „Pokaż gwarancje”.
import { core, localDate, norm } from './util.js';
import { allWar, findWar, line, planWar, putWar, removeWar, sorted, termText } from '../warranty.js';
const NUM = { pół: .5, jeden: 1, rok: 1, dwa: 2, trzy: 3, cztery: 4, pięć: 5, dziesięć: 10 };
const TERM = /(?:(\d+|pół|jeden|dwa|trzy|cztery|pięć|dziesięć)\s*)?(roku?|lata?|miesi\p{L}+)(?!\p{L})/iu;
const months = m => { const n = m[1] ? NUM[m[1].toLowerCase()] ?? Number(m[1]) : 1; return Math.round(/^mies/i.test(m[2]) ? n : n * 12); };
// „nową pralkę” -> „nowa pralka”; imię, zwierzę i podobne w sklepie się nie zdarzają
const nominative = s => s.split(' ').map(w => /ę$/u.test(w) ? w.replace(/ę$/u, 'a') : /ą$/u.test(w) ? w.replace(/ą$/u, 'a') : w).join(' ');
const tidy = s => s.replace(/[,.;:\s]+$/g, '').replace(/^[,\s]+/, '').trim();
export default {
  name: 'gwarancje', direct: true, local: true, description: 'Gwarancje i paragony: action list albo find (name).', inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['list', 'find'] }, name: { type: 'string' } }, required: ['action'], additionalProperties: false },
  match(raw) {
    if (/^\s*(?:(?:miko|proszę)[, ]+)*(?:zanotuj|dopisz|notatka|przypomnij|dodaj do)/iu.test(raw)) return null;
    const text = raw.normalize('NFC').replace(/[?!„”"]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.]+$/, '').replace(/^(?:(?:hej|miko|proszę)[, ]+)+/iu, ''), t = core(text); let m;
    if (/^(otworz |moje |wszystkie |lista |jakie mam )*(gwarancje|gwarancji|paragony|paragonow|gwarancje i paragony)$/.test(t)) return { action: 'list' };
    if (/^(dodaj|zapisz|nowa|nowy) (nowa |nowy )?(gwarancje|gwarancja|paragon)$/.test(t)) return { action: 'new' };
    if (m = t.match(/^(?:(?:gdzie|znajdz|otworz|czy)(?: ja)?(?: mam| jest| masz)?(?: moj)?|moj)? ?(?:paragon|dowod zakupu|rachunek)(?: za| od| na| do| z zakupu)? (.+)$/)) if (findWar(m[1]).length || /paragon|dowod zakupu/.test(t) && /^(gdzie|znajdz|otworz|czy)/.test(t)) return { action: 'photo', name: m[1] };
    if (m = t.match(/^(?:(?:do )?kiedy|jak dlugo|ile|czy)(?: \w+){0,3}? gwarancj\w* (?:na |od |do )?(.+)$/) ?? t.match(/^(?:(?:do )?kiedy )?(.+?) (?:ma|jest na) gwarancj\w*$/)) return findWar(m[1]).length ? { action: 'find', name: m[1] } : null;
    if (/^(usun|kiedy|ile|jak|czy|przypom|zanotuj|notatka|dopisz|dodaj do)|\b(konczy|konczyla|wygasa|skonczy|uplywa|list\w*|zadan)\b/.test(t) || !/gwarancj/.test(t)) return null;
    // zapis: musi być długość gwarancji
    const term = text.match(new RegExp(`gwarancj\\p{L}*[^\\d]*?${TERM.source}|${TERM.source}\\s+gwarancji`, 'iu')); if (!term) return null; const k = term[2] ? months([0, term[1], term[2]]) : months([0, term[3], term[4]]); if (!(k > 0)) return null;
    const bought = text.match(/^(?:dzisiaj |dziś )?(?:kupił[ae]m|kupiliśmy|mam)\s+(?:dzisiaj |dziś |now[ąey] )?(.+?)(?:,|\s+(?:z|na|i|ma|mam|jest|a)\s|\s+(?:\S+\s+){0,2}gwarancj)/iu)?.[1], name = tidy((bought && !new RegExp(`^${TERM.source}$`, 'iu').test(bought) ? bought : null) ?? text.match(/gwarancji\s+na\s+(.+)$/iu)?.[1] ?? text.match(/gwarancj\p{L}*\s+na\s+(.+?)(?:\s+(?:na|to|przez|trwa|jest|do)\s|,|:|\s+\d|\s+(?:rok|pół|dwa|trzy|cztery|pięć)(?=\s|$))/iu)?.[1] ?? text.match(/gwarancj\p{L}*\s*:\s*([^,:]+)/iu)?.[1] ?? '');
    return name.length > 1 ? { action: 'add', name: nominative(name), months: k } : { action: 'new' };
  },
  async run(i, ctx) {
    if (i.action === 'new') { ctx.openWarranty?.(); return { say: 'Wpisz, co kupiłeś, i dodaj zdjęcie paragonu.' }; }
    if (i.action === 'add') {
      const w = putWar({ name: i.name, bought: localDate(new Date()), months: i.months }); let more = ' Przypomnę miesiąc i tydzień przed końcem.'; try { await planWar(); } catch (e) { console.warn(e); more = ` ${e.message}`; }
      return { say: `Zapisałem: ${w.name}, gwarancja ${termText(w.months)} od dziś.${more}`, gesture: 'nod', undo: async () => { await removeWar(w.id); return 'Cofnięte.'; }, picks: ctx.openWarranty ? [{ label: 'Dodaj zdjęcie paragonu', run: () => ctx.openWarranty({ edit: allWar().find(x => x.id === w.id) }) }] : [] };
    }
    if (i.action === 'list') { const l = sorted(); ctx.openWarranty?.(); return { say: l.length ? `Najbliżej: ${line(l[0])}.` : 'Nie masz jeszcze zapisanych gwarancji. Powiedz na przykład „Kupiłem pralkę, gwarancja 2 lata”.', data: l.slice(0, 20).map(line) }; }
    const hit = findWar(i.name); if (!hit.length) return { say: `Nie mam takiego paragonu: ${i.name}.`, picks: ctx.openWarranty ? [{ label: 'Dodaj paragon', run: () => ctx.openWarranty() }] : [] };
    if (i.action === 'find') return { say: `${hit.slice(0, 3).map(line).join('. ')}.`, data: hit.slice(0, 5).map(line), picks: hit[0].photo && ctx.openWarranty ? [{ label: 'Pokaż paragon', run: () => ctx.openWarranty({ view: hit[0] }) }] : [] };
    const w = hit.find(x => x.photo) ?? hit[0]; if (!w.photo) return { say: `${line(w)}. Nie ma tu zdjęcia paragonu.`, picks: ctx.openWarranty ? [{ label: 'Dodaj zdjęcie', run: () => ctx.openWarranty({ edit: w }) }] : [] };
    ctx.openWarranty?.({ view: w }); return { say: `Mam. ${line(w)}.` };
  },
};
