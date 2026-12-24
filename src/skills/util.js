export const norm = s => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?!„”"]/g, ' ').replace(/\s+/g, ' ').trim();
// Samo sedno pytania: bez „Miko, czy możesz mi powiedzieć… proszę”.
export const core = s => norm(s).replace(/[.,:;]+(?=\s|$)/g, '').replace(/^(?:(?:hej|ok|okej|miko|prosze|a|czy|mozesz|moglbys|moglabys|potrafisz|umiesz|wiesz|chce wiedziec|powiedz(?:iec)?|podaj|podac|sprawdz(?:ic)?|pokaz(?:ac)?|mi|nam)\s+)+/, '').replace(/(?:\s+(?:prosze|miko|aktualnie|obecnie))+$/, '');
const DAYS = ['niedziel', 'poniedzial', 'wtor', 'srod', 'czwart', 'piat', 'sobot'];

// "jutro", "w piątek"... -> liczba dni od dziś; null, gdy nie ma mowy o dniu.
export function dayOffset(text, now = new Date()) {
  const t = norm(text);
  if (/pojutrz/.test(t)) return 2;
  if (/jutr/.test(t)) return 1;
  if (/dzis|dzisiaj/.test(t)) return 0;
  const i = DAYS.findIndex(d => new RegExp(`\\b${d}`).test(t));
  return i < 0 ? null : (i - now.getDay() + 7) % 7 || 7;
}
export const localDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const dayName = n => n === 0 ? 'dziś' : n === 1 ? 'jutro' : n === 2 ? 'pojutrze'
  : new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long' }).format(addDays(new Date(), n));
export const num = (n, d = 2) => new Intl.NumberFormat('pl', { maximumFractionDigits: d }).format(n);
// odmiana: plural(5, 'minuta', 'minuty', 'minut')
export function plural(n, one, few, many) {
  const u = n % 10, h = n % 100;
  return n === 1 ? one : u >= 2 && u <= 4 && (h < 12 || h > 14) ? few : many;
}
export async function getJson(url, init) {
  const r = await fetch(url, { signal: AbortSignal.timeout(9000), ...init });
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
  return r.json();
}
