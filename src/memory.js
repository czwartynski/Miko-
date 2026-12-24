// Pamięć Mika: osoby („Moja żona to Anna”), fakty („Zapamiętaj, że…”) i własne polecenia („Gdy powiem…”). Wszystko tylko na wyraźną prośbę i bez AI.
// facts: { id, at, kind: 'person', rel, name, contact?, phone? } | { id, at, kind: 'fact', text } | { id, at, kind: 'command', phrase, run | say }
import { store } from './settings.js';
import { core, norm } from './skills/util.js';
import { nameScore, wordScore } from './names.js';
// klucz, mianownik, rodzaj żeński, formy bez polskich liter, czy może być ich kilka
const REL = [
  ['zona', 'żona', 1, 'zon(?:a|y|ie|e|o)|zonk\\w+|zonce'], ['maz', 'mąż', 0, 'maz|mez(?:a|owi|em|u)'], ['mama', 'mama', 1, 'mam(?:a|y|ie|e|o)|mamus\\w+|matk(?:a|i|e|o)|matce'], ['tata', 'tata', 0, 'tat(?:a|y|e|o)|tacie|tatus\\w*|ojciec|ojc(?:a|u|em)'],
  ['brat', 'brat', 0, 'brat(?:a|u|em)?|bracie', 1], ['siostra', 'siostra', 1, 'siostr(?:a|y|e|o)|siostrze', 1], ['syn', 'syn', 0, 'syn(?:a|owi|em|u|ek|kowi|kiem)?', 1], ['corka', 'córka', 1, 'cork(?:a|i|e|o)|corce|coreczk\\w+', 1],
  ['wnuczka', 'wnuczka', 1, 'wnuczk(?:a|i|e|o)|wnuczce', 1], ['wnuk', 'wnuk', 0, 'wnuk(?:a|owi|iem|u)?|wnuczek|wnuczk(?:owi|iem)', 1], ['babcia', 'babcia', 1, 'babci(?:a|e|o)?', 1], ['dziadek', 'dziadek', 0, 'dziad(?:ek|ka|kowi|kiem|ku)', 1],
  ['ciocia', 'ciocia', 1, 'cioci(?:a|e|o)?|ciotk(?:a|i|e|o)|ciotce', 1], ['wujek', 'wujek', 0, 'wuj(?:ek|ka|kowi|kiem|a|owi|em)?', 1], ['tesciowa', 'teściowa', 1, 'tesciow(?:a|ej|e)'], ['tesc', 'teść', 0, 'tesc(?:ia|iowi|iem|iu)?'],
  ['partnerka', 'partnerka', 1, 'partnerk(?:a|i|e|o)|partnerce'], ['partner', 'partner', 0, 'partner(?:a|owi|em|ze)?'], ['narzeczona', 'narzeczona', 1, 'narzeczon(?:a|ej)'], ['narzeczony', 'narzeczony', 0, 'narzeczon(?:y|ego|emu|ym)'],
  ['dziewczyna', 'dziewczyna', 1, 'dziewczyn(?:a|y|ie|e|o)'], ['chlopak', 'chłopak', 0, 'chlopak(?:a|owi|iem|u)?'], ['kuzynka', 'kuzynka', 1, 'kuzynk(?:a|i|e|o)|kuzynce', 1], ['kuzyn', 'kuzyn', 0, 'kuzyn(?:a|owi|em|ie)?', 1],
  ['przyjaciolka', 'przyjaciółka', 1, 'przyjaciolk(?:a|i|e|o)|przyjaciolce', 1], ['przyjaciel', 'przyjaciel', 0, 'przyjaciel(?:a|owi|em|u)?', 1], ['sasiadka', 'sąsiadka', 1, 'sasiadk(?:a|i|e|o)|sasiadce', 1], ['sasiad', 'sąsiad', 0, 'sasiad(?:a|owi|em)?|sasiedzie', 1],
  ['szefowa', 'szefowa', 1, 'szefow(?:a|ej|e)'], ['szef', 'szef', 0, 'szef(?:a|owi|em|ie)?'], ['lekarka', 'lekarka', 1, 'lekark(?:a|i|e|o)|lekarce'], ['lekarz', 'lekarz', 0, 'lekarz(?:a|owi|em|u)?'], ['ksiegowa', 'księgowa', 1, 'ksiegow(?:a|ej)'], ['mechanik', 'mechanik', 0, 'mechanik(?:a|owi|iem|u)?'],
].map(([key, label, woman, forms, many]) => ({ key, label, woman: Boolean(woman), re: new RegExp(`^(?:${forms})$`), many: Boolean(many) }));
const PLURAL = { bracia: ['brat', 'brat'], siostry: ['siostra', 'siostra'], synowie: ['syn', 'syn'], corki: ['corka', 'corka'], dzieci: ['syn', 'corka'], wnuki: ['wnuk', 'wnuczka'], wnuczki: ['wnuczka', 'wnuczka'], wnukowie: ['wnuk', 'wnuk'] };
const MALE_A = /^(kuba|barnaba|kosma|sasza|misza|jarema|bonawentura|dyzma|kostia|wania|aljosza)$/;
export const relOf = word => REL.find(r => r.re.test(norm(word)));
export const relLabel = key => REL.find(r => r.key === key)?.label ?? key;
export const RELATIONS = REL;
const GEN = { zona: 'żony', maz: 'męża', mama: 'mamy', tata: 'taty', brat: 'brata', siostra: 'siostry', syn: 'syna', corka: 'córki', wnuczka: 'wnuczki', wnuk: 'wnuka', babcia: 'babci', dziadek: 'dziadka', ciocia: 'cioci', wujek: 'wujka', tesciowa: 'teściowej', tesc: 'teścia', partnerka: 'partnerki', partner: 'partnera', narzeczona: 'narzeczonej', narzeczony: 'narzeczonego', dziewczyna: 'dziewczyny', chlopak: 'chłopaka', kuzynka: 'kuzynki', kuzyn: 'kuzyna', przyjaciolka: 'przyjaciółki', przyjaciel: 'przyjaciela', sasiadka: 'sąsiadki', sasiad: 'sąsiada', szefowa: 'szefowej', szef: 'szefa', lekarka: 'lekarki', lekarz: 'lekarza', ksiegowa: 'księgowej', mechanik: 'mechanika' };
export const relGen = key => GEN[key] ?? key; // „Zadzwoń do żony”
export const allFacts = () => store.get('facts', []);
const save = list => { if (!store.set('facts', list)) throw new Error('Pamięć urządzenia jest pełna albo zablokowana.'); };
const make = f => ({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, at: Date.now(), ...f });
export const removeFact = id => save(allFacts().filter(f => f.id !== id));
export const clearFacts = () => save([]);
export const restoreFacts = list => save([...allFacts().filter(f => !list.some(x => x.id === f.id)), ...list]);
export const patchFact = (id, patch) => save(allFacts().map(f => f.id === id ? { ...f, ...patch } : f));
export function putPerson({ rel, name, contact, phone, only }) {
  const mine = only ? allFacts().filter(f => f.kind === 'person' && f.rel === rel) : []; if (mine.length === 1) name = mine[0].name; // „żona jest w telefonie jako…” nie zmienia imienia
  const r = REL.find(x => x.key === rel), old = allFacts().find(f => f.kind === 'person' && f.rel === rel && (!r.many || norm(f.name) === norm(name))), same = old && norm(old.name) === norm(name);
  const p = make({ kind: 'person', rel, name, ...(same && old.phone ? { phone: old.phone } : {}), ...(same && old.contact ? { contact: old.contact } : {}), ...(contact ? { contact } : {}), ...(phone ? { phone } : {}), ...(old ? { id: old.id } : {}) });
  save([...allFacts().filter(f => f.id !== p.id), p]); return { person: p, old };
}
export function putFact(text) { const same = allFacts().find(f => f.kind === 'fact' && norm(f.text) === norm(text)); if (same) return same; const f = make({ kind: 'fact', text }); save([...allFacts(), f]); return f; }
export function putCommand(phrase, what) { const list = allFacts().filter(f => f.kind !== 'command' || core(f.phrase) !== core(phrase)), f = make({ kind: 'command', phrase, ...what }); save([...list, f]); return f; }
export const describe = f => f.kind === 'person' ? `${relLabel(f.rel)}: ${f.name}${f.contact && norm(f.contact) !== norm(f.name) ? ` (w telefonie ${f.contact})` : ''}` : f.kind === 'command' ? `„${f.phrase}” → ${f.say ? `mówię „${f.say}”` : f.run}` : f.text;
// „mojej żony” -> zapamiętane osoby; null, gdy to nie jest pokrewieństwo.
export function relatives(q) { const words = norm(q).split(' ').filter(w => !/^(moj|moja|moje|mojej|mojego|mojemu|moim|swojej|swojego|pana|pani)$/.test(w)); if (words.length !== 1) return null; const r = relOf(words[0]); return r ? { rel: r, list: allFacts().filter(f => f.kind === 'person' && f.rel === r.key) } : null; }
export const personNamed = q => allFacts().filter(f => f.kind === 'person' && nameScore(q, f.name) > 0);
// Własne polecenie użytkownika. Zamieniam je raz, bez dalszego rozwijania, więc nie da się zapętlić.
export const expand = text => { const c = core(text); return c ? allFacts().find(f => f.kind === 'command' && core(f.phrase) === c) ?? null : null; };
// Pytanie o zapamiętany fakt: wszystkie ważne słowa pytania muszą w nim być.
const SKIP = /^(jak|jaki|jaka|jakie|jakiego|jakiej|jaka|kto|co|czego|gdzie|kiedy|ile|na|w|z|ze|do|o|od|u|dla|po|i|a|czy|jest|sa|byl|byla|to|ten|ta|moj|moja|moje|mojego|mojej|moim|mam|mi|mnie|ma|sie|pamietasz|przypomnij|podaj|powiedz|jestem|numer|nr|the|ktory|ktora|ktore|za)$/;
export function recall(q) {
  const w = norm(q).split(/[^\p{L}\d]+/u).filter(x => x && !SKIP.test(x)); if (!w.length || (w.length === 1 && w[0].length < 4)) return [];
  return allFacts().filter(f => f.kind === 'fact').map(f => ({ f, words: norm(f.text).split(/[^\p{L}\d]+/u) })).filter(({ words }) => w.every(x => words.some(y => wordScore(x, y) > 0 || (x.length > 5 && y.startsWith(x.slice(0, -2)))))).map(({ f }) => f).reverse();
}
// „mam uczulenie” -> „masz uczulenie”: fakt opowiedziany jego właścicielowi. Tylko pewne zamiany, reszta zostaje, jak była.
const YOU = { mam: 'masz', jestem: 'jesteś', lubię: 'lubisz', uwielbiam: 'uwielbiasz', wolę: 'wolisz', noszę: 'nosisz', biorę: 'bierzesz', mieszkam: 'mieszkasz', pracuję: 'pracujesz', piję: 'pijesz', jem: 'jesz', jeżdżę: 'jeździsz', słucham: 'słuchasz', mogę: 'możesz', nienawidzę: 'nienawidzisz', mnie: 'Ciebie', mi: 'Ci', mój: 'Twój', moja: 'Twoja', moje: 'Twoje', mojego: 'Twojego', mojej: 'Twojej', moim: 'Twoim', moją: 'Twoją', moi: 'Twoi', moich: 'Twoich' };
export const toYou = s => s.replace(/\p{L}+/gu, w => YOU[w.toLowerCase()] ?? w);
const MANY = { brat: 'Twoi bracia', siostra: 'Twoje siostry', syn: 'Twoi synowie', corka: 'Twoje córki', wnuczka: 'Twoje wnuczki', wnuk: 'Twoi wnukowie', babcia: 'Twoje babcie', dziadek: 'Twoi dziadkowie', ciocia: 'Twoje ciocie', wujek: 'Twoi wujkowie', kuzynka: 'Twoje kuzynki', kuzyn: 'Twoi kuzyni', przyjaciolka: 'Twoje przyjaciółki', przyjaciel: 'Twoi przyjaciele', sasiadka: 'Twoje sąsiadki', sasiad: 'Twoi sąsiedzi' };
const LIKE = /^(moj\w* ulubion|(nie )?(lubi|uwielbia|wole|kocham|nienawidz|przepada))/;
export const isLike = f => f.kind === 'fact' && LIKE.test(norm(f.text));
const and = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} i ${l.at(-1)}`, up = s => s.replace(/^\p{Ll}/u, c => c.toUpperCase());
export const likes = () => allFacts().filter(isLike).map(f => `${up(toYou(f.text))}.`);
// Odpowiedź na „Co o mnie wiesz?”: całe zdania, gotowe do przeczytania na głos.
export function story({ userName, city, sos = [] } = {}) {
  const all = allFacts(), out = [], rel = new Map(); if (userName) out.push(`Masz na imię ${userName}.`); if (city) out.push(`Twoja miejscowość to ${city}.`);
  for (const p of all.filter(f => f.kind === 'person')) rel.set(p.rel, [...(rel.get(p.rel) ?? []), p.name]);
  for (const [k, names] of rel) { const woman = REL.find(r => r.key === k)?.woman; out.push(names.length > 1 ? `${MANY[k] ?? up(relLabel(k))} to ${and(names)}.` : `${woman ? 'Twoja' : 'Twój'} ${relLabel(k)} to ${names[0]}.`); }
  if (sos.length) out.push(`${sos.length > 1 ? 'Kontakty awaryjne' : 'Kontakt awaryjny'} to ${and(sos)}.`); out.push(...likes(), ...all.filter(f => f.kind === 'fact' && !isLike(f)).map(f => `${up(toYou(f.text))}.`));
  const c = all.filter(f => f.kind === 'command').map(f => `„${f.phrase}”`); if (c.length) out.push(`Znam też Twoje polecenia: ${and(c)}.`); return out;
}
// Dla modułu AI: krótko i bez numerów telefonów.
export function forAI() { const lines = allFacts().filter(f => f.kind !== 'command').slice(-60).map(f => f.kind === 'person' ? `${relLabel(f.rel)}: ${f.name}` : f.text.slice(0, 200)); return lines.join('\n').slice(0, 3000); }
// ---- rozumienie zdań
const cap = s => s.replace(/^\p{Ll}/u, c => c.toUpperCase()), clean = s => s.trim().replace(/^[„”"'\s]+|[„”"'\s.!?,;]+$/gu, '');
const NAME = /^\p{L}[\p{L}'-]*(?: \p{L}[\p{L}'-]*){0,2}$/u, MY = '(?:mój|moj|moja|moją|moje|moi|mam)';
export function parsePeople(raw) {
  let t = raw.trim().replace(/[.!]+$/, ''), phone, contact; if (/\?/.test(t)) return null;
  const tel = t.match(/[,\s]+(?:a |i )?(?:(?:jej|jego|numer|telefon|nr|tel)\.?\s*(?:to|telefonu)?:?\s*)+(\+?[\d -]{7,16})$/iu); if (tel) { phone = tel[1].trim(); t = t.slice(0, tel.index); }
  const as = t.match(/[,\s]+(?:a |i )?(?:w (?:telefonie|kontaktach)\s+)?(?:(?:jest|mam (?:ją|go|ja))\s+)?(?:w (?:telefonie|kontaktach)\s+)?(?:zapisan\p{L}+\s+)?(?:w (?:telefonie|kontaktach)\s+)?(?:jako|pod(?: nazwą)?)\s+(.+)$/iu); if (as) { contact = clean(as[1]); t = t.slice(0, as.index); }
  const word = '(\\p{L}+)', a = t.match(new RegExp(`^(?:${MY}\\s+)${word}\\s+(?:to|nazywa się|nazywają się|ma na imię|mają na imię|jest)\\s+(.+)$`, 'iu')), b = !a && t.match(new RegExp(`^(.+?)\\s+(?:to|jest)\\s+${MY}\\s+${word}$`, 'iu')), who = a?.[1] ?? b?.[2], names = a?.[2] ?? b?.[1];
  if (!who) { const only = contact && t.match(new RegExp(`^(?:${MY}\\s+)?${word}$`, 'iu')), r = only && relOf(only[1]); return r ? [{ rel: r.key, name: contact, contact, only: true, ...(phone ? { phone } : {}) }] : null; }
  const many = PLURAL[norm(who)], r = relOf(who); if (!many && !r) return null;
  const list = (many ? clean(names).split(/\s*,\s*|\s+i\s+|\s+oraz\s+/u) : [clean(names)]).map(n => clean(n)); if (!list.length || list.some(n => !NAME.test(n) || norm(n).split(' ').some(w => /^(chor\w*|zl\w|dobr\w|najleps\w*|bardzo|w|na|z|nie|juz|teraz|u|zajet\w|fajn\w|super|kochan\w*)$/.test(w)))) return null;
  return list.map(n => ({ rel: many ? many[/a$/.test(norm(n).split(' ')[0]) && !MALE_A.test(norm(n).split(' ')[0]) ? 1 : 0] : r.key, name: n.split(' ').map(cap).join(' '), ...(contact && list.length === 1 ? { contact } : {}), ...(phone && list.length === 1 ? { phone } : {}) }));
}
export const cleanFact = s => clean(s.replace(/^\s*[,:]?\s*(?:że|ze|żeby|sobie)?\s*[,:]?\s*/iu, ''));
// „Gdy powiem wychodzę, pokaż listę zakupów”. Bez przecinka szukam miejsca, od którego zaczyna się znane polecenie.
export function parseCommand(raw, known) {
  const m = raw.trim().replace(/[.!]+$/, '').match(/^(?:zapamiętaj[, ]+(?:że\s+)?|naucz się[,: ]+(?:że\s+)?)?(?:gdy|kiedy|jak|jeśli|jeżeli)\s+(?:ci\s+)?(?:powiem|mówię|napiszę|usłyszysz)(?:\s+ci)?\s*[:,]?\s*(.+)$/isu); if (!m) return null; const body = m[1];
  const done = (p, r) => { const phrase = clean(p), rest = clean(r).replace(/^(?:to|wtedy)\s+/iu, ''), say = rest.match(/^(?:odpowiedz|powiedz|mów|odpowiadaj)(?:\s*:\s*|\s+)(.+)$/isu); return phrase.length > 1 && rest ? { phrase, ...(say ? { say: clean(say[1]) } : { run: rest }) } : null; };
  const quoted = body.match(/^[„"”']([^„"”']+)["”']\s*[,:]?\s*(.+)$/su) ?? body.match(/^(.+?)\s*(?:,|:|\s(?:to|wtedy|znaczy)\s)\s*(.+)$/su); if (quoted) return done(quoted[1], quoted[2]);
  const w = body.split(/\s+/); for (let i = 1; i < w.length; i++) { const rest = w.slice(i).join(' '); if (/^(odpowiedz|powiedz)$/i.test(w[i]) && i < w.length - 1 || known(rest)) return done(w.slice(0, i).join(' '), rest); } return { phrase: null };
}
