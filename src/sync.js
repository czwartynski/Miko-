// Wspólne notatki, listy, przypomnienia, tematy, klienci, wydatki, ważne daty, rachunki, leki, dziennik auta, pamięć, gwarancje, adresy domu i pracy i czas pracy na wszystkich urządzeniach z tym samym kontem Google.
// Miejsce parkowania zostaje w urządzeniu. Ustawienia, rozmowy i pliki nagrań nie są wysyłane, a klucze tylko zaszyfrowane i na życzenie (vault.js). Bez logowania ten plik nic nie robi. Nie używa AI.
import { settings, saveSettings, store } from './settings.js';
import { accessToken, signedIn } from './account.js';
import { allNotes, addNote, replaceNotes } from './notes-store.js';
import { allReminders, putReminder, removeReminder, retryNative, waitingSince } from './reminders.js';
import { allClients, replaceClients } from './clients.js';
import { finish } from './work.js';
import { merge } from './merge.js';
// Plik leży na Dysku użytkownika. Szukam go po znaczniku, więc można go przenieść albo zmienić mu nazwę.
const FILE = 'Miko - wspólne dane.json', MARK = { miko: 'wspolne' }, FIND = "appProperties has { key='miko' and value='wspolne' } and trashed = false", LISTS = ['zakupy', 'zadania'];
const ROWS = [['E:', 'expenses'], ['D:', 'important'], ['W:', 'work'], ['B:', 'bills'], ['M:', 'meds'], ['K:', 'car'], ['F:', 'facts'], ['G:', 'warranty'], ['H:', 'places']]; // proste spisy z polem id
const clean = o => JSON.parse(JSON.stringify(o)); // bez undefined

