// „Dodaj nawyk szklanka wody o 10”, „Odhacz szklankę wody”, „Jak mi idą nawyki?”.
import { core } from './util.js';
import { parseTime } from './alarm.js';
import { addHabit, allHabits, doneOn, streak, streakText } from '../habits.js';
import { removeReminder, tickHabit } from '../reminders.js';
import { bestNames } from '../names.js';
const find = q => bestNames(q, allHabits(), h => h.text);
export default {
  name: 'nawyki', local: true, direct: true, description: 'Codzienne nawyki z przypomnieniem i odhaczaniem: add (name, time GG:MM), done (name), list.',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'done', 'list'] }, name: { type: 'string' }, time: { type: 'string' } }, required: ['action'], additionalProperties: false },
  match(raw) {
    const text = raw.normalize('NFC').replace(/[.!?]+$/, '').trim(), t = core(text);
    const m = text.match(/^(?:(?:miko|proszę)[, ]+)*(?:dodaj|nowy|ustaw|zapisz|utwórz)(?: mi)?(?: nowy)? nawyk[: ,]+(.+)$/iu);
    if (m) { const at = m[1].match(/^(.*?)[ ,]*(?:codziennie )?(\bo (?:godz\p{L}* )?\d.*|\bo \p{L}+(?:ej|iej)\b.*|\brano|\bwieczorem|\bw południe)$/iu), p = at && (/^rano/i.test(at[2]) ? { hour: 8, minute: 0 } : /^wieczorem/i.test(at[2]) ? { hour: 20, minute: 0 } : /^w pol/i.test(core(at[2])) ? { hour: 12, minute: 0 } : parseTime(at[2])), name = (p ? at[1] : m[1]).replace(/[\s,]*codziennie$/i, '').trim(); return name ? { action: 'add', name, ...(p ? { time: `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}` } : {}) } : null; }
    if (/^(pokaz |otworz |moje )*nawyki$|^jak (mi )?(ida|idzie|stoja|wygladaja)( mi)?( moje| z)? nawyk/.test(t)) return { action: 'list', ...(/^jak/.test(t) ? {} : { open: true }) };
    const d = text.match(/^(?:odhacz|zrobiłem|zrobiłam|zaliczone|zrobione)[: ]+(?:nawyk[: ]+)?(.+)$/iu); return d && find(d[1]).length ? { action: 'done', name: d[1] } : null;
  },
  async run({ action, name = '', time, open }, ctx) {
    if (action === 'add') { const h = await addHabit(name, time ?? '09:00'); return { say: `Dodałem nawyk: ${h.text}. Codziennie przypomnę o ${h.repeat.times[0].replace(/^0/, '')}.`, gesture: 'nod', undo: async () => { await removeReminder(h.id); return 'Nawyk usunięty.'; } }; }
    if (action === 'done') { const h = find(name)[0]; if (!h) return { say: `Nie masz nawyku: ${name}.` }; tickHabit(h.id, true); return { say: `Super, ${h.text}: ${streakText(streak(allHabits().find(x => x.id === h.id)))}.`, gesture: 'cheer' }; }
    if (open) ctx.openHabits?.(); const all = allHabits(); if (!all.length) return { say: 'Nie masz jeszcze nawyków. Powiedz na przykład „Dodaj nawyk szklanka wody o 10”.' };
    const left = all.filter(h => !doneOn(h)); return { say: left.length ? `Na dziś zostało: ${left.map(h => h.text).join(', ')}.` : 'Wszystkie nawyki na dziś zrobione. Brawo!', lines: all.map(h => `${h.text}: ${streakText(streak(h))}`), data: all.map(h => ({ nawyk: h.text, dzis: doneOn(h), seria: streak(h) })) };
  },
};
