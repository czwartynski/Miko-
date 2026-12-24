// Ekran „Moje listy”: zakupy i zadania. Te same dane czyta umiejętność głosowa (src/skills/lists.js).
import { store } from './settings.js';
import { isNative } from './native.js';
import { sms, smsTo } from './skills/phone.js';
import { addShopping, canShare, listText, parseList, pasted, sendToPerson, shareText } from './share-list.js';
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
    $('list-clear').hidden = !d.length; $('list-send').hidden = $('list-share').hidden = list !== 'zakupy' || !a.length; $('list-paste').hidden = list !== 'zakupy'; $('list-info').textContent = '';
  }
  for (const k of ['zakupy', 'zadania']) $(`tab-${k}`).onclick = () => { list = k; paint(); };
  $('list-form').onsubmit = e => {
    e.preventDefault(); const v = $('list-new').value.trim(); if (!v) return;
    const add = list === 'zakupy' ? v.split(/\s*,\s*/).filter(Boolean) : [v];
    if (setItems(list, [...items(list), ...add]) === false) return;
    $('list-new').value = ''; $('list-new').focus(); paint();
  };
  const info = t => { $('list-info').textContent = t; }, take = text => { const got = parseList(text, true); if (!got) return info('Nie widzę tu żadnych produktów.'); try { const r = addShopping(got); paint(); info(r.say); } catch (e) { info(e.message); } };
  $('list-share').textContent = isNative ? 'Inna aplikacja' : canShare ? 'Udostępnij' : 'Kopiuj listę'; if (isNative) $('list-send').textContent = 'Udostępnij osobie';
  $('list-share').onclick = () => shareText(listText(items('zakupy'))).then(() => { if (!canShare) info('Skopiowane. Wklej listę w wiadomości.'); }, e => info(e.message));
  $('list-paste').onclick = () => pasted().then(take, e => info(e.message));
  $('list-new').addEventListener('paste', e => { const t = e.clipboardData?.getData('text/plain') ?? ''; if (list === 'zakupy' && (/\n./.test(t.trim()) || parseList(t))) { e.preventDefault(); take(t); } }); // pole ma jeden wiersz, więc listę biorę sam
  $('list-send').onclick = async () => { try { if (isNative) return void await sendToPerson(listText(items('zakupy'))); await sms((await smsTo())?.number, listText(items('zakupy'))); } catch (e) { $('list-info').textContent = e.message; } };
  $('list-clear').onclick = () => { setDone(list, []); paint(); };
  return { refresh: paint, open(which) { if (which) list = which; paint(); if (!$('dlg-lists').open) $('dlg-lists').showModal(); } };
}
