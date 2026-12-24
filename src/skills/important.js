// „Ubezpieczenie auta kończy się 15 maja”, „Anna ma urodziny 12 marca”, „Pokaż ważne daty”, „Napisz życzenia urodzinowe”.
import { core, norm } from './util.js';
import { parse } from './dates.js';
import { ageAt, allDates, inDays, nextOf, planDates, putDate, removeDate, sortedDates, wish } from '../important.js';
import { bestNames } from '../names.js';
import { aiAvailable, askOnce, explainError } from '../brain.js';
const THING = /ubezpiecz|\bpolis|\boc\b|\bac\b|przeglad|gwarancj|paszport|dowod|umow|abonament|prawo jazdy|legitymacj|certyfikat|licencj|domen|karta plat|rocznic/;
const DATE = /\s*(?:(?:do|dnia|na|w dniu|od)\s+)?(\d{1,2}[. ]+(?:\d{1,2}|\p{L}{3,})(?:[. ]+\d{4})?)(?:\s*(?:r\.?|roku))?$/iu;
const long = d => new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
const about = q => { const hit = bestNames(q, allDates(), d => d.title.replace(/^Urodziny:? /, '')), k = norm(q); return hit.length || k.length > 4 ? hit : allDates().filter(d => norm(d.title).split(/[^a-z]+/).some(w => w.length === k.length && w.slice(0, -1) === k.slice(0, -1))); }; // Ali, Ola: krótkie imiona
const KINDS = [[/imienin/, 'nameday'], [/bozego narodzenia|bozonarodz|\bswiat|swiateczn/, 'xmas'], [/wielkan/, 'easter'], [/nowy rok|noworocz|nowego roku/, 'newyear']];
export default {
  name: 'wazne_daty', local: true, direct: true,
  description: 'Ważne daty z przypomnieniem przed terminem (ubezpieczenie, przegląd, gwarancja, paszport) i urodziny. action list podaje najbliższe, add zapisuje: title, date w formacie RRRR-MM-DD, kind birthday, yearly albo once.',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['list', 'add'] }, title: { type: 'string' }, date: { type: 'string' }, kind: { type: 'string', enum: ['birthday', 'yearly', 'once'] }, only: { type: 'string', enum: ['birthday'] } }, required: ['action'], additionalProperties: false },
  match(raw, now = new Date()) {
    const text = raw.normalize('NFC').replace(/[?!„”"]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, ''), t = core(text);
    if (/^(napisz|uloz|przygotuj|podaj|wymysl|zloz)( mi)? (ladne |krotkie )?((urodzinow|imieninow|swiateczn|noworoczn|wielkanocn|bozonarodzeniow)\w* )?zyczenia\b/.test(t)) return { action: 'wish', kind: KINDS.find(([re]) => re.test(t))?.[1] ?? 'birthday', ask: text };
    if (/^(pokaz |otworz |moje )*(wazne daty|wazne terminy)$/.test(t)) return { action: 'open' };
    if (/^(pokaz |moje |najblizsze |jakie sa )*urodziny( znajomych| bliskich)?$|^kto (ma|obchodzi) (teraz |dzis |dzisiaj |jutro |wkrotce |niedlugo )?(najblizsze )?urodziny( dzis| dzisiaj| jutro| wkrotce| niedlugo| w tym miesiacu)?$/.test(t)) return { action: 'list', only: 'birthday' };
    const q = t.match(/^kiedy (?:(?:sa|ma|wypadaja|obchodzi) )*(?:urodziny (?:(?:ma|obchodzi) )?(.+)|(.+?) (?:ma|obchodzi) urodziny)$/) ?? t.match(/^(?:do )?kiedy (?:mi )?(?:konczy sie|wygasa|jest wazn[aye]|mam|mija|jest)?\s*(.+)$/);
    if (q) { const who = (q[1] ?? q[2]).trim(); return about(who).length || (/urodzin/.test(t) && !/^moje$/.test(who)) ? { action: 'when', title: who } : null; }
    if (/^(przypom|ile|jak|co|czy|kto|kiedy|gdzie|dodaj spotkanie|dodaj wydarzenie|umow)\b|^przypom/.test(t)) return null;
    const m = text.match(DATE); if (!m) return null;
    const lead = /^(?:(?:miko|proszę)[, ]+)*(?:zapamiętaj|zapisz|dodaj|pamiętaj|zanotuj)[, ]*(?:mi\s+)?(?:że\s+)?(?:(?:do\s+)?ważn\p{L}* (?:dat\p{L}*|termin\p{L}*))?[: ]*/iu, marked = /wazn\w* (dat|termin)/.test(t);
    const birth = /urodzin/.test(t), date = parse(norm(m[1]), now); if (!date || !(birth || marked || (THING.test(t) && /^(zapam|zapisz|dodaj|pamiet|zanot)|konczy|wygasa|wazn|mija|\bmam\b|\bjest\b|\bdo \d|wypada|przeglad|rocznic/.test(t)))) return null;
    const exact = /\d{4}$/.test(m[1]); let title = text.slice(0, m.index).replace(lead, '').replace(/^(?:mam|mamy)\s+(?!urodziny)/i, '').replace(/\s+(?:mi\s+)?(?:kończy (?:mi )?się|kończą się|wygasa|mija|wypada|upływa|jest|są|mam|mamy)?(?:\s*ważn\p{L}*)?(?:\s+(?:do|dnia))?$/iu, '').trim(), kind = 'once';
    if (birth) { kind = 'birthday'; const own = /^(mam|moje|ja)\b/i.test(title), who = title.replace(/\s*(?:ma|obchodzi|są|mam)?\s*urodziny\s*(?:ma|obchodzi|są|mam)?\s*/iu, ' ').trim().replace(/^(są|mam|moje)$/i, ''); title = own || !who ? 'Moje urodziny' : /urodziny\s+\p{L}/iu.test(title) ? `Urodziny ${who}` : `Urodziny: ${who}`; }
    else if (/rocznic/.test(t)) kind = 'yearly';
    if (!title) return null; title = title[0].toUpperCase() + title.slice(1);
    return { action: 'add', title, kind, date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, ...(exact ? {} : { guess: true }) };
  },
  async run(i, ctx) {
    if (i.action === 'open') { ctx.openDates?.(); return { say: 'Oto Twoje ważne daty.' }; }
    if (i.action === 'wish') {
      let n = Math.floor(Math.random() * 4); const show = text => ({ say: text, picks: [{ label: 'Kopiuj', run: () => navigator.clipboard.writeText(text).then(() => ctx.reply({ say: 'Skopiowane.' }), () => ctx.reply({ say: 'Nie udało się skopiować.' })) }, { label: 'Inne', run: () => ctx.reply(show(wish(i.kind, ++n))) }, ...(aiAvailable() ? [{ label: 'Napisz z AI', run: () => askOnce({ system: 'Napisz po polsku krótkie, ciepłe i naturalne życzenia: najwyżej trzy zdania, bez rymów, gwiazdek i podpisu. Nie zmyślaj faktów o osobie.', text: i.ask }).then(x => ctx.reply(show(x)), e => { console.warn(e); ctx.reply({ say: explainError(e) }); }) }] : [])] }); return show(wish(i.kind, n));
    }
    if (i.action === 'add') {
      const [y, m, d] = String(i.date).split('-').map(Number), kind = i.kind ?? 'once', x = putDate({ title: i.title, kind, month: m, day: d, year: kind === 'once' || !i.guess ? y : null }), at = nextOf(x); let more = '';
      try { await planDates(); more = kind === 'birthday' ? ' Przypomnę o 9:00 tego dnia.' : daysLeft(x) > 1 ? ' Przypomnę przed terminem.' : ''; } catch (e) { console.warn(e); more = ` ${e.message}`; }
      return { say: `Zapisałem: ${x.title}, ${kind === 'once' ? long(at) : new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long' }).format(at)}.${more}`, gesture: 'nod', undo: async () => { await removeDate(x.id); return 'Data usunięta.'; } };
    }
    if (i.action === 'when') { const hit = about(i.title); return { say: hit.length ? hit.slice(0, 3).map(line).join('. ') + '.' : `Nie mam zapisanej daty: ${i.title}. Powiedz na przykład „Anna ma urodziny 12 marca”.` }; }
    const list = sortedDates().filter(d => d.in >= 0 && (!i.only || d.kind === i.only)); if (!list.length) return { say: i.only ? 'Nie mam zapisanych urodzin. Powiedz na przykład „Anna ma urodziny 12 marca”.' : 'Nie masz zapisanych ważnych dat.' };
    return { say: `Najbliżej: ${line(list[0])}.`, lines: list.slice(1, 9).map(line), data: list.slice(0, 20).map(line), ...(i.only && list[0].in < 2 ? { picks: [{ label: 'Napisz życzenia', run: () => ctx.ask('Napisz życzenia urodzinowe') }] } : {}) };
  },
};
const daysLeft = d => sortedDates().find(x => x.id === d.id)?.in ?? 0;
export const line = d => { const n = d.in ?? sortedDates().find(x => x.id === d.id)?.in, age = ageAt(d); return `${d.title}, ${new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long', ...(d.kind === 'once' ? { year: 'numeric' } : {}) }).format(nextOf(d))}, ${inDays(n)}${age > 0 ? `, lat: ${age}` : ''}`; };
