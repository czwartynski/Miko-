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
  label = (label + text.slice(i)).replace(/\s+/g, ' ').replace(/\s+([,.:])/g, '$1').replace(/^[\s,.:]+/, '').replace(/^(żebym|żeby|aby|że|bym|by)\s+/i, '').replace(/[\s,.]+$/, '');
  if (!at) return { action: 'ask', text: label };
  return { at: `${localDate(at)}T${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`, text: label, ...(vague ? { vague } : {}) };
}
export const when = ms => {
  const d = new Date(ms), days = Math.round((addDays(d, 0) - addDays(new Date(), 0)) / 864e5);
  const day = days === 0 ? 'dziś' : days === 1 ? 'jutro' : days === 2 ? 'pojutrze' : new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  return `${day} o ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export default {
  name: 'przypomnienia',
  direct: true, // gotowe polecenie wykonuje się od razu, bez pytania AI
  description: isNative ? 'Ustawia, pokazuje i kasuje przypomnienia, które przyjdą jako powiadomienie telefonu.' : 'Ustawia, pokazuje i kasuje przypomnienia. Zadziałają tylko przy włączonej aplikacji.',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'list', 'clear'] }, text: { type: 'string', description: 'o czym przypomnieć' }, at: { type: 'string', description: 'czas lokalny, format RRRR-MM-DDTGG:MM' } }, required: ['action'], additionalProperties: false },
  match(text) {
    const t = norm(text);
    if (/^(prosze )?(usun|skasuj|anuluj|wyczysc)\b.*(przypomn|przypomin)/.test(t)) return { action: 'clear' };
    if (/^(prosze )?(pokaz|jakie|przeczytaj|czy mam|sprawdz)\b.*(przypomn|przypomin)/.test(t)) return { action: 'list' };
    return parseReminder(text);
  },
  async run({ action = 'add', at, text = '', vague }, ctx) {
    const mine = upcoming();
    if (action === 'ask') return { say: 'Powiedz mi też, kiedy. Na przykład: przypomnij mi jutro o 10 zadzwonić do klienta.' };
    if (action === 'past') return { say: 'Ta godzina już dziś minęła. Podaj późniejszą albo inny dzień.' };
    if (action === 'clear') { for (const r of mine) await removeReminder(r.id); return { say: mine.length ? 'Wszystkie przypomnienia usunięte.' : 'Nie masz przypomnień.' }; }
    if (action === 'list') return { say: mine.length ? `Masz ${mine.length} ${plural(mine.length, 'przypomnienie', 'przypomnienia', 'przypomnień')}: ${mine.map(r => `${when(r.at)}, ${r.text}`).join('; ')}.` : 'Nie masz żadnych przypomnień.', data: mine.map(r => ({ kiedy: when(r.at), tekst: r.text })) };
    const ms = new Date(at).getTime();
    if (!(ms > Date.now())) return { say: 'Nie mogę ustawić przypomnienia na czas, który już minął.' };
    // "o tej notatce", "o ostatniej ofercie": przypięte do najnowszego wpisu w notatniku
    const about = norm(text).match(/^(?:o )?(?:(?:tej|ostatniej|ta|ostatnia) )?(notat\w+|ofer\w+)$/);
    const note = about && allNotes().filter(n => (n.kind === 'oferta') === about[1].startsWith('ofer')).at(-1);
    if (note) text = titleOf(note);
    await addReminder({ at: ms, text: text || 'miałem Ci o czymś przypomnieć', noteId: note?.id }); ctx.keepAwake?.();
    const label = text ? `${/^(o|do|w|na) /i.test(text) ? ' ' : ': '}${text}` : '';
    return { say: `Przypomnę ${when(ms)}${label}.${vague ? ' Bez podanej godziny wybrałem dziewiątą.' : ''}${isNative ? '' : desktop ? ' Nie wyłączaj mnie, mogę siedzieć schowany przy zegarze.' : ' Zadziała tylko, gdy będę otwarty.'}`, gesture: 'nod' };
  },
};