export function snapshot(now = Date.now()) {
  const out = {};
  for (const { id, text, kind, at, audio, video, client, offer, cat } of allNotes()) out[`N:${id}`] = clean({ text, kind, at, audio, video, client, offer, cat });
  for (const { id, ...c } of allClients()) out[`C:${id}`] = clean(c);
  for (const { id, ...t } of store.get('templates', []).filter(x => !x.word)) out[`S:${id}`] = clean(t); // szablony Worda zostają w urządzeniu
  for (const l of LISTS) for (const [f, list] of [['o', store.get(`list-${l}`, [])], ['d', store.get(`done-${l}`, [])]]) for (const t of list) { const k = `L:${l}:${t}`; out[k] ??= { o: 0, d: 0 }; out[k][f]++; }
  for (const r of allReminders()) if (r.repeat || r.at > now || waitingSince(r, now)) out[`R:${r.id}`] = clean({ text: r.text, noteId: r.noteId, repeat: r.repeat, habit: r.habit, log: r.log, last: r.last, handled: r.handled, made: r.made, of: r.of, link: r.link, at: r.repeat ? undefined : r.at });
  for (const t of settings.topics) out[`T:${t}`] = 1;
  for (const [p, k] of ROWS) for (const { id, ...v } of store.get(k, [])) out[`${p}${id}`] = clean(v);
  for (const [k, v] of Object.entries(store.get('work-rates', {}))) out[`P:${k}`] = v;
  const run = store.get('work-now'); if (run) out['A:work'] = clean(run);
  return out;
}
export async function applyChanges(changes, losers = []) {
  const of = p => changes.filter(c => c.key.startsWith(p)).map(c => ({ id: c.key.slice(2), value: c.value }));
  const notes = of('N:');
  if (notes.length) {
    const map = new Map(allNotes().map(n => [n.id, n])); for (const { id, value } of notes) if (value) map.set(id, { id, ...value }); else map.delete(id);
    replaceNotes([...map.values()].sort((a, b) => a.at - b.at));
  }
  // Ta sama notatka zmieniona w dwóch miejscach: druga wersja zostaje jako osobna notatka.
  for (const { key, value } of losers) if (key.startsWith('N:')) addNote(`${value.text}\n\n(Druga wersja tej notatki z innego urządzenia)`, value.kind, value.client, value.cat);
  for (const l of LISTS) {
    const mine = of('L:').filter(c => c.id.startsWith(`${l}:`)); if (!mine.length) continue;
    const want = new Map(mine.map(c => [c.id.slice(l.length + 1), c.value ?? { o: 0, d: 0 }]));
    for (const [f, k] of [['o', `list-${l}`], ['d', `done-${l}`]]) {
      const left = new Map([...want].map(([t, v]) => [t, v[f]]));
      const kept = store.get(k, []).filter(t => { if (!left.has(t)) return true; if (left.get(t) < 1) return false; left.set(t, left.get(t) - 1); return true; });
      for (const [t, n] of left) for (let i = 0; i < n; i++) kept.push(t);
      if (!store.set(k, kept)) throw new Error('Pamięć urządzenia jest pełna.');
    }
  }
  const cards = of('C:');
  if (cards.length) { const map = new Map(allClients().map(c => [c.id, c])); for (const { id, value } of cards) if (value) map.set(id, { id, ...value }); else map.delete(id); replaceClients([...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'pl'))); }
  const forms = of('S:');
  if (forms.length) { const map = new Map(store.get('templates', []).map(t => [t.id, t])); for (const { id, value } of forms) if (value) map.set(id, { id, ...value }); else map.delete(id); store.set('templates', [...map.values()]); }
  const topics = of('T:');
  if (topics.length) { const gone = topics.filter(t => !t.value).map(t => t.id); saveSettings({ topics: [...new Set([...settings.topics.filter(t => !gone.includes(t)), ...topics.filter(t => t.value).map(t => t.id)])] }); }
  const put = (k, v) => { if (!store.set(k, v)) throw new Error('Pamięć urządzenia jest pełna.'); };
  for (const [p, k] of ROWS) {
    const rows = of(p); if (!rows.length) continue; const map = new Map(store.get(k, []).map(x => [x.id, x])); for (const { id, value } of rows) if (value) map.set(id, { id, ...value }); else map.delete(id);
    let list = [...map.values()]; if (k !== 'important') list.sort((a, b) => (a.at ?? a.from ?? 0) - (b.at ?? b.from ?? 0));
    else { const seen = new Set(); list = list.sort((a, b) => a.id < b.id ? -1 : 1).filter(d => { const key = [d.title, d.kind, d.month, d.day, d.year ?? ''].join('|'); return !seen.has(key) && seen.add(key); }); } // te same urodziny wczytane z kontaktów na dwóch urządzeniach
    put(k, list);
  }
  const pay = of('P:'); if (pay.length) { const r = store.get('work-rates', {}); for (const { id, value } of pay) if (value === null) delete r[id]; else r[id] = value; put('work-rates', r); }
  // Dwa liczniki naraz: zostaje jeden, a drugi zapisuję jako wpis, żeby czas nie przepadł.
  for (const { key, value } of losers) if (key === 'A:work' && value?.from && Date.now() - value.from >= 6e4 && value.from !== (changes.find(c => c.key === key) ?? { value: store.get('work-now') }).value?.from) finish(value, Date.now());
  for (const { value } of of('A:')) if (value) put('work-now', value); else store.remove('work-now');
  for (const { id, value } of of('R:')) { if (value) await putReminder({ id: Number(id), ...value }); else await removeReminder(Number(id)); }
}

