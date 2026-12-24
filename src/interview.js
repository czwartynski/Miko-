// „Poznajmy się” głosem: Miko pyta na głos, a następna wypowiedź jest odpowiedzią. Bez AI.
import { allFacts, parsePeople, patchFact, putFact, putPerson, relLabel } from './memory.js';
import { saveSettings, settings, store } from './settings.js';
import { isNative } from './native.js';
import { numberPick, people, pickPeople } from './skills/phone.js';
import { addSos } from './sos.js';
import { core, norm } from './skills/util.js';
const QUIET = 3 * 6e4, tidy = s => s.trim().replace(/[.!?,;]+$/g, ''), cap = s => s.replace(/^\p{Ll}/u, c => c.toUpperCase());
const digits = s => { const d = s.replace(/[^\d+]/g, ''); return /^\+?\d{9,14}$/.test(d) ? d : null; };
const contacts = async q => { try { return pickPeople(q, await people()); } catch (e) { console.warn(e); return []; } }; // bez zgody na kontakty zapytam o numer
const like = (start, v) => { const old = allFacts().find(f => f.kind === 'fact' && norm(f.text).startsWith(norm(start))); if (old) patchFact(old.id, { text: `${start} ${v}` }); else putFact(`${start} ${v}`); };
const bare = s => tidy(s).replace(/^(?:(?:mój|moja|moje|to|lubię|najbardziej|uwielbiam|chyba|ulubion\p{L}+|jedzenie|muzyka)\s+)+/iu, '');
export function createInterview({ findCity = async () => null } = {}) {
  let at = -1, seen = 0, wait = null; // wait: druga część pytania, na przykład numer albo wybór kontaktu
  const sos = p => { addSos(p); return `Kontakt awaryjny to ${p.name}.`; };
  const STEPS = [
    { q: 'Jak masz na imię?', take: t => { const v = cap(tidy(t).replace(/^(?:mam na imię|nazywam się|jestem|na imię mi)\s+/iu, '')); if (v.length > 30 || v.split(' ').length > 2) return { again: 'Powiedz samo imię.' }; saveSettings({ userName: v }); return { ok: `Miło mi, ${v}.` }; } },
    { q: 'W jakiej miejscowości mieszkasz?', take: async t => { const raw = cap(tidy(t).replace(/^(?:mieszkam\s+)?(?:(?:we?|na)\s+)?/iu, '')); let c = raw; try { c = await findCity(raw) ?? raw; } catch (e) { console.warn(e); } saveSettings({ city: c }); return { ok: `Zapisałem: ${c}.` }; } },
    { q: 'Kto jest Twoim kontaktem awaryjnym? Podaj imię, a możesz też od razu numer.', next: 'Ktoś jeszcze na wypadek awarii? Podaj imię albo powiedz „dalej”.', many: true, take: async t => {
      const n = digits(t.match(/\+?\d[\d -]{7,}$/)?.[0] ?? ''), name = cap(tidy(t.replace(/\+?\d[\d -]{7,}$/, '')).replace(/[\s,]+(?:numer|telefon|tel|nr)$/iu, '').replace(/^(?:to\s+|moja\s+|mój\s+)+/iu, '')); if (!name) return { again: 'Powiedz najpierw imię.' }; if (n) return { ok: sos({ name, number: n }) };
      const hit = await contacts(name); if (hit.length === 1) return { ok: sos(hit[0]) };
      if (hit.length) { wait = async x => { const h = pickPeople(x, hit); return h.length === 1 ? { ok: sos(h[0]) } : { again: 'Nie wiem, kogo wybrać. Dotknij właściwej osoby.', picks: choose(hit, sos) }; }; return { again: `Kogo wybrać: ${hit.map(h => h.name).join(' czy ')}?`, picks: choose(hit, sos) }; }
      wait = async x => { const d = digits(x); return d ? { ok: sos({ name, number: d }) } : { again: 'Nie rozumiem numeru. Podaj dziewięć cyfr albo powiedz „pomiń”.' }; }; return { again: `${isNative ? 'Nie widzę takiej osoby w kontaktach. ' : ''}Jaki jest numer telefonu?` };
    } },
    { q: 'Kto jest Ci bliski? Powiedz na przykład „Moja mama to Krystyna”.', next: 'Kto jeszcze? Jeśli to wszyscy, powiedz „dalej”.', many: true, take: async t => {
      const l = parsePeople(t) ?? parsePeople(`moja ${t}`); if (!l) return { again: 'Powiedz, kim ta osoba jest i jak ma na imię, na przykład „Mój brat to Marek”.' };
      const names = []; for (const x of l) { const { person: p } = putPerson(x); if (!p.phone) { const hit = await contacts(p.contact ?? p.name); if (hit.length === 1) patchFact(p.id, { phone: hit[0].number, contact: hit[0].name }); } names.push(`${relLabel(p.rel)} to ${p.name}`); } return { ok: `Zapamiętałem: ${names.join(', ')}.` };
    } },
    { q: 'Jakie jest Twoje ulubione jedzenie?', take: t => { like('moje ulubione jedzenie to', bare(t)); return { ok: 'Zapamiętane.' }; } },
    { q: 'A jakiej muzyki najchętniej słuchasz?', take: t => { like('moja ulubiona muzyka to', bare(t).replace(/^słucham\s+/iu, '')); return { ok: 'Zapamiętane.' }; } },
    { q: 'Co jeszcze mam o Tobie pamiętać? Na przykład „mam uczulenie na orzechy”.', next: 'Coś jeszcze? Jeśli nie, powiedz „koniec”.', many: true, take: t => { const v = tidy(t).replace(/^(?:zapamiętaj[, ]+)?(?:że\s+)?/iu, ''); if (/\b(pin|haslo|cvv)\b/.test(norm(v))) return { again: 'Haseł i PIN-ów mi nie podawaj. Coś innego?' }; putFact(v); return { ok: `Zapamiętałem: ${v}.` }; } },
  ];
  let reply = () => {};
  const choose = (hit, set) => hit.slice(0, 6).map(h => numberPick(h, { run: () => { if (at < 0) return; try { reply(done(set(h))); } catch (e) { reply(done(e.message)); } } }));
  const buttons = () => [{ label: 'Pomiń', run: () => reply(go()) }, { label: 'Zakończ', run: () => reply(end()) }];
  const ask = (before = '', text = STEPS[at].q) => ({ say: `${before} ${text}`.trim(), picks: buttons() });
  const end = (before = '') => { at = -1; wait = null; store.set('hello', 'tak'); return { say: `${before} Dziękuję${settings.userName ? `, ${settings.userName}` : ''}. Wszystko zobaczysz w menu, w „Pamięć”.`.trim(), gesture: 'wave', last: true }; };
  const go = before => { wait = null; seen = Date.now(); return ++at >= STEPS.length ? end(before) : ask(before); };
  const done = ok => { wait = null; seen = Date.now(); return STEPS[at].many ? ask(ok, STEPS[at].next) : go(ok); };
  return {
    get on() { return at >= 0 && Date.now() - seen < QUIET; },
    stop() { at = -1; wait = null; },
    start(tell) { reply = tell; at = 0; wait = null; seen = Date.now(); return ask('Zadam Ci kilka pytań. Możesz powiedzieć „pomiń” albo „koniec”.'); },
    async answer(text) {
      const t = core(text), step = STEPS[at], mine = at; seen = Date.now();
      if (/^(koniec|stop|zakoncz|przerwij|wystarczy|dosc|to wszystko|juz wszystko)$/.test(t)) return end();
      if (/^(pomin|dalej|nastepne|nastepne pytanie|nie wiem|nie|nie mam|nikt|nic|nie teraz|to wszyscy|wszyscy)$/.test(t)) return go();
      if (/^(powtorz|slucham|co mowiles)$/.test(t)) return ask();
      const w = wait, r = await (w ?? step.take)(text); if (at !== mine) return null; // w międzyczasie ktoś nacisnął przycisk
      if (r.again) return { say: r.again, picks: [...(r.picks ?? []), ...buttons()] }; return done(r.ok);
    },
  };
}
