// Czekanie na AI: klepsydra na twarzy, zdanie co się dzieje i licznik sekund. Krótkich odpowiedzi nie zapowiadam, żeby nic nie mrugało.
const NOTE = { start: 'Czekam na odpowiedź.', slow: 'Jeszcze czekam. Trudniejsze pytania trwają dłużej.', long: 'To trwa wyjątkowo długo. Możesz poczekać albo przerwać mikrofonem.', busy: 'Serwery są zajęte, próbuję jeszcze raz.', other: 'Ten model nie odpowiada, pytam inny.' };
export const waitNote = (sec, event) => sec >= 45 ? NOTE.long : NOTE[event] ?? (sec >= 10 ? NOTE.slow : NOTE.start);
export function createWait({ text, status, face }) {
  let timer = 0, from = 0, event = '', label = '';
  const draw = () => {
    const sec = Math.floor((Date.now() - from) / 1000), say = waitNote(sec, event);
    if (text.textContent !== say) text.textContent = say; status.textContent = sec >= 3 ? `${label}, ${sec} s` : label;
  };
  const stop = () => { clearTimeout(timer); clearInterval(timer); timer = 0; if (!from) return; from = 0; text.textContent = ''; status.removeAttribute('aria-live'); face(false); document.body.classList.remove('waits'); };
  return {
    start(name) { stop(); label = name; event = ''; const at = Date.now(); timer = setTimeout(() => { from = at; status.setAttribute('aria-live', 'off'); face(true); document.body.classList.add('waits'); draw(); timer = setInterval(draw, 1000); }, 600); },
    note(e) { event = e; if (from) draw(); }, stop,
  };
}
