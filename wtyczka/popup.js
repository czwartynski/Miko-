import { password, strength } from './haslo.js';
const $ = id => document.getElementById(id), OPT = ['big', 'digits', 'signs', 'clear'], saved = JSON.parse(localStorage.getItem('haslo') ?? 'null') ?? { length: 20, big: true, digits: true, signs: true, clear: false }; // zapamiętuję tylko ustawienia
const info = t => { $('info').textContent = t; }, tab = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
const opts = () => ({ small: true, length: Number($('length').value), ...Object.fromEntries(OPT.map(k => [k, $(k).checked])) });
function make() { const o = opts(); localStorage.setItem('haslo', JSON.stringify(o)); $('pass').textContent = password(o); $('n').textContent = o.length; $('power').textContent = strength(o.length, o); }
$('length').value = saved.length; for (const k of OPT) { $(k).checked = saved[k]; $(k).onchange = make; } $('length').oninput = make; $('again').onclick = make; make();
$('copy').onclick = () => navigator.clipboard.writeText($('pass').textContent).then(() => info('Skopiowane.'), () => info('Zaznacz hasło i skopiuj je ręcznie.'));
// Wykonywane na stronie: puste pola hasła, a gdy ich nie ma, pole z kursorem.
function fill(value) {
  const seen = e => e.offsetParent !== null && !e.disabled && !e.readOnly, all = [...document.querySelectorAll('input[type=password]')].filter(seen), at = document.activeElement;
  const old = e => /current/.test(e.autocomplete), list = all.filter(e => !old(e) && (!e.value || e === at)), to = list.length ? list : at?.matches?.('input[type=text],input:not([type])') && seen(at) ? [at] : [];
  for (const e of to) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, value); for (const n of ['input', 'change']) e.dispatchEvent(new Event(n, { bubbles: true })); } return to.length;
}
$('put').onclick = async () => { try { const [r] = await chrome.scripting.executeScript({ target: { tabId: (await tab()).id }, func: fill, args: [$('pass').textContent] }); info(r.result ? 'Wstawione. Zapisz hasło, gdy przeglądarka zapyta.' : 'Nie widzę pustego pola na hasło. Użyj „Kopiuj”.'); } catch { info('Na tej stronie nie mogę wstawiać. Użyj „Kopiuj”.'); } };
$('pass-on').onclick = async () => { const t = await tab(); await chrome.runtime.sendMessage({ pass: t.id }); window.close(); };
