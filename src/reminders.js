// Przypomnienia: { id, at, text, noteId?, repeat?, last? }. repeat: { times: ['08:00'], days: [1,3] (0 = niedziela, brak = codziennie), monthday }.
// W APK to powiadomienia Androida (powtarzają się same, także po restarcie), gdzie indziej działają przy włączonej aplikacji.
import { store } from './settings.js';
import { isNative, desktop } from './native.js';
// Zwracam moduł, nie samą wtyczkę: jej proxy ma pozorne "then" i zawiesiłoby await.
const native = () => import('@capacitor/local-notifications');
export const allReminders = () => store.get('reminders', []);
const save = list => { if (!store.set('reminders', list)) throw new Error('Nie mogę zapisać przypomnienia.'); };
const patch = (id, p) => save(allReminders().map(r => r.id === id ? { ...r, ...p } : r));

export function nextAt({ times, days, monthday }, from = Date.now()) {
  const d0 = new Date(from), sorted = [...times].sort();
  for (let i = 0; i < 400; i++) {
    const d = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i);
    if (monthday ? d.getDate() !== monthday : days?.length && !days.includes(d.getDay())) continue;
    for (const t of sorted) { const [h, m] = t.split(':').map(Number), at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime(); if (at > from) return at; }
  }
  return null;
}
export const upcoming = () => allReminders().map(r => r.repeat && isNative ? { ...r, at: nextAt(r.repeat) } : r)
  .filter(r => r.repeat || !isNative || r.at > Date.now()).sort((a, b) => a.at - b.at);
export const spoken = text => /^(o|do|w|na) /i.test(text) ? `Przypominam ${text}.` : `Przypominam: ${text}.`;

// Jedno przypomnienie cykliczne to kilka powiadomień: po jednym na każdą godzinę i dzień tygodnia.
const slots = ({ times, days, monthday }) => times.flatMap(t => {
  const [hour, minute] = t.split(':').map(Number);
  return monthday ? [{ day: monthday, hour, minute }] : days?.length && days.length < 7 ? days.map(d => ({ weekday: d + 1, hour, minute })) : [{ hour, minute }];
});
const newId = () => Math.floor(Math.random() * 2 ** 31);
async function cancelNative(r) {
  await (await native()).LocalNotifications.cancel({ notifications: (r.nids ?? [r.id]).map(id => ({ id })) });
}
export async function addReminder({ at, text, noteId, repeat }) {
  const r = { id: newId(), at: repeat ? nextAt(repeat) : at, text, noteId, repeat };
  if (!r.at) throw new Error('Nie znalazłem żadnego terminu dla tego przypomnienia.');
  if (isNative) {
    const { LocalNotifications: N } = await native();
    if ((await N.requestPermissions()).display !== 'granted') throw new Error('Bez zgody na powiadomienia nie mogę przypominać. Włącz je dla Mika w ustawieniach telefonu.');
    await N.createChannel({ id: 'przypomnienia', name: 'Przypomnienia', importance: 5, visibility: 0, vibration: true });
    const plan = repeat ? slots(repeat).map(on => ({ on, allowWhileIdle: true })) : [{ at: new Date(at), allowWhileIdle: true }];
    r.nids = plan.map((_, i) => i ? newId() : r.id);
    await N.schedule({ notifications: plan.map((schedule, i) => ({ id: r.nids[i], title: 'Miko przypomina', body: text, channelId: 'przypomnienia', actionTypeId: 'przypomnienie', schedule, extra: { noteId, rid: r.id } })) });
  } else if (!desktop && globalThis.Notification?.permission === 'default') Notification.requestPermission().catch(() => {});
  save([...allReminders().filter(x => x.repeat || !isNative || x.at > Date.now()), r]);
  return r;
}
export async function removeReminder(id) {
  const r = allReminders().find(x => x.id === id); if (!r) return;
  if (isNative) await cancelNative(r);
  save(allReminders().filter(x => x.id !== id));
}
export const markDone = id => patch(id, { last: Date.now() });
export const snooze = (text, noteId, minutes = 10) => addReminder({ at: Date.now() + minutes * 6e4, text, noteId });

// onDue({ text, body, noteId, ids }): czas minął; onOpen(noteId, text): dotknięcie powiadomienia w telefonie.
export async function watchReminders({ onDue, onOpen }) {
  if (isNative) {
    const { LocalNotifications: N } = await native();
    await N.registerActionTypes({ types: [{ id: 'przypomnienie', actions: [{ id: 'done', title: 'Zrobione' }, { id: 'snooze', title: 'Za 10 minut' }] }] });
    N.addListener('localNotificationReceived', n => onDue({ text: spoken(n.body), body: n.body, noteId: n.extra?.noteId, ids: [n.extra?.rid] }));
    N.addListener('localNotificationActionPerformed', ({ actionId, notification: n }) => {
      if (actionId === 'done') { markDone(n.extra?.rid); return onOpen(null, 'Super, odhaczone.'); }
      if (actionId === 'snooze') return snooze(n.body, n.extra?.noteId).then(() => onOpen(null, 'Przypomnę za 10 minut.'), console.warn);
      onOpen(n.extra?.noteId, spoken(n.body));
    });
    return;
  }
  setInterval(async () => {
    const now = Date.now(), due = allReminders().filter(r => r.at <= now); if (!due.length) return;
    save(allReminders().filter(r => r.repeat || r.at > now).map(r => r.at <= now ? { ...r, at: nextAt(r.repeat, now) } : r));
    const text = due.map(r => `${now - r.at > 6e5 ? 'Spóźnione, bo byłem zamknięty. ' : ''}${spoken(r.text)}`).join(' '), body = due.map(r => r.text).join(', ');
    desktop?.notify(body);
    if (document.hidden && globalThis.Notification?.permission === 'granted') (await navigator.serviceWorker?.getRegistration())?.showNotification('Miko przypomina', { body, icon: './icon-192.png' }).catch(() => {});
    onDue({ text, body, noteId: due.find(r => r.noteId)?.noteId, ids: due.map(r => r.id) });
  }, 3000);
}
