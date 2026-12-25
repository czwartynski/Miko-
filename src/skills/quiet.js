// „Nie przeszkadzaj do 14”, „Koniec ciszy”, „Co mnie ominęło?”. Bez AI.
import { missed, quietOn, startQuiet, stopQuiet, tellMissed } from '../quiet.js';
import { upcomingEvents, meetingsOn } from '../meetings.js';
import { addDays, core, plural } from './util.js';
import { parseTime } from './alarm.js';
const ON = /^(?:(?:wlacz |ustaw )?(?:tryb )?nie przeszkadza[jc]\w*(?: mi)?|(?:prosze )?nie dzwon(?: do mnie)?|(?:wlacz |ustaw |chce )?(?:cisza|cisze|cicho|spokoj|tryb cichy|tryb ciszy)|daj(?: mi)? spokoj)(?= |$)(.*)$/;
const NUM = { jedna: 1, dwie: 2, trzy: 3, cztery: 4, piec: 5, szesc: 6, osiem: 8 }, MAX = 3 * 864e5;
// Koniec ciszy z tekstu po poleceniu; null, gdy nie podano, undefined, gdy to coś innego.
export function parseUntil(rest, now = new Date()) {
  const t = rest.trim().replace(/^(teraz|prosze)\s*/, ''); if (!t) return null;
  const len = t.match(/^(?:przez |na )?(?:(?!pol |poltorej )(\d+|\p{L}+) )?(min\w*|godz\w*|kwadrans|pol godziny|poltorej godziny)$/u);
  if (len) { const n = len[1] ? NUM[len[1]] ?? Number(len[1]) : 1; if (!(n > 0)) return undefined; return now.getTime() + 6e4 * (len[2] === 'kwadrans' ? 15 : len[2].startsWith('pol ') ? 30 : len[2].startsWith('polt') ? 90 : n * (len[2].startsWith('g') ? 60 : 1)); }
  const at = (d, h, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime(), soon = (h, m = 0) => at(now, h, m) > now ? at(now, h, m) : at(addDays(now, 1), h, m);
  if (/^do (rana|jutra|jutra rana|jutra do rana)$/.test(t)) return t === 'do rana' ? soon(7) : at(addDays(now, 1), 7); if (/^do (wieczora)$/.test(t)) return soon(18); if (/^do (poludnia)$/.test(t)) return soon(12); if (/^(do )?(konca dnia|polnocy|dzis|dzisiaj)$/.test(t)) return at(addDays(now, 1), 0);
  const c = t.match(/^do (?:jutra (?:do )?)?(?:godz\w* )?(.+)$/), p = c && parseTime(`o ${c[1]}`); if (!p) return undefined;
  if (/jutr/.test(t)) return at(addDays(now, 1), p.hour, p.minute);
  const both = p.hour < 12 && p.hour > 0 && !/rano/.test(t) ? [p.hour, p.hour + 12] : [p.hour]; return Math.min(...both.map(h => soon(h, p.minute))); // „do 2” po południu to 14:00
}
const say = at => { const d = new Date(at), far = d.toDateString() !== new Date().toDateString(); return `${far ? 'jutra, ' : ''}${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const untilText = say;
export default {
  name: 'nie_przeszkadzaj', local: true, direct: true,
  description: 'Cisza: Miko nie odzywa się z przypomnieniami do podanej godziny.', inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  match(text, now = new Date()) {
    const t = core(text);
    if (/^(co|cos) (mnie )?(dzis |dzisiaj )?ominelo( mnie)?$|^co (przegapil[ae]m|sie dzialo|bylo) (w czasie|podczas) ciszy$|^co przegapil[ae]m$/.test(t)) return { do: 'missed' };
    if (/^(wylacz|zakoncz|skoncz|koniec|przerwij|anuluj) (tryb )?(nie przeszkadza[jc]\w*|cisz[ea]|ciszy|spokoj|tryb cichy)$|^(mozesz|moge) (juz )?(mi )?przeszkadzac$|^(juz )?(mi )?(juz )?(przeszkadzac|dzwonic)$|^(juz )?mozesz (juz )?dzwonic$/.test(t) || /^(?:juz )?przeszkadzaj$/.test(t)) return { do: 'off' };
    if (/^do kiedy (jest |trwa |masz )?(cisza|nie przeszkadzasz)$|^czy jest cisza$/.test(t)) return { do: 'state' };
    const m = t.match(ON); if (!m || /^(cicho|cisza|spokoj)$/.test(t)) return null; const until = parseUntil(m[1], now); return until === undefined ? null : { do: 'on', until };
  },
  async run(i, ctx) {
    if (i.do === 'missed') { const m = missed(); return m ? { say: tellMissed(m), picks: m.items.some(x => !x.meeting) ? [{ label: 'Pokaż przypomnienia', run: () => ctx.openReminders?.() }] : [] } : { say: 'Nie było ostatnio ciszy, więc nic Cię nie ominęło.' }; }
    if (i.do === 'state') { const q = quietOn(); return { say: q ? `Nie przeszkadzam do ${say(q.until)}.` : 'Teraz nie ma ciszy. Przypominam normalnie.' }; }
    if (i.do === 'off') { if (!quietOn()) return { say: 'Cisza nie jest włączona. Przypominam normalnie.' }; const m = await stopQuiet(); ctx.quietChanged?.(); return { say: `Koniec ciszy. ${tellMissed(m)}`, whole: true }; }
    const go = async until => {
      if (until - Date.now() > MAX) return { say: 'Cisza może trwać najwyżej trzy dni.' };
      let events = []; if (meetingsOn()) try { events = await upcomingEvents(3) ?? []; } catch (e) { console.warn(e); } // bez kalendarza milczą same przypomnienia
      await startQuiet(until, events); ctx.quietChanged?.();
      return { say: `Dobrze, nie przeszkadzam do ${say(until)}. Potem powiem, co Cię ominęło. O lekach przypomnę normalnie.`, gesture: 'nod', undo: async () => { await stopQuiet(); ctx.quietChanged?.(); return 'Cisza wyłączona.'; } };
    };
    if (i.until) return go(i.until); const h = n => ({ label: `${n === 1 ? 'Godzinę' : `${n} ${plural(n, 'godzinę', 'godziny', 'godzin')}`}`, run: async () => ctx.reply(await go(Date.now() + n * 36e5)) });
    return { say: 'Jak długo mam nie przeszkadzać?', picks: [h(1), h(2), h(4), { label: 'Do rana', run: async () => ctx.reply(await go(parseUntil('do rana'))) }] };
  },
};
