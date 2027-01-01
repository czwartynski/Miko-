// Apteczka: { id, name, count, unit? (ml, op; bez pola tabletki), dose (ile naraz), rem (numer przypomnienia cyklicznego albo null, gdy lek jest doraźny), use? (na co), exp? (ważny do końca miesiąca RRRR-MM), warned? }.
// Każde „Zrobione” przy przypomnieniu odejmuje dawkę, doraźne odejmuje „Wziąłem”. Zakup z ceną trafia do wydatków. Opisy „na co” wpisuje użytkownik, Miko niczego nie poleca. Bez AI.
import { store } from './settings.js';
import { addReminder, allReminders, doneHooks } from './reminders.js';
import { addShopping } from './share-list.js';
import { describeRepeat } from './skills/reminder.js';
import { bestNames } from './names.js';
import { addExpense, allExpenses, money, removeExpense, total } from './expenses.js';
import { planLinked } from './planned.js';
import { norm, plural } from './skills/util.js';
const $ = id => document.getElementById(id), el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const WARN = 7;
export const allMeds = () => store.get('meds', []);
const save = l => { if (!store.set('meds', l)) throw new Error('Pamięć urządzenia jest pełna.'); };
const num = n => String(Math.round(n * 100) / 100).replace('.', ',');
export const pills = (n, unit) => unit === 'ml' ? `${num(n)} ml` : unit === 'op' ? `${num(n)} ${n % 1 ? 'opakowania' : plural(n, 'opakowanie', 'opakowania', 'opakowań')}` : `${num(n)} ${n % 1 ? 'tabletki' : plural(n, 'tabletka', 'tabletki', 'tabletek')}`;
// ---- ważność: opakowania mają miesiąc i rok, lek jest dobry do końca tego miesiąca
const MON = ['stycz', 'lut', 'mar', 'kwie', 'maj', 'czerw', 'lip', 'sierp', 'wrze', 'pazdz', 'listopad', 'grud'], GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
export function parseExp(s, now = new Date()) { // „2027-05”, „05.2027”, „5/27”, „maja 2027”, „maja”
  const t = norm(String(s ?? '')).replace(/[,;]/g, ' '), full = y => y < 100 ? 2000 + y : y; let y, m, k;
  if (k = t.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/)) [y, m] = [+k[1], +k[2]]; else if (k = t.match(/^(?:\d{1,2}[./-])?(\d{1,2})\s?[./-]\s?(\d{4}|\d{2})$/)) [y, m] = [full(+k[2]), +k[1]];
  else if (k = t.match(/^(?:\d{1,2} )?(?:konca )?(\p{L}+)(?: (\d{4}|\d{2}))?(?: r\w*\.?)?$/u)) { m = MON.findIndex(x => k[1].startsWith(x)) + 1; if (!m) return null; y = k[2] ? full(+k[2]) : now.getFullYear() + (m < now.getMonth() + 1 ? 1 : 0); }
  return y >= 2000 && y < 2100 && m >= 1 && m <= 12 ? `${y}-${String(m).padStart(2, '0')}` : null;
}
const endOf = exp => { const [y, m] = exp.split('-').map(Number); return new Date(y, m, 1); }; // pierwszy dzień, gdy już po terminie
const expName = exp => { const [y, m] = exp.split('-').map(Number); return `końca ${GEN[m - 1]} ${y}`; };
export const isOld = (m, now = Date.now()) => Boolean(m.exp) && now >= +endOf(m.exp);
export const isSoon = (m, now = Date.now()) => Boolean(m.exp) && !isOld(m, now) && +endOf(m.exp) - now <= 31 * 864e5;
export const expText = m => !m.exp ? '' : isOld(m) ? 'po terminie ważności' : `ważne do ${expName(m.exp)}`;
// O 9:00, miesiąc przed końcem ważności i dzień po nim. Tylko to, czego coś zostało.
export const wantedMeds = list => list.filter(m => m.exp && m.count > 0).flatMap(m => [[-30, `apteczka: ${m.name}, ważne już tylko do ${expName(m.exp)}`], [0, `apteczka: ${m.name}, minął termin ważności`]].map(([n, text]) => { const d = endOf(m.exp); d.setDate(d.getDate() + n); d.setHours(9); return { id: m.id, key: `med|${m.id}|${m.exp}|${n}|${m.name}`, at: +d, text }; }));
export const planMeds = () => planLinked('med', () => wantedMeds(allMeds()));
// ---- zakupy: kwota trafia do wydatków jako „leki: nazwa”
const PAID = /^(lek(i|ow|ami)?|lekarstw\p{L}*|apte(k|c)\p{L}*)$/u;
export const isMedCost = e => norm(e.what ?? '').split(/[^\p{L}]+/u).some(w => PAID.test(w));
export const payFor = (name, cost) => addExpense({ amount: cost, what: `leki: ${name}` });
export function spent(now = new Date()) { const sum = from => { const l = allExpenses().filter(e => e.at >= +from && isMedCost(e)); return l.length ? total(l) : ''; }; return { month: sum(new Date(now.getFullYear(), now.getMonth(), 1)), year: sum(new Date(now.getFullYear(), 0, 1)) }; }
// „na ból głowy” porównuję z tym, co użytkownik sam wpisał
export function forUse(q) { const stems = norm(q).split(/[^\p{L}]+/u).filter(w => w.length > 2).map(w => w.slice(0, Math.max(3, w.length - 2))); return stems.length ? allMeds().filter(m => m.use && stems.every(s => norm(m.use).split(/[^\p{L}]+/u).some(w => w.startsWith(s)))) : []; }
export const findMeds = q => bestNames(q, allMeds());
export const parseCount = s => { const n = Number(String(s ?? '').trim().replace(',', '.')); return n >= 0 && n < 1e5 && String(s).trim() ? n : null; };
export const planOf = m => allReminders().find(r => r.id === m.rem && r.repeat);
export function daysLeft(m) { // null: nie wiem, bo lek nie ma przypomnienia
  const p = planOf(m)?.repeat; if (!p) return null; const perDay = p.times.length * (p.monthday ? 1 / 30 : (p.days?.length || 7) / 7);
  return Math.floor(m.count / (m.dose * perDay) + 1e-9);
}
const forDays = n => n === null ? '' : n < 1 ? 'nie wystarczy na cały dzień' : `wystarczy na ${n} ${plural(n, 'dzień', 'dni', 'dni')}`;
export const line = m => `${m.name}: ${m.count > 0 ? pills(m.count, m.unit) : 'nic nie zostało'}${m.count > 0 && daysLeft(m) !== null ? `, ${forDays(daysLeft(m))}` : ''}${m.count > 0 && (isOld(m) || isSoon(m)) ? `, ${expText(m)}` : ''}`;
export const lowMeds = () => allMeds().filter(m => { const n = daysLeft(m); return n !== null && n <= WARN; });
// Jedno ostrzeżenie i jeden wpis na listę zakupów na tydzień przed końcem, potem przypominam już przy każdej dawce z ostatnich dwóch dni.
function check(m) {
  const n = daysLeft(m); if (n === null || n > WARN) return [m.warned ? { ...m, warned: false } : m, ''];
  if (m.warned) return [m, n <= 2 ? `${line(m)}.` : '']; let list = '';
  try { list = addShopping([m.name]).fresh.length ? ' Dopisałem go do listy zakupów.' : ' Jest już na liście zakupów.'; } catch (e) { console.warn(e); }
  return [{ ...m, warned: true }, `Kończy się lek. ${line(m)}.${list}`];
}
export function putMed({ id, name, count, dose = 1, rem, unit, use, exp }) {
  name = String(name ?? '').trim().slice(0, 60); if (!name) throw new Error('Wpisz nazwę leku.'); if (!(count >= 0)) throw new Error('Wpisz, ile tego masz.'); if (!(dose > 0)) throw new Error('Wpisz, ile bierzesz naraz.');
  const raw = { ...allMeds().find(x => x.id === id), id: id ?? crypto.randomUUID(), name: name[0].toUpperCase() + name.slice(1), count, dose, rem: rem ?? null };
  for (const [k, v] of [['unit', unit === 'tabl' ? '' : unit], ['use', typeof use === 'string' ? use.trim().slice(0, 80) : use], ['exp', exp]]) if (v) raw[k] = v; else if (v !== undefined) delete raw[k]; // '' kasuje, undefined zostawia
  const [m, note] = check(raw);
  save([...allMeds().filter(x => x.id !== m.id), m].sort((a, b) => a.name.localeCompare(b.name, 'pl'))); return { med: m, note };
}
const round = n => Math.round(n * 100) / 100;
export const refill = (id, n) => { const m = allMeds().find(x => x.id === id); return putMed({ ...m, count: round(m.count + n) }); };
export function takeNow(id, n) { // doraźnie: odejmuję od razu, a gdy się skończy, dopisuję do zakupów
  const m = allMeds().find(x => x.id === id), r = putMed({ ...m, count: Math.max(0, round(m.count - (n ?? m.dose))) }); let more = '';
  if (m.count > 0 && !r.med.count && !r.note) try { more = addShopping([m.name]).fresh.length ? ' Dopisałem do listy zakupów.' : ' Jest już na liście zakupów.'; } catch (e) { console.warn(e); }
  return { ...r, say: r.note || `${line(r.med)}.${more}` };
}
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
    const own = allReminders().filter(r => r.repeat && !r.habit); $('md-rem').replaceChildren(new Option('Doraźnie, bez przypomnienia', ''), new Option('Na stałe, z nowym przypomnieniem', 'new'), ...own.map(r => new Option(`${r.text}, ${describeRepeat(r.repeat)}`, r.id))); $('md-rem').value = rem === undefined ? '' : own.some(r => r.id === rem) ? String(rem) : ''; hours();
  }
  const hours = () => { $('md-hours').hidden = $('md-rem').value !== 'new'; }; $('md-rem').onchange = hours;
  function form(m) { edit = m?.id ?? null; $('md-name').value = m?.name ?? ''; $('md-count').value = m ? num(m.count) : ''; $('md-dose').value = m ? num(m.dose) : '1'; $('md-t1').value = '08:00'; $('md-t2').value = ''; $('md-unit').value = m?.unit ?? 'tabl'; $('md-use').value = m?.use ?? ''; $('md-exp').value = m?.exp ?? ''; $('md-cost').value = ''; $('md-cost-row').hidden = Boolean(edit); plans(m ? m.rem ?? null : undefined); $('md-save').textContent = edit ? 'Zapisz zmiany' : 'Dodaj lek'; $('md-cancel').hidden = !edit; }
  function list() {
    const all = allMeds(), s = spent(); $('md-sum').textContent = s.year ? `Wydatki na leki: ${s.month || '0 zł'} w tym miesiącu, ${s.year} w tym roku.` : '';
    const card = m => {
      const n = daysLeft(m), p = planOf(m), more = el('input', { type: 'text', inputMode: 'decimal', placeholder: m.unit === 'op' ? 'Ile, np. 1' : 'Ile, np. 30' }), cost = el('input', { type: 'text', inputMode: 'decimal', placeholder: 'Cena w zł' }), take = el('button', { type: 'button', textContent: 'Odejmij dawkę' }), add = el('button', { type: 'button', textContent: 'Dokupione' }), fix = el('button', { type: 'button', textContent: 'Popraw' }), x = el('button', { type: 'button', textContent: 'Usuń' });
      more.setAttribute('aria-label', `Ile dokupiono: ${m.name}`); cost.setAttribute('aria-label', `Cena: ${m.name}`); for (const [k, t] of [[add, 'Dokupione'], [take, 'Odejmij dawkę'], [fix, 'Popraw'], [x, 'Usuń']]) k.setAttribute('aria-label', `${t}: ${m.name}`);
      add.onclick = () => { const c = parseCount(more.value); const paid = price(cost.value); if (!c) return info('Wpisz, ile dokupiono.'); if (paid === null) return info('Nie rozumiem ceny.'); try { const r = refill(m.id, c); if (paid) payFor(m.name, paid); info(`${line(r.med)}.${paid ? ` Do wydatków: ${money(paid)}.` : ''}${m.exp ? ' Sprawdź, czy nowe opakowanie ma inną datę ważności.' : ''}`); plan(); } catch (e) { info(e.message); } list(); };
      take.onclick = () => { try { info(takeNow(m.id).say); plan(); } catch (e) { info(e.message); } list(); };
      fix.onclick = () => { form(m); $('md-new').open = true; info(''); $('dlg-meds').scrollTop = 0; }; x.onclick = () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Na pewno?'; return; } removeMed(m.id); if (edit === m.id) form(); info(p ? 'Usunięte. Przypomnienie zostało.' : 'Usunięte.'); plan(); list(); };
      return el('div', { className: `item wide${n !== null && n <= WARN || isOld(m) ? ' late' : ''}` }, el('div', { className: 'rem' }, el('span', { textContent: line(m) }), el('small', { textContent: [m.use, p ? `${describeRepeat(p.repeat)}, naraz ${num(m.dose)}` : '', isOld(m) || isSoon(m) ? '' : expText(m)].filter(Boolean).join(', ') })), el('div', { className: 'row' }, more, cost, add), el('div', { className: 'row' }, ...(p || !m.count || isOld(m) ? [] : [take]), fix, x));
    };
    const old = all.filter(m => isOld(m)), good = all.filter(m => !isOld(m)), group = (title, l, note) => l.length ? [el('h3', { textContent: title }), ...(note ? [el('p', { textContent: note })] : []), ...l.map(card)] : [];
    $('md-list').replaceChildren(...group('Po terminie', old, 'Przeterminowane leki przyjmuje wiele aptek.'), ...group('Biorę na stałe', good.filter(planOf)), ...group('Doraźne', good.filter(m => !planOf(m))), ...(all.length ? [] : [el('p', { textContent: 'Apteczka jest jeszcze pusta.' })]));
  }
  const price = v => { const s = String(v).replace(/\s|zł/g, ''); return s ? parseCount(s) : 0; }, plan = () => planMeds().catch(e => { console.warn(e); info(e.message); });
  $('md-form').onsubmit = async e => {
    e.preventDefault(); const count = parseCount($('md-count').value), dose = parseCount($('md-dose').value), name = $('md-name').value.trim(), v = $('md-rem').value, typed = $('md-exp').value.trim(), exp = typed ? parseExp(typed) : '', paid = edit ? 0 : price($('md-cost').value);
    if (!name) return info('Wpisz nazwę leku.'); if (count === null) return info('Wpisz, ile tego masz.'); if (exp === null) return info('Wpisz ważność jako miesiąc i rok, na przykład 05.2027.'); if (paid === null) return info('Nie rozumiem ceny.'); if (!dose) return info('Wpisz, ile bierzesz naraz.'); if (v === 'new' && !$('md-t1').value) return info('Podaj godzinę.');
    $('md-save').disabled = true;
    try { const rem = v === 'new' ? (await addPlan(name, [$('md-t1').value, $('md-t2').value].filter(Boolean))).id : v ? Number(v) : null, r = putMed({ id: edit ?? undefined, name, count, dose, rem, unit: $('md-unit').value, use: $('md-use').value, exp }); if (paid) payFor(r.med.name, paid); form(); info(r.note || `Zapisane. ${line(r.med)}.`); list(); plan(); } catch (x) { console.warn(x); info(x.message); }
    $('md-save').disabled = false;
  };
  $('md-cancel').onclick = () => { form(); info(''); };
  return { refresh: list, open(o) { form(o?.edit ? { ...allMeds().find(m => m.id === o.edit) } : undefined); if (o?.edit) { $('md-rem').value = 'new'; hours(); } $('md-new').open = Boolean(o?.edit || o?.name || !allMeds().length); info(''); if (o?.name) $('md-name').value = o.name; if (o?.count) $('md-count').value = num(o.count); list(); if (!$('dlg-meds').open) $('dlg-meds').showModal(); $('dlg-meds').scrollTop = 0; } };
}
