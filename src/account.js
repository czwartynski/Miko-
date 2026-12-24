// Opcjonalne konto Google: kod wpisywany na google.com/device, więc działa tak samo w telefonie, na komputerze i w przeglądarce.
// Zakres drive.file daje dostęp tylko do pliku, który utworzył Miko. Ukryty folder (drive.appdata) Google odrzuca przy tym logowaniu: „Invalid device flow scope”.
// W APK zamiast kodu jest systemowy wybór konta (AssistantPlugin.googleToken), bez identyfikatora i hasła klienta.
import { settings, store } from './settings.js';
import { isNative, Assistant } from './native.js';
const SCOPE = 'openid email https://www.googleapis.com/auth/drive.file';
// Kalendarz jest osobną zgodą, o którą proszę dopiero po „Połącz Kalendarz Google”. Przy kodzie Google przyjmuje tylko calendar (odczyt i zapis) oraz calendar.readonly, a węższe calendar.events odrzuca. Miko zapisuje wyłącznie po potwierdzeniu użytkownika.
const CALENDAR = 'https://www.googleapis.com/auth/calendar';
const post = async (path, body) => { const r = await fetch(`https://oauth2.googleapis.com/${path}`, { method: 'POST', body: new URLSearchParams(body) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
const client = () => ({ client_id: settings.googleSyncId, client_secret: settings.googleSyncSecret });
const mail = jwt => { try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))).email ?? ''; } catch { return ''; } };
export const configured = () => isNative || Boolean(settings.googleSyncId && settings.googleSyncSecret);
export const account = () => store.get('account');
export const signedIn = () => Boolean(account()?.refresh || account()?.native);

export const calendarOn = () => !isNative && signedIn() && Boolean(account().calendar);
export const calendarWrite = () => calendarOn() && Boolean(account().calendarWrite); // konta połączone przed 1.17 mają sam odczyt

