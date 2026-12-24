import { norm, plural } from './util.js';
import { allNotes, addNote, removeNote, titleOf } from '../notes-store.js';
export default {
  name: 'notatki',
  direct: i => i.action === 'add',
  description: 'Notatnik użytkownika w telefonie: dodaje notatkę, odczytuje notatki i oferty albo kasuje notatki (oferty zostają).',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'list', 'find', 'clear'] }, text: { type: 'string', description: 'treść nowej notatki albo słowa do znalezienia' } }, required: ['action'], additionalProperties: false },
  match(text) {
    const t = norm(text);
    if (/^(prosze )?(otworz|pokaz)( mi)?( moj| moje)? (notatnik|schowek|oferty)[.]?$/.test(t)) return { action: 'open' };
    if (/^(prosze )?(usun|skasuj|wyczysc)\b.*notat/.test(t)) return { action: 'clear' };
    const find = text.match(/^(?:znajdź|poszukaj|pokaż|przeczytaj)(?:\s+mi)?\s+(?:notatk[ęi]|w notatkach)\s+(?:o |ze |z |na temat )?(.{2,}?)[.?!]*$/iu); if (find) return { action: 'find', text: find[1] };
    if (/(przeczytaj|pokaz|jakie|co mam|co jest|moje)\b.*notat/.test(t)) return { action: 'list' };
    const m = text.match(/^(?:proszę\s+)?(?:zanotuj|zapisz|zapamiętaj)(?:\s+mi)?(?:\s+w (?:notatkach|notatniku))?(?:\s+notatkę(?=:?\s+\S))?(?:\s*[,:]?\s*(?:że|żeby)\s)?\s*[,:]?\s*(.{2,})$/isu);
    return m ? { action: 'add', text: m[1].replace(/[.!]$/, '') } : null;
  },
  run({ action, text }, ctx) {
    const notes = allNotes();
    if (action === 'open') { ctx.openNotebook?.(); return { say: 'Otwieram notatnik.' }; }
    if (action === 'add') {
      if (!text?.trim()) return { say: 'Nie wiem, co zapisać.' };
      addNote(text); return { say: text.length > 120 ? 'Zapisałem w notatniku.' : `Zapisałem: ${text}.`, gesture: 'nod' };
    }
    if (action === 'find') { // odmiana: porównuję początki słów
      const stems = norm(text).split(' ').filter(w => w.length > 2).map(w => w.slice(0, Math.max(3, w.length - 2))), hit = notes.filter(n => stems.length && stems.every(s => norm(n.text ?? '').includes(s))).reverse().slice(0, 3);
      return hit.length ? { say: hit.map(n => (n.text.length > 300 ? `${n.text.slice(0, 300)}…` : n.text)).join(' Następna: ') } : { say: `Nie mam notatki o tym: ${text}.` };
    }
    if (action === 'clear') {
      const mine = notes.filter(n => n.kind !== 'oferta'); mine.forEach(n => removeNote(n.id));
      return { say: mine.length < notes.length ? 'Notatki wyczyszczone. Oferty zostawiłem w notatniku.' : 'Notatki wyczyszczone.' };
    }
    return notes.length ? { say: `Masz ${notes.length} ${plural(notes.length, 'notatkę', 'notatki', 'notatek')}: ${notes.map(titleOf).join('; ')}.`, data: notes.map(n => ({ rodzaj: n.kind, tekst: n.text })) } : { say: 'Nie masz jeszcze żadnych notatek.', data: [] };
  },
};
