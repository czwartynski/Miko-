// Dodawanie spotkań. APK zapisuje wprost w kalendarzu telefonu (konto Google synchronizuje się samo),
// gdzie indziej powstaje link do gotowego wydarzenia w Kalendarzu Google, które użytkownik sam zapisuje.
import { store } from './settings.js';
import { isNative, Assistant } from './native.js';
import { addDays, localDate } from './skills/util.js';
const p2 = n => String(n).padStart(2, '0');
const stamp = d => `${localDate(d).replace(/-/g, '')}T${p2(d.getHours())}${p2(d.getMinutes())}00`;
// repeat: { days: [1,3] } tygodniowo, { monthday: 10 } co miesiąc, { yearly: true } co rok, {} codziennie
export function rule(r) {
  if (!r) return '';
  if (r.yearly) return 'FREQ=YEARLY';
  if (r.monthday) return `FREQ=MONTHLY;BYMONTHDAY=${r.monthday}`;
  return r.days?.length && r.days.length < 7 ? `FREQ=WEEKLY;BYDAY=${[...r.days].sort().map(d => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d]).join(',')}` : 'FREQ=DAILY';
}
export function calendarLink({ title, start, end, allDay, place, repeat }) {
  const day = d => localDate(d).replace(/-/g, '');
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: title, dates: allDay ? `${day(start)}/${day(addDays(start, 1))}` : `${stamp(start)}/${stamp(end)}`, ...(allDay ? {} : { ctz: Intl.DateTimeFormat().resolvedOptions().timeZone }), ...(place ? { location: place } : {}), ...(repeat ? { recur: `RRULE:${rule(repeat)}` } : {}) })}`;
}
// Zwraca { saved: true, calendar, clash, undo } albo { saved: false, url }.
export async function addEvent(e) {
  if (!(e.title && e.start instanceof Date && !Number.isNaN(e.start.getTime()))) throw new Error('Podaj nazwę, dzień i godzinę spotkania.');
  if (!e.allDay && !(e.end > e.start)) throw new Error('Koniec spotkania musi być później niż początek.');
  if (!isNative) return { saved: false, url: calendarLink(e) };
  const utc = Date.UTC(e.start.getFullYear(), e.start.getMonth(), e.start.getDate()); // wydarzenie całodniowe Android liczy w UTC
  const r = await Assistant.calendarAdd({ title: e.title, start: e.allDay ? utc : e.start.getTime(), end: e.allDay ? utc + 864e5 : e.end.getTime(), allDay: Boolean(e.allDay), rule: rule(e.repeat), alert: !e.quiet && !store.get('meetings-on', false), place: e.place ?? '', zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  if (store.get('meetings-on', false)) import('./meetings.js').then(m => m.refreshMeetings()).catch(console.warn);
  return { saved: true, calendar: r.calendar, clash: r.clash || '', undo: () => Assistant.calendarUndo({ id: r.id }) };
}
