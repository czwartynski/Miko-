// Klucze do AI i VirusTotal na wszystkich urządzeniach użytkownika. Domyślnie wyłączone.
// Na Dysk trafia osobny plik, zaszyfrowany (AES-GCM) kluczem z hasła użytkownika. Hasła nigdzie nie zapisuję i nie da się go odzyskać.
import { settings, saveSettings, store } from './settings.js';
import { drive } from './sync.js';
import { hash } from './merge.js';
export const KEYS = ['apiKey', 'geminiKey', 'deepseekKey', 'openrouterKey', 'vtKey'];
const FILE = 'Miko - klucze.json', FIND = "appProperties has { key='miko' and value='klucze' } and trashed = false", JSONS = { 'Content-Type': 'application/json' }, ROUNDS = 600000;
const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))), raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function fromPassword(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: raw(salt), iterations: ROUNDS }, base, 256));
}
const aes = key => crypto.subtle.importKey('raw', raw(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function seal(key, salt, keys) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { v: 1, salt, iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(key), new TextEncoder().encode(JSON.stringify(keys)))) }; }
export async function unseal(key, box) { try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw(box.iv) }, await aes(key), raw(box.data)))); } catch { return null; } }
export const vaultOn = () => Boolean(store.get('vault'));
export const vaultOff = () => store.remove('vault');
async function find() { return (await (await drive(`drive/v3/files?${new URLSearchParams({ q: FIND, orderBy: 'createdTime', fields: 'files(id)', pageSize: '10' })}`)).json()).files?.[0]?.id ?? null; }
async function load() {
  const id = await find(); if (!id) return null; const box = await (await drive(`drive/v3/files/${id}?alt=media`)).json().catch(() => null);
  if (!box?.data) return { id, box: null }; if (box.v !== 1) throw new Error('Plik z kluczami jest w nowszej wersji. Zaktualizuj Mika na tym urządzeniu.'); return { id, box };
}
async function write(id, box) {
  id ??= (await (await drive('drive/v3/files?fields=id', { method: 'POST', headers: JSONS, body: JSON.stringify({ name: FILE, appProperties: { miko: 'klucze' }, description: 'Zaszyfrowane klucze Mika. Nie zmieniaj zawartości.' }) })).json()).id;
  await drive(`upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: JSONS, body: JSON.stringify(box) });
}
const mine = () => Object.fromEntries(KEYS.map(k => [k, settings[k] ?? '']));
// base: skróty wartości z ostatniej synchronizacji. Bez base (pierwsze włączenie) puste pole nigdy nie kasuje klucza.
// Tak samo przy kluczach, których starsza wersja jeszcze nie znała: ani jej plik, ani jej pamięć nic o nich nie mówią.
export function join(local, remote, base) { return Object.fromEntries(KEYS.map(k => { const l = local[k] ?? '', r = typeof remote?.[k] === 'string' ? remote[k] : ''; return [k, !base || base[k] === undefined ? r || l : remote && remote[k] === undefined ? l : hash(l) !== base[k] ? l : r]; })); }
async function meet(file, key, salt, base) {
  const remote = file?.box ? await unseal(key, file.box) : {}; if (!remote) return false;
  const local = mine(), keys = join(local, remote, base), changed = KEYS.some(k => keys[k] !== local[k]);
  if (!file?.box || KEYS.some(k => keys[k] !== (remote[k] ?? ''))) await write(file?.id, await seal(key, salt, keys));
  if (changed) saveSettings(keys); store.set('vault', { key, salt, base: Object.fromEntries(KEYS.map(k => [k, hash(keys[k])])) }); return { changed };
}
export async function vaultStart(password) {
  if (password.length < 8) throw new Error('Hasło musi mieć co najmniej 8 znaków.');
  const file = await load(), salt = file?.box?.salt ?? b64(crypto.getRandomValues(new Uint8Array(16))), r = await meet(file, await fromPassword(password, salt), salt, null);
  if (!r) throw new Error('To hasło nie pasuje. Wpisz to samo hasło co na pierwszym urządzeniu.'); return { ...r, joined: Boolean(file?.box) };
}
export async function vaultSync() { // wołane po każdej synchronizacji
  const v = store.get('vault'); if (!v) return {}; const file = await load();
  if (!file?.box) { vaultOff(); return { note: 'Klucze zostały usunięte z Dysku, więc ich synchronizacja jest wyłączona. W tym urządzeniu dalej są.' }; }
  if (file.box.salt !== v.salt) { vaultOff(); return { note: 'Hasło do kluczy zmieniło się na innym urządzeniu. Wpisz nowe.' }; }
  return await meet(file, v.key, v.salt, v.base) || { note: 'Nie mogę odczytać kluczy z Dysku.' };
}
export async function vaultDelete() { for (let id; (id = await find());) await drive(`drive/v3/files/${id}`, { method: 'DELETE' }); vaultOff(); }
