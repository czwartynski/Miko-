import { norm, localDate } from './util.js';
import { describeRepeat, parseReminder, parseRepeat, when } from './reminder.js';
import { nextAt } from '../reminders.js';
import { parseTime } from './alarm.js';
import { addEvent } from '../events.js';
const KIND = 'spotkani\\w*|wizyt\\w*|wydarzeni\\w*|konsultacj\\w*|wideorozmow\\w*|narad\\w*|zebrani\\w*|termin';
const LEAD = new RegExp(`^(?:(?:miko|hej|prosze)[, ]+)*(dodaj|wpisz|wstaw|utworz|zaplanuj|umow|zapisz|zrob)(?: mi| mnie| nam)?(?: (?:nowe|nowa|nowy))?(?: (?:do|w) (?:moj\\w* )?kalendarz\\w*(?: google)?)?[,:]?(?: (${KIND}))?(?= |$|[,:])`);
const NAMES = [['spotk', 'Spotkanie'], ['wizyt', 'Wizyta'], ['konsult', 'Konsultacja'], ['wideo', 'Wideorozmowa'], ['narad', 'Narada'], ['zebr', 'Zebranie'], ['termin', 'Termin']];
const WORDS = { jedna: 1, dwie: 2, trzy: 3, cztery: 4, piec: 5, szesc: 6 };
const LASTS = /\b(?:na|przez) (?:(pol godziny|kwadrans|poltorej godziny|godzine)|(\d+|jedna|dwie|trzy|cztery|piec|szesc) (min\w*|godz\w*))\b/;
const SPAN = /\bod (?:godz\w* )?(\d{1,2}(?:[:.]\d{2})?) do (\d{1,2}(?:[:.]\d{2})?)\b/;
const ALLDAY = /\b(?:na )?(?:caly dzien|calodniow\w+)\b/;
const minutes = m => m[1] ? { 'pol godziny': 30, kwadrans: 15, 'poltorej godziny': 90, godzine: 60 }[m[1]] : (WORDS[m[2]] ?? Number(m[2])) * (m[3].startsWith('min') ? 1 : 60);

