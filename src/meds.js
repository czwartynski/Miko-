// Zapas leków: { id, name, count, dose (ile naraz), rem (numer przypomnienia cyklicznego), warned? }. Każde „Zrobione” przy tym przypomnieniu odejmuje dawkę. Bez AI.
import { store } from './settings.js';
import { addReminder, allReminders, doneHooks } from './reminders.js';
import { addShopping } from './share-list.js';
import { describeRepeat } from './skills/reminder.js';
import { bestNames } from './names.js';
import { plural } from './skills/util.js';
const $ = id => document.getElementById(id), el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const WARN = 7;
export const allMeds = () => store.get('meds', []);
const save = l => { if (!store.set('meds', l)) throw new Error('Pamięć urządzenia jest pełna.'); };
const num = n => String(Math.round(n * 100) / 100).replace('.', ',');
export const pills = n => `${num(n)} ${n % 1 ? 'tabletki' : plural(n, 'tabletka', 'tabletki', 'tabletek')}`;
export const findMeds = q => bestNames(q, allMeds());
export const parseCount = s => { const n = Number(String(s ?? '').trim().replace(',', '.')); return n >= 0 && n < 1e5 && String(s).trim() ? n : null; };
export const planOf = m => allReminders().find(r => r.id === m.rem && r.repeat);
export function daysLeft(m) { // null: nie wiem, bo lek nie ma przypomnienia
  const p = planOf(m)?.repeat; if (!p) return null; const perDay = p.times.length * (p.monthday ? 1 / 30 : (p.days?.length || 7) / 7);
  return Math.floor(m.count / (m.dose * perDay) + 1e-9);
}
const forDays = n => n === null ? '' : n < 1 ? 'nie wystarczy na cały dzień' : `wystarczy na ${n} ${plural(n, 'dzień', 'dni', 'dni')}`;
export const line = m => `${m.name}: ${m.count > 0 ? pills(m.count) : 'nic nie zostało'}${m.count > 0 && daysLeft(m) !== null ? `, ${forDays(daysLeft(m))}` : ''}`;
export const lowMeds = () => allMeds().filter(m => { const n = daysLeft(m); return n !== null && n <= WARN; });
// Jedno ostrzeżenie i jeden wpis na listę zakupów na tydzień przed końcem, potem przypominam już przy każdej dawce z ostatnich dwóch dni.
function check(m) {
  const n = daysLeft(m); if (n === null || n > WARN) return [m.warned ? { ...m, warned: false } : m, ''];
  if (m.warned) return [m, n <= 2 ? `${line(m)}.` : '']; let list = '';
  try { list = addShopping([m.name]).fresh.length ? ' Dopisałem go do listy zakupów.' : ' Jest już na liście zakupów.'; } catch (e) { console.warn(e); }
  return [{ ...m, warned: true }, `Kończy się lek. ${line(m)}.${list}`];
}
export function putMed({ id, name, count, dose = 1, rem }) {
  name = String(name ?? '').trim().slice(0, 60); if (!name) throw new Error('Wpisz nazwę leku.'); if (!(count >= 0)) throw new Error('Wpisz, ile masz tabletek.'); if (!(dose > 0)) throw new Error('Wpisz, ile bierzesz naraz.');
  const [m, note] = check({ ...allMeds().find(x => x.id === id), id: id ?? crypto.randomUUID(), name: name[0].toUpperCase() + name.slice(1), count, dose, rem: rem ?? null });
  save([...allMeds().filter(x => x.id !== m.id), m].sort((a, b) => a.name.localeCompare(b.name, 'pl'))); return { med: m, note };
}
export const refill = (id, n) => { const m = allMeds().find(x => x.id === id); return putMed({ ...m, count: m.count + n }); };
export const removeMed = id => save(allMeds().filter(m => m.id !== id));
export const relink = (from, to) => { if (allMeds().some(m => m.rem === from)) save(allMeds().map(m => m.rem === from ? { ...m, rem: to } : m)); }; // przypomnienie po edycji ma nowy numer
export function takeDose(rem) {
  const notes = [], all = allMeds(); if (!all.some(m => m.rem === rem)) return '';
  save(all.map(m => { if (m.rem !== rem || !(m.count > 0)) return m; const [x, note] = check({ ...m, count: Math.max(0, Math.round((m.count - m.dose) * 100) / 100) }); if (note) notes.push(note); return x; })); return notes.join(' ');
}
doneHooks.push(r => takeDose(r.repeat ? r.id : r.of));
export const addPlan = (name, times) => addReminder({ text: name, repeat: { times: [...new Set(times)].sort() } });

