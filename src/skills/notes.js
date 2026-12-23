import { norm, plural } from './util.js';
import { store } from '../settings.js';
export default {
  name: 'notatki',
  description: 'Notatki użytkownika zapisane w telefonie: dodaje, odczytuje albo czyści listę.',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'list', 'clear'] }, text: { type: 'string' } }, required: ['action'], additionalProperties: false },
  match(text) {
    const t = norm(text);
    if (/(usun|skasuj|wyczysc)\b.*notat/.test(t)) return { action: 'clear' };
    if (/(przeczytaj|pokaz|jakie|co mam|co jest|moje)\b.*notat/.test(t)) return { action: 'list' };
    const m = text.match(/^(?:proszę\s+)?(?:zanotuj|zapisz|zapamiętaj)(?:\s+mi)?(?:\s+w notatkach)?(?:\s*[,:]?\s*(?:że|żeby)\s)?\s*[,:]?\s*(.{2,})$/iu);
    return m ? { action: 'add', text: m[1].replace(/[.!]$/, '') } : null;
  },
  run({ action, text }) {
    const notes = store.get('notes', []);
    if (action === 'add' && text) { notes.push({ text, at: Date.now() }); store.set('notes', notes); return { say: `Zapisałem: ${text}.` }; }
    if (action === 'clear') { store.remove('notes'); return { say: 'Notatki wyczyszczone.' }; }
    return notes.length ? { say: `Masz ${notes.length} ${plural(notes.length, 'notatkę', 'notatki', 'notatek')}: ${notes.map(n => n.text).join('; ')}.`, data: notes.map(n => n.text) } : { say: 'Nie masz jeszcze żadnych notatek.', data: [] };
  },
};
