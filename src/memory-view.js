// Okno „Pamięć”: wszystko, czego Miko się nauczył, z możliwością skasowania.
import { allFacts, describe, patchFact, relLabel, removeFact } from './memory.js';
import { isNative, Assistant } from './native.js';
import { remember } from './skills/memory.js';
const $ = id => document.getElementById(id), el = (t, p, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
export function createMemory({ ctx }) {
  const info = t => { $('mem-info').textContent = t; }, small = (text, label, onclick) => { const b = el('button', { type: 'button', className: 'mini', textContent: text, onclick }); b.setAttribute('aria-label', label); return b; };
  function list() {
    const all = allFacts().slice().reverse(), row = f => {
      const x = small('Usuń', `Usuń: ${describe(f)}`, () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Na pewno?'; return; } removeFact(f.id); list(); info('Usunięte.'); });
      const num = f.kind === 'person' ? [small(f.phone ? 'Zmień numer' : 'Dodaj numer', `Numer: ${describe(f)}`, async () => {
        if (isNative) { try { const c = await Assistant.pickContact(); if (c?.number) { patchFact(f.id, { phone: c.number, contact: c.name }); list(); } } catch (e) { console.warn(e); info(e.message); } return; }
        const i = el('input', { type: 'tel', value: f.phone ?? '', placeholder: 'numer telefonu' }); i.setAttribute('aria-label', `Numer: ${describe(f)}`); i.onchange = () => { const v = i.value.trim(); if (v && !/^\+?[\d -]{3,16}$/.test(v)) return info('To nie wygląda na numer telefonu.'); patchFact(f.id, { phone: v || undefined }); list(); info('Zapisane.'); }; box.append(i); i.focus();
      })] : [], box = el('div', { className: 'item' }, el('div', { className: 'rem' }, el('span', { textContent: f.kind === 'person' ? `${f.name}, ${relLabel(f.rel)}` : describe(f) }), ...(f.phone ? [el('small', { textContent: [f.contact, f.phone].filter(Boolean).join(', ') })] : [])), ...num, x); return box;
    };
    $('mem-list').replaceChildren(...[['person', 'Osoby'], ['fact', 'Fakty'], ['command', 'Twoje polecenia']].flatMap(([k, t]) => { const l = all.filter(f => f.kind === k); return l.length ? [el('h3', { textContent: t }), ...l.map(row)] : []; }));
  }
  $('mem-form').onsubmit = async e => {
    e.preventDefault(); const v = $('mem-text').value.trim(); if (!v) return; const say = r => { info(r.say); $('mem-picks').replaceChildren(...(r.picks ?? []).filter(p => p.run).map(p => el('button', { type: 'button', textContent: p.label, onclick: () => p.run() }, ...(p.small ? [el('small', { textContent: p.small })] : [])))); list(); };
    try { const hit = remember.match(v), i = hit && /^(people|teach|me|fact)$/.test(hit.action) ? hit : remember.match(`Zapamiętaj, że ${v}`); if (!i) return info('Nie rozumiem. Napisz na przykład „Moja żona to Anna”.'); say(await remember.run(i, { ...ctx, openMemory: null, reply: say })); $('mem-text').value = ''; } catch (x) { console.warn(x); info(x.message); }
  };
  return { open() { info(''); $('mem-picks').replaceChildren(); list(); $('dlg-memory').showModal(); }, refresh: list };
}
