import { norm, num } from './util.js';
import { calc } from './calculator.js';
// Proste zadania bez AI: równania z jedną niewiadomą (do drugiego stopnia), rabaty, VAT, średnia.
export function solve(equation) {
  const parts = equation.replace(/\s/g, '').split('='); if (parts.length !== 2) throw new Error('to nie równanie');
  // f(x) = lewa - prawa; niewiadomą zastępuję liczbą i liczę zwykłym kalkulatorem
  const f = x => parts.map(p => calc(p.replace(/(\d|\)|x)(?=x|\()/g, '$1*').replace(/x/g, `(${x})`))).reduce((a, b) => a - b);
  const c = f(0), p = f(1), m = f(-1), a = (p + m) / 2 - c, b = (p - m) / 2, near = (u, v) => Math.abs(u - v) < 1e-7 * Math.max(1, Math.abs(u), Math.abs(v));
  for (const x of [2, 3, -5]) if (!near(f(x), a * x * x + b * x + c)) throw new Error('zbyt trudne równanie');
  if (Math.abs(a) < 1e-9) return Math.abs(b) < 1e-9 ? (Math.abs(c) < 1e-9 ? 'all' : []) : [-c / b + 0];
  const d = b * b - 4 * a * c; if (d < -1e-9) return [];
  const r = Math.sqrt(Math.max(0, d)), xs = [(-b - r) / (2 * a) + 0, (-b + r) / (2 * a) + 0].sort((u, v) => u - v);
  return near(...xs) ? [xs[0]] : xs;
}
const N = '(\\d[\\d ]*(?:[.,]\\d+)?)', n = s => Number(s.replace(/ /g, '').replace(',', '.'));
const money = v => new Intl.NumberFormat('pl', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }).format(v);
export default {
  name: 'zadania_matematyczne', direct: true,
  description: 'Rozwiązuje równania z niewiadomą x (do drugiego stopnia), liczy rabat, VAT i średnią.',
  inputSchema: { type: 'object', properties: { equation: { type: 'string', description: 'np. 2x+5=15' } }, required: ['equation'], additionalProperties: false },
  match(text) {
    const t = norm(text).replace(/[.]$/, '');
    const eq = t.replace(/^(?:(?:prosze|rozwiaz|oblicz|policz|znajdz|mi|rownanie|x|ile|to|jest|wynosi|z|w|jesli|gdy|zadanie):? )+/, '').replace(/²/g, '^2').replace(/ do kwadratu/g, '^2').replace(/ razy /g, '*').replace(/ plus /g, '+').replace(/ minus /g, '-').replace(/ (?:rowna sie|rowne|to|rowna) /g, '=').replace(/·|×/g, '*').replace(/:/g, '/').replace(/iks/g, 'x');
    if (/x/.test(eq) && /^[\dx\s.,+*/^()=-]+$/.test(eq) && eq.split('=').length === 2) return { equation: eq };
    let m = t.match(new RegExp(`^(?:ile (?:to |bedzie |kosztuje )?|policz |oblicz )${N} ?(?:zl\\w*)? (?:po rabacie|z rabatem|po znizce|ze znizka|po obnizce|po przecenie|minus)(?: o)? ${N} ?(?:%|procent)`));
    if (m) return { kind: 'rabat', a: n(m[1]), p: n(m[2]) };
    m = t.match(new RegExp(`^(?:ile (?:to |bedzie |jest )?|policz |oblicz )(?:brutto (?:z|od) )?${N} ?(?:zl\\w*)?(?: netto)?(?: (?:to )?brutto| z vat\\w*| plus vat)?(?: (?:przy )?(?:vat )?${N} ?(?:%|procent)(?: vat)?)?$`));
    if (m && /brutto|vat/.test(t) && !/netto z|netto od|bez vat/.test(t)) return { kind: 'brutto', a: n(m[1]), p: m[2] ? n(m[2]) : 23 };
    m = t.match(new RegExp(`(?:netto (?:z|od)|bez vat\\w*(?: z)?) ${N}`)); if (m) return { kind: 'netto', a: n(m[1]), p: 23 };
    m = t.match(/srednia (?:liczb |z |ocen )*([\d.,\s]+(?: i [\d.,]+)?)$/);
    if (m) { const list = m[1].replace(/ i /g, ' ').split(/,\s+|\s+/).filter(Boolean).map(x => Number(x.replace(/,$/, '').replace(',', '.'))); if (list.length > 1 && list.every(Number.isFinite)) return { kind: 'srednia', list }; }
    return null;
  },
  run({ equation, kind, a, p, list }) {
    if (kind === 'rabat') return { say: `Po rabacie ${num(p)}% zapłacisz ${money(a * (1 - p / 100))} zł. Oszczędzasz ${money(a * p / 100)} zł.` };
    if (kind === 'brutto') return { say: `Brutto to ${money(a * (1 + p / 100))} zł, w tym ${money(a * p / 100)} zł VAT przy stawce ${num(p)}%.` };
    if (kind === 'netto') return { say: `Netto to ${money(a / (1 + p / 100))} zł, a VAT ${money(a - a / (1 + p / 100))} zł przy stawce ${num(p)}%.` };
    if (kind === 'srednia') return { say: `Średnia to ${num(list.reduce((x, y) => x + y, 0) / list.length, 2)}.` };
    try {
      const x = solve(equation);
      return { say: x === 'all' ? 'Pasuje każda liczba.' : !x.length ? 'To równanie nie ma rozwiązania.' : `x równa się ${x.map(v => num(v, 4)).join(' albo ')}.`, data: { x } };
    } catch { return { say: 'Tego równania nie umiem rozwiązać sam. Spróbuj z włączonym modułem AI.', data: { blad: 'zbyt trudne' } }; }
  },
};
