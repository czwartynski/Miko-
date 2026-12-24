// Kontakty awaryjne: pierwszy w sosName i sosPhone (tak jak dawniej), następne w sosMore.
import { saveSettings, settings } from './settings.js';
import { isNative, Assistant } from './native.js';
const el = (t, p, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, tail = n => n.replace(/\D/g, '').slice(-9);
export const MAX_SOS = 5;
export const showNumber = n => { const s = String(n ?? '').trim(), m = s.replace(/[\s-]/g, '').match(/^(\+48|0048)?(\d{3})(\d{3})(\d{3})$/); return m ? [m[1] && '+48', m[2], m[3], m[4]].filter(Boolean).join(' ') : s; };
export const sosList = () => [...(settings.sosPhone ? [{ name: settings.sosName || 'bliska osoba', number: settings.sosPhone }] : []), ...(settings.sosMore ?? [])];
export const setSos = l => saveSettings({ sosName: l[0]?.name ?? '', sosPhone: l[0]?.number ?? '', sosMore: l.slice(1).map(({ name, number }) => ({ name, number })) });
export function addSos({ name, number }) { // ten sam numer drugi raz tylko poprawia nazwę
  const l = sosList(), i = l.findIndex(x => tail(x.number) === tail(number)); if (i < 0 && l.length >= MAX_SOS) throw new Error(`Możesz mieć najwyżej ${MAX_SOS} kontaktów awaryjnych. Usuń któryś.`);
  if (i < 0) l.push({ name, number }); else l[i] = { name, number }; setSos(l);
}
export const removeSos = number => setSos(sosList().filter(x => tail(x.number) !== tail(number)));
// Ta sama lista z polami w Ustawieniach i w pytaniach na start. Zwraca funkcję, która zapisuje to, co zostało w polach.
export function sosEditor(box, info) {
  const list = el('div', {}), name = el('input', { type: 'text', autocomplete: 'off', placeholder: 'np. Anna' }), phone = el('input', { type: 'tel', autocomplete: 'off' });
  const show = () => list.replaceChildren(...sosList().map(p => { const x = el('button', { type: 'button', className: 'mini', textContent: 'Usuń', onclick: () => { removeSos(p.number); show(); } }); x.setAttribute('aria-label', `Usuń kontakt awaryjny: ${p.name}`); return el('div', { className: 'item' }, el('div', { className: 'rem' }, el('span', { textContent: p.name }), el('small', { textContent: showNumber(p.number) })), x); }));
  const add = () => {
    const n = name.value.trim(), t = phone.value.trim(); if (!n && !t) return false; if (!n) throw new Error('Podaj też imię.'); if (!t) throw new Error('Podaj też numer telefonu.'); if (!/^\+?[\d -]{3,16}$/.test(t)) throw new Error('To nie wygląda na numer telefonu.');
    addSos({ name: n, number: t }); name.value = phone.value = ''; show(); return true;
  };
  const go = f => () => { try { info(f() ? 'Zapisane.' : 'Podaj imię i numer.'); } catch (e) { info(e.message); } };
  box.replaceChildren(list, ...(isNative ? [el('button', { type: 'button', className: 'plain', textContent: 'Wybierz z kontaktów', onclick: async () => { try { const c = await Assistant.pickContact(); if (c?.number) go(() => { addSos(c); show(); return true; })(); } catch (e) { console.warn(e); info(e.message); } } })] : []),
    el('div', { className: 'pair' }, el('label', {}, 'Imię', name), el('label', {}, 'Telefon', phone)), el('button', { type: 'button', className: 'plain', textContent: 'Dodaj kontakt awaryjny', onclick: go(add) })); show(); return add;
}
