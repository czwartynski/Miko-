// Apteczka głosem: „Dodaj do apteczki ibuprofen, 20 tabletek, na ból głowy, ważny do maja 2027”, „Wziąłem ibuprofen”, „Co mam na ból głowy?”, „Co jest po terminie?”, „Mam 30 tabletek Euthyroxu”, „Dokupiłem 30 tabletek Euthyroxu”, „Ile zostało mi Euthyroxu?”, „Zapas leków”.
import { core, plural } from './util.js';
import { addPlan, allMeds, expText, findMeds, forUse, isOld, isSoon, line, lowMeds, parseExp, payFor, planMeds, planOf, putMed, refill, spent, takeNow } from '../meds.js';
import { money, removeExpense } from '../expenses.js';
import { allReminders } from '../reminders.js';
import { bestNames, nameScore } from '../names.js';
import { describeRepeat } from './reminder.js';
const UNIT = '(?:tablet\\p{L}*|kapsuł\\p{L}*|tabs\\p{L}*|pigułe\\p{L}*|pigułk\\p{L}*)';
// „30 tabletek Euthyroxu” zapisuję jako Euthyrox, „Metforminy” jako Metformina. Czego nie jestem pewien, zostawiam.
export const basic = s => s.replace(/^\p{L}+/u, w => /[^aeiouyąęó]u$/i.test(w) && w.length > 4 ? w.slice(0, -1) : /[nł]y$/i.test(w) && w.length > 5 ? `${w.slice(0, -1)}a` : w);
const COST = /[,\s]+(?:za|cena|po|kosztował\p{L}*)\s+(\d+(?:[.,]\d{1,2})?)\s*(?:zł\p{L}*|pln)(?!\p{L})/iu, plain = s => s.replace(/^[,\s]+|[,\s]+$/g, '');
// „ibuprofen, 20 tabletek, na ból głowy, ważny do maja 2027, za 15 zł” w dowolnej kolejności
export function parseItem(s) {
  const out = {}, cut = (re, f) => { const m = s.match(re); if (m && f(m) !== false) s = plain(s.replace(m[0], ' ').replace(/\s+/g, ' ')); };
  cut(COST, m => { out.cost = Number(m[1].replace(',', '.')); });
  cut(/[,\s]+(?:(?:z )?(?:dat[ąa] |termin\p{L}* )?ważn\p{L}*|termin)\s+(?:jest )?(?:do )?((?:końca )?(?:\d{1,2}[./-]\d{2,4}|\d{4}-\d\d|\p{L}+(?:\s+\d{4})?))/iu, m => { const e = parseExp(m[1]); if (!e) return false; out.exp = e; });
  cut(new RegExp(`(?:^|[,\\s]+)(\\d+(?:[.,]\\d+)?)\\s*(${UNIT}|ml|mililitr\\p{L}*|opakowa\\p{L}*|sztuk\\p{L}*)(?!\\p{L})`, 'iu'), m => { out.count = Number(m[1].replace(',', '.')); out.unit = /^m/i.test(m[2]) ? 'ml' : /^(op|sz)/i.test(m[2]) ? 'op' : 'tabl'; });
  cut(/[,\s]+(?:na|przeciw)\s+([^,]{3,60})/iu, m => { out.use = plain(m[1]); });
  const name = plain(s).replace(/^\p{L}+ę(?=\s|$)/u, w => `${w.slice(0, -1)}a`);
  return { ...out, name: out.use && /^(syrop|maść|krople|spray|lek|tabletki|żel|plastry|krem)$/iu.test(name) ? `${name} na ${out.use}` : name };
}
export default {
  name: 'zapas_lekow', local: true, direct: true, description: 'Domowa apteczka i zapas leków: set (name, count: ile jest teraz), add (dokupione), take (wzięte), list. Nie dobiera leków.',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['set', 'add', 'take', 'list'] }, name: { type: 'string' }, count: { type: 'number' } }, required: ['action'], additionalProperties: false },
  match(raw) {
    const text = raw.normalize('NFC').replace(/[„”"]/g, '').trim().replace(/[.!?]+$/, ''), t = core(text); let m;
    if (/^(otworz |moja |pokaz |sprawdz |stan )*(apteczke|apteczka|apteczki)$|^co (ja )?(mam|jest) w apteczce$|^(otworz|pokaz) domowa apteczke$/.test(t)) return { action: 'list', open: true };
    if (/^(ktore|jakie|co|czy)( mi)?( leki| lekarstwa| cos| mam)*( w apteczce)?( jest| sa| mam)?( juz)? (po terminie|przeterminowane|sie przeterminowalo|przeterminowalo sie|stracilo waznosc)( w apteczce)?$|^(przeterminowane|sprawdz waznosc) (leki|lekow)$|^(sprawdz|pokaz)( mi)? przeterminowane leki$/.test(t)) return { action: 'old' };
    if (/^ile (wydal\w+|kosztowaly( mnie)?) (na )?(leki|lekarstwa)$/.test(t)) return { action: 'spent' };
    if (m = t.match(/^(?:co |czy )?(?:ja )?(?:mam |jest )(cos |jakies leki |jakis lek |leki |lek )?(w apteczce )?(?:na|przeciw) (.+?)( w apteczce)?$/)) { const own = forUse(m[3]).length; if (own || m[2] || m[4] || /lek/.test(m[1] ?? '')) return { action: 'use', name: m[3] }; }
    if ((m = t.match(/^(?:jaki|jakie|ktory|ktore) leki? (?:mam )?(?:na|przeciw) (.+?)(?: mam)?(?: w apteczce)?$/)) && (forUse(m[1]).length || /apteczce$/.test(t))) return { action: 'use', name: m[1] };
    if (m = text.match(/^(?:dodaj|dopisz|włóż|wrzuć|zapisz)(?: mi)? (?:do|w) (?:domowej )?apteczk?c?[ie][:,]?\s+(.{2,})$/iu) ?? text.match(/^(?:dodaj|dopisz|włóż|wrzuć)(?: mi)? (.{2,}?) do (?:domowej )?apteczki$/iu)) return { action: 'new', ...parseItem(m[1]) };
    if ((m = text.match(new RegExp(`^(?:miko[, ]+)?(?:właśnie |już |dziś |dzisiaj )?(?:wzi[ąę]ł[ae]m|zażył[ae]m|połknęł[ae]m|połknąłem|łyknął[ae]m|łyknęłam)\\s+(?:(\\d+(?:[.,]5)?|jedną|dwie|trzy|pół)\\s+)?(?:${UNIT}\\s+|(?:\\d+ )?ml\\s+)?(?:lek(?:u)? )?(.+)$`, 'iu'))) && findMeds(m[2]).length) return { action: 'take', name: m[2], ...(m[1] ? { count: { jedną: 1, dwie: 2, trzy: 3, pół: .5 }[m[1].toLowerCase()] ?? Number(m[1].replace(',', '.')) } : {}) };
    if (/^(otworz |moje |pokaz |stan )*(leki|zapas lekow|zapasy lekow|lekow|lista lekow)$/.test(t)) return { action: 'list', open: true };
    if (/^(ktore|jakie|czy) (mi )?(leki|jakies leki)( mi)? (sie )?(koncza|konczy)( sie)?$|^ile (mi )?(zostalo|mam)( mi)?( jeszcze)? lekow$/.test(t)) return { action: 'list' };
    const paid = text.match(COST), bare = paid ? plain(text.replace(paid[0], ' ').replace(/\s+/g, ' ')) : text, cost = paid ? { cost: Number(paid[1].replace(',', '.')) } : {};
    const n = bare.match(new RegExp(`^(?:(?:miko|proszę)[, ]+)*(mam|zostało mi|zostały mi|zostało|(?:do)?kupił[ae]m|dodaj|dolicz|dopisz)\\s+(?:jeszcze |teraz )?(\\d+(?:[.,]5)?)\\s+${UNIT}\\s+(?:leku )?(.+)$`, 'iu'));
    if (n) return n[3].split(' ').length > 4 || /\b(do list|na list)/i.test(n[3]) ? null : { action: /^(mam|zosta)/i.test(n[1]) ? 'set' : 'add', count: Number(n[2].replace(',', '.')), name: n[3].trim(), ...cost };
    const q = text.match(new RegExp(`^(?:miko[, ]+)?(?:ile|na ile)(?: dni)? (?:mi |jeszcze |wystarczy |starczy |zostało |zostały |mam )*(?:${UNIT}\\s*)?(?:leku )?(.*)$`, 'iu')); if (q && q[1] && findMeds(q[1]).length && /zosta|mam|starczy/.test(t)) return { action: 'ask', name: q[1] };
    return null;
  },
  async run({ action, name = '', count, open, cost, unit, use, exp }, ctx) {
    const plan = () => planMeds().catch(console.warn), one = l => l.length > 1 ? { say: `Który lek? ${l.map(m => m.name).join(', ')}.` } : null;
    const pay = n => { if (!(cost > 0)) return { text: '', undo() {} }; const e = payFor(n, cost); return { text: ` Do wydatków: ${money(cost)}.`, undo: () => removeExpense(e.id) }; };
    if (action === 'spent') { const s = spent(); return { say: s.year ? `Na leki: ${s.month || '0 zł'} w tym miesiącu, ${s.year} w tym roku.` : 'Nie mam zapisanych wydatków na leki. Powiedz na przykład „Kupiłem 30 tabletek ibuprofenu za 15 zł”.' }; }
    if (action === 'old') { const old = allMeds().filter(m => isOld(m)), soon = allMeds().filter(m => isSoon(m)), none = allMeds().filter(m => !m.exp).length; return { say: [old.length ? `Po terminie: ${old.map(m => m.name).join(', ')}. Przeterminowane leki przyjmuje wiele aptek.` : allMeds().length ? 'Nic nie jest po terminie.' : 'Apteczka jest jeszcze pusta.', soon.length ? `Niedługo: ${soon.map(m => `${m.name}, ${expText(m)}`).join('; ')}.` : '', none ? `Bez daty ważności: ${none}.` : ''].filter(Boolean).join(' '), picks: [{ label: 'Otwórz apteczkę', run: () => ctx.openMeds?.() }] }; }
    if (action === 'use') { const all = forUse(name).filter(m => m.count > 0), ok = all.filter(m => !isOld(m)), old = all.filter(m => isOld(m)); return { say: ok.length ? `Według Twoich opisów pasuje: ${ok.map(m => `${line(m)} (${m.use})`).join('; ')}.${old.length ? ` Po terminie: ${old.map(m => m.name).join(', ')}.` : ''} Zanim weźmiesz, sprawdź ulotkę.` : old.length ? `Mam tylko po terminie: ${old.map(m => m.name).join(', ')}.` : 'Nie mam w apteczce nic z takim opisem.' }; }
    if (action === 'take') {
      const l = findMeds(name); if (!l.length) return { say: `Nie mam w apteczce: ${name}.` }; const ask = one(l); if (ask) return ask; const m = l[0], n = count ?? m.dose, go = () => { const r = takeNow(m.id, n); plan(); return { say: `Odjąłem. ${r.say}${isOld(m) ? ' Uwaga, ten lek jest po terminie ważności.' : ''}`, gesture: 'nod', undo: async () => { putMed(m); plan(); return `Cofnięte. ${line(m)}.`; } }; };
      if (planOf(m)) return { say: `${m.name} odejmuję, gdy przy przypomnieniu wybierzesz „Zrobione”. To była dodatkowa dawka?`, picks: [{ label: 'Tak, odejmij', run: () => ctx.reply(go()) }] }; if (!m.count) return { say: `${line(m)}. Jeśli masz nowe opakowanie, powiedz, ile kupiłeś.` }; return go();
    }
    if (action === 'new') {
      const same = findMeds(name); if (!name) { ctx.openMeds?.(); return { say: 'Wpisz nazwę i ile tego masz.' }; } if (same.length === 1 && count !== undefined) { const u = unit ?? 'tabl'; if (u !== (same[0].unit ?? 'tabl')) { ctx.openMeds?.({ edit: same[0].id }); return { say: `${same[0].name} jest już w apteczce, ale liczę go inaczej. Popraw go tutaj.` }; } const r = refill(same[0].id, count); if (use || exp) putMed({ ...r.med, use: use ?? r.med.use, exp: exp ?? r.med.exp }); const p = pay(r.med.name); plan(); return { say: `Doliczyłem. ${line(allMeds().find(m => m.id === r.med.id))}.${p.text}`, gesture: 'nod', undo: async () => { putMed({ ...same[0], use: same[0].use ?? '', exp: same[0].exp ?? '' }); p.undo(); plan(); return 'Cofnięte.'; } }; }
      const r = putMed({ name: basic(name), count: count ?? 1, unit: count === undefined ? 'op' : unit, use, exp, rem: null }), p = pay(r.med.name); plan();
      return { say: `W apteczce: ${line(r.med)}${r.med.use ? `, na ${r.med.use}` : ''}${r.med.exp && !isOld(r.med) && !isSoon(r.med) ? `, ${expText(r.med)}` : ''}.${p.text}${r.med.exp ? '' : ' Możesz dopisać datę ważności.'}`, gesture: 'nod', undo: async () => { const { removeMed } = await import('../meds.js'); removeMed(r.med.id); p.undo(); plan(); return 'Cofnięte.'; }, picks: [{ label: 'Uzupełnij', run: () => ctx.openMeds?.() }] };
    }
    if (action === 'ask') return { say: `${findMeds(name).map(line).join('. ')}.` };
    if (action === 'list') { if (open) ctx.openMeds?.(); const all = allMeds(), low = lowMeds(); return all.length ? { say: low.length ? `Kończy się: ${low.map(line).join('; ')}.` : all.some(m => isOld(m)) ? `W apteczce po terminie: ${all.filter(m => isOld(m)).map(m => m.name).join(', ')}.` : `W apteczce: ${all.length} ${plural(all.length, 'lek', 'leki', 'leków')}. Nic pilnego.`, lines: all.map(line), data: all.map(line) } : { say: 'Apteczka jest pusta. Powiedz na przykład „Dodaj do apteczki ibuprofen, 20 tabletek, na ból głowy”.' }; }
    const old = findMeds(name); if (old.length > 1) return { say: `Który lek? ${old.map(m => m.name).join(', ')}.` };
    if (old.length) { const r = action === 'add' ? refill(old[0].id, count) : putMed({ ...old[0], count }), p = pay(old[0].name); plan(); return { say: `Zapisałem. ${r.note || `${line(r.med)}.`}${p.text}`, gesture: 'nod', undo: async () => { putMed(old[0]); p.undo(); plan(); return `Cofnięte. ${line(old[0])}.`; } }; }
    // Nowy lek: łączę go z istniejącym przypomnieniem albo pytam o porę.
    const rem = bestNames(name, allReminders().filter(r => r.repeat && nameScore(name, r.text) > 0), r => r.text), r = putMed({ name: basic(name), count, rem: rem.length === 1 ? rem[0].id : null }), p = pay(r.med.name);
    if (rem.length === 1) return { say: `Zapisałem. ${r.note || `${line(r.med)}.`} Będę odejmować po każdym „Zrobione”, ${describeRepeat(rem[0].repeat)}.${p.text}`, gesture: 'nod' };
    const at = times => async () => { try { const p = await addPlan(r.med.name, times), x = putMed({ ...r.med, rem: p.id }); ctx.reply({ say: `Będę przypominać ${describeRepeat(p.repeat)}. ${x.note || `${line(x.med)}.`}`, gesture: 'nod' }); } catch (e) { ctx.reply({ say: e.message }); } };
    return { say: `Zapisałem: ${r.med.name}, ${count} ${plural(count, 'tabletka', 'tabletki', 'tabletek')}.${p.text} Kiedy go bierzesz?`, picks: [{ label: 'Rano o 8', run: at(['08:00']) }, { label: 'Wieczorem o 20', run: at(['20:00']) }, { label: 'Rano i wieczorem', run: at(['08:00', '20:00']) }, { label: 'Tylko doraźnie', run: () => ctx.reply({ say: `Dobrze. Gdy go weźmiesz, powiedz „Wziąłem ${r.med.name}”, a odejmę dawkę.` }) }, { label: 'Inaczej', run: () => ctx.openMeds?.({ edit: r.med.id }) }] };
  },
};