const local = d => `${localDate(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
// "Dodaj spotkanie z klientem jutro od 10 do 12" -> { title, start, end } (czas lokalny jako tekst) albo { open: true, … } gdy czegoś brakuje
export function parseEvent(raw, now = new Date()) {
  let text = raw.normalize('NFC').replace(/[?!„”"]/g, ' ').replace(/\s+/g, ' ').trim(), t = norm(text);
  if (t.length !== text.length) return null;
  const lead = t.match(LEAD), calendar = /kalendarz/.test(t);
  if (!lead || (!lead[2] && !calendar && lead[1] !== 'umow') || (/^(zapisz|zrob)$/.test(lead[1]) && !calendar) || (/\b(list\w*|zadan\w*|notat\w*)\b/.test(t) && !calendar)) return null;
  const cut = (m, put = '') => { text = `${text.slice(0, m.index)}${put}${text.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim(); t = norm(text); };
  cut(lead); const where = t.match(/\b(?:do|w) (?:moj\w* )?kalendarz\w*(?: google)?\b/); if (where) cut(where);
  let length = 60, end = null, allDay = false, m;
  if ((m = t.match(SPAN))) { end = parseTime(`o ${m[2]}`); cut(m, `o ${m[1]}`); } else if ((m = t.match(LASTS))) { length = minutes(m); cut(m); }
  if ((m = t.match(ALLDAY))) { allDay = true; cut(m, 'o 23:59'); }
  const yearly = t.match(/\b(?:co rok|co roku|corocznie)\b/); if (yearly) cut(yearly);
  const again = parseRepeat(`Przypomnij mi ${text}`, now);
  if (again && !again.repeat) return { open: true, ...(again.action === 'unsupported' ? { unsupported: true } : {}) };
  const r = again ? { at: local(new Date(nextAt(again.repeat, now.getTime()))), text: again.text, vague: again.vague } : parseReminder(`Przypomnij mi ${text}`, now); if (!r) return { open: true };
  const { days, monthday } = again?.repeat ?? {}, more = again ? { repeat: { ...(days ? { days } : {}), ...(monthday ? { monthday } : {}) } } : yearly ? { repeat: { yearly: true } } : {};
  const label = (r.at ? r.text : r.text ?? text).trim(), kind = NAMES.find(([k]) => lead[2]?.startsWith(k))?.[1] ?? (/^z\w* /.test(norm(label)) ? 'Spotkanie' : '');
  const title = (kind ? `${kind} ${label}` : label && label[0].toUpperCase() + label.slice(1)).trim();
  if (!r.at) return { open: true, title, ...(r.action === 'past' ? { past: true } : {}) };
  const day = r.at.slice(0, 10);
  if (allDay) return title ? { title, start: day, allDay, ...more } : { open: true, start: day, ...more };
  if (r.vague || !title) return { open: true, title, start: r.vague ? day : r.at, length, ...more };
  const start = new Date(r.at), stop = new Date(start.getTime() + length * 6e4);
  if (end) { stop.setTime(start.getTime()); stop.setHours(end.hour, end.minute, 0, 0); if (stop <= start) return { open: true, title, start: r.at, ...more }; }
  return { title, start: r.at, end: local(stop), ...more };
}
export function toEvent({ title, start, end, allDay, place, repeat, quiet }) {
  const whole = allDay || /^\d{4}-\d\d-\d\d$/.test(start ?? ''), from = new Date(whole ? `${String(start).slice(0, 10)}T00:00` : start);
  return { title: title?.trim(), start: from, end: end && !whole ? new Date(end) : new Date(from.getTime() + 36e5), allDay: whole, place: place?.trim(), ...(repeat ? { repeat } : {}), ...(quiet ? { quiet } : {}) };
}
// Pierwszy termin musi pasować do reguły, inaczej kalendarze dokładają zbędny wpis.
function align(e) {
  const r = e.repeat; if (!r || r.yearly || (!r.days?.length && !r.monthday)) return e;
  const d = new Date(e.start), length = e.end - e.start;
  for (let i = 0; i < 400 && (r.monthday ? d.getDate() !== r.monthday : !r.days.includes(d.getDay())); i++) d.setDate(d.getDate() + 1);
  return { ...e, start: d, end: new Date(d.getTime() + length) };
}
const often = e => { const r = e.repeat, day = new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long' }).format(e.start); return r.yearly ? `co rok, ${day}` : describeRepeat({ ...r, times: [local(e.start).slice(11)] }).replace(/ o [\d:]+$/, e.allDay ? '' : '$&'); };
export async function saveEvent(input) {
  const e = align(toEvent(input)), r = await addEvent(e);
  const at = e.repeat ? often(e) : e.allDay ? `${new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long' }).format(e.start)}, cały dzień` : when(e.start.getTime());
  if (!r.saved) return { say: `Przygotowałem: ${e.title}, ${at}. Otwórz link i zapisz w Kalendarzu Google.`, links: [{ url: r.url, title: 'Zapisz w Kalendarzu Google' }], data: { stan: 'czeka, użytkownik musi otworzyć link i zapisać' } };
  return { say: `Dodałem do kalendarza: ${e.title}, ${at}.${r.clash ? ` Uwaga, masz wtedy też: ${r.clash}.` : ''}`, data: { stan: 'zapisane', koliduje_z: r.clash || null }, gesture: 'nod', undo: async () => { await r.undo(); return `Usunąłem z kalendarza: ${e.title}.`; } };
}
export default {
  name: 'dodaj_spotkanie', direct: true,
  description: 'Dodaje jedno wydarzenie do kalendarza użytkownika. Używaj tylko, gdy użytkownik sam o to prosi. Gdy nie znasz dnia lub godziny, zapytaj. Czas podawaj lokalny.',
  inputSchema: { type: 'object', properties: { title: { type: 'string' }, start: { type: 'string', description: 'RRRR-MM-DDTGG:MM albo RRRR-MM-DD dla całego dnia' }, end: { type: 'string', description: 'RRRR-MM-DDTGG:MM, domyślnie godzina po początku' }, place: { type: 'string' }, repeat: { type: 'object', description: 'tylko dla wydarzeń cyklicznych; pusty obiekt oznacza codziennie', properties: { days: { type: 'array', items: { type: 'integer' }, description: 'dni tygodnia, 0 to niedziela' }, monthday: { type: 'integer', description: 'dzień miesiąca' }, yearly: { type: 'boolean' } } } }, required: ['title', 'start'], additionalProperties: false },
  match: text => parseEvent(text),
  async run(input, ctx) {
    if (input.open) { ctx?.openEvent?.(input); return { say: input.unsupported ? 'Takiego odstępu nie umiem. Wybierz powtarzanie z listy i zapisz.' : input.past ? 'Ta godzina już minęła. Popraw termin i zapisz.' : 'Uzupełnij brakujące dane i zapisz spotkanie.' }; }
    return saveEvent(input);
  },
};

// Przypomnienie jako wpisy w kalendarzu: po jednym na każdą godzinę, po 15 minut i bez drugiego powiadomienia.
export async function reminderToCalendar({ text, at, repeat }) {
  const title = /^o /i.test(text) ? `Przypomnienie ${text}` : text.replace(/^./, c => c.toUpperCase()), links = [], clocks = repeat ? repeat.times : [null];
  for (const t of clocks) {
    const { days, monthday } = repeat ?? {}, start = new Date(t ? nextAt({ days, monthday, times: [t] }) : at);
    const r = await addEvent({ title, start, end: new Date(start.getTime() + 9e5), quiet: true, ...(repeat ? { repeat: { ...(days ? { days } : {}), ...(monthday ? { monthday } : {}) } } : {}) });
    if (r.url) links.push({ url: r.url, title: t ? `Zapisz w Kalendarzu Google: ${t}` : 'Zapisz w Kalendarzu Google' });
  }
  return links;
}
