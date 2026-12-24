// Kalendarz Google w samodzielnej PWA: logowanie przez przekierowanie, bo wyskakujące
// okna nie działają w aplikacji zainstalowanej na iPhonie. Dostęp wyłącznie do odczytu.
import { settings, store } from './settings.js';
import { accessToken, calendarOn, calendarWrite } from './account.js';
const SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
export const redirectUri = () => location.origin + location.pathname;
export const googleReady = () => (store.get('google')?.until ?? 0) > Date.now();

export function connectGoogle() {
  const state = crypto.randomUUID();
  store.set('google-state', state);
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: settings.googleClientId, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPE, state,
  });
}
export const disconnectGoogle = () => store.remove('google');

// Po powrocie z Google token jest w adresie po znaku #. Zwraca 'ok', 'error' albo null.
export function finishGoogleLogin() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has('state') || !(h.has('access_token') || h.has('error'))) return null;
  history.replaceState(null, '', location.pathname);
  const expected = store.get('google-state'); store.remove('google-state');
  if (h.has('error') || !expected || h.get('state') !== expected) return 'error';
  store.set('google', { token: h.get('access_token'), until: Date.now() + (Number(h.get('expires_in')) - 60) * 1000 });
  return 'ok';
}
// Dwie drogi: konto Google Mika (komputer i PWA, wszystkie widoczne kalendarze) albo dawne logowanie PWA (tylko kalendarz główny).
export const calendarReady = () => calendarOn() || googleReady();
async function call(path, body, again = true, method = body ? 'POST' : 'GET') {
  const own = calendarOn(), token = own ? await accessToken() : store.get('google')?.token;
  const r = await fetch(`https://www.googleapis.com/calendar/v3/${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}), headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) } });
  if (r.status === 401 && own && again) { await accessToken(true); return call(path, body, false, method); }
  if (r.status === 401) { if (!own) disconnectGoogle(); throw new Error('Logowanie do Google wygasło. Połącz kalendarz ponownie w ustawieniach.'); }
  if (r.ok) return r.status === 204 ? null : r.json();
  const why = (await r.json().catch(() => null))?.error?.errors?.[0]?.reason; console.warn(`Kalendarz Google: ${r.status} ${why ?? ''}`);
  throw new Error(why === 'accessNotConfigured' ? 'W projekcie Google Cloud nie jest włączone Google Calendar API. Włącz je na console.cloud.google.com i zapytaj mnie jeszcze raz.' : why === 'insufficientPermissions' ? 'Nie mam zgody na kalendarz. Wybierz w ustawieniach „Połącz Kalendarz Google”.' : r.status === 404 || r.status === 410 ? 'Tego spotkania nie ma już w kalendarzu.' : r.status === 403 ? 'Google nie pozwala zmienić tego spotkania.' : `Kalendarz Google zwrócił błąd ${r.status}.`);
}
async function pages(path, q) { // do 1000 wpisów
  const out = []; let pageToken;
  for (let n = 0; n < 4; n++) { const d = await call(`${path}?${new URLSearchParams({ ...q, ...(pageToken ? { pageToken } : {}) })}`); out.push(...(d.items ?? [])); pageToken = d.nextPageToken; if (!pageToken) break; }
  return out;
}
const time = d => d.dateTime ? new Date(d.dateTime).toISOString() : d.date;
async function eventsOf(cal, from, to) {
  const tag = { calendar: cal.name, mine: cal.primary }, can = calendarWrite() && /^(owner|writer)$/.test(cal.role ?? '');
  if (cal.busyOnly) { // udostępniono tylko wolny/zajęty
    const c = (await call('freeBusy', { timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: cal.id }] })).calendars?.[cal.id];
    if (!c || c.errors?.length) throw new Error('Ten kalendarz jest niedostępny.');
    return (c.busy ?? []).map(b => ({ title: 'zajęte', start: time({ dateTime: b.start }), end: time({ dateTime: b.end }), allDay: false, free: false, ...tag }));
  }
  return (await pages(`calendars/${encodeURIComponent(cal.id)}/events`, { timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250' }))
    .filter(e => e.status !== 'cancelled' && e.start && e.end && !e.attendees?.some(a => a.self && a.responseStatus === 'declined'))
    .map(e => ({ title: e.summary ?? (e.visibility === 'private' ? 'zajęte' : 'bez tytułu'), start: time(e.start), end: time(e.end), allDay: !e.start.dateTime, place: e.location, free: e.transparency === 'transparent', ...tag, ...(can ? { id: e.id, cal: cal.id, series: e.recurringEventId, guests: (e.attendees ?? []).some(a => !a.self && !a.resource), foreign: Boolean(e.organizer && !e.organizer.self), editable: !e.locked && (!e.organizer || Boolean(e.organizer.self)) && (e.eventType ?? 'default') === 'default' } : {}) }));
}
// Zwraca też nazwy kalendarzy, których nie udało się odczytać, żeby nie nazwać wolnym terminu, którego nie widzę.
export async function googleCalendar(from, to) {
  const list = !calendarOn() ? [{ id: 'primary', name: 'Kalendarz główny', primary: true }] : (await pages('users/me/calendarList', { maxResults: '250' })).filter(c => c.primary || c.selected)
    .map(c => ({ id: c.id, name: c.summaryOverride ?? c.summary ?? 'bez nazwy', primary: Boolean(c.primary), role: c.accessRole, busyOnly: c.accessRole === 'freeBusyReader' }));
  const missing = [], got = await Promise.all(list.map(c => eventsOf(c, from, to).catch(e => { if (c.primary) throw e; console.warn(e); missing.push(c.name); return []; })));
  const at = e => new Date(e.allDay ? `${e.start}T00:00` : e.start).getTime();
  return { calendars: list.map(c => c.name), missing, events: got.flat().sort((a, b) => at(a) - at(b)) };
}
// Zapis. Gdy są goście, Google wysyła im wiadomość o zmianie; pytam o to przed zapisaniem.
const spot = e => `calendars/${encodeURIComponent(e.cal ?? 'primary')}/events`, tell = e => `?sendUpdates=${e.guests ? 'all' : 'none'}`;
const p2 = n => String(n).padStart(2, '0'), localDay = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export function times({ start, end, allDay }) { // dateTime: null czyści poprzedni rodzaj terminu przy zmianie
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, last = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1); return allDay ? { start: { date: localDay(start), dateTime: null, timeZone: null }, end: { date: localDay(end > last ? end : last), dateTime: null, timeZone: null } } : { start: { dateTime: start.toISOString(), timeZone, date: null }, end: { dateTime: end.toISOString(), timeZone, date: null } };
}
const bare = o => JSON.parse(JSON.stringify(o, (k, v) => v === null ? undefined : v));
export const insertEvent = (body, cal = 'primary') => call(`calendars/${encodeURIComponent(cal)}/events`, bare(body));
export const fullEvent = e => call(`${spot(e)}/${encodeURIComponent(e.id)}`);
export const patchEvent = (e, body) => call(`${spot(e)}/${encodeURIComponent(e.id)}${tell(e)}`, body, true, 'PATCH');
export const deleteEvent = e => call(`${spot(e)}/${encodeURIComponent(e.id)}${tell(e)}`, undefined, true, 'DELETE');
