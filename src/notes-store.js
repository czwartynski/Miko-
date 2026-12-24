// Notatnik: { id, text, kind: 'notatka' | 'oferta' | 'rachunek', at, audio?, client? }. Tytuł to pierwsza linia tekstu.
import { deleteAudio } from './recorder.js';
import { store } from './settings.js';
export const allNotes = () => store.get('notes', []).map((n, i) => ({ kind: 'notatka', ...n, id: n.id ?? `${n.at}-${i}` }));
const save = list => { if (!store.set('notes', list)) throw new Error('Nie mogę zapisać notatki, pamięć urządzenia jest pełna albo zablokowana.'); };
export function replaceNotes(list) { // z synchronizacji; bez zapisu, gdy nic się nie zmieniło
  if (JSON.stringify(list) !== JSON.stringify(store.get('notes', []))) { const left = new Set(list.map(n => n.id)), gone = allNotes().filter(n => n.audio && !left.has(n.id)); save(list); gone.forEach(n => deleteAudio(n.id).catch(console.warn)); }
}
export function addNote(text, kind = 'notatka', client) {
  const list = allNotes(), note = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, text: text.trim(), kind, at: Date.now(), ...(client ? { client } : {}) };
  save([...list, note]); return note;
}
export const updateNote = (id, text) => save(allNotes().map(n => n.id === id ? { ...n, text } : n));
export const setNoteClient = (id, client) => save(allNotes().map(({ client: old, ...n }) => n.id !== id ? { ...n, ...(old ? { client: old } : {}) } : { ...n, ...(client ? { client } : {}) }));
export const setOffer = (id, offer) => save(allNotes().map(({ offer: old, ...n }) => n.id !== id ? { ...n, ...(old ? { offer: old } : {}) } : { ...n, ...(offer ? { offer } : {}) }));
export const markAudio = id => save(allNotes().map(n => n.id === id ? { ...n, audio: true } : n));
export function removeNote(id) {
  const n = allNotes().find(x => x.id === id);
  save(allNotes().filter(x => x.id !== id));
  if (n?.audio) deleteAudio(id).catch(console.warn);
}
export const titleOf = n => { const l = n.text.trim().split('\n')[0]; return l.length > 70 ? `${l.slice(0, 67).trimEnd()}…` : l; };