const BAD_ID = 'Google nie zna tego identyfikatora klienta. Sprawdź, czy jest wklejony w całości. Nowy może zacząć działać dopiero po pewnym czasie.';
const BAD_SECRET = 'Identyfikator jest dobry, ale hasło klienta się nie zgadza. Wklej je jeszcze raz.';
const GRANT = 'urn:ietf:params:oauth:grant-type:device_code';
const NOT_REGISTERED = 'Google nie zna jeszcze tej aplikacji. Dodaj w Google Cloud klienta typu Android, dane są poniżej w konfiguracji.';
const nativeError = e => {
  console.warn(`logowanie Google: ${e?.code ?? ''} ${e?.message ?? ''}`);
  return new Error(e?.code === 'cancelled' ? 'Logowanie przerwane. Jeśli nie zrobiłeś tego sam, sprawdź konfigurację w Google Cloud.' : e?.code === 'network' ? 'Nie mogę połączyć się z Google.' : e?.code === 'denied' ? 'Bez zgody na plik Mika na Dysku nie mogę synchronizować.' : /^g(8|10|17)$/.test(e?.code) ? NOT_REGISTERED : `Logowanie Google nie wyszło (kod ${String(e?.code ?? '?').replace(/^g/, '')}). Spróbuj jeszcze raz.`);
};
async function signInNative() {
  let r; try { r = await Assistant.googleToken({ ask: true }); } catch (e) { throw nativeError(e); }
  if (!r.scopes.includes('drive.file')) throw nativeError({ code: 'denied' });
  const u = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: `Bearer ${r.token}` } });
  const d = await u.json().catch(() => null);
  if (!u.ok) throw new Error(/accessNotConfigured/.test(JSON.stringify(d)) ? 'W projekcie Google Cloud nie jest włączone Google Drive API.' : `Dysk Google zwrócił błąd ${u.status}.`);
  const email = d?.user?.emailAddress ?? '';
  if (account()?.email !== email) store.remove('sync-meta');
  store.set('account', { native: true, token: r.token, until: Date.now() + 20 * 6e4, email }); return true;
}
export const signIn = o => (isNative ? signInNative() : signInByCode(o));
async function signInByCode({ onCode, signal, pause = 1000, calendar = false }) {
  const c = await post('device/code', { client_id: settings.googleSyncId, scope: calendar ? `${SCOPE} ${CALENDAR}` : SCOPE });
  if (!c.device_code) { console.warn(`logowanie Google: ${c.error ?? c.status}`); throw new Error(c.error === 'invalid_client' ? /type|allowed/i.test(c.error_description ?? '') ? 'Ten identyfikator jest innego typu. Wybierz w Google Cloud „TV i urządzenia z ograniczoną możliwością wpisywania”.' : BAD_ID : 'Google odrzuciło logowanie. Sprawdź konfigurację w Google Cloud.'); }
  // Złe hasło wychodzi od razu, zanim użytkownik zacznie przepisywać kod.
  if ((await post('token', { ...client(), device_code: 'proba', grant_type: GRANT })).error === 'invalid_client') throw new Error(BAD_SECRET);
  if (signal.aborted) return false;
  onCode({ code: c.user_code, url: c.verification_url ?? c.verification_uri ?? 'https://www.google.com/device' });
  let wait = c.interval ?? 5; const end = Date.now() + (c.expires_in ?? 1800) * 1000;
  while (Date.now() < end) {
    await new Promise(r => setTimeout(r, wait * pause)); if (signal.aborted) return false;
    let r; try { r = await post('token', { ...client(), device_code: c.device_code, grant_type: GRANT }); } catch { continue; } // chwilowy brak sieci
    if (signal.aborted) return false;
    if (r.refresh_token) {
      if (!(r.scope ?? '').includes('drive.file')) throw new Error('Bez zgody na plik Mika na Dysku nie mogę synchronizować. Zaloguj się ponownie i zaznacz tę zgodę.');
      const email = mail(r.id_token ?? ''), old = account();
      if (!old || old.email !== email) store.remove('sync-meta'); // inne konto: łączymy od nowa
      store.set('account', { refresh: r.refresh_token, token: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000, email, calendar: r.scope.includes(CALENDAR), calendarWrite: r.scope.split(' ').includes(CALENDAR) });
      if (calendar && !calendarOn()) throw new Error('Jesteś zalogowany, ale bez zgody na kalendarz. Wybierz „Połącz Kalendarz Google” jeszcze raz i zaznacz tę zgodę.');
      return true;
    }
    if (r.error === 'slow_down') wait += 5;
    else if (r.error === 'access_denied') throw new Error('Logowanie zostało odrzucone.');
    else if (r.error === 'expired_token') break;
    else if (r.error === 'invalid_client') throw new Error(BAD_SECRET);
    else if (r.error !== 'authorization_pending' && r.status < 500) { console.warn(`logowanie Google: ${r.error ?? r.status}`); throw new Error('Google nie dokończyło logowania. Spróbuj jeszcze raz.'); }
  }
  throw new Error('Kod stracił ważność. Zaloguj się jeszcze raz.');
}
// Zapominam konto tylko tutaj. Cofnięcie dostępu w Google wylogowałoby też pozostałe urządzenia.
export const signOut = () => { const a = account(); if (a) store.set('account', { email: a.email }); };
export async function accessToken(force) {
  const a = account(); if (!signedIn()) throw new Error('Nie jesteś zalogowany.');
  if (a.native) {
    if (!force && a.token && a.until > Date.now()) return a.token;
    if (force && a.token) await Assistant.googleForget({ token: a.token });
    let r; try { r = await Assistant.googleToken({ ask: false }); }
    catch (e) { if (e?.code === 'login') { signOut(); throw new Error('Logowanie Google wygasło. Zaloguj się jeszcze raz w ustawieniach.'); } throw nativeError(e); }
    if (!account()?.native) throw new Error('Nie jesteś zalogowany.');
    store.set('account', { ...a, token: r.token, until: Date.now() + 20 * 6e4 }); return r.token; // Google i tak trzyma ważny token u siebie
  }
  if (!force && a.token && a.until > Date.now()) return a.token;
  const r = await post('token', { ...client(), refresh_token: a.refresh, grant_type: 'refresh_token' });
  if (r.error === 'invalid_grant') { signOut(); throw new Error('Logowanie Google wygasło. Zaloguj się jeszcze raz w ustawieniach.'); }
  if (!r.access_token) throw new Error(r.error === 'invalid_client' ? BAD_SECRET : 'Nie mogę połączyć się z kontem Google.');
  if (account()?.refresh !== a.refresh) throw new Error('Nie jesteś zalogowany.');
  store.set('account', { ...a, token: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000 }); return r.access_token;
}
