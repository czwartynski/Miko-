import { norm, num } from './util.js';
const WORD = Object.fromEntries(['zero jeden dwa trzy cztery piec szesc siedem osiem dziewiec dziesiec jedenascie dwanascie trzynascie czternascie pietnascie szesnascie siedemnascie osiemnascie dziewietnascie'.split(' ').map((w, i) => [w, i]), 'dwadziescia trzydziesci czterdziesci piecdziesiat szescdziesiat siedemdziesiat osiemdziesiat dziewiecdziesiat'.split(' ').map((w, i) => [w, (i + 2) * 10]), 'sto dwiescie trzysta czterysta piecset szescset siedemset osiemset dziewiecset'.split(' ').map((w, i) => [w, (i + 1) * 100]), [['dwie', 2]]].flat());
// „dwadzieścia pięć razy trzy” -> „25 razy 3”
const digits = t => t.replace(new RegExp(`\\b(?:${Object.keys(WORD).join('|')})(?: (?:${Object.keys(WORD).join('|')}))*\\b`, 'g'), s => { const v = s.split(' ').map(w => WORD[w]); return v.every((x, i) => !i || (String(v[i - 1]).length > String(x).length && v[i - 1] >= 20)) ? v.reduce((a, b) => a + b, 0) : s; });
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
    let t = digits(norm(text)).replace(/(\d+(?:[.,]\d+)?)\s*(?:%|procent)\s*(?:ze|z|od)\s+/g, '$1/100*')
      .replace(/pierwiastek( kwadratowy)? (ze|z) (\d+(?:[.,]\d+)?)/g, '$3^(1/2)').replace(/polow[aey] (?:ze |z )?(\d+(?:[.,]\d+)?)/g, '$1/2')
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
