// Rachunki do zapłaty: { id, name, amount (0 = jeszcze nieznana), every (0 albo co ile miesięcy), due: 'RRRR-MM-DD', day, lead, paid: [{ at, due, amount }], done? }. Bez AI.
import { store } from './settings.js';
import { addExpense, allExpenses, money, removeExpense, total } from './expenses.js';
import { allReminders, doneHooks } from './reminders.js';
import { planLinked } from './planned.js';
import { inDays } from './important.js';
import { addDays, localDate, plural } from './skills/util.js';
import { bestNames } from './names.js';
const $ = id => document.getElementById(id), el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const day = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
export const allBills = () => store.get('bills', []);
const save = l => { if (!store.set('bills', l)) throw new Error('Pamięć urządzenia jest pełna.'); };
export const openBills = () => allBills().filter(b => !b.done).sort((a, b) => a.due < b.due ? -1 : 1);
export const daysTo = (b, now = new Date()) => Math.round((day(b.due) - addDays(now, 0)) / 864e5);
export const findBills = q => bestNames(q, openBills());
export const parseMoney = s => { const n = Number(String(s ?? '').replace(/\s|zł.*$/giu, '').replace(',', '.')); return n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : 0; };
export const everyText = n => !n ? 'jeden raz' : n === 1 ? 'co miesiąc' : n === 12 ? 'co rok' : `co ${n} ${plural(n, 'miesiąc', 'miesiące', 'miesięcy')}`;
export const line = b => `${b.name}${b.amount ? `, ${money(b.amount)}` : ''}, ${new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long' }).format(day(b.due))}, ${daysTo(b) < 0 ? `${-daysTo(b)} ${plural(-daysTo(b), 'dzień', 'dni', 'dni')} po terminie` : inDays(daysTo(b))}`;
export function nextDue(due, every, dayOfMonth) { const d = day(due), x = new Date(d.getFullYear(), d.getMonth() + every, 1), last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(dayOfMonth, last)); return localDate(x); } // 31. dnia w lutym to 28 albo 29
// O 9:00: kilka dni przed terminem, w sam dzień i trzy razy po terminie. Z minionych zostaje ostatnie, żeby jeden rachunek nie czekał na potwierdzenie kilka razy.
export function wantedBills(list, now = Date.now()) {
  return list.filter(b => !b.done).flatMap(b => {
    const at = [-(b.lead ?? 3), 0, 1, 3, 7].filter((n, i, a) => a.indexOf(n) === i).map(n => { const d = addDays(day(b.due), n); d.setHours(9); return { n, at: +d }; }), past = at.filter(x => x.at <= now).at(-1);
    return at.filter(x => x.at > now || x === past).map(x => ({ id: b.id, key: `bill|${b.id}|${b.due}|${x.n}|${b.name}|${b.amount}`, at: x.at, text: `zapłacić: ${b.name}${b.amount ? `, ${money(b.amount)}` : ''}, ${x.n < 0 ? `termin ${inDays(-x.n)}` : x.n === 0 ? 'termin dziś' : `termin minął ${x.n === 1 ? 'wczoraj' : `${x.n} dni temu`}`}` }));
  });
}
export const planBills = () => planLinked('bill', () => wantedBills(allBills()));
export function putBill({ id, name, amount = 0, every = 0, due, lead = 3 }) {
  name = String(name ?? '').trim().slice(0, 60); if (!name) throw new Error('Wpisz, za co jest ten rachunek.');
  if (!/^\d{4}-\d\d-\d\d$/.test(due ?? '') || Number.isNaN(+day(due))) throw new Error('Podaj termin płatności.');
  const old = allBills().find(b => b.id === id), b = { paid: [], ...old, id: id ?? crypto.randomUUID(), name: name[0].toUpperCase() + name.slice(1), amount: Number(amount) || 0, every: Number(every) || 0, due, day: old?.due === due ? old.day : day(due).getDate(), lead: Math.max(0, Math.min(30, Number(lead))) };
  delete b.done; save([...allBills().filter(x => x.id !== b.id), b]); return b;
}
export const removeBill = id => { save(allBills().filter(b => b.id !== id)); return planBills(); };
// Zapłacone: kwota trafia do wydatków, a stały rachunek dostaje następny termin. Stały numer wydatku chroni przed policzeniem dwa razy na dwóch urządzeniach.
export async function payBill(id, amount) {
  const b = allBills().find(x => x.id === id); if (!b || b.done) return null; const sum = amount || b.amount, spent = `b-${id}-${b.due}`;
  if (sum && !allExpenses().some(e => e.id === spent)) addExpense({ id: spent, amount: sum, what: b.name });
  const next = { ...b, paid: [...(b.paid ?? []), { at: Date.now(), due: b.due, amount: sum }].slice(-24), ...(b.every ? { due: nextDue(b.due, b.every, b.day) } : { done: true }) };
  save(allBills().map(x => x.id === id ? next : x)); await planBills();
  return { say: `Zapłacone: ${b.name}${sum ? `, ${money(sum)}. Dopisałem do wydatków` : ''}.${b.every ? ` Następny termin: ${new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long' }).format(day(next.due))}.` : ''}${sum ? '' : ' Nie znam kwoty, więc nie ma jej w wydatkach.'}`, undo: async () => { save(allBills().map(x => x.id === id ? b : x)); removeExpense(spent); await planBills(); return `Cofnięte. ${b.name} znowu czeka na zapłatę.`; } };
}
doneHooks.push(async r => { if (r.link?.k !== 'bill') return ''; const b = allBills().find(x => x.id === r.link.id); return b && r.link.key.split('|')[2] === b.due ? (await payBill(b.id)).say : ''; });
export const isBill = id => allReminders().find(r => r.id === id)?.link?.k === 'bill';
export const sumOpen = list => { const known = list.filter(b => b.amount), n = list.length - known.length, rest = n ? `${n} ${plural(n, 'rachunek', 'rachunki', 'rachunków')} bez kwoty` : ''; return [known.length ? total(known.map(b => ({ currency: 'PLN', amount: b.amount }))) : '', rest].filter(Boolean).join(' i '); };

export function createBills() {
  let edit = null, undo = null; const info = (t, u) => { $('bl-info').textContent = t; undo = u ?? null; $('bl-undo').hidden = !undo; };
  const plan = () => planBills().catch(e => { console.warn(e); info(e.message, undo); });
  const shown = n => n ? String(n).replace('.', ',') : '';
  function form(b) { edit = b?.id ?? null; $('bl-name').value = b?.name ?? ''; $('bl-sum').value = shown(b?.amount); $('bl-due').value = b?.due ?? ''; $('bl-every').value = String(b?.every ?? 0); $('bl-lead').value = String(b?.lead ?? 3); $('bl-save').textContent = edit ? 'Zapisz zmiany' : 'Dodaj rachunek'; $('bl-cancel').hidden = !edit; }
  function list() {
    const open = openBills(), soon = open.filter(b => daysTo(b) <= 30), paid = allBills().flatMap(b => (b.paid ?? []).map(p => ({ ...p, name: b.name }))).sort((a, b) => b.at - a.at).slice(0, 8);
    $('bl-sum-all').textContent = soon.length ? `Do zapłaty w ciągu 30 dni: ${sumOpen(soon)}` : '';
    $('bl-list').replaceChildren(...open.map(b => {
      const ok = el('button', { type: 'button', className: 'primary', textContent: 'Zapłacone' }), fix = el('button', { type: 'button', textContent: 'Popraw' }), x = el('button', { type: 'button', textContent: 'Usuń' }); for (const [k, t] of [[ok, 'Zapłacone'], [fix, 'Popraw'], [x, 'Usuń']]) k.setAttribute('aria-label', `${t}: ${b.name}`);
      ok.onclick = async () => { if (!b.amount) { form(b); info('Wpisz kwotę z rachunku, zapisz zmiany i dotknij „Zapłacone”.'); $('bl-sum').focus(); return; } try { const r = await payBill(b.id); info(r.say, r.undo); } catch (e) { info(e.message); } list(); };
      fix.onclick = () => { form(b); info(''); $('dlg-bills').scrollTop = 0; }; x.onclick = () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Na pewno?'; return; } removeBill(b.id).catch(console.warn); if (edit === b.id) form(); info('Usunięte.'); list(); };
      return el('div', { className: `item wide${daysTo(b) < 0 ? ' late' : ''}` }, el('div', { className: 'rem' }, el('span', { textContent: `${b.name}${b.amount ? `, ${money(b.amount)}` : ''}` }), el('small', { textContent: `${line({ ...b, name: '', amount: 0 }).slice(2)}, ${everyText(b.every)}` })), el('div', { className: 'row' }, ok, fix, x));
    }), ...(open.length ? [] : [el('p', { textContent: 'Nie masz nic do zapłaty.' })]), ...(paid.length ? [el('h3', { textContent: 'Ostatnio zapłacone' }), ...paid.map(p => el('p', { textContent: `${new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'short' }).format(p.at)}: ${p.name}${p.amount ? `, ${money(p.amount)}` : ''}` }))] : []));
  }
  $('bl-form').onsubmit = e => {
    e.preventDefault(); if ($('bl-sum').value.trim() && !parseMoney($('bl-sum').value)) return info('Nie rozumiem kwoty.');
    try { const b = putBill({ id: edit ?? undefined, name: $('bl-name').value, amount: parseMoney($('bl-sum').value), every: $('bl-every').value, due: $('bl-due').value, lead: $('bl-lead').value }); form(); info(`Zapisane: ${line(b)}.`); list(); plan(); } catch (x) { info(x.message); }
  };
  $('bl-cancel').onclick = () => { form(); info(''); }; $('bl-undo').onclick = async () => { const f = undo; info(''); try { info(await f()); } catch (e) { info(e.message); } list(); };
  return { refresh: list, open(o) { form(); info(''); if (o?.name) $('bl-name').value = o.name; if (o?.amount) $('bl-sum').value = shown(o.amount); list(); if (!$('dlg-bills').open) $('dlg-bills').showModal(); $('dlg-bills').scrollTop = 0; } };
}
