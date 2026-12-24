import { norm, num } from './util.js';
const U = [ // [wzorzec, wymiar, mnożnik do bazy, forma]
  [/^(mil\w*|mi)$/, 'd', 1609.344, 'mil'], [/^(kilometr\w*|km)$/, 'd', 1000, 'km'], [/^(centymetr\w*|cm)$/, 'd', 0.01, 'cm'], [/^(metr\w*|m)$/, 'd', 1, 'm'], [/^(stop\w*|ft)$/, 'd', 0.3048, 'stóp'], [/^(cal\w*)$/, 'd', 0.0254, 'cali'],
  [/^(funt\w*|lb|lbs)$/, 'm', 0.45359237, 'funtów'], [/^(kilogram\w*|kilo|kg)$/, 'm', 1, 'kg'], [/^(dekagram\w*|dag|deko)$/, 'm', 0.01, 'dag'], [/^(gram\w*|g)$/, 'm', 0.001, 'g'], [/^(uncj\w*|oz)$/, 'm', 0.028349523, 'uncji'],
  [/^(mililitr\w*|ml)$/, 'v', 0.001, 'ml'], [/^(litr\w*|l)$/, 'v', 1, 'l'], [/^(szklan\w*)$/, 'v', 0.25, 'szklanki'], [/^(lyz\w*)$/, 'v', 0.015, 'łyżki'], [/^(galon\w*)$/, 'v', 3.785411784, 'galony'],
  [/^(sekund\w*|sek)$/, 's', 1, 'sekund'], [/^(minut\w*|min)$/, 's', 60, 'minut'], [/^(godzin\w*|godz)$/, 's', 3600, 'godzin'], [/^(dob\w*|dni|dzien)$/, 's', 86400, 'dni'], [/^(tydzien|tygodni\w*)$/, 's', 604800, 'tygodni'],
  [/^(fahrenheit\w*|f)$/, 't', 'F', 'stopni Fahrenheita'], [/^(celsjusz\w*|c)$/, 't', 'C', 'stopni Celsjusza'],
];
const unit = w => U.find(([re]) => re.test(norm(w)));
export default {
  name: 'jednostki',
  description: 'Przelicza jednostki długości, masy, objętości i temperatury. Szklanka to 250 ml, łyżka 15 ml.',
  inputSchema: { type: 'object', properties: { value: { type: 'number' }, from: { type: 'string', description: 'np. mil, kg, szklanek, fahrenheita' }, to: { type: 'string' } }, required: ['value', 'from', 'to'], additionalProperties: false },
  match(text) {
    const t = norm(text).replace(/\bpoltor(a|ej)\b/g, '1.5').replace(/\bpol\b/g, '0.5').replace(/\bcwierc\b/g, '0.25'), has = t.match(/^(?:a )?ile (?:jest )?([a-z]+) (?:ma|jest w|w|to) (?:(\d+(?:[.,]\d+)?) )?(?:jed(?:en|na|nej|nym) )?([a-z]+)$/);
    if (has && unit(has[1]) && unit(has[3]) && unit(has[1])[1] === unit(has[3])[1] && has[1] !== has[3]) return { value: Number((has[2] ?? '1').replace(',', '.')), from: has[3], to: has[1] };
    const m = t.match(/(-?\d+(?:[.,]\d+)?)\s*(?:stopni\w*\s+)?([a-z]+)\s+(?:to\s+|jest\s+)?(?:ile\s+)?(?:w|na|to)\s+(?:stopni\w*\s+)?([a-z]+)/);
    if (!m || !unit(m[2]) || !unit(m[3])) return null;
    return { value: Number(m[1].replace(',', '.')), from: m[2], to: m[3] };
  },
  run({ value, from, to }) {
    const a = unit(from), b = unit(to);
    if (!a || !b || a[1] !== b[1]) return { say: 'Tych jednostek nie da się na siebie przeliczyć.' };
    const v = a[1] === 't' ? (a[2] === b[2] ? value : a[2] === 'F' ? (value - 32) * 5 / 9 : value * 9 / 5 + 32) : value * a[2] / b[2];
    return { say: `To ${num(v, Math.abs(v) < 1 ? 4 : 2)} ${b[3]}.`, data: { wynik: v, jednostka: b[3] } };
  },
};
