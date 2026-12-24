// Licznik czasu pracy: Start i Stop. Wpisy { id, from, to, what } zostają w tym urządzeniu i w kopii zapasowej.
// Trwający pomiar to sama godzina startu, więc liczy się dalej po zamknięciu aplikacji.
import { settings, store } from './settings.js';
import { money } from './expenses.js';
import { allClients } from './clients.js';
const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const LONG = 12 * 36e5, mins = e => Math.round((e.to - e.from) / 6e4);
export const allWork = () => store.get('work', []);
export const running = () => store.get('work-now', null);
export const human = ms => { const m = Math.round(ms / 6e4), h = Math.floor(m / 60); return [h ? `${h} godz.` : '', m % 60 || !h ? `${m % 60} min` : ''].filter(Boolean).join(' '); };
export const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)), p = n => String(n).padStart(2, '0'); return `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
export const sum = list => list.reduce((n, e) => n + mins(e) * 6e4, 0); // pełne minuty, żeby suma zgadzała się z wierszami
// ---- stawka: osobno dla każdego klienta, a pod pustą nazwą domyślna
export const pay = e => Math.round(mins(e) / 60 * (e.rate || 0) * 100) / 100;
export const earned = list => Math.round(list.reduce((n, e) => n + pay(e), 0) * 100) / 100;
export const rates = () => store.get('work-rates', {});
export const rateFor = (what = '') => rates()[what] ?? rates()[''] ?? 0;
export function parseRate(t) { const s = String(t ?? '').replace(/zł.*$/i, '').replace(/\s/g, '').replace(',', '.'); if (!s) return 0; const n = Number(s); if (!(n >= 0 && n <= 100000)) throw new Error('Wpisz stawkę jako liczbę, na przykład 80.'); return Math.round(n * 100) / 100; }
export function setRate(rate, what = '') { const r = rates(); r[what] = rate; if (rate && r[''] === undefined) r[''] = rate; if (!store.set('work-rates', r)) throw new Error('Pamięć urządzenia jest pełna.'); }
const save = list => { if (!store.set('work', list)) throw new Error('Pamięć urządzenia jest pełna.'); };
export function startWork(what = '', now = Date.now(), rate) {
  if (running()) throw new Error('Licznik już działa.');
  what = String(what).trim().slice(0, 80); if (rate !== undefined && rate !== rateFor(what)) setRate(rate, what); rate ??= rateFor(what);
  const w = { from: now, what, ...(rate ? { rate } : {}) }; if (!store.set('work-now', w)) throw new Error('Pamięć urządzenia jest pełna.'); return w;
}
// Identyfikator wynika z godziny startu: ten sam pomiar zatrzymany na dwóch urządzeniach to nadal jeden wpis.
export function finish(w, to) { const e = { id: `w${w.from.toString(36)}`, from: w.from, to, what: w.what ?? '', ...(w.rate ? { rate: w.rate } : {}) }; save([...allWork().filter(x => x.id !== e.id), e]); return e; }
export function stopWork(now = Date.now()) {
  const w = running(); if (!w) throw new Error('Licznik nie działa.');
  const e = now - w.from < 6e4 ? null : finish(w, now); store.remove('work-now'); return e; // poniżej minuty to pomyłka
}
// Start i Stop naciśnięte na widżecie, gdy aplikacja była zamknięta.
export function replay(events) { for (const { go, at } of events) { const w = running(); if (go === 'start' && !w && !allWork().some(e => e.from === at)) startWork('', at); else if (go === 'stop' && w && at >= w.from) stopWork(at); } }
export const tooLong = e => e.to - e.from > LONG;
export const removeWork = id => save(allWork().filter(e => e.id !== id));
export function fixWork(id, from, to, patch = {}) { // godziny GG:MM w dniu startu; koniec przed startem to już następny dzień
  const e = allWork().find(x => x.id === id), at = t => { const m = /^(\d\d):(\d\d)$/.exec(t); if (!m) throw new Error('Podaj obie godziny.'); return new Date(new Date(e.from).setHours(m[1], m[2], 0, 0)); };
  const a = at(from), b = at(to); if (+a === +b) throw new Error('Początek i koniec są takie same.'); if (b < a) b.setDate(b.getDate() + 1);
  const next = { ...e, from: +a, to: +b, ...patch }; if (!next.rate) delete next.rate; save(allWork().map(x => x.id === id ? next : x));
}
export const fillRate = (ids, rate) => save(allWork().map(e => ids.includes(e.id) && !e.rate ? { ...e, rate } : e));
export function byWhat(list) { const by = new Map(); for (const e of list) by.set(e.what || 'Bez nazwy', [...(by.get(e.what || 'Bez nazwy') ?? []), e]); return [...by].map(([k, l]) => [k, sum(l), earned(l)]).sort((a, b) => b[1] - a[1]); }
export const total = (ms, cash) => `${human(ms)}${cash ? `, ${money(cash)}` : ''}`;
const hour = ms => new Intl.DateTimeFormat('pl', { hour: '2-digit', minute: '2-digit' }).format(ms), day = ms => new Intl.DateTimeFormat('pl', { weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
export const row = e => `${day(e.from)}, ${hour(e.from)}–${hour(e.to)}, ${total(e.to - e.from, pay(e))}${e.what ? `, ${e.what}` : ''}`;
// Zestawienie dla klienta w zapisie, który rozumie src/docx.js.
export function report(list, { title, who = '', from = '' }) {
  const cash = earned(list), cells = a => `| ${a.map(x => String(x).replace(/\|/g, '/')).join(' | ')} |`, all = [...list].sort((a, b) => a.from - b.from);
  return ['# Zestawienie czasu pracy', '', `Okres: ${title}`, ...(who ? [`Dla: ${who}`] : []), ...(from.trim() ? [`Wykonawca: ${from.trim().replace(/\s*\n\s*/g, ', ')}`] : []), '',
    cells(['Data', 'Godziny', 'Czas', ...(who ? [] : ['Dla kogo']), ...(cash ? ['Stawka', 'Kwota'] : [])]),
    ...all.map(e => cells([new Intl.DateTimeFormat('pl', { dateStyle: 'short' }).format(e.from), `${hour(e.from)}–${hour(e.to)}`, human(e.to - e.from), ...(who ? [] : [e.what || '']), ...(cash ? [e.rate ? `${money(e.rate)}/godz.` : '', e.rate ? money(pay(e)) : ''] : [])])),
    '', `**Razem: ${total(sum(list), cash)}**`].join('\n');
}
export function createWork() {
  let month = 0, open = null, who = ''; const info = t => { $('work-info').textContent = t; };
  const span = () => { const n = new Date(); return [new Date(n.getFullYear(), n.getMonth() + month, 1), new Date(n.getFullYear(), n.getMonth() + month + 1, 1)]; };
  const inMonth = () => { const [a, b] = span(); return allWork().filter(e => e.from >= a && e.from < b).sort((x, y) => y.from - x.from); }, mine = () => inMonth().filter(e => !who || e.what === who);
  const title = () => new Intl.DateTimeFormat('pl', { month: 'long', year: 'numeric' }).format(span()[0]), shown = r => r ? String(r).replace('.', ',') : '';
  function tick() {
    const w = running(), t = w ? clock(Date.now() - w.from) : '0:00:00'; $('btn-work-now').hidden = !w; $('work-pill').textContent = t.slice(0, -3);
    if ($('dlg-work').open) $('work-clock').textContent = t;
  }
  function paint() {
    tick(); if (!$('dlg-work').open) return; const w = running(), names = [...new Set(inMonth().map(e => e.what))].filter(Boolean); if (who && !names.includes(who)) who = ''; const all = mine(), bare = all.filter(e => !e.rate);
    $('work-go').textContent = w ? 'Stop' : 'Start'; $('work-go').classList.toggle('stop', Boolean(w)); $('work-what').disabled = $('work-rate').disabled = Boolean(w); if (w) { $('work-what').value = w.what; $('work-rate').value = shown(w.rate); }
    $('work-names').replaceChildren(...[...new Set([...allWork().map(e => e.what).reverse(), ...allClients().map(c => c.name)])].filter(Boolean).slice(0, 50).map(value => el('option', { value })));
    $('work-month').textContent = title(); $('work-next').disabled = month >= 0; $('work-copy').hidden = $('work-word').hidden = !all.length; $('work-who').hidden = !names.length;
    $('work-who').replaceChildren(el('option', { value: '', textContent: 'Wszystko' }), ...names.map(n => el('option', { value: n, textContent: n }))); $('work-who').value = who;
    const r = rateFor(who); $('work-fill').hidden = !(r && bare.length); $('work-fill').textContent = `Dolicz ${money(r)} za godzinę do wpisów bez stawki (${bare.length})`;
    $('work-sum').replaceChildren(el('strong', { textContent: `Razem ${total(sum(all), earned(all))}` }), ...(who ? [] : byWhat(all).filter(([k], _, a) => a.length > 1 || k !== 'Bez nazwy').map(([k, n, c]) => el('span', { textContent: `${k}: ${total(n, c)}` }))));
    $('work-list').replaceChildren(...all.map(item));
  }
  function item(e) {
    const fix = el('button', { type: 'button', className: 'mini', textContent: open === e.id ? 'Anuluj' : 'Popraw' }); fix.setAttribute('aria-label', `${fix.textContent}: ${row(e)}`); fix.onclick = () => { open = open === e.id ? null : e.id; paint(); };
    const line = el('div', { className: 'item' }, el('span', { className: 'rem' }, el('span', { textContent: `${total(e.to - e.from, pay(e))}${e.what ? `, ${e.what}` : ''}` }), el('small', { textContent: `${day(e.from)}, ${hour(e.from)}–${hour(e.to)}${tooLong(e) ? '. Bardzo długo, sprawdź.' : ''}` })), fix); if (open !== e.id) return line;
    const a = el('input', { type: 'time', value: hour(e.from) }), b = el('input', { type: 'time', value: hour(e.to) }), n = el('input', { type: 'text', value: e.what }), r = el('input', { type: 'text', inputMode: 'decimal', value: shown(e.rate) }), ok = el('button', { type: 'button', className: 'primary', textContent: 'Zapisz' }), x = el('button', { type: 'button', textContent: 'Usuń wpis' }); n.setAttribute('list', 'work-names');
    ok.onclick = () => { try { fixWork(e.id, a.value, b.value, { what: n.value.trim().slice(0, 80), rate: parseRate(r.value) }); open = null; info('Poprawione.'); paint(); } catch (y) { info(y.message); } };
    x.onclick = () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Na pewno?'; return; } removeWork(e.id); open = null; info('Usunięte.'); paint(); };
    return el('div', { className: 'fix' }, line, el('div', { className: 'pair' }, el('label', {}, 'Od', a), el('label', {}, 'Do', b)), el('div', { className: 'pair' }, el('label', {}, 'Dla kogo lub co', n), el('label', {}, 'Stawka (zł)', r)), el('div', { className: 'row' }, ok, x));
  }
  const suggest = () => { $('work-rate').value = shown(rateFor($('work-what').value.trim())); };
  $('work-what').onchange = suggest;
  $('work-form').onsubmit = ev => {
    ev.preventDefault();
    try { if (!running()) { startWork($('work-what').value, Date.now(), parseRate($('work-rate').value)); info('Liczę. Możesz zamknąć aplikację.'); } else { month = 0; const e = stopWork(); $('work-what').value = ''; suggest(); info(!e ? 'Nie minęła minuta, więc nic nie zapisałem.' : `Zapisane: ${total(e.to - e.from, pay(e))}.${tooLong(e) ? ' To bardzo długo. Jeśli licznik został włączony, dotknij „Popraw”.' : ''}`); } } catch (x) { info(x.message); }
    paint();
  };
  $('work-prev').onclick = () => { month--; paint(); }; $('work-next').onclick = () => { month++; paint(); }; $('work-who').onchange = () => { who = $('work-who').value; paint(); };
  $('work-fill').onclick = () => { try { fillRate(mine().map(e => e.id), rateFor(who)); info('Doliczone.'); } catch (x) { info(x.message); } paint(); };
  $('work-copy').onclick = () => { const all = mine(); navigator.clipboard.writeText([`Czas pracy, ${title()}: ${total(sum(all), earned(all))}`, ...byWhat(all).map(([k, n, c]) => `${k}: ${total(n, c)}`), '', ...all.slice().reverse().map(row)].join('\n')).then(() => info('Skopiowane.'), () => info('Nie udało się skopiować.')); };
  $('work-word').onclick = async () => {
    try {
      const [{ textToDocx, DOCX }, { fileName }, { putFile }] = await Promise.all([import('./docx.js'), import('./docs.js'), import('./files.js')]);
      if (await putFile(new Blob([textToDocx(report(mine(), { title: title(), who, from: settings.offerFrom }))], { type: DOCX }), fileName(`Czas pracy ${title()} ${who}`))) info('Zestawienie zapisane.');
    } catch (x) { console.warn(x); info(x.message); }
  };
  store.watch(k => { if (/^work/.test(k)) { if (open) tick(); else paint(); } }); setInterval(() => { if (running()) tick(); }, 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden && !open) paint(); }); tick();
  return { open(name = '') { month = 0; open = null; who = name; info(''); if (!running()) suggest(); if (!$('dlg-work').open) $('dlg-work').showModal(); paint(); $('dlg-work').scrollTop = 0; } };
}
