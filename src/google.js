// Kalendarz Google w samodzielnej PWA: logowanie przez przekierowanie, bo wyskakujące
// okna nie działają w aplikacji zainstalowanej na iPhonie. Dostęp wyłącznie do odczytu.
import { settings, store } from './settings.js';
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
export async function googleEvents(from, to) {
  const q = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`, { headers: { Authorization: `Bearer ${store.get('google').token}` } });
  if (r.status === 401) { disconnectGoogle(); throw new Error('Logowanie do Google wygasło. Połącz kalendarz ponownie w ustawieniach.'); }
  if (!r.ok) throw new Error(`Kalendarz Google zwrócił błąd ${r.status}.`);
  return ((await r.json()).items ?? []).filter(e => e.status !== 'cancelled' && !e.attendees?.some(a => a.self && a.responseStatus === 'declined')).map(e => ({
    title: e.summary ?? 'bez tytułu', start: e.start.dateTime ?? e.start.date, end: e.end.dateTime ?? e.end.date, allDay: !e.start.dateTime, place: e.location, free: e.transparency === 'transparent',
  }));
}
