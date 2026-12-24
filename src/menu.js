// Menu w trzech zakładkach i ustawienia otwierane po jednej części.
const $ = id => document.getElementById(id);
export function showTab(name) {
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === name), b.tabIndex = b.dataset.tab === name ? 0 : -1;
  for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== name;
  $('dlg-menu').scrollTop = 0;
}
// Sama wybrana część ustawień; bez nazwy wszystkie.
export function onlyPart(name) {
  const parts = [...document.querySelectorAll('#dlg-settings [data-part]')];
  for (const f of parts) f.classList.toggle('off', Boolean(name) && f.dataset.part !== name);
  $('dlg-settings').classList.toggle('one', Boolean(name)); $('settings-title').textContent = parts.find(f => f.dataset.part === name)?.querySelector('legend').textContent ?? 'Ustawienia'; $('dlg-settings').scrollTop = 0;
}
export function setupMenu(before) {
  $('btn-menu').onclick = () => {
    before(); for (const b of document.querySelectorAll('[data-open-part]')) b.hidden = document.querySelector(`[data-part="${b.dataset.openPart}"]`).hidden;
    showTab('codzienne'); $('dlg-menu').showModal(); $('dlg-menu').scrollTop = 0;
  };
  $('menu').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $('dlg-menu').close(); if (b.dataset.openPart) { $('btn-settings').click(); onlyPart(b.dataset.openPart); } });
  const tabs = [...document.querySelectorAll('[data-tab]')];
  tabs.forEach((b, i) => { b.onclick = () => showTab(b.dataset.tab); b.onkeydown = e => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (step) { const n = tabs[(i + step + tabs.length) % tabs.length]; showTab(n.dataset.tab); n.focus(); } }; });
}
// Nowa wersja: kropka przy przycisku menu i pasek w menu, dopóki Miko nie zostanie zaktualizowany.
export function markUpdate(u) {
  $('btn-menu').classList.toggle('new', Boolean(u)); $('btn-menu').setAttribute('aria-label', u ? 'Menu, jest nowa wersja' : 'Menu');
  const a = $('menu-new'); a.hidden = !u; if (u) { a.href = u.url; a.textContent = `Jest nowa wersja ${u.version}. Pobierz`; }
}