export function createMeds() {
  let edit = null; const info = t => { $('md-info').textContent = t; };
  function plans(rem) {
    const own = allReminders().filter(r => r.repeat && !r.habit); $('md-rem').replaceChildren(new Option('Nowe przypomnienie', 'new'), ...own.map(r => new Option(`${r.text}, ${describeRepeat(r.repeat)}`, r.id)), new Option('Bez przypomnienia', '')); $('md-rem').value = rem === undefined ? 'new' : own.some(r => r.id === rem) ? String(rem) : ''; hours();
  }
  const hours = () => { $('md-hours').hidden = $('md-rem').value !== 'new'; }; $('md-rem').onchange = hours;
  function form(m) { edit = m?.id ?? null; $('md-name').value = m?.name ?? ''; $('md-count').value = m ? num(m.count) : ''; $('md-dose').value = m ? num(m.dose) : '1'; $('md-t1').value = '08:00'; $('md-t2').value = ''; plans(m ? m.rem ?? null : undefined); $('md-save').textContent = edit ? 'Zapisz zmiany' : 'Dodaj lek'; $('md-cancel').hidden = !edit; }
  function list() {
    const all = allMeds(); $('md-list').replaceChildren(...all.map(m => {
      const n = daysLeft(m), p = planOf(m), more = el('input', { type: 'text', inputMode: 'decimal', placeholder: 'np. 30' }), add = el('button', { type: 'button', textContent: 'Dolicz' }), fix = el('button', { type: 'button', textContent: 'Popraw' }), x = el('button', { type: 'button', textContent: 'Usuń' });
      more.setAttribute('aria-label', `Ile dokupiono: ${m.name}`); for (const [k, t] of [[add, 'Dolicz'], [fix, 'Popraw'], [x, 'Usuń']]) k.setAttribute('aria-label', `${t}: ${m.name}`);
      add.onclick = () => { const c = parseCount(more.value); if (!c) return info('Wpisz, ile tabletek dokupiono.'); try { info(`${line(refill(m.id, c).med)}.`); } catch (e) { info(e.message); } list(); };
      fix.onclick = () => { form(m); info(''); $('dlg-meds').scrollTop = 0; }; x.onclick = () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Na pewno?'; return; } removeMed(m.id); if (edit === m.id) form(); info('Usunięte. Przypomnienie zostało.'); list(); };
      return el('div', { className: `item wide${n !== null && n <= WARN ? ' late' : ''}` }, el('div', { className: 'rem' }, el('span', { textContent: line(m) }), el('small', { textContent: p ? `${describeRepeat(p.repeat)}, naraz ${num(m.dose)}` : 'bez przypomnienia, więc sam nie odejmuję' })), el('div', { className: 'row' }, more, add, fix, x));
    }), ...(all.length ? [] : [el('p', { textContent: 'Nie masz jeszcze żadnych leków.' })]));
  }
  $('md-form').onsubmit = async e => {
    e.preventDefault(); const count = parseCount($('md-count').value), dose = parseCount($('md-dose').value), name = $('md-name').value.trim(), v = $('md-rem').value;
    if (!name) return info('Wpisz nazwę leku.'); if (count === null) return info('Wpisz, ile masz tabletek.'); if (!dose) return info('Wpisz, ile bierzesz naraz.'); if (v === 'new' && !$('md-t1').value) return info('Podaj godzinę.');
    $('md-save').disabled = true;
    try { const rem = v === 'new' ? (await addPlan(name, [$('md-t1').value, $('md-t2').value].filter(Boolean))).id : v ? Number(v) : null, r = putMed({ id: edit ?? undefined, name, count, dose, rem }); form(); info(r.note || `Zapisane. ${line(r.med)}.`); list(); } catch (x) { console.warn(x); info(x.message); }
    $('md-save').disabled = false;
  };
  $('md-cancel').onclick = () => { form(); info(''); };
  return { refresh: list, open(o) { form(); info(''); if (o?.name) $('md-name').value = o.name; if (o?.count) $('md-count').value = num(o.count); list(); if (!$('dlg-meds').open) $('dlg-meds').showModal(); $('dlg-meds').scrollTop = 0; } };
}
