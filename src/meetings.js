// Spotkania z kalendarza: lista na dziś i powiadomienia pół godziny wcześniej. Telefon planuje je na tydzień naprzód, a na komputerze pilnuje ich działający Miko.
import { store } from './settings.js';
import { isNative, desktop, Assistant } from './native.js';
import { loadEvents, canRead } from './skills/calendar.js';
import { channel } from './reminders.js';
import { quietOn } from './quiet.js';
import { addDays, plural } from './skills/util.js';
const FIRST = 1900000000, MAX = 40, AHEAD = 30 * 6e4;
export const meetingsOn = () => Boolean(isNative || desktop) && store.get('meetings-on', false);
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
  const on = meetingsOn() && await canRead(), now = new Date(), plan = on ? planMeetings((await loadEvents(now, addDays(now, 7))).events, Math.max(now.getTime(), quietOn()?.until ?? 0)) : [];
  if (old.length) await N.cancel({ notifications: old });
  if (plan.length) await Assistant.reminderChannels();
  if (plan.length) await N.schedule({ notifications: plan.map(p => ({ id: p.id, title: 'Za pół godziny', body: p.title, channelId: channel(), sound: 'miko_przypomnienie.ogg', schedule: { at: new Date(p.at), allowWhileIdle: true }, extra: { meeting: true } })) });
}));
// Komputer: wczytuję tydzień co 10 minut, widżet i przypomnienia korzystają z tej samej listy.
let week = [];
export const weekEvents = () => week;
export const dueMeetings = (events, now, rang = []) => events.filter(e => !e.allDay && !e.free).map(e => ({ title: e.title, at: new Date(e.start).getTime(), key: `${e.start}|${e.title}` })).filter(e => e.at > now && e.at - AHEAD <= now && !rang.includes(e.key));
export function watchMeetings({ onDue, onData }) {
  if (!desktop) return { load() {} };
  const load = async () => {
    try { week = await canRead() ? (await loadEvents(new Date(), addDays(new Date(), 7))).events : []; onData(); } catch (e) { if (navigator.onLine) console.warn(e); } // bez sieci zostaje poprzednia lista
  };
  setInterval(load, 10 * 6e4); setTimeout(load, 1500); addEventListener('online', load);
  setInterval(() => {
    if (!meetingsOn()) return; const now = Date.now(), rang = store.get('meetings-rang', []), due = dueMeetings(week, now, rang); if (!due.length) return;
    if (quietOn(now)) return store.set('meetings-rang', [...rang, ...new Set(due.map(e => e.key))].slice(-60)); // cisza: powiem o nich na końcu
    const text = due.map(e => { const m = Math.max(1, Math.round((e.at - now) / 6e4)); return `Za ${m} ${plural(m, 'minutę', 'minuty', 'minut')}: ${e.title}`; }).join('. ');
    if (onDue(text) === false) return; // otwarte jest inne przypomnienie, spróbuję za chwilę
    store.set('meetings-rang', [...rang, ...new Set(due.map(e => e.key))].slice(-60)); desktop.notify(text);
  }, 5000);
  return { load };
}
export async function setMeetings(on) {
  if (on && desktop) { if (!await canRead()) throw new Error('Najpierw połącz Kalendarz Google w ustawieniach, w części „Konto Google”.'); }
  else if (on) {
    await loadEvents(new Date(), addDays(new Date(), 1)); // prosi o zgodę na kalendarz
    const { LocalNotifications: N } = await import('@capacitor/local-notifications');
    if ((await N.requestPermissions()).display !== 'granted') throw new Error('Bez zgody na powiadomienia nie mogę przypominać. Włącz je dla Mika w ustawieniach telefonu.');
  }
  store.set('meetings-on', on); await refreshMeetings();
}
export async function upcomingEvents(days) { return await canRead() ? (await loadEvents(new Date(), addDays(new Date(), days))).events : null; }
