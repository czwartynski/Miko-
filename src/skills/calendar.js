import { norm, dayOffset, dayName, addDays, localDate, plural } from './util.js';
import { busyAt, gaps, slots } from '../free.js';
import { parseTime } from './alarm.js';
import { calendarReady, googleCalendar } from '../google.js';
import { calendarOn } from '../account.js';
import { isNative, Assistant } from '../native.js';

export function calendarRange(input) {
  const today = addDays(new Date(), 0), from = addDays(today, input.day_offset ?? 0);
  return { from: (input.day_offset ?? 0) === 0 ? new Date() : from, to: addDays(from, Math.min(31, Math.max(1, input.days ?? 1))) };
}
const IN_MONTH = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrzesniu', 'pazdzierniku', 'listopadzie', 'grudniu'];
const daysTo = (d, now) => Math.round((addDays(d, 0) - addDays(now, 0)) / 864e5);
// "w tym miesiącu", "w przyszłym tygodniu", "w styczniu" -> { day_offset, days, label }
export function parseSpan(text, now = new Date()) {
  const t = norm(text), y = now.getFullYear(), m = now.getMonth(), next = /\b(przyszl\w+|nastepn\w+|kolejn\w+)\b/.test(t);
  const month = (yy, mm, label) => { const a = new Date(yy, mm, 1), from = Math.max(0, daysTo(a, now)); return { day_offset: from, days: daysTo(new Date(yy, mm + 1, 1), now) - from, label }; };
  const named = IN_MONTH.findIndex(n => t.includes(`w ${n}`));
  if (named >= 0) return month(named < m ? y + 1 : y, named, `w ${['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'][named]}`);
  if (/\bmiesiac\w*/.test(t)) return next ? month(y, m + 1, 'w przyszłym miesiącu') : month(y, m, 'do końca miesiąca');
  if (/\b(tydzien|tygodni\w*)\b/.test(t)) {
    const left = 8 - (now.getDay() || 7);
    return next ? { day_offset: left, days: 7, label: 'w przyszłym tygodniu' } : /\btym tygodniu\b/.test(t) ? { day_offset: 0, days: left, label: 'do końca tygodnia' } : { day_offset: 0, days: 7, label: 'w najbliższych dniach' };
  }
  return null;
}
const NOT_NAME = /^(google|jest|sa|dzis\w*|jutro|pojutrze|tym|przyszlym|nastepnym|najblizsz\w*|moim|moj\w*|telefon\w*|udostepnion\w*|wspoln\w*|spotkan\w*|wydarzen\w*|poniedzial\w*|wtor\w*|srod\w*|czwart\w*|piat\w*|sobot\w*|niedziel\w*|wolny|wolne|zajety|zajete|zajetosc|czy|ile|cos|jakies|prosze|mam|miesiac\w*|tydzien|tygod\w*|od|do|na|we?|o|i|za|dla)$/;
// Czyj kalendarz: "w kalendarzu Ani", "Czy Ania jest wolna jutro"
export function parseWho(text) {
  const t = norm(text), a = t.match(/\bkalendarz\w* (\p{L}{3,})/u)?.[1], b = FREE.test(t) && dayOffset(text) !== null ? t.match(/\bczy (\p{L}{3,}) (?:jest|bedzie|ma)\b/u)?.[1] : null;
  return [a, b].find(w => w && !NOT_NAME.test(w)) ?? null;
}
// Nazwa odmieniona ("Ani", "Marka") -> pasujące kalendarze po najdłuższym wspólnym początku.
export function matchCalendar(who, names) {
  const common = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; }, w = norm(who), bones = s => s.replace(/[aeiouy]/g, ''); // Marka i Marek różnią się tylko samogłoską
  const scored = names.map(n => [n, Math.max(...norm(n).split(/[^\p{L}\d]+/u).map(x => common(w, x) >= Math.max(3, w.length - 3) ? common(w, x) + common(bones(w), bones(x)) : 0))]), best = Math.max(0, ...scored.map(([, s]) => s));
  return best ? scored.filter(([, s]) => s === best).map(([n]) => n) : [];
}
const NUM = { jedna: 1, dwie: 2, trzy: 3, cztery: 4 };
// "Znajdź wolny termin na godzinę w przyszłym tygodniu" -> { find: 60, day_offset, days }
export function parseSlot(text, now = new Date()) {
  const t = norm(text);
  if (!/\b(znajdz|poszukaj|szukaj|wyszukaj|zaproponuj|podaj)\b/.test(t) || !/\bwoln\w+ (termin|czas|okienk|godzin|chwil)|\btermin\w* woln|\bokienk\w*|\btermin\w*(?= na\b| w\b|$)/.test(t)) return null;
  const m = t.match(/\bna (?:(pol godziny|kwadrans|poltorej godziny|godzine)|(\d+|jedna|dwie|trzy|cztery) (min\w*|godz\w*))\b/);
  const find = !m ? 60 : m[1] ? { 'pol godziny': 30, kwadrans: 15, 'poltorej godziny': 90, godzine: 60 }[m[1]] : (NUM[m[2]] ?? Number(m[2])) * (m[3].startsWith('min') ? 1 : 60);
  const day = dayOffset(text, now), part = /po poludniu/.test(t) ? 'pm' : /\brano\b|przed poludniem/.test(t) ? 'am' : null;
  return { find, ...(day !== null ? { day_offset: day, days: 1 } : parseSpan(text, now) ?? { day_offset: 0, days: 14 }), ...(part ? { part } : {}) };
}
const FREE = /\b(woln[aeyi]\w*|zajet\w*|zajety|dostepn\w*)\b/;
// "Czy jutro o 14 jestem wolny?" -> { busy: { from, to } }, "Kiedy mam wolne w piątek?" -> { free: true }
export function parseFree(text) {
  const t = norm(text);
  if (!FREE.test(t) || !/\b(jestem|bede|mam|kiedy|czy|zajetosc|termin\w*|godzin\w*|sprawdz|kalendarz\w*)\b/.test(t) || /\b(pokoj\w*|miejsc\w*|stolik\w*|dni wolne|dzien wolny|wolny rynek|woln\w+ (?:etat|zawod|tlumacz))\b/.test(t)) return null;
  if (!/\b(jestem|bede|mam|kalendarz\w*|zajetosc|woln\w+ (?:termin|godzin)\w*|jakis termin)\b/.test(t) && !parseWho(text)) return null;
  const day_offset = dayOffset(text) ?? 0, span = t.match(/\bod (?:godz\w* )?(\d{1,2}(?:[:.]\d{2})?) do (\d{1,2}(?:[:.]\d{2})?)\b/), one = span ? null : t.match(/\b(?:o|na) (?:godz\w* )?((?:\d{1,2})(?:[:.]\d{2})?|\p{L}+(?:ej|iej))\b/u);
  const a = span ? parseTime(`o ${span[1]}`) : one ? parseTime(`o ${one[1]}`) : null, b = span ? parseTime(`o ${span[2]}`) : a && { hour: a.hour + 1, minute: a.minute };
  return { day_offset, ...(a && b ? { busy: [a.hour * 60 + a.minute, b.hour * 60 + b.minute] } : { free: true }) };
}
export function freeAnswer({ day_offset = 0, busy, who }, events, now = new Date()) {
  const has = who ? `w kalendarzu „${who}” jest` : 'masz', tag = e => who ? e.title : named(e);
  const day = addDays(now, day_offset), at = m => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, m).getTime(), when = dayName(day_offset), Up = when[0].toUpperCase() + when.slice(1);
  const whole = events.filter(e => e.allDay && !e.free).map(e => e.title), note = whole.length ? ` Na cały dzień ${has} wpisane: ${whole.join(', ')}.` : '';
  if (busy) {
    const hit = busyAt(events, at(busy[0]), at(busy[1])), span = `${hm(at(busy[0]))}${busy[1] - busy[0] === 60 ? '' : ` do ${hm(at(busy[1]))}`}`, word = busy[1] - busy[0] === 60 ? 'o' : 'od';
    return (hit.length ? `Nie, ${when} ${word} ${span} ${has}: ${hit.map(e => `${tag(e)}, ${hm(e.start)} do ${hm(e.end)}`).join('; ')}.` : `Tak, ${when} ${word} ${span} ${has} wolne.`) + note;
  }
  const from = Math.max(at(480), Math.ceil(now.getTime() / 9e5) * 9e5), to = at(1200);
  if (from >= to) return `Dzień między ósmą a dwudziestą już się skończył.${note}`;
  const list = gaps(events, from, to), all = list.length === 1 && list[0][0] === from && list[0][1] === to;
  return (all ? `${Up} ${has} wolne ${from === at(480) ? 'od 8:00 do 20:00' : `od ${hm(from)} do 20:00`}.` : list.length ? `${Up} ${has} wolne: ${list.map(([a, b]) => `od ${hm(a)} do ${hm(b)}`).join(', ')}.` : `${Up} między ósmą a dwudziestą ${who ? `w kalendarzu „${who}”` : ''} nie ma wolnej chwili.`.replace('  ', ' ')) + note;
}
const named = e => e.calendar && !e.mine ? `${e.title} (kalendarz ${e.calendar})` : e.title;
const hm = d => new Intl.DateTimeFormat('pl', { hour: 'numeric', minute: '2-digit' }).format(new Date(d));

