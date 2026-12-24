// Rozmowa z widżetu bez otwierania całego Mika. Android: małe okno nad ekranem głównym (TalkActivity). Komputer: główne okno słucha w tle, a stan pokazuje widżet.
import { isNative, desktop, Assistant } from './native.js';
export const talk = isNative && new URLSearchParams(location.search).has('talk');
const $ = id => document.getElementById(id), btn = (id, textContent, onclick) => Object.assign(document.createElement('button'), { id, type: 'button', textContent, onclick });
if (talk) document.documentElement.classList.add('talk');
export function createTalk({ greet, state, listen, stopListening, interrupt, ask, closeAll }) {
  if (talk) {
    const bar = document.createElement('div'); bar.id = 'talk-bar';
    bar.append(Object.assign(document.createElement('img'), { src: './icon-192.png', alt: '' }), $('status'), btn('talk-app', 'Otwórz', () => { interrupt(); Assistant.openApp().catch(console.warn); }), btn('talk-end', 'Zamknij', () => { interrupt(); Assistant.closeTalk().catch(console.warn); }));
    document.querySelector('main').prepend(bar);
    document.body.addEventListener('click', e => { if (e.target === document.body) $('talk-end').click(); });
  }
  if (!desktop?.onTalk) return;
  let quiet = false; const windows = () => document.querySelector('dialog[open]') || document.body.classList.contains('cam');
  const tell = () => {
    if (!quiet) return;
    if (windows()) { quiet = false; desktop.talk(null); return desktop.present(); } // potrzebny jest duży ekran
    desktop.talk({ state: state(), you: $('you').textContent, reply: $('reply').textContent || $('wait').textContent, waits: document.body.classList.contains('waits') });
  };
  const eye = new MutationObserver(tell); eye.observe($('captions'), { childList: true, characterData: true, subtree: true }); eye.observe(document.body, { attributes: true, attributeFilter: ['data-state', 'class'] });
  for (const d of document.querySelectorAll('dialog')) eye.observe(d, { attributes: true, attributeFilter: ['open'] });
  const start = t => {
    closeAll(); quiet = true;
    if (typeof t === 'string') ask(t); else if (state() === 'listening') stopListening(); else if (state() === 'idle' || state() === 'error') setTimeout(() => { if (quiet && state() !== 'listening') listen(); }, greet()); else interrupt();
    tell();
  };
  desktop.onTalk(start);
  desktop.onTalkEnd(() => { if (!quiet) return; quiet = false; interrupt(); desktop.talk(null); });
  desktop.onVisible(v => { if (v && quiet) { quiet = false; desktop.talk(null); } });
  return start;
}
