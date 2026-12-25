// Gwarancje i paragony: { id, name, bought: 'RRRR-MM-DD', months (0 = sam paragon), shop?, photo?, shot?, drive? }. Zdjęcie leży w urządzeniu, a po zalogowaniu także na Dysku użytkownika. Bez AI.
import { store } from './settings.js';
import { getAudio, putAudio, deleteAudio } from './recorder.js';
import { fileToJpeg } from './camera.js';
import { signedIn } from './account.js';
import { putFile } from './files.js';
import { planLinked } from './planned.js';
import { inDays } from './important.js';
import { bestNames } from './names.js';
import { addDays, localDate, norm, plural } from './skills/util.js';
const $ = id => document.getElementById(id), el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const day = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); }, long = d => new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
export const allWar = () => store.get('warranty', []);
const save = l => { if (!store.set('warranty', l)) throw new Error('Pamięć urządzenia jest pełna.'); };
export function endOf(w) { if (!w.months) return null; const d = day(w.bought), x = new Date(d.getFullYear(), d.getMonth() + w.months, 1); x.setDate(Math.min(d.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return x; }
export const daysTo = (w, now = new Date()) => Math.round((endOf(w) - addDays(now, 0)) / 864e5);
export const state = w => !w.months ? `kupione ${long(day(w.bought))}` : daysTo(w) < 0 ? `gwarancja skończyła się ${long(endOf(w))}` : `gwarancja do ${long(endOf(w))}, ${inDays(daysTo(w))}`;
export const line = w => `${w.name}: ${state(w)}`;
export const findWar = q => bestNames(q, allWar());
export const sorted = () => { const rank = w => !w.months ? 2 : daysTo(w) < 0 ? 1 : 0; return allWar().sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? daysTo(a) - daysTo(b) : a.bought < b.bought ? 1 : -1)); };
export const termText = n => n % 12 ? `${n} ${plural(n, 'miesiąc', 'miesiące', 'miesięcy')}` : `${n / 12} ${plural(n / 12, 'rok', 'lata', 'lat')}`;
// O 9:00, miesiąc i tydzień przed końcem.
export const wantedWar = list => list.filter(w => w.months).flatMap(w => [30, 7].map(n => { const d = addDays(endOf(w), -n); d.setHours(9); return { id: w.id, key: `war|${w.id}|${w.bought}|${w.months}|${n}|${w.name}`, at: +d, text: `kończy się gwarancja: ${w.name}, ${inDays(n)}` }; }));
export const planWar = () => planLinked('war', () => wantedWar(allWar()));
export function putWar({ id, name, bought, months = 24, shop = '' }) {
  name = String(name ?? '').trim().slice(0, 60); if (!name) throw new Error('Wpisz, co to za rzecz.');
  if (!/^\d{4}-\d\d-\d\d$/.test(bought ?? '') || Number.isNaN(+day(bought))) throw new Error('Podaj datę zakupu.'); if (!(months >= 0 && months <= 600)) throw new Error('Podaj długość gwarancji.');
  const old = allWar().find(w => w.id === id), w = { ...old, id: id ?? crypto.randomUUID(), name: name[0].toUpperCase() + name.slice(1), bought, months: Math.round(months), shop: String(shop).trim().slice(0, 60) }; if (!w.shop) delete w.shop;
  save([...allWar().filter(x => x.id !== w.id), w]); return w;
}
const patch = (id, p) => save(allWar().map(w => w.id === id ? { ...w, ...p } : w)), key = id => `paragon-${id}`;
// ---- zdjęcie paragonu
const drive = async (...a) => (await import('./sync.js')).drive(...a), cloud = () => import('./scan-drive.js');
// Każde zdjęcie ma numer (shot). Pamiętam, które leży w tym urządzeniu, żeby po podmianie na innym nie pokazać ani nie wysłać starego.
const mine = () => store.get('paragony', {}), own = w => mine()[w.id] === w.shot, mark = (id, shot) => store.set('paragony', { ...mine(), [id]: shot });
export async function photoOf(w) {
  const b = own(w) ? await getAudio(key(w.id)).catch(() => null) : null; if (b) return b; if (!w.drive || !signedIn()) return null;
  const f = await (await drive(`drive/v3/files/${w.drive}?alt=media`)).blob(), jpg = new Blob([f], { type: 'image/jpeg' }); await putAudio(key(w.id), jpg).then(() => mark(w.id, w.shot), console.warn); return jpg;
}
const drop = id => drive(`drive/v3/files/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' }).catch(console.warn);
export async function setPhoto(id, blob) { const old = allWar().find(w => w.id === id)?.drive, shot = Date.now(); await putAudio(key(id), blob); mark(id, shot); patch(id, { photo: true, shot, drive: undefined }); if (old && signedIn()) drop(old); }
let sending = null;
const next = skip => allWar().find(w => w.photo && !w.drive && own(w) && !skip.has(`${w.id}${w.shot}`));
export const sendPhotos = () => sending ??= (async () => { // zdjęcia zrobione bez internetu albo przed zalogowaniem dosyłam później
  if (!signedIn()) return; const done = new Set();
  for (let w; w = next(done);) {
    done.add(`${w.id}${w.shot}`); const b = await getAudio(key(w.id)).catch(() => null); if (!b) continue;
    const f = await (await cloud()).uploadScan(b, `Paragon ${w.name} ${w.bought}.jpg`, 'paragon'), now = allWar().find(x => x.id === w.id);
    if (now && now.shot === w.shot && !now.drive) patch(w.id, { drive: f.id }); else drop(f.id); // w trakcie wysyłania zdjęcie podmieniono albo usunięto
  }
})().catch(console.warn).finally(() => { sending = null; });
export async function removeWar(id) { const w = allWar().find(x => x.id === id); save(allWar().filter(x => x.id !== id)); await deleteAudio(key(id)).catch(() => {}); if (w?.drive && signedIn()) drop(w.drive); await planWar(); }

export function createWarranty() {
  let edit = null, shot = null, url = ''; const info = t => { $('war-info').textContent = t; };
  const plan = () => { planWar().catch(e => { console.warn(e); info(e.message); }); sendPhotos(); };
  const picture = (b, title = '') => { if (url) URL.revokeObjectURL(url); url = b ? URL.createObjectURL(b) : ''; $('war-view').hidden = !b; if (b) { $('war-img').src = url; $('war-img').alt = `Paragon: ${title || 'nowe zdjęcie'}`; } else $('war-img').removeAttribute('src'); };
  function form(w) { edit = w?.id ?? null; shot = null; $('war-name').value = w?.name ?? ''; $('war-date').value = w?.bought ?? localDate(new Date()); const m = String(w?.months ?? 24), s = $('war-months'); if (![...s.options].some(o => o.value === m)) s.append(new Option(termText(Number(m)), m)); s.value = m; $('war-shop').value = w?.shop ?? ''; $('war-shot').textContent = w?.photo ? 'Zmień zdjęcie' : 'Dodaj zdjęcie paragonu'; $('war-save').textContent = edit ? 'Zapisz zmiany' : 'Zapisz'; $('war-cancel').hidden = !edit; }
  async function view(w) {
    info('Otwieram zdjęcie.'); let b = null; try { b = await photoOf(w); } catch (e) { console.warn(e); }
    if (!b) return info(signedIn() ? 'Nie mam jeszcze tego zdjęcia. Otwórz „Gwarancje” na urządzeniu, na którym je zrobiono.' : 'To zdjęcie jest na innym urządzeniu. Zaloguj się kontem Google na obu, a zobaczysz je też tutaj.');
    info(line(w)); picture(b, w.name); $('war-out').hidden = false; $('war-out').onclick = () => putFile(b, `Paragon ${norm(w.name).replace(/[^\p{L}\d]+/gu, '-')}.jpg`).catch(e => info(e.message)); $('dlg-war').scrollTop = 0; $('war-view').scrollIntoView({ block: 'nearest' });
  }
  function list() {
    const all = sorted(), btn = (textContent, w, onclick) => { const b = el('button', { type: 'button', textContent, onclick }); b.setAttribute('aria-label', `${textContent}: ${w.name}`); return b; };
    $('war-list').replaceChildren(...all.map(w => {
      const x = btn('Usuń', w, () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Na pewno?'; return; } removeWar(w.id).catch(console.warn); if (edit === w.id) form(); picture(); info('Usunięte.'); list(); });
      return el('div', { className: `item wide${w.months && daysTo(w) < 0 ? ' late' : ''}` }, el('div', { className: 'rem' }, el('span', { textContent: w.name }), el('small', { textContent: [state(w), w.shop].filter(Boolean).join(', ') })), el('div', { className: 'row' }, ...(w.photo ? [btn('Paragon', w, () => view(w))] : []), btn('Popraw', w, () => { form(w); picture(); info(''); $('dlg-war').scrollTop = 0; }), x));
    }), ...(all.length ? [] : [el('p', { textContent: 'Nie masz jeszcze żadnych gwarancji ani paragonów.' })]));
  }
  $('war-shot').onclick = () => $('war-pick').click();
  $('war-pick').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { shot = await fileToJpeg(f, 1800); $('war-out').hidden = true; picture(shot); info('Zdjęcie gotowe. Teraz zapisz.'); } catch (x) { console.warn(x); info('Nie mogę otworzyć tego zdjęcia.'); } };
  $('war-form').onsubmit = async e => {
    e.preventDefault(); $('war-save').disabled = true;
    try { const w = putWar({ id: edit ?? undefined, name: $('war-name').value, bought: $('war-date').value, months: Number($('war-months').value), shop: $('war-shop').value }); edit = w.id; if (shot) await setPhoto(w.id, shot); form(); picture(); info(`Zapisane. ${line(w)}.`); plan(); } catch (x) { console.warn(x); info(x.message); }
    $('war-save').disabled = false; list();
  };
  $('war-cancel').onclick = () => { form(); picture(); info(''); };
  return { refresh: list, open(o = {}) { form(o.edit); picture(); info(''); if (o.name) $('war-name').value = o.name; list(); if (!$('dlg-war').open) $('dlg-war').showModal(); $('dlg-war').scrollTop = 0; sendPhotos(); if (o.view) view(o.view); } };
}