function slotAnswer({ find, days = 14, part, who, label }, events, from) {
  const hours = part === 'pm' ? [12, 18] : part === 'am' ? [8, 12] : [8, 18], now = new Date();
  const list = slots(events, { first: from, days: Math.min(31, days), minutes: find, hours, now });
  const day = ms => { const n = daysTo(new Date(ms), now); return n < 3 ? dayName(n) : new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long' }).format(ms); }, time = ms => `${day(ms)} od ${hm(ms)} do ${hm(ms + find * 6e4)}`;
  const span = `między ${hours[0]}:00 a ${hours[1]}:00${days > 1 ? ' w dni robocze' : ''}`, where = who ? ` w kalendarzu „${who}”` : '';
  if (!list.length) return { say: `Nie znalazłem${where} wolnego terminu ${span}${label ? `, ${label}` : ''}. Podaj inny dzień albo krótszy czas.`, data: [] };
  const start = ms => { const d = new Date(ms); return `${localDate(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  return { say: `Wolne terminy${where}: ${list.map(time).join('; ')}. Szukałem ${span}.`, show: `Wolne terminy${where} ${span}. Wybierz, aby dodać spotkanie.`, picks: list.map(ms => ({ label: time(ms), event: { start: start(ms), length: find } })), data: list.map(start) };
}
export const canRead = async () => isNative ? (await Assistant.checkPermissions()).calendar === 'granted' : calendarReady();
export async function loadEvents(from, to) {
  if (!isNative) return googleCalendar(from, to);
  // APK czyta kalendarz telefonu, z którym konto Google synchronizuje się samo.
  const { events, calendars = [] } = await Assistant.calendar({ from: from.getTime(), to: to.getTime() }), day = ms => new Date(ms).toISOString().slice(0, 10);
  return { calendars, events: events.map(e => ({ ...e, start: e.allDay ? day(e.start) : new Date(e.start).toISOString(), ...(e.allDay ? { end: day(e.end) } : {}) }))
    .filter(e => !e.allDay || (e.end > localDate(from) && e.start < localDate(to))) }; // Android liczy dni w UTC i dorzuca sąsiedni dzień
}
export default {
  name: 'kalendarz_google', online: true,
  description: 'Odczytuje wydarzenia z kalendarza użytkownika i szuka w nim wolnych terminów (tylko odczyt). Dla tygodnia ustaw days = 7.',
  inputSchema: { type: 'object', properties: { day_offset: { type: 'integer', description: 'pierwszy dzień: 0 = dziś, 1 = jutro' }, days: { type: 'integer', description: 'liczba dni, domyślnie 1, najwyżej 31' }, find: { type: 'integer', description: 'podaj, aby znaleźć wolne terminy tej długości, w minutach' }, who: { type: 'string', description: 'nazwa udostępnionego kalendarza, gdy pytanie dotyczy innej osoby' } }, additionalProperties: false },
  match(text) {
    const t = norm(text);
    if (/^(jakie|pokaz|ktore)( mam| masz| widzisz| moje)* kalendarze$/.test(t)) return { names: true };
    const w = parseWho(text), who = w ? { who: w } : {};
    const slot = parseSlot(text); if (slot) return { ...slot, ...who };
    const free = parseFree(text); if (free) return { ...free, days: 1, ...who };
    if (!/kalendarz|spotkan|wydarzen|(mam|czy mam) (cos |jakies plany )?(na )?(dzis|dzisiaj|jutro|pojutrze)$|co mam (dzis|jutro|pojutrze|w |zaplan)|plany? na|moje plany|zaplanowan/.test(t)) return null;
    if (/usun|przesun|odwolaj/.test(t)) return { write: true };
    const day = dayOffset(text);
    return { ...(day === null ? parseSpan(text) ?? { day_offset: 0, days: 1 } : { day_offset: day, days: 1 }), ...who };
  },
  async run(input) {
    if (input.write) return { say: 'Umiem dodać spotkanie, ale zmiany i usuwanie zrób w aplikacji kalendarza.' };
    const { from, to } = calendarRange(input.busy || input.free ? { ...input, days: 1 } : input);
    if (!isNative && !calendarReady()) return { say: 'Kalendarz Google nie jest jeszcze połączony. Otwórz ustawienia i wybierz „Połącz Kalendarz Google”.', data: { blad: 'niepołączony' } };
    if ((input.names || input.who) && !isNative && !calendarOn()) return { say: 'Widzę teraz tylko Twój główny kalendarz. Aby zobaczyć udostępnione, w ustawieniach, w części „Konto Google”, wybierz „Połącz Kalendarz Google”.' };
    const got = await loadEvents(from, to), r = answer(input, got, from), miss = input.names ? [] : got.missing ?? [];
    return miss.length ? { ...r, say: `${r.say} Nie mogłem teraz odczytać: ${miss.join(', ')}.`, ...(r.show ? { show: `${r.show} Nie mogłem odczytać: ${miss.join(', ')}.` } : {}) } : r;
  },
};
function answer(input, { events, calendars }, from) {
  if (input.names) return { say: calendars.length ? `Widzę kalendarze: ${calendars.join(', ')}.` : 'Nie widzę żadnego kalendarza.', data: calendars };
  if (input.who) {
    const hit = matchCalendar(input.who, calendars);
    if (hit.length !== 1) return { say: hit.length ? `Pasuje kilka kalendarzy: ${hit.join(', ')}. Podaj pełniejszą nazwę.` : `Nie widzę kalendarza „${input.who}”. ${calendars.length ? `Widzę: ${calendars.join(', ')}. ` : ''}Udostępniony kalendarz włącz najpierw na liście w Kalendarzu Google.`, data: { kalendarze: calendars } };
    input = { ...input, who: hit[0] }; events = events.filter(e => e.calendar === hit[0]);
  }
  if (input.find > 0) return slotAnswer(input, events, from);
  if (input.busy || input.free) return { say: freeAnswer(input, events), data: events };
  const multi = (input.days ?? 1) > 1, when = multi ? input.label ?? 'w najbliższych dniach' : dayName(input.day_offset ?? 0);
  const Up = when[0].toUpperCase() + when.slice(1), book = input.who ? `w kalendarzu „${input.who}”` : 'w kalendarzu';
  if (!events.length) return { say: input.who ? `${Up} ${book} nic nie ma.` : `${Up} nie masz nic w kalendarzu.`, data: [] };
  const line = e => {
    const day = multi ? new Intl.DateTimeFormat('pl', { weekday: 'long', ...((input.day_offset ?? 0) + input.days > 7 ? { day: 'numeric', month: 'long' } : {}) }).format(new Date(e.allDay ? `${e.start}T00:00` : e.start)) + ' ' : '';
    return `${day}${e.allDay ? 'cały dzień' : hm(e.start)}: ${input.who ? e.title : named(e)}`;
  };
  // Długą listę widać na ekranie, a na głos idą tylko trzy najbliższe.
  if (multi && events.length > 6) return { say: `${Up} ${book} jest ${events.length} ${plural(events.length, 'wydarzenie', 'wydarzenia', 'wydarzeń')}. Najbliższe: ${events.slice(0, 3).map(line).join('; ')}. Całą listę masz na ekranie.`, show: `${Up} ${book}: ${events.length} ${plural(events.length, 'wydarzenie', 'wydarzenia', 'wydarzeń')}.`, lines: events.map(line), data: events };
  const more = events.length > 6 ? ` I jeszcze ${events.length - 6} kolejnych.` : '';
  return { say: `W${book.slice(1)} ${when}: ${events.slice(0, 6).map(line).join('; ')}.${more}`, data: events };
}
