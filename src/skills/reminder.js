import { norm, dayOffset, addDays, localDate, plural } from './util.js';
import { parseTime } from './alarm.js';
import { isNative, desktop } from '../native.js';
import { addReminder, removeReminder, upcoming } from '../reminders.js';
import { allNotes, titleOf } from '../notes-store.js';

const COUNT = { jedna: 1, jeden: 1, dwie: 2, dwa: 2, trzy: 3, cztery: 4, piec: 5, szesc: 6, siedem: 7, osiem: 8, dziesiec: 10, pietnascie: 15, dwadziescia: 20, trzydziesci: 30 };
const MONTHS = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'wrzesnia', 'pazdziernika', 'listopada', 'grudnia'];
const HOUR = 'pierwsz|drugi|trzeci|czwart|piat|szost|siodm|osm|dziewiat|dziesiat|jedenast|dwunast|trzynast|czternast|pietnast|szesnast|siedemnast|osiemnast|dziewietnast|dwudziest';
const REL = new RegExp(`\\bza (?:(\\d+|${Object.keys(COUNT).join('|')}) )?(kwadrans|pol godziny|min\\w*|godz\\w*|dni|dzien|tydzien|tygodni\\w*)\\b`);
const DAY = /\b(?:(?:we?) )?(?:najblizsz\w+ )?(?:pojutrze|jutro|dzisiaj|dzis|niedziele|poniedzialek|wtorek|srode|czwartek|piatek|sobote)\b/;
const DATE = new RegExp(`\\b(\\d{1,2}) (${MONTHS.join('|')})\\b`);
const TIME = new RegExp(`\\b(?:(?:o|na|przed) )(?:godz\\w* )?(?:\\d{1,2}(?:[:.]\\d{2})?(?!\\d| ?(?:min|sek|zl|dni|proc))|wpol do (?:\\d{1,2}|(?:${HOUR})\\w*)|(?:${HOUR})(?:ej|iej)(?: (?:pierwszej|drugiej|trzeciej))?(?: (?:pietnascie|trzydziesci|czterdziesci piec))?)(?: (?:rano|wieczorem|po poludniu))?\\b|\\bw poludnie\\b`);
const PART = /\b(?:rano|wieczorem|po poludniu)\b/;
const PARTS = { rano: 9, wieczorem: 19, 'po poludniu': 15 };

