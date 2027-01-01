import { norm, addDays, localDate } from './util.js';
import { store } from '../settings.js';
import { desktop, isNative, Assistant } from '../native.js';
import { addReminder, nextAt, prevAt } from '../reminders.js';
import { describeRepeat, when } from './reminder.js';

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

// ---- dni, data i nazwa: „od poniedziałku do piątku”, „w każdą sobotę”, „5 stycznia”, „…, samolot”
const STEM = ['niedziel', 'poniedzial', 'wtor', 'srod', 'czwart', 'piat', 'sobo'], DAY = '(?:niedziel[aei]|poniedzial(?:ek|ki|ku)|wtor(?:ek|ki|ku)|srod[aey]|czwart(?:ek|ki|ku)|piat(?:ek|ki|ku)|sobot[aey])';
const MONTHS = ['styczn', 'lut', 'mar', 'kwie', 'maj', 'czerw', 'lip', 'sierp', 'wrze', 'pazdz', 'listop', 'grud'], DATE = /\b(\d{1,2})(?:[.]|-?go)? (stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|wrzesnia|pazdziernika|listopada|grudnia)\b/;
const EVERY = [0, 1, 2, 3, 4, 5, 6], dayNo = w => STEM.findIndex(s => w.startsWith(s));
export function parseDays(text) {
  const t = norm(text); if (/\bcodziennie\b|\bco dzien\b|\bkazdego dnia\b/.test(t)) return EVERY;
  if (/\bdni (?:robocze|powszednie|pracujace)\b|\bdzien (?:roboczy|powszedni)\b/.test(t)) return [1, 2, 3, 4, 5];
  const r = t.match(new RegExp(`\\bod (${DAY}) do (${DAY})\\b`)); if (r) { const out = [], end = dayNo(r[2]); for (let d = dayNo(r[1]); ; d = (d + 1) % 7) { out.push(d); if (d === end) return out; } }
  if (/\bweekend/.test(t)) return [6, 0];
  const all = [...new Set([...t.matchAll(new RegExp(`\\b${DAY}\\b`, 'g'))].map(m => dayNo(m[0])))]; if (!all.length) return null;
  return all.length > 1 || /\bkazd|\bco tydzien\b|\b(?:poniedzialki|wtorki|srody|czwartki|piatki|soboty)\b/.test(t) || /(?<!\p{L})niedziele(?!\p{L})/iu.test(text.normalize('NFC')) ? all : null;
}
// „piątą” to godzina, a „piątek” dzień, dlatego nie wystarcza sam początek słowa.
const nextDay = (t, now) => { if (/\bpojutrze\b/.test(t)) return 2; if (/\bjutr/.test(t)) return 1; const m = t.match(new RegExp(`\\b${DAY}\\b`)); return m ? (dayNo(m[0]) - now.getDay() + 7) % 7 || 7 : 0; };
function parseDate(t, now) {
  const m = t.match(DATE), n = t.match(/\bza (\d+) dni\b/); if (n) return localDate(addDays(now, Number(n[1]))); if (/\bza tydzien\b/.test(t)) return localDate(addDays(now, 7)); if (!m) return null;
  const month = MONTHS.findIndex(x => m[2].startsWith(x)), d = new Date(now.getFullYear(), month, Number(m[1])); if (d.getMonth() !== month) return null; if (d < addDays(now, 0)) d.setFullYear(d.getFullYear() + 1); return localDate(d);
}
// Nazwa to słowa po godzinie i dniach: „Budzik na 5:00, samolot”.
const CLOCK = `(?:godzin\\p{L}* )?(?:\\d{1,2}(?:[:.]\\d{2})?(?!\\d)|(?:wpol do )?(?:${ORD.filter(Boolean).join('|')})(?:iej|ej|ia|a)(?: (?:${ORD.filter(Boolean).join('|')})(?:iej|ej|ia|a))?(?: (?:pietnascie|trzydziesci|czterdziesci piec))?)`;
export function parseLabel(raw) {
  const text = raw.normalize('NFC').replace(/[?!„”"]/g, ' ').replace(/\s+/g, ' ').trim(), t = norm(text); if (t.length !== text.length) return '';
  let end = 0; for (const re of [new RegExp(`(?<!\\p{L})(?:o|na|od) ${CLOCK}`, 'gu'), /(?<!\d)\d{1,2}[:.]\d{2}(?!\d)/g, new RegExp(`\\b${DAY}\\b`, 'g'), /\b(?:codziennie|jutro|pojutrze|dzisiaj|dzis|rano|wieczorem|po poludniu|w poludnie|o polnocy|weekend\w*|robocze|powszednie|kazdego dnia|co dzien|co tydzien|dni|stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|wrzesnia|pazdziernika|listopada|grudnia)\b/g]) for (const m of t.matchAll(re)) end = Math.max(end, m.index + m[0].length);
  const rest = end ? text.slice(end).replace(/^[\s,.;:-]+/, '').replace(/^(?:(?:pod|z) nazwą|o nazwie|nazwij go|nazwa|opis|bo mam|bo)[\s:]+/iu, '').replace(/[\s,.]+$/, '') : '';
  return /^(?:prosze|miko|dobrze|dzieki|dziekuje|punkt|godzin\w*|z rana|tez|i|oraz)\b/.test(norm(rest)) || rest.length > 40 ? '' : rest && rest[0].toUpperCase() + rest.slice(1);
}

// ---- budziki na komputerze i w przeglądarce: { id, at } raz albo { id, repeat: { times, days } }, do tego label, off, snooze
let last = null; // ostatnio dzwoniący, dla „Jeszcze 10 minut”
export const allAlarms = () => store.get('alarms', []).map(a => ({ ...a, id: a.id ?? a.at }));
const save = list => { if (!store.set('alarms', list)) throw new Error('Nie mogę zapisać budzika.'); };
export const nextRing = (a, now = Date.now()) => a.off ? null : a.snooze > now ? a.snooze : a.repeat ? nextAt(a.repeat, now) : a.at;
export const onDay = t => /^(?:poniedziałek|wtorek|środa|czwartek|piątek|sobota|niedziela), /.test(t) ? `na ${t.replace(/^środa/, 'środę').replace(/^sobota/, 'sobotę').replace(/^niedziela/, 'niedzielę')}` : t; // „na sobotę, 2 stycznia o 9:00”
export const describeAlarm = a => a.repeat ? describeRepeat(a.repeat) : when(a.at);
export function addAlarm({ at, repeat, label }) { const now = Date.now(), a = { id: now * 10 + Math.floor(Math.random() * 10), made: now, ...(repeat ? { repeat } : { at }), ...(label ? { label } : {}) }; save([...allAlarms(), a]); return a; }
export const removeAlarm = id => save(allAlarms().filter(a => a.id !== id));
export function toggleAlarm(id, on) {
  const now = Date.now(); save(allAlarms().map(a => { if (a.id !== id) return a; const { snooze, off, ...r } = a; if (!on) return { ...r, off: true }; if (!r.repeat && r.at <= now) { const d = new Date(r.at); r.at = alarmDate({ hour: d.getHours(), minute: d.getMinutes() }).getTime(); } return { ...r, made: now }; }));
}
export function snoozeAlarm(a, minutes) { const snooze = Date.now() + minutes * 6e4, all = allAlarms(); save(all.some(x => x.id === a.id) ? all.map(x => x.id === a.id ? { ...x, snooze } : x) : [...all, { id: a.id, made: a.made, at: snooze, ...(a.label ? { label: a.label } : {}) }]); last = null; return snooze; }
export function dueAlarms(all, now) {
  const due = [], keep = []; for (const a of all) {
    if (a.off) { keep.push(a); continue; } const { snooze, ...r } = a;
    if (snooze && snooze <= now) { due.push({ a: r, at: snooze }); keep.push({ ...r, rang: now }); continue; }
    if (!a.repeat) { if (a.at <= now) due.push({ a, at: a.at }); else keep.push(a); continue; }
    const p = prevAt(a.repeat, now); if (p && p > (a.rang ?? a.made ?? now)) { due.push({ a: r, at: p }); keep.push({ ...r, rang: now }); } else keep.push(a);
  }
  return { due: due.filter(d => now - d.at < 6e5), keep, changed: due.length > 0 };
}
// Jedno miejsce dla głosu i okna. Zwraca opis albo { far } na telefonie, bo Zegar nie przyjmuje daty.
export async function makeAlarm({ hour, minute = 0, tomorrow, date, days, label = '' }) {
  const repeat = days?.length ? { times: [`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`], ...(days.length < 7 ? { days } : {}) } : null, at = date ? new Date(...date.split('-').map((x, i) => i === 1 ? x - 1 : Number(x)), hour, minute) : alarmDate({ hour, minute, tomorrow });
  if (!repeat && !(at > new Date())) throw new Error('Ta godzina już minęła. Podaj późniejszą.');
  if (isNative) { if (!repeat && at - Date.now() > 864e5) return { far: at }; await Assistant.setAlarm({ hour, minute, label, days: days ?? [] }); return { text: repeat ? describeRepeat(repeat) : when(at.getTime()) }; }
  const a = addAlarm({ at: at.getTime(), repeat, label }); return { text: describeAlarm(a), id: a.id };
}
const ONLY = desktop ? 'Zostaw mnie włączonego, mogę siedzieć schowany przy zegarze.' : 'Zadzwonię tylko, jeśli zostawisz mnie otwartego na ekranie.', EACH = ['w każdą niedzielę', 'w każdy poniedziałek', 'w każdy wtorek', 'w każdą środę', 'w każdy czwartek', 'w każdy piątek', 'w każdą sobotę'];

export default {
  name: 'budzik',
  description: isNative ? 'Ustawia budzik w systemowej aplikacji Zegar telefonu: jednorazowy na najbliższą dobę albo powtarzany w wybrane dni tygodnia.' : 'Ustawia budzik jednorazowy, także na wybraną datę, albo powtarzany w wybrane dni tygodnia. Dzwoni przy włączonym Miku.',
  inputSchema: { type: 'object', properties: { hour: { type: 'integer' }, minute: { type: 'integer' }, tomorrow: { type: 'boolean' }, date: { type: 'string', description: 'RRRR-MM-DD, gdy budzik ma zadzwonić raz w innym dniu' }, days: { type: 'array', items: { type: 'integer' }, description: 'dni powtarzania, 0 to niedziela' }, label: { type: 'string' } }, required: ['hour', 'minute'], additionalProperties: false },
  match(raw) {
    const text = raw.replace(/(?<![\d:.])(\d{1,2}) ([0-5]\d)(?!\d|\s*(?:min|sek|dni))/g, '$1:$2'), t = norm(text), nap = last && Date.now() - last.at < 9e5 && t.replace(/[.,]/g, '').match(/^(?:drzemka|(?:daj mi |poczekaj )?jeszcze (?:(\d+) minut\w*|chwil\w*|kwadrans|troche))$/);
    if (nap) return { action: 'snooze', minutes: Number(nap[1] ?? (/kwadrans/.test(t) ? 15 : 10)) };
    if (/budzik|budziki/.test(t) && /(wylacz|usun|anuluj|skasuj)/.test(t)) { const at = parseTime(text); return { action: 'cancel', ...(at ?? {}) }; }
    if (/^(?:(?:otworz|pokaz)(?: mi)? )?(?:moje )?budziki[.]?$|^(?:nowy|dodaj|ustaw) budzik[.]?$/.test(t)) return { action: 'open' };
    if (/(jakie|pokaz|sprawdz|czy mam|na ktora mam)\b.*budzik/.test(t)) return { action: 'list' };
    if (/\bnie (?:ustawiaj|nastawiaj|wlaczaj|dodawaj|rob|budz|obudz|chce|potrzebuj\w*)\b|\b(?:obudzil|zbudzil)/.test(t)) return null; // „Nie budź mnie o 7”, „Budzik mnie obudził o 6”
    if (!/budzik|obudz|zbudz|\bbudz (?:mnie|nas)\b|\bbudzic\b|^pobudka (?:we? |codziennie|od )/.test(t)) return null;
    if (/\bco (?:drugi|trzeci|dwa|trzy|\d+) (?:dzien|dni|tydzien|tygodni\w*)\b/.test(t)) return { action: 'unsupported' };
    const rel = t.match(/\bza (?:(\d+) )?(min\w*|godz\w*|kwadrans|pol godziny)/);
    if (rel) { const at = new Date(Date.now() + 6e4 * (rel[2] === 'kwadrans' ? 15 : rel[2].startsWith('pol') ? 30 : Number(rel[1] ?? 1) * (rel[2].startsWith('g') ? 60 : 1))); return { hour: at.getHours(), minute: at.getMinutes(), tomorrow: localDate(at) !== localDate(new Date()) }; }
    const now = new Date(), days = parseDays(text), date = days ? null : parseDate(t, now), time = parseTime(t.replace(DATE, ' ').replace(/\bza \d+ dni\b/, ' ')); if (!time) return /^(?:(?:miko|prosze)[, ]+)*(?:budzik|ustaw|nastaw|zrob|wlacz|dodaj|obudz|zbudz|budz|chce|potrzebuj|pobudka)/.test(t) ? { action: 'ask' } : null;
    const label = parseLabel(text), n = days || date ? null : nextDay(t, now), named = label ? { label } : {};
    if (days) return { ...time, days, ...named }; if (date) return { ...time, date, ...named };
    return n > 1 ? { ...time, date: localDate(addDays(now, n)), ...named } : { ...time, tomorrow: n === 1, ...named };
  },
  async run({ action, minutes, ...i }, ctx) {
    const { hour, minute = 0, label = '' } = i;
    if (action === 'ask') return { say: 'Na którą godzinę ustawić budzik?' };
    if (action === 'unsupported') return { say: 'Budzik mogę powtarzać codziennie albo w wybrane dni tygodnia.' };
    if (action === 'open') { ctx?.openAlarms?.(); return { say: 'Oto budziki.' }; }
    if (action === 'snooze') { if (!last) return { say: 'Żaden budzik teraz nie dzwoni.' }; const at = snoozeAlarm(last.a, minutes); ctx?.stopRing?.(); return { say: `Dobrze, zadzwonię ${when(at)}.` }; }
    if (action && isNative) { await Assistant.showAlarms(); return { say: action === 'cancel' ? 'Otwieram Zegar. Tam wyłączysz budzik.' : 'Otwieram budziki w telefonie.' }; }
    const all = action ? allAlarms() : [];
    if (action === 'cancel') {
      if (!all.length) return { say: 'Nie masz ustawionych budzików.' };
      const at = a => { const d = new Date(a.at); return a.repeat?.times[0] ?? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }, hit = hour === undefined ? all : all.filter(a => at(a) === `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
      if (!hit.length) return { say: `Nie mam budzika na ${hhmm(hour, minute)}.` };
      save(all.filter(a => !hit.includes(a))); return { say: hit.length === 1 ? `Usunąłem budzik: ${describeAlarm(hit[0])}.` : 'Budziki usunięte.', undo: () => { save([...allAlarms(), ...hit]); return 'Budzik przywrócony.'; } };
    }
    if (action === 'list') { const on = all.filter(a => !a.off); return { say: on.length ? `Masz budziki: ${on.map(a => `${describeAlarm(a)}${a.label ? `, ${a.label}` : ''}`).join('; ')}.` : 'Nie masz włączonych budzików.' }; }
    let r; try { r = await makeAlarm(i); } catch (e) { return { say: e.message }; }
    if (r.far) {
      const d = r.far.getDay(), weekly = EACH[d];
      return { say: `Zegar w telefonie nie przyjmuje daty od innych aplikacji, tylko dni tygodnia. Mogę ustawić budzik ${weekly} o ${hhmm(hour, minute)} albo zadzwonić raz jako przypomnienie ${onDay(when(r.far.getTime()))}.`, picks: [
        { label: weekly[0].toUpperCase() + weekly.slice(1), run: () => makeAlarm({ hour, minute, label, days: [d] }).then(x => ctx.reply({ say: `Budzik ustawiony ${x.text}. Wyłączysz go w Zegarze.` }), e => ctx.reply({ say: e.message })) },
        { label: 'Raz, jako przypomnienie', run: () => addReminder({ at: r.far.getTime(), text: label || 'Pobudka' }).then(() => ctx.reply({ say: `Przypomnienie ustawione ${onDay(when(r.far.getTime()))}.` }), e => ctx.reply({ say: e.message })) }] };
    }
    if (!isNative) ctx?.keepAwake?.();
    return { say: `Budzik ustawiony ${onDay(r.text)}${label ? `: ${label}` : ''}.${isNative ? '' : ` ${ONLY}`}`, gesture: 'nod', ...(r.id ? { undo: () => { removeAlarm(r.id); return 'Budzik usunięty.'; } } : {}) };
  },
};

// Budziki poza telefonem: sprawdzane co kilka sekund.
export function watchAlarms(ring) {
  setInterval(() => {
    const now = Date.now(), { due, keep, changed } = dueAlarms(allAlarms(), now); if (changed) store.set('alarms', keep); if (!due.length) return;
    const { a } = due[0]; last = { a, at: now }; ring(a.label ? `Budzik: ${a.label}` : 'Pobudka! Dzwoni budzik.', a);
  }, 3000);
}
