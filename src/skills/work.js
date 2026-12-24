// „Włącz licznik czasu pracy”, „Zaczynam pracę u Kowalskiego”, „Stop licznik”, „Ile dziś pracowałem?”.
import { core } from './util.js';
import { bestNames } from '../names.js';
import { findClients } from '../clients.js';
import { range, when } from './expense.js';
import { money } from '../expenses.js';
import { allWork, byWhat, earned, human, parseRate, pay, rates, removeWork, row, running, setRate, startWork, stopWork, sum, tooLong, total } from '../work.js';
const THING = '(?:licznik(?: czasu)?(?: pracy)?|czas(?: pracy)?|liczenie(?: czasu)?(?: pracy)?|prac[eya]|robot[eya])';
export default {
  name: 'czas_pracy', local: true, direct: true,
  description: 'Licznik czasu pracy: start (opcjonalnie what: dla kogo lub co), stop albo sum, czyli przepracowany czas (period: day, yesterday, week, month, last, year; opcjonalnie what).',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['start', 'stop', 'sum'] }, what: { type: 'string' }, period: { type: 'string', enum: ['day', 'yesterday', 'week', 'month', 'last', 'year'] } }, required: ['action'], additionalProperties: false },
  match(text) {
    const t = core(text), raw = text.normalize('NFC').trim().replace(/[.!?]+$/, '');
    if (/^(?:otworz )?(?:moj )?(?:licznik(?: czasu)?(?: pracy)?|czas pracy|godziny pracy)$/.test(t)) return { action: 'open' };
    const rate = raw.match(/^(?:(?:miko|proszę|ustaw|zapisz|zapamiętaj)[, ]+)*(?:moja |moją )?stawk[aę](?: godzinow[aą])?(?: (?:dla|u) (.+?))?(?: to| wynosi| na|:)? (\d[\d ]*(?:[.,]\d{1,2})?)\s*(?:zł\p{L}*)?(?: (?:za|na) godzinę)?(?: (?:dla|u) (.+))?$/iu);
    if (rate) return { action: 'rate', rate: rate[2].trim(), ...(rate[1] ?? rate[3] ? { what: rate[1] ?? rate[3] } : {}) };
    const doc = raw.match(/^(?:(?:miko|proszę)[, ]+)*(?:zrób|przygotuj|pokaż|otwórz)(?: mi)? (?:zestawienie|rozliczenie) (?:godzin|czasu|pracy|czasu pracy)(?: (?:dla|u) (.+))?$/iu); if (doc) return { action: 'open', ...(doc[1] ? { what: doc[1] } : {}) };
    if (new RegExp(`^(?:start|wlacz|uruchom|zacznij|rozpocznij|zaczynam|rozpoczynam|odpal) ${THING}(?: (?:u|dla|na|przy) .+)?$`).test(t)) { const what = raw.match(/\s(?:u|dla|na|przy)\s+(.+)$/iu)?.[1]; return { action: 'start', ...(what ? { what } : {}) }; }
    if (new RegExp(`^(?:stop|wylacz|zatrzymaj|zakoncz|skoncz|koncze|skonczyl[ae]m|koniec) ${THING}$`).test(t)) return { action: 'stop' };
    if (/^(?:ile|jak dlugo) (?:(?:godzin|czasu|juz|dzis|dzisiaj|wczoraj) )*(?:(?:prze)?pracowal[ae]m|zarobil[ae]m)\b/.test(t)) { const what = t.match(/ (?:u|dla|na|przy) (.+?)(?= (?:w (?:tym|zeszlym|ubieglym|poprzednim|ostatnim)|dzis|dzisiaj|wczoraj)|$)/)?.[1]; return { action: 'sum', period: when(t), ...(what ? { what } : {}) }; }
    return null;
  },
  run({ action, what = '', period = 'month', rate }, ctx) {
    const known = q => bestNames(q, [...new Set(allWork().map(e => e.what))].filter(Boolean).map(name => ({ name }))).map(x => x.name), named = q => q && (findClients(q)[0]?.name ?? known(q)[0] ?? q);
    if (action === 'rate') { const n = parseRate(rate), who = named(what); if (!n) return { say: 'Podaj stawkę większą od zera.' }; setRate(n, who); const other = who ? [] : Object.entries(rates()).filter(([k, v]) => k && v !== n).map(([k, v]) => `${k}: ${v ? money(v) : 'bez stawki'}`); return { say: `Zapisałem stawkę${who ? ` (${who})` : ''}: ${money(n)} za godzinę. Doliczę ją od następnego startu.`, lines: other.length ? [`Osobne stawki zostają: ${other.join(', ')}`] : [] }; }
    if (action === 'open') { ctx.openWork?.(what ? known(what)[0] ?? '' : ''); return { say: running() ? 'Licznik działa.' : 'Oto licznik czasu pracy.' }; }
    if (action === 'start') {
      const now = running(); if (now) return { say: `Licznik już działa: ${human(Date.now() - now.from)}${now.what ? `, ${now.what}` : ''}.`, picks: [{ label: 'Stop', ask: false, run: () => ctx.ask('Zatrzymaj licznik') }] };
      const w = startWork(named(what)); return { say: `Start! Liczę czas pracy${w.what ? `: ${w.what}` : ''}${w.rate ? `, ${money(w.rate)} za godzinę` : ''}.`, picks: [{ label: 'Stop', run: () => ctx.ask('Zatrzymaj licznik') }], gesture: 'nod' };
    }
    if (action === 'stop') {
      if (!running()) return { say: 'Licznik czasu pracy nie działa.', picks: [{ label: 'Start', run: () => ctx.ask('Włącz licznik czasu pracy') }] };
      const e = stopWork(); if (!e) return { say: 'Nie minęła minuta, więc nic nie zapisałem.' }; const [a, b] = range('day');
      return { say: `Stop. ${total(e.to - e.from, pay(e))}${e.what ? `, ${e.what}` : ''}. Dziś razem ${human(sum(allWork().filter(x => x.from >= a && x.from < b)))}.${tooLong(e) ? ' To bardzo długo, możesz to poprawić w oknie Czas pracy.' : ''}`, data: e, picks: tooLong(e) ? [{ label: 'Popraw', run: () => ctx.openWork?.() }] : [], undo: async () => { removeWork(e.id); return 'Wpis usunięty.'; } };
    }
    const [a, b, label] = range(period) ?? range('month'), names = what ? known(what) : null;
    const now = running(), all = [...allWork(), ...(now ? [{ ...now, to: Date.now() }] : [])].filter(e => e.from >= a && e.from < b && (!names || names.includes(e.what))).sort((x, y) => y.from - x.from);
    if (!all.length) return { say: `Nie mam zapisanego czasu pracy ${label}${what ? ` dla: ${what}` : ''}.`, picks: [{ label: 'Start', run: () => ctx.ask('Włącz licznik czasu pracy') }] };
    return { say: `Czas pracy ${label}${what ? `, ${names.join(', ')}` : ''}: ${total(sum(all), earned(all))}.${now ? ' Licznik nadal działa.' : ''}`, lines: [...(what ? [] : byWhat(all).filter(() => byWhat(all).length > 1).map(([k, n, c]) => `${k}: ${total(n, c)}`)), ...all.slice(0, 20).map(row)], data: { razem: total(sum(all), earned(all)), wpisy: all.slice(0, 40).map(row) } };
  },
};
