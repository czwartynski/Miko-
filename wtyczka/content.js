// Przycisk „Miko” w Gmailu i Outlooku w przeglądarce. Czyta wiadomość dopiero po dotknięciu.
const GMAIL = location.hostname === 'mail.google.com', shown = e => e.getClientRects().length > 0 && e.innerText.trim();
const last = q => [...document.querySelectorAll(q)].filter(shown).at(-1), value = (q, f = e => e.innerText) => { const e = last(q); return e ? f(e).trim() : ''; };
function message() {
  const picked = String(getSelection()).trim(); if (picked.length > 20) return picked;
  const body = GMAIL ? last('.a3s') : last('div[id^="UniqueMessageBody"]') ?? last('[role="document"][aria-label]');
  if (!body) return '';
  const subject = GMAIL ? value('h2.hP') : value('[id$="_SUBJECT"], [role="heading"][title]'), box = GMAIL && body.closest('.adn, .gs')?.querySelector('.gD[email]');
  return [subject && `Temat: ${subject}`, box && `Od: ${box.getAttribute('name') ?? ''} <${box.getAttribute('email')}>`, '', body.innerText].filter(x => typeof x === 'string').join('\n');
}
const host = document.createElement('div'), root = host.attachShadow({ mode: 'closed' }), el = (t, p) => Object.assign(document.createElement(t), p);
host.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483000;display:none';
const style = el('style', { textContent: 'button{display:flex;align-items:center;gap:8px;height:44px;padding:0 18px 0 8px;border:0;border-radius:22px;background:#12636a;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 10px #0005}button:focus-visible{outline:3px solid #f4b350;outline-offset:2px}img{width:30px;height:30px;border-radius:50%}p{max-width:260px;margin:0 0 8px;padding:10px 14px;border-radius:14px;background:#0b3b41;color:#fff;font:14px/1.4 system-ui,sans-serif}p:empty{display:none}' });
const note = el('p', {}), btn = el('button', { type: 'button' }), img = el('img', { src: chrome.runtime.getURL('icon.png'), alt: '' }); note.setAttribute('role', 'status'); btn.append(img, 'Przekaż do Mika'); root.append(style, note, btn);
let timer; const say = t => { note.textContent = t; clearTimeout(timer); timer = setTimeout(() => { note.textContent = ''; }, 8000); };
btn.onclick = async () => {
  try { say(await mikoSend(message()) ? 'Przekazuję. Jeśli Miko się nie otworzył, uruchom go i naciśnij Ctrl+Alt+K (Mac: Control+Option+K).' : 'Otwórz wiadomość albo zaznacz jej treść.'); }
  catch (e) { console.warn(e); say('Nie udało się skopiować treści. Zaznacz ją i skopiuj, a w Miko naciśnij Ctrl+Alt+K (Mac: Control+Option+K).'); }
};
document.documentElement.append(host);
// Przycisk widać tylko przy otwartej wiadomości.
setInterval(() => { if (!document.hidden) host.style.display = last(GMAIL ? '.a3s' : 'div[id^="UniqueMessageBody"], [role="document"][aria-label]') ? '' : 'none'; }, 1000);
