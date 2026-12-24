// Wydatki: { id, at, amount, currency, what }. Zostają w tym urządzeniu i w kopii zapasowej. Bez AI.
import { store } from './settings.js';
export const allExpenses = () => store.get('expenses', []);
export function addExpense({ id, amount, currency = 'PLN', what = '', at = Date.now() }) {
  if (!(amount > 0 && amount < 1e9)) throw new Error('Nie rozumiem kwoty.');
  const e = { id: id ?? crypto.randomUUID(), at, amount: Math.round(amount * 100) / 100, currency, what: String(what).trim().slice(0, 80) };
  if (!store.set('expenses', [...allExpenses(), e])) throw new Error('Pamięć urządzenia jest pełna.'); return e;
}
export const removeExpense = id => store.set('expenses', allExpenses().filter(e => e.id !== id));
export const money = (n, c = 'PLN') => `${new Intl.NumberFormat('pl', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n)} ${c === 'PLN' ? 'zł' : c}`;
// Każda waluta osobno, bo kursu nie zgaduję.
export function total(list) { const by = new Map(); for (const e of list) by.set(e.currency, (by.get(e.currency) ?? 0) + e.amount); return [...by].sort((a, b) => (b[0] === 'PLN') - (a[0] === 'PLN')).map(([c, n]) => money(Math.round(n * 100) / 100, c)).join(' i ') || '0 zł'; }
