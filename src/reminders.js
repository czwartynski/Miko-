// Przypomnienia: { id, at, text, noteId? }. W APK to powiadomienia Androida, w przeglądarce działają przy otwartej aplikacji.
import { store } from './settings.js';
import { isNative, desktop } from './native.js';
// Zwracam moduł, nie samą wtyczkę: jej proxy ma pozorne "then" i zawiesiłoby await.
const native = () => import('@capacitor/local-notifications');
const all = () => store.get('reminders', []);
const save = list => { if (!store.set('reminders', list)) throw new Error('Nie mogę zapisać przypomnienia.'); };
export const upcoming = () => all().filter(r => !isNative || r.at > Date.now()).sort((a, b) => a.at - b.at);
export const spoken = text => /^(o|do|w|na) /i.test(text) ? `Przypominam ${text}.` : `Przypominam: ${text}.`;

export async function addReminder({ at, text, noteId }) {
  const r = { id: Math.floor(Math.random() * 2 ** 31), at, text, noteId };
  if (isNative) {
    const { LocalNotifications: N } = await native();
    if ((await N.requestPermissions()).display !== 'granted') throw new Error('Bez zgody na powiadomienia nie mogę przypominać. Włącz je dla Mika w ustawieniach telefonu.');
    await N.createChannel({ id: 'przypomnienia', name: 'Przypomnienia', importance: 5, visibility: 0, vibration: true });
    await N.schedule({ notifications: [{ id: r.id, title: 'Miko przypomina', body: text, channelId: 'przypomnienia', schedule: { at: new Date(at), allowWhileIdle: true }, extra: { noteId } }] });
  } else if (!desktop && globalThis.Notification?.permission === 'default') Notification.requestPermission().catch(() => {});
  save([...upcoming(), r]);
  return r;
}
export async function removeReminder(id) {
  if (isNative) await (await native()).LocalNotifications.cancel({ notifications: [{ id }] });
  save(all().filter(r => r.id !== id));
}
// onDue(text, noteId): czas minął przy otwartej aplikacji; onOpen(noteId): dotknięcie powiadomienia w telefonie.
export async function watchReminders({ onDue, onOpen }) {
  if (isNative) {
    const { LocalNotifications: N } = await native();
    N.addListener('localNotificationReceived', n => onDue(spoken(n.body), n.extra?.noteId));
    N.addListener('localNotificationActionPerformed', a => onOpen(a.notification.extra?.noteId, spoken(a.notification.body)));
    return;
  }
  setInterval(async () => {
    const now = Date.now(), due = all().filter(r => r.at <= now); if (!due.length) return;
    save(all().filter(r => r.at > now));
    const text = due.map(r => `${now - r.at > 6e5 ? 'Spóźnione, bo byłem zamknięty. ' : ''}${spoken(r.text)}`).join(' ');
    desktop?.notify(due.map(r => r.text).join(', '));
    if (document.hidden && globalThis.Notification?.permission === 'granted') (await navigator.serviceWorker?.getRegistration())?.showNotification('Miko przypomina', { body: due.map(r => r.text).join(', '), icon: './icon-192.png' }).catch(() => {});
    onDue(text, due.find(r => r.noteId)?.noteId);
  }, 3000);
}
