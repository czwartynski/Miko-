// Okno „Przypomnienia”: dodawanie, zmiana i usuwanie, także cyklicznych (leki, rachunki).
import { addReminder, removeReminder, upcoming } from './reminders.js';
import { reminderToCalendar } from './skills/event.js';
import { describeReminder } from './skills/reminder.js';
import { localDate } from './skills/util.js';
const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const DAYS = [['Pn', 'poniedziałek', 1], ['Wt', 'wtorek', 2], ['Śr', 'środa', 3], ['Cz', 'czwartek', 4], ['Pt', 'piątek', 5], ['So', 'sobota', 6], ['Nd', 'niedziela', 0]];
export function createReminders({ persistent }) {
  let editing = null, days = [], times = ['08:00'];
  const info = t => { $('rem-info').textContent = t; };
  function form() {
    const k = $('rem-kind').value;
    $('rem-days').hidden = k !== 'days'; $('rem-date-row').hidden = k !== 'once'; $('rem-month-row').hidden = k !== 'month';
    $('rem-days').replaceChildren(...DAYS.map(([s, name, n]) => { const b = el('button', { type: 'button', textContent: s }); b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', days.includes(n)); b.onclick = () => { days = days.includes(n) ? days.filter(d => d !== n) : [...days, n]; form(); }; return b; }));
    if (k === 'once') times = times.slice(0, 1);
    const add = el('button', { type: 'button', textContent: 'Dodaj godzinę' }); add.onclick = () => { times.push('20:00'); form(); };
    $('rem-times').replaceChildren(...times.map((t, i) => { const x = el('input', { type: 'time', value: t }); x.setAttribute('aria-label', `Godzina ${i + 1}`); x.onchange = () => { if (x.value) times[i] = x.value; else if (times.length > 1) times.splice(i, 1); form(); }; return x; }), ...(k === 'once' || times.length > 7 ? [] : [add]));
    $('rem-save').textContent = editing ? 'Zapisz zmiany' : 'Dodaj przypomnienie'; $('rem-cancel').hidden = !editing;
  }
  function reset() { editing = null; $('rem-cal').checked = false; days = [1]; times = ['08:00']; $('rem-text').value = ''; $('rem-kind').value = 'daily'; $('rem-date').value = localDate(new Date(Date.now() + 864e5)); $('rem-month').value = new Date().getDate(); form(); }
  function edit(r) {
    editing = r; $('rem-text').value = r.text; const p = r.repeat, d = new Date(r.at);
    $('rem-kind').value = !p ? 'once' : p.monthday ? 'month' : p.days?.length ? 'days' : 'daily';
    days = [...(p?.days ?? [1])]; times = p ? [...p.times] : [`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`];
    $('rem-date').value = localDate(d); $('rem-month').value = p?.monthday ?? d.getDate(); info(''); form(); $('dlg-rem').scrollTop = 0; $('rem-text').focus();
  }
  function list() {
    const mine = upcoming();
    $('reminders').replaceChildren(...(mine.length ? [el('h3', { textContent: 'Ustawione' })] : [el('p', { textContent: persistent ? 'Nie masz jeszcze przypomnień.' : 'Nie masz jeszcze przypomnień. W przeglądarce działają tylko przy otwartym Miku, a w aplikacji na Androida zawsze.' })]), ...mine.map(r => {
      const done = r.last && new Intl.DateTimeFormat('pl', { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(r.last);
      const b = el('button', { type: 'button', className: 'rem' }, r.text, el('small', { textContent: `${describeReminder(r)}${done ? `, ostatnio zrobione: ${done}` : ''}` })), x = el('button', { type: 'button', className: 'mini', textContent: 'Usuń' });
      x.setAttribute('aria-label', `Usuń przypomnienie: ${r.text}`); b.onclick = () => edit(r);
      x.onclick = () => removeReminder(r.id).then(() => { if (editing?.id === r.id) reset(); list(); }, e => info(e.message));
      return el('div', { className: 'item' }, b, x);
    }));
  }
  $('rem-kind').onchange = form; $('rem-cancel').onclick = () => { reset(); info(''); };
  $('rem-form').onsubmit = async e => {
    e.preventDefault(); $('rem-links').replaceChildren(); const text = $('rem-text').value.trim(), k = $('rem-kind').value, clock = [...new Set(times)].sort();
    if (!text) { info('Wpisz, o czym mam przypomnieć.'); $('rem-text').focus(); return; }
    if (k === 'days' && !days.length) return info('Wybierz przynajmniej jeden dzień.');
    const monthday = Number($('rem-month').value); if (k === 'month' && !(monthday >= 1 && monthday <= 31)) return info('Podaj dzień miesiąca od 1 do 31.');
    const at = new Date(`${$('rem-date').value}T${clock[0]}`).getTime(); if (k === 'once' && !(at > Date.now())) return info('Wybierz datę i godzinę w przyszłości.');
    try {
      const old = editing, r = await addReminder({ text, noteId: old?.noteId, at, repeat: k === 'once' ? undefined : { times: clock, ...(k === 'days' ? { days } : k === 'month' ? { monthday } : {}) } });
      if (old) await removeReminder(old.id);
      const cal = $('rem-cal').checked; reset(); list(); info(`Zapisane: ${describeReminder(r)}.`);
      if (cal) try {
        const links = await reminderToCalendar(r);
        info(`Zapisane: ${describeReminder(r)}. ${links.length ? 'Otwórz link i zapisz też w kalendarzu.' : 'Jest też w kalendarzu.'}`);
        $('rem-links').replaceChildren(...links.map(l => el('a', { href: l.url, target: '_blank', rel: 'noopener', textContent: l.title })));
      } catch (x) { console.warn(x); info(`Przypomnienie zapisane, ale nie w kalendarzu: ${x.message}`); }
    } catch (x) { console.warn(x); info(x.message); }
  };
  return { open() { $('rem-links').replaceChildren(); reset(); info(''); list(); if (!$('dlg-rem').open) $('dlg-rem').showModal(); $('dlg-rem').scrollTop = 0; }, refresh: list };
}
