// Zapamiętywanie na prośbę i odpowiadanie z pamięci, bez AI.
import { story, likes, toYou, allFacts, cleanFact, clearFacts, describe, expand, parseCommand, parsePeople, patchFact, personNamed, putCommand, putFact, putPerson, recall, relatives, relGen, relLabel, relOf, removeFact, restoreFacts } from '../memory.js';
import { aiAvailable } from '../brain.js';
import { saveSettings, settings } from '../settings.js';
import { isNative, Assistant } from '../native.js';
import { family, numberPick, people, pickPeople } from './phone.js';
import { addSos, removeSos, showNumber, sosList } from '../sos.js';
import { core, norm, plural } from './util.js';
const SECRET = /\b(pin|pinu|haslo|hasla|cvv|cvc|numer karty|kod (do )?(karty|banku|blik))\b/, my = r => r.woman ? 'Twoja' : 'Twój', cap = s => s.replace(/^\p{Ll}/u, c => c.toUpperCase());
const back = before => () => { clearFacts(); restoreFacts(before); return 'Cofnięte.'; };
async function linkPicks(p, ctx) { // które „Anna” z kontaktów to żona
  const set = c => { patchFact(p.id, { phone: c.number, contact: c.name }); ctx.reply({ say: `Połączone: ${relLabel(p.rel)} to ${c.name}. Teraz działa „Zadzwoń do ${relGen(p.rel)}”.`, gesture: 'nod' }); };
  let hit = []; try { hit = pickPeople(p.contact ?? p.name, await people()); } catch (e) { console.warn(e); } // bez zgody na kontakty zostaje samo imię
  return [...hit.map(c => numberPick(c, { run: () => set(c) })), ...(isNative ? [{ label: hit.length ? 'Ktoś inny' : 'Wybierz z kontaktów', run: async () => { try { const c = await Assistant.pickContact(); if (c?.number) set(c); } catch (e) { console.warn(e); ctx.reply({ say: e.message }); } } }] : [])];
}
export const remember = {
  name: 'pamiec', direct: true, ui: true, description: 'Zapamiętuje osoby, fakty i własne polecenia użytkownika.', inputSchema: { type: 'object', properties: {} },
  match(text) {
    const t = core(text), raw = text.trim().replace(/^(?:(?:hej|miko|proszę)[, ]+)+/iu, '');
    if (/^((opowiedz|powiedz)( mi)? (co )?(o mnie|co o mnie wiesz)|(co|ile|czego) (ty )?(juz )?(o mnie )?(juz )?(wiesz|pamietasz|zapamietales|sie dowiedziales)( juz)?( o mnie)?|o mnie wiesz|co (juz )?(umiesz|wiesz) z nauki|(otworz )?(twoja |swoja )?pamiec|czego (cie )?(sie )?nauczyl(em|es|am)( cie| sie)?)$/.test(t)) return { action: 'list' };
    if (/^(jak (ja )?(mam na imie|sie nazywam|mi na imie)|kim (ja )?jestem|znasz moje imie|jakie jest moje imie)$/.test(t)) return { action: 'myname' };
    if (/^(co (ja )?(lubie|najbardziej lubie|uwielbiam)|jakie sa moje ulubione rzeczy|jakie mam ulubione rzeczy|moje ulubione rzeczy)$/.test(t)) return { action: 'likes' };
    if (/^(poznajmy sie|poznaj mnie|zadaj mi pytania)$/.test(t)) return { action: 'hello' };
    if (/^(zapomnij|skasuj|wyczysc) (o )?(wszystko|wszystkim|cala pamiec|pamiec)( o mnie)?$/.test(t)) return { action: 'clear' };
    if (/^((pokaz|jaki jest|jakie sa|jakie mam|kto jest|kim jest|kim sa|podaj)( mi)? )?(mo[ij]\w* )?(numer\w*|kontakt\w*) awaryjn(y|e|ym|ymi)$/.test(t)) return { action: 'sos' };
    const sosOff = raw.match(/^(?:usuń|skasuj)\s+(?:kontakt awaryjny|z (?:kontaktów )?awaryjnych)\s+(.+?)[.!]*$/iu); if (sosOff) return { action: 'sosOff', who: sosOff[1] };
    const s = raw.replace(/[.!]+$/, '').match(/^(?:zapamiętaj[, ]+(?:że\s+)?)?(?:(?:dodaj|zapisz|ustaw)\s+(?:(?:jeszcze jeden |drugi |nowy |jako )?(?:kontakt|numer) awaryjny|do (?:kontaktów )?awaryjnych)|(?:mój|moim|drugi|drugim) (?:drugi\p{L}* )?kontakt(?:em)? awaryjny(?:m)?\s+(?:to|jest|będzie))(?:\s*:?\s+(.+))?$/iu); if (s && !/\?/.test(raw)) return { action: 'sosAdd', who: s[1] ?? '' };
    const forget = raw.match(/^zapomnij[, ]+(?:że |o tym,? że |o |polecenie |numer |kim jest )?\s*(.+?)[.!]*$/iu); if (forget) return { action: 'forget', text: forget[1] };
    if (/^(?:zapamiętaj[, ]+(?:że\s+)?|naucz się[,: ]+(?:że\s+)?)?(?:gdy|kiedy|jak|jeśli|jeżeli)\s+(?:ci\s+)?(?:powiem|mówię|napiszę|usłyszysz)\s/iu.test(raw)) return { action: 'teach', text: raw };
    const m = raw.match(/^(?:zapamiętaj|naucz się|pamiętaj)(?=[\s,:])\s*[,:]?\s*(.+)$/isu), rest = m ? cleanFact(m[1]) : raw.replace(/[.!]+$/, '');
    const me = rest.match(/^(?:[Mm]am na imię|[Nn]azywam się)\s+(\p{Lu}[\p{L}'-]+)(?:\s+\p{L}+)?$/u); if (me) return { action: 'me', name: me[1] };
    const list = parsePeople(m ? m[1].replace(/^\s*,?\s*(?:że|ze)\s+/iu, '') : raw); if (list) return { action: 'people', list };
    if (m && rest.length > 2 && !/^(o |żeby |zeby )/i.test(m[1].trim())) return { action: 'fact', text: rest };
    // pytania o osoby
    let q = t.match(/^(?:jak (?:ma na imie|sie nazywa|nazywa sie|maja na imie|sie nazywaja|nazywaja sie)|kto (?:jest|to jest|to)|kim jest) (?:moj|moja|moje|moi|moim|moimi) (\w+)$/); if (q) { const many = { wnuki: ['wnuk', 'wnuczka'], dzieci: ['syn', 'corka'], bracia: ['brat'], siostry: ['siostra'], synowie: ['syn'], corki: ['corka'], wnuczki: ['wnuczka'] }[q[1]], r = relOf(q[1]); if (many || r) return { action: 'who', rels: many ?? [r.key] }; }
    q = t.match(/^(?:jaki (?:jest )?(?:numer|telefon) (?:do |ma )?|podaj (?:numer|telefon) (?:do )?|numer (?:do |telefonu (?:do )?)?)(?:moj\w* )?(\w+)$/); if (q && relOf(q[1])) return { action: 'number', rel: q[1] };
    q = t.match(/^(?:kim (?:dla mnie )?jest|kto to(?: jest)?) (.+)$/); if (q && personNamed(q[1]).length) return { action: 'name', name: q[1] };
    return null;
  },
  async run(i, ctx) {
    const before = allFacts(), undo = back(before);
    if (i.action === 'hello') { if (!ctx.openHello) return { say: 'Pytania na start otworzysz w dużym oknie Mika.' }; return ctx.openHello() ?? { say: 'Zadam Ci kilka pytań. Każde możesz pominąć.' }; }
    if (i.action === 'list') {
      const all = story({ ...settings, sos: sosList().map(p => p.name) }), open = ctx.openMemory ? [{ label: 'Otwórz pamięć', run: () => ctx.openMemory() }] : []; if (!all.length) return { say: 'Jeszcze nic o Tobie nie wiem. Powiedz „Poznajmy się”, a zadam Ci kilka pytań.' };
      return { say: `${all.slice(0, 15).join(' ')}${all.length > 15 ? ' To nie wszystko, resztę zobaczysz w „Pamięć”.' : ''}`, picks: open };
    }
    if (i.action === 'sos') { const l = sosList(); return l.length ? { say: `${l.length > 1 ? 'Twoje kontakty awaryjne' : 'Twój kontakt awaryjny'}: ${l.map(p => p.name).join(', ')}.`, picks: l.map(p => ({ ...numberPick(p, { call: p }), label: `Zadzwoń: ${p.name}` })) } : { say: 'Nie masz jeszcze kontaktu awaryjnego. Powiedz „Dodaj kontakt awaryjny” i podaj imię.' }; }
    if (i.action === 'sosOff') { const l = sosList(), hit = pickPeople(i.who, l); if (!hit.length) return { say: `Nie ma takiego kontaktu awaryjnego: ${i.who}.` }; const off = p => { removeSos(p.number); return { say: `Usunąłem z kontaktów awaryjnych: ${p.name}.` }; }; return hit.length === 1 ? off(hit[0]) : { say: 'Który usunąć?', picks: hit.map(p => numberPick(p, { run: () => ctx.reply(off(p)) })) }; }
    if (i.action === 'sosAdd') {
      const add = p => { try { addSos(p); return { say: `Kontakt awaryjny zapisany: ${p.name}. ${sosList().length > 1 ? `Masz ich ${sosList().length}.` : 'Możesz dodać kolejne.'}`, gesture: 'nod' }; } catch (e) { return { say: e.message }; } };
      const m = i.who.match(/^(.*?)[\s,:]+(?:(?:numer|telefon|tel|nr)\.?\s+)?(\+?\d[\d -]{7,15})$/iu); if (m) return add({ name: cap(m[1]), number: m[2].trim() });
      const own = isNative ? [{ label: 'Wybierz z kontaktów', run: async () => { try { const c = await Assistant.pickContact(); if (c?.number) ctx.reply(add(c)); } catch (e) { console.warn(e); ctx.reply({ say: e.message }); } } }] : []; if (!i.who) return { say: own.length ? 'Kogo dodać?' : 'Podaj imię i numer, na przykład „Dodaj kontakt awaryjny Anna 500 600 700”.', picks: own };
      let hit = []; try { const f = await family(i.who); hit = f?.hit.length ? f.hit : pickPeople(i.who, await people()); } catch (e) { console.warn(e); }
      return hit.length === 1 ? add(hit[0]) : hit.length ? { say: 'Pasuje kilka numerów. Który wybrać?', picks: hit.map(p => numberPick(p, { run: () => ctx.reply(add(p)) })) } : { say: `Nie mam numeru: ${i.who}. Podaj go od razu, na przykład „Dodaj kontakt awaryjny Anna 500 600 700”.`, picks: own };
    }
    if (i.action === 'myname') return { say: settings.userName ? `Masz na imię ${settings.userName}.` : 'Jeszcze nie wiem. Powiedz „Mam na imię”, a potem swoje imię.' };
    if (i.action === 'likes') { const l = likes(); return { say: l.length ? l.join(' ') : 'Jeszcze nie wiem, co lubisz. Powiedz na przykład „Zapamiętaj, że lubię pierogi”.' }; }
    if (i.action === 'clear') return before.length ? { say: `Zapomnieć wszystko, co mam w pamięci? To ${before.length} ${plural(before.length, 'rzecz', 'rzeczy', 'rzeczy')}.`, picks: [{ label: 'Zapomnij wszystko', run: () => { clearFacts(); ctx.reply({ say: 'Zapomniałem wszystko.', undo }); } }, { label: 'Zostaw', run: () => ctx.reply({ say: 'Dobrze, pamiętam dalej.' }) }] } : { say: 'Moja pamięć jest pusta.' };
    if (i.action === 'forget') {
      const rel = relatives(i.text)?.list ?? [], cmd = expand(i.text), hit = [...new Set([...(cmd ? [cmd] : []), ...rel, ...(rel.length || cmd ? [] : [...personNamed(i.text), ...recall(i.text)])])];
      if (!hit.length) return { say: `Nie mam w pamięci nic o tym: ${i.text}.`, picks: ctx.openMemory ? [{ label: 'Otwórz pamięć', run: () => ctx.openMemory() }] : [] };
      const go = f => { removeFact(f.id); return { say: `Zapomniałem: ${describe(f)}.`, undo }; }; return hit.length === 1 ? go(hit[0]) : { say: 'Co mam zapomnieć?', picks: hit.slice(0, 6).map(f => ({ label: describe(f), run: () => ctx.reply(go(f)) })) };
    }
    if (i.action === 'me') { const old = settings.userName; saveSettings({ userName: i.name }); return { say: `Miło mi, ${i.name}. Zapamiętałem.`, gesture: 'wave', undo: () => { saveSettings({ userName: old }); return 'Cofnięte.'; } }; }
    if (i.action === 'teach') {
      const { findSkills } = await import('./index.js'), known = x => findSkills(x).some(m => m.skill.name !== 'pamiec' && m.skill.name !== 'z_pamieci'), c = parseCommand(i.text, known);
      if (!c?.phrase) return { say: 'Nie wiem, gdzie kończy się hasło, a zaczyna polecenie. Powiedz na przykład: „Gdy powiem wychodzę, to pokaż listę zakupów”.' };
      if (c.run && core(c.run) === core(c.phrase)) return { say: 'Hasło i polecenie są takie same.' }; if (c.run && !known(c.run) && !aiAvailable()) return { say: `Nie znam polecenia: ${c.run}. Wybierz takie, które działa, gdy powiesz je wprost.` };
      putCommand(c.phrase, c.say ? { say: c.say } : { run: c.run }); return { say: c.say ? `Dobrze. Gdy powiesz „${c.phrase}”, odpowiem „${c.say}”.` : `Dobrze. Gdy powiesz „${c.phrase}”, zrobię to: ${c.run}.`, gesture: 'nod', undo };
    }
    if (i.action === 'people') {
      const saved = i.list.map(putPerson), one = saved.length === 1 ? saved[0] : null, say = saved.map(({ person: p }) => `${relLabel(p.rel)} to ${p.name}`).join(', ');
      if (!one) return { say: `Zapamiętałem: ${say}.`, gesture: 'nod', undo }; const p = one.person, picks = p.phone ? [] : await linkPicks(p, ctx);
      return { say: `Zapamiętałem: ${say}.${one.old && norm(one.old.name) !== norm(p.name) ? ` Wcześniej: ${one.old.name}.` : ''}${picks.length ? ' Z którym kontaktem to połączyć?' : p.phone || isNative ? '' : ' Numer z kontaktów połączysz w telefonie.'}`, picks, gesture: 'nod', undo };
    }
    if (i.action === 'fact') { const keep = () => { putFact(i.text); return { say: `Zapamiętałem: ${i.text}.`, gesture: 'nod', undo }; }; return SECRET.test(norm(i.text)) ? { say: 'Haseł i PIN-ów lepiej mi nie podawaj, bo pamięć nie jest zaszyfrowana.', picks: [{ label: 'Zapamiętaj mimo to', run: () => ctx.reply(keep()) }] } : keep(); }
    if (i.action === 'who') { const l = before.filter(f => f.kind === 'person' && i.rels.includes(f.rel)); if (!l.length) return { say: `Jeszcze tego nie wiem. Powiedz: „Zapamiętaj, że ${relLabel(i.rels[0])} to”, i podaj imię.` }; return { say: l.length === 1 ? `${my({ woman: /a$/.test(relLabel(l[0].rel)) && l[0].rel !== 'tata' })} ${relLabel(l[0].rel)} to ${l[0].name}.` : `${cap(l.map(describe).join(', '))}.` }; }
    if (i.action === 'name') { const p = personNamed(i.name)[0]; return { say: `${p.name} to ${my({ woman: /a$/.test(relLabel(p.rel)) && p.rel !== 'tata' }).toLowerCase().replace('t', 'T')} ${relLabel(p.rel)}.` }; }
    const r = relatives(i.rel), p = r.list.find(x => x.phone); return p ? { say: `${cap(relLabel(p.rel))}, ${p.name}: ${showNumber(p.phone)}.`, picks: [{ label: 'Zadzwoń', call: { name: p.name, number: p.phone } }] } : { say: `Nie mam zapamiętanego numeru: ${r.rel.label}.` };
  },
};
// Osobno i dalej w kolejce, żeby pytania o pogodę czy kalendarz szły najpierw tam, gdzie trzeba.
export const recalled = {
  name: 'z_pamieci', local: true, description: 'Odpowiada z zapamiętanych faktów.', inputSchema: { type: 'object', properties: {} }, ui: true,
  match: text => (/\?\s*$/.test(text) || /^(jak|kto|co|czego|gdzie|kiedy|ile|na co|podaj|przypomnij|pamietasz|czy)\b/.test(core(text))) && !/^(zapisz|zanotuj|dodaj)|\b(lubisz|uwielbiasz|twoj\w*)\b/.test(core(text)) && recall(text).length ? { q: text } : null,
  run: ({ q }) => ({ say: `Pamiętam: ${recall(q).slice(0, 3).map(f => toYou(f.text)).join('; ')}.` }),
};
