// Szukanie we wszystkim, co jest w urządzeniu: notatki, listy, przypomnienia, klienci, daty, wydatki i szablony. Bez AI i bez internetu.
import { store } from './settings.js';
import { allNotes, titleOf } from './notes-store.js';
import { allReminders, nameOf } from './reminders.js';
import { allClients } from './clients.js';
import { allDates } from './important.js';
import { line } from './skills/important.js';
import { allExpenses, money } from './expenses.js';
import { line as billLine, openBills } from './bills.js';
import { allMeds, line as medLine } from './meds.js';
import { allWar, line as warLine } from './warranty.js';
import { allCar, describe } from './car.js';
import { allFacts, describe as factText } from './memory.js';
import { norm } from './skills/util.js';
const $ = id => document.getElementById(id), day = ms => new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'short', year: 'numeric' }).format(ms);
const stems = q => norm(q).split(/[^\p{L}\d]+/u).filter(w => w.length > 1).map(w => w.length > 3 ? w.slice(0, Math.max(3, w.length - 2)) : w);
const has = (text, s) => { const words = norm(text).split(/[^\p{L}\d]+/u); return s.every(x => words.some(w => w.startsWith(x))) || (s.length === 1 && s[0].length > 4 && norm(text).includes(s[0])); };
const part = (text, s) => { const flat = text.replace(/\s+/g, ' ').trim(), i = norm(flat).indexOf(s[0]); return flat.length < 130 ? flat : `${i > 50 ? '…' : ''}${flat.slice(Math.max(0, i - 50), Math.max(0, i - 50) + 120).trim()}…`; };
export function search(q) {
  const s = stems(q); if (!s.length) return []; const out = [], add = (kind, text, small, go) => { if (has(`${text} ${small ?? ''}`, s)) out.push({ kind, text, small, go }); };
  for (const n of allNotes().slice().reverse()) if (has(n.cat ? `${n.text} ${n.cat}` : n.text, s)) out.push({ kind: { oferta: 'Oferta', rachunek: 'Rachunek' }[n.kind] ?? 'Notatka', text: titleOf(n), small: `${day(n.at)}. ${part(n.text, s)}`, go: 'notes', full: n.text });
  for (const l of ['zakupy', 'zadania']) for (const [k, end] of [['list', ''], ['done', ', zrobione']]) for (const t of store.get(`${k}-${l}`, [])) add(l === 'zakupy' ? 'Zakupy' : 'Zadanie', t, end.slice(2), l);
  for (const r of allReminders()) add('Przypomnienie', nameOf(r), r.repeat ? 'cykliczne' : day(r.at), 'reminders');
  for (const c of allClients()) add('Klient', c.name, [c.phone, c.email, c.info].filter(Boolean).join(', '), c);
  for (const d of allDates()) add('Ważna data', line(d), '', 'dates');
  for (const b of openBills()) add('Rachunek', billLine(b), '', 'bills');
  for (const m of allMeds()) add('Lek', `${medLine(m)}${m.use ? `, ${m.use}` : ''}`, '', 'meds');
  for (const w of allWar()) add('Gwarancja', warLine(w), w.shop ?? '', 'warranty');
  for (const f of allFacts()) add('Pamięć', factText(f), f.phone ?? '', 'memory');
  for (const e of allCar()) add('Auto', describe(e), day(e.at), 'car');
  for (const e of allExpenses().slice().reverse()) add('Wydatek', `${money(e.amount, e.currency)}${e.what ? `, ${e.what}` : ''}`, day(e.at), null);
  for (const t of store.get('templates', [])) add('Szablon', t.name, '', 'docs');
  return out;
}
export function createFind({ go }) {
  let timer = 0;
  function paint() {
    const q = $('find-q').value.trim(), hit = search(q); $('find-info').textContent = !q ? 'Szukam w notatkach, listach, przypomnieniach, klientach, datach, wydatkach, rachunkach, lekach, gwarancjach i dzienniku auta.' : hit.length ? `Znalezione: ${hit.length}.` : 'Nic nie znalazłem.';
    $('find-list').replaceChildren(...hit.slice(0, 60).map(h => { const b = Object.assign(document.createElement(h.go ? 'button' : 'div'), { className: 'hit' }), k = Object.assign(document.createElement('small'), { textContent: h.kind }), t = Object.assign(document.createElement('span'), { textContent: h.text }), s = Object.assign(document.createElement('small'), { textContent: h.small ?? '' }); b.append(k, t, s); if (h.go) { b.type = 'button'; b.onclick = () => { if (h.full && !b.dataset.open) { b.dataset.open = 1; s.textContent = h.full; s.className = 'full'; return; } $('dlg-find').close(); go(h.go); }; } return b; }));
  }
  $('find-q').oninput = () => { clearTimeout(timer); timer = setTimeout(paint, 120); }; $('find-form').onsubmit = e => { e.preventDefault(); paint(); };
  return { open(q = '') { $('find-q').value = q; paint(); if (!$('dlg-find').open) $('dlg-find').showModal(); if (!q) $('find-q').focus(); } };
}
