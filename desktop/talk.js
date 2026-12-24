// Rozmowa w widżecie: słucha i odpowiada główne okno w tle, tu widać tylko stan i odpowiedź.
const T = (() => {
  const mk = (t, p, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
  document.head.append(mk('style', { textContent: `
#talk { padding-top: 10px; } #talk[hidden] { display: none; } #talk p { overflow-wrap: anywhere; } #t-you { color: var(--soft); font-size: 13px; } #t-reply { max-height: 210px; margin-top: 2px; overflow-y: auto; font-size: 15px; line-height: 1.45; white-space: pre-line; user-select: text; }
#t-row { display: flex; gap: 6px; margin-top: 10px; } #t-row button { flex: 1; min-height: 34px; padding: 0 10px; border-radius: 17px; background: var(--line); font-size: 13px; } #t-row #t-mic { background: var(--accent); color: var(--on); font-weight: 600; }
.hears { animation: hears 1.4s infinite; } @keyframes hears { from { box-shadow: 0 0 0 0 var(--accent); } to { box-shadow: 0 0 0 9px transparent; } } @media (prefers-reduced-motion: reduce) { .hears { animation: none; } }` }));
  const you = mk('p', { id: 't-you' }), reply = mk('p', { id: 't-reply' }), mic = mk('button', { id: 't-mic', type: 'button' }), more = mk('button', { type: 'button', id: 't-open', textContent: 'Otwórz' }), end = mk('button', { type: 'button', id: 't-end', textContent: 'Zamknij' });
  const box = mk('section', { id: 'talk', hidden: true }, you, reply, mk('div', { id: 't-row' }, mic, more, end)); reply.setAttribute('aria-live', 'polite');
  const LABEL = { listening: 'Gotowe', thinking: 'Przerwij', speaking: 'Przerwij' }; let timer = 0;
  const close = () => { clearTimeout(timer); box.hidden = true; miko.command('talk-end'); };
  mic.onclick = () => miko.command('listen'); more.onclick = () => miko.command('talk-open'); end.onclick = close;
  miko.onTalk(d => {
    clearTimeout(timer); box.hidden = !d; document.getElementById('mic')?.classList.toggle('hears', d?.state === 'listening'); if (!d) return;
    you.textContent = d.you; you.hidden = !d.you; reply.textContent = d.reply || (d.state === 'listening' ? 'Słucham' : 'Chwila'); mic.textContent = LABEL[d.state] ?? 'Mów'; mic.classList.toggle('hears', d.state === 'listening');
    if (d.state === 'idle') { const wait = () => { timer = setTimeout(() => box.matches(':hover, :focus-within') ? wait() : close(), 30000); }; wait(); }
  });
  return box;
})();
