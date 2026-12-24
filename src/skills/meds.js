// „Mam 30 tabletek Euthyroxu”, „Dokupiłem 30 tabletek Euthyroxu”, „Ile zostało mi Euthyroxu?”, „Zapas leków”.
import { core, plural } from './util.js';
import { addPlan, allMeds, findMeds, line, lowMeds, putMed, refill } from '../meds.js';
import { allReminders } from '../reminders.js';
import { bestNames, nameScore } from '../names.js';
import { describeRepeat } from './reminder.js';
const UNIT = '(?:tablet\\p{L}*|kapsuł\\p{L}*|tabs\\p{L}*|pigułe\\p{L}*|pigułk\\p{L}*)';
// „30 tabletek Euthyroxu” zapisuję jako Euthyrox, „Metforminy” jako Metformina. Czego nie jestem pewien, zostawiam.
export const basic = s => s.replace(/^\p{L}+/u, w => /[^aeiouyąęó]u$/i.test(w) && w.length > 4 ? w.slice(0, -1) : /[nł]y$/i.test(w) && w.length > 5 ? `${w.slice(0, -1)}a` : w);
export default {
  name: 'zapas_lekow', local: true, direct: true, description: 'Zapas leków: set (name, count: ile tabletek jest teraz), add (dokupione), list.',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['set', 'add', 'list'] }, name: { type: 'string' }, count: { type: 'number' } }, required: ['action'], additionalProperties: false },
  match(raw) {
    const text = raw.normalize('NFC').replace(/[„”"]/g, '').trim().replace(/[.!?]+$/, ''), t = core(text);
    if (/^(otworz |moje |pokaz |stan )*(leki|zapas lekow|zapasy lekow|lekow|lista lekow)$/.test(t)) return { action: 'list', open: true };
    if (/^(ktore|jakie|czy) (mi )?(leki|jakies leki)( mi)? (sie )?(koncza|konczy)( sie)?$|^ile (mi )?(zostalo|mam)( mi)?( jeszcze)? lekow$/.test(t)) return { action: 'list' };
    const n = text.match(new RegExp(`^(?:(?:miko|proszę)[, ]+)*(mam|zostało mi|zostały mi|zostało|(?:do)?kupił[ae]m|dodaj|dolicz|dopisz)\\s+(?:jeszcze |teraz )?(\\d+(?:[.,]5)?)\\s+${UNIT}\\s+(?:leku )?(.+)$`, 'iu'));
    if (n) return n[3].split(' ').length > 4 || /\b(do list|na list)/i.test(n[3]) ? null : { action: /^(mam|zosta)/i.test(n[1]) ? 'set' : 'add', count: Number(n[2].replace(',', '.')), name: n[3].trim() };
    const q = text.match(new RegExp(`^(?:miko[, ]+)?(?:ile|na ile)(?: dni)? (?:mi |jeszcze |wystarczy |starczy |zostało |zostały |mam )*(?:${UNIT}\\s*)?(?:leku )?(.*)$`, 'iu')); if (q && q[1] && findMeds(q[1]).length && /zosta|mam|starczy/.test(t)) return { action: 'ask', name: q[1] };
    return null;
  },
  async run({ action, name = '', count, open }, ctx) {
    if (action === 'ask') return { say: `${findMeds(name).map(line).join('. ')}.` };
    if (action === 'list') { if (open) ctx.openMeds?.(); const all = allMeds(), low = lowMeds(); return all.length ? { say: low.length ? `Kończy się: ${low.map(line).join('; ')}.` : 'Leków masz na dłużej niż tydzień.', lines: all.map(line), data: all.map(line) } : { say: 'Nie masz zapisanych leków. Powiedz na przykład „Mam 30 tabletek Euthyroxu”.' }; }
    const old = findMeds(name); if (old.length > 1) return { say: `Który lek? ${old.map(m => m.name).join(', ')}.` };
    if (old.length) { const r = action === 'add' ? refill(old[0].id, count) : putMed({ ...old[0], count }); return { say: `Zapisałem. ${r.note || `${line(r.med)}.`}`, gesture: 'nod', undo: async () => { putMed(old[0]); return `Cofnięte. ${line(old[0])}.`; } }; }
    // Nowy lek: łączę go z istniejącym przypomnieniem albo pytam o porę.
    const rem = bestNames(name, allReminders().filter(r => r.repeat && nameScore(name, r.text) > 0), r => r.text), r = putMed({ name: basic(name), count, rem: rem.length === 1 ? rem[0].id : null });
    if (rem.length === 1) return { say: `Zapisałem. ${r.note || `${line(r.med)}.`} Będę odejmować po każdym „Zrobione”, ${describeRepeat(rem[0].repeat)}.`, gesture: 'nod' };
    const at = times => async () => { try { const p = await addPlan(r.med.name, times), x = putMed({ ...r.med, rem: p.id }); ctx.reply({ say: `Będę przypominać ${describeRepeat(p.repeat)}. ${x.note || `${line(x.med)}.`}`, gesture: 'nod' }); } catch (e) { ctx.reply({ say: e.message }); } };
    return { say: `Zapisałem: ${r.med.name}, ${count} ${plural(count, 'tabletka', 'tabletki', 'tabletek')}. Kiedy go bierzesz?`, picks: [{ label: 'Rano o 8', run: at(['08:00']) }, { label: 'Wieczorem o 20', run: at(['20:00']) }, { label: 'Rano i wieczorem', run: at(['08:00', '20:00']) }, { label: 'Inaczej', run: () => ctx.openMeds?.() }] };
  },
};
