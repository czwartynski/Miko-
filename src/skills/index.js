import { spokenTime } from './clock.js';
// Rejestr umiejętności. Nowa umiejętność = nowy plik + jeden wpis tutaj:
//   name, description, inputSchema  -> tak widzi ją Claude (narzędzie)
//   match(text) -> dane wejściowe albo null (szybka ścieżka, działa bez AI)
//   direct: true albo (input) => bool   gotowe polecenie wykonywane bez AI, nawet gdy jest długie
//   run(input, ctx) -> { say, data?, links?, gesture? }
import time from './time.js';
import weather from './weather.js';
import calendar from './calendar.js';
import calculator from './calculator.js';
import currency from './currency.js';
import alarm from './alarm.js';
import news from './news.js';
import timer from './timer.js';
import notes from './notes.js';
import wiki from './wiki.js';
import lists from './lists.js';
import units from './units.js';
import open from './open.js';
import briefing from './briefing.js';
import move from './move.js';
import reminder from './reminder.js';
import topics from './topics.js';
import solve from './solve.js';
import translate from './translate.js';
import event from './event.js';
import clients from './clients.js';
import phone from './phone.js';
import office from './office.js';
import dates from './dates.js';
import bits from './bits.js';
import security from './security.js';
import capitals from './capitals.js';
import quiet from './quiet.js';
import control from './control.js';
import expense from './expense.js';
import morning from './morning.js';
import important from './important.js';
import work from './work.js';
import find from './find.js';
import place from './place.js';
import offers from './offers.js';
import habit from './habit.js';
import bills from './bills.js';
import meds from './meds.js';
import car from './car.js';
import meeting from './meeting.js';
import home from './home.js';
import gift from './gift.js';
import warranty from './warranty.js';
import weekly from './weekly.js';
import { correct, variants } from './phrases.js';
import { remember, recalled } from './memory.js';
import smalltalk from './smalltalk.js';

export const skills = [quiet, control, home, place, work, car, meds, bills, expense, weekly, morning, find, offers, habit, warranty, gift, important, remember, security, phone, office, clients, dates, bits, meeting, event, translate, reminder, topics, briefing, time, weather, calendar, solve, calculator, currency, alarm, timer, lists, notes, units, recalled, open, capitals, news, wiki, move, smalltalk];
const exact = text => skills.map(skill => ({ skill, input: skill.match(text) })).filter(m => m.input);
// Najpierw dosłownie, a gdy nikt nie rozumie, zdanie zamienione na prostsze (phrases.js).
export function findSkills(said) {
  const text = spokenTime(said);
  // „Zapisz notatkę: jutro ma padać” to notatka, a nie pytanie o pogodę.
  if (/^(?:zapisz|dodaj|zanotuj|zrób|nowa)(?: mi| sobie)? (?:notatk[ęa]|(?:w|do) kategori[ię])(?=[\s:,])/iu.test(text)) { const input = notes.match(text); if (input?.action === 'add') return [{ skill: notes, input }]; }
  const better = text.length < 200 ? correct(text) : null; if (better) { const m = exact(better); if (m.length) return m; }
  const found = exact(text); if (found.length || text.length > 200) return found;
  for (const v of variants(text)) { const m = exact(v); if (m.length && !(m[0].skill.name === 'wikipedia' && v.startsWith('znajdź'))) return m; } return found;
}
