// Czekanie na AI: klepsydra na twarzy, zdanie co się dzieje i licznik sekund. Krótkich odpowiedzi nie zapowiadam, żeby nic nie mrugało.
// Zdarzenia z API: got (przyjęte), think (myśli), web (szuka w sieci), look (używa funkcji Mika), read (ma wyniki), busy, other. Bez zdarzeń opis zależy od czasu.
const NOTE = { got: 'Zapytanie przyjęte. Szukam odpowiedzi.', think: 'Zastanawiam się nad odpowiedzią.', read: 'Mam dane. Układam odpowiedź.', web: 'Szukam w internecie.', look: 'Sprawdzam dane potrzebne do odpowiedzi.', busy: 'Serwery są zajęte, próbuję jeszcze raz.', other: 'Ten model nie odpowiada, pytam inny.' };
export function waitNote(sec, event, who = 'AI') {
  const next = /^next:(.+):(.+)$/.exec(event ?? ''); if (next) return sec < 15 ? `${next[1]} teraz nie odpowiada, więc pytam ${next[2]}.` : `Czekam na odpowiedź od ${next[2]}.`;
  if (sec >= 45) return 'To trwa wyjątkowo długo. Możesz poczekać albo anulować.'; if (NOTE[event] && !(sec >= 20 && /^(got|think)$/.test(event))) return NOTE[event];
  return sec < 2 ? `Łączę się z ${who} i wysyłam zapytanie.` : sec < 5 ? 'Zapytanie wysłane. Czekam na odpowiedź.' : sec < 15 ? 'Szukam odpowiedzi.' : 'Nadal szukam odpowiedzi. Trudniejsze pytania trwają dłużej.';
}
// Na twarzy najpierw klepsydra, a gdy trwa szukanie, lupa.
export const waitFace = (sec, event) => /^(got|think|web|look|read)$/.test(event) || (!event && sec >= 5) ? 'lupa' : 'klepsydra';
export const STOP_AFTER = 10, LIMIT = 90; // sekundy: kiedy pokazać duży przycisk „Anuluj” i kiedy uznać, że odpowiedź już nie przyjdzie
export function createWait({ text, status, face, button }) {
  let timer = 0, give = null, from = 0, event = '', label = '', who = '', shown = '', held = null;
  const look = f => { if (f === shown) return; shown = f; face(f); if (f) document.body.dataset.waits = f; else delete document.body.dataset.waits; };
  const draw = () => {
    if (!from) return;
    if (held !== null) { text.textContent = 'Wstrzymane. Naciśnij wznów, a wrócę do pracy.'; if (button) button.hidden = true; return; }
    const sec = Math.floor((Date.now() - from) / 1000), say = waitNote(sec, event, who); look(waitFace(sec, event));
    if (text.textContent !== say) text.textContent = say; status.textContent = sec >= 3 ? `${label}, ${sec} s` : label; if (button) button.hidden = sec < STOP_AFTER;
    if (sec >= LIMIT) { const f = give; stop(); f?.(); }
  };
  const stop = () => { clearTimeout(timer); clearInterval(timer); timer = 0; held = null; if (!from) return; from = 0; text.textContent = ''; status.removeAttribute('aria-live'); if (button) button.hidden = true; look(''); document.body.classList.remove('waits'); };
  return {
    start(name, limit, ai) { stop(); label = name; who = ai; give = limit; event = ''; const at = Date.now(); timer = setTimeout(() => { from = at; status.setAttribute('aria-live', 'off'); document.body.classList.add('waits'); draw(); timer = setInterval(draw, 1000); }, 600); },
    hold(on) { if (on && held === null) held = from ? Date.now() - from : 0; else if (!on && held !== null) { if (from) from = Date.now() - held; held = null; } draw(); }, // wstrzymany czas nie liczy się do limitu
    note(e) { event = e; if (from && /^next:/.test(e)) from = Date.now(); if (from) draw(); }, stop,
  };
}
