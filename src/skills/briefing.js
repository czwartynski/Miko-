import { norm } from './util.js';
import { store } from '../settings.js';
import time from './time.js';
import weather from './weather.js';
import calendar from './calendar.js';
import news from './news.js';
import { googleReady } from '../google.js';
import { isNative } from '../native.js';
// Składa kilka umiejętności w jeden poranny skrót. Awaria jednej nie psuje reszty.
export default {
  name: 'skrot_dnia', online: true, local: false,
  description: 'Skrót dnia w jednym kroku: data, pogoda, kalendarz, zadania i główny nagłówek.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  match: text => /skrot dnia|podsumuj (moj )?dzien|co mnie (dzis|dzisiaj) czeka|poranny (skrot|raport)|raport dnia/.test(norm(text)) ? {} : null,
  async run() {
    const tasks = store.get('list-zadania', []);
    const parts = await Promise.all([
      time.run({ what: 'date' }), weather.run({}),
      isNative || googleReady() ? calendar.run({}) : null, news.run({}),
    ].map(p => Promise.resolve(p).catch(() => null)));
    const [d, w, c, n] = parts, head = n?.data?.[0];
    const say = [d?.say, w?.data && w.say, c?.say, tasks.length ? `Do zrobienia: ${tasks.slice(0, 4).join(', ')}.` : 'Lista zadań jest pusta.', head && `Z wiadomości: ${head.title.replace(/[.!?]*$/, '.')}`].filter(Boolean).join(' ');
    return { say, links: head ? [head] : [], data: { data: d?.say, pogoda: w?.data ?? 'brak danych', kalendarz: c?.data ?? 'niepołączony', zadania: tasks, wiadomosc: head?.title } };
  },
};
