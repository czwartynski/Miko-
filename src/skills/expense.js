// „Wydałem 50 zł na paliwo”, „Ile wydałem w tym miesiącu?”, „Pokaż wydatki”.
import { core, norm, addDays } from './util.js';
import { isMedCost } from '../meds.js';
import { addExpense, allExpenses, money, removeExpense, total } from '../expenses.js';
const CUR = [[/^(zl|zlot|pln)/, 'PLN'], [/^(eur|€)/, 'EUR'], [/^(dol|usd|\$)/, 'USD'], [/^(funt|gbp|£)/, 'GBP']];
const stem = w => norm(w).slice(0, Math.max(4, norm(w).length - 2));
export function range(key, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d0 = new Date(y, m, now.getDate()), week = addDays(d0, -((d0.getDay() + 6) % 7));
  return { day: [d0, addDays(d0, 1), 'dziś'], yesterday: [addDays(d0, -1), d0, 'wczoraj'], week: [week, addDays(week, 7), 'w tym tygodniu'], month: [new Date(y, m, 1), new Date(y, m + 1, 1), 'w tym miesiącu'], last: [new Date(y, m - 1, 1), new Date(y, m, 1), 'w zeszłym miesiącu'], year: [new Date(y, 0, 1), new Date(y + 1, 0, 1), 'w tym roku'] }[key];
}
export const when = t => /wczoraj/.test(t) ? 'yesterday' : /dzis/.test(t) ? 'day' : /tydz|tygod/.test(t) ? 'week' : /(zeszl|ubiegl|poprzedni|ostatni)\w* miesi/.test(t) ? 'last' : /rok/.test(t) ? 'year' : 'month';
export default {
  name: 'wydatki', local: true, direct: true,
  description: 'Zapisuje wydatek (action add: amount, currency, what) albo podaje sumę i listę wydatków (action sum, period: day, yesterday, week, month, last, year; opcjonalnie what).',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'sum'] }, amount: { type: 'number' }, currency: { type: 'string' }, what: { type: 'string' }, period: { type: 'string', enum: ['day', 'yesterday', 'week', 'month', 'last', 'year'] } }, required: ['action'], additionalProperties: false },
  match(text) {
    const t = core(text), low = text.trim().replace(/[.!?]+$/, '');
    if (/^(ile|na co) (juz )?(wydal(em|am|ismy)|poszlo)\b|^(pokaz |moje |lista |suma |podsumuj )+(moje )?wydatk(i|ow)|^wydatki( z| w| dzis| na|$)/.test(t)) {
      const m = t.match(/ na (.+?)(?= (?:w (?:tym|zeszlym|ubieglym|poprzednim|ostatnim)|dzis|dzisiaj|wczoraj)|$)/); return { action: 'sum', period: when(t), ...(m && !/^na co/.test(t) ? { what: m[1] } : {}) };
    }
    const a = low.match(/^(?:(?:miko|dzisiaj|dziś|wczoraj)[, ]+)*(?:wydał[ae]m|zapłacił[ae]m|(?:dodaj|zapisz|dopisz) wydatek)[: ]+(.+)$/i); if (!a) return null;
    const n = a[1].match(/(\d[\d ]*(?:[.,]\d{1,2})?)\s*(zł\p{L}*|pln|eur\p{L}*|€|dol\p{L}*|usd|\$|funt\p{L}*|gbp|£)?/iu); if (!n) return null;
    const what = a[1].replace(n[0], ' ').replace(/\s+/g, ' ').replace(/\b(dzisiaj|dziś|wczoraj)\b/gi, '').trim().replace(/^(na|za|w)\s+/i, '').replace(/[,\s]+$/, '');
    return { action: 'add', amount: Number(n[1].replace(/ /g, '').replace(',', '.')), currency: CUR.find(([re]) => re.test(norm(n[2] ?? 'zl')))?.[1] ?? 'PLN', what, ...(/wczoraj/i.test(low) ? { period: 'yesterday' } : {}) };
  },
  async run({ action, amount, currency, what = '', period = 'month' }) {
    if (action === 'add') {
      const e = addExpense({ amount, currency, what, at: period === 'yesterday' ? addDays(new Date(), -1).getTime() + 432e5 : Date.now() }), [a, b] = range('month');
      return { say: `Zapisałem wydatek: ${money(e.amount, e.currency)}${what ? `, ${what}` : ''}. W tym miesiącu razem ${total(allExpenses().filter(x => x.at >= a && x.at < b))}.`, data: e, undo: async () => { removeExpense(e.id); return 'Wydatek usunięty.'; } };
    }
    const [a, b, label] = range(period) ?? range('month'), hit = allExpenses().filter(e => e.at >= a && e.at < b && (!what || /^(?:lek(?:i|ow)|lekarstwa?|apteke|aptece)$/.test(norm(what)) && isMedCost(e) || norm(e.what).split(' ').some(w => what.split(' ').some(q => w.startsWith(stem(q)))))).sort((x, y) => y.at - x.at);
    if (!hit.length) return { say: `Nie mam zapisanych wydatków ${label}${what ? ` na ${what}` : ''}. Powiedz na przykład „Wydałem 50 zł na paliwo”.` };
    const f = new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'short' }), last = hit[0];
    return { say: `Wydatki ${label}${what ? ` na ${what}` : ''}: ${total(hit)}.`, lines: hit.slice(0, 30).map(e => `${f.format(e.at)}: ${money(e.amount, e.currency)}${e.what ? `, ${e.what}` : ''}`), data: { suma: total(hit), wydatki: hit.slice(0, 30) }, picks: [{ label: 'Usuń najnowszy', ask: true, run: () => removeExpense(last.id) }] };
  },
};
