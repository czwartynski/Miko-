// „Prąd 180 zł do 15 stycznia”, „Internet 60 zł co miesiąc do 10”, „Zapłaciłem za prąd”, „Co mam do zapłaty?”.
import { core, norm, addDays, localDate } from './util.js';
import { parse } from './dates.js';
import { allBills, daysTo, everyText, findBills, line, openBills, parseMoney, payBill, planBills, putBill, removeBill, sumOpen } from '../bills.js';
const SUM = '(\\d[\\d ]*(?:[.,]\\d{1,2})?)\\s*(?:zł\\p{L}*|pln)(?=[\\s,.;]|$)', DAY = '(\\d{1,2}(?:[. ]+(?:\\d{1,2}|\\p{L}{3,})(?:[. ]+\\d{4})?)?|jutra|jutro|pojutrze|(?:poniedział|wtor|środ|czwart|piąt|sobot|niedziel)\\p{L}*|końca miesiąca)';
const EVERY = /[\s,]*\b(?:co|każdego|w każdym)\s+(?:(\d{1,2}|dwa|trzy|pół)\s+)?(miesiąc\p{L}*|miesięcy|rok\p{L}*)(?=[\s,.]|$)|[\s,]*(?:co kwartał|kwartalnie|miesięcznie|rocznie)(?=[\s,.]|$)/iu;
const months = m => { const t = norm(m[0]); return /kwarta/.test(t) ? 3 : /pol rok/.test(t) ? 6 : /\brok|rocznie/.test(t) ? 12 : { dwa: 2, trzy: 3 }[norm(m[1] ?? '')] ?? (Number(m[1]) || 1); };
const clean = s => s.replace(/^[\s,:;-]+|[\s,:;-]+$/g, '').replace(/^(?:(?:nowy|mój|mam|muszę|trzeba|zapłacić|zapłać|do zapłaty|do zapłacenia|zapisz|dodaj|dopisz|rachunek|rachunki|faktura|fakturę|opłat[ęa]|za|na)(?=[\s:,]|$)[\s,:]*)+/iu, '').replace(/[\s,]+(?:za|na|kwota|termin|płatne|płatny|płatna|do zapłaty|do zapłacenia|w kwocie)$/iu, '').trim();
export function parseBill(raw, now = new Date()) {
  const lead = /^(?:(?:miko|hej|proszę)[, ]+)*/iu; let text = raw.normalize('NFC').replace(/[?!„”"]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').replace(lead, ''); const t = norm(text), told = /\b(rachun|faktur|do zaplaty|do zaplacenia|zaplacic|zaplac |oplat)/.test(t);
  if (/\bofert/.test(t) || /^(ile|jak|co|czy|kto|kiedy|gdzie|dlaczego|kup|kupic|do)\b|^(przypom|oblicz|policz|wydal|zaplacil|dodaj (spotk|zadan|wizyt|wydarz|do list)|umow|zapisz (notat|wydatek)|dodaj wydatek|ustaw|znajdz|zeskanuj|napisz|zrob|stawka|moja stawka)/.test(t)) return null;
  const m = text.match(new RegExp(SUM, 'iu')); if (!m && !/^(?:dodaj|zapisz|nowy|dopisz) (?:nowy )?rachunek/.test(t)) return null; if (m) text = text.replace(m[0], ' ').replace(/\s+/g, ' ');
  const e = text.match(EVERY), every = e ? months(e) : 0; if (e) text = text.replace(e[0], ' ').replace(/\s+/g, ' ');
  const d = text.match(new RegExp(`[\\s,]*(?:(?:termin|płatn\\p{L}*)[: ]+(?:płatności[: ]+)?(?:do |to )?|\\bdo |\\bna )(?:dnia )?${DAY}\\.?(?=[\\s,]|$)`, 'iu')) ?? (e ? text.match(/[\s,]+()(\d{1,2})\.?$/u) : null);
  let due = null; if (d) { const w = norm(d[2] || d[1]).replace(/^jutra$/, 'jutro'); if (/^\d{1,2}$/.test(w)) { if (+w >= 1 && +w <= 31) { const at = k => new Date(now.getFullYear(), now.getMonth() + k, Math.min(+w, new Date(now.getFullYear(), now.getMonth() + k + 1, 0).getDate())); due = at(0) >= addDays(now, 0) ? at(0) : at(1); } } else due = parse(w, now); if (due) text = text.replace(d[0], ' '); }
  const name = clean(text.replace(/\s+/g, ' ')); if (!told && !(due && m)) return null; if (!due && !told) return null; if (name.split(' ').length > 6) return null;
  return due && name ? { action: 'add', name, amount: parseMoney(m?.[1]), due: localDate(due), ...(every ? { every } : {}) } : { action: 'open', name, amount: parseMoney(m?.[1]) };
}
export default {
  name: 'rachunki', local: true, direct: true,
  description: 'Rachunki do zapłaty z przypomnieniem: add (name, amount w złotych, due RRRR-MM-DD, every co ile miesięcy), paid (name, opcjonalnie amount), list.',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'paid', 'list'] }, name: { type: 'string' }, amount: { type: 'number' }, due: { type: 'string' }, every: { type: 'integer' } }, required: ['action'], additionalProperties: false },
  match(raw, now = new Date()) {
    const t = core(raw), text = raw.normalize('NFC').trim().replace(/[.!?]+$/, '');
    if (/^(otworz |moje |pokaz )*(rachunki|rachunki do zaplaty|rachunki do zaplacenia|platnosci|oplaty)$/.test(t)) return { action: 'list', open: true };
    if (/^(co|ile|jakie|ktore) (rachunki )?(jeszcze )?(mam |musze |trzeba |zostalo |jest )+(jeszcze )?((jakies )?rachunki )?(do zaplaty|do zaplacenia|zaplacic)( w tym miesiacu| w tym tygodniu)?$|^jakie (mam )?rachunki( mam)?( do zaplaty)?$/.test(t)) return { action: 'list' };
    const paid = text.match(/^(?:(?:miko|proszę)[, ]+)*(?:(?:już )?(?:zapłacił[ae]m|opłacił[ae]m|zapłacone|opłacone))[: ]+(?:już )?(?:rachunek )?(?:za )?(.+)$/iu); // bez pasującego rachunku to zwykły wydatek
    if (paid) { const m = paid[1].match(new RegExp(SUM, 'iu')), name = clean(paid[1].replace(m?.[0] ?? '', ' ')); return name && findBills(name).length ? { action: 'paid', name, ...(m ? { amount: parseMoney(m[1]) } : {}) } : null; }
    const del = text.match(/^(?:usuń|skasuj) rachunek (?:za )?(.+)$/iu); if (del) return { action: 'remove', name: del[1] };
    return parseBill(raw, now);
  },
  async run({ action, name = '', amount, due, every, open }, ctx) {
    if (action === 'open') { ctx.openBills?.({ name, amount }); return { say: name || amount ? 'Uzupełnij termin i zapisz rachunek.' : 'Wpisz rachunek.' }; }
    if (action === 'add') {
      const b = putBill({ name, amount, due, every }); let more = daysTo(b) > 3 ? ' Przypomnę trzy dni wcześniej i w dniu terminu.' : ' Przypomnę o terminie.'; try { await planBills(); } catch (e) { console.warn(e); more = ` ${e.message}`; }
      return { say: `Zapisałem rachunek: ${line(b)}${b.every ? `, ${everyText(b.every)}` : ''}.${more}`, data: b, gesture: 'nod', undo: async () => { await removeBill(b.id); return 'Rachunek usunięty.'; } };
    }
    const hit = name ? findBills(name) : [];
    if (action === 'remove') { if (hit.length !== 1) return { say: hit.length ? `Który? ${hit.map(b => b.name).join(', ')}.` : `Nie mam rachunku: ${name}.` }; await removeBill(hit[0].id); return { say: `Usunąłem rachunek: ${hit[0].name}.` }; }
    if (action === 'paid') {
      if (!hit.length) return { say: `Nie mam rachunku: ${name}.` }; const pay = async b => { const r = await payBill(b.id, amount); return { ...r, gesture: 'nod' }; };
      if (hit.length > 1) return { say: 'Który rachunek?', picks: hit.slice(0, 5).map(b => ({ label: line(b), run: () => pay(b).then(ctx.reply, e => ctx.reply({ say: e.message })) })) }; return pay(hit[0]);
    }
    const all = openBills(); if (open) ctx.openBills?.(); if (!all.length) return { say: allBills().length ? 'Nie masz nic do zapłaty.' : 'Nie masz zapisanych rachunków. Powiedz na przykład „Prąd 180 zł do 15 stycznia”.' };
    const soon = all.filter(b => daysTo(b) <= 30); return { say: soon.length ? `Do zapłaty w ciągu 30 dni: ${sumOpen(soon)}. Najbliżej: ${line(soon[0])}.` : `Najbliższy rachunek: ${line(all[0])}.`, lines: all.slice(0, 12).map(line), data: all.slice(0, 20).map(line), picks: soon.slice(0, 3).filter(b => b.amount).map(b => ({ label: `Zapłacone: ${b.name}`, run: () => payBill(b.id).then(ctx.reply, e => ctx.reply({ say: e.message })) })) };
  },
};
