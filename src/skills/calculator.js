import { norm, num } from './util.js';
// Mały parser wyrażeń: + - * / ^ i nawiasy. Bez eval.
export function calc(src) {
  const tok = src.replace(/,/g, '.').match(/\d+(?:\.\d+)?|[-+*/^()]/g) ?? [];
  if (tok.join('') !== src.replace(/,/g, '.').replace(/\s/g, '')) throw new Error('niezrozumiałe wyrażenie');
  let i = 0;
  const atom = () => {
    const t = tok[i++];
    if (t === '-') return -power();
    if (t === '(') { const v = sum(); if (tok[i++] !== ')') throw new Error('brak nawiasu'); return v; }
    if (!/^\d/.test(t ?? '')) throw new Error('niepełne wyrażenie');
    return Number(t);
  };
  const power = () => { const v = atom(); return tok[i] === '^' ? (i++, v ** power()) : v; };
  const prod = () => { let v = power(); while (tok[i] === '*' || tok[i] === '/') v = tok[i++] === '*' ? v * power() : v / power(); return v; };
  const sum = () => { let v = prod(); while (tok[i] === '+' || tok[i] === '-') v = tok[i++] === '+' ? v + prod() : v - prod(); return v; };
  const v = sum();
  if (i !== tok.length) throw new Error('niezrozumiałe wyrażenie');
  return v;
}
export default {
  name: 'kalkulator',
  description: 'Dokładnie oblicza wyrażenie z + - * / ^ i nawiasami.',
  inputSchema: { type: 'object', properties: { expression: { type: 'string', description: 'np. (12.5+3)*4' } }, required: ['expression'], additionalProperties: false },
  match(text) {
    let t = norm(text).replace(/(\d+(?:[.,]\d+)?)\s*(?:%|procent)\s*(?:z|ze|od)\s*/g, '$1/100*')
      .replace(/podzielic (na|przez)|podzielone (na|przez)|dzielone (na|przez)|:/g, '/').replace(/razy|×|\bx\b/g, '*').replace(/plus|dodac/g, '+').replace(/minus|odjac/g, '-')
      .replace(/do kwadratu/g, '^2').replace(/do potegi/g, '^')
      .replace(/^(?:(?:a|powiedz|policz|oblicz|ile|to|jest|bedzie|wynosi)\s+)+/, '').replace(/=|\.$/g, '').trim();
    return /^[-(]?[\d(]/.test(t) && /\d\s*\)?\s*[-+*/^]/.test(t) && /^[\d\s.,+*/^()-]+$/.test(t) ? { expression: t } : null;
  },
  run({ expression }) {
    try { const v = calc(expression); return { say: Number.isFinite(v) ? `To ${num(v, 6)}.` : 'Przez zero nie da się dzielić.', data: { wynik: v } }; }
    catch { return { say: 'Nie zrozumiałem tego działania.' }; }
  },
};
