// „Podsumowanie tygodnia”: co czeka przez najbliższe 7 dni i jak minął ten tydzień. „Podsumowanie tygodnia w niedzielę o 18” ustawia stałą porę. Bez AI.
import { addDays, norm } from './util.js';
import { parseTime } from './alarm.js';
import calendar, { canRead } from './calendar.js';
import { range } from './expense.js';
import { isNative } from '../native.js';
import { settings, store } from '../settings.js';
import { setWeekly } from '../morning.js';
import { allExpenses, total } from '../expenses.js';
import { allWork, earned, sum, total as worked } from '../work.js';
import { daysTo as billIn, line as billLine, openBills } from '../bills.js';
import { sortedDates } from '../important.js';
import { birthdayHints, listHints } from '../gifts.js';
import { line as dateLine } from './important.js';
import { line as medLine, lowMeds } from '../meds.js';
import { nameOf, upcoming } from '../reminders.js';
const DAYS = ['niedziel', 'poniedzial', 'wtor', 'srod', 'czwart', 'piat', 'sobot'], IN = ['w niedzielę', 'w poniedziałek', 'we wtorek', 'w środę', 'w czwartek', 'w piątek', 'w sobotę'], EVERY = ['w każdą niedzielę', 'w każdy poniedziałek', 'w każdy wtorek', 'w każdą środę', 'w każdy czwartek', 'w każdy piątek', 'w każdą sobotę'];
export function lastWeek(now = new Date()) { // tydzień od poniedziałku; w poniedziałek i wtorek chodzi jeszcze o poprzedni
  const [from] = range('week', now), old = now.getDay() === 1 || now.getDay() === 2, a = old ? addDays(from, -7) : from, b = addDays(a, 7), cost = allExpenses().filter(e => e.at >= a && e.at < b), work = allWork().filter(e => e.from >= a && e.from < b);
  return { label: old ? 'W zeszłym tygodniu' : 'W tym tygodniu', cost: cost.length ? total(cost) : '', work: work.length ? worked(sum(work), earned(work)) : '' };
}
export default {
  name: 'tydzien', local: true, direct: true, description: 'Podsumowanie tygodnia: spotkania, rachunki, urodziny i leki na najbliższe 7 dni oraz wydatki i czas pracy.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  match(text) {
    const t = norm(text).replace(/[.,]/g, ''); if (/^(przypom|dodaj|dopisz|zapisz|zanotuj|zapamietaj|wpisz|znajdz|szukaj)|\b(list\w*|notat\w*|zadan)\b/.test(t)) return null; if (!/podsum\w+ (mi |moj |moja |caly )?(tygodnia|tydzien)|(skrot|raport|przeglad|plan) tygodnia|^(jaki (mam |bedzie )|jak (wyglada|bedzie wygladal) )(moj |ten |przyszly |nastepny )*tydzien$|^co mnie czeka w (tym|przyszlym|nastepnym|nadchodzacym) tygodniu$|^jak minal( mi)? (ten )?tydzien$|^tygodniowe podsumowanie/.test(t)) return null;
    if (/^(wylacz|usun|anuluj|skasuj|nie chce)\b/.test(t)) return { time: '' };
    const at = / o \w/.test(t) || /^wlacz|co tydzien|w kazd|co (niedziele|poniedzialek|wtorek|srode|czwartek|piatek|sobote)/.test(t); if (!at) return {};
    const p = / o \w/.test(t) ? parseTime(t.replace(/^.*?(?= o \w)/, '')) : { hour: 18, minute: 0 }, i = DAYS.findIndex(d => new RegExp(`\\b${d}`).test(t)); return p ? { time: `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`, day: Math.max(0, i) } : {};
  },
  async run({ time, day = 0 }, ctx) {
    if (time !== undefined) {
      const was = settings.weekly, wasDay = settings.weeklyDay; await setWeekly(time, day); if (!time) return { say: was ? 'Wyłączyłem podsumowanie tygodnia.' : 'Podsumowanie tygodnia było już wyłączone.' };
      return { say: `Dobrze, ${EVERY[day]} o ${time.replace(/^0/, '')} ${isNative ? 'wyślę powiadomienie. Dotknij go, a opowiem Ci o tygodniu' : 'opowiem Ci o tygodniu, jeśli będę włączony'}.`, undo: async () => { await setWeekly(was, wasDay); return 'Cofnięte.'; } };
    }
    const now = Date.now(), end = addDays(new Date(), 8).getTime(), past = lastWeek();
    const cal = await (async () => isNative || await canRead() ? calendar.run({ day_offset: 0, days: 8 }) : null)().catch(e => { console.warn(e); return null; });
    const dates = sortedDates().filter(d => d.in >= 0 && d.in <= 7), bills = openBills().filter(b => billIn(b) <= 7), rem = upcoming().filter(r => !r.repeat && !r.link && r.at >= now && r.at < end && !dates.some(d => r.text.startsWith(d.title))), tasks = store.get('list-zadania', []);
    const part = (title, list, max = 4) => list.length ? [`${title}: ${list.slice(0, max).join('; ')}${list.length > max ? ` i jeszcze ${list.length - max}` : ''}.`] : [], wd = ms => IN[new Date(ms).getDay()];
    const ahead = [...(cal?.data?.length ? [cal.say] : []), ...part('Ważne daty', dates.map(d => { const h = listHints(birthdayHints(d)); return `${dateLine(d)}${h ? ` (na prezent: ${h})` : ''}`; })), ...part('Do zapłaty', bills.map(billLine)), ...part('Kończy się', lowMeds().map(medLine), 3), ...part('Przypomnienia', rem.map(r => `${nameOf(r)}, ${wd(r.at)}`)), ...part('Do zrobienia', tasks)];
    const done = past.cost || past.work ? [`${past.label} ${[past.cost && `wydatki to ${past.cost}`, past.work && `czas pracy to ${past.work}`].filter(Boolean).join(', a ')}.`] : [];
    const name = settings.byName && settings.userName ? `${settings.userName}, oto Twój tydzień. ` : '', say = `${name}${ahead.length ? ahead.join(' ') : 'Na najbliższe 7 dni nie masz nic zapisanego.'}${done.length ? ` ${done[0]}` : ''}`;
    return { say, whole: true, data: { przed_toba: ahead, za_toba: done }, picks: settings.weekly ? [] : [{ label: 'Opowiadaj w każdą niedzielę o 18:00', run: () => ctx.ask('Podsumowanie tygodnia w niedzielę o 18:00') }] };
  },
};
