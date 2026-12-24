// Ekran „Moje listy”: zakupy i zadania. Te same dane czyta umiejętność głosowa (src/skills/lists.js).
import { store } from './settings.js';
import { sms, smsTo } from './skills/phone.js';
import { listText } from './skills/lists.js';
const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const items = list => store.get(`list-${list}`, []);
export const done = list => store.get(`done-${list}`, []);
export const setItems = (list, a) => store.set(`list-${list}`, a);
export const setDone = (list, a) => store.set(`done-${list}`, a.slice(-50));

export function createLists() {
  let list = 'zakupy';
  function row(text, i, ticked) {
    const box = el('input', { type: 'checkbox', checked: ticked }), x = el('button', { type: 'button', className: 'mini', textContent: 'Usuń' });
    x.setAttribute('aria-label', `Usuń: ${text}`);
    const without = a => a.filter((_, k) => k !== i);
    box.onchange = () => { if (ticked) { setDone(list, without(done(list))); setItems(list, [...items(list), text]); } else { setItems(list, without(items(list))); setDone(list, [...done(list), text]); } paint(); };
    x.onclick = () => { if (ticked) setDone(list, without(done(list))); else setItems(list, without(items(list))); paint(); };
    return el('div', { className: ticked ? 'item ticked' : 'item' }, el('label', {}, box, el('span', { textContent: text })), x);
  }
  function paint() {
    for (const k of ['zakupy', 'zadania']) $(`tab-${k}`).setAttribute('aria-pressed', k === list);
    $('list-new').placeholder = list === 'zakupy' ? 'np. mleko, chleb' : 'np. zadzwonić do klienta';
    const a = items(list), d = done(list);
    $('list-items').replaceChildren(...(a.length || d.length ? [] : [el('p', { textContent: list === 'zakupy' ? 'Lista zakupów jest pusta.' : 'Nie masz zadań.' })]), ...a.map((t, i) => row(t, i, false)), ...d.map((t, i) => row(t, i, true)));
    $('list-clear').hidden = !d.length; $('list-send').hidden = list !== 'zakupy' || !a.length; $('list-info').textContent = '';
  }
  for (const k of ['zakupy', 'zadania']) $(`tab-${k}`).onclick = () => { list = k; paint(); };
  $('list-form').onsubmit = e => {
    e.preventDefault(); const v = $('list-new').value.trim(); if (!v) return;
    const add = list === 'zakupy' ? v.split(/\s*,\s*/).filter(Boolean) : [v];
    if (setItems(list, [...items(list), ...add]) === false) return;
    $('list-new').value = ''; $('list-new').focus(); paint();
  };
  $('list-send').onclick = async () => { try { await sms((await smsTo())?.number, listText(items('zakupy'))); } catch (e) { $('list-info').textContent = e.message; } };
  $('list-clear').onclick = () => { setDone(list, []); paint(); };
  return { refresh: paint, open(which) { if (which) list = which; paint(); if (!$('dlg-lists').open) $('dlg-lists').showModal(); } };
}
