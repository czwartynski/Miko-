// Okno notatnika: pisanie, dyktowanie, zamiana na ofertę, lista i edycja zapisanych tekstów.
import { markOffer, offerNote } from './offers.js';
import { addReminder } from './reminders.js';
import { when } from './skills/reminder.js';
import { localDate } from './skills/util.js';
import { settings, saveSettings, store } from './settings.js';
import { RAW, hearBlob } from './hear.js';
import { allClients } from './clients.js';
import { noteToWord } from './docs.js';
import { summarize } from './summary.js';
import { isNative } from './native.js';
import { canRecord, getAudio, putAudio, startRecording } from './recorder.js';
import { allNotes, addNote, markAudio, setNoteClient, updateNote, removeNote, titleOf } from './notes-store.js';
const $ = id => document.getElementById(id);
const el = (tag, props) => Object.assign(document.createElement(tag), props);
const END = /[\s,.]*\b(koniec|zakończ|zapisz) (notatki|notatkę|dyktowania|dyktowanie)[\s.!]*$/iu;

export function createNotebook({ hearing, beforeDictation, makeOffer, aiReady, explain, openTranslator, record = true, both = false, persistent = false, noMic }) {
  let editing = null, job = null, forClient = null, on = false, base = '', quiet = 0, side = null, tape = null, clock = 0;
  const box = $('note-new'), info = t => { $('note-info').textContent = t; };
  const draft = () => store.set('draft', box.value);
  box.value = store.get('draft', '');
  box.oninput = draft;

  // ---- lista i edycja
  function list() {
    const notes = allNotes().reverse();
    $('notes').replaceChildren(...(notes.length ? notes.map(n => {
      const b = el('button', { type: 'button' }), rest = n.text.trim().split('\n').slice(1).join(' ').trim();
      b.append(el('b', { textContent: titleOf(n) }), el('span', { textContent: [new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(n.at), n.kind === 'oferta' && n.offer && offerNote(n), n.audio && 'z nagraniem', allClients().find(c => c.id === n.client)?.name, rest].filter(Boolean).join(', ') }));
      b.onclick = () => edit(n.id); return b;
    }) : [el('p', { textContent: 'Tu pojawią się Twoje notatki i oferty.' })]));
  }
  function edit(id) {
    const n = allNotes().find(x => x.id === id); if (!n) return;
    editing = id; $('note-text').value = n.text; $('note-copy').textContent = 'Kopiuj'; $('note-del').textContent = 'Usuń'; $('note-saved').textContent = '';
    $('note-share').hidden = !navigator.share; $('note-offer2').hidden = n.kind === 'oferta' || RAW.test(n.text.trim()); $('note-sum').hidden = n.kind !== 'notatka'; $('note-hear').hidden = !record || !n.audio; $('note-word').hidden = RAW.test(n.text.trim());
    $('note-client').replaceChildren(new Option('Nieprzypisany', ''), ...allClients().map(c => new Option(c.name, c.id))); $('note-client').value = n.client ?? ''; $('note-client-row').hidden = !allClients().length;
    $('note-state-row').hidden = n.kind !== 'oferta'; $('note-state').value = n.offer?.state ?? '';
    const d = new Date(Date.now() + 864e5); $('note-when').value = `${localDate(d)}T09:00`;
    view(true);
    if (n.audio) getAudio(id).then(b => { if (editing !== id) return; if (!b) throw new Error('brak'); $('note-audio').src = URL.createObjectURL(b); $('note-audio').hidden = false; }).catch(() => { $('note-saved').textContent = 'Nagrania do tej notatki nie ma w tym urządzeniu.'; });
  }
  function silence() { const a = $('note-audio'); a.pause(); if (a.src) URL.revokeObjectURL(a.src); a.removeAttribute('src'); a.hidden = true; }
  function view(one) { silence(); job?.abort(); job = null; $('note-list-view').hidden = one; $('note-edit-view').hidden = !one; $('note-back').hidden = !one; $('dlg-notes').scrollTop = 0; if (!one) { editing = null; list(); } }
  function open(id) {
    info(''); $('offerFrom').value = settings.offerFrom; view(false); if (id) edit(id);
    if (!$('dlg-notes').open) $('dlg-notes').showModal();
  }
  const guard = f => { try { f(); return true; } catch (e) { info(e.message); $('note-saved').textContent = e.message; return false; } };
  $('note-back').onclick = () => view(false);
  $('note-state').onchange = e => { const state = e.target.value; markOffer(editing, state).then(() => { $('note-saved').textContent = state === 'sent' ? 'Za cztery dni przypomnę, żeby zapytać o decyzję.' : 'Zapisane'; }, x => { $('note-saved').textContent = x.message; }); };
  $('note-text').oninput = () => guard(() => { updateNote(editing, $('note-text').value); $('note-saved').textContent = 'Zapisane'; });
  $('note-copy').onclick = () => navigator.clipboard.writeText($('note-text').value).then(() => { $('note-copy').textContent = 'Skopiowane'; }, () => { $('note-text').select(); $('note-saved').textContent = 'Zaznaczyłem tekst, skopiuj go z menu telefonu.'; });
  $('note-remind').onclick = async () => {
    const at = new Date($('note-when').value).getTime(), n = allNotes().find(x => x.id === editing);
    if (!(at > Date.now())) { $('note-saved').textContent = 'Wybierz datę i godzinę w przyszłości.'; return; }
    try { await addReminder({ at, text: titleOf(n), noteId: n.id }); $('note-saved').textContent = `Przypomnę ${when(at)}.${persistent ? '' : ' Zadziała tylko, gdy Miko będzie otwarty.'}`; }
    catch (e) { console.warn(e); $('note-saved').textContent = e.message; }
  };
  $('note-share').onclick = () => navigator.share({ text: $('note-text').value }).catch(() => {});
  $('note-del').onclick = () => { if ($('note-del').textContent === 'Usuń') { $('note-del').textContent = 'Na pewno usunąć?'; return; } if (guard(() => removeNote(editing))) view(false); };
  $('note-tr').onclick = async () => {
    const n = allNotes().find(x => x.id === editing); if (!n) return;
    if (!n.audio || !RAW.test(n.text.trim())) { $('dlg-notes').close(); openTranslator({ text: n.text }); return; }
    const blob = await getAudio(n.id).catch(() => null); if (!blob) { $('note-saved').textContent = 'Nie znalazłem nagrania do tej notatki.'; return; }
    $('dlg-notes').close(); openTranslator({ blob, name: n.text.trim() });
  };
  const said = t => { $('note-saved').textContent = t; };
  $('note-client').onchange = () => guard(() => { setNoteClient(editing, $('note-client').value); said('Zapisane'); });
  $('note-word').onclick = () => noteToWord($('note-text').value, isNative ? 'share' : 'save').then(() => said('Plik Word gotowy do edycji.'), e => { console.warn(e); said(e.message); });
  // Zapis rozmowy: tekst trafia pod nagranie, samo nagranie zostaje.
  async function hear(id, ctl) {
    const blob = await getAudio(id); if (!blob) throw new Error('Nagrania do tej notatki nie ma w tym urządzeniu.');
    const text = await hearBlob(blob, { signal: ctl.signal, info: said }), n = allNotes().find(x => x.id === id); if (!n || job !== ctl) return null;
    const next = `${n.text.trim()}\n\n${text}`; updateNote(id, next); if (editing === id) { $('note-text').value = next; $('note-offer2').hidden = $('note-word').hidden = false; } return next;
  }
  async function work(f) {
    if (job) { job.abort(); job = null; said('Przerwane.'); return; }
    if (!aiReady() && f !== only) return said('Do podsumowania potrzebuję modułu AI. Włączysz go w ustawieniach.');
    const ctl = job = new AbortController(), id = editing;
    try { await f(id, ctl); } catch (e) { if (job !== ctl) return; console.warn(e); said(explain(e)); } if (job === ctl) job = null;
  }
  const only = async (id, ctl) => { if (await hear(id, ctl)) said('Zapisałem rozmowę jako tekst.'); };
  $('note-hear').onclick = () => work(only);
  $('note-sum').onclick = () => work(async (id, ctl) => {
    const n = allNotes().find(x => x.id === id), text = RAW.test(n.text.trim()) ? await hear(id, ctl) : n.text; if (!text) return;
    said('Podsumowuję rozmowę.'); await summarize(text, { signal: ctl.signal, client: n.client, noteId: id, done(made, say) { edit(made.id); said(say); } }); if (job === ctl) said('');
  });
  $('note-offer2').onclick = () => offer($('note-text').value);
  $('offerFrom').onchange = e => saveSettings({ offerFrom: e.target.value.trim() });

  // ---- nowy tekst
  function saveNew() {
    const text = box.value.replace(END, '').trim();
    if (!text) { info('Najpierw coś napisz, wklej albo podyktuj.'); return null; }
    let note = null;
    if (guard(() => { note = addNote(text, 'notatka', forClient); })) { box.value = ''; draft(); list(); info('Zapisane w notatniku.'); }
    return note;
  }
  function offer(text) {
    if (!text.trim()) { info('Najpierw wklej, napisz albo podyktuj, o czym ma być oferta.'); return; }
    if (!aiReady()) { const m = 'Do ofert potrzebuję modułu AI. Włącz go w ustawieniach, tekst zostaje w notatniku.'; info(m); $('note-saved').textContent = m; return; }
    $('dlg-notes').close(); makeOffer(text.trim());
  }
  $('note-save').onclick = () => { if (on) stop(); else saveNew(); };
  $('note-offer').onclick = () => { const text = box.value; if (on) stop(); offer(text); };

  // ---- dyktowanie: słucha dalej po każdej pauzie, kończy je przycisk, "koniec notatki" albo dłuższa cisza
  function paint() { $('note-mic').textContent = on ? 'Zakończ i zapisz' : 'Dyktuj'; $('note-mic').setAttribute('aria-pressed', on); $('note-offer').hidden = Boolean(tape); $('note-save').hidden = on || Boolean(tape); $('note-rec').hidden = on || !record || !canRecord(); $('note-mic').hidden = Boolean(tape); $('note-rec').textContent = tape ? 'Zakończ nagranie' : 'Nagraj'; $('note-rec').setAttribute('aria-pressed', Boolean(tape)); }
  function dictate() {
    beforeDictation(); open();
    if (!hearing.available) { info(noMic); box.focus(); return; }
    on = true; quiet = 0; base = box.value.trim(); paint(); next();
    side = both && canRecord() ? startRecording().catch(() => null) : null; // dźwięk obok tekstu, gdy urządzenie to umie
  }
  function next() { info('Słucham. Powiedz „koniec notatki”, gdy skończysz.'); hearing.start({ long: true }); }
  const join = t => [base, t].filter(Boolean).join(' ');
  async function keep(note, blob) {
    try { await putAudio(note.id, blob); markAudio(note.id); navigator.storage?.persist?.().catch(() => {}); if (!editing) list(); }
    catch (e) { console.warn(e); info('Nie udało się zapisać nagrania.'); return false; }
    return true;
  }
  function stop() {
    if (tape) { finishTape(); return; }
    if (!on) return;
    on = false; hearing.abort(); paint(); info('');
    const note = box.value.trim() ? saveNew() : null, s = side; side = null;
    s?.then(async r => { const blob = await r?.stop(); if (note && blob?.size) keep(note, blob); });
  }

  // ---- samo nagranie, bez zamiany na tekst
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  async function tapeStart() {
    beforeDictation();
    try { tape = await startRecording(); } catch (e) { console.warn(e); info('Nie mam dostępu do mikrofonu. Zezwól na niego w ustawieniach.'); return; }
    if (!$('dlg-notes').open) { tape.stop(); tape = null; return; }
    paint(); const tick = () => info(`Nagrywam ${mmss(tape.seconds())}`); tick(); clock = setInterval(tick, 1000);
  }
  async function finishTape() {
    const t = tape, length = mmss(t.seconds()); tape = null; clearInterval(clock); paint(); info('Zapisuję nagranie.');
    const blob = await t.stop(); if (!blob.size) { info('Nagranie jest puste.'); return; }
    let note = null;
    if (!guard(() => { note = addNote(`Nagranie, ${length}`, 'notatka', forClient); })) return;
    if (await keep(note, blob)) info('Nagranie zapisane w notatniku.'); else guard(() => { removeNote(note.id); list(); });
  }
  $('note-rec').onclick = () => { if (tape) finishTape(); else tapeStart(); };
  $('note-mic').onclick = () => { if (on) stop(); else dictate(); };
  $('dlg-notes').addEventListener('close', () => { stop(); silence(); job?.abort(); job = null; forClient = null; });
  paint();

  return {
    open, dictate, stop, openFor(client) { open(); forClient = client; info(`Notatka dla klienta: ${allClients().find(c => c.id === client)?.name ?? ''}.`); }, refresh() { if (!editing) list(); },
    get dictating() { return on; },
    // wołane przez słuch zamiast zwykłej rozmowy
    partial(t) { if (/^Zapisuję słowa/.test(t)) return info('Zapisuję słowa.'); box.value = join(t); box.scrollTop = 1e6; },
    done(t) {
      base = join(t && t[0].toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.')); box.value = base; draft(); box.scrollTop = 1e6;
      quiet = t ? 0 : quiet + 1;
      if (END.test(base) || quiet >= 2) stop(); else setTimeout(() => { if (on) next(); }, 250);
    },
    failed(message) { stop(); info(message); },
  };
}
