// Dane dla widżetu (Android, Windows, Mac): przypomnienia na tydzień naprzód i zadania. Liczy je sam telefon lub komputer, bez AI i sieci.
import { store } from './settings.js';
import { allReminders, nextAt, nameOf, waiting } from './reminders.js';
import { isNative, desktop, Assistant } from './native.js';
export function snapshot(now = Date.now()) {
  const end = now + 7 * 864e5, items = [];
  for (const r of allReminders()) {
    if (!r.repeat) { if (r.at > now && r.at < end) items.push({ at: r.at, text: r.text }); continue; }
    for (let at = nextAt(r.repeat, now), n = 0; at && at < end && n < 30; at = nextAt(r.repeat, at), n++) items.push({ at, text: r.text });
  }
  return { items: items.sort((a, b) => a.at - b.at).slice(0, 80).map(i => ({ at: i.at, text: i.text.slice(0, 80) })), tasks: [...waiting(now).map(r => `Potwierdź: ${nameOf(r)}`), ...store.get('list-zadania', [])].slice(0, 8).map(t => String(t).slice(0, 80)) };
}
export function createWidget({ onCommand, onText }) {
  if (!isNative && !desktop?.widget) return { available: false };
  let timer = null;
  const send = () => {
    const css = getComputedStyle(document.documentElement), colors = Object.fromEntries(['sheet', 'ink', 'soft', 'accent', 'on', 'line'].map(k => [k, css.getPropertyValue(`--${k}`).trim()]));
    if (isNative) Assistant.widgetData({ json: JSON.stringify(snapshot()) }).catch(console.warn); else desktop.widget({ ...snapshot(), colors });
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(send, 400); };
  store.watch(k => { if (k === 'reminders' || k === 'list-zadania' || k === 'settings') soon(); });
  document.addEventListener('visibilitychange', soon); setInterval(send, 30 * 6e4); soon();
  if (isNative) {
    const take = () => Assistant.takeCommand().then(r => { if (r?.text) onText(r.text); else if (r?.command) onCommand(r.command); }).catch(console.warn);
    Assistant.addListener('command', take); take();
  }
  return { available: true, async pin(icon = false) { if (desktop) { desktop.showWidget(icon); return true; } return (await Assistant.widgetPin({ icon })).asked; } };
}
