// Ekran „Ważne daty”: dodawanie, lista i urodziny z kontaktów telefonu.
import { importBirthdays, planDates, putDate, removeDate, sortedDates } from './important.js';
import { line } from './skills/important.js';
import { isNative, Assistant } from './native.js';
const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export function createDates({ onWish }) {
  const info = t => { $('dt-info').textContent = t; };
  function list() {
    const all = sortedDates();
    $('dt-list').replaceChildren(...(all.length ? all : []).map(d => { const x = el('button', { type: 'button', className: 'mini', textContent: 'Usuń' }); x.setAttribute('aria-label', `Usuń: ${d.title}`); x.onclick = () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Na pewno?'; return; } removeDate(d.id).catch(console.warn); list(); };
      const w = d.kind === 'birthday' && d.in >= 0 && d.in < 8 ? [el('button', { type: 'button', className: 'mini', textContent: 'Życzenia', onclick: () => { $('dlg-dates').close(); onWish(); } })] : []; return el('div', { className: 'item' }, el('span', { className: 'grow', textContent: line(d) }), ...w, x); }));
    if (!all.length) $('dt-list').append(el('p', { textContent: 'Nie masz jeszcze żadnych dat.' }));
  }
  const kind = () => { $('dt-lead-row').hidden = $('dt-kind').value === 'birthday'; };
  $('dt-kind').onchange = kind; $('dt-phone').hidden = !isNative;
  $('dt-form').onsubmit = async e => {
    e.preventDefault(); const [year, month, day] = $('dt-date').value.split('-').map(Number), k = $('dt-kind').value;
    try { putDate({ title: k === 'birthday' && !/urodzin/i.test($('dt-title').value) && $('dt-title').value.trim() ? `Urodziny: ${$('dt-title').value.trim()}` : $('dt-title').value, kind: k, year, month, day, lead: k === 'birthday' ? 0 : Number($('dt-lead').value) }); $('dt-title').value = $('dt-date').value = ''; list(); info('Zapisane.'); await planDates(); } catch (x) { info(x.message); }
  };
  $('dt-phone').onclick = async () => { info('Czytam kontakty.'); try { const n = importBirthdays((await Assistant.birthdays()).people); list(); info(n ? `Dodane urodziny: ${n}.` : 'Nie znalazłem nowych urodzin w kontaktach.'); if (n) await planDates(); } catch (x) { info(x.message); } };
  return { refresh: list, open() { info(''); kind(); list(); if (!$('dlg-dates').open) $('dlg-dates').showModal(); $('dlg-dates').scrollTop = 0; } };
}
