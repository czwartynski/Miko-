// Okno „Sprawdź i zapisz”: AI proponuje, użytkownik poprawia i dopiero wtedy coś się zapisuje.
const $ = id => document.getElementById(id);
export const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
// fields: [{ key, label, value, type?, options? }], groups: [{ key, title, items: [{ text, ... }] }] -> save({ values, groups })
export function review({ title, note = '', fields = [], groups = [], button = 'Zapisz', save }) {
  const inputs = {}, rows = {};
  $('rev-title').textContent = title; $('rev-info').textContent = note;
  $('rev-body').replaceChildren(...fields.map(f => {
    const i = f.options ? el('select', {}, ...f.options.map(([v, t]) => new Option(t, v))) : f.type === 'area' ? el('textarea', { rows: 4 }) : el('input', { type: f.type ?? 'text', autocomplete: 'off' });
    if (f.type === 'checkbox') i.checked = Boolean(f.value); else i.value = f.value ?? '';
    inputs[f.key] = i; return f.type === 'checkbox' ? el('label', { className: 'check' }, i, f.label) : el('label', {}, f.label, i);
  }), ...groups.filter(g => g.items.length).flatMap(g => [el('h3', { textContent: g.title }), ...g.items.map(item => {
    const on = el('input', { type: 'checkbox', checked: true }), t = el('textarea', { rows: 2, value: item.text }); on.setAttribute('aria-label', `Zapisz: ${item.text}`); t.setAttribute('aria-label', g.title);
    (rows[g.key] ??= []).push({ on, t, item }); return el('div', { className: 'pick' }, on, t);
  })]));
  $('rev-save').textContent = button; $('rev-save').disabled = false;
  $('rev-form').onsubmit = async e => {
    e.preventDefault(); $('rev-save').disabled = true;
    try {
      await save({ values: Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.type === 'checkbox' ? i.checked : i.value.trim()])), groups: Object.fromEntries(groups.map(g => [g.key, (rows[g.key] ?? []).filter(r => r.on.checked && r.t.value.trim()).map(r => ({ ...r.item, text: r.t.value.trim() }))])) });
      $('dlg-review').close();
    } catch (x) { console.warn(x); $('rev-info').textContent = x.message; $('rev-save').disabled = false; }
  };
  if (!$('dlg-review').open) $('dlg-review').showModal(); $('dlg-review').scrollTop = 0;
}
