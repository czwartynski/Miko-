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
import { putFile } from './files.js';
import { canRecord, getAudio, openFilm, putAudio, recordFilm, startRecording } from './recorder.js';
import { allCats, allNotes, addNote, cleanCat, markAudio, setNoteCat, usedCats, setNoteClient, updateNote, removeNote, titleOf } from './notes-store.js';
const $ = id => document.getElementById(id);
const el = (tag, props) => Object.assign(document.createElement(tag), props);
const END = /[\s,.]*\b(koniec|zakończ|zapisz) (notatki|notatkę|dyktowania|dyktowanie)[\s.!]*$/iu;

export function createNotebook({ hearing, beforeDictation, beforeFilm = () => {}, makeOffer, aiReady, explain, openTranslator, record = true, both = false, persistent = false, noMic }) {
  let editing = null, job = null, forClient = null, on = false, base = '', quiet = 0, side = null, tape = null, clock = 0;
  const box = $('note-new'), info = t => { $('note-info').textContent = t; };
  const draft = () => store.set('draft', box.value);
  box.value = store.get('draft', '');
  box.oninput = draft;

  // ---- kategorie: wybór z listy albo własna nazwa
  let filter = ''; const NEW = '+';
  const fillCat = (id, value) => { $(id).replaceChildren(new Option('Bez kategorii', ''), ...allCats().map(c => new Option(c, c)), new Option('Nowa kategoria', NEW)); $(id).value = value ?? ''; $(`${id}-row`).hidden = true; $(`${id}-new`).value = ''; };
  const catOf = id => $(id).value === NEW ? cleanCat($(`${id}-new`).value) : $(id).value;
  const pickCat = (id, done) => { $(id).onchange = () => { const own = $(id).value === NEW; $(`${id}-row`).hidden = !own; if (own) $(`${id}-new`).focus(); else done?.(); }; $(`${id}-new`).onchange = () => done?.(); };
  const KINDS = [['*voice', 'Głosowe', n => n.audio && !n.video], ['*video', 'Wideo', n => n.video]], fits = n => !filter || (KINDS.find(k => k[0] === filter)?.[2](n) ?? n.cat === filter);
  function filters(all) {
    const rows = [...usedCats().map(c => [c, c, n => n.cat === c]), ...KINDS].map(([id, label, f]) => [id, label, all.filter(f).length]).filter(r => r[2]); if (filter && !rows.some(r => r[0] === filter)) filter = '';
    $('note-filter').hidden = !rows.length; $('note-filter').replaceChildren(...[['', 'Wszystkie', all.length], ...rows].map(([id, label, n]) => { const b = el('button', { type: 'button', textContent: `${label} ${n}`, onclick: () => { filter = id; if (!id.startsWith('*')) fillCat('note-cat', id); list(); $('note-filter').querySelector('[aria-pressed=true]')?.focus(); } }); b.setAttribute('aria-pressed', String(id === filter)); return b; }));
  }
  // ---- lista i edycja
  function list() {
    const all = allNotes().reverse(); filters(all); const notes = all.filter(fits);
    $('notes').replaceChildren(...(notes.length ? notes.map(n => {
      const b = el('button', { type: 'button' }), rest = n.text.trim().split('\n').slice(1).join(' ').trim();
      b.append(el('b', { textContent: titleOf(n) }), el('span', { textContent: [new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(n.at), n.kind === 'oferta' && n.offer && offerNote(n), n.cat, n.video ? 'wideo' : n.audio && 'z nagraniem', allClients().find(c => c.id === n.client)?.name, rest].filter(Boolean).join(', ') }));
      b.onclick = () => edit(n.id); return b;
    }) : [el('p', { textContent: 'Tu pojawią się Twoje notatki i oferty.' })]));
  }
  function edit(id) {
    const n = allNotes().find(x => x.id === id); if (!n) return;
    editing = id; $('note-text').value = n.text; $('note-copy').textContent = 'Kopiuj'; $('note-del').textContent = 'Usuń'; $('note-saved').textContent = '';
    $('note-share').hidden = !navigator.share; $('note-offer2').hidden = n.kind === 'oferta' || RAW.test(n.text.trim()); $('note-sum').hidden = n.kind !== 'notatka'; $('note-hear').hidden = !record || !n.audio; $('note-word').hidden = RAW.test(n.text.trim());
    fillCat('note-cat2', n.cat); $('note-file').hidden = !n.audio; $('note-file').textContent = n.video ? 'Zapisz film' : 'Zapisz nagranie';
    $('note-client').replaceChildren(new Option('Nieprzypisany', ''), ...allClients().map(c => new Option(c.name, c.id))); $('note-client').value = n.client ?? ''; $('note-client-row').hidden = !allClients().length;
    $('note-state-row').hidden = n.kind !== 'oferta'; $('note-state').value = n.offer?.state ?? '';
    const d = new Date(Date.now() + 864e5); $('note-when').value = `${localDate(d)}T09:00`;
    view(true);
    if (n.audio) getAudio(id).then(b => { if (editing !== id) return; if (!b) throw new Error('brak'); play($(n.video ? 'note-video' : 'note-audio'), b); }).catch(() => { $('note-saved').textContent = 'Nagrania do tej notatki nie ma w tym urządzeniu.'; });
  }
  function play(a, blob) { a.src = URL.createObjectURL(blob); a.hidden = false; a.onloadedmetadata = () => { if (a.duration !== Infinity) return; a.ontimeupdate = () => { a.ontimeupdate = null; a.currentTime = 0; }; a.currentTime = 1e7; }; } // świeże nagranie nie zna swojej długości, dopóki nie dojdę do końca
  function silence() { for (const a of [$('note-audio'), $('note-video')]) { a.pause(); a.onloadedmetadata = a.ontimeupdate = null; if (a.src) { URL.revokeObjectURL(a.src); a.removeAttribute('src'); a.load(); } a.hidden = true; } }
  function view(one) { silence(); job?.abort(); job = null; $('note-list-view').hidden = one; $('note-edit-view').hidden = !one; $('note-back').hidden = !one; $('dlg-notes').scrollTop = 0; if (!one) { editing = null; list(); } }
  function open(id, cat = '') {
    filter = cat; fillCat('note-cat', cat); info(''); $('offerFrom').value = settings.offerFrom; view(false); if (id) edit(id);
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
  pickCat('note-cat'); pickCat('note-cat2', () => guard(() => { const c = catOf('note-cat2'); if ($('note-cat2').value === NEW && !c) return; setNoteCat(editing, c); fillCat('note-cat2', c); said('Zapisane'); }));
  $('note-file').onclick = async () => {
    const n = allNotes().find(x => x.id === editing); if (!n) return; const blob = await getAudio(n.id).catch(() => null); if (!blob) return said('Nagrania do tej notatki nie ma w tym urządzeniu.');
    const t = blob.type.split(';')[0], d = new Date(n.at), name = `Miko-${n.video ? 'film' : 'nagranie'}-${localDate(d)}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.${/mp4/.test(t) ? n.video ? 'mp4' : 'm4a' : 'webm'}`;
    said('Przygotowuję plik.'); try { said(await putFile(new Blob([blob], { type: t }), name) === false ? '' : 'Plik zapisany.'); } catch (e) { console.warn(e); said(e.message); }
  };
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
  const tidyCat = note => { fillCat('note-cat', note.cat); if (!fits(note)) filter = ''; }; // świeża notatka zawsze jest widoczna
  function saveNew() {
    const text = box.value.replace(END, '').trim();
    if (!text) { info('Najpierw coś napisz, wklej albo podyktuj.'); return null; }
    let note = null;
    if (guard(() => { note = addNote(text, 'notatka', forClient, catOf('note-cat')); })) { box.value = ''; draft(); tidyCat(note); list(); info(note.cat ? `Zapisane w kategorii ${note.cat}.` : 'Zapisane w notatniku.'); }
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
  function paint() { $('note-mic').textContent = on ? 'Zakończ i zapisz' : 'Dyktuj'; $('note-mic').setAttribute('aria-pressed', on); $('note-offer').hidden = Boolean(tape); $('note-save').hidden = on || Boolean(tape); $('note-rec').hidden = on || !record || !canRecord(); $('note-mic').hidden = Boolean(tape); $('note-film').hidden = on || Boolean(tape) || !record || !canRecord(); $('note-rec').textContent = tape ? 'Zakończ nagranie' : 'Nagraj głos'; $('note-rec').setAttribute('aria-pressed', Boolean(tape)); }
  const ready = () => { if ($('dlg-notes').open) view(false); else open(); }; // wybrana kategoria zostaje
  function dictate() {
    beforeDictation(); ready();
    if (!hearing.available) { info(noMic); box.focus(); return; }
    on = true; quiet = 0; base = box.value.trim(); paint(); next();
    side = both && canRecord() ? startRecording().catch(() => null) : null; // dźwięk obok tekstu, gdy urządzenie to umie
  }
  function next() { info('Słucham. Powiedz „koniec notatki”, gdy skończysz.'); hearing.start({ long: true }); }
  const join = t => [base, t].filter(Boolean).join(' ');
  async function keep(note, blob, video = false) {
    try { await putAudio(note.id, blob); markAudio(note.id, video); navigator.storage?.persist?.().catch(() => {}); if (!editing) list(); }
    catch (e) { console.warn(e); info('Nie udało się zapisać nagrania.'); return false; }
    return true;
  }
  function stop() {
    if (film) { endFilm(); return; }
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
    if (!guard(() => { note = addNote(`Nagranie, ${length}`, 'notatka', forClient, catOf('note-cat')); tidyCat(note); })) return;
    if (await keep(note, blob)) info('Nagranie zapisane w notatniku.'); else guard(() => { removeNote(note.id); list(); });
  }
  // ---- notatka wideo: podgląd, nagranie do 5 minut, zapis tylko w tym urządzeniu. Zamknięcie okna w trakcie też zapisuje film.
  const LONGEST = 300; let film = null, facing = 'environment';
  const say = t => { $('film-info').textContent = t; };
  const camOff = f => { f.stream?.getTracks().forEach(t => t.stop()); if ($('film-view').srcObject === f.stream) $('film-view').srcObject = null; };
  async function look(f) {
    camOff(f); $('film-go').disabled = true; say('Włączam kamerę.');
    try { const s = await openFilm(facing); if (film !== f) return s.getTracks().forEach(t => t.stop()); f.stream = s; $('film-view').srcObject = s; $('film-view').classList.toggle('mirror', facing === 'user'); await $('film-view').play().catch(() => {}); $('film-go').disabled = false; say('Film zostaje tylko w tym urządzeniu. Najwyżej 5 minut.'); }
    catch (e) { console.warn(e); if (film === f) say(e.name === 'NotFoundError' ? 'Nie widzę kamery w tym urządzeniu.' : 'Nie mam dostępu do kamery i mikrofonu. Zezwól na nie w ustawieniach.'); }
  }
  function shoot() {
    if (film) return; stop(); beforeDictation(); beforeFilm(); ready(); if (!record || !canRecord()) { info('Tutaj nie nagram filmu.'); return; }
    const f = film = { stream: null, rec: null, clock: 0 }; $('film-go').textContent = 'Nagrywaj'; $('film-flip').hidden = false; $('dlg-film').showModal(); look(f);
  }
  function roll() {
    const f = film; if (!f?.stream) return; if (f.rec) return endFilm();
    try { f.rec = recordFilm(f.stream); } catch (e) { console.warn(e); say('To urządzenie nie umie nagrać filmu.'); return; }
    $('film-go').textContent = 'Zakończ i zapisz'; $('film-flip').hidden = true; const tick = () => { const s = f.rec.seconds(); say(`Nagrywam ${mmss(s)}`); if (s >= LONGEST && film === f) endFilm(); }; tick(); f.clock = setInterval(tick, 500); f.rec.ended.then(() => { if (film === f) endFilm(); });
  }
  async function endFilm() {
    const f = film; if (!f) return; film = null; clearInterval(f.clock); const length = f.rec ? mmss(f.rec.seconds()) : '', client = forClient, cat = catOf('note-cat'), wait = f.rec?.stop(); if (wait) info('Zapisuję film.'); const blob = await wait; camOff(f); if ($('dlg-film').open) $('dlg-film').close(); if (!f.rec) return;
    if (!blob.size) { info('Film jest pusty.'); return; }
    let note = null; if (!guard(() => { note = addNote(`Film, ${length}`, 'notatka', client, cat); tidyCat(note); })) return;
    if (await keep(note, blob, true)) info('Film zapisany w notatniku. Otwórz go, żeby dopisać tytuł.'); else { guard(() => { removeNote(note.id); list(); }); info('Nie udało się zapisać filmu. Sprawdź wolne miejsce w urządzeniu.'); }
  }
  $('note-film').onclick = shoot; $('film-go').onclick = roll; $('film-flip').onclick = () => { if (!film || film.rec) return; facing = facing === 'user' ? 'environment' : 'user'; look(film); }; $('dlg-film').addEventListener('close', () => { if (film) endFilm(); });
  $('note-rec').onclick = () => { if (tape) finishTape(); else tapeStart(); };
  $('note-mic').onclick = () => { if (on) stop(); else dictate(); };
  $('dlg-notes').addEventListener('close', () => { stop(); silence(); job?.abort(); job = null; forClient = null; });
  paint();

  return {
    open, dictate, stop, film: shoot, tape() { ready(); if (!record || !canRecord()) return info('Tutaj nie nagram głosu.'); if (!tape) { stop(); tapeStart(); } }, get filming() { return Boolean(film || tape); }, openFor(client) { open(); forClient = client; info(`Notatka dla klienta: ${allClients().find(c => c.id === client)?.name ?? ''}.`); }, refresh() { if (!editing) list(); },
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
