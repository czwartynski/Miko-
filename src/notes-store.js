// Notatnik: { id, text, kind: 'notatka' | 'oferta' | 'rachunek', at, audio?, video?, client?, cat? }. Tytuł to pierwsza linia tekstu. Film ma audio i video.
// Kategoria to nazwa przy notatce, bez osobnego spisu, więc sama trafia na inne urządzenia i znika z ostatnią notatką.
import { deleteAudio } from './recorder.js';
import { store } from './settings.js';
import { norm } from './skills/util.js';
export const allNotes = () => store.get('notes', []).map((n, i) => ({ kind: 'notatka', ...n, id: n.id ?? `${n.at}-${i}` }));
const save = list => { if (!store.set('notes', list)) throw new Error('Nie mogę zapisać notatki, pamięć urządzenia jest pełna albo zablokowana.'); };
export function replaceNotes(list) { // z synchronizacji; bez zapisu, gdy nic się nie zmieniło
  if (JSON.stringify(list) !== JSON.stringify(store.get('notes', []))) { const left = new Set(list.map(n => n.id)), gone = allNotes().filter(n => n.audio && !left.has(n.id)); save(list); gone.forEach(n => deleteAudio(n.id).catch(console.warn)); }
}
export function addNote(text, kind = 'notatka', client, cat) {
  const list = allNotes(), note = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, text: text.trim(), kind, at: Date.now(), ...(client ? { client } : {}), ...(cat ? { cat: cleanCat(cat) } : {}) };
  save([...list, note]); return note;
}
export const updateNote = (id, text) => save(allNotes().map(n => n.id === id ? { ...n, text } : n));
export const setNoteClient = (id, client) => save(allNotes().map(({ client: old, ...n }) => n.id !== id ? { ...n, ...(old ? { client: old } : {}) } : { ...n, ...(client ? { client } : {}) }));
export const setOffer = (id, offer) => save(allNotes().map(({ offer: old, ...n }) => n.id !== id ? { ...n, ...(old ? { offer: old } : {}) } : { ...n, ...(offer ? { offer } : {}) }));
export const markAudio = (id, video) => save(allNotes().map(n => n.id === id ? { ...n, audio: true, ...(video ? { video: true } : {}) } : n));
const CATS = ['Dom', 'Praca', 'Pomysły', 'Ważne'];
export const usedCats = () => [...new Set(allNotes().map(n => n.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pl'));
export const allCats = () => [...new Set([...CATS, ...usedCats()])];
export const cleanCat = t => { const s = String(t ?? '').replace(/\s+/g, ' ').replace(/^[\s„"]+|[\s”".,:;]+$/g, '').slice(0, 30); return s && (allCats().find(c => norm(c) === norm(s)) ?? s[0].toUpperCase() + s.slice(1)); };
// „pracy”, „domu”, „pomysłów” -> zapisana nazwa; null, gdy takiej nie ma
export function findCat(said) { const t = norm(String(said ?? '')), stem = s => s.slice(0, Math.max(3, s.length - 2)); return t ? allCats().find(c => norm(c) === t) ?? allCats().find(c => { const n = norm(c); return Math.abs(n.length - t.length) < 4 && n.split(' ').length === t.split(' ').length && (t.startsWith(stem(n)) && n.startsWith(t.slice(0, 3))); }) ?? null : null; }
export const setNoteCat = (id, cat) => save(allNotes().map(({ cat: old, ...n }) => n.id !== id ? { ...n, ...(old ? { cat: old } : {}) } : { ...n, ...(cat ? { cat: cleanCat(cat) } : {}) }));
export function removeNote(id) {
  const n = allNotes().find(x => x.id === id);
  save(allNotes().filter(x => x.id !== id));
  if (n?.audio) deleteAudio(id).catch(console.warn);
}
export const titleOf = n => { const l = n.text.trim().split('\n')[0]; return l.length > 70 ? `${l.slice(0, 67).trimEnd()}…` : l; };
