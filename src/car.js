// Dziennik auta: { id, kind: 'fuel' | 'oil' | 'repair' | 'km', at, km?, litres?, full?, cost?, what?, nextKm?, nextMonths? }. Koszty trafiają też do wydatków. Bez AI.
import { store, settings } from './settings.js';
import { addExpense, allExpenses, money, removeExpense, total } from './expenses.js';
import { planLinked } from './planned.js';
import { addDays, localDate, plural } from './skills/util.js';
import { parseMoney } from './bills.js';
const $ = id => document.getElementById(id), el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const KINDS = { fuel: 'Tankowanie', oil: 'Wymiana oleju', repair: 'Naprawa', km: 'Przebieg' };
export const allCar = () => store.get('car', []).slice().sort((a, b) => b.at - a.at || (b.km ?? 0) - (a.km ?? 0));
const save = l => { if (!store.set('car', l)) throw new Error('Pamięć urządzenia jest pełna.'); };
export const thousands = n => `${new Intl.NumberFormat('pl', { useGrouping: 'always' }).format(n)} km`;
export const parseKm = s => { const m = String(s ?? '').toLowerCase().match(/(\d[\d\s.]*(?:,\d+)?)\s*(tys)?/); if (!m) return null; const n = m[2] ? Number(m[1].replace(/\s/g, '').replace(',', '.')) * 1000 : Number(m[1].replace(/[\s.]/g, '').replace(/,.*/, '')); return n > 0 && n < 3e6 ? Math.round(n) : null; };
export const parseLitres = s => { const n = Number(String(s ?? '').replace(/\s|l.*$/giu, '').replace(',', '.')); return n > 0 && n < 1000 ? n : null; };
export const lastKm = (list = allCar()) => Math.max(0, ...list.map(e => e.km ?? 0)) || null;
const f1 = n => new Intl.NumberFormat('pl', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n), date = ms => new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'short', year: 'numeric' }).format(ms);
// Spalanie liczę od pełnego baku do pełnego. Dolewki po drodze doliczają się do następnego pełnego. Tankowanie bez przebiegu przerywa liczenie, bo wynik byłby zmyślony.
export function usage(list = allCar()) {
  const fills = list.filter(e => e.kind === 'fuel').sort((a, b) => a.at - b.at || (a.km ?? 0) - (b.km ?? 0)), out = []; let start = null, sum = 0;
  for (const e of fills) {
    if (!e.litres) { start = null; continue; }
    if (start) sum += e.litres; if (e.full === false) continue;
    if (!e.km) { start = null; continue; }
    if (start && e.km > start.km) out.push({ id: e.id, at: e.at, km: e.km - start.km, litres: sum, per100: sum / (e.km - start.km) * 100 });
    start = e; sum = 0;
  }
  const km = out.reduce((a, x) => a + x.km, 0), l = out.reduce((a, x) => a + x.litres, 0); return { list: out, last: out.at(-1) ?? null, average: km ? l / km * 100 : null };
}
export function perDay(list = allCar(), now = Date.now()) { // ile kilometrów dziennie, z ostatniego roku
  const a = list.filter(e => e.km && e.at > now - 366 * 864e5).sort((x, y) => x.at - y.at), x = a[0], y = a.at(-1), d = x ? (y.at - x.at) / 864e5 : 0; return d >= 14 && y.km > x.km ? (y.km - x.km) / d : null;
}
// Najbliższa wymiana oleju: po kilometrach albo po miesiącach, co wypadnie wcześniej.
export function oilDue(list = allCar(), now = Date.now()) {
  const o = list.find(e => e.kind === 'oil'); if (!o) return null; const km = lastKm(list), left = o.km && o.nextKm && km ? o.km + o.nextKm - km : null, d = new Date(o.at), byDate = o.nextMonths ? +new Date(d.getFullYear(), d.getMonth() + o.nextMonths, Math.min(d.getDate(), 28)) : null;
  const seen = list.find(e => e.km === km)?.at ?? now, pace = perDay(list, now), byKm = left === null ? null : left <= 0 ? now : pace ? seen + left / pace * 864e5 : null, at = Math.min(...[byDate, byKm].filter(x => x !== null)); return { from: o, left, byDate, at: Number.isFinite(at) ? at : null };
}
export const oilText = o => !o ? 'Nie mam zapisanej wymiany oleju. Powiedz na przykład „Wymieniłem olej przy 123 000 km”.' : `Olej wymieniony ${date(o.from.at)}${o.from.km ? ` przy ${thousands(o.from.km)}` : ''}. ${o.left !== null ? o.left > 0 ? `Następna wymiana za ${thousands(o.left)}` : `Wymiana spóźniona o ${thousands(-o.left)}` : 'Następna wymiana'}${o.byDate ? `${o.left !== null ? ', najpóźniej' : ''} ${date(o.byDate)}` : ''}.`;
export function wantedCar(list, now = Date.now()) { // dwa tygodnie wcześniej; klucz z miesiącem, żeby po zmianie wyliczeń nie przypominać co chwilę
  const o = oilDue(list, now); if (!o?.at) return []; let d = addDays(new Date(o.at), -14); d.setHours(9); if (+d <= now) { d = addDays(new Date(now), 1); d.setHours(9); }
  return [{ id: o.from.id, key: `car|${o.from.id}|${localDate(d).slice(0, 7)}`, at: +d, text: 'zbliża się wymiana oleju w aucie' }];
}
export const planCar = () => planLinked('car', () => wantedCar(allCar()));
const label = e => e.kind === 'fuel' ? 'Paliwo' : e.kind === 'oil' ? 'Wymiana oleju' : `Naprawa auta: ${e.what}`;
export function putCar({ id, kind, at = Date.now(), km = null, litres = null, full = true, cost = 0, what = '', nextKm = 15000, nextMonths = 12 }) {
  what = String(what).trim().slice(0, 120); if (!KINDS[kind]) throw new Error('Nie znam takiego wpisu.'); if (!(at > 0) || at > Date.now() + 864e5) throw new Error('Data nie może być z przyszłości.');
  if (kind === 'fuel' && !litres && !cost) throw new Error('Podaj litry albo kwotę.'); if (kind === 'repair' && !what) throw new Error('Wpisz, co było naprawiane.'); if (kind === 'km' && !km) throw new Error('Podaj przebieg.');
  const rest = allCar().filter(e => e.id !== id), before = rest.filter(e => e.km && e.at < at).sort((a, b) => b.km - a.km)[0], after = rest.filter(e => e.km && e.at > at).sort((a, b) => a.km - b.km)[0];
  if (km && before && km < before.km) throw new Error(`Przebieg ${thousands(km)} jest mniejszy niż zapisany wcześniej (${thousands(before.km)}). Sprawdź go.`); if (km && after && km > after.km) throw new Error(`Przebieg ${thousands(km)} jest większy niż zapisany później (${thousands(after.km)}). Sprawdź go.`);
  const e = { id: id ?? crypto.randomUUID(), kind, at, ...(km ? { km } : {}), ...(kind === 'fuel' ? { ...(litres ? { litres } : {}), full } : {}), ...(cost && kind !== 'km' ? { cost } : {}), ...(what && kind !== 'km' ? { what } : {}), ...(kind === 'oil' ? { nextKm, nextMonths } : {}) };
  save([...rest, e]); removeExpense(`k-${e.id}`); if (e.cost) addExpense({ id: `k-${e.id}`, at, amount: e.cost, what: label(e) }); return e;
}
export async function removeCar(id) { save(allCar().filter(e => e.id !== id)); removeExpense(`k-${id}`); await planCar(); }
export const describe = e => [e.kind === 'repair' ? e.what : KINDS[e.kind], e.litres && `${String(e.litres).replace('.', ',')} l`, e.kind !== 'repair' && e.what, e.cost && money(e.cost), e.km && thousands(e.km)].filter(Boolean).join(', ');
export const costs = (from = 0, list = allCar()) => { const a = list.filter(e => e.cost && e.at >= from), of = k => a.filter(e => k.includes(e.kind)).reduce((s, e) => s + e.cost, 0); return { all: of(['fuel', 'oil', 'repair']), fuel: of(['fuel']), service: of(['oil', 'repair']) }; };
export function carNote(e) { // co warto powiedzieć po zapisaniu
  const u = usage().list.find(x => x.id === e.id), o = oilDue(); return [u && `Spalanie: ${f1(u.per100)} l na 100 km.`, e.kind !== 'oil' && o?.left !== null && o?.left <= 1000 && (o?.left > 0 ? `Do wymiany oleju zostało ${thousands(o.left)}.` : 'Wymiana oleju jest już spóźniona.')].filter(Boolean).join(' ');
}
export const usageText = () => { const u = usage(); return u.average ? `Auto pali średnio ${f1(u.average)} l na 100 km. Ostatnio ${f1(u.last.per100)}.` : 'Żeby policzyć spalanie, potrzebuję dwóch tankowań do pełna z przebiegiem.'; };
export function report(list = allCar()) {
  const cells = a => `| ${a.map(x => String(x ?? '').replace(/\|/g, '/')).join(' | ')} |`, all = list.filter(e => e.kind === 'oil' || e.kind === 'repair').sort((a, b) => a.at - b.at), c = costs(0, all), km = lastKm(list);
  return ['# Historia napraw auta', '', ...(km ? [`Przebieg: ${thousands(km)}`] : []), ...(settings.offerFrom?.trim() ? [`Właściciel: ${settings.offerFrom.trim().replace(/\s*\n\s*/g, ', ')}`] : []), '', cells(['Data', 'Przebieg', 'Co zrobiono', 'Koszt']), ...all.map(e => cells([new Intl.DateTimeFormat('pl', { dateStyle: 'short' }).format(e.at), e.km ? thousands(e.km) : '', [e.kind === 'oil' && 'Wymiana oleju', e.what].filter(Boolean).join(': '), e.cost ? money(e.cost) : ''])), '', `**Razem: ${money(c.all)}**`].join('\n');
}
export function createCar() {
  let edit = null, only = ''; const info = t => { $('car-info').textContent = t; }, shown = n => n ? String(n).replace('.', ',') : '';
  const paint = () => { const k = $('car-kind').value; $('car-fuel').hidden = k !== 'fuel'; $('car-what-row').hidden = k === 'km' || k === 'fuel'; $('car-oil').hidden = k !== 'oil'; $('car-cost-row').hidden = k === 'km'; $('car-what').placeholder = k === 'oil' ? 'np. 5W30, filtr oleju' : 'np. klocki hamulcowe, warsztat Nowak'; };
  function form(e, kind = 'fuel') { edit = e?.id ?? null; $('car-kind').value = e?.kind ?? kind; $('car-date').value = localDate(new Date(e?.at ?? Date.now())); $('car-km').value = e?.km ?? ''; $('car-km').placeholder = lastKm() ? `ostatnio ${lastKm()}` : 'np. 123400'; $('car-litres').value = shown(e?.litres); $('car-full').checked = e?.full ?? true; $('car-cost').value = shown(e?.cost); $('car-what').value = e?.what ?? ''; $('car-next-km').value = e?.nextKm ?? 15000; $('car-next-m').value = e?.nextMonths ?? 12; $('car-save').textContent = edit ? 'Zapisz zmiany' : 'Zapisz'; $('car-cancel').hidden = !edit; paint(); }
  function list() {
    const all = allCar(), u = usage(all), o = oilDue(all), c = costs(+new Date(new Date().getFullYear(), 0, 1), all), shownList = all.filter(e => !only || (only === 'fuel' ? e.kind === 'fuel' : e.kind === 'oil' || e.kind === 'repair'));
    $('car-sum').replaceChildren(...[lastKm(all) && `Przebieg: ${thousands(lastKm(all))}`, u.average && `Spalanie: ${f1(u.average)} l na 100 km, ostatnio ${f1(u.last.per100)}`, o && oilText(o), c.all && `W tym roku: ${money(c.all)} (paliwo ${money(c.fuel)}, naprawy i olej ${money(c.service)})`].filter(Boolean).map(t => el('span', { textContent: t })));
    $('car-tabs').hidden = !all.length; for (const b of $('car-tabs').children) b.setAttribute('aria-pressed', b.dataset.only === only); $('car-word').hidden = !all.some(e => e.kind === 'oil' || e.kind === 'repair');
    $('car-list').replaceChildren(...shownList.slice(0, 100).map(e => {
      const fix = el('button', { type: 'button', className: 'mini', textContent: 'Popraw' }), x = el('button', { type: 'button', className: 'mini', textContent: 'Usuń' }), use = u.list.find(z => z.id === e.id); fix.setAttribute('aria-label', `Popraw: ${describe(e)}`); x.setAttribute('aria-label', `Usuń: ${describe(e)}`);
      fix.onclick = () => { form(e); info(''); $('dlg-car').scrollTop = 0; }; x.onclick = () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Na pewno?'; return; } removeCar(e.id).catch(console.warn); if (edit === e.id) form(); info('Usunięte, także z wydatków.'); list(); };
      return el('div', { className: 'item' }, el('div', { className: 'rem' }, el('span', { textContent: describe(e) }), el('small', { textContent: `${date(e.at)}${use ? `, spalanie ${f1(use.per100)}` : ''}` })), fix, x);
    }), ...(shownList.length ? [] : [el('p', { textContent: all.length ? 'Nie ma takich wpisów.' : 'Zapisz pierwsze tankowanie, naprawę albo sam przebieg.' })]));
  }
  $('car-kind').onchange = paint; for (const b of $('car-tabs').children) b.onclick = () => { only = b.dataset.only; list(); };
  $('car-form').onsubmit = ev => {
    ev.preventDefault(); const kind = $('car-kind').value, km = parseKm($('car-km').value), cost = parseMoney($('car-cost').value), litres = parseLitres($('car-litres').value);
    if ($('car-km').value.trim() && !km) return info('Nie rozumiem przebiegu.'); if (kind !== 'km' && $('car-cost').value.trim() && !cost) return info('Nie rozumiem kwoty.'); if (kind === 'fuel' && $('car-litres').value.trim() && !litres) return info('Nie rozumiem liczby litrów.'); if (!$('car-date').value) return info('Podaj datę.');
    try { const old = allCar().find(e => e.id === edit), d = $('car-date').value, at = old && localDate(new Date(old.at)) === d ? old.at : d === localDate(new Date()) ? Date.now() : +new Date(`${d}T12:00`), e = putCar({ id: edit ?? undefined, kind, at, km, litres, full: $('car-full').checked, cost, what: kind === 'fuel' ? '' : $('car-what').value, nextKm: parseKm($('car-next-km').value) ?? 0, nextMonths: Math.min(60, Math.max(0, Math.round(Number($('car-next-m').value)) || 0)) }); form(null, kind); info(`Zapisane: ${describe(e)}. ${carNote(e)}`); list(); planCar().catch(x => { console.warn(x); info(x.message); }); } catch (x) { info(x.message); }
  };
  $('car-cancel').onclick = () => { form(); info(''); };
  $('car-word').onclick = async () => { try { const [{ textToDocx, DOCX }, { fileName }, { putFile }] = await Promise.all([import('./docx.js'), import('./docs.js'), import('./files.js')]); if (await putFile(new Blob([textToDocx(report())], { type: DOCX }), fileName('Historia napraw auta'))) info('Historia zapisana.'); } catch (x) { console.warn(x); info(x.message); } };
  return { refresh: list, open(o) { only = o?.only ?? ''; form(null, o?.kind); info(''); if (o?.what) $('car-what').value = o.what; if (o?.km) $('car-km').value = o.km; list(); if (!$('dlg-car').open) $('dlg-car').showModal(); $('dlg-car').scrollTop = 0; } };
}
