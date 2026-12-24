const $ = id => document.getElementById(id), el = (t, p, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
let data = { items: [], tasks: [] };
function paint() {
  const now = new Date(), day = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n).getTime(), f = o => new Intl.DateTimeFormat('pl', o);
  const pick = n => data.items.filter(i => i.at > now.getTime() && i.at >= day(n) && i.at < day(n + 1)).slice(0, 5), today = pick(0), next = today.length ? [] : pick(1);
  $('day').textContent = f({ weekday: 'long', day: 'numeric', month: 'long' }).format(now).replace(/^./, c => c.toUpperCase());
  const list = a => el('ul', {}, ...a.map(i => el('li', {}, el('time', { textContent: f({ hour: 'numeric', minute: '2-digit' }).format(i.at) }), el('span', { textContent: i.text })))), out = [];
  if (today.length) out.push(list(today)); else if (next.length) out.push(el('h2', { textContent: 'Jutro' }), list(next));
  if (data.tasks.length) out.push(el('h2', { textContent: 'Do zrobienia' }), el('ul', {}, ...data.tasks.slice(0, 4).map(t => el('li', {}, el('span', { textContent: t })))));
  $('open').replaceChildren(...(out.length ? out : [el('p', { className: 'none', textContent: 'Nic na dziś. Dodaj przypomnienie lub zadanie.' })]));
}
miko.onData(d => { data = d; for (const [k, v] of Object.entries(d.colors ?? {})) if (v) document.documentElement.style.setProperty(`--${k}`, v); paint(); });
$('ask').onsubmit = e => { e.preventDefault(); const t = $('q').value.trim(); if (t) { miko.ask(t); $('q').value = ''; } };
$('rem').onclick = () => miko.command('rem');
$('mic').onclick = () => miko.command('listen'); $('hide').onclick = () => miko.command('hide'); $('open').onclick = () => miko.command('');
$('slot').replaceWith(T); const main = document.querySelector('main'); new ResizeObserver(() => miko.size(main.offsetHeight)).observe(main);
setInterval(paint, 30000); paint();
