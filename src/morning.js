// Poranny skrót i podsumowanie tygodnia o wybranej godzinie. Na komputerze i w przeglądarce Miko mówi je sam, a w telefonie powiadomienie otwiera je jednym dotknięciem. Bez AI.
import { settings, saveSettings, store } from './settings.js';
import { isNative, desktop, Assistant } from './native.js';
import { localDate } from './skills/util.js';
const ID = 1899999998, WEEK = 1899999996, LATE = 3 * 36e5, native = () => import('@capacitor/local-notifications');
export const isDue = (time, done, now = new Date(), day = null) => { if (!/^\d\d:\d\d$/.test(time ?? '') || done === localDate(now) || (day !== null && now.getDay() !== day)) return false; const [h, m] = time.split(':').map(Number), at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m), late = now - at; return late >= 0 && late < LATE; };
async function plan(id, on, title, body, extra) {
  if (!isNative) return; const { LocalNotifications: N } = await native(); await N.cancel({ notifications: [{ id }] }); if (!on) return;
  if ((await N.requestPermissions()).display !== 'granted') throw new Error('Bez zgody na powiadomienia nie dam Ci znać o tej godzinie. Włącz je dla Mika w ustawieniach telefonu.');
  await Assistant.reminderChannels(); await N.schedule({ notifications: [{ id, title, body, channelId: 'miko-dzwiek', sound: 'miko_przypomnienie.ogg', schedule: { on, allowWhileIdle: true }, extra }] });
}
const clock = time => { const [hour, minute] = time.split(':').map(Number); return { hour, minute }; };
export async function setMorning(time) {
  await plan(ID, time && clock(time), 'Skrót dnia gotowy', 'Dotknij, a opowiem Ci o pogodzie, planach i zadaniach.', { morning: true });
  if (time && isDue(time, null)) store.set('morning-done', localDate(new Date())); // dziś ta godzina już była
  saveSettings({ morning: time || '' });
}
export async function setWeekly(time, day = settings.weeklyDay) { // day: 0 to niedziela
  await plan(WEEK, time && { weekday: day + 1, ...clock(time) }, 'Podsumowanie tygodnia gotowe', 'Dotknij, a opowiem Ci, co Cię czeka i jak minął tydzień.', { weekly: true });
  if (time && isDue(time, null, new Date(), day)) store.set('weekly-done', localDate(new Date()));
  saveSettings({ weekly: time || '', weeklyDay: day });
}
export function watchMorning({ idle, tell, week }) {
  if (isNative) return;
  setInterval(() => {
    if (!idle()) return; const today = localDate(new Date());
    if (isDue(settings.morning, store.get('morning-done'))) { store.set('morning-done', today); desktop?.notify('Skrót dnia gotowy.'); tell(); }
    else if (isDue(settings.weekly, store.get('weekly-done'), new Date(), settings.weeklyDay)) { store.set('weekly-done', today); desktop?.notify('Podsumowanie tygodnia gotowe.'); week(); }
  }, 15000);
}
