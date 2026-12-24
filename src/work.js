// Licznik czasu pracy: Start i Stop. Wpisy { id, from, to, what } zostają w tym urządzeniu i w kopii zapasowej.
// Trwający pomiar to sama godzina startu, więc liczy się dalej po zamknięciu aplikacji.
import { store } from './settings.js';
import { allClients } from './clients.js';
const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const LONG = 12 * 36e5, watchers = new Set(), changed = () => watchers.forEach(f => f());
export const allWork = () => store.get('work', []);
export const running = () => store.get('work-now', null);
export const human = ms => { const m = Math.round(ms / 6e4), h = Math.floor(m / 60); return [h ? `${h} godz.` : '', m % 60 || !h ? `${m % 60} min` : ''].filter(Boolean).join(' '); };
export const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)), p = n => String(n).padStart(2, '0'); return `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
export const sum = list => list.reduce((n, e) => n + e.to - e.from, 0);
const save = list => { if (!store.set('work', list)) throw new Error('Pamięć urządzenia jest pełna.'); changed(); };
export function startWork(what = '', now = Date.now()) {
  if (running()) throw new Error('Licznik już działa.');
  const w = { from: now, what: String(what).trim().slice(0, 80) }; if (!store.set('work-now', w)) throw new Error('Pamięć urządzenia jest pełna.'); changed(); return w;
}
export function stopWork(now = Date.now()) {
  const w = running(); if (!w) throw new Error('Licznik nie działa.');
  if (now - w.from < 6e4) { store.remove('work-now'); changed(); return null; } // poniżej minuty to pomyłka
  const e = { id: crypto.randomUUID(), from: w.from, to: now, what: w.what }; save([...allWork(), e]); store.remove('work-now'); changed(); return e;
}
export const tooLong = e => e.to - e.from > LONG;
export const removeWork = id => save(allWork().filter(e => e.id !== id));
export function fixWork(id, from, to) { // godziny GG:MM w dniu startu; koniec przed startem to już następny dzień
  const e = allWork().find(x => x.id === id), at = t => { const m = /^(\d\d):(\d\d)$/.exec(t); if (!m) throw new Error('Podaj obie godziny.'); return new Date(new Date(e.from).setHours(m[1], m[2], 0, 0)); };
  const a = at(from), b = at(to); if (+a === +b) throw new Error('Początek i koniec są takie same.'); if (b < a) b.setDate(b.getDate() + 1);
  save(allWork().map(x => x.id === id ? { ...x, from: +a, to: +b } : x));
}
export function byWhat(list) { const by = new Map(); for (const e of list) by.set(e.what || 'Bez nazwy', (by.get(e.what || 'Bez nazwy') ?? 0) + e.to - e.from); return [...by].sort((a, b) => b[1] - a[1]); }
const hour = ms => new Intl.DateTimeFormat('pl', { hour: '2-digit', minute: '2-digit' }).format(ms), day = ms => new Intl.DateTimeFormat('pl', { weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
export const row = e => `${day(e.from)}, ${hour(e.from)}–${hour(e.to)}, ${human(e.to - e.from)}${e.what ? `, ${e.what}` : ''}`;
export function createWork() {
  let month = 0, open = null; const info = t => { $('work-info').textContent = t; };
  const span = () => { const n = new Date(); return [new Date(n.getFullYear(), n.getMonth() + month, 1), new Date(n.getFullYear(), n.getMonth() + month + 1, 1)]; };
  const mine = () => { const [a, b] = span(); return allWork().filter(e => e.from >= a && e.from < b).sort((x, y) => y.from - x.from); };
  const title = () => new Intl.DateTimeFormat('pl', { month: 'long', year: 'numeric' }).format(span()[0]);
  function tick() {
    const w = running(), t = w ? clock(Date.now() - w.from) : '0:00:00'; $('btn-work-now').hidden = !w; $('work-pill').textContent = t.slice(0, -3);
    if ($('dlg-work').open) $('work-clock').textContent = t;
  }
  function paint() {
    tick(); if (!$('dlg-work').open) return; const w = running(), all = mine();
    $('work-go').textContent = w ? 'Stop' : 'Start'; $('work-go').classList.toggle('stop', Boolean(w)); $('work-what').disabled = Boolean(w); if (w) $('work-what').value = w.what;
    $('work-names').replaceChildren(...[...new Set([...allWork().map(e => e.what).reverse(), ...allClients().map(c => c.name)])].filter(Boolean).slice(0, 50).map(value => el('option', { value })));
    $('work-month').textContent = title(); $('work-next').disabled = month >= 0; $('work-copy').hidden = !all.length;
    $('work-sum').replaceChildren(el('strong', { textContent: `Razem ${human(sum(all))}` }), ...byWhat(all).filter(([k], _, a) => a.length > 1 || k !== 'Bez nazwy').map(([k, n]) => el('span', { textContent: `${k}: ${human(n)}` })));
    $('work-list').replaceChildren(...all.map(item));
  }
  function item(e) {
    const fix = el('button', { type: 'button', className: 'mini', textContent: open === e.id ? 'Anuluj' : 'Popraw' }); fix.setAttribute('aria-label', `${fix.textContent}: ${row(e)}`); fix.onclick = () => { open = open === e.id ? null : e.id; paint(); };
    const line = el('div', { className: 'item' }, el('span', { className: 'rem' }, el('span', { textContent: `${human(e.to - e.from)}${e.what ? `, ${e.what}` : ''}` }), el('small', { textContent: `${day(e.from)}, ${hour(e.from)}–${hour(e.to)}${tooLong(e) ? '. Bardzo długo, sprawdź.' : ''}` })), fix); if (open !== e.id) return line;
    const a = el('input', { type: 'time', value: hour(e.from) }), b = el('input', { type: 'time', value: hour(e.to) }), ok = el('button', { type: 'button', className: 'primary', textContent: 'Zapisz' }), x = el('button', { type: 'button', textContent: 'Usuń wpis' });
    ok.onclick = () => { try { fixWork(e.id, a.value, b.value); open = null; info('Poprawione.'); paint(); } catch (y) { info(y.message); } };
    x.onclick = () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Na pewno?'; return; } removeWork(e.id); open = null; info('Usunięte.'); paint(); };
    return el('div', {}, line, el('div', { className: 'row' }, el('label', {}, 'Od', a), el('label', {}, 'Do', b)), el('div', { className: 'row' }, ok, x));
  }
  $('work-form').onsubmit = ev => {
    ev.preventDefault();
    try { if (!running()) { startWork($('work-what').value); info('Liczę. Możesz zamknąć aplikację.'); } else { month = 0; const e = stopWork(); $('work-what').value = ''; info(!e ? 'Nie minęła minuta, więc nic nie zapisałem.' : `Zapisane: ${human(e.to - e.from)}.${tooLong(e) ? ' To bardzo długo. Jeśli licznik został włączony, dotknij „Popraw”.' : ''}`); } } catch (x) { info(x.message); }
    paint();
  };
  $('work-prev').onclick = () => { month--; paint(); }; $('work-next').onclick = () => { month++; paint(); };
  $('work-copy').onclick = () => { const all = mine(); navigator.clipboard.writeText([`Czas pracy, ${title()}: ${human(sum(all))}`, ...byWhat(all).map(([k, n]) => `${k}: ${human(n)}`), '', ...all.slice().reverse().map(row)].join('\n')).then(() => info('Skopiowane.'), () => info('Nie udało się skopiować.')); };
  watchers.add(paint); setInterval(() => { if (running()) tick(); }, 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); }); tick();
  return { open() { month = 0; open = null; info(''); if (!$('dlg-work').open) $('dlg-work').showModal(); paint(); $('dlg-work').scrollTop = 0; } };
}
