// „Anna lubi ceramikę”, „Pomysł na prezent dla Anny: kubek”, „Co kupić Annie?”.
import { core } from './util.js';
import { allFacts, personNamed, relLabel, relOf, removeFact } from '../memory.js';
import { birthdayOf, hintsFor, fullName, listHints, putHint } from '../gifts.js';
import { daysTo, inDays, nextOf, planDates } from '../important.js';
const clean = s => s.trim().replace(/^[„"'\s]+|[”"'\s.!,;]+$/g, ''), cap = s => s.replace(/^\p{Ll}/u, c => c.toUpperCase());
const LIKES = 'lubi|uwielbia|kocha|zbiera|kolekcjonuje|interesuje się|marzy o|chciałaby|chciałby|chce dostać|potrzebuje';
// Najczęstsze imiona, żeby „Anna lubi ceramikę” działało, zanim Miko pozna Annę, a „Kot lubi mleko” nie.
const NAMES = new Set('Anna Ania Maria Marysia Katarzyna Kasia Małgorzata Gosia Agnieszka Aga Barbara Basia Ewa Krystyna Elżbieta Ela Magdalena Magda Joanna Asia Zofia Zosia Monika Teresa Danuta Natalia Julia Karolina Marta Beata Dorota Alicja Ala Jadwiga Janina Irena Grażyna Jolanta Halina Aleksandra Ola Wiktoria Iwona Hanna Hania Maja Lena Oliwia Amelia Izabela Iza Renata Paulina Justyna Sylwia Emilia Patrycja Piotr Piotrek Krzysztof Krzysiek Andrzej Tomasz Tomek Paweł Michał Marcin Jan Janek Jakub Kuba Adam Łukasz Marek Grzegorz Grzesiek Stanisław Staś Mateusz Wojciech Wojtek Mariusz Dariusz Darek Zbigniew Maciej Maciek Rafał Robert Jerzy Kamil Dawid Szymon Kacper Bartosz Bartek Antoni Antek Franciszek Franek Filip Aleksander Olek Jacek Janusz Sebastian Artur Damian Dominik Przemysław Przemek Daniel Józef Ryszard Tadeusz Henryk Igor Leon Ignacy Mikołaj Wiktor Hubert Karol'.split(' '));
const known = who => NAMES.has(who.split(' ')[0]) || Boolean(relOf(who.replace(/^(?:mój|moja|moje)\s+/iu, '')) || personNamed(who).length || birthdayOf(who));
const strip = s => s.replace(/^(?:mój|moja|moje|mojej|mojego|mojemu|moim)\s+/iu, '');
const replan = () => planDates().catch(e => { console.warn(e); });
export default {
  name: 'prezenty', direct: true, local: true, description: 'Zapisuje i podaje pomysły na prezent dla bliskich.', inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['ask'] }, who: { type: 'string' } }, required: ['action', 'who'], additionalProperties: false },
  match(raw) {
    const text = raw.normalize('NFC').trim(), ask = /\?\s*$/.test(text), s = clean(text.replace(/[?]+\s*$/, '')).replace(/^(?:(?:hej|miko|proszę)[, ]+)+/iu, ''); let m;
    if (m = s.match(/^(?:co (?:mam |mogę |by )?(?:kupić|podarować|dać)|(?:jaki|podpowiedz|zaproponuj|masz pomysł na) (?:mi )?prezent(?: kupić)?(?: dla)?|pomysły? na prezent dla|co (?:lubi|by chciał[ao]?))\s+(?:dla\s+)?(.+?)(?:\s+(?:na|z okazji|pod)\s+(?:urodziny|urodzin|imieniny|imienin|święta|prezent|gwiazdkę|choinkę).*)?$/iu)) {
      const who = strip(m[1]); if (!/[:]/.test(who) && who.split(' ').length < 4 && (known(who) || hintsFor(who).length || /prezent/i.test(s))) return { action: 'ask', who }; }
    if (ask) return null;
    if (m = s.match(/^(?:(?:zapisz|zapamiętaj|dodaj|zanotuj)[, ]+)?(?:pomysł|podpowiedź) na prezent (?:dla\s+)?([^:,]+?)\s*(?::|,|\s(?:to|jest)\s)\s*(.+)$/iu)) return { action: 'add', who: strip(clean(m[1])), hint: clean(m[2]), text: `Pomysł na prezent dla ${strip(clean(m[1]))}: ${clean(m[2])}` };
    if (m = s.match(new RegExp(`^((?:zapamiętaj|pamiętaj)[, ]+(?:że\\s+)?)?(.+?)\\s+(bardzo\\s+)?(${LIKES})\\s+(.+)$`, 'iu'))) {
      const who = clean(m[2]), short = strip(who); if (/\s(nie|też nie)$/iu.test(` ${who}`) || short.split(' ').length > 2 || /^(kto|co|czy|on|ona|kot|pies|nikt|każdy|jak|gdy|kiedy)$/iu.test(short) || !(m[1] ? known(who) || /^\p{Lu}/u.test(short) : known(who))) return null;
      const rel = relOf(short), rest = `${m[3] ?? ''}${m[4]} ${clean(m[5])}`; return { action: 'add', who: short, hint: rest, text: `${rel ? relLabel(rel.key) : short} ${rest}` };
    }
    return null;
  },
  async run(i, ctx) {
    if (i.action === 'add') {
      const had = new Set(allFacts().map(f => f.id)), f = putHint(i.who, i.hint, i.text), d = birthdayOf(i.who), name = fullName(i.who); if (d) await replan();
      const when = d && new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long' }).format(nextOf(d));
      return { say: `Zapamiętałem: ${i.text}. ${d ? daysTo(d) > 7 ? `Przypomnę o tym tydzień przed urodzinami, ${when}.` : `Urodziny są ${inDays(daysTo(d))}, ${when}.` : `Nie znam jeszcze daty urodzin. Powiedz na przykład „${cap(name)} ma urodziny 12 marca”, a przypomnę o tym tydzień wcześniej.`}`, gesture: 'nod', undo: async () => { if (!had.has(f.id)) removeFact(f.id); await replan(); return 'Cofnięte.'; } };
    }
    const l = hintsFor(i.who), name = cap(fullName(i.who)); if (!l.length) return { say: `Nie mam jeszcze podpowiedzi. Powiedz na przykład „Pomysł na prezent dla ${i.who}: książka kucharska”.` };
    return { say: `${name}: ${listHints(l)}.`, data: l.map(f => f.text) };
  },
};
