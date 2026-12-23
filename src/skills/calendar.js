import { norm, dayOffset, dayName, addDays } from './util.js';
import { googleEvents, googleReady } from '../google.js';
import { isNative, desktop, Assistant } from '../native.js';

export function calendarRange(input) {
  const today = addDays(new Date(), 0), from = addDays(today, input.day_offset ?? 0);
  return { from: (input.day_offset ?? 0) === 0 ? new Date() : from, to: addDays(from, Math.min(31, Math.max(1, input.days ?? 1))) };
}
const hm = d => new Intl.DateTimeFormat('pl', { hour: 'numeric', minute: '2-digit' }).format(new Date(d));

export default {
  name: 'kalendarz_google', online: true,
  description: 'Odczytuje wydarzenia z Kalendarza Google użytkownika (tylko odczyt). Dla tygodnia ustaw days = 7.',
  inputSchema: { type: 'object', properties: { day_offset: { type: 'integer', description: 'pierwszy dzień: 0 = dziś, 1 = jutro' }, days: { type: 'integer', description: 'liczba dni, domyślnie 1' } }, additionalProperties: false },
  match(text) {
    const t = norm(text);
    if (!/kalendarz|spotkan|wydarzen|co mam (dzis|jutro|pojutrze|w |zaplan)|plany? na|moje plany|zaplanowan/.test(t)) return null;
    if (/dodaj|utworz|umow|usun|przesun|odwolaj/.test(t)) return { write: true };
    if (/tydzien|tygodni/.test(t)) return { day_offset: 0, days: 7 };
    return { day_offset: dayOffset(text) ?? 0, days: 1 };
  },
  async run(input) {
    if (input.write) return { say: 'Na razie tylko odczytuję kalendarz, nie zmieniam w nim wydarzeń.' };
    const { from, to } = calendarRange(input);
    let events;
    if (isNative) {
      // APK czyta kalendarz telefonu, z którym konto Google synchronizuje się samo.
      ({ events } = await Assistant.calendar({ from: from.getTime(), to: to.getTime() }));
      events = events.map(e => ({ ...e, start: e.allDay ? new Date(e.start).toISOString().slice(0, 10) : new Date(e.start).toISOString() }));
    } else if (desktop) return { say: 'W wersji na komputer nie mam jeszcze dostępu do Kalendarza Google. Zapytaj mnie o niego w telefonie.', data: { blad: 'niedostępny' } };
    else if (!googleReady()) return { say: 'Kalendarz Google nie jest jeszcze połączony. Otwórz ustawienia i wybierz „Połącz Kalendarz Google”.', data: { blad: 'niepołączony' } };
    else events = await googleEvents(from, to);
    const multi = (input.days ?? 1) > 1, when = multi ? 'w najbliższych dniach' : dayName(input.day_offset ?? 0);
    if (!events.length) return { say: `${when[0].toUpperCase()}${when.slice(1)} nie masz nic w kalendarzu.`, data: [] };
    const line = e => {
      const day = multi ? new Intl.DateTimeFormat('pl', { weekday: 'long' }).format(new Date(e.allDay ? `${e.start}T00:00` : e.start)) + ' ' : '';
      return `${day}${e.allDay ? 'cały dzień' : hm(e.start)}: ${e.title}`;
    };
    const more = events.length > 6 ? ` I jeszcze ${events.length - 6} kolejnych.` : '';
    return { say: `W kalendarzu ${when}: ${events.slice(0, 6).map(line).join('; ')}.${more}`, data: events };
  },
};