const cleanLabel = s => s.replace(/\s+/g, ' ').replace(/\s+([,.:])/g, '$1').replace(/^[\s,.:]+/, '').replace(/^(żebym|żeby|aby|że|bym|by)\s+/i, '').replace(/[\s,.]+$/, '');
// "Przypomnij mi w piątek o 10 zadzwonić" -> { at, text } albo { action: 'ask' }
export function parseReminder(raw, now = new Date()) {
  const text = raw.normalize('NFC').replace(/[?!„”"]/g, ' ').replace(/\s+/g, ' ').trim(), t = norm(text);
  const lead = t.match(/^(?:(?:miko|hej|prosze)[, ]+)*(?:(?:przypomnij|przypomnisz)(?: mi| nam)?(?: prosze)?|(?:ustaw|dodaj|zrob)(?: mi)? (?:przypomnienie|przypominajke))[,:]?/);
  if (!lead || t.length !== text.length) return null;
  const cut = [[0, lead[0].length]], from = lead[0].length;
  const take = re => { const m = t.slice(from).match(re); if (!m) return null; cut.push([m.index + from, m.index + from + m[0].length]); return m; };
  let at = null, vague = false;
  const rel = take(REL);
  const amount = rel ? Number(COUNT[rel[1]] ?? rel[1] ?? 1) : 0, unit = rel?.[2] ?? '';
  if (/^(kwadrans|pol|min|godz)/.test(unit)) at = new Date(now.getTime() + 6e4 * (unit === 'kwadrans' ? 15 : unit.startsWith('pol') ? 30 : unit.startsWith('min') ? amount : amount * 60));
  else {
    const time = take(TIME), part = time ? null : take(PART), date = rel ? null : take(DATE), day = rel || date ? null : take(DAY);
    const clock = time ? parseTime(time[0].replace(/^w poludnie$/, 'poludnie').replace(/^przed /, 'o ')) : part ? { hour: PARTS[part[0]], minute: 0 } : null;
    if (time && !clock) return { action: 'ask' };
    if (rel || date || day || clock) {
      const { hour, minute } = clock ?? { hour: 9, minute: 0 }; vague = !clock;
      if (date) {
        const month = MONTHS.indexOf(date[2]), make = y => new Date(y, month, Number(date[1]), hour, minute);
        at = make(now.getFullYear()); if (at.getMonth() !== month) return { action: 'ask' };
        if (at <= now) at = make(now.getFullYear() + 1);
      } else {
        const n = rel ? amount * (unit.startsWith('ty') ? 7 : 1) : day ? dayOffset(day[0], now) : 0;
        at = addDays(now, n); at.setHours(hour, minute, 0, 0);
        if (at <= now) { if (day) return { action: 'past' }; at = addDays(at, 1); at.setHours(hour, minute, 0, 0); }
      }
    }
  }
  if (!at && /^[, ]*(kto|co|jak|gdzie|kiedy|ile|jaki|czy)\b/.test(t.slice(from))) return null; // pytanie, nie przypomnienie
  let label = '', i = 0;
  for (const [a, b] of cut.sort((x, y) => x[0] - y[0])) { label += `${text.slice(i, a)} `; i = b; }
  label = cleanLabel(label + text.slice(i));
  if (!at) return { action: 'ask', text: label };
  return { at: `${localDate(at)}T${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`, text: label, ...(vague ? { vague } : {}) };
}
export const when = ms => {
  const d = new Date(ms), days = Math.round((addDays(d, 0) - addDays(new Date(), 0)) / 864e5);
  const day = days === 0 ? 'dziś' : days === 1 ? 'jutro' : days === 2 ? 'pojutrze' : new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  return `${day} o ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// ---- cykliczne: "codziennie o 8 i 20", "w każdy poniedziałek o 9", "co 8 godzin", "co miesiąc 10"
const D = 'poniedzialek|poniedzialki|wtorek|wtorki|srode|srody|czwartek|czwartki|piatek|piatki|sobote|soboty|niedziele';
const DAYNO = [['niedz', 0], ['poniedz', 1], ['wtor', 2], ['srod', 3], ['czwart', 4], ['piat', 5], ['sobot', 6]];
const ITEM = `(?:\\d{1,2}(?:[:.]\\d{2})?(?!\\d| ?(?:min|sek|zl|dni|proc|godz|tab|kap|mg|ml))|(?:${HOUR})(?:ej|iej)(?: (?:pietnascie|trzydziesci|czterdziesci piec))?)(?: (?:rano|wieczorem|po poludniu))?`;
const TIMES = new RegExp(`\\bo (?:godz\\w* )?${ITEM}(?:(?:, i|,| i| oraz)(?: o)? ${ITEM})*(?=[ ,.]|$)`);
const PARTLIST = /\b(?:rano|w poludnie|po poludniu|wieczorem)(?:(?:, i|,| i| oraz) (?:rano|w poludnie|po poludniu|wieczorem))*\b/;
const PARTTIME = { rano: '08:00', 'w poludnie': '12:00', 'po poludniu': '15:00', wieczorem: '20:00' };
const pad = ({ hour, minute }) => `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

export function parseRepeat(raw, now = new Date()) {
  const text = raw.normalize('NFC').replace(/[?!„”"]/g, ' ').replace(/\s+/g, ' ').trim(), t = norm(text);
  const lead = t.match(/^(?:(?:miko|hej|prosze)[, ]+)*(?:(przypominaj|przypomnij|przypomnisz)(?: mi| nam)?(?: prosze)?|(?:ustaw|dodaj|zrob)(?: mi)? (?:cykliczne |codzienne |stale )?(?:przypomnienie|przypominajke))[,:]?/);
  if (!lead || t.length !== text.length) return null;
  let rest = t; const cut = [[0, lead[0].length]];
  rest = ' '.repeat(lead[0].length) + t.slice(lead[0].length);
  const take = re => { const m = rest.match(re); if (!m) return null; cut.push([m.index, m.index + m[0].length]); rest = rest.slice(0, m.index) + '\u0001'.repeat(m[0].length) + rest.slice(m.index + m[0].length); return m; };
  if (/\bco (drugi|trzeci|dwa|trzy|\d+) (dzien|dni|tydzien|tygodni\w*|miesiac\w*)\b/.test(rest)) return { action: 'unsupported' };
  const repeat = {}; let found = /codzienne/.test(lead[0]);
  const hours = take(new RegExp(`\\bco (?:(\\d+|${Object.keys(COUNT).join('|')}) )?godzin\\w*\\b`));
  if (take(/\b(?:codziennie|co dzien|kazdego dnia)\b/)) found = true;
  else if (take(/\bw (?:kazdy dzien roboczy|dni robocze|dni powszednie)\b|\bod poniedzialku do piatku\b/)) { repeat.days = [1, 2, 3, 4, 5]; found = true; }
  else if (take(/\bw (?:kazdy )?weekend(?:y)?\b/)) { repeat.days = [6, 0]; found = true; }
  else {
    const month = take(/\bco miesiac(?: (\d{1,2})(?:[.]|-?go)?(?= |$|,))?|\b(?:kazdego )?(\d{1,2})(?:[.]|-?go)? (?:dnia )?(?:kazdego )?miesiaca\b/);
    const week = month ? null : take(new RegExp(`\\b(co tydzien )?(?:we? )?(kazd\\w+ )?((?:${D})(?:(?:, i|,| i| oraz) (?:we? )?(?:kazd\\w+ )?(?:${D}))*)\\b`));
    if (month) { repeat.monthday = Number(month[1] ?? month[2] ?? now.getDate()); found = true; if (repeat.monthday < 1 || repeat.monthday > 31) return { action: 'ask' }; }
    else if (week) { repeat.days = DAYNO.filter(([k]) => new RegExp(`\\b${k}`).test(week[3])).map(([, n]) => n); if (week[1] || week[2] || /ki\b|srody|soboty/.test(week[3])) found = true; }
    else if (/\bco tydzien\b/.test(rest)) { take(/\bco tydzien\b/); repeat.days = [now.getDay()]; found = true; }
  }
  if (!found && !hours && lead[1] !== 'przypominaj') return null;
  const at = take(TIMES), part = at ? null : take(PARTLIST);
  let times = at ? [...at[0].replace(/^o (?:godz\w* )?/, '').matchAll(new RegExp(ITEM, 'g'))].map(m => parseTime(`o ${m[0]}`)) : part ? part[0].match(/rano|w poludnie|po poludniu|wieczorem/g).map(p => PARTTIME[p]) : [];
  if (times.includes(null)) return { action: 'ask' };
  times = times.map(x => typeof x === 'string' ? x : pad(x));
  const vague = !times.length && !hours;
  if (hours) {
    const step = Number(COUNT[hours[1]] ?? hours[1] ?? 1); if (!step || 24 % step) return { action: 'unsupported' };
    const start = times[0] ? Number(times[0].slice(0, 2)) : (now.getHours() + 1) % 24, min = times[0]?.slice(3) ?? '00';
    times = Array.from({ length: 24 / step }, (_, i) => `${String((start + i * step) % 24).padStart(2, '0')}:${min}`);
  }
  if (!found && !hours && vague) return { action: 'ask' };
  if (vague) times = ['09:00'];
  let label = '', i = 0;
  for (const [a, b] of cut.sort((x, y) => x[0] - y[0])) { label += `${text.slice(i, a)} `; i = b; }
  label = cleanLabel(label + text.slice(i));
  return { repeat: { ...repeat, times: [...new Set(times)].sort() }, text: label, ...(vague ? { vague } : {}) };
}
const SHORT = ['niedziele', 'poniedziałki', 'wtorki', 'środy', 'czwartki', 'piątki', 'soboty'];
const and = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} i ${a.at(-1)}` : a[0];
export function describeRepeat({ times, days, monthday }) {
  const key = [...(days ?? [])].sort().join(''), hours = and([...times].sort().map(t => t.replace(/^0/, '')));
  const day = monthday ? `${monthday}. dnia miesiąca` : !key || key.length === 7 ? 'codziennie' : key === '12345' ? 'w dni robocze' : key === '06' ? 'w weekendy' : `${key[0] === '2' || (key === '02') ? 'we' : 'w'} ${and([...days].sort((a, b) => (a || 7) - (b || 7)).map(d => SHORT[d]))}`;
  return `${day} o ${hours}`;
}
export const describeReminder = r => r.repeat ? describeRepeat(r.repeat) : when(r.at);

export default {
  name: 'przypomnienia',
  direct: true, // gotowe polecenie wykonuje się od razu, bez pytania AI
  description: `Ustawia, pokazuje i kasuje przypomnienia, także cykliczne, na przykład o lekach. ${isNative ? 'Przychodzą jako powiadomienie telefonu.' : 'Działają tylko przy włączonej aplikacji.'}`,
  inputSchema: { type: 'object', properties: {
    action: { type: 'string', enum: ['add', 'list', 'clear'] }, text: { type: 'string', description: 'o czym przypomnieć; przy clear które usunąć' },
    at: { type: 'string', description: 'jednorazowe: czas lokalny RRRR-MM-DDTGG:MM' },
    times: { type: 'array', items: { type: 'string' }, description: 'cykliczne: godziny GG:MM' },
    days: { type: 'array', items: { type: 'integer' }, description: 'cykliczne: dni tygodnia, 0 to niedziela; brak oznacza codziennie' },
    calendar: { type: 'boolean', description: 'wpisz też do kalendarza, tylko na prośbę użytkownika' },
  }, required: ['action'], additionalProperties: false },
  match(text) {
    const t = norm(text).replace(/[.]$/, '');
    const del = t.match(/^(?:prosze )?(?:usun|skasuj|anuluj|wyczysc)\b (?:(wszystkie|moje) )?(?:przypomn|przypomin)\w*(?: (?:o |na )?(.+))?$/);
    if (del) return del[2] ? { action: 'clear', text: del[2] } : { action: 'clear', all: /przypomnienia|przypominajki/.test(t) };
    if (/^(prosze )?(otworz )?(moje )?(przypomnienia|przypominajki)$/.test(t)) return { action: 'open' };
    if (/^(prosze )?(pokaz|jakie|przeczytaj|czy mam|sprawdz)\b.*(przypomn|przypomin)/.test(t)) return { action: 'list' };
    // „…i dodaj do kalendarza”
    const plain = text.replace(/[\s,]*(?:\bi\s+)?(?:(?:dodaj|wpisz|zapisz)\s+)?(?:to\s+)?(?:też\s+|także\s+)?(?:do|w)\s+kalendarz(?:a|u)[.!]?$/iu, ''), r = parseRepeat(plain) ?? parseReminder(plain);
    return r && plain !== text ? { ...r, calendar: true } : r;
  },
  async run({ action = 'add', at, text = '', vague, repeat, times, days, all, calendar }, ctx) {
    const mine = upcoming();
    if (action === 'open') { ctx.openReminders?.(); return { say: 'Oto Twoje przypomnienia.' }; }
    if (action === 'unsupported') return { say: 'Takiego odstępu nie umiem. Mogę przypominać codziennie, w wybrane dni tygodnia, co miesiąc albo co 2, 3, 4, 6, 8 lub 12 godzin.' };
    if (action === 'ask') return { say: 'Powiedz mi też, kiedy. Na przykład: przypomnij mi jutro o 10 zadzwonić do klienta.' };
    if (action === 'past') return { say: 'Ta godzina już dziś minęła. Podaj późniejszą albo inny dzień.' };
    if (action === 'clear') {
      if (!mine.length) return { say: 'Nie masz przypomnień.' };
      const stem = w => norm(w).split(' ').filter(x => x.length > 2).map(x => x.slice(0, Math.max(3, x.length - 2)));
      const hit = text ? mine.filter(r => stem(text).every(w => norm(r.text).includes(w))) : all || mine.length === 1 ? mine : null;
      if (!hit) return { say: `Które usunąć? Masz: ${mine.map(r => r.text).join('; ')}.` };
      if (!hit.length) return { say: 'Nie mam takiego przypomnienia.' };
      for (const r of hit) await removeReminder(r.id);
      return { say: hit.length === mine.length && !text ? 'Wszystkie przypomnienia usunięte.' : `Usunąłem: ${hit.map(r => r.text).join('; ')}.` };
    }
    if (action === 'list') return { say: mine.length ? `Masz ${mine.length} ${plural(mine.length, 'przypomnienie', 'przypomnienia', 'przypomnień')}: ${mine.map(r => `${describeReminder(r)}, ${r.text}`).join('; ')}.` : 'Nie masz żadnych przypomnień.', data: mine.map(r => ({ kiedy: describeReminder(r), tekst: r.text })) };
    if (!repeat && times?.length) repeat = { times, ...(days?.length ? { days } : {}) };
    if (repeat && !repeat.times.every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) return { say: 'Nie rozumiem tych godzin.' };
    const ms = repeat ? null : new Date(at).getTime();
    if (!repeat && !(ms > Date.now())) return { say: 'Nie mogę ustawić przypomnienia na czas, który już minął.' };
    // "o tej notatce", "o ostatniej ofercie": przypięte do najnowszego wpisu w notatniku
    const about = norm(text).match(/^(?:o )?(?:(?:tej|ostatniej|ta|ostatnia) )?(notat\w+|ofer\w+)$/);
    const note = about && allNotes().filter(n => (n.kind === 'oferta') === about[1].startsWith('ofer')).at(-1);
    if (note) text = titleOf(note);
    await addReminder({ at: ms, repeat, text: text || 'miałem Ci o czymś przypomnieć', noteId: note?.id }); ctx.keepAwake?.();
    let links = [], extra = '';
    if (calendar) try { links = await (await import('./event.js')).reminderToCalendar({ text: text || 'Przypomnienie', at: ms, repeat }); extra = links.length ? ' Do kalendarza zapiszesz je z linku.' : ' Jest też w kalendarzu.'; } catch (e) { console.warn(e); extra = ` Nie wpisałem do kalendarza: ${e.message}`; }
    const label = text ? `${/^(o|do|w|na) /i.test(text) ? ' ' : ': '}${text}` : '';
    return { say: `${repeat ? `Będę przypominać ${describeRepeat(repeat)}` : `Przypomnę ${when(ms)}`}${label}.${vague ? ' Bez podanej godziny wybrałem dziewiątą.' : ''}${isNative ? '' : desktop ? ' Nie wyłączaj mnie, mogę siedzieć schowany przy zegarze.' : ' Zadziała tylko, gdy będę otwarty.'}${extra}`, links, gesture: 'nod' };
  },
};
