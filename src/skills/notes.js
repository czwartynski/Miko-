import { norm, plural } from './util.js';
import { allNotes, addNote, findCat, cleanCat, removeNote, setNoteCat, titleOf, usedCats } from '../notes-store.js';
export default {
  name: 'notatki',
  direct: i => i.action === 'add',
  description: 'Notatnik użytkownika w telefonie: dodaje notatkę, odczytuje notatki i oferty, także z jednej kategorii, przenosi ostatnią notatkę do kategorii albo kasuje notatki (oferty zostają).',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'list', 'find', 'move', 'clear'] }, cat: { type: 'string', description: 'kategoria notatki, na przykład Dom albo Praca' }, text: { type: 'string', description: 'treść nowej notatki albo słowa do znalezienia' } }, required: ['action'], additionalProperties: false },
  match(text) {
    const t = norm(text);
    if (/^(prosze )?(otworz|pokaz)( mi)?( moj| moje)? (notatnik|schowek|oferty)[.]?$/.test(t)) return { action: 'open' };
    // Kasowanie zawsze dopytuje, a zdanie o jednej notatce nie może skasować wszystkich.
    const del = t.match(/^(?:prosze )?(?:usun|skasuj|wyczysc)(?: mi)? (.*notat.*?)[.]?$/)?.[1];
    if (del) { const c = del.match(/^(?:wszystkie )?(?:moje )?notatki (?:z|w) (?:kategorii )?(.+)$/); if (c) return { action: 'clear', cat: findCat(c[1]) ?? c[1], ask: true }; return /^(?:wszystkie |cale )?(?:moje |swoje )?(?:notatki|notatnik)$/.test(del) ? { action: 'clear', ask: true } : /^(?:moja |te |ta )?ostatni\w+ notatke$/.test(del) ? { action: 'last', ask: true } : { action: 'one' }; }
    if (/^(?:jakie (?:mam |sa )|pokaz |moje )?kategorie(?: notatek| w notatniku)?[.]?$/.test(t)) return { action: 'cats' };
    const move = text.match(/^(?:(?:przenieś|wrzuć|przypisz) (?:tę |tą |moją )?(?:ostatnią )?|(?:daj|dodaj|zapisz) (?:tę |tą |ostatnią )(?:ostatnią )?)notatkę (?:do|w) (?:kategorii |kategorię )([^:,]{2,30}?)[.!]*$/iu); if (move) return { action: 'move', cat: move[1] };
    const show = text.match(/^(?:(?:pokaż|otwórz|przeczytaj|sprawdź)(?: mi)?|jakie mam|moje)?\s*(?:moje )?notatki (?:(?:z|w|do) )?(kategorii )?(.{2,30}?)[.?!]*$/iu), known = show && findCat(show[2]); if (show && (known || show[1])) return { action: 'list', cat: known ?? show[2] };
    const put = text.match(/^(?:(?:zapisz|dodaj|zanotuj|nowa|zrób)(?: mi)? ?)?(?:notatk[ęa] )?(?:w|do|pod) (kategorii |kategorię )?([^:,]{2,30})[:,]\s*(.{2,})$/isu), to = put && (findCat(put[2]) ?? (put[1] ? put[2] : null)); if (to && /^(?:zapisz|dodaj|zanotuj|nowa|zrób|notatk)/i.test(text) && (put[1] || /notat/i.test(text.split(/[:,]/)[0]))) return { action: 'add', cat: to, text: put[3].replace(/[.!]$/, '') };
    const first = text.match(/^(?:zapisz|dodaj|zanotuj|zrób|nowa)(?: mi)? (?:notatk[ęa] )?(?:w|do) (?:kategorii|kategorię) (\S+) (.{2,})$/iu); if (first && findCat(first[1])) return { action: 'add', cat: findCat(first[1]), text: first[2].replace(/^(?:że|żeby) /i, '').replace(/[.!]$/, '') };
    const find = text.match(/^(?:znajdź|poszukaj|pokaż|przeczytaj)(?:\s+mi)?\s+(?:notatk[ęi]|w notatkach)\s+(?:o |ze |z |na temat )?(.{2,}?)[.?!]*$/iu); if (find) return { action: 'find', text: find[1] };
    if (/(przeczytaj|pokaz|jakie|co mam|co jest|moje)\b.*notat/.test(t)) return { action: 'list' };
    const m = text.match(/^(?:proszę\s+)?(?:zanotuj|zapisz|zapamiętaj)(?:\s+mi)?(?:\s+w (?:notatkach|notatniku))?(?:\s+notatkę(?=:?\s+\S))?(?:\s*[,:]?\s*(?:że|żeby)\s)?\s*[,:]?\s*(.{2,})$/isu);
    return m ? { action: 'add', text: m[1].replace(/[.!]$/, '') } : null;
  },
  run({ action, text, cat, ask }, ctx) {
    const notes = allNotes(), known = cat ? findCat(cat) : null;
    if (action === 'cats') { const l = usedCats(); return l.length ? { say: `Masz kategorie: ${l.join(', ')}.`, picks: l.map(c => ({ label: c, run: () => ctx.openNotebook?.(c) })) } : { say: 'Nie masz jeszcze notatek z kategorią. Powiedz na przykład „Zapisz w kategorii dom: wymienić żarówkę”.' }; }
    if (action === 'one') { ctx.openNotebook?.(); return { say: 'Wybierz notatkę i dotknij „Usuń”.' }; }
    if (action === 'move') { const n = notes.at(-1); if (!n) return { say: 'Nie masz jeszcze żadnych notatek.' }; if (!cat) return { say: 'Do której kategorii?' }; setNoteCat(n.id, known ?? cat); return { say: `Gotowe. „${titleOf(n)}” jest w kategorii ${known ?? cleanCat(cat)}.`, gesture: 'nod', undo: () => { setNoteCat(n.id, n.cat); return 'Cofnięte.'; } }; }
    if (action === 'last') { const n = notes.at(-1); return n ? { say: `Usunąć notatkę „${titleOf(n)}”?`, picks: [{ label: 'Tak, usuń', run: () => { removeNote(n.id); ctx.reply?.({ say: 'Usunięta.' }); } }] } : { say: 'Nie masz jeszcze żadnych notatek.' }; }
    if (action === 'open') { ctx.openNotebook?.(); return { say: 'Otwieram notatnik.' }; }
    if (action === 'add') {
      if (!text?.trim()) return { say: 'Nie wiem, co zapisać.' };
      const n = addNote(text, 'notatka', undefined, known ?? cat); return { say: n.cat ? `Zapisałem w kategorii ${n.cat}${text.length > 120 ? '' : `: ${text}`}.` : text.length > 120 ? 'Zapisałem w notatniku.' : `Zapisałem: ${text}.`, gesture: 'nod' };
    }
    if (action === 'find') { // odmiana: porównuję początki słów
      const stems = norm(text).split(' ').filter(w => w.length > 2).map(w => w.slice(0, Math.max(3, w.length - 2))), hit = notes.filter(n => stems.length && stems.every(s => norm(n.text ?? '').includes(s))).reverse().slice(0, 3);
      return hit.length ? { say: hit.map(n => (n.text.length > 300 ? `${n.text.slice(0, 300)}…` : n.text)).join(' Następna: ') } : { say: `Nie mam notatki o tym: ${text}.` };
    }
    if (action === 'clear') {
      const mine = notes.filter(n => n.kind !== 'oferta' && (!cat || n.cat === known)); if (!mine.length) return { say: cat ? `Nie mam notatek w kategorii ${known ?? cleanCat(cat)}.` : 'Nie masz notatek do usunięcia.' };
      if (ask) return { say: `Usunąć ${mine.length} ${plural(mine.length, 'notatkę', 'notatki', 'notatek')}${cat ? ` z kategorii ${known}` : ''}? Tego nie cofnę.`, picks: [{ label: 'Tak, usuń', run: () => { const r = this.run({ action, cat }, ctx); ctx.reply?.(r); } }] };
      mine.forEach(n => removeNote(n.id)); if (cat) return { say: `Notatki z kategorii ${known} usunięte.` };
      return { say: mine.length < notes.length ? 'Notatki wyczyszczone. Oferty zostawiłem w notatniku.' : 'Notatki wyczyszczone.' };
    }
    if (cat) { const l = notes.filter(n => known && n.cat === known); if (!l.length) return { say: `Nie mam notatek w kategorii ${known ?? cleanCat(cat)}.`, data: [] }; return { say: `W kategorii ${known} masz ${l.length} ${plural(l.length, 'notatkę', 'notatki', 'notatek')}: ${l.map(titleOf).join('; ')}.`, picks: [{ label: 'Otwórz w notatniku', run: () => ctx.openNotebook?.(known) }], data: l.map(n => ({ rodzaj: n.kind, tekst: n.text })) }; }
    return notes.length ? { say: `Masz ${notes.length} ${plural(notes.length, 'notatkę', 'notatki', 'notatek')}: ${notes.map(titleOf).join('; ')}.`, data: notes.map(n => ({ rodzaj: n.kind, tekst: n.text })) } : { say: 'Nie masz jeszcze żadnych notatek.', data: [] };
  },
};
