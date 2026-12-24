// Dane dla widżetu (Android, Windows, Mac): przypomnienia na tydzień naprzód i zadania. Liczy je sam telefon lub komputer, bez AI i sieci.
import { store } from './settings.js';
import { allReminders, nextAt, prevAt, nameOf, waiting } from './reminders.js';
import { signedIn } from './account.js';
import { replay, running } from './work.js';
import { isNative, desktop, Assistant } from './native.js';
import { weekEvents } from './meetings.js';
export function snapshot(now = Date.now()) {
  const end = now + 7 * 864e5, items = [];
  for (const r of allReminders()) {
    if (!r.repeat) { if (r.at > now && r.at < end) items.push({ at: r.at, text: r.text }); continue; }
    for (let at = nextAt(r.repeat, now), n = 0; at && at < end && n < 30; at = nextAt(r.repeat, at), n++) items.push({ at, text: r.text });
  }
  for (const e of weekEvents()) { const at = new Date(e.start).getTime(); if (!e.allDay && at > now && at < end) items.push({ at, text: e.title }); } // tylko komputer, telefon czyta kalendarz sam
  return { work: running()?.from ?? 0, items: items.sort((a, b) => a.at - b.at).slice(0, 80).map(i => ({ at: i.at, text: i.text.slice(0, 80) })), tasks: [...waiting(now).map(r => `Potwierdź: ${nameOf(r)}`), ...store.get('list-zadania', [])].slice(0, 8).map(t => String(t).slice(0, 80)) };
}
// Dla telefonu: terminy na tydzień, żeby po dzwonku sprawdził przy zamkniętym Miku, czy „Zrobione” nie padło na innym urządzeniu (DoneWatch.java).
export function watchList(now = Date.now()) {
  if (!signedIn()) return [];
  const old = now - 95 * 6e4, end = now + 7 * 864e5, out = [];
  for (const r of allReminders().filter(x => x.nids?.length)) {
    let times = r.at > old ? [r.at] : [];
    if (r.repeat) { const p = prevAt(r.repeat, now); times = p > old && p > Math.max(r.last ?? 0, r.handled ?? 0) ? [p] : []; for (let at = nextAt(r.repeat, now); at && at < end && times.length < 40; at = nextAt(r.repeat, at)) times.push(at); }
    if (times.length) out.push({ id: r.id, nids: r.nids, repeat: Boolean(r.repeat), times });
  }
  return out;
}
export function createWidget({ onCommand, onText }) {
  if (!isNative && !desktop?.widget) return { available: false };
  let timer = null;
  // Start i Stop z widżetu: najpierw zapisuję, potem potwierdzam, więc przerwanie w połowie niczego nie gubi.
  const pull = async () => { const { events } = await Assistant.workEvents(); if (events?.length) { replay(events); await Assistant.workDone({ n: events.length }); } };
  const send = async () => {
    if (isNative) await (navigator.locks ? navigator.locks.request('miko-praca', pull) : pull()).catch(console.warn);
    const css = getComputedStyle(document.documentElement), colors = Object.fromEntries(['sheet', 'ink', 'soft', 'accent', 'on', 'line'].map(k => [k, css.getPropertyValue(`--${k}`).trim()]));
    if (isNative) Assistant.widgetData({ json: JSON.stringify({ ...snapshot(), watch: watchList() }) }).catch(console.warn); else desktop.widget({ ...snapshot(), colors });
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(send, 400); };
  store.watch(k => { if (k === 'reminders' || k === 'list-zadania' || k === 'settings' || k === 'work-now' || k === 'account' && isNative) soon(); });
  document.addEventListener('visibilitychange', soon); setInterval(send, 30 * 6e4); soon();
  if (isNative) {
    const take = () => Assistant.takeCommand().then(r => { if (r?.text) onText(r.text); else if (r?.command) onCommand(r.command); }).catch(console.warn);
    Assistant.addListener('command', take); take();
  }
  return { available: true, refresh: soon, async pin(icon = false) { if (desktop) { desktop.showWidget(icon); return true; } return (await Assistant.widgetPin({ icon })).asked; } };
}
