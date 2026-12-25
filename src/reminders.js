// Przypomnienia: { id, at, text, noteId?, repeat?, last?, link? }. link: { k: 'bill' | 'car', id, key } wskazuje rachunek albo wpis o aucie. repeat: { times: ['08:00'], days: [1,3] (0 = niedziela, brak = codziennie), monthday }.
// W APK to powiadomienia Androida (powtarzają się same, także po restarcie), gdzie indziej działają przy włączonej aplikacji.
import { store } from './settings.js';
import { isNative, desktop, Assistant } from './native.js';
import { localDate } from './skills/util.js';
// Zwracam moduł, nie samą wtyczkę: jej proxy ma pozorne "then" i zawiesiłoby await.
const native = () => import('@capacitor/local-notifications');
export const loud = () => store.get('rem-loud', false);
export const channel = () => loud() ? 'miko-budzik' : 'miko-dzwiek';
export const allReminders = () => store.get('reminders', []);
let held = () => false, wasQuiet = () => false; export const setHeld = (f, g) => { held = f; wasQuiet = g; }; // cisza (quiet.js)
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
const WEEK = 7 * 864e5, NAG = 30 * 6e4, NAGS = 2; // niepotwierdzone przypominam jeszcze dwa razy co pół godziny
export const upcoming = () => allReminders().map(r => r.repeat ? { ...r, at: nextAt(r.repeat) } : r).filter(r => r.at > Date.now()).sort((a, b) => a.at - b.at);
export function prevAt({ times, days, monthday }, now = Date.now()) {
  const d0 = new Date(now), sorted = [...times].sort().reverse();
  for (let i = 0; i < 8; i++) {
    const d = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - i);
    if (monthday ? d.getDate() !== monthday : days?.length && !days.includes(d.getDay())) continue;
    for (const t of sorted) { const [h, m] = t.split(':').map(Number), at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime(); if (at <= now) return at; }
  }
  return null;
}
// Kiedy minął termin, którego nikt nie potwierdził; null = nic nie czeka. Wpisy sprzed tej funkcji (bez made) pomijam.
export function waitingSince(r, now = Date.now()) {
  if (!r.repeat) return r.made && r.at <= now && r.at > now - WEEK ? r.at : null;
  const seen = Math.max(r.last ?? 0, r.handled ?? 0, r.made ?? 0), at = seen ? prevAt(r.repeat, now) : null;
  return at > seen ? at : null;
}
export const waiting = (now = Date.now()) => allReminders().map(r => ({ ...r, since: waitingSince(r, now) })).filter(r => r.since).sort((a, b) => b.since - a.since);
// Potwierdzone, odłożone albo usunięte, też na innym urządzeniu. Minuta zapasu na różnicę zegarów.
export function settled(id, now = Date.now()) {
  const r = allReminders().find(x => x.id === id); if (!r) return true;
  return r.repeat ? Math.max(r.last ?? 0, r.handled ?? 0) >= (prevAt(r.repeat, now) ?? 0) - 6e4 : r.at > now;
}
const keep = (r, now = Date.now()) => r.repeat || r.at > now || (r.made && r.at > now - WEEK);
export const nameOf = r => /^o /i.test(r.text) ? `przypomnienie ${r.text}` : r.text;
export const spoken = text => /^(o|do|w|na) /i.test(text) ? `Przypominam ${text}.` : `Przypominam: ${text}.`;

