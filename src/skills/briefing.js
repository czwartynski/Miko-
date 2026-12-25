import { addDays, norm } from './util.js';
import { settings, store } from '../settings.js';
import time from './time.js';
import weather from './weather.js';
import calendar, { canRead } from './calendar.js';
import news from './news.js';
import { upcoming, nameOf, waiting } from '../reminders.js';
import { daysTo, line as billLine, openBills } from '../bills.js';
import { line as medLine, lowMeds } from '../meds.js';
import { isNative } from '../native.js';
// Składa kilka umiejętności w jeden poranny skrót. Awaria jednej nie psuje reszty.
export default {
  name: 'skrot_dnia', online: true, local: false,
  description: 'Skrót dnia w jednym kroku: data, pogoda, kalendarz, zadania i główny nagłówek.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  match: text => /skrot dnia|podsumuj (moj )?dzien|co mnie (dzis|dzisiaj) czeka|poranny (skrot|raport)|raport dnia|co mam (dzis |dzisiaj )?(do zrobienia|zrobic)( dzis| dzisiaj)?|jaki mam (dzis )?plan( dnia| na dzis)|plan dnia|^(jak wyglada )?moj dzien$/.test(norm(text)) ? {} : null,
  async run() {
    const tasks = store.get('list-zadania', []);
    const night = addDays(new Date(), 1).getTime(), due = upcoming().filter(r => r.at < night), clock = ms => new Intl.DateTimeFormat('pl', { hour: 'numeric', minute: '2-digit' }).format(ms);
    const parts = await Promise.all([
      time.run({ what: 'date' }), weather.run({}),
      isNative ? calendar.run({}) : canRead().then(ok => ok ? calendar.run({}) : null), news.run({}),
    ].map(p => Promise.resolve(p).catch(() => null)));
    const [d, w, c, n] = parts, head = n?.data?.[0];
    const say = [d?.say, w?.data && w.say, c?.say, waiting().length && `Czeka na potwierdzenie: ${waiting().slice(0, 4).map(r => nameOf(r)).join(', ')}.`, due.length && `Przypomnienia: ${due.slice(0, 5).map(r => `${clock(r.at)} ${nameOf(r)}`).join(', ')}.`, openBills().some(b => daysTo(b) <= 3) && `Do zapłaty: ${openBills().filter(b => daysTo(b) <= 3).slice(0, 4).map(billLine).join('; ')}.`, lowMeds().length && `Kończy się: ${lowMeds().slice(0, 3).map(medLine).join('; ')}.`, tasks.length ? `Do zrobienia: ${tasks.slice(0, 4).join(', ')}.` : 'Lista zadań jest pusta.', head && `Z wiadomości: ${head.title.replace(/[.!?]*$/, '.')}`].filter(Boolean).join(' ');
    return { say: settings.byName && settings.userName ? `${settings.userName}, oto Twój dzień. ${say}` : say, whole: true, links: head ? [head] : [], data: { data: d?.say, pogoda: w?.data ?? 'brak danych', kalendarz: c?.data ?? 'niepołączony', przypomnienia: due.map(r => ({ godzina: clock(r.at), tekst: r.text })), zadania: tasks, wiadomosc: head?.title } };
  },
};
