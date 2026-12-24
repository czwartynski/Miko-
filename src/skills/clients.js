import { norm } from './util.js';
import { allNotes, titleOf } from '../notes-store.js';
import { allClients, findClients, historyOf, putClient } from '../clients.js';
import { mentions } from '../names.js';
const PHONE = /(?:\+?\d[\d -]{7,}\d)/, MAIL = /[^\s,]+@[^\s,]+\.[a-z]{2,}/i;
export default {
  name: 'klienci', direct: i => i.action !== 'find' || i.explicit,
  description: 'Kartoteka klientów: notatki, oferty, nagrania i przypomnienia dotyczące danej osoby lub firmy. Użyj przy pytaniu, co ustalono z kimś.',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['find', 'list'] }, name: { type: 'string' } }, required: ['action'], additionalProperties: false },
  match(raw) {
    const text = raw.normalize('NFC').replace(/[?!„”"]/g, '').replace(/[. ]+$/, '').trim(), t = norm(text);
    if (/^(prosze )?(otworz |pokaz )?(moi |moich |moja )?(klienci|klientow|kartoteke|kartoteka)( klientow)?$/.test(t)) return { action: 'open' };
    const add = text.match(/^(?:proszę\s+)?(?:dodaj|zapisz)\s+(?:nowego\s+|nową\s+)?(?:klienta|klientkę|firmę do klientów)[\s:,]+(.+)$/iu);
    if (add) { const phone = add[1].match(PHONE)?.[0] ?? '', email = add[1].match(MAIL)?.[0] ?? '', name = add[1].replace(phone, '').replace(email, '').replace(/\b(telefon|tel|numer|mail|e-mail|email)\b\.?:?/giu, '').replace(/[\s,]+$/, '').replace(/\s*,\s*$/, '').trim(); return name ? { action: 'add', name, phone: phone.trim(), email } : null; }
    const m = text.match(/^(?:proszę\s+)?(?:co\s+(?:ustaliłem|ustaliłam|ustaliliśmy|mam|wiesz|wiemy)\s+(?:z|ze|o|od|na temat)|(?:pokaż|otwórz)(?: mi)?\s+(?:klienta|klientkę|kartę|historię(?: klienta)?)|co\s+(?:z|ze)\s+klientem)\s+(.+)$/iu);
    if (!m) return null; const name = m[1].replace(/^(klientem|klientką|klienta|firmą|firmy|panem|panią|pana|pani)\s+/iu, ''), explicit = /klient|kart|histori|ustal/.test(t);
    if (!explicit && !findClients(name).length) return null; // „co wiesz o Wenus” to nie klient
    return { action: 'find', name, explicit };
  },
  run({ action, name = '', phone, email }, ctx) {
    if (action === 'open' || action === 'list') { if (action === 'open') ctx.openClients?.(); const all = allClients(); return { say: all.length ? `Klientów w kartotece: ${all.length}.` : 'Kartoteka jest pusta. Powiedz na przykład: dodaj klienta Jan Kowalski, telefon 500 600 700.', data: all.map(c => c.name) }; }
    if (action === 'add') { const c = putClient({ name, phone, email }); ctx.openClients?.(c); return { say: `Dodałem klienta: ${c.name}.`, gesture: 'nod' }; }
    const hit = findClients(name); if (hit.length > 1) return { say: 'Pasuje kilka osób. Wybierz jedną.', picks: hit.slice(0, 6).map(c => ({ label: c.name, run: () => ctx.openClients?.(c) })), data: hit.map(c => c.name) };
    const c = hit[0], notes = c ? historyOf(c).notes : allNotes().filter(n => mentions(n.text, name)).sort((a, b) => b.at - a.at), rem = c ? historyOf(c).reminders : [];
    if (!c && !notes.length) return { say: `Nie mam nic o: ${name}.`, data: [] };
    if (c) ctx.openClients?.(c);
    return { say: notes.length ? `${c?.name ?? name}: ${notes.length === 1 ? 'jeden wpis' : `wpisów: ${notes.length}`}. Ostatni: ${titleOf(notes[0])}.` : `Mam kartę klienta ${c.name}, ale jeszcze bez notatek.`, data: { klient: c && { nazwa: c.name, uwagi: c.info }, wpisy: notes.slice(0, 12).map(n => ({ rodzaj: n.kind, dzien: new Date(n.at).toLocaleDateString('pl'), tekst: n.text.slice(0, 2500) })), przypomnienia: rem.map(r => r.text) } };
  },
};
