// Okno „Nowe spotkanie”.
import { saveEvent } from './skills/event.js';
import { addDays, localDate } from './skills/util.js';
import { calendarWrite } from './account.js';
import { eventWatchers, listEvents } from './events.js';
import { drop, label, move } from './skills/meeting.js';
const $ = id => document.getElementById(id), el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export function createEvents({ onSaved, native }) {
  const info = t => { $('ev-info').textContent = t; };
  const paint = () => { $('ev-hours').hidden = $('ev-all').checked; };
  const plus = (t, min) => { const [h, m] = t.split(':').map(Number), x = Math.min(h * 60 + m + min, 1439); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
  let length = 60, given = null, edit = null, seen = 0; const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  $('ev-all').onchange = paint;
  $('ev-from').onchange = () => { if ($('ev-from').value) $('ev-to').value = plus($('ev-from').value, length); };
  const names = () => { $('ev-head').textContent = edit ? 'Zmiana spotkania' : 'Nowe spotkanie'; $('ev-save').textContent = edit ? 'Zapisz zmianę' : native || calendarWrite() ? 'Zapisz w kalendarzu' : 'Otwórz w Kalendarzu Google'; $('ev-stop').hidden = !edit; $('ev-repeat-row').hidden = Boolean(edit); };
  // Najbliższe dwa tygodnie, tylko gdy mogę je zmieniać.
  async function list() {
    const box = $('ev-list'), turn = ++seen; if (native || !calendarWrite()) return box.replaceChildren(); let all; try { all = (await listEvents(new Date(), addDays(new Date(), 14))).filter(e => e.editable).slice(0, 40); } catch (e) { console.warn(e); if (turn === seen) box.replaceChildren(el('p', { textContent: e instanceof TypeError ? 'Nie mogę teraz odczytać kalendarza.' : e.message })); return; }
    if (turn !== seen) return; box.replaceChildren(el('h3', { textContent: 'Najbliższe dwa tygodnie' }), ...all.map(e => {
      const fix = el('button', { type: 'button', className: 'mini', textContent: 'Zmień' }), x = el('button', { type: 'button', className: 'mini', textContent: 'Odwołaj' }); fix.setAttribute('aria-label', `Zmień: ${label(e)}`); x.setAttribute('aria-label', `Odwołaj: ${label(e)}`);
      fix.onclick = () => open({ edit: e }); x.onclick = async () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = e.guests ? 'Odwołaj i powiadom gości' : 'Na pewno?'; return; } x.disabled = true; try { const r = await drop(e); $('dlg-event').close(); onSaved(r); } catch (y) { console.warn(y); info(y.message); x.disabled = false; } };
      return el('div', { className: 'item' }, el('div', { className: 'rem' }, el('span', { textContent: e.title }), el('small', { textContent: `${label({ ...e, title: '' }).slice(2)}${e.series ? ', cykliczne' : ''}${e.mine ? '' : `, kalendarz ${e.calendar}`}` })), fix, x);
    }), ...(all.length ? [] : [el('p', { textContent: 'Nie masz spotkań w tym czasie.' })]));
  }
  eventWatchers.push(() => { if ($('dlg-event').open) list(); }); $('ev-stop').onclick = () => open();
  $('ev-form').onsubmit = async e => {
    e.preventDefault(); const title = $('ev-title').value.trim(), day = $('ev-date').value, all = $('ev-all').checked;
    if (!title) { info('Wpisz nazwę spotkania.'); $('ev-title').focus(); return; }
    if (!day || (!all && !($('ev-from').value && $('ev-to').value))) { info('Podaj dzień i godzinę.'); return; }
    $('ev-save').disabled = true;
    try {
      if (edit) {
        const long = edit.allDay ? Math.max(1, Math.round((new Date(`${edit.end}T00:00`) - new Date(`${edit.start}T00:00`)) / 864e5)) : 1, start = new Date(all ? `${day}T00:00` : `${day}T${$('ev-from').value}`), end = all ? addDays(start, long) : new Date(`${day}T${$('ev-to').value}`);
        const r = await move(edit, { title, start, end, allDay: all, place: $('ev-place').value.trim() }); $('dlg-event').close(); $('ev-save').disabled = false; return onSaved(r);
      }
      const d = new Date(`${day}T00:00`), k = $('ev-repeat').value;
      const repeat = !k ? undefined : k === 'day' ? {} : k === 'work' ? { days: [1, 2, 3, 4, 5] } : k === 'month' ? { monthday: d.getDate() } : k === 'year' ? { yearly: true } : { days: given?.days?.includes(d.getDay()) ? given.days : [d.getDay()] };
      const r = await saveEvent({ repeat, title, start: all ? day : `${day}T${$('ev-from').value}`, end: all ? undefined : `${day}T${$('ev-to').value}`, place: $('ev-place').value });
      if (r.links) window.open(r.links[0].url, '_blank', 'noopener');
      $('dlg-event').close(); onSaved(r);
    } catch (x) { console.warn(x); info(x.message); }
    $('ev-save').disabled = false;
  };
  function open({ title = '', start, length: len = 60, repeat, edit: old } = {}) {
    edit = old ?? null; if (edit) { title = edit.title; const a = new Date(edit.allDay ? `${edit.start}T10:00` : edit.start); start = `${localDate(a)}T${hm(a)}`; len = edit.allDay ? 60 : Math.max(5, (new Date(edit.end) - a) / 6e4); } names();
    length = len; given = repeat; $('ev-repeat').value = !repeat ? '' : repeat.yearly ? 'year' : repeat.monthday ? 'month' : [...(repeat.days ?? [])].sort().join('') === '12345' ? 'work' : repeat.days ? 'week' : 'day'; info(''); $('ev-title').value = title; $('ev-place').value = edit?.place ?? ''; $('ev-all').checked = Boolean(edit?.allDay);
    $('ev-date').value = start?.slice(0, 10) ?? localDate(addDays(new Date(), 1)); $('ev-from').value = start?.slice(11, 16) || '10:00'; $('ev-to').value = plus($('ev-from').value, length); paint(); if (edit) info([edit.guests && 'Goście dostaną wiadomość o zmianie.', edit.series && 'Zmienisz tylko ten jeden termin.'].filter(Boolean).join(' '));
    if (!$('dlg-event').open) $('dlg-event').showModal(); $('dlg-event').scrollTop = 0; list();
  }
  return { open };
}
