// Okno „Nowe spotkanie”.
import { saveEvent } from './skills/event.js';
import { addDays, localDate } from './skills/util.js';
const $ = id => document.getElementById(id);
export function createEvents({ onSaved, native }) {
  const info = t => { $('ev-info').textContent = t; };
  const paint = () => { $('ev-hours').hidden = $('ev-all').checked; };
  const plus = (t, min) => { const [h, m] = t.split(':').map(Number), x = Math.min(h * 60 + m + min, 1439); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
  let length = 60, given = null;
  $('ev-all').onchange = paint;
  $('ev-from').onchange = () => { if ($('ev-from').value) $('ev-to').value = plus($('ev-from').value, length); };
  $('ev-save').textContent = native ? 'Zapisz w kalendarzu' : 'Otwórz w Kalendarzu Google';
  $('ev-form').onsubmit = async e => {
    e.preventDefault(); const title = $('ev-title').value.trim(), day = $('ev-date').value, all = $('ev-all').checked;
    if (!title) { info('Wpisz nazwę spotkania.'); $('ev-title').focus(); return; }
    if (!day || (!all && !($('ev-from').value && $('ev-to').value))) { info('Podaj dzień i godzinę.'); return; }
    $('ev-save').disabled = true;
    try {
      const d = new Date(`${day}T00:00`), k = $('ev-repeat').value;
      const repeat = !k ? undefined : k === 'day' ? {} : k === 'work' ? { days: [1, 2, 3, 4, 5] } : k === 'month' ? { monthday: d.getDate() } : k === 'year' ? { yearly: true } : { days: given?.days?.includes(d.getDay()) ? given.days : [d.getDay()] };
      const r = await saveEvent({ repeat, title, start: all ? day : `${day}T${$('ev-from').value}`, end: all ? undefined : `${day}T${$('ev-to').value}`, place: $('ev-place').value });
      if (r.links) window.open(r.links[0].url, '_blank', 'noopener');
      $('dlg-event').close(); onSaved(r);
    } catch (x) { console.warn(x); info(x.message); }
    $('ev-save').disabled = false;
  };
  return { open({ title = '', start, length: len = 60, repeat } = {}) {
    length = len; given = repeat; $('ev-repeat').value = !repeat ? '' : repeat.yearly ? 'year' : repeat.monthday ? 'month' : [...(repeat.days ?? [])].sort().join('') === '12345' ? 'work' : repeat.days ? 'week' : 'day'; info(''); $('ev-title').value = title; $('ev-place').value = ''; $('ev-all').checked = false;
    $('ev-date').value = start?.slice(0, 10) ?? localDate(addDays(new Date(), 1)); $('ev-from').value = start?.slice(11, 16) || '10:00'; $('ev-to').value = plus($('ev-from').value, length); paint();
    if (!$('dlg-event').open) $('dlg-event').showModal(); $('dlg-event').scrollTop = 0;
  } };
}
