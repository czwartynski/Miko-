// Ważne daty i urodziny: { id, title, kind: 'birthday' | 'yearly' | 'once', month (1-12), day, year?, lead (ile dni wcześniej), contact? }. Bez AI.
// Z dat powstają zwykłe przypomnienia, ale tylko najbliższe, bo Android ogranicza liczbę zaplanowanych powiadomień.
import { store } from './settings.js';
import { addReminder, allReminders, removeReminder } from './reminders.js';
import { hash } from './merge.js';
import { birthdayHints, listHints } from './gifts.js';
import { addDays, plural } from './skills/util.js';
const AHEAD = 24;
export const allDates = () => store.get('important', []);
const save = list => { if (!store.set('important', list)) throw new Error('Pamięć urządzenia jest pełna.'); };
const make = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getMonth() === m - 1 ? x : new Date(y, m, 0); }; // 29 lutego w zwykłym roku to 28 lutego
export function nextOf(d, now = new Date()) {
  const today = addDays(now, 0); if (d.kind === 'once') return make(d.year, d.month, d.day);
  const x = make(now.getFullYear(), d.month, d.day); return x >= today ? x : make(now.getFullYear() + 1, d.month, d.day);
}
export const daysTo = (d, now = new Date()) => Math.round((nextOf(d, now) - addDays(now, 0)) / 864e5);
export const inDays = n => n === 0 ? 'dziś' : n === 1 ? 'jutro' : n < 0 ? `${-n} ${plural(-n, 'dzień', 'dni', 'dni')} temu` : n > 730 ? `za ponad ${Math.floor(n / 365.25)} ${plural(Math.floor(n / 365.25), 'rok', 'lata', 'lat')}` : `za ${n} dni`;
export const ageAt = d => d.kind === 'birthday' && d.year ? nextOf(d).getFullYear() - d.year : null;
export const sortedDates = (now = new Date()) => allDates().map(d => ({ ...d, in: daysTo(d, now) })).sort((a, b) => (a.in < 0) - (b.in < 0) || a.in - b.in);
export function wanted(list, now = new Date()) { // przypomnienia o 9:00: z wyprzedzeniem, dzień wcześniej i w sam dzień
  const out = [];
  for (const d of list) for (const base of d.kind === 'once' ? [now] : [now, addDays(nextOf(d, now), 1)]) {
    const day = nextOf(d, base), hint = listHints(birthdayHints(d)).slice(0, 120); for (const n of new Set([d.lead ?? 0, d.kind === 'birthday' ? 0 : 1, ...(hint ? [7] : [])])) { const gift = hint && n > 0, at = addDays(day, -n); at.setHours(9, 0, 0, 0); if (at > now) out.push({ key: `${d.id}|${+at}|${d.title}${gift ? `|${hint}` : ''}`, at: +at, text: `${d.title}: ${n === 0 ? 'to dziś' : `to ${inDays(n)}`}${gift ? `. Na prezent: ${hint}` : ''}` }); }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, AHEAD);
}
let busy = Promise.resolve();
export const planDates = () => (busy = busy.catch(() => {}).then(async () => {
  const now = Date.now(), rem = store.get('important-rem', {}), want = wanted(allDates()), keys = new Set(want.map(w => w.key));
  for (const [k, id] of Object.entries(rem)) if (!keys.has(k)) { if (Number(k.split('|')[1]) > now && allReminders().some(r => r.id === id)) await removeReminder(id); delete rem[k]; store.set('important-rem', rem); }
  // Stały numer z klucza: dwa urządzenia z tymi samymi datami tworzą to samo przypomnienie, a nie dwa.
  for (const w of want) if (!rem[w.key]) { const id = parseInt(hash(w.key), 36) % 2 ** 31; rem[w.key] = (allReminders().find(r => r.id === id || (r.at === w.at && r.text === w.text)) ?? await addReminder({ id, at: w.at, text: w.text })).id; store.set('important-rem', rem); } // usuniętego ręcznie nie dodaję drugi raz
}));
export function putDate({ title, kind = 'once', month, day, year = null, lead = kind === 'birthday' ? 0 : 14, contact }) {
  title = String(title ?? '').trim().slice(0, 80); if (!title) throw new Error('Wpisz, czego dotyczy ta data.');
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= new Date(2024, month, 0).getDate()) || (kind === 'once' && !(year > 1900))) throw new Error('Podaj pełną datę.');
  const d = { id: crypto.randomUUID(), title, kind, month, day, year, lead: Math.max(0, Math.min(90, lead)), ...(contact ? { contact } : {}) }; save([...allDates(), d]); return d;
}
export const removeDate = id => { save(allDates().filter(d => d.id !== id)); return planDates(); };
// Kontakty telefonu: „1985-03-12” albo „--03-12”. Biorę tylko imię i dzień, bez powtórzeń.
export function importBirthdays(people) {
  let n = 0; const have = new Set(allDates().filter(d => d.kind === 'birthday').map(d => `${d.title}|${d.month}|${d.day}`));
  for (const p of people) { const m = String(p.date).match(/^(\d{4}|-)-?(\d{2})-?(\d{2})/); if (!m || !p.name) continue; const title = `Urodziny: ${p.name}`, key = `${title}|${+m[2]}|${+m[3]}`; if (have.has(key)) continue; try { putDate({ title, kind: 'birthday', month: +m[2], day: +m[3], year: +m[1] > 1900 ? +m[1] : null, contact: true }); have.add(key); n++; } catch { /* zła data w kontakcie */ } }
  return n;
}
const WISHES = {
  birthday: ['Wszystkiego najlepszego z okazji urodzin! Dużo zdrowia, spokoju i powodów do uśmiechu na co dzień.', 'Sto lat! Niech ten rok przyniesie Ci dobrych ludzi, udane plany i czas na to, co lubisz.', 'Najlepsze życzenia urodzinowe! Zdrowia, radości i spełnienia tego marzenia, o którym jeszcze nikomu nie mówisz.', 'Z okazji urodzin życzę Ci zdrowia, energii i wielu miłych niespodzianek. Dobrego świętowania!'],
  nameday: ['Wszystkiego dobrego z okazji imienin! Zdrowia, uśmiechu i miłego dnia.', 'Najlepsze życzenia imieninowe! Niech wszystko układa się po Twojej myśli.'],
  xmas: ['Zdrowych, spokojnych i radosnych świąt Bożego Narodzenia, w gronie bliskich i bez pośpiechu.', 'Wesołych świąt! Dużo ciepła przy stole, dobrych rozmów i wytchnienia od codziennych spraw.'],
  easter: ['Zdrowych i pogodnych świąt Wielkanocnych, smacznego jajka i mokrego dyngusa!', 'Wesołych świąt Wielkanocnych! Niech przyniosą spokój, radość i dużo wiosennego słońca.'],
  newyear: ['Szczęśliwego Nowego Roku! Zdrowia, dobrych decyzji i mnóstwa powodów do radości.', 'Niech nowy rok będzie lepszy od poprzedniego: spokojny, zdrowy i pełen dobrych wiadomości.'],
};
export const wish = (kind, i = 0) => { const a = WISHES[kind] ?? WISHES.birthday; return a[i % a.length]; };
