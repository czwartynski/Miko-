// VirusTotal: najpierw pytanie o sam odcisk pliku (SHA-256), a cały plik dopiero po zgodzie użytkownika.
import { CapacitorHttp } from '@capacitor/core';
import { desktop, readsFeeds } from './native.js';
import { settings } from './settings.js';
export const MAX_FILE = 32 * 1024 * 1024; // granica zwykłej wysyłki w VirusTotal
export const canScan = readsFeeds; // przeglądarka nie dostanie odpowiedzi (CORS)

const toBase64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
// Prawdziwa nazwa zostaje w urządzeniu, wysyłane jest tylko rozszerzenie, bo pomaga w analizie.
export const safeName = name => `plik${/\.[a-z0-9]{1,8}$/i.exec(name ?? '')?.[0].toLowerCase() ?? ''}`;

async function call(path, file) {
  let r;
  if (desktop) r = await desktop.vt({ path, key: settings.vtKey, ...(file ? { name: safeName(file.name), bytes: await file.arrayBuffer() } : {}) });
  else {
    const mark = `miko${crypto.randomUUID()}`;
    r = await CapacitorHttp.request({
      url: `https://www.virustotal.com/api/v3${path}`, method: file ? 'POST' : 'GET', responseType: 'json', connectTimeout: 10000, readTimeout: file ? 120000 : 15000,
      headers: { 'x-apikey': settings.vtKey, accept: 'application/json', ...(file ? { 'Content-Type': `multipart/form-data; boundary=${mark}` } : {}) },
      ...(file ? { dataType: 'formData', data: [{ type: 'base64File', key: 'file', value: await toBase64(file), fileName: safeName(file.name), contentType: 'application/octet-stream' }] } : {}),
    });
  }
  if (r.status === 404 && !file) return null;
  if (r.status < 200 || r.status > 299) throw new Error({ 401: 'Klucz VirusTotal jest nieprawidłowy. Sprawdź go w ustawieniach.', 403: 'Ten klucz VirusTotal nie ma dostępu do sprawdzania plików.', 413: 'Ten plik jest za duży dla VirusTotal.', 429: 'Wyczerpany limit darmowego klucza VirusTotal. Spróbuj za minutę, a jeśli to nie pomoże, jutro.' }[r.status] ?? `VirusTotal zwrócił błąd ${r.status}. Spróbuj później.`);
  return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data)?.data ?? null;
}
export async function fingerprint(file) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
}
export function verdict(stats) {
  const bad = stats.malicious ?? 0, odd = stats.suspicious ?? 0, total = bad + odd + (stats.undetected ?? 0) + (stats.harmless ?? 0);
  if (!total) return { level: 'warn', title: 'Brak wyniku', text: 'Żaden antywirus nie ocenił jeszcze tego pliku. Na razie go nie otwieraj.' };
  if (bad >= 3) return { level: 'bad', title: 'Ten plik wygląda na groźny', text: `Zagrożenie zgłasza ${bad} z ${total} antywirusów. Nie otwieraj go i go usuń.` };
  if (bad || odd) return { level: 'warn', title: 'Zachowaj ostrożność', text: `Zastrzeżenia zgłasza ${bad + odd} z ${total} antywirusów. To może być fałszywy alarm, ale nie otwieraj pliku, dopóki nie potwierdzisz u nadawcy, że go wysłał.` };
  return { level: 'ok', title: 'Antywirusy nic nie znalazły', text: `Sprawdziło go ${total} antywirusów. To nie jest gwarancja: całkiem nowe wirusy bywają jeszcze nieznane, więc pliku od obcej osoby lepiej nie otwierać.` };
}
export async function lookup(hash) {
  const a = (await call(`/files/${hash}`))?.attributes;
  return a?.last_analysis_stats && Object.values(a.last_analysis_stats).some(Boolean) ? { ...verdict(a.last_analysis_stats), at: a.last_analysis_date ? a.last_analysis_date * 1000 : null } : null;
}
// Darmowy klucz pozwala na 4 zapytania na minutę, stąd długie przerwy.
export async function upload(file, { alive = () => true, wait = 20000, tries = 24 } = {}) {
  const id = (await call('/files', file))?.id; if (!id) throw new Error('VirusTotal nie przyjął pliku.');
  for (let i = 0; i < tries; i++) {
    await new Promise(r => setTimeout(r, wait)); if (!alive()) return null;
    const a = (await call(`/analyses/${id}`))?.attributes;
    if (a?.status === 'completed') return verdict(a.stats ?? {});
  }
  throw new Error('VirusTotal jeszcze analizuje plik. Sprawdź go ponownie za kilka minut.');
}
