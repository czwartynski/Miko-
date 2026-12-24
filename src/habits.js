// Nawyki to zwykłe codzienne przypomnienia z polem habit i dziennikiem dni (log: ['RRRR-MM-DD']). Odhaczenie w przypomnieniach liczy się tak samo jak tutaj.
import { addReminder, allReminders, removeReminder, tickHabit } from './reminders.js';
import { addDays, localDate, plural } from './skills/util.js';
const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const allHabits = () => allReminders().filter(r => r.habit);
export const doneOn = (h, d = new Date()) => (h.log ?? []).includes(localDate(d));
export function streak(h, now = new Date()) { let n = 0, d = doneOn(h, now) ? now : addDays(now, -1); while (doneOn(h, d)) { n++; d = addDays(d, -1); } return n; } // dzisiejszy brak jeszcze nie przerywa serii
export const streakText = n => n ? `${n} ${plural(n, 'dzień', 'dni', 'dni')} z rzędu` : 'zacznij dziś';
export async function addHabit(name, time) {
  name = name.trim().slice(0, 80); if (!name) throw new Error('Wpisz, jaki to nawyk.'); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Podaj godzinę przypomnienia.');
  if (allHabits().some(h => h.text.toLowerCase() === name.toLowerCase())) throw new Error('Masz już taki nawyk.');
  return addReminder({ text: name, repeat: { times: [time] }, habit: true });
}
export function createHabits() {
  const info = t => { $('hab-info').textContent = t; };
  function list() {
    const now = new Date(), all = allHabits();
    $('hab-list').replaceChildren(...all.map(h => {
      const box = el('input', { type: 'checkbox', checked: doneOn(h, now) }), x = el('button', { type: 'button', className: 'mini', textContent: 'Usuń' }); x.setAttribute('aria-label', `Usuń nawyk: ${h.text}`);
      box.onchange = () => { tickHabit(h.id, box.checked); list(); }; x.onclick = () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Na pewno?'; return; } removeReminder(h.id).then(list, e => info(e.message)); };
      const week = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6)), dots = el('span', { className: 'dots' }, ...week.map(d => el('i', { className: doneOn(h, d) ? 'on' : '' }))); dots.setAttribute('role', 'img'); dots.setAttribute('aria-label', `Ostatni tydzień: ${week.filter(d => doneOn(h, d)).length} z 7`);
      return el('div', { className: 'item' }, el('label', {}, box, el('span', { className: 'rem' }, el('span', { textContent: h.text }), el('small', { textContent: `${h.repeat.times[0].replace(/^0/, '')}, ${streakText(streak(h, now))}` }))), dots, x);
    }));
    if (!all.length) $('hab-list').append(el('p', { textContent: 'Dodaj pierwszy nawyk, na przykład „szklanka wody”.' }));
  }
  $('hab-form').onsubmit = async e => { e.preventDefault(); try { await addHabit($('hab-name').value, $('hab-time').value); $('hab-name').value = ''; info('Dodane. Codziennie przypomnę o tej godzinie.'); list(); } catch (x) { info(x.message); } };
  return { open() { info(''); list(); if (!$('dlg-habits').open) $('dlg-habits').showModal(); $('dlg-habits').scrollTop = 0; } };
}
