// Poranny skrót o wybranej godzinie. Na komputerze i w przeglądarce Miko mówi go sam, a w telefonie powiadomienie otwiera skrót jednym dotknięciem. Bez AI.
import { settings, saveSettings, store } from './settings.js';
import { isNative, desktop, Assistant } from './native.js';
import { localDate } from './skills/util.js';
const ID = 1899999998, LATE = 3 * 36e5, native = () => import('@capacitor/local-notifications');
export const isDue = (time, done, now = new Date()) => { if (!/^\d\d:\d\d$/.test(time ?? '') || done === localDate(now)) return false; const [h, m] = time.split(':').map(Number), at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m), late = now - at; return late >= 0 && late < LATE; };
export async function setMorning(time) {
  if (isNative) {
    const { LocalNotifications: N } = await native(); await N.cancel({ notifications: [{ id: ID }] });
    if (time) {
      if ((await N.requestPermissions()).display !== 'granted') throw new Error('Bez zgody na powiadomienia nie obudzę Cię skrótem. Włącz je dla Mika w ustawieniach telefonu.');
      await Assistant.reminderChannels(); const [hour, minute] = time.split(':').map(Number);
      await N.schedule({ notifications: [{ id: ID, title: 'Skrót dnia gotowy', body: 'Dotknij, a opowiem Ci o pogodzie, planach i zadaniach.', channelId: 'miko-dzwiek', sound: 'miko_przypomnienie.ogg', schedule: { on: { hour, minute }, allowWhileIdle: true }, extra: { morning: true } }] });
    }
  }
  if (time && isDue(time, null)) store.set('morning-done', localDate(new Date())); // dziś ta godzina już była
  saveSettings({ morning: time || '' });
}
export function watchMorning({ idle, tell }) {
  if (isNative) return;
  setInterval(() => { if (!isDue(settings.morning, store.get('morning-done')) || !idle()) return; store.set('morning-done', localDate(new Date())); desktop?.notify('Skrót dnia gotowy.'); tell(); }, 15000);
}
