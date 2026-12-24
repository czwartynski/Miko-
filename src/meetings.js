// Spotkania z kalendarza telefonu: lista na dziś i powiadomienia pół godziny wcześniej (na tydzień naprzód, odświeżane przy otwarciu Mika).
import { store } from './settings.js';
import { isNative, Assistant } from './native.js';
import { loadEvents, canRead } from './skills/calendar.js';
import { channel } from './reminders.js';
import { addDays } from './skills/util.js';
const FIRST = 1900000000, MAX = 40, AHEAD = 30 * 6e4;
export const meetingsOn = () => isNative && store.get('meetings-on', false);
export async function todayEvents() {
  if (!await canRead()) return null;
  const now = new Date(); return (await loadEvents(now, addDays(now, 1))).events;
}
export const planMeetings = (events, now) => events.filter(e => !e.allDay && !e.free && new Date(e.start).getTime() - AHEAD > now).slice(0, MAX).map((e, i) => ({ id: FIRST + i, at: new Date(e.start).getTime() - AHEAD, title: e.title }));
let busy = Promise.resolve();
export const refreshMeetings = () => (busy = busy.catch(() => {}).then(async () => {
  if (!isNative || store.get('meetings-on') === null) return;
  const { LocalNotifications: N } = await import('@capacitor/local-notifications');
  const old = (await N.getPending()).notifications.filter(n => n.id >= FIRST && n.id < FIRST + MAX).map(n => ({ id: n.id }));
  const on = meetingsOn() && await canRead(), now = new Date(), plan = on ? planMeetings((await loadEvents(now, addDays(now, 7))).events, now.getTime()) : [];
  if (old.length) await N.cancel({ notifications: old });
  if (plan.length) await Assistant.reminderChannels();
  if (plan.length) await N.schedule({ notifications: plan.map(p => ({ id: p.id, title: 'Za pół godziny', body: p.title, channelId: channel(), sound: 'miko_przypomnienie.ogg', schedule: { at: new Date(p.at), allowWhileIdle: true }, extra: { meeting: true } })) });
}));
export async function setMeetings(on) {
  if (on) {
    await loadEvents(new Date(), addDays(new Date(), 1)); // prosi o zgodę na kalendarz
    const { LocalNotifications: N } = await import('@capacitor/local-notifications');
    if ((await N.requestPermissions()).display !== 'granted') throw new Error('Bez zgody na powiadomienia nie mogę przypominać. Włącz je dla Mika w ustawieniach telefonu.');
  }
  store.set('meetings-on', on); await refreshMeetings();
}
export async function upcomingEvents(days) { return await canRead() ? (await loadEvents(new Date(), addDays(new Date(), days))).events : null; }
