import { norm, num, getJson } from './util.js';
const CUR = [[/\beuro\b|\beur\b/, 'eur', 'euro'], [/dolar\w* kanad|\bcad\b/, 'cad', 'dolar kanadyjski'], [/dolar|\busd\b/, 'usd', 'dolar'], [/funt|\bgbp\b/, 'gbp', 'funt'], [/frank|\bchf\b/, 'chf', 'frank szwajcarski'], [/koron\w* czesk|\bczk\b/, 'czk', 'korona czeska'], [/koron\w* norwe|\bnok\b/, 'nok', 'korona norweska'], [/koron\w* szwedz|\bsek\b/, 'sek', 'korona szwedzka'], [/hrywn|\buah\b/, 'uah', 'hrywna'], [/\bjen|\bjpy\b/, 'jpy', 'jen']];
export default {
  name: 'kurs_waluty', online: true,
  description: 'Średni kurs waluty w złotych według NBP, z przeliczeniem kwoty.',
  inputSchema: { type: 'object', properties: { code: { type: 'string', description: 'kod ISO, np. EUR' }, amount: { type: 'number', description: 'kwota w tej walucie, domyślnie 1' } }, required: ['code'], additionalProperties: false },
  match(text) {
    const t = norm(text), c = CUR.find(([re]) => re.test(t));
    if (!c || !/kurs|kosztuj|ile|po ile|przelicz|zlot/.test(t) || /zlot\w* na |zlot\w* (to|w) /.test(t)) return null;
    const n = t.match(/\d+(?:[ .]\d{3})*(?:,\d+)?/);
    return { code: c[1], amount: n ? Number(n[0].replace(/[ .]/g, '').replace(',', '.')) : 1 };
  },
  async run({ code, amount = 1 }) {
    if (!/^[a-z]{3}$/i.test(code)) return { say: 'Nie znam takiej waluty.' };
    const { rates: [r] } = await getJson(`https://api.nbp.pl/api/exchangerates/rates/a/${code.toLowerCase()}/?format=json`);
    const name = CUR.find(c => c[1] === code.toLowerCase())?.[2] ?? code.toUpperCase();
    const say = amount === 1 ? `Kurs NBP: 1 ${name} to ${num(r.mid, 4)} zł.` : `${num(amount)} ${code.toUpperCase()} to ${num(amount * r.mid)} zł, po kursie NBP ${num(r.mid, 4)}.`;
    return { say, data: { kurs: r.mid, data: r.effectiveDate, kwota_pln: amount * r.mid } };
  },
};
