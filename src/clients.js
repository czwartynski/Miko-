// Kartoteka klientów: { id, name, phone, email, info, at }. Notatki wskazują klienta polem client albo wspominają nazwisko.
import { store } from './settings.js';
import { allNotes, setNoteClient } from './notes-store.js';
import { upcoming, waiting } from './reminders.js';
import { bestNames, mentions } from './names.js';
export const allClients = () => store.get('clients', []);
export function replaceClients(list) { if (!store.set('clients', list)) throw new Error('Pamięć urządzenia jest pełna.'); }
export function putClient(c) {
  const name = c.name?.trim(); if (!name) throw new Error('Wpisz nazwę klienta.');
  const next = { id: c.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name, phone: c.phone?.trim() ?? '', email: c.email?.trim() ?? '', info: c.info?.trim() ?? '', at: c.at ?? Date.now() };
  replaceClients([...allClients().filter(x => x.id !== next.id), next].sort((a, b) => a.name.localeCompare(b.name, 'pl'))); return next;
}
export function removeClient(id) { for (const n of allNotes()) if (n.client === id) setNoteClient(n.id, null); replaceClients(allClients().filter(c => c.id !== id)); }
export const findClients = q => bestNames(q, allClients());
export function historyOf(c) {
  const mine = t => mentions(t, c.name), notes = allNotes().filter(n => n.client ? n.client === c.id : mine(n.text)).sort((a, b) => b.at - a.at), ids = new Set(notes.map(n => n.id));
  const own = r => ids.has(r.noteId) || mine(r.text), wait = waiting().filter(own);
  return { notes, reminders: [...wait, ...upcoming().filter(r => own(r) && !wait.some(w => w.id === r.id))] };
}
