import { norm, dayOffset, addDays, localDate } from './util.js';
import { store } from '../settings.js';
import { isNative, Assistant } from '../native.js';

const ORD = ['', 'pierwsz', 'drug', 'trzeci', 'czwart', 'piat', 'szost', 'siodm', 'osm', 'dziewiat', 'dziesiat', 'jedenast', 'dwunast', 'trzynast', 'czternast', 'pietnast', 'szesnast', 'siedemnast', 'osiemnast', 'dziewietnast', 'dwudziest'];
const MIN = [[/pietnascie|kwadrans/, 15], [/trzydziesci/, 30], [/czterdziesci piec/, 45]];

// "o 7", "6:30", "wpół do ósmej", "siódmej trzydzieści", "o ósmej wieczorem"
export function parseTime(text) {
  const t = norm(text);
  let h, m = 0;
  const d = t.match(/(?:^|\s)(\d{1,2})(?:[:.](\d{2}))?(?!\s*(?:min|sek|dni))(?=\D|$)/);
  const ords = ORD.map((o, i) => i && new RegExp(`\\b${o}(?:ej|a|iej|ia)\\b`).test(t) ? i : 0).filter(Boolean);
  if (d) { h = Number(d[1]); m = Number(d[2] ?? 0); }
  else if (ords.length) {
    h = ords.at(-1);
    if (ords.length > 1 && /dwudziest/.test(t)) h = 20 + ords[0];
    for (const [re, v] of MIN) if (re.test(t)) { m = v; break; }
  } else if (/polnoc/.test(t)) h = 0; else if (/poludni[eu]\b/.test(t) && !/po poludniu/.test(t)) h = 12; else return null;
  if (/wpol do/.test(t)) { h -= 1; m = 30; if (h < 0) h = 23; }
  if (/wieczor|po poludniu/.test(t) && h < 12) h += 12;
  return h <= 23 && m <= 59 ? { hour: h, minute: m } : null;
}
const hhmm = (h, m) => `${h}:${String(m).padStart(2, '0')}`;
export const alarmDate = ({ hour, minute, tomorrow }, now = new Date()) => {
  const d = addDays(now, tomorrow ? 1 : 0); d.setHours(hour, minute, 0, 0);
  return d <= now ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, hour, minute) : d;
};

export default {
  name: 'budzik',
  description: isNative ? 'Ustawia budzik w systemowej aplikacji Zegar telefonu na najbliższe wystąpienie tej godziny.' : 'Ustawia budzik, który zadzwoni tylko przy otwartej aplikacji.',
  inputSchema: { type: 'object', properties: { hour: { type: 'integer' }, minute: { type: 'integer' }, tomorrow: { type: 'boolean' }, label: { type: 'string' } }, required: ['hour', 'minute'], additionalProperties: false },
  match(text) {
    const t = norm(text);
    if (/budzik|budziki/.test(t) && /(wylacz|usun|anuluj|skasuj)/.test(t)) return { action: 'cancel' };
    if (/(jakie|pokaz|sprawdz|czy mam)\b.*budzik/.test(t)) return { action: 'list' };
    if (!/budzik|obudz|zbudz/.test(t)) return null;
    const rel = t.match(/\bza (?:(\d+) )?(min\w*|godz\w*|kwadrans|pol godziny)/);
    if (rel) { const at = new Date(Date.now() + 6e4 * (rel[2] === 'kwadrans' ? 15 : rel[2].startsWith('pol') ? 30 : Number(rel[1] ?? 1) * (rel[2].startsWith('g') ? 60 : 1))); return { hour: at.getHours(), minute: at.getMinutes(), tomorrow: localDate(at) !== localDate(new Date()) }; }
    const time = parseTime(text);
    if (!time) return { action: 'ask' };
    const n = dayOffset(text);
    return n > 1 ? { action: 'far' } : { ...time, tomorrow: n === 1 };
  },
  async run({ action, hour, minute = 0, tomorrow, label }, ctx) {
    if (action === 'ask') return { say: 'Na którą godzinę ustawić budzik?' };
    if (action === 'far') return { say: 'Budzik mogę ustawić najdalej na jutro.' };
    if (isNative) {
      if (action) { await Assistant.showAlarms(); return { say: 'Otwieram budziki w telefonie.' }; }
      const at = alarmDate({ hour, minute, tomorrow });
      if (at - Date.now() > 864e5) return { say: `Zegar w telefonie zadzwoniłby już dziś o ${hhmm(hour, minute)}. Poproś mnie o to jeszcze raz po tej godzinie.` };
      await Assistant.setAlarm({ hour, minute, label: label ?? '' });
      return { say: `Budzik ustawiony na ${hhmm(hour, minute)}.`, gesture: 'nod' };
    }
    const alarms = store.get('alarms', []);
    if (action === 'cancel') { store.set('alarms', []); return { say: alarms.length ? 'Budziki wyłączone.' : 'Nie masz ustawionych budzików.' }; }
    if (action === 'list') return { say: alarms.length ? `Masz budziki: ${alarms.map(a => hhmm(new Date(a.at).getHours(), new Date(a.at).getMinutes())).join(', ')}.` : 'Nie masz ustawionych budzików.' };
    const at = alarmDate({ hour, minute, tomorrow });
    store.set('alarms', [...alarms, { at: at.getTime(), label }]); ctx.keepAwake();
    return { say: `Budzik na ${hhmm(hour, minute)}${localDate(at) === localDate(new Date()) ? '' : ' jutro'}. Zadzwonię tylko, jeśli zostawisz mnie otwartego na ekranie.`, gesture: 'nod' };
  },
};

// Budziki w przeglądarce: sprawdzane co kilka sekund.
export function watchAlarms(ring) {
  setInterval(() => {
    const all = store.get('alarms', []), now = Date.now(), due = all.filter(a => a.at <= now);
    if (!due.length) return;
    store.set('alarms', all.filter(a => a.at > now));
    const fresh = due.filter(a => now - a.at < 10 * 6e4);
    if (fresh.length) ring(fresh[0].label ? `Budzik: ${fresh[0].label}!` : 'Pobudka! Dzwoni budzik.');
  }, 3000);
}
