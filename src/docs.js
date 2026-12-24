// Dokumenty z szablonów. Wynik to plik Word do dalszej edycji. AI jest potrzebne tylko do przycisku „Wypełnij z tekstu”.
import { settings, store } from './settings.js';
import { askJson, wrap } from './brain.js';
import { allClients } from './clients.js';
import { addNote } from './notes-store.js';
import { getAudio, putAudio, deleteAudio } from './recorder.js';
import { DOCX, docxFields, fieldsOf, fillDocx, fillText, textToDocx } from './docx.js';
import { putFile } from './files.js';
import { el } from './review.js';
import { norm } from './skills/util.js';
const $ = id => document.getElementById(id);
export const BUILTIN = [
  { id: 'b-oferta', name: 'Oferta', body: '# Oferta: {{temat}}\nData: {{data}}\n\n## Dla\n{{klient}}\n{{telefon klienta}}\n{{e-mail klienta}}\n\n## Zakres\n{{zakres prac}}\n\n## Cena\n| Pozycja | Cena |\n| {{pozycja}} | {{cena}} |\n\n## Termin i warunki\nTermin realizacji: {{termin}}\nOferta ważna do: {{ważna do}}\n\n## Kontakt\n{{moje dane}}' },
  { id: 'b-protokol', name: 'Protokół odbioru', body: '# Protokół odbioru prac\nData: {{data}}\nMiejsce: {{miejsce}}\n\n**Zamawiający:** {{klient}}\n**Wykonawca:** {{moje dane}}\n\n## Wykonane prace\n{{wykonane prace}}\n\n## Uwagi i usterki\n{{uwagi}}\n\nTermin usunięcia usterek: {{termin poprawek}}\n\n| Podpis zamawiającego | Podpis wykonawcy |\n|   |   |' },
  { id: 'b-pismo', name: 'Pismo', body: '{{miejscowość}}, {{data}}\n\n{{moje dane}}\n\n**{{adresat}}**\n\n# {{tytuł pisma}}\n\n{{treść}}\n\nZ poważaniem\n{{podpis}}' },
  { id: 'b-spotkanie', name: 'Notatka ze spotkania', body: '# Notatka ze spotkania: {{temat}}\nData: {{data}}\nUczestnicy: {{uczestnicy}}\n\n## Ustalenia\n{{ustalenia}}\n\n## Do zrobienia\n{{zadania}}\n\nNastępny termin: {{następny termin}}' },
];
export const templates = () => [...BUILTIN, ...store.get('templates', [])];
const save = list => { if (!store.set('templates', list)) throw new Error('Pamięć urządzenia jest pełna.'); };
export const fileName = s => `${s.normalize('NFC').replace(/[^\p{L}\d ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).trim() || 'Dokument'}.docx`;
export function autoFill(fields, client, from = settings.offerFrom, now = new Date()) {
  const out = {};
  for (const f of fields) { const k = norm(f);
    if (k === 'data' || k === 'dzis') out[f] = new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long', year: 'numeric' }).format(now);
    else if (/^(moje dane|wykonawca|sprzedawca)$/.test(k)) out[f] = from; else if (k === 'miejscowosc') out[f] = settings.city;
    else if (client && /^(klient|adresat|zamawiajacy|nabywca|nazwa klienta)$/.test(k)) out[f] = client.name;
    else if (client && /^telefon( klienta)?$/.test(k)) out[f] = client.phone; else if (client && /^(e-?mail|adres e-?mail)( klienta)?$/.test(k)) out[f] = client.email; else if (client && /^(adres|dane)( klienta)?$/.test(k)) out[f] = client.info; }
  return out;
}
export async function noteToWord(text, action) { // z notatki: pierwsza linia jest tytułem
  const [title, ...rest] = text.trim().split('\n'); return putFile(new Blob([textToDocx(`# ${title.replace(/^#+ /, '')}\n${rest.map(l => /^[^-|#].{1,40}:$/.test(l.trim()) ? `## ${l.trim().slice(0, -1)}` : l).join('\n')}`)], { type: DOCX }), fileName(title), action);
}
export function createDocs({ aiReady, explain, native }) {
  let tpl = null, word = null, fields = [], editing = null, job = null, sure = '';
  const info = t => { $('doc-info').textContent = t; };
  const view = v => { for (const k of ['list', 'fill', 'edit']) $(`doc-${k}`).hidden = k !== v; $('doc-back').hidden = v === 'list'; $('dlg-docs').scrollTop = 0; info(''); if (v !== 'fill') { job?.abort(); job = null; } };
  function list() {
    view('list');
    $('doc-templates').replaceChildren(...templates().map(t => {
      const b = el('button', { type: 'button', className: 'rem' }, t.name, el('small', { textContent: t.word ? 'Twój plik Word' : t.id.startsWith('b-') ? 'wbudowany' : 'Twój szablon' })); b.onclick = () => choose(t).catch(e => { console.warn(e); info(e.message); });
      return el('div', { className: 'item' }, b);
    }));
  }
  async function choose(t, client = '') {
    tpl = t; word = null; if (t.word) { const b = await getAudio(`szablon-${t.id}`); if (!b) throw new Error('Tego pliku nie ma w tym urządzeniu. Dodaj szablon Word jeszcze raz.'); word = new Uint8Array(await b.arrayBuffer()); }
    fields = word ? docxFields(word) : fieldsOf(t.body); view('fill'); $('doc-name').textContent = t.name;
    $('doc-client').replaceChildren(new Option('Bez klienta', ''), ...allClients().map(c => new Option(c.name, c.id))); $('doc-client').value = client; $('doc-client-row').hidden = !allClients().length; $('doc-source').value = '';
    $('doc-fields').replaceChildren(...fields.map(f => { const a = el('textarea', { rows: /tresc|zakres|prace|uwagi|ustalenia|zadania|dane/.test(norm(f)) ? 4 : 1 }); a.dataset.field = f; return el('label', {}, f[0].toUpperCase() + f.slice(1), a); }));
    auto(); $('doc-modify').textContent = t.word ? 'Usuń szablon' : t.id.startsWith('b-') ? 'Zrób własną wersję' : 'Edytuj szablon'; sure = ''; if (!fields.length) info('Ten szablon nie ma pól {{nazwa}}, więc powstanie jego kopia.');
  }
  const area = f => [...$('doc-fields').querySelectorAll('textarea')].find(a => a.dataset.field === f);
  const put = v => { for (const [f, x] of Object.entries(v)) if (x && area(f)) area(f).value = x; };
  const auto = () => put(autoFill(fields, allClients().find(c => c.id === $('doc-client').value)));
  $('doc-client').onchange = auto;
  $('doc-ai').onclick = async () => {
    const text = $('doc-source').value.trim(); if (!text) { info('Wklej rozmowę, notatkę albo ustalenia.'); return; } if (!aiReady()) { info('Do tego potrzebuję modułu AI. Pola możesz wypełnić ręcznie.'); return; }
    job?.abort(); const ctl = job = new AbortController(); info('Wypełniam pola.');
    try { const d = await askJson({ system: `Wypełniasz pola dokumentu na podstawie materiału, po polsku, językiem gotowym do wysłania klientowi. Klucze JSON to dokładnie: ${JSON.stringify(fields)}. Wartości to tekst; w dłuższych polach wiersze mogą zaczynać się od „- ”.`, text: wrap(text), effort: 'medium' }, ctl.signal); if (job !== ctl) return;
      put(Object.fromEntries(fields.map(f => [f, d[f] == null ? '' : Array.isArray(d[f]) ? d[f].map(x => `- ${x}`).join('\n') : String(d[f])]))); info('Wypełnione. Sprawdź kwoty, daty i nazwy.'); }
    catch (e) { if (job !== ctl) return; console.warn(e); info(explain(e)); }
  };
  async function make(action) {
    const values = Object.fromEntries(fields.map(f => [f, area(f).value])), empty = fields.filter(f => !values[f].trim());
    const bytes = word ? fillDocx(word, values) : textToDocx(fillText(tpl.body, values)), who = values.klient || values.temat || '';
    try { const ok = await putFile(new Blob([bytes], { type: DOCX }), fileName([tpl.name, who].filter(Boolean).join(' ')), action); if (ok === false) return info('Nie zapisano pliku.');
      info(`Dokument gotowy, możesz go edytować w Wordzie lub Dokumentach Google.${empty.length ? ` Puste pola zostały w nim jako {{nazwa}}: ${empty.join(', ')}.` : ''}`); }
    catch (e) { console.warn(e); info(e.message); }
  }
  $('doc-share').hidden = $('doc-open').hidden = !native; $('doc-make').onclick = () => make('save'); $('doc-open').onclick = () => make('open'); $('doc-share').onclick = () => make('share');
  $('doc-note').onclick = () => { if (word) return info('Szablon Worda zapisz jako plik.'); try { const v = Object.fromEntries(fields.map(f => [f, area(f).value])); addNote(fillText(tpl.body, v).replace(/^# /, '').replace(/^## (.+)$/gm, '$1:').replace(/\*\*/g, ''), 'notatka', $('doc-client').value); info('Zapisane w notatniku.'); } catch (e) { info(e.message); } };
  $('doc-modify').onclick = () => {
    if (tpl.word) { if (sure !== tpl.id) { sure = tpl.id; $('doc-modify').textContent = 'Na pewno usunąć?'; return; } save(store.get('templates', []).filter(t => t.id !== tpl.id)); deleteAudio(`szablon-${tpl.id}`).catch(console.warn); list(); return; }
    edit(tpl.id.startsWith('b-') ? { name: `${tpl.name}, moja wersja`, body: tpl.body } : tpl);
  };
  function edit(t) { editing = t; view('edit'); $('doc-title').value = t.name; $('doc-body').value = t.body; $('doc-del').hidden = !t.id; $('doc-del').textContent = 'Usuń szablon'; }
  $('doc-new').onclick = () => edit({ name: '', body: '# {{temat}}\nData: {{data}}\n\n{{treść}}\n\n{{moje dane}}' });
  $('doc-store').onclick = () => { const name = $('doc-title').value.trim(), body = $('doc-body').value; if (!name || !body.trim()) return info('Wpisz nazwę i treść szablonu.'); const t = { id: editing.id ?? `${Date.now()}`, name, body }; try { save([...store.get('templates', []).filter(x => x.id !== t.id), t]); choose(t); } catch (e) { info(e.message); } };
  $('doc-del').onclick = () => { if ($('doc-del').textContent === 'Usuń szablon') { $('doc-del').textContent = 'Na pewno usunąć?'; return; } save(store.get('templates', []).filter(x => x.id !== editing.id)); list(); };
  $('doc-word').onclick = () => $('doc-pick').click();
  $('doc-pick').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { if (f.size > 15e6) throw new Error('Ten plik jest za duży.'); docxFields(new Uint8Array(await f.arrayBuffer())); const t = { id: `${Date.now()}`, name: f.name.replace(/\.docx$/i, ''), word: true }; await putAudio(`szablon-${t.id}`, f); save([...store.get('templates', []), t]); await choose(t); } catch (x) { console.warn(x); info(x.message); } };
  $('doc-back').onclick = () => { if (!$('doc-edit').hidden && editing?.id) choose(editing); else list(); };
  return { async open({ template, client } = {}) { list(); if (!$('dlg-docs').open) $('dlg-docs').showModal(); const t = template && templates().find(x => norm(x.name).startsWith(norm(template))); if (t) await choose(t, client).catch(e => info(e.message)); } };
}