// Jedno przypomnienie cykliczne to kilka powiadomień: po jednym na każdą godzinę i dzień tygodnia.
const slots = ({ times, days, monthday }) => times.flatMap(t => {
  const [hour, minute] = t.split(':').map(Number);
  return monthday ? [{ day: monthday, hour, minute }] : days?.length && days.length < 7 ? days.map(d => ({ weekday: d + 1, hour, minute })) : [{ hour, minute }];
});
const newId = () => Math.floor(Math.random() * 2 ** 31);
async function cancelNative(r) {
  if (r.nids && !r.nids.length) return;
  await (await native()).LocalNotifications.cancel({ notifications: (r.nids ?? [r.id]).map(id => ({ id })) });
}
async function clearTray(r) { // powiadomienie, które już zadzwoniło
  if (isNative && r?.nids?.length) try { await (await native()).LocalNotifications.removeDeliveredNotifications({ notifications: r.nids.map(id => ({ id })) }); } catch (e) { console.warn(e); }
}
async function schedule(r, ask = true) {
  const { LocalNotifications: N } = await native();
  if ((await (ask ? N.requestPermissions() : N.checkPermissions())).display !== 'granted') throw new Error('Bez zgody na powiadomienia nie mogę przypominać. Włącz je dla Mika w ustawieniach telefonu.');
  await Assistant.reminderChannels();
  const plan = r.repeat ? slots(r.repeat).map(on => ({ on, allowWhileIdle: true })) : Array.from({ length: NAGS + 1 }, (_, i) => ({ at: new Date(r.at + i * NAG), allowWhileIdle: true })).filter(s => s.at > Date.now());
  if (!plan.length) return [];
  const nids = plan.map((_, i) => i ? newId() : r.id);
  await N.schedule({ notifications: plan.map((schedule, i) => ({ id: nids[i], title: !r.repeat && schedule.at - r.at > 0 ? 'Miko pilnuje' : 'Miko przypomina', body: r.text, channelId: channel(), sound: 'miko_przypomnienie.ogg', actionTypeId: r.link?.k === 'bill' ? 'rachunek' : 'przypomnienie', schedule, extra: { noteId: r.noteId, rid: r.id } })) });
  return nids;
}
// Już zaplanowane powiadomienia trzeba ustawić od nowa, gdy zmienia się dźwięk (także po aktualizacji ze starszej wersji).
export async function moveChannel() {
  if (!isNative || wasQuiet(Date.now())) return; // w ciszy godziny są przesunięte, zrobię to przy następnym otwarciu
  const to = channel();
  for (const r of allReminders().filter(x => x.nids?.length && x.ch !== to && (x.repeat || x.at + NAGS * NAG > Date.now()))) {
    const { LocalNotifications: N } = await native(); if ((await N.checkPermissions()).display !== 'granted') return;
    await cancelNative(r); let nids = []; try { nids = await schedule(r, false); } catch (e) { console.warn(e); } patch(r.id, { nids, ch: to });
  }
}
export async function setLoud(on) { store.set('rem-loud', on); await moveChannel(); }
// Próba: zwykłe powiadomienie za 10 sekund, żeby sprawdzić dźwięk przy zamkniętej aplikacji.
export async function testSound() {
  const { LocalNotifications: N } = await native();
  if ((await N.requestPermissions()).display !== 'granted') return 'off';
  await Assistant.reminderChannels(); const { why } = await Assistant.reminderState({ loud: loud() });
  await N.schedule({ notifications: [{ id: 1899999999, title: 'Miko przypomina', body: 'To tylko próba dźwięku.', channelId: channel(), sound: 'miko_przypomnienie.ogg', schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true }, extra: { test: true } }] });
  return why;
}
export async function addReminder({ id, at, text, noteId, repeat, of, habit, link }) {
  const r = { id: id ?? newId(), at: repeat ? nextAt(repeat) : at, text, noteId, repeat, made: Date.now(), ...(of ? { of } : {}), ...(link ? { link } : {}), ...(habit ? { habit: true, log: [] } : {}) };
  if (!r.at) throw new Error('Nie znalazłem żadnego terminu dla tego przypomnienia.');
  if (isNative) { r.nids = await schedule(r); r.ch = channel(); }
  else if (!desktop && globalThis.Notification?.permission === 'default') Notification.requestPermission().catch(() => {});
  save([...allReminders().filter(x => keep(x)), r]);
  return r;
}
// Przypomnienie z innego urządzenia. Zapisuję je także bez zgody na powiadomienia, żeby nie zniknęło wszędzie; nids: [] znaczy „jeszcze nie ustawione”.
export async function putReminder(r) {
  const next = { ...r, at: r.repeat ? nextAt(r.repeat) : r.at }; if (!next.at || !keep(next)) return;
  const old = allReminders().find(x => x.id === r.id);
  if (old && old.at === next.at) Object.assign(next, { rang: old.rang, nags: old.nags });
  if (!next.repeat && next.at <= Date.now()) { // dzwoniło już na innym urządzeniu: tu tylko czeka na potwierdzenie
    if (isNative) next.nids = old?.nids ?? [next.id];
    next.rang ??= Date.now(); next.nags ??= NAGS; save([...allReminders().filter(x => x.id !== r.id), next]); return;
  }
  if (isNative) {
    const same = old?.nids?.length && ['at', 'text', 'noteId'].every(k => (r.repeat && k === 'at') || old[k] === r[k]) && JSON.stringify(old.repeat) === JSON.stringify(r.repeat);
    if (same) { next.nids = old.nids; next.ch = old.ch; } else { if (old) await cancelNative(old); try { next.nids = await schedule(next); next.ch = channel(); } catch (e) { console.warn(e); next.nids = []; } }
  }
  save([...allReminders().filter(x => x.id !== r.id), next]); if (old && settled(r.id)) await clearTray(old);
}
export async function retryNative() {
  if (isNative) for (const r of allReminders().filter(x => x.nids && !x.nids.length && (x.repeat || x.at > Date.now()))) { try { const nids = await schedule(r, false); patch(r.id, { nids, ch: channel() }); } catch { return; } }
}
export async function removeReminder(id) {
  const r = allReminders().find(x => x.id === id); if (!r) return;
  if (isNative) { await cancelNative(r); await clearTray(r); }
  save(allReminders().filter(x => x.id !== id));
}
// Zrobione: jednorazowe znika (także z innych urządzeń), cykliczne zapamiętuje datę i czeka na następny termin.
// Rachunki i leki dopisują się do doneHooks: (przypomnienie, potwierdzony cykliczny wpis) => zdanie dla użytkownika albo nic. Hak działa tylko tam, gdzie kliknięto.
export const doneHooks = [];
export async function markDone(id) {
  const r = allReminders().find(x => x.id === id); if (!r) return ''; const open = !r.repeat || waitingSince(r);
  await confirm(r, id); if (!open) return '';
  const out = []; for (const f of doneHooks) try { out.push(await f(r)); } catch (e) { console.warn(e); out.push(e.message); } return out.filter(Boolean).join(' ');
}
async function confirm(r, id) {
  if (r.repeat) { if (r.habit) tickHabit(id, true); else patch(id, { last: Date.now() }); return clearTray(r); }
  await removeReminder(id); if (r.of) { if (allReminders().find(x => x.id === r.of)?.habit) tickHabit(r.of, true); else patch(r.of, { last: Date.now() }); }
}
// Nawyk: zapisuję dzień w dzienniku (ostatni rok). Odznaczenie cofa tylko dzisiaj.
export function tickHabit(id, on, day = localDate(new Date())) {
  const r = allReminders().find(x => x.id === id); if (!r) return; const log = (r.log ?? []).filter(d => d !== day); if (on) log.push(day);
  patch(id, { log: log.sort().slice(-366), last: on ? Date.now() : undefined });
}
// Odłożenie: jednorazowe dostaje nowy termin, z cyklicznego przesuwa się tylko ta jedna dawka.
export async function moveReminder(id, at) {
  if (!(at > Date.now())) throw new Error('Ta godzina już minęła. Podaj późniejszą.');
  const r = allReminders().find(x => x.id === id); if (!r) throw new Error('Nie mam już tego przypomnienia.');
  if (r.repeat) {
    const early = !waitingSince(r), n = await addReminder({ at, text: r.text, noteId: r.noteId, of: id });
    await clearTray(r); patch(id, { handled: early && !isNative ? r.at : Date.now(), ...(early && !isNative ? { at: nextAt(r.repeat, r.at) } : {}) });
    return { ...n, also: early && isNative };
  }
  const next = { ...r, at, made: Date.now() }; delete next.rang; delete next.nags; delete next.nids;
  if (isNative) { await cancelNative(r); await clearTray(r); next.nids = await schedule(next); next.ch = channel(); }
  save(allReminders().map(x => x.id === id ? next : x)); return next;
}

