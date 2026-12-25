// Podpowiedzi prezentów: zwykłe fakty w pamięci z dopiskiem { who, hint }. Tydzień przed urodzinami trafiają do przypomnienia. Bez AI.
import { allFacts, putFact, patchFact, personNamed, relatives } from './memory.js';
import { nameScore } from './names.js';
import { store } from './settings.js';
const bare = title => title.replace(/^Urodziny:?\s*/i, '');
// „mojej żony” i „Anna” to ta sama osoba, jeśli Miko wie, że żona to Anna.
export const nameOfWho = who => { const l = relatives(who)?.list ?? []; return l.length === 1 ? l[0].name : who; };
const same = (a, b) => nameScore(a, b) > 0 || nameScore(b, a) > 0;
export const hintsFor = who => { const name = nameOfWho(who); return allFacts().filter(f => f.hint && f.who && same(nameOfWho(f.who), name)); };
export const birthdayHints = d => d.kind === 'birthday' ? hintsFor(bare(d.title)) : [];
export const birthdayOf = who => { const name = nameOfWho(who); return store.get('important', []).find(d => d.kind === 'birthday' && !/^Moje/.test(d.title) && same(nameOfWho(bare(d.title)), name)) ?? null; };
// „Annie” -> „Anna”, gdy znam ją z pamięci, urodzin albo wcześniejszych podpowiedzi.
export const fullName = who => { const l = relatives(who)?.list ?? []; if (l.length === 1) return l[0].name; const d = birthdayOf(who); return personNamed(who)[0]?.name ?? (d ? bare(d.title) : hintsFor(who).map(f => f.who).find(x => x[0] === x[0].toUpperCase())) ?? who; };
export function putHint(who, hint, text) { const f = putFact(text); patchFact(f.id, { who, hint }); return f; }
export const listHints = list => list.map(f => f.hint).join(', ');
