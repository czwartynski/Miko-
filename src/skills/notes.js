import { norm, plural } from './util.js';
import { allNotes, addNote, removeNote, titleOf } from '../notes-store.js';
export default {
  name: 'notatki',
  direct: i => i.action === 'add',
  description: 'Notatnik użytkownika w telefonie: dodaje notatkę, odczytuje notatki i oferty albo kasuje notatki (oferty zostają).',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'list', 'clear'] }, text: { type: 'string' } }, required: ['action'], additionalProperties: false },
  match(text) {
    const t = norm(text);
    if (/^(prosze )?(otworz|pokaz)( mi)?( moj| moje)? (notatnik|schowek|oferty)[.]?$/.test(t)) return { action: 'open' };
    if (/^(prosze )?(usun|skasuj|wyczysc)\b.*notat/.test(t)) return { action: 'clear' };
    if (/(przeczytaj|pokaz|jakie|co mam|co jest|moje)\b.*notat/.test(t)) return { action: 'list' };
    const m = text.match(/^(?:proszę\s+)?(?:zanotuj|zapisz|zapamiętaj)(?:\s+mi)?(?:\s+w (?:notatkach|notatniku))?(?:\s*[,:]?\s*(?:że|żeby)\s)?\s*[,:]?\s*(.{2,})$/isu);
    return m ? { action: 'add', text: m[1].replace(/[.!]$/, '') } : null;
  },
  run({ action, text }, ctx) {
    const notes = allNotes();
    if (action === 'open') { ctx.openNotebook?.(); return { say: 'Otwieram notatnik.' }; }
    if (action === 'add') {
      if (!text?.trim()) return { say: 'Nie wiem, co zapisać.' };
      addNote(text); return { say: text.length > 120 ? 'Zapisałem w notatniku.' : `Zapisałem: ${text}.`, gesture: 'nod' };
    }
    if (action === 'clear') {
      const mine = notes.filter(n => n.kind !== 'oferta'); mine.forEach(n => removeNote(n.id));
      return { say: mine.length < notes.length ? 'Notatki wyczyszczone. Oferty zostawiłem w notatniku.' : 'Notatki wyczyszczone.' };
    }
    return notes.length ? { say: `Masz ${notes.length} ${plural(notes.length, 'notatkę', 'notatki', 'notatek')}: ${notes.map(titleOf).join('; ')}.`, data: notes.map(n => ({ rodzaj: n.kind, tekst: n.text })) } : { say: 'Nie masz jeszcze żadnych notatek.', data: [] };
  },
};
