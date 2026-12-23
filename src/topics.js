// Moje tematy: wiadomości na wybrane hasła, prosto z kanałów RSS, bez AI.
// Miko szuka na żądanie; raz dziennie sam tylko wtedy, gdy użytkownik to włączy.
import { settings, saveSettings, store } from './settings.js';
import { headlines, unique } from './skills/news.js';
const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const DAY = 864e5;

export const topics = () => settings.topics ?? [];
export function addTopic(name) {
  name = name.trim(); if (!name || topics().some(t => t.toLowerCase() === name.toLowerCase())) return false;
  saveSettings({ topics: [...topics(), name] }); return true;
}
export function removeTopic(name) {
  saveSettings({ topics: topics().filter(t => t !== name) });
  const c = store.get('topics-found', {}); delete c[name]; store.set('topics-found', c);
}
export const found = () => store.get('topics-found', {});
export async function searchTopic(name, limit = 8) {
  const items = unique(await headlines(name)).slice(0, limit), all = found();
  if (topics().includes(name)) { all[name] = { at: Date.now(), items }; store.set('topics-found', all); }
  return items;
}
export async function refresh() {
  let bad = 0;
  for (const t of topics()) await searchTopic(t).catch(e => { console.warn(e); bad++; });
  return bad;
}

export function createTopics({ summarize, aiReady }) {
  let busy = false, extra = null;
  const info = t => { $('topics-info').textContent = t; };
  const links = items => items.length ? items.map(n => el('a', { href: n.url, target: '_blank', rel: 'noopener' }, n.title, el('small', { textContent: n.source ?? '' }))) : [el('p', { textContent: 'Brak świeżych wiadomości.' })];
  function block(name, data, own) {
    const x = el('button', { type: 'button', className: 'mini', textContent: own ? 'Usuń' : 'Śledź' });
    x.setAttribute('aria-label', `${own ? 'Usuń' : 'Śledź'} temat ${name}`);
    x.onclick = () => { if (own) removeTopic(name); else { addTopic(name); const c = found(); c[name] = data; store.set('topics-found', c); extra = null; } paint(); };
    const when = data && new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(data.at);
    return el('section', {}, el('div', { className: 'topic' }, el('h3', { textContent: name }), x), ...(data ? [el('p', { textContent: `Sprawdzone ${when}` }), ...links(data.items.filter(i => /^https?:\/\//.test(i.url)))] : [el('p', { textContent: 'Jeszcze nie sprawdzane.' })]));
  }
  function paint() {
    const c = found(), mine = topics();
    $('topics-list').replaceChildren(...(extra ? [block(extra.name, extra, false)] : []), ...mine.map(t => block(t, c[t], true)));
    $('topics-refresh').hidden = !mine.length; $('topics-ai').hidden = !aiReady() || !(extra || mine.some(t => c[t]?.items.length));
    $('topicsDaily').checked = settings.topicsDaily; $('topics-daily').hidden = !mine.length;
    if (!mine.length && !extra) info('Wpisz branżę, miejscowość, drużynę albo dowolne słowo. „Śledź” zapamięta temat na później.');
  }
  async function work(f) {
    if (busy) return; busy = true; info('Szukam.');
    try { info(await f() ?? ''); } catch (e) { console.warn(e); info('Serwis z wiadomościami teraz nie odpowiada. Spróbuj za chwilę.'); }
    busy = false; paint();
  }
  const update = () => work(async () => { const bad = await refresh(); if (bad === topics().length) throw new Error('brak odpowiedzi'); return bad ? 'Części tematów nie udało się odświeżyć.' : ''; });
  const search = name => work(async () => { extra = null; const at = Date.now(), items = await searchTopic(name); if (!topics().includes(name)) extra = { name, at, items }; });
  $('topics-form').onsubmit = e => { e.preventDefault(); const q = $('topics-q').value.trim(); if (q) search(q); else if (topics().length) update(); };
  $('topics-add').onclick = () => { const q = $('topics-q').value.trim(); if (!q) { $('topics-q').focus(); return; } $('topics-q').value = ''; addTopic(q); extra = null; info(''); paint(); search(q); };
  $('topics-refresh').onclick = update;
  $('topicsDaily').onchange = e => { saveSettings({ topicsDaily: e.target.checked }); daily(); };
  $('topics-ai').onclick = () => {
    const c = found(), parts = [...(extra ? [[extra.name, extra.items]] : []), ...topics().filter(t => c[t]).map(t => [t, c[t].items])];
    $('dlg-topics').close(); summarize(parts.map(([t, items]) => `${t}:\n${items.map(i => `- ${i.title} (${i.source})`).join('\n')}`).join('\n\n'));
  };
  async function daily() {
    if (!settings.topicsDaily || busy || !navigator.onLine || !topics().length) return;
    const c = found(); if (topics().some(t => !(Date.now() - (c[t]?.at ?? 0) < DAY)) && Date.now() - store.get('topics-tried', 0) > 36e5) { store.set('topics-tried', Date.now()); await refresh(); if ($('dlg-topics').open) paint(); }
  }
  setTimeout(daily, 4000); setInterval(daily, 6e5);
  return { open(query) { info(''); paint(); if (!$('dlg-topics').open) $('dlg-topics').showModal(); $('dlg-topics').scrollTop = 0; const c = found(); if (query) { $('topics-q').value = query; search(query); }
    else if (topics().some(t => !(Date.now() - (c[t]?.at ?? 0) < 36e5))) update(); /* wyniki starsze niż godzina */ } };
}
