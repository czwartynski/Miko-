// „Nie przeszkadzaj do 14”: przypomnienia czekają do końca ciszy, a leki dzwonią normalnie. Budzik i minutnik też, bo ktoś ustawił je celowo.
// Telefon: przesuwam zaplanowane powiadomienia na koniec ciszy, więc działa to także przy zamkniętym Miku. Komputer: pilnuje tego działający Miko.
import { store } from './settings.js';
import { isNative, Assistant } from './native.js';
import { allReminders, nextAt, setHeld, waitingSince } from './reminders.js';
import { allMeds } from './meds.js';
import { norm } from './skills/util.js';
const FIXED = 1899999998, WEEKLY = 1899999996, MEETING = 1900000000, MED = /\b(leki?|lekow|lekach|lekami|lekarstw\w*|tablet\w*|pigul\w*|insulin\w*|antybiotyk\w*|krople|kropli|kropel|syrop\w*|witamin\w*|zastrzyk\w*|szczepi\w*|inhal\w*|masc|cukier|cisnienie)\b/;
export const quiet = () => store.get('quiet'); // { from, until, meetings: [{ title, at }] }
export const quietOn = (now = Date.now()) => { const q = quiet(); return q && q.until > now ? q : null; };
export const isMedicine = r => MED.test(norm(r.text ?? '')) || allMeds().some(m => m.rem === r.id || (r.of && m.rem === r.of));
// Wstrzymuję tylko to, co było ustawione przed ciszą. O nowe przypomnienie ktoś prosi już w jej trakcie, więc ma zadzwonić.
export const isHeld = (r, now = Date.now()) => { const q = quietOn(now); return Boolean(q && !((r.made ?? 0) > q.from) && !isMedicine(r)); };
export const heldTill = at => { const q = quiet(); return Boolean(q && at >= q.from - 6e4 && at <= q.until + 6e4); };
setHeld(isHeld, heldTill);

// Najbliższy dzwonek zapisanego powiadomienia wtyczki.
const next = (s, now) => s?.at ? new Date(s.at).getTime() : s?.on?.hour === undefined ? 0 : nextAt({ times: [`${String(s.on.hour).padStart(2, '0')}:${String(s.on.minute ?? 0).padStart(2, '0')}`], ...(s.on.weekday ? { days: [s.on.weekday - 1] } : {}), ...(s.on.day ? { monthday: s.on.day } : {}) }, now) ?? 0;
// pending: powiadomienia czekające w telefonie. Zwraca nowe godziny: [{ id, at }]. until = 0 oznacza koniec ciszy, czyli powrót do właściwych godzin.
// Godziny liczę zawsze od właściwych terminów i początku ciszy, więc wynik jest ten sam po ponownym uruchomieniu i po przedłużeniu ciszy.
const group = (pending, reminders, q) => {
  const groups = new Map(), single = [];
  for (const n of pending) {
    const at = next(n.schedule, q.from); if (!(at > q.from)) continue;
    if (n.id === FIXED || n.id === WEEKLY) { single.push({ id: n.id, at }); continue; }
    if (n.id >= MEETING && n.id < MEETING + 100) { single.push({ id: n.id, at, meeting: true }); continue; }
    const r = reminders.find(x => x.nids?.includes(n.id)); if (!r || isMedicine(r) || (r.made ?? 0) > q.from) continue;
    if (r.repeat) single.push({ id: n.id, at }); else groups.set(r.id, [...(groups.get(r.id) ?? []), { id: n.id, at }]);
  }
  return [...single.map(x => [x]), ...groups.values()].map(g => ({ g, first: Math.min(...g.map(x => x.at)) }));
};
export function shifts(pending, reminders, q, now) {
  return group(pending, reminders, q).filter(x => x.first < q.until).flatMap(({ g, first }) => g[0].meeting ? first > now ? [{ id: g[0].id, at: 0 }] : [] : g.map(x => ({ id: x.id, at: x.at + q.until - first }))); // o spotkaniu mówię w podsumowaniu, ponowienia zachowują odstępy
}
// Powrót: to, co minęło, dzwoni za chwilę, reszta o swojej porze. keep: nowy, wcześniejszy koniec ciszy; do niego nic nie ruszam.
export function returns(pending, reminders, q, now, keep = 0) {
  return group(pending, reminders, q).filter(x => x.first < q.until && x.first >= keep).flatMap(({ g, first }) => first > now ? g : g[0].meeting ? [] : g.map(x => ({ id: x.id, at: x.at + now + 1500 - first }))).map(({ id, at }) => ({ id, at }));
}
const pending = async () => (await (await import('@capacitor/local-notifications')).LocalNotifications.getPending()).notifications;
let job = Promise.resolve();
const line = f => (job = job.catch(() => {}).then(f));
// Także po synchronizacji i zmianach w przypomnieniach: liczę od właściwych godzin, więc można powtarzać.
export const holdNative = () => line(async () => { const now = Date.now(), q = quietOn(now); if (isNative && q) await Assistant.quietAlarms({ until: q.until, items: shifts(await pending(), allReminders(), q, now), note: note(q) }); });
const clock = at => new Intl.DateTimeFormat('pl', { hour: 'numeric', minute: '2-digit' }).format(at);
const note = q => q.meetings?.length ? `W tym czasie w kalendarzu: ${q.meetings.map(m => `${m.title}, ${clock(m.at)}`).join('; ')}.` : '';
export async function startQuiet(until, events = []) {
  const from = Date.now(), old = quietOn(from), meetings = events.filter(e => !e.allDay && !e.free).map(e => ({ title: e.title, at: new Date(e.start).getTime() })).filter(e => e.at > from && e.at < until + 18e5);
  if (old && until < old.until) await line(() => restore(old, until)); store.set('quiet', { from: old?.from ?? from, until, meetings }); await holdNative();
}
async function restore(q, keep) { if (isNative) await Assistant.quietAlarms({ until: 0, items: returns(await pending(), allReminders(), q, Date.now(), keep), note: '' }); }
export async function stopQuiet() { const q = quietOn(); if (!q) return null; const now = Date.now(); await line(() => restore(q)); store.set('quiet', { ...q, until: now, told: true }); return missed(now); }
// Co minęło podczas ostatniej ciszy i czeka na potwierdzenie.
export function missed(now = Date.now()) {
  const q = quiet(); if (!q) return null;
  const rem = allReminders().map(r => ({ r, at: waitingSince(r, now) ?? (r.at <= now ? r.at : null) })).filter(x => x.at && x.at >= q.from && x.at <= Math.min(q.until, now) && !((x.r.made ?? 0) > q.from) && !isMedicine(x.r)).map(x => ({ title: x.r.text, at: x.at, id: x.r.id }));
  return { on: q.until > now, until: q.until, items: [...rem, ...(q.meetings ?? []).filter(m => m.at <= now).map(m => ({ ...m, meeting: true }))].sort((a, b) => a.at - b.at) };
}
export const tellMissed = m => !m?.items.length ? 'Nic Cię nie ominęło.' : `Ominęło Cię: ${m.items.map(i => `${i.title}, ${clock(i.at)}`).join('; ')}.`;
// Koniec ciszy, gdy Miko jest włączony: jedno krótkie podsumowanie.
export function watchQuiet(tell) {
  let had = Boolean(quiet() && !quiet().told); setInterval(() => { const q = quiet(), now = Date.now(); if (q && q.until > now) { had = true; return; } if (!had || !q || q.told) return; had = false; store.set('quiet', { ...q, told: true }); tell(missed(now)); }, 2000);
}
