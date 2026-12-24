// „Poznajmy się”: kilka pytań na start. Każde można pominąć, a odpowiedzi zmienić później w Ustawieniach i w „Pamięć”.
import { allFacts, patchFact, putFact, putPerson, RELATIONS } from './memory.js';
import { saveSettings, settings, store } from './settings.js';
import { isNative, Assistant } from './native.js';
import { norm } from './skills/util.js';
const $ = id => document.getElementById(id), el = (t, p, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const PHONE = /^\+?[\d -]{3,16}$/;
const LIKES = [['jedzenie', 'moje ulubione jedzenie to', 'np. pierogi'], ['muzyka', 'moja ulubiona muzyka to', 'np. rock z lat 80.'], ['film lub serial', 'mój ulubiony film lub serial to', 'np. Ranczo'], ['kolor', 'mój ulubiony kolor to', 'np. zielony']];
const likeOf = start => allFacts().find(f => f.kind === 'fact' && norm(f.text).startsWith(norm(start)));
export const helloDone = () => Boolean(store.get('hello'));
export const skipHello = () => store.set('hello', 'nie teraz');
export function createHello({ tell }) {
  let n = 0, save = null;
  const info = t => { $('hi-info').textContent = t; }, field = (label, p) => { const i = el('input', { type: 'text', autocomplete: 'off', ...p }); return [i, el('label', {}, label, i)]; };
  const fromPhone = put => isNative ? [el('button', { type: 'button', className: 'plain', textContent: 'Wybierz z kontaktów', onclick: async () => { try { const c = await Assistant.pickContact(); if (c?.number) put(c); } catch (e) { console.warn(e); info(e.message); } } })] : [];
  const phoneOk = v => { if (v && !PHONE.test(v)) throw new Error('To nie wygląda na numer telefonu.'); return v; };
  const STEPS = [
    ['Jak masz na imię?', 'Tak będę się do Ciebie zwracać.', box => { const [i, l] = field('Twoje imię', { value: settings.userName, maxLength: 30 }); box.append(l); return () => saveSettings({ userName: i.value.trim() }); }],
    ['Gdzie mieszkasz?', 'Wystarczy miejscowość. Dzięki niej podam pogodę bez dopytywania.', box => { const [i, l] = field('Miejscowość', { value: settings.city, placeholder: 'np. Tarnów' }); box.append(l); return () => saveSettings({ city: i.value.trim() }); }],
    ['Kto jest Twoim kontaktem awaryjnym?', 'Do tej osoby przygotuję SMS z lokalizacją, gdy powiesz „Miałem wypadek”. Wysyłasz go zawsze Ty.', box => {
      const [a, la] = field('Imię', { value: settings.sosName, placeholder: 'np. Anna' }), [b, lb] = field('Telefon', { type: 'tel', value: settings.sosPhone });
      box.append(...fromPhone(c => { a.value = c.name; b.value = c.number; }), la, lb); return () => { const phone = phoneOk(b.value.trim()); if (a.value.trim() && !phone) throw new Error('Podaj też numer telefonu.'); saveSettings({ sosName: a.value.trim(), sosPhone: phone }); };
    }],
    ['Kto jest Ci bliski?', 'Potem zadziała na przykład „Zadzwoń do mamy”. Możesz dodać kilka osób.', box => {
      const rel = el('select', {}, ...RELATIONS.map(r => el('option', { value: r.key, textContent: r.label }))), [a, la] = field('Imię', { placeholder: 'np. Anna' }), [b, lb] = field('Telefon (nieobowiązkowo)', { type: 'tel' }), out = el('p', {}); let contact = '';
      const show = () => { out.textContent = allFacts().filter(f => f.kind === 'person').map(f => `${RELATIONS.find(r => r.key === f.rel)?.label ?? f.rel}: ${f.name}`).join(', '); };
      const add = () => { const name = a.value.trim(); if (!name) { if (b.value.trim()) throw new Error('Podaj też imię.'); return false; } const phone = phoneOk(b.value.trim()); putPerson({ rel: rel.value, name, ...(phone ? { phone } : {}), ...(contact ? { contact } : {}) }); a.value = b.value = contact = ''; show(); return true; };
      box.append(el('label', {}, 'Kim jest dla Ciebie', rel), ...fromPhone(c => { if (!a.value.trim()) a.value = c.name; b.value = c.number; contact = c.name; }), la, lb, el('button', { type: 'button', className: 'plain', textContent: 'Dodaj następną osobę', onclick: () => { try { info(add() ? 'Zapamiętane.' : 'Podaj imię.'); a.focus(); } catch (e) { info(e.message); } } }), out); show(); return add;
    }],
    ['Co lubisz?', 'Czy masz ulubione rzeczy, które mam pamiętać?', box => {
      const all = LIKES.map(([label, start, placeholder]) => { const old = likeOf(start), [i, l] = field(`Ulubione: ${label}`, { placeholder, value: old ? old.text.slice(start.length).trim() : '' }); box.append(l); return [start, i]; });
      return () => { for (const [start, i] of all) { const v = i.value.trim(), old = likeOf(start); if (v && old) patchFact(old.id, { text: `${start} ${v}` }); else if (v) putFact(`${start} ${v}`); } };
    }],
    ['Co jeszcze mam o Tobie wiedzieć?', 'Na przykład „mam uczulenie na orzechy”. Nie podawaj haseł ani PIN-ów.', box => { const [i, l] = field('Zapamiętaj, że', { placeholder: 'np. mam uczulenie na orzechy' }); box.append(l); return () => { if (i.value.trim()) putFact(i.value.trim().replace(/[.!]+$/, '')); }; }],
  ];
  function step(i) {
    if (i >= STEPS.length) { store.set('hello', 'tak'); $('dlg-hello').close(); return tell(`${settings.userName ? `Miło mi, ${settings.userName}. ` : 'Dziękuję. '}To, co zapamiętałem, znajdziesz w menu, w „Pamięć”.`); }
    n = i; const [title, why, build] = STEPS[i], box = $('hi-box'); info(''); $('hi-step').textContent = `Pytanie ${i + 1} z ${STEPS.length}`; $('hi-q').textContent = title; $('hi-why').textContent = why; box.replaceChildren(); save = build(box);
    $('hi-back').hidden = !i; $('hi-next').textContent = i === STEPS.length - 1 ? 'Gotowe' : 'Dalej'; if (!isNative) box.querySelector('input')?.focus();
  }
  $('hi-form').onsubmit = e => { e.preventDefault(); try { save(); step(n + 1); } catch (x) { info(x.message); } };
  $('hi-skip').onclick = () => step(n + 1); $('hi-back').onclick = () => step(n - 1);
  $('dlg-hello').addEventListener('close', () => { if (!helloDone()) skipHello(); });
  return { open() { step(0); $('dlg-hello').showModal(); } };
}
