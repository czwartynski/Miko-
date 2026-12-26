// Okno „Budziki”. Na telefonie budzik trafia do systemowego Zegara, gdzie indziej pilnuje go sam Miko.
import { allAlarms, describeAlarm, makeAlarm, onDay, nextRing, removeAlarm, toggleAlarm } from './skills/alarm.js';
import { when } from './skills/reminder.js';
import { desktop, isNative, Assistant } from './native.js';
import { localDate } from './skills/util.js';
const $ = id => document.getElementById(id), el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const DAYS = [['Pn', 'poniedziałek', 1], ['Wt', 'wtorek', 2], ['Śr', 'środa', 3], ['Cz', 'czwartek', 4], ['Pt', 'piątek', 5], ['So', 'sobota', 6], ['Nd', 'niedziela', 0]];
export function createAlarms() {
  let days = [1, 2, 3, 4, 5]; const info = t => { $('al-info').textContent = t; };
  function form() {
    const k = $('al-kind').value; $('al-days').hidden = k !== 'days'; $('al-date-row').hidden = k !== 'date';
    $('al-days').replaceChildren(...DAYS.map(([s, name, n]) => { const b = el('button', { type: 'button', textContent: s }); b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', days.includes(n)); b.onclick = () => { days = days.includes(n) ? days.filter(d => d !== n) : [...days, n]; form(); $('al-days').querySelector(`[aria-label="${name}"]`).focus(); }; return b; }));
  }
  function list() {
    if (isNative) return; const all = allAlarms().sort((a, b) => nextRing({ ...a, off: false }) - nextRing({ ...b, off: false }));
    $('al-list').replaceChildren(el('h3', { textContent: 'Ustawione' }), ...(all.length ? all.map(a => {
      const name = describeAlarm(a), on = el('input', { type: 'checkbox', checked: !a.off }), x = el('button', { type: 'button', className: 'mini', textContent: 'Usuń' }), next = nextRing(a);
      on.setAttribute('aria-label', `Włączony: ${name}`); x.setAttribute('aria-label', `Usuń budzik: ${name}`); on.onchange = () => { toggleAlarm(a.id, on.checked); list(); $('al-list').querySelector(`[data-id="${a.id}"]`)?.focus(); }; on.dataset.id = a.id; x.onclick = () => { removeAlarm(a.id); list(); info('Budzik usunięty.'); };
      return el('div', { className: 'item' }, el('label', {}, on, el('span', { className: 'rem' }, name[0].toUpperCase() + name.slice(1), el('small', { textContent: [a.label, a.off ? 'wyłączony' : a.snooze > Date.now() ? `drzemka, zadzwoni ${when(a.snooze)}` : a.repeat ? `najbliższy: ${when(next)}` : ''].filter(Boolean).join(', ') }))), x);
    }) : [el('p', { textContent: 'Nie masz jeszcze budzików.' })]));
  }
  if (isNative) $('al-kind').querySelector('[value=date]').remove(); $('al-clock').hidden = !isNative;
  $('al-note').textContent = isNative ? 'Budzik zapisuję w Zegarze telefonu, więc zadzwoni także przy zamkniętym Miku. Tam też go wyłączysz albo zmienisz.' : desktop ? 'Budzik zadzwoni, gdy komputer nie śpi, a Miko jest włączony. Może siedzieć schowany przy zegarze.' : 'Budzik zadzwoni tylko przy otwartym Miku.';
  $('al-clock').onclick = () => Assistant.showAlarms().catch(e => info(e.message)); $('al-kind').onchange = form;
  $('al-form').onsubmit = async e => {
    e.preventDefault(); const k = $('al-kind').value, [hour, minute] = $('al-time').value.split(':').map(Number); if (!$('al-time').value) return info('Podaj godzinę.'); if (k === 'days' && !days.length) return info('Wybierz przynajmniej jeden dzień.'); if (k === 'date' && !$('al-date').value) return info('Podaj datę.');
    try { const r = await makeAlarm({ hour, minute, label: $('al-label').value.trim(), ...(k === 'daily' ? { days: [0, 1, 2, 3, 4, 5, 6] } : k === 'work' ? { days: [1, 2, 3, 4, 5] } : k === 'days' ? { days } : k === 'date' ? { date: $('al-date').value } : {}) }); $('al-label').value = ''; list(); info(`Budzik ustawiony ${onDay(r.text)}.`); } catch (x) { console.warn(x); info(x.message); }
  };
  return { open() { $('al-date').value = localDate(new Date(Date.now() + 864e5)); info(''); form(); list(); if (!$('dlg-alarms').open) $('dlg-alarms').showModal(); $('dlg-alarms').scrollTop = 0; }, refresh: list };
}
