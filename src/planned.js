// Przypomnienia, które Miko sam układa z rachunków i dziennika auta. want: [{ key, at, text, link }], z minionymi włącznie.
import { store } from './settings.js';
import { addReminder, allReminders, removeReminder } from './reminders.js';
import { hash } from './merge.js';
const AHEAD = 24; // Android ogranicza liczbę zaplanowanych powiadomień
let busy = Promise.resolve();
export const planLinked = (kind, want) => (busy = busy.catch(() => {}).then(async () => {
  const now = Date.now(), list = want(), place = `${kind}-rem`, known = store.get(place, {}), keys = new Set(list.map(w => w.key));
  for (const r of allReminders()) if (r.link?.k === kind && !keys.has(r.link.key)) await removeReminder(r.id);
  for (const k of Object.keys(known)) if (!keys.has(k)) delete known[k];
  store.set(place, known);
  // Stały numer z klucza: dwa urządzenia z tymi samymi danymi tworzą to samo przypomnienie. Usuniętego ręcznie nie dodaję drugi raz.
  for (const w of list.filter(w => w.at > now && !known[w.key]).sort((a, b) => a.at - b.at).slice(0, AHEAD)) {
    const id = parseInt(hash(w.key), 36) % 2 ** 31; if (!allReminders().some(r => r.id === id)) await addReminder({ id, at: w.at, text: w.text, link: { k: kind, id: w.id, key: w.key } });
    known[w.key] = id; store.set(place, known);
  }
}));
