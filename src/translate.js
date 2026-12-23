// Tłumacz: tekst wpisany, podyktowany albo z nagrania. Pyta AI dopiero po dotknięciu „Przetłumacz”.
import { settings, saveSettings } from './settings.js';
import { LANGS } from './languages.js';
import { toWavs } from './recorder.js';
import { transcribe } from './gemini.js';
import { addNote } from './notes-store.js';
const $ = id => document.getElementById(id);
const LIMIT = 20000;

export function createTranslator({ aiReady, translate, hearing, speaker, before, explain, noMic, recordings }) {
  let on = false, tape = null, job = null, base = '';
  const info = t => { $('tr-info').textContent = t; };
  $('tr-lang').replaceChildren(...LANGS.map(l => new Option(l.name, l.code)));
  $('tr-lang').onchange = e => saveSettings({ trTo: e.target.value });
  const label = () => LANGS.find(l => l.code === $('tr-lang').value) ?? LANGS[1];
  function paint() {
    $('tr-mic').textContent = on ? 'Zakończ' : 'Dyktuj'; $('tr-mic').setAttribute('aria-pressed', on);
    $('tr-go').textContent = job ? 'Przerwij' : 'Przetłumacz'; $('tr-file').hidden = !recordings;
    $('tr-tape').textContent = tape ? `${tape.name}. Zamienię je na tekst i przetłumaczę.` : '';
  }
  function result(text) { $('tr-out').value = text; $('tr-result').hidden = !text; $('tr-copy').textContent = 'Kopiuj'; $('tr-save').textContent = 'Zapisz w notatniku'; }
  function stopMic() { if (!on) return; on = false; hearing.abort(); paint(); }
  function stop() { stopMic(); job?.abort(); job = null; paint(); }
  function open({ text = '', lang, blob, name } = {}) {
    before(); stop();
    if (text || blob) $('tr-text').value = text;
    if (text || blob || !$('tr-text').value) { result(''); tape = blob ? { blob, name } : null; }
    $('tr-lang').value = LANGS.some(l => l.code === lang) ? lang : settings.trTo; if (!$('tr-lang').value) $('tr-lang').value = 'en-GB';
    info(aiReady() ? '' : 'Do tłumaczenia potrzebuję modułu AI. Włączysz go w ustawieniach.'); paint();
    if (!$('dlg-tr').open) $('dlg-tr').showModal(); $('dlg-tr').scrollTop = 0;
  }
  async function hear(signal) {
    if (!recordings) throw new Error('Nagrania przetłumaczę w aplikacji na telefon lub komputer.');
    if (!settings.geminiKey) throw new Error('Do nagrań potrzebuję klucza Gemini. Wpiszesz go w ustawieniach.');
    info('Zamieniam nagranie na tekst.'); let parts;
    try { parts = await toWavs(tape.blob); } catch (e) { console.warn(e); throw new Error('Nie umiem odczytać tego nagrania.'); }
    const out = [];
    for (const [i, wav] of parts.entries()) {
      if (parts.length > 1) info(`Zamieniam nagranie na tekst, część ${i + 1} z ${parts.length}.`);
      out.push(await transcribe({ key: settings.geminiKey, model: settings.geminiModel, wav, signal, anyLanguage: true }));
    }
    const text = out.filter(Boolean).join(' ').trim(); if (!text) throw new Error('W tym nagraniu nie słyszę mowy.');
    return text;
  }
  $('tr-go').onclick = async () => {
    if (job) { stop(); info('Przerwane.'); return; }
    stopMic(); speaker.stop();
    if (!tape && !$('tr-text').value.trim()) { info('Wpisz, wklej albo podyktuj tekst.'); $('tr-text').focus(); return; }
    if (!aiReady()) { info('Do tłumaczenia potrzebuję modułu AI. Włączysz go w ustawieniach.'); return; }
    const ctl = job = new AbortController(); result(''); paint();
    try {
      if (tape) { const heard = await hear(ctl.signal); if (job !== ctl) return; $('tr-text').value = heard; tape = null; paint(); }
      const text = $('tr-text').value.trim();
      if (text.length > LIMIT) throw new Error(`Ten tekst jest za długi. Podziel go na części do ${LIMIT} znaków.`);
      info('Tłumaczę.');
      const out = await translate(text, label().to, ctl.signal); if (job !== ctl) return;
      result(out); $('tr-result').dataset.lang = $('tr-lang').value; info(''); $('tr-result').scrollIntoView({ block: 'nearest' });
    } catch (e) { if (job !== ctl) return; console.warn(e); info(explain(e)); }
    if (job === ctl) { job = null; paint(); }
  };
  $('tr-text').oninput = () => { if (tape) { tape = null; paint(); } };
  $('tr-mic').onclick = () => {
    if (on) { hearing.stop(); return; }
    before(); if (!hearing.available) { info(noMic); $('tr-text').focus(); return; }
    tape = null; on = true; base = $('tr-text').value.trim(); paint(); info('Słucham.'); hearing.start({ long: true });
  };
  $('tr-file').onclick = () => $('tr-pick').click();
  $('tr-pick').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 60e6) { info('To nagranie jest za duże.'); return; } open({ blob: f, name: 'Wybrane nagranie' }); };
  $('tr-say').onclick = async () => { before(); const l = LANGS.find(x => x.code === $('tr-result').dataset.lang) ?? label(); info(''); if (!await speaker.say($('tr-out').value, l.code)) info(`To urządzenie nie ma głosu dla tego języka: ${l.name.toLowerCase()}.`); };
  $('tr-copy').onclick = () => navigator.clipboard.writeText($('tr-out').value).then(() => { $('tr-copy').textContent = 'Skopiowane'; }, () => { $('tr-out').select(); info('Zaznaczyłem tekst, skopiuj go z menu.'); });
  $('tr-save').onclick = () => { try { addNote(`${$('tr-out').value.trim()}\n\nOryginał:\n${$('tr-text').value.trim()}`); $('tr-save').textContent = 'Zapisane'; } catch (e) { info(e.message); } };
  $('dlg-tr').addEventListener('close', () => { stop(); speaker.stop(); before(); });
  const join = t => [base, t].filter(Boolean).join(' ');
  return {
    open, stop: stopMic, get dictating() { return on; },
    partial(t) { if (/^Zapisuję słowa/.test(t)) info('Zapisuję słowa.'); else $('tr-text').value = join(t); },
    done(t) { on = false; $('tr-text').value = join(t); paint(); info(t ? '' : 'Nic nie usłyszałem.'); },
    failed(m) { on = false; paint(); info(m); },
  };
}
