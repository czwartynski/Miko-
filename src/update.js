// Czy jest nowsza wersja: co kilka godzin pyta GitHuba o ostatnie wydanie. Nic o użytkowniku nie wysyła.
import { settings, store } from './settings.js';
import { isNative, desktop } from './native.js';
const API = 'https://api.github.com/repos/czwartynski/Miko-/releases/latest';
export function newer(a, b) { const n = v => String(v).replace(/^v/, '').split('.').map(Number), x = n(a), y = n(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; }
export async function checkUpdate({ now = false } = {}) {
  if (!isNative && !desktop) return null;
  if (!now && (!settings.updates || Date.now() - store.get('update-at', 0) < 216e5)) return null;
  const r = await fetch(API, { signal: AbortSignal.timeout(9000), headers: { accept: 'application/vnd.github+json' } });
  if (r.status === 404) { store.set('update-at', Date.now()); return { none: true }; } // nie ma jeszcze żadnego wydania
  if (!r.ok) throw new Error(`GitHub zwrócił błąd ${r.status}.`);
  const d = await r.json(); store.set('update-at', Date.now());
  if (!newer(d.tag_name, __APP__)) return { none: true };
  const want = isNative ? /\.apk$/i : desktop.platform === 'darwin' ? /\.dmg$/i : /\.exe$/i, file = d.assets?.find(a => want.test(a.name));
  const url = file?.browser_download_url ?? d.html_url; if (!String(url).startsWith('https://github.com/czwartynski/Miko-/')) throw new Error('Nieznany adres pliku.');
  return { version: String(d.tag_name).replace(/^v/, ''), url };
}
