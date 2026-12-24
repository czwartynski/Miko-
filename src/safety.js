// Okno „Bezpieczeństwo”: sprawdzanie wiadomości i ostrzeżenia CERT Polska.
import { settings, saveSettings, store } from './settings.js';
import { inspect, TITLE, ADVICE } from './scam.js';
import { readsFeeds, nativeText } from './native.js';
import { canScan, fingerprint, lookup, upload, MAX_FILE } from './vt.js';
import { parseRss } from './skills/news.js';
const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const load = async () => { const items = parseRss(await nativeText('https://cert.pl/rss.xml'), 'CERT Polska', 60).filter(n => /^https:\/\/([\w-]+\.)?cert\.pl\//.test(n.url) && !/^Podatno/i.test(n.title)).slice(0, 6); if (!items.length) throw new Error('pusty kanał CERT'); return items; };

export function createSafety({ aiReady, askAi, warn }) {
  let turn = 0, scan = 0;
  async function news() {
    $('safe-daily').hidden = !readsFeeds; $('alertsDaily').checked = settings.alertsDaily;
    const link = (title, href, small) => el('a', { href, target: '_blank', rel: 'noopener' }, title, ...(small ? [el('small', { textContent: small })] : []));
    const own = [link('Bieżące ostrzeżenia na moje.cert.pl', 'https://moje.cert.pl/komunikaty/'), link('Zgłoś podejrzaną stronę lub mail', 'https://incydent.cert.pl/')];
    $('safe-news').replaceChildren(...own); $('safe-info').textContent = '';
    if (!readsFeeds) return;
    try { const items = await load(); store.set('alert-seen', items[0].url); $('safe-news').replaceChildren(...items.map(n => link(n.title, n.url)), ...own); }
    catch (e) { console.warn(e); $('safe-info').textContent = 'Nie udało się pobrać ostrzeżeń.'; }
  }
  $('safe-check').onclick = async () => {
    const text = $('safe-text').value.trim(), mine = ++turn; if (!text) { $('safe-text').focus(); return; }
    const out = $('safe-out'); out.hidden = false; out.dataset.level = 'ok'; out.replaceChildren('Sprawdzam.');
    const r = await inspect(text); if (mine !== turn) return;
    out.dataset.level = r.level;
    out.replaceChildren(el('b', { textContent: TITLE[r.level] }), ...(r.why.length ? [el('ul', {}, ...r.why.map(w => el('li', { textContent: w })))] : []), el('p', { textContent: ADVICE[r.level] }),
      ...(r.hosts.length ? [el('p', { textContent: r.certChecked ? r.listed.length ? '' : 'Adresu nie ma na liście ostrzeżeń CERT Polska.' : 'Listy ostrzeżeń CERT Polska nie udało się tu sprawdzić.' })] : []));
  };
  // ---- plik w VirusTotal
  $('file-pick').onclick = () => { if (!settings.vtKey) { said('warn', 'Potrzebny klucz', 'Załóż darmowe konto na virustotal.com, skopiuj klucz API ze swojego profilu i wklej go w ustawieniach.'); return; } $('file-input').click(); };
  function said(level, title, text, ...more) { const o = $('file-out'); o.hidden = false; o.dataset.level = level; o.replaceChildren(...(title ? [el('b', { textContent: title })] : []), el('p', { textContent: text }), ...more); }
  const shown = v => said(v.level, v.title, v.text, ...(v.at ? [el('p', { textContent: `Ostatnie badanie: ${new Intl.DateTimeFormat('pl', { dateStyle: 'long' }).format(v.at)}.` })] : []));
  $('file-input').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const mine = ++scan, alive = () => mine === scan;
    if (f.size > MAX_FILE) { said('warn', 'Plik jest za duży', 'Sprawdzam pliki do 32 MB.'); return; }
    said('ok', '', 'Sprawdzam, czy VirusTotal zna ten plik.');
    try {
      const v = await lookup(await fingerprint(f)); if (!alive()) return;
      if (v) { shown(v); return; }
      const go = el('button', { type: 'button', className: 'primary', textContent: 'Wyślij plik' }), no = el('button', { type: 'button', textContent: 'Nie wysyłaj' });
      no.onclick = () => said('warn', 'Plik niesprawdzony', 'Nic nie wysłałem. Nie otwieraj go, jeśli nie znasz nadawcy.');
      go.onclick = async () => {
        said('ok', '', 'Wysłałem plik do sprawdzenia. To potrwa minutę lub kilka, możesz w tym czasie zamknąć to okno.');
        try { const r = await upload(f, { alive }); if (r && alive()) { shown(r); if (!$('dlg-safe').open) warn({ title: `${f.name}: ${r.title}`, file: true }); } } catch (x) { console.warn(x); if (alive()) said('warn', 'Nie udało się sprawdzić pliku', x.message); }
      };
      said('warn', 'VirusTotal nie zna tego pliku', `Mogę wysłać cały plik „${f.name}” do sprawdzenia. Przesłane pliki mogą zobaczyć inni, więc nie wysyłaj umów ani dokumentów z danymi.`, el('div', { className: 'row' }, go, no));
    } catch (x) { console.warn(x); if (alive()) said('warn', 'Nie udało się sprawdzić pliku', x.message); }
  };
  $('safe-ai').onclick = () => { const t = $('safe-text').value.trim(); if (!t) { $('safe-text').focus(); return; } $('dlg-safe').close(); askAi(t); };
  $('alertsDaily').onchange = e => { saveSettings({ alertsDaily: e.target.checked }); };
  async function daily() {
    if (!readsFeeds || !settings.alertsDaily || !navigator.onLine || Date.now() - store.get('alert-checked', 0) < 864e5) return;
    store.set('alert-checked', Date.now());
    try { const [n] = await load(), seen = store.get('alert-seen'); store.set('alert-seen', n.url); if (seen && seen !== n.url) warn(n); } catch (e) { console.warn(e); }
  }
  setTimeout(daily, 6000); setInterval(daily, 6e5);
  return { open(text) { if (typeof text === 'string') $('safe-text').value = text; $('file-box').hidden = !canScan; $('file-web').hidden = canScan; $('safe-ai').hidden = !aiReady(); if (!$('dlg-safe').open) $('dlg-safe').showModal(); $('dlg-safe').scrollTop = 0; news(); } };
}
