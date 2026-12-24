// Zmiana i odwołanie spotkania w Kalendarzu Google (komputer i PWA). Najpierw pokazuję, co znalazłem, i czekam na potwierdzenie.
// „Przesuń spotkanie z Nowakiem na 15”, „Przełóż jutrzejszą wizytę na piątek o 10”, „Odwołaj spotkanie z Nowakiem”.
import { norm, dayOffset, addDays, localDate } from './util.js';
import { parseTime } from './alarm.js';
import { when } from './reminder.js';
import { parse as parseDate } from './dates.js';
import { calendarWrite } from '../account.js';
import { nameScore } from '../names.js';
import { isNative } from '../native.js';
import { changeEvent, dropEvent, listEvents, restoreEvent } from '../events.js';
const WHAT = 'spotkani\\w*|wizyt\\w*|wydarzen\\w*|konsultacj\\w*|wideorozmow\\w*|narad\\w*|zebrani\\w*|termin\\w*';
const LEAD = new RegExp(`^(?:(?:miko|hej|prosze)[, ]+)*(odwolaj|usun|skasuj|anuluj|przesun|przeloz|przenies|zmien)(?: mi)?(?: (?:termin|godzine|date)(?= (?:${WHAT})))?\\b(.*)$`);
const DAY = /\b(?:z |ze |na |we? )?(?:(jutrzejsz\w+|dzisiejsz\w+)|(pojutrze|jutra|jutro|dzisiaj|dzis)|(poniedzial\w+|wtor\w+|srod\w+|czwart\w+|piat\w+|sobot\w+|niedziel\w+))\b/;
const DAYS = 'jutro|pojutrze|dzis|poniedzial|wtor|srod|czwart|piat|sobot|niedziel', HOURS = 'pierwsz|drug|trzeci|szost|siodm|osm|dziewiat|dziesiat|jedenast|dwunast|trzynast|czternast|pietnast|szesnast|siedemnast|osiemnast|dziewietnast|dwudziest|poludnie';
const offset = (t, now) => /jutrzejsz|\bjutra\b/.test(t) ? 1 : /dzisiejsz/.test(t) ? 0 : dayOffset(t, now);
export function parseChange(raw, now = new Date()) {
  const text = raw.normalize('NFC').replace(/[?!„”"]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, ''), t = norm(text), m = t.match(LEAD); if (!m || t.length !== text.length) return null;
  const adj = new RegExp(`\\b(${WHAT})\\b|\\bkalendarz`), drop = /^(odwolaj|usun|skasuj|anuluj)$/.test(m[1]); if (!adj.test(m[2]) || /\b(przypomn|przypomin|budzik|notat|list)/.test(m[2])) return null;
  let rest = text.slice(text.length - m[2].length).trim(), to = null; // norm() obcina spacje na brzegach, więc tnę tylko teksty bez nich, żeby pozycje się zgadzały
  const cutAt = (a, b) => { rest = `${rest.slice(0, a)} ${rest.slice(b)}`.replace(/\s+/g, ' ').trim(); };
  if (!drop) { // nowy termin stoi na końcu, po „na”: „na jutro na 9”, „na piątek o 10”, „na 15”
    const n = norm(rest), late = n.match(/(?:^| )(?:o|na) (?:(pol godziny|kwadrans|godzine)|(\d+) (min\w*|godz\w*)) (pozniej|wczesniej)$/), cuts = [...n.matchAll(new RegExp(`(?:^| )na (?=(?:godz\\w* )?\\d|${DAYS}|${HOURS})`, 'g'))];
    if (late) { to = { shift: (late[1] ? { 'pol godziny': 30, kwadrans: 15, godzine: 60 }[late[1]] : late[2] * (late[3].startsWith('min') ? 1 : 60)) * (late[4] === 'wczesniej' ? -1 : 1) }; cutAt(late.index, rest.length); }
    else if (cuts.length) {
      let c = cuts.at(-1); const prev = cuts.at(-2); if (prev && new RegExp(`^(${DAYS})\\S*$|^\\d{1,2} [a-z]{3,}$`).test(n.slice(prev.index + prev[0].length, c.index))) c = prev;
      let nt = n.slice(c.index + c[0].length), dated = nt.match(/^\d{1,2} (?:stycz|lut|mar|kwie|maj|czerw|lip|sierp|wrze|pazdz|listop|grud)[a-z]*/), named = !dated && !/^(piata|czwarta)\b/.test(nt) && nt.match(new RegExp(`^(?:${DAYS})\\S*`));
      if (dated) { const d = parseDate(dated[0], now); if (d) to = { day: localDate(d) }; } else if (named) to = { day: localDate(addDays(now, dayOffset(named[0], now))) };
      if (dated || named) nt = nt.slice((dated ?? named)[0].length).trim().replace(/^na /, ''); const clock = nt && parseTime(/^(o|w) /.test(nt) ? nt : `o ${nt}`); if (clock) to = { ...to, time: clock.hour * 60 + clock.minute };
      if (to) cutAt(c.index, rest.length);
    }
  }
  const from = {}, d = norm(rest).match(DAY); if (d) { from.day = localDate(addDays(now, offset(d[0], now))); cutAt(d.index, d.index + d[0].length); }
  const h = norm(rest).match(/(?:^| )(?:o|z) (?:godz\w* )?(\d{1,2}(?:[:.]\d{2})?|[a-z]+(?:ej|iej))(?= |$)/), clock = h && parseTime(`o ${h[1]}`); if (clock) { from.time = clock.hour * 60 + clock.minute; cutAt(h.index, h.index + h[0].length); }
  const kind = norm(rest).match(new RegExp(`\\b(${WHAT})\\b`)), who = rest.split(' ').filter(w => w && !new RegExp(`^(${WHAT}|kalendarz\\w*|z|ze|u|o|w|do|dla|moje|moj|moja|to|ta|te|ten|mi)$`).test(norm(w))).join(' ');
  return { action: drop ? 'drop' : 'move', ...from, ...(who ? { who } : {}), ...(kind && !/^(spotk|wydarz|termin)/.test(kind[1]) ? { kind: kind[1].slice(0, 5) } : {}), ...(to ? { to } : {}) };
}
const at = e => new Date(e.allDay ? `${e.start}T00:00` : e.start);
export const pickEvents = (list, { who, kind, day, time }) => list.filter(e => (!day || localDate(at(e)) === day) && (time === undefined || (!e.allDay && at(e).getHours() * 60 + at(e).getMinutes() === time)) && (!who || nameScore(who, `${e.title} ${e.place ?? ''}`) > 0) && (!kind || norm(e.title).includes(kind) || Boolean(who || day || time !== undefined)));
export function newTime(e, { day, time, shift }) {
  const a = at(e), len = new Date(e.allDay ? `${e.end}T00:00` : e.end) - a, s = shift ? new Date(a.getTime() + shift * 6e4) : day ? new Date(`${day}T00:00`) : addDays(a, 0); if (!shift) s.setHours(0, time ?? (e.allDay ? 0 : a.getHours() * 60 + a.getMinutes()), 0, 0);
  return { start: s, end: new Date(s.getTime() + (e.allDay && time !== undefined ? 36e5 : len)), allDay: e.allDay && time === undefined && !shift };
}
export const whenText = (d, allDay) => allDay ? `${when(d.getTime()).replace(/ o [\d:]+$/, '')}, cały dzień` : when(d.getTime());
export const label = e => `${e.title}, ${whenText(at(e), e.allDay)}`;
const guests = e => e.guests ? ' Goście dostaną o tym wiadomość.' : '', once = e => e.series ? ' Zmienię tylko ten jeden termin.' : '';
export default {
  name: 'zmiana_spotkania', local: true, direct: true, description: 'Przesuwa albo odwołuje spotkanie po potwierdzeniu.', inputSchema: { type: 'object', properties: {} },
  match: raw => parseChange(raw),
  async run(i, ctx) {
    if (isNative) return { say: 'W telefonie umiem dodać spotkanie, ale zmiany i usuwanie zrób w aplikacji kalendarza.' };
    if (!calendarWrite()) return { say: 'Nie mam jeszcze zgody na zmiany w Kalendarzu Google. W ustawieniach, w części „Konto Google”, wybierz „Pozwól zmieniać spotkania”.' };
    const now = new Date(), all = await listEvents(now, addDays(now, 60)), hit = pickEvents(all, i); if (!hit.length) return { say: 'Nie znalazłem takiego spotkania w najbliższych dwóch miesiącach.' };
    if (hit.length > 1 && !(hit[0].series && hit.every(e => e.series === hit[0].series))) return { say: `Które spotkanie? ${hit.length > 6 ? 'Pokazuję najbliższe.' : ''}`.trim(), picks: hit.slice(0, 6).map(e => ({ label: label(e), run: () => ctx.reply(ask(e, i, ctx)) })) };
    return ask(hit[0], i, ctx);
  },
};
function ask(e, i, ctx) {
  if (!e.editable) return { say: `${label(e)}. ${e.foreign ? 'To spotkanie założył ktoś inny, więc zmień je albo odrzuć w Kalendarzu Google.' : `Kalendarz „${e.calendar}” mam tylko do odczytu.`}` };
  const no = { label: 'Zostaw', run: () => ctx.reply({ say: 'Dobrze, nic nie zmieniam.' }) }, go = f => () => f().then(ctx.reply, x => { console.warn(x); ctx.reply({ say: x.message }); });
  if (i.action === 'drop') return { say: `Odwołać: ${label(e)}?${e.guests ? ' Goście dostaną o tym wiadomość.' : ''}${e.series ? ' Usunę tylko ten jeden termin.' : ''}`, picks: [{ label: 'Odwołaj', run: go(() => drop(e)) }, no] };
  if (!i.to) { ctx.openEvent?.({ edit: e }); return { say: 'Wybierz nowy termin i zapisz.' }; }
  const n = newTime(e, i.to); if (n.start.getTime() < Date.now() && !n.allDay) return { say: 'Ten termin już minął. Podaj późniejszy.' };
  return { say: `Przesunąć ${label(e)} na ${whenText(n.start, n.allDay)}?${guests(e)}${once(e)}`, picks: [{ label: 'Przesuń', run: go(() => move(e, n)) }, no] };
}
export async function drop(e) { const copy = await dropEvent(e); return { say: `Odwołane: ${label(e)}.`, gesture: 'nod', undo: async () => { await restoreEvent(e, copy); return `Spotkanie wróciło: ${label(e)}.${e.guests ? ' Gości zaproś ponownie w Kalendarzu Google.' : ''}`; } }; }
export async function move(e, n) { const r = await changeEvent(e, n); return { say: `Gotowe: ${n.title ?? e.title}, ${whenText(n.start, n.allDay)}.${r.clash ? ` Uwaga, masz wtedy też: ${r.clash}.` : ''}`, gesture: 'nod', undo: async () => { await r.undo(); return `Wróciłem do: ${label(e)}.`; } }; }
