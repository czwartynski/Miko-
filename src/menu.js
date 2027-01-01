// Menu w trzech zakładkach i ustawienia otwierane po jednej części.
import { settings, saveSettings } from './settings.js';
import { canInstall } from './update.js';
const $ = id => document.getElementById(id), MAX = 6;
// Ulubione: kopie kafelków na samej górze. Tryb wyboru przypina i odpina dotknięciem.
let picking = false;
const tiles = () => [...document.querySelectorAll('#menu [data-panel] .tiles button[id]')];
function favourites() {
  const all = tiles(), own = settings.favs.map(id => all.find(b => b.id === id)).filter(b => b && !b.hidden);
  $('fav-list').replaceChildren(...own.map(b => { const c = b.cloneNode(true); c.removeAttribute('id'); c.removeAttribute('aria-pressed'); c.dataset.fav = b.id; return c; }));
  $('fav-list').hidden = !own.length || picking; $('fav-title').hidden = !own.length && !picking; $('fav-title').textContent = picking ? `Dotknij tego, czego używasz najczęściej (${own.length} z ${MAX})` : 'Ulubione';
  $('fav-edit').textContent = picking ? 'Gotowe' : own.length ? 'Zmień' : 'Przypnij ulubione'; $('dlg-menu').classList.toggle('picking', picking);
  for (const b of all) if (picking) b.setAttribute('aria-pressed', settings.favs.includes(b.id)); else b.removeAttribute('aria-pressed');
}
function pick(id) { const on = settings.favs.includes(id), seen = settings.favs.filter(x => document.getElementById(x) && !document.getElementById(x).hidden); if (!on && seen.length >= MAX) { $('fav-title').textContent = `Masz już ${MAX}. Najpierw odepnij coś innego.`; $('fav-title').scrollIntoView({ block: 'nearest' }); return; } saveSettings({ favs: on ? settings.favs.filter(x => x !== id) : [...settings.favs, id] }); favourites(); }
export function showTab(name) {
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === name), b.tabIndex = b.dataset.tab === name ? 0 : -1;
  for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== name;
  $('favs').hidden = name === 'ustawienia' || (name === 'ai' && !picking); $('dlg-menu').scrollTop = 0;
}
// Sama wybrana część ustawień; bez nazwy wszystkie.
export function onlyPart(name) {
  const parts = [...document.querySelectorAll('#dlg-settings [data-part]')];
  for (const f of parts) f.classList.toggle('off', Boolean(name) && f.dataset.part !== name);
  $('dlg-settings').classList.toggle('one', Boolean(name)); $('settings-title').textContent = parts.find(f => f.dataset.part === name)?.querySelector('legend').textContent ?? 'Ustawienia'; $('dlg-settings').scrollTop = 0;
}
export function setupMenu(before) {
  $('btn-menu').onclick = () => {
    picking = false; favourites(); before(); for (const b of document.querySelectorAll('[data-open-part]')) b.hidden = document.querySelector(`[data-part="${b.dataset.openPart}"]`).hidden;
    showTab('codzienne'); $('dlg-menu').showModal(); $('dlg-menu').scrollTop = 0;
  };
  $('fav-edit').onclick = () => { picking = !picking; favourites(); if (!picking) showTab('codzienne'); };
  // W trybie wyboru kafelek się przypina, zamiast otwierać. Przechwytuję, zanim zadziała jego własne kliknięcie.
  $('menu').addEventListener('click', e => { const b = e.target.closest('.tiles button[id]'); if (picking && b) { e.stopPropagation(); e.preventDefault(); pick(b.id); } }, true);
  $('menu').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.id === 'fav-edit') return; if (b.dataset.fav) { $('dlg-menu').close(); $(b.dataset.fav).click(); return; } $('dlg-menu').close(); if (b.dataset.openPart) { $('btn-settings').click(); onlyPart(b.dataset.openPart); } });
  const tabs = [...document.querySelectorAll('[data-tab]')];
  tabs.forEach((b, i) => { b.onclick = () => showTab(b.dataset.tab); b.onkeydown = e => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (step) { const n = tabs[(i + step + tabs.length) % tabs.length]; showTab(n.dataset.tab); n.focus(); } }; });
}
// Nowa wersja: kropka przy przycisku menu i pasek w menu, dopóki Miko nie zostanie zaktualizowany.
export function markUpdate(u) {
  $('btn-menu').classList.toggle('new', Boolean(u)); $('btn-menu').setAttribute('aria-label', u ? 'Menu, jest nowa wersja' : 'Menu');
  const a = $('menu-new'); a.hidden = !u; if (u) { a.href = u.url; a.textContent = `Jest nowa wersja ${u.version}. ${canInstall(u) ? 'Pobierz i zaktualizuj' : 'Pobierz'}`; }
}