export async function drive(path, init = {}, again = true) {
  const r = await fetch(`https://www.googleapis.com/${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await accessToken()}` } });
  if (r.status === 401 && again) { await accessToken(true); return drive(path, init, false); }
  if (r.ok) return r;
  const why = (await r.json().catch(() => null))?.error?.errors?.[0]?.reason; console.warn(`Dysk Google: ${r.status} ${why ?? ''}`);
  throw new Error(why === 'accessNotConfigured' ? 'W projekcie Google Cloud nie jest włączone Google Drive API.' : why === 'insufficientPermissions' ? 'Miko nie ma zgody na swój plik na Dysku. Wyloguj się i zaloguj ponownie, zaznaczając tę zgodę.' : why === 'storageQuotaExceeded' ? 'Na Dysku Google nie ma miejsca.' : `Dysk Google zwrócił błąd ${r.status}.`);
}
async function download() {
  const q = new URLSearchParams({ q: FIND, orderBy: 'createdTime', fields: 'files(id)', pageSize: '10' });
  const id = (await (await drive(`drive/v3/files?${q}`)).json()).files?.[0]?.id; if (!id) return { id: null, items: {} };
  const data = await (await drive(`drive/v3/files/${id}?alt=media`)).json();
  if (!([1, 2, 3, 4, 5, 6, 7].includes(data?.v)) || !data.items || typeof data.items !== 'object') throw new Error('Wspólne dane są w nowszej wersji. Zaktualizuj Mika na tym urządzeniu.');
  return { id, items: data.items };
}
// v: 2 od kartoteki klientów, 3 od wydatków, dat i czasu pracy, 4 od rachunków, leków i auta, 5 od pamięci, 6 od gwarancji i adresów domu i pracy, 7 dopiero gdy któraś notatka ma kategorię albo film. Starszy Miko odmówi zapisu, zamiast uznać nieznane wpisy za skasowane.
async function save(id, items) {
  id ??= (await (await drive('drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FILE, appProperties: MARK, description: 'Notatki, listy, przypomnienia, wydatki, daty i czas pracy z Mika. Nie usuwaj ani nie zmieniaj zawartości.' }) })).json()).id;
  await drive(`upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ v: Object.entries(items).some(([k, i]) => k.startsWith('N:') && (i.v?.cat || i.v?.video)) ? 7 : 6, items }) });
}
// Pusty plik po przerwanym pierwszym zapisie traktuję jak brak danych.
async function once() {
  let file; try { file = await download(); } catch (e) { if (!(e instanceof SyntaxError)) throw e; const q = new URLSearchParams({ q: FIND, orderBy: 'createdTime', fields: 'files(id,size)' }); const f = (await (await drive(`drive/v3/files?${q}`)).json()).files?.[0]; if (Number(f?.size)) throw new Error('Nie mogę odczytać wspólnych danych.'); file = { id: f?.id ?? null, items: {} }; }
  replaceNotes(allNotes()); await retryNative(); // stare notatki dostają stałe identyfikatory
  const r = merge(snapshot(), store.get('sync-meta', {}), file.items);
  await applyChanges(r.apply, r.losers);
  if (!store.set('sync-meta', r.meta)) throw new Error('Pamięć urządzenia jest pełna.');
  if (r.push) await save(file.id, r.items);
  return { changed: r.apply.length > 0 || r.losers.length > 0, more: r.losers.length > 0 };
}

export function createSync({ onChange, onState, after, always = false }) {
  let busy = null, again = false, timer = 0, applying = false;
  async function run() {
    if (!signedIn()) return; if (busy) { again = true; return busy; }
    busy = (async () => {
      onState('Synchronizuję.'); applying = true;
      try {
        const work = async () => { const r = await once(); if (r.changed) onChange(); if (r.more) again = true; await after?.(); };
        if (navigator.locks) await navigator.locks.request('miko-sync', work); else await work();
        store.set('synced', Date.now()); onState('');
      } catch (e) { console.warn(e); onState(e instanceof TypeError ? 'Brak połączenia. Spróbuję później.' : e.message); again = false; }
      applying = false;
    })();
    await busy; busy = null; if (again) { again = false; soon(); }
  }
  const soon = (ms = 3000) => { clearTimeout(timer); timer = setTimeout(run, ms); };
  store.watch(k => { if (/^(notes|reminders|settings|clients|templates|expenses|important|bills|meds|car|facts|warranty|places|work|work-now|work-rates|(list|done)-.+)$/.test(k) && signedIn()) { if (applying) again = true; else soon(k === 'reminders' ? 300 : 3000); } });
  addEventListener('online', () => soon(1000));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(500); });
  setInterval(() => { if (always || !document.hidden) run(); }, 3 * 6e4);
  soon(2500);
  // Po dzwonku zaglądam częściej, żeby „Zrobione” z drugiego urządzenia szybko uciszyło to: 5 minut co 5 sekund, potem co 30.
  let chase = 0;
  function follow(open) {
    clearInterval(chase); const from = Date.now(); let last = 0;
    chase = setInterval(() => { const now = Date.now(), age = now - from; if (!signedIn() || !open() || age > 35 * 6e4) return clearInterval(chase); if (!busy && now - last >= (age < 3e5 ? 4900 : 3e4)) { last = now; run(); } }, 1000);
  }
  return { run, follow };
}
