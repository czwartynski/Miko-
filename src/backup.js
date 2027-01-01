// Kopia zapasowa w jednym pliku. Bez kluczy, haseł i rozmów. Odtwarzanie dokłada dane, niczego nie kasuje.
import { store, settings, saveSettings } from './settings.js';
import { allNotes, replaceNotes } from './notes-store.js';
import { allClients, replaceClients } from './clients.js';
import { allReminders, putReminder } from './reminders.js';
import { getAudio, putAudio } from './recorder.js';
import { toBase64 } from './camera.js';
const SAFE = ['agentName', 'userName', 'city', 'rate', 'handsFree', 'offerFrom', 'topics', 'theme', 'trTo', 'style'], LISTS = ['list-zakupy', 'list-zadania', 'done-zakupy', 'done-zadania'];
export async function makeBackup(withAudio) {
  const audio = {}, files = {}, photos = {}, templates = store.get('templates', []);
  if (withAudio) for (const n of allNotes().filter(x => x.audio && !x.video)) /* filmy są za duże na jeden plik tekstowy */ { const b = await getAudio(n.id).catch(() => null); if (b) audio[n.id] = { type: b.type, data: await toBase64(b) }; }
  for (const t of templates.filter(x => x.word)) { const b = await getAudio(`szablon-${t.id}`).catch(() => null); if (b) files[t.id] = await toBase64(b); }
  if (withAudio) for (const w of store.get('warranty', []).filter(x => x.photo)) { const b = await getAudio(`paragon-${w.id}`).catch(() => null); if (b) photos[w.id] = await toBase64(b); }
  return { miko: 1, at: Date.now(), notes: allNotes(), clients: allClients(), templates, files, reminders: allReminders().map(({ nids, rang, nags, ...r }) => r), expenses: store.get('expenses', []), work: store.get('work', []), rates: store.get('work-rates', {}), important: store.get('important', []), planned: store.get('important-rem', {}), bills: store.get('bills', []), meds: store.get('meds', []), car: store.get('car', []), facts: store.get('facts', []), warranty: store.get('warranty', []), places: store.get('places', []), photos, lists: Object.fromEntries(LISTS.map(k => [k, store.get(k, [])])), settings: Object.fromEntries(SAFE.map(k => [k, settings[k]])), audio };
}
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const join = (mine, theirs) => [...mine, ...theirs.filter(x => x?.id !== undefined && !mine.some(m => m.id === x.id))];
export async function restoreBackup(text) {
  let d; try { d = JSON.parse(text); } catch { d = null; }
  if (d?.miko !== 1 || !['notes', 'clients', 'templates', 'reminders'].every(k => Array.isArray(d[k]))) throw new Error('To nie jest kopia zapasowa Mika.');
  const before = allNotes(), notes = join(before, d.notes.filter(n => typeof n?.text === 'string')); replaceNotes(notes.sort((a, b) => a.at - b.at));
  replaceClients(join(allClients(), d.clients.filter(c => typeof c?.name === 'string')));
  if (!store.set('templates', join(store.get('templates', []), d.templates.filter(t => typeof t?.name === 'string')))) throw new Error('Pamięć urządzenia jest pełna.');
  const spent = store.get('expenses', []), have = new Set(spent.map(e => e.id)); store.set('expenses', [...spent, ...(Array.isArray(d.expenses) ? d.expenses : []).filter(e => typeof e?.id === 'string' && e.amount > 0 && e.at > 0 && !have.has(e.id)).map(({ id, at, amount, currency, what }) => ({ id, at, amount, currency: String(currency ?? 'PLN'), what: String(what ?? '') }))]);
  const worked = store.get('work', []), known = new Set(worked.map(e => e.id)); store.set('work', [...worked, ...(Array.isArray(d.work) ? d.work : []).filter(e => typeof e?.id === 'string' && e.from > 0 && e.to > e.from && !known.has(e.id)).map(({ id, from, to, what, rate }) => ({ id, from, to, what: String(what ?? ''), ...(rate > 0 ? { rate } : {}) }))]); if (d.rates && typeof d.rates === 'object') store.set('work-rates', { ...d.rates, ...store.get('work-rates', {}) });
  const dates = store.get('important', []), ids = new Set(dates.map(x => x.id)); store.set('important', [...dates, ...(Array.isArray(d.important) ? d.important : []).filter(x => typeof x?.id === 'string' && typeof x.title === 'string' && x.month >= 1 && x.month <= 12 && x.day >= 1 && x.day <= 31 && !ids.has(x.id))]); if (d.planned && typeof d.planned === 'object') store.set('important-rem', { ...d.planned, ...store.get('important-rem', {}) });
  const rows = (k, ok) => { const mine = store.get(k, []), own = new Set(mine.map(x => x.id)); store.set(k, [...mine, ...(Array.isArray(d[k]) ? d[k] : []).filter(x => typeof x?.id === 'string' && !own.has(x.id) && ok(x))]); };
  rows('bills', b => typeof b.name === 'string' && /^\d{4}-\d\d-\d\d$/.test(b.due)); rows('meds', m => typeof m.name === 'string' && m.count >= 0 && m.dose > 0); rows('car', e => ['fuel', 'oil', 'repair', 'km'].includes(e.kind) && e.at > 0); rows('facts', f => f.kind === 'person' ? typeof f.name === 'string' && typeof f.rel === 'string' : f.kind === 'command' ? typeof f.phrase === 'string' && typeof (f.run ?? f.say) === 'string' : f.kind === 'fact' && typeof f.text === 'string');
  rows('warranty', w => typeof w.name === 'string' && /^\d{4}-\d\d-\d\d$/.test(w.bought) && w.months >= 0); rows('places', p => ['home', 'work'].includes(p.id) && typeof p.address === 'string');
  for (const k of LISTS) { const mine = store.get(k, []); store.set(k, [...mine, ...(d.lists?.[k] ?? []).filter(t => typeof t === 'string' && !mine.includes(t))]); }
  const had = new Set(allReminders().map(r => r.id)); for (const r of d.reminders) if (typeof r?.text === 'string' && !had.has(r.id)) await putReminder(r);
  for (const [id, a] of Object.entries(d.audio ?? {})) if (notes.some(n => n.id === id) && !await getAudio(id).catch(() => null)) await putAudio(id, new Blob([bytes(a.data)], { type: a.type }));
  for (const [id, f] of Object.entries(d.files ?? {})) if (!await getAudio(`szablon-${id}`).catch(() => null)) await putAudio(`szablon-${id}`, new Blob([bytes(f)]));
  for (const [id, f] of Object.entries(d.photos ?? {})) if (store.get('warranty', []).some(w => w.id === id) && !await getAudio(`paragon-${id}`).catch(() => null)) { await putAudio(`paragon-${id}`, new Blob([bytes(f)], { type: 'image/jpeg' })); store.set('paragony', { ...store.get('paragony', {}), [id]: d.warranty?.find(w => w?.id === id)?.shot }); }
  const patch = {}; for (const k of SAFE) if (d.settings?.[k] !== undefined && (settings[k] === '' || (k === 'topics' && !settings.topics.length))) patch[k] = d.settings[k];
  saveSettings(patch); return { notes: notes.length - before.length, clients: d.clients.length };
}