// onDue({ text, body, noteId, ids }): czas minął; onOpen(text): odpowiedź na przycisk w powiadomieniu telefonu.
export async function watchReminders({ onDue, onOpen, onMorning, onWeekly }) {
  if (isNative) {
    const { LocalNotifications: N } = await native();
    await N.registerActionTypes({ types: [['przypomnienie', 'Zrobione'], ['rachunek', 'Zapłacone']].map(([id, title]) => ({ id, actions: [{ id: 'done', title }, { id: 'snooze', title: 'Za 10 minut' }, { id: 'hour', title: 'Za godzinę' }] })) });
    const due = (n, quiet) => onDue(n.extra?.test ? { text: 'To tylko próba dźwięku.', ids: [], quiet } : n.extra?.meeting ? { text: `Za pół godziny: ${n.body}.`, ids: [], quiet } : { text: spoken(n.body), noteId: n.extra?.noteId, ids: [n.extra?.rid], quiet });
    N.addListener('localNotificationReceived', n => n.extra?.morning ? onMorning?.() : n.extra?.weekly ? onWeekly?.() : due(n));
    N.addListener('localNotificationActionPerformed', ({ actionId, notification: n }) => {
      if (n.extra?.morning) return onMorning?.(); if (n.extra?.weekly) return onWeekly?.();
      if (actionId === 'done') return markDone(n.extra?.rid).then(t => onOpen(`Super, odhaczone.${t ? ` ${t}` : ''}`), console.warn);
      if (actionId === 'snooze' || actionId === 'hour') return moveReminder(n.extra?.rid, Date.now() + (actionId === 'hour' ? 60 : 10) * 6e4).then(() => onOpen(actionId === 'hour' ? 'Przypomnę za godzinę.' : 'Przypomnę za 10 minut.'), e => onOpen(e.message));
      due(n, true);
    });
    return;
  }
  setInterval(async () => {
    const now = Date.now(), all = allReminders(), fresh = r => r.at <= now && !(r.rang >= r.at), nag = r => !fresh(r) && r.rang && (r.nags ?? 0) < NAGS && now - r.rang >= NAG && waitingSince(r, now);
    const due = all.filter(r => (fresh(r) || nag(r)) && !held(r, now)); if (!due.length) return;
    const again = new Set(due.filter(r => !fresh(r)).map(r => r.id)), hit = new Set(due.map(r => r.id));
    save(all.filter(r => keep(r, now) || hit.has(r.id)).map(r => !hit.has(r.id) ? r : { ...r, rang: now, nags: again.has(r.id) ? (r.nags ?? 0) + 1 : 0, ...(r.repeat && r.at <= now ? { at: nextAt(r.repeat, now) } : {}) }));
    const text = due.map(r => `${again.has(r.id) ? 'Jeszcze niepotwierdzone. ' : now - r.at > 5000 && wasQuiet(r.at) ? 'Czekało na koniec ciszy. ' : now - r.at > 6e5 ? 'Spóźnione, bo byłem zamknięty. ' : ''}${spoken(r.text)}`).join(' '), body = due.map(r => r.text).join(', ');
    desktop?.notify(body);
    if (document.hidden && globalThis.Notification?.permission === 'granted') (await navigator.serviceWorker?.getRegistration())?.showNotification('Miko przypomina', { body, icon: './icon-192.png' }).catch(() => {});
    onDue({ text, body, noteId: due.find(r => r.noteId)?.noteId, ids: due.map(r => r.id) });
  }, 3000);
}
