import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; }, removeItem(k) { delete this.d[k]; } };
const { findSkills, skills } = await import('../src/skills/index.js');
const { calc } = await import('../src/skills/calculator.js');
const { cityCandidates } = await import('../src/skills/weather.js');
const { parseTime, alarmDate } = await import('../src/skills/alarm.js');
const { visemes } = await import('../src/lipsync.js');
const { sentenceSplitter } = await import('../src/voice-out.js');
const { calendarArgs } = await import('../src/claude-host.js');
const { pickAgent } = await import('../src/agents.js');
const first = t => { const m = findSkills(t)[0]; return m && [m.skill.name, m.input]; };

test('polecenia trafiają do właściwej umiejętności', () => {
  const cases = {
    'Która jest godzina?': 'data_i_godzina', 'która godzina w Tokio': 'data_i_godzina', 'Jaki dziś dzień?': 'data_i_godzina', 'Ile dni do świąt?': 'daty',
    'Jaka jest dziś pogoda?': 'pogoda', 'Czy jutro będzie padać w Krakowie?': 'pogoda', 'Czy potrzebuję parasola?': 'pogoda',
    'Co mam dziś w kalendarzu?': 'kalendarz_google', 'Jakie mam spotkania jutro?': 'kalendarz_google', 'Co mam w piątek?': 'kalendarz_google',
    'Ile kosztuje euro?': 'kurs_waluty', 'Kurs dolara': 'kurs_waluty', 'ile to 100 euro': 'kurs_waluty',
    'Ile to jest 12 razy 7?': 'kalkulator', 'policz 15% z 240': 'kalkulator', '2+2': 'kalkulator',
    'Obudź mnie o 7': 'budzik', 'ustaw budzik na 6:30': 'budzik', 'Ustaw minutnik na 5 minut': 'minutnik', 'przypomnij mi za 10 minut o praniu': 'przypomnienia',
    'Zapisz, że trzeba kupić mleko': 'notatki', 'Przeczytaj moje notatki': 'notatki',
    'Co nowego na świecie?': 'wiadomosci', 'Pokaż wiadomości': 'wiadomosci', 'Kto to był Mikołaj Kopernik?': 'wikipedia', 'Cześć!': 'rozmowa', 'Opowiedz dowcip': 'rozmowa',
  };
  for (const [q, name] of Object.entries(cases)) assert.equal(first(q)?.[0], name, q);
});
test('zwykła rozmowa nie jest przechwytywana', () => {
  for (const q of ['Doradź mi prezent dla mamy', 'Napisz wiersz o morzu', 'Dlaczego niebo jest niebieskie?', 'Zaproponuj obiad na 4 osoby']) assert.equal(first(q), undefined, q);
});
test('szczegóły poleceń', () => {
  assert.deepEqual(first('Czy jutro będzie padać w Krakowie?')[1], { city: 'Krakowie', day_offset: 1 });
  assert.equal(first('Jaka pogoda w Gdańsku jutro?')[1].city, 'Gdańsku');
  assert.equal(first('Jaka pogoda w piątek?')[1].city, undefined);
  assert.equal(first('Jaka pogoda będzie w weekend w Zakopanem?')[1].city, 'Zakopanem');
  assert.equal(first('ile to 100 euro')[1].amount, 100);
  assert.equal(first('Ile to 1 500,50 euro')[1].amount, 1500.5);
  assert.equal(first('Ustaw minutnik na 5 minut')[1].seconds, 300);
  assert.equal(first('odlicz pół godziny')[1].seconds, 1800);
  assert.equal(first('przypomnij mi za 10 minut o praniu')[1].text, 'o praniu');
  assert.equal(first('Zapisz, że trzeba kupić mleko')[1].text, 'trzeba kupić mleko');
});
test('odmiana miast', () => {
  for (const [loc, nom] of Object.entries({ Krakowie: 'Kraków', Warszawie: 'Warszawa', Gdańsku: 'Gdańsk', Poznaniu: 'Poznań', Wrocławiu: 'Wrocław', Rzeszowie: 'Rzeszów', Lublinie: 'Lublin', Toruniu: 'Toruń', Szczecinie: 'Szczecin', Bydgoszczy: 'Bydgoszcz', Katowicach: 'Katowice', Olsztynie: 'Olsztyn', Opolu: 'Opole', Radomiu: 'Radom', Łodzi: 'Łódź', Częstochowie: 'Częstochowa', Sosnowcu: 'Sosnowiec', Kaliszu: 'Kalisz', Tarnowie: 'Tarnów' }))
    assert.ok(cityCandidates(loc).includes(nom), `${loc}: ${cityCandidates(loc)}`);
});
test('kalkulator', () => {
  assert.equal(calc('2+2*3'), 8); assert.equal(calc('(1+2)*-3'), -9); assert.equal(calc('15/100*240'), 36); assert.equal(calc('2^3^2'), 512); assert.equal(calc('1,5*2'), 3); assert.equal(calc('10-2-3'), 5);
  assert.throws(() => calc('2+')); assert.throws(() => calc('alert(1)')); assert.throws(() => calc('(2'));
  assert.equal(calc(first('policz 15% z 240')[1].expression), 36);
  assert.equal(calc(first('Ile to jest 12 razy 7?')[1].expression), 84);
});
test('godziny budzika', () => {
  const t = (s, h, m) => assert.deepEqual(parseTime(s), { hour: h, minute: m }, s);
  t('obudź mnie o 7', 7, 0); t('ustaw budzik na 6:30', 6, 30); t('obudź mnie o siódmej', 7, 0); t('obudź mnie o siódmej trzydzieści', 7, 30);
  t('budzik na wpół do ósmej', 7, 30); t('budzik na ósmą wieczorem', 20, 0); t('budzik na 8 wieczorem', 20, 0); t('budzik na dwudziestą pierwszą', 21, 0); t('obudź mnie jutro o 7:15', 7, 15);
  assert.equal(parseTime('ustaw budzik'), null); assert.equal(parseTime('budzik na 27'), null);
  const now = new Date(2026, 0, 31, 22, 0);
  assert.equal(alarmDate({ hour: 7, minute: 0 }, now).getTime(), new Date(2026, 1, 1, 7, 0).getTime());
  assert.equal(alarmDate({ hour: 23, minute: 0, tomorrow: true }, now).getTime(), new Date(2026, 1, 1, 23, 0).getTime());
});
test('ruch ust i dzielenie na zdania', () => {
  assert.equal(visemes('sz').length, 1); assert.equal(visemes('mama')[0].shape[0], 0);
  const out = [], s = sentenceSplitter(x => out.push(x));
  for (const d of 'Dziś jest ładnie i ciepło. Weź np. lekką kurtkę! Miłego'.match(/.{1,5}/g)) s.push(d); s.flush();
  assert.deepEqual(out, ['Dziś jest ładnie i ciepło.', 'Weź np. lekką kurtkę!', 'Miłego']);
});
test('argumenty kalendarza ze schematu', () => {
  const a = new Date(0), b = new Date(1e6);
  assert.deepEqual(calendarArgs({ properties: { timeMin: {}, timeMax: {}, q: {} } }, a, b), { timeMin: a.toISOString(), timeMax: b.toISOString() });
  assert.deepEqual(calendarArgs({ properties: { startTime: {}, endTime: {}, calendarId: {} }, required: ['calendarId'] }, a, b), { startTime: a.toISOString(), endTime: b.toISOString(), calendarId: 'primary' });
});
test('nowe umiejętności', () => {
  assert.deepEqual(first('Dodaj mleko, chleb i masło do listy zakupów'), ['listy', { list: 'zakupy', action: 'add', items: ['mleko', 'chleb', 'masło'] }]);
  assert.deepEqual(first('Dopisz do zadań zadzwonić do mamy')[1], { list: 'zadania', action: 'add', items: ['zadzwonić do mamy'] });
  assert.equal(first('Pokaż listę zakupów')[1].action, 'list');
  assert.equal(first('Jakie mam zadania?')[1].action, 'list');
  assert.deepEqual(first('Odhacz mleko z listy zakupów')[1], { list: 'zakupy', action: 'done', items: ['mleko'] });
  assert.equal(first('Co mnie dziś czeka?')[0], 'skrot_dnia');
  assert.deepEqual(first('Nawiguj do Zakopanego')[1], { app: 'mapy', query: 'Zakopanego' });
  assert.deepEqual(first('Włącz jazz na youtube')[1], { app: 'youtube', query: 'jazz' });
  assert.equal(first('ile to 5 mil w kilometrach')[0], 'jednostki');
  assert.equal(first('ile to 100 euro')[0], 'kurs_waluty');
});
test('listy i jednostki liczą poprawnie', async () => {
  const run = async t => { const m = findSkills(t)[0]; return (await m.skill.run(m.input, {})).say; };
  await run('Dodaj mleko i chleb do listy zakupów');
  assert.match(await run('Pokaż listę zakupów'), /2 pozycje: mleko, chleb/);
  assert.match(await run('Odhacz mleko z listy zakupów'), /Zostało 1/);
  assert.equal(await run('ile to 5 mil w kilometrach'), 'To 8,05 km.');
  assert.equal(await run('100 fahrenheita na celsjusza'), 'To 37,78 stopni Celsjusza.');
});
test('dobór agenta', () => {
  const cases = { 'Zaplanuj mi jutrzejszy dzień': 'plan', 'Porównaj pompę ciepła i piec gazowy': 'badacz', 'Napisz życzenia świąteczne dla sąsiadów': 'pisarz', 'Wytłumacz mi, jak działa kredyt': 'nauczyciel', 'Dlaczego niebo jest niebieskie?': 'nauczyciel', 'Co ugotować z kurczaka i ryżu?': 'kucharz', 'Zapytaj badacza o nowe telefony': 'badacz', 'Co robić w deszczowy wieczór?': 'rozmowa' };
  for (const [q, id] of Object.entries(cases)) assert.equal(pickAgent(q).id, id, q);
  pickAgent('Napisz życzenia dla babci'); assert.equal(pickAgent('Krócej i weselej').id, 'pisarz');
  assert.equal(pickAgent('Napisz wiersz', 'kucharz').id, 'kucharz');
});
test('wiadomości lokalne i prasówka', () => {
  assert.equal(first('Wiadomości z Krakowa')[1].city, 'Krakowa');
  assert.equal(first('Lokalne wiadomości')[1].local, true);
  assert.equal(first('Wiadomości ze Świata')[1].city, undefined);
  assert.equal(first('Zrób mi prasówkę')[1].press, true);
  assert.equal(pickAgent('Zrób mi prasówkę').id, 'prasa');
});
test('schematy dla Gemini', async () => {
  const { declaration } = await import('../src/gemini.js'); const { skills } = await import('../src/skills/index.js');
  for (const s of skills.filter(x => !x.local)) { const d = declaration(s); assert.ok(!JSON.stringify(d).includes('additionalProperties')); if (d.parameters) assert.ok(Object.keys(d.parameters.properties).length); }
});
test('ruchy na prośbę', async () => {
  const { MOVES } = await import('../src/moves.js'); const move = (await import('../src/skills/move.js')).default;
  const cases = { 'Pomachaj': ['wave'], 'Miko, pomachaj lewą ręką': ['waveLeft'], 'Podnieś ręce': ['armsUp'], 'Podnieś lewą rękę': ['leftArmUp'], 'Podnieś prawą nogę': ['rightLegUp'], 'Czy możesz zatańczyć?': null, 'Zatańcz!': ['dance'], 'Ukłoń się': ['bow'], 'Podskocz i klaśnij': ['jump', 'clap'], 'Zrób przysiad': ['squat'], 'Obróć się': ['spin'], 'Jak zatańczyć walca?': null, 'Przypomnij mi za 10 minut o przysiadach': null };
  for (const [q, m] of Object.entries(cases)) if (m) assert.deepEqual(first(q), ['ruch', { moves: m }], q);
  assert.deepEqual(first('Czy możesz zatańczyć?')[1].moves, ['dance']);
  assert.notEqual(first('Jak zatańczyć walca?')?.[0], 'ruch'); assert.equal(first('Przypomnij mi za 10 minut o przysiadach')[0], 'przypomnienia');
  assert.deepEqual([...move.inputSchema.properties.moves.items.enum].sort(), Object.keys(MOVES).sort());
  for (const [n, m] of Object.entries(MOVES)) for (let t = 0; t <= m.time; t += 0.1) {
    const p = { y: 0, turn: 0, lean: 0, bow: 0, sway: 0, hx: 0, hy: 0, hz: null, happy: 0, L: {}, R: {}, lL: { hx: 0, hz: 0, k: 0 }, lR: { hx: 0, hz: 0, k: 0 } }; m.pose(p, t);
    assert.ok(!JSON.stringify(p, (k, v) => typeof v === 'number' && !Number.isFinite(v) ? 'NaN!' : v).includes('NaN!'), n);
  }
});
test('notatnik i oferty', async () => {
  const { wantsOffer, extractOffer } = await import('../src/offer.js'); const { pickAgent } = await import('../src/agents.js');
  for (const q of ['Zrób ofertę: malowanie dwóch pokoi, 1800 zł', 'Przerób tę rozmowę na ofertę', 'Napisz mi ofertę']) { assert.ok(wantsOffer(q), q); assert.equal(pickAgent(q, '').id, 'oferta'); }
  for (const q of ['Znajdź oferty pracy', 'Napisz odpowiedź na ofertę', 'Zapisz, że mam wysłać ofertę']) assert.ok(!wantsOffer(q), q);
  assert.equal(extractOffer('Liczę sumę. \nOferta: Malowanie\nCena: 1800 zł'), 'Oferta: Malowanie\nCena: 1800 zł');
  assert.equal(extractOffer('Czego ma dotyczyć oferta?'), null);
  const { allNotes, addNote } = await import('../src/notes-store.js'); const notes = (await import('../src/skills/notes.js')).default;
  addNote('Mleko'); addNote('Oferta: Malowanie\n1800 zł', 'oferta'); notes.run({ action: 'clear' }, {});
  assert.deepEqual(allNotes().map(n => n.kind), ['oferta']);
  assert.deepEqual(first('Otwórz notatnik'), ['notatki', { action: 'open' }]);
});
test('kategorie notatek', async () => {
  const N = await import('../src/notes-store.js'), { store } = await import('../src/settings.js'), { snapshot, applyChanges } = await import('../src/sync.js'), skill = (await import('../src/skills/notes.js')).default, before = store.get('notes', []); store.set('notes', []);
  const is = (q, want) => { const [name, i] = first(q) ?? []; assert.equal(name, 'notatki', q); for (const k in want) assert.equal(i[k], want[k], `${q}: ${k}`); };
  is('Zapisz w kategorii praca: spotkanie jutro o 10', { action: 'add', cat: 'Praca', text: 'spotkanie jutro o 10' }); is('Zanotuj w kategorii dom wymienić żarówkę', { cat: 'Dom', text: 'wymienić żarówkę' }); is('Dodaj notatkę w kategorii budowa: kupić cement', { cat: 'budowa', text: 'kupić cement' }); is('Notatka do domu: pomalować płot', { cat: 'Dom' });
  is('Pokaż notatki z pracy', { action: 'list', cat: 'Praca' }); is('Moje notatki', { action: 'list', cat: undefined }); is('Przenieś ostatnią notatkę do kategorii pomysły', { action: 'move' }); is('Jakie mam kategorie', { action: 'cats' });
  is('Zapisz notatkę jutro ma padać', { action: 'add', text: 'jutro ma padać' }); is('Zapisz notatkę: do domu, a potem do sklepu', { cat: undefined });
  is('Usuń notatkę o mleku', { action: 'one' }); is('Usuń ostatnią notatkę', { action: 'last' }); is('Usuń notatki', { action: 'clear', ask: true }); is('Usuń notatki z kategorii praca', { action: 'clear', cat: 'Praca', ask: true });
  skill.run({ action: 'add', cat: 'budowa', text: 'Cement' }, {}); skill.run({ action: 'add', cat: 'Budowa', text: 'Piasek' }, {}); skill.run({ action: 'add', text: 'Luźna' }, {}); assert.deepEqual(N.usedCats(), ['Budowa']); assert.equal(N.findCat('budowy'), 'Budowa'); assert.equal(N.findCat('samochód'), null);
  assert.match(skill.run({ action: 'list', cat: 'budowy' }, {}).say, /masz 2 notatki: Cement; Piasek/); const moved = skill.run({ action: 'move', cat: 'pomysły' }, {}); assert.equal(N.allNotes().at(-1).cat, 'Pomysły'); moved.undo(); assert.equal(N.allNotes().at(-1).cat, undefined);
  const snap = snapshot(), [k, v] = Object.entries(snap).find(([, x]) => x.text === 'Cement'); assert.equal(v.cat, 'Budowa'); await applyChanges([{ key: k, value: { ...v, cat: 'Dom' } }]); assert.equal(N.allNotes().find(n => n.text === 'Cement').cat, 'Dom');
  const q = skill.run({ action: 'clear', cat: 'Budowa', ask: true }, {}); assert.match(q.say, /Usunąć 1 notatkę/); assert.equal(N.allNotes().length, 3); q.picks[0].run(); assert.deepEqual(N.allNotes().map(n => n.text), ['Cement', 'Luźna']);
  N.markAudio(N.allNotes()[0].id, true); assert.ok(Object.values(snapshot()).some(x => x.video && x.audio)); store.set('notes', before);
});
test('przypomnienia', async () => {
  const { parseReminder } = await import('../src/skills/reminder.js'); const now = new Date(2026, 11, 23, 14, 0); // środa
  const c = (q, at, text) => { const r = parseReminder(q, now); assert.equal(r?.at, at, q); assert.equal(r.text, text, q); };
  c('Przypomnij mi w piątek o 10 zadzwonić do klienta', '2026-12-25T10:00', 'zadzwonić do klienta');
  c('Przypomnij mi, żebym jutro o 8:30 wysłał ofertę.', '2026-12-24T08:30', 'wysłał ofertę');
  c('przypomnij mi za 10 minut o praniu', '2026-12-23T14:10', 'o praniu');
  c('Przypomnij mi za godzinę wyłączyć piekarnik', '2026-12-23T15:00', 'wyłączyć piekarnik');
  c('Przypomnij mi o osiemnastej trzydzieści o treningu', '2026-12-23T18:30', 'o treningu');
  c('Przypomnij mi jutro wieczorem podlać kwiaty', '2026-12-24T19:00', 'podlać kwiaty');
  c('Przypomnij mi 5 stycznia o fakturze', '2027-01-05T09:00', 'o fakturze');
  c('Przypomnij mi za tydzień o przeglądzie auta', '2026-12-30T09:00', 'o przeglądzie auta');
  c('Przypomnij mi jutro kupić 3 chleby', '2026-12-24T09:00', 'kupić 3 chleby');
  c('Ustaw przypomnienie na 20: leki', '2026-12-23T20:00', 'leki');
  c('Miko, przypomnij mi o 7 o lekach', '2026-12-24T07:00', 'o lekach');
  assert.equal(parseReminder('Przypomnij mi o mleku', now).action, 'ask');
  assert.equal(parseReminder('Przypomnij mi, kto napisał Lalkę', now), null);
  assert.equal(parseReminder('Przypomnij mi dziś o 10 o spotkaniu', now).action, 'past');
  assert.equal(first('Pokaż przypomnienia')[1].action, 'list');
});
test('moje tematy', () => {
  for (const q of ['Wyszukaj', 'Moje tematy', 'Pokaż moje tematy']) assert.deepEqual(first(q), ['moje_tematy', { action: 'open' }], q);
  assert.deepEqual(first('Śledź temat żużel w Tarnowie')[1], { action: 'add', topic: 'żużel w Tarnowie' });
  assert.deepEqual(first('Wyszukaj najciekawsze informacje o fotowoltaice')[1], { action: 'open', topic: 'fotowoltaice' });
  assert.notEqual(first('Wyszukaj najlepszą pralkę')?.[0], 'moje_tematy');
});
test('dziennik błędów nie zapisuje kluczy ani treści', async () => {
  const { log, entries, redact } = await import('../src/log.js');
  const s = redact('GET https://x.pl/v1/a?key=AIzaTajny ya29.abc sk-ant-xyz jan@firma.pl "Klient z Krakowa chce dwa pokoje za 1800"');
  assert.ok(!/Tajny|abc|xyz|jan@|Krakowa/.test(s), s);
  for (let i = 0; i < 130; i++) log('błąd', `nr ${i}`); log('błąd', 'nr 129');
  assert.equal(entries().length, 100); assert.equal(entries().at(-1).n, 2);
  log('błąd', { tajne: 'rozmowa' }); assert.equal(entries().at(-1).text, '[obiekt]');
});
test('proste zadania i listy', async () => {
  const { solve, default: s } = await import('../src/skills/solve.js');
  assert.deepEqual(solve('2x+5=15'), [5]); assert.deepEqual(solve('x^2-5x+6=0'), [2, 3]); assert.deepEqual(solve('3(x-2)=x+4'), [5]); assert.deepEqual(solve('x^2+1=0'), []); assert.deepEqual(solve('x=x+1'), []); assert.equal(solve('2x=x+x'), 'all'); assert.throws(() => solve('x^3=8'));
  const say = q => { const m = first(q); assert.equal(m?.[0], 'zadania_matematyczne', q); return s.run(m[1]).say.replace(/\u00a0/g, ' '); };
  assert.match(say('Rozwiąż równanie 2x + 5 = 15'), /x równa się 5/); assert.match(say('2 x plus 3 równa się 9'), /równa się 3/);
  assert.match(say('Ile to 250 zł po rabacie 20%'), /200 zł/); assert.match(say('Ile to brutto z 1000 zł'), /1230 zł/); assert.match(say('ile to 1000 netto brutto'), /1230 zł/);
  assert.match(say('ile to netto z 1230'), /Netto to 1000 zł/); assert.match(say('średnia z 4, 5 i 3'), /to 4\./);
  for (const q of ['Ile to jest 12 razy 7?', 'policz 15% z 240', 'Ile kosztuje euro?', 'Ile to 5 kilometrów w milach']) assert.notEqual(first(q)?.[0], 'zadania_matematyczne', q);
  assert.deepEqual(first('Moje listy'), ['listy', { action: 'open' }]); assert.equal(first('Pokaż listę zakupów')[1].action, 'list');
});
test('przypomnienia cykliczne', async () => {
  const { parseRepeat, describeRepeat, default: s } = await import('../src/skills/reminder.js'); const { nextAt } = await import('../src/reminders.js');
  const now = new Date(2026, 11, 23, 14, 0); // środa
  const c = (q, repeat, text) => { const r = parseRepeat(q, now); assert.deepEqual(r?.repeat, repeat, q); assert.equal(r.text, text, q); };
  c('Przypominaj mi codziennie o 8 i 20 o lekach', { times: ['08:00', '20:00'] }, 'o lekach');
  c('Przypominaj mi o 8 o lekach', { times: ['08:00'] }, 'o lekach');
  c('Przypominaj mi codziennie rano i wieczorem, żebym wziął tabletkę', { times: ['08:00', '20:00'] }, 'wziął tabletkę');
  c('Przypomnij mi w każdy poniedziałek o 9 o fakturach', { days: [1], times: ['09:00'] }, 'o fakturach');
  c('Przypominaj mi we wtorki i czwartki o 17:30 o treningu', { days: [2, 4], times: ['17:30'] }, 'o treningu');
  c('Przypominaj mi w dni robocze o ósmej trzydzieści wziąć 2 tabletki', { days: [1, 2, 3, 4, 5], times: ['08:30'] }, 'wziąć 2 tabletki');
  c('Przypominaj mi co 8 godzin od teraz o antybiotyku', { times: ['07:00', '15:00', '23:00'] }, 'od teraz o antybiotyku');
  c('Przypominaj mi co 12 godzin o 7 o antybiotyku', { times: ['07:00', '19:00'] }, 'o antybiotyku');
  c('Przypominaj mi co miesiąc 10 o 12 o czynszu', { monthday: 10, times: ['12:00'] }, 'o czynszu');
  c('Przypominaj mi co tydzień w niedzielę podlać kwiaty', { days: [0], times: ['09:00'] }, 'podlać kwiaty');
  assert.equal(parseRepeat('Przypomnij mi w piątek o 10 zadzwonić do klienta', now), null);
  assert.equal(parseRepeat('Przypominaj mi o lekach', now).action, 'ask'); assert.equal(parseRepeat('Przypominaj mi co drugi dzień o 8 o lekach', now).action, 'unsupported');
  assert.equal(nextAt({ times: ['08:00', '20:00'] }, now.getTime()), new Date(2026, 11, 23, 20).getTime());
  assert.equal(nextAt({ times: ['09:00'], days: [1] }, now.getTime()), new Date(2026, 11, 28, 9).getTime());
  assert.equal(nextAt({ times: ['09:00'], monthday: 31 }, new Date(2027, 1, 1).getTime()), new Date(2027, 2, 31, 9).getTime());
  assert.equal(describeRepeat({ times: ['08:00', '20:00'] }), 'codziennie o 8:00 i 20:00'); assert.equal(describeRepeat({ times: ['17:30'], days: [2, 4] }), 'we wtorki i czwartki o 17:30');
  const run = (q) => s.run(s.match(q), {});
  await run('Przypominaj mi codziennie o 8 o lekach'); await run('Przypominaj mi co miesiąc 10 o czynszu');
  assert.match((await run('Usuń przypomnienie o lekach')).say, /Usunąłem: o lekach/); assert.match((await run('Pokaż przypomnienia')).say, /Masz 1 .*czynszu/);
});
test('oszustwa', async () => {
  const { checkText } = await import('../src/scam.js'); const level = t => checkText(t).level;
  for (const t of ['InPost: Twoja paczka została wstrzymana. Dopłać 1,50 zł: https://inpost-doplata.click/pl', 'Twoje konto mBank zostało zablokowane, zaloguj się tutaj http://mbank-pl.top', 'Mamo, telefon mi się zepsuł, to mój nowy numer. Podaj kod BLIK', 'Zainstaluj AnyDesk, konsultant pomoże odzyskać środki', 'https://a11egro.pl.xyz/oferta', 'PGE: w dniu jutrzejszym nastąpi odłączenie energii, zaległość 6,20 zł, kliknij https://pge-platnosc.info'])
    assert.equal(level(t), 'bad', t);
  for (const t of ['Cześć, będę o 18, kupić coś?', 'InPost: paczka czeka w paczkomacie WAW123, kod odbioru 123456. https://inpost.pl/sledzenie', 'https://www.allegro.pl/oferta/123', 'Dzień dobry, w załączniku faktura za grudzień', 'https://info.mobywatel.gov.pl/', 'Wykonawca: malowanie, kontakt jan@firma.com.pl']) assert.equal(level(t), 'ok', t);
  assert.equal(first('Czy to oszustwo: dopłać do paczki https://dpd-pl.top')[0], 'kontrola_oszustwa'); assert.deepEqual(first('Sprawdź podejrzany SMS'), ['kontrola_oszustwa', { open: true }]);
  assert.deepEqual(first('Sprawdź załącznik'), ['kontrola_oszustwa', { open: true }]);
  assert.equal(pickAgent('Dostałem dziwny mail, chyba phishing', '').id, 'straznik');
});
test('tłumacz i werdykt antywirusów', async () => {
  const t = q => { const r = first(q); return r?.[0] === 'tlumacz' ? r[1] : null; };
  assert.deepEqual(t('Przetłumacz na angielski: dzień dobry'), { lang: 'en-GB', text: 'dzień dobry' });
  assert.deepEqual(t('Przetłumacz zapraszam na obiad na niemiecki'), { lang: 'de-DE', text: 'zapraszam na obiad' });
  assert.deepEqual(t('Przetłumacz to na polski'), { lang: 'pl-PL', text: '' }); assert.deepEqual(t('Otwórz tłumacza'), {}); assert.equal(t('Jaka jest pogoda'), null);
  const { verdict, safeName } = await import('../src/vt.js');
  assert.equal(verdict({ malicious: 12, undetected: 50 }).level, 'bad'); assert.equal(verdict({ malicious: 1, undetected: 60 }).level, 'warn'); assert.equal(verdict({ undetected: 60 }).level, 'ok'); assert.equal(verdict({}).level, 'warn');
  assert.equal(safeName('Umowa Jan Kowalski.PDF'), 'plik.pdf');
  const { redact } = await import('../src/log.js'); assert.ok(!redact('klucz ' + 'a1'.repeat(32)).includes('a1a1'));
});
test('synchronizacja: trzy urządzenia, losowe zmiany, nic nie ginie', async () => {
  const { merge } = await import('../src/merge.js'); let now = 1000, seed = 7; const rnd = n => (seed = (seed * 16807) % 2147483647) % n;
  const dev = () => ({ data: {}, meta: {} });
  const apply = (d, r) => { for (const c of r.apply) if (c.value === null) delete d.data[c.key]; else d.data[c.key] = c.value; for (const l of r.losers) d.data[`N:k${now}${rnd(1e6)}`] = { ...l.value }; d.meta = r.meta; };
  const sync = (d, cloud, lost, stale) => { const r = merge(d.data, d.meta, stale && cloud.old ? cloud.old : cloud.items, now++); apply(d, r); if (r.push && !lost) { cloud.old = cloud.items; cloud.items = r.items; } };
  const a = dev(), b = dev(), cloud = { items: {} };
  a.data = { 'N:1': { text: 'a' }, 'L:mleko': { o: 1, d: 0 } }; b.data = { 'N:2': { text: 'b' }, 'L:mleko': { o: 1, d: 0 } };
  sync(a, cloud); sync(b, cloud); sync(a, cloud); assert.deepEqual(a.data, b.data); assert.equal(Object.keys(a.data).length, 3);
  delete a.data['N:2']; sync(a, cloud); sync(b, cloud); assert.ok(!('N:2' in b.data), 'usunięcie');
  a.data['N:1'] = { text: 'a z telefonu' }; b.data['N:1'] = { text: 'a z komputera' }; sync(a, cloud); sync(b, cloud); sync(b, cloud); sync(a, cloud);
  assert.deepEqual(a.data, b.data); assert.deepEqual(Object.values(a.data).map(v => v.text).filter(Boolean).sort(), ['a z komputera', 'a z telefonu']);
  delete a.data['N:1']; b.data['N:1'] = { text: 'jednak ważne' }; sync(a, cloud); sync(b, cloud); sync(a, cloud); assert.equal(a.data['N:1'].text, 'jednak ważne', 'edycja wygrywa z usunięciem');
  b.data['N:9'] = { text: 'zgubiony zapis' }; sync(b, cloud, true); sync(a, cloud); sync(b, cloud); sync(a, cloud); assert.equal(a.data['N:9'].text, 'zgubiony zapis');
  { const x = dev(), y = dev(), c = { items: {} }; x.data['N:1'] = { text: '1' }; sync(x, c); sync(y, c); y.data['N:1'] = { text: '2' }; sync(y, c); sync(x, c); sync(y, c); assert.deepEqual(x.data, { 'N:1': { text: '2' } }, 'zwykła edycja nie robi kopii'); assert.deepEqual(y.data, x.data); }
  for (let round = 0; round < 2000; round++) { // każda napisana treść, której nikt nie usunął, musi przetrwać
    const ds = [dev(), dev(), dev()], c = { items: {} }, wrote = new Set(), dead = new Set();
    for (let i = 0; i < 30; i++) {
      const d = ds[rnd(3)], keys = Object.keys(d.data), what = rnd(6);
      if (what === 0 || !keys.length) { d.data[`N:${round}-${i}`] = { text: `t${i}` }; wrote.add(`t${i}`); }
      else if (what === 1) { const k = keys[rnd(keys.length)]; dead.add(d.data[k].text); d.data[k] = { text: `t${i}` }; wrote.add(`t${i}`); }
      else if (what === 2) { const k = keys[rnd(keys.length)]; dead.add(d.data[k].text); delete d.data[k]; }
      else sync(d, c, rnd(5) === 0, rnd(4) === 0);
    }
    for (let i = 0; i < 5; i++) for (const d of ds) sync(d, c);
    assert.deepEqual(ds[0].data, ds[1].data); assert.deepEqual(ds[1].data, ds[2].data);
    const left = new Set(Object.values(ds[0].data).map(v => v.text)); for (const t of wrote) if (!dead.has(t)) assert.ok(left.has(t), `runda ${round}: zginęło ${t}`);
  }
});
test('spotkania', async () => {
  const { parseEvent, toEvent } = await import('../src/skills/event.js'), { calendarLink } = await import('../src/events.js'); const now = new Date(2026, 11, 24, 9); // czwartek
  const c = (q, want) => assert.deepEqual(parseEvent(q, now), want, q);
  c('Dodaj spotkanie z klientem jutro o 10', { title: 'Spotkanie z klientem', start: '2026-12-25T10:00', end: '2026-12-25T11:00' });
  c('Dodaj spotkanie z panem Nowakiem w poniedziałek od 10 do 12:30', { title: 'Spotkanie z panem Nowakiem', start: '2026-12-28T10:00', end: '2026-12-28T12:30' });
  c('Wpisz do kalendarza wizytę u dentysty 5 stycznia o 15:30 na pół godziny', { title: 'Wizyta u dentysty', start: '2027-01-05T15:30', end: '2027-01-05T16:00' });
  c('Umów mnie z Anią w piątek o 18 na 2 godziny', { title: 'Spotkanie z Anią', start: '2026-12-25T18:00', end: '2026-12-25T20:00' });
  c('Dodaj do kalendarza urlop 2 stycznia na cały dzień', { title: 'Urlop', start: '2027-01-02', allDay: true });
  c('Dodaj trening jutro o 19 do kalendarza', { title: 'Trening', start: '2026-12-25T19:00', end: '2026-12-25T20:00' });
  assert.equal(parseEvent('Dodaj spotkanie', now).open, true); assert.deepEqual(parseEvent('Dodaj spotkanie z klientem jutro', now), { open: true, title: 'Spotkanie z klientem', start: '2026-12-25', length: 60 });
  assert.equal(parseEvent('Dodaj spotkanie z klientem dziś o 8', now).past, true);
  for (const q of ['Dodaj mleko do listy zakupów', 'Dodaj spotkanie do listy zadań', 'Jakie mam spotkania jutro?', 'Zapisz: klient z Krakowa', 'Zaplanuj mi jutrzejszy dzień', 'Przypomnij mi jutro o 10 o spotkaniu', 'Dodaj przypomnienie jutro o 10']) assert.equal(parseEvent(q, now), null, q);
  assert.equal(first('Dodaj spotkanie z klientem jutro o 10')[0], 'dodaj_spotkanie'); assert.equal(first('Przesuń spotkanie z klientem na piątek')[0], 'zmiana_spotkania');
  const u = new URL(calendarLink(toEvent({ title: 'Kawa & ciasto', start: '2026-12-25T23:30' }))); assert.equal(u.searchParams.get('dates'), '20261225T233000/20261226T003000'); assert.equal(u.searchParams.get('text'), 'Kawa & ciasto');
  assert.equal(new URL(calendarLink(toEvent({ title: 'U', start: '2026-12-31' }))).searchParams.get('dates'), '20261231/20270101');
});
test('kalendarz: cykliczne, zajętość, przypomnienia', async () => {
  const { parseEvent, reminderToCalendar, saveEvent } = await import('../src/skills/event.js'), { parseFree, freeAnswer } = await import('../src/skills/calendar.js'), { rule } = await import('../src/events.js'); const now = new Date(2026, 11, 24, 9);
  assert.deepEqual(parseEvent('Dodaj spotkanie zespołu w każdy poniedziałek o 9', now), { title: 'Spotkanie zespołu', start: '2026-12-28T09:00', end: '2026-12-28T10:00', repeat: { days: [1] } });
  assert.deepEqual(parseEvent('Dodaj do kalendarza angielski we wtorki i czwartki od 17 do 18:30', now), { title: 'Angielski', start: '2026-12-24T17:00', end: '2026-12-24T18:30', repeat: { days: [2, 4] } });
  assert.deepEqual(parseEvent('Dodaj do kalendarza urodziny Ani 5 stycznia co roku na cały dzień', now), { title: 'Urodziny Ani', start: '2027-01-05', allDay: true, repeat: { yearly: true } });
  assert.equal(parseEvent('Dodaj spotkanie co drugi tydzień o 9', now).open, true);
  assert.equal(rule({ days: [1, 3] }), 'FREQ=WEEKLY;BYDAY=MO,WE'); assert.equal(rule({}), 'FREQ=DAILY'); assert.equal(rule({ monthday: 10 }), 'FREQ=MONTHLY;BYMONTHDAY=10');
  const s = await saveEvent({ title: 'X', start: '2026-12-24T09:00', end: '2026-12-24T09:30', repeat: { days: [1] } }), u = new URL(s.links[0].url); assert.equal(u.searchParams.get('dates'), '20261228T090000/20261228T093000'); assert.equal(u.searchParams.get('recur'), 'RRULE:FREQ=WEEKLY;BYDAY=MO'); assert.match(s.say, /X, w poniedziałki o 9:00/);
  assert.equal((await reminderToCalendar({ text: 'o lekach', repeat: { times: ['08:00', '20:00'] } })).length, 2);
  assert.deepEqual(first('Przypominaj mi codziennie o 8 o lekach i dodaj do kalendarza')[1], { repeat: { times: ['08:00'] }, text: 'o lekach', calendar: true }); assert.equal(first('Przypominaj mi codziennie o 8 o lekach')[1].calendar, undefined);
  assert.deepEqual(parseFree('Czy jutro o 14 jestem wolny?'), { day_offset: 1, busy: [840, 900] }); assert.deepEqual(parseFree('Kiedy mam dziś wolne?'), { day_offset: 0, free: true });
  assert.deepEqual(parseFree('Czy jestem zajęty jutro od 10 do 12?'), { day_offset: 1, busy: [600, 720] }); for (const q of ['Czy są wolne pokoje w Krakowie?', 'Kto wymyślił wolny rynek', 'Mów wolniej']) assert.equal(parseFree(q), null, q);
  const e = (title, a, b, more) => ({ title, start: new Date(2026, 11, 25, a), end: new Date(2026, 11, 25, b), ...more }), ev = [e('Klient', 10, 12), e('Dentysta', 11, 13), e('Luźne', 15, 16, { free: true }), { title: 'Święta', start: '2026-12-25', end: '2026-12-26', allDay: true }];
  assert.match(freeAnswer({ day_offset: 1, busy: [660, 720] }, ev, now), /^Nie, jutro o 11:00 masz: Klient, 10:00 do 12:00; Dentysta/); assert.match(freeAnswer({ day_offset: 1, busy: [900, 960] }, ev, now), /^Tak, jutro o 15:00 masz wolne\. Na cały dzień masz wpisane: Święta\./);
  assert.match(freeAnswer({ day_offset: 1, free: true }, ev, now), /^Jutro masz wolne: od 8:00 do 10:00, od 13:00 do 20:00\./); assert.match(freeAnswer({ day_offset: 0, free: true }, [], now), /od 9:00 do 20:00/);
  assert.equal(first('Co mam dziś do zrobienia?')[0], 'skrot_dnia'); assert.equal(first('Co mam dziś w kalendarzu?')[0], 'kalendarz_google');
});
test('kalendarz: miesiąc, wolny termin, cudze kalendarze', async () => {
  const { parseSpan, parseSlot, parseWho, matchCalendar } = await import('../src/skills/calendar.js'), { slots } = await import('../src/free.js'); const now = new Date(2026, 11, 24, 9);
  assert.deepEqual(parseSpan('w tym miesiącu', now), { day_offset: 0, days: 8, label: 'do końca miesiąca' }); assert.deepEqual(parseSpan('w przyszłym miesiącu', now), { day_offset: 8, days: 31, label: 'w przyszłym miesiącu' });
  assert.deepEqual(parseSpan('w lutym', now), { day_offset: 39, days: 28, label: 'w lutym' }); assert.deepEqual(parseSpan('w przyszłym tygodniu', now), { day_offset: 4, days: 7, label: 'w przyszłym tygodniu' }); assert.equal(parseSpan('w tym tygodniu', now).days, 4);
  assert.deepEqual(parseSlot('Znajdź wolny termin na pół godziny w przyszłym tygodniu po południu', now), { find: 30, day_offset: 4, days: 7, label: 'w przyszłym tygodniu', part: 'pm' }); assert.deepEqual(parseSlot('Znajdź termin wolny', now), { find: 60, day_offset: 0, days: 14 });
  for (const q of ['Znajdź wolny termin', 'Pokaż spotkania w tym miesiącu', 'Spotkania w tym miesiącu', 'Czy Ania jest wolna jutro o 14?', 'Pokaż kalendarz Ani w przyszłym tygodniu', 'Jakie mam kalendarze?', 'Kiedy mam dziś wolne?']) assert.equal(first(q)[0], 'kalendarz_google', q);
  assert.equal(parseWho('Czy Ania jest wolna jutro o 14?'), 'ania'); assert.equal(parseWho('Co jest w kalendarzu Marka jutro?'), 'marka'); for (const q of ['Co mam dziś w kalendarzu?', 'Co mam w kalendarzu jutro?', 'Czy jutro jestem wolny?', 'Pokaż kalendarz na piątek']) assert.equal(parseWho(q), null, q);
  const names = ['jan@example.com', 'Ania Kowalska', 'Marek', 'Maria']; assert.deepEqual(matchCalendar('ani', names), ['Ania Kowalska']); assert.deepEqual(matchCalendar('marka', names), ['Marek']); assert.deepEqual(matchCalendar('zosi', names), []);
  const e = (d, a, b, more) => ({ title: 'x', start: new Date(2026, 11, d, a), end: new Date(2026, 11, d, b), ...more }), o = { first: new Date(2026, 11, 28), days: 5, minutes: 60, hours: [8, 18], now };
  const ev = [e(28, 8, 10), e(28, 10, 11), { title: 'Urlop', start: '2026-12-29', end: '2026-12-30', allDay: true }]; assert.deepEqual(slots(ev, o).map(x => new Date(x).toString().slice(8, 21)), ['28 2026 11:00', '30 2026 08:00', '31 2026 08:00']);
  assert.deepEqual(slots([e(28, 9, 17)], { ...o, days: 1 }).map(x => new Date(x).getHours()), [8, 17]); assert.deepEqual(slots([e(28, 8, 18)], { ...o, days: 1 }), []); assert.deepEqual(slots([], { ...o, first: new Date(2026, 11, 26), days: 2 }), []);
});
test('dane widżetu', async () => {
  const { snapshot } = await import('../src/widget.js'), { store } = await import('../src/settings.js'); const now = new Date(2026, 11, 24, 9).getTime(), before = { r: store.get('reminders', []), z: store.get('list-zadania', []) };
  store.set('reminders', [{ id: 1, at: now + 36e5, text: 'o fakturze' }, { id: 2, at: now - 1, text: 'stare' }, { id: 3, repeat: { times: ['08:00', '20:00'] }, text: 'leki' }]); store.set('list-zadania', ['Zadzwonić']);
  const s = snapshot(now); assert.equal(s.items.length, 15); assert.deepEqual(s.items[0], { at: now + 36e5, text: 'o fakturze' }); assert.ok(s.items.every((x, i, a) => !i || a[i - 1].at <= x.at)); assert.deepEqual(s.tasks, ['Zadzwonić']);
  store.set('reminders', before.r); store.set('list-zadania', before.z);
});
test('odkładanie i pilnowanie przypomnień', async () => {
  const R = await import('../src/reminders.js'), { parseMove, default: skill } = await import('../src/skills/reminder.js'), { snapshot, applyChanges } = await import('../src/sync.js'), { store } = await import('../src/settings.js'), { planMeetings } = await import('../src/meetings.js'); const now = new Date(2026, 11, 24, 9), m = q => parseMove(q, now), H = 36e5;
  assert.deepEqual(m('Odłóż na 18'), { action: 'move', at: '2026-12-24T18:00', text: '' }); assert.deepEqual(m('Odłóż leki o godzinę'), { action: 'move', at: '2026-12-24T10:00', text: 'leki' });
  assert.deepEqual(m('Przełóż przypomnienie o fakturze na jutro'), { action: 'move', at: '2026-12-25T09:00', text: 'o fakturze', sameHour: true }); assert.deepEqual(m('Odłóż to na jutro na 7:30'), { action: 'move', at: '2026-12-25T07:30', text: '' });
  assert.equal(m('Odłóż na 28 grudnia o 12').at, '2026-12-28T12:00'); assert.equal(m('Odłóż na później').at, '2026-12-24T10:00'); assert.equal(m('Odłóż na wieczór').at, '2026-12-24T19:00'); assert.equal(m('Odłóż o 15 minut').at, '2026-12-24T09:15'); assert.equal(m('Odłóż').action, 'moveask'); assert.equal(m('Przesuń spotkanie z klientem na piątek'), null);
  const T = Date.now(), old = store.get('reminders', []), d = new Date(T - H), p = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  store.set('reminders', [{ id: 1, at: T - H, text: 'o fakturze', made: T - 9 * H }, { id: 2, at: T + 23 * H, text: 'o lekach', repeat: { times: [p] }, made: T - 9 * H }, { id: 3, at: T - H, text: 'dawne, bez daty' }, { id: 4, at: T + 5 * H, text: 'pranie', made: T }]);
  assert.deepEqual(R.waiting().map(r => r.id).sort(), [1, 2]); assert.deepEqual(R.upcoming().map(r => r.id), [4, 2]); assert.ok(snapshot()['R:1'] && !snapshot()['R:3']);
  await R.moveReminder(1, T + 2 * H); assert.deepEqual(R.waiting().map(r => r.id), [2]);
  const n = await R.moveReminder(2, T + H); assert.equal(n.of, 2); assert.equal(R.waiting().length, 0); assert.equal(R.allReminders().find(r => r.id === 2).repeat.times[0], p); await R.markDone(n.id); assert.ok(R.allReminders().find(r => r.id === 2).last && !R.allReminders().some(r => r.id === n.id));
  store.set('reminders', [{ id: 1, at: T - H, text: 'o fakturze', made: T - 9 * H }]); assert.deepEqual(skill.match('Zrobione'), { action: 'done', id: 1 }); assert.equal(skill.match('Zrobiłem pranie'), null); await skill.run({ action: 'done', id: 1 }, {}); assert.equal(R.allReminders().length, 0); assert.deepEqual(skill.match('Zrobione'), { action: 'done' });
  await applyChanges([{ key: 'R:9', value: { text: 'z telefonu', at: T - 6e4, made: T - H } }]); assert.equal(R.waiting()[0].id, 9); assert.ok(R.allReminders()[0].rang); store.set('reminders', old);
  assert.equal(planMeetings([{ title: 'a', start: T + 10 * 6e4 }, { title: 'b', start: T + H }, { title: 'c', start: T + H, allDay: true }], T).length, 1);
});
test('nazwiska, klienci i telefon', async () => {
  const { bestNames, mentions } = await import('../src/names.js'), { default: clients } = await import('../src/skills/clients.js'), { default: phone, pickPeople } = await import('../src/skills/phone.js'), C = await import('../src/clients.js'), N = await import('../src/notes-store.js'), { store } = await import('../src/settings.js');
  const L = ['Ania Kowalska', 'Anna Nowak', 'Marek Zieliński', 'Maria Lis', 'Mama', 'Żona', 'Piotr Wójcik', 'Jan Kowalski', 'Serwis pieca'].map(name => ({ name })), b = q => bestNames(q, L).map(x => x.name);
  assert.deepEqual(b('Ani'), ['Ania Kowalska']); assert.deepEqual(b('Marka'), ['Marek Zieliński']); assert.deepEqual(b('mamy'), ['Mama']); assert.deepEqual(b('żony'), ['Żona']); assert.deepEqual(b('Piotra Wójcika'), ['Piotr Wójcik']); assert.deepEqual(b('Jana Kowalskiego'), ['Jan Kowalski']); assert.deepEqual(b('serwisu pieca'), ['Serwis pieca']); assert.deepEqual(b('hydraulika'), []);
  assert.ok(mentions('Rozmowa z panem Kowalskim o dachu', 'Jan Kowalski') && mentions('Oferta dla Nowaka', 'Adam Nowak') && !mentions('Nowy dach', 'Adam Nowak') && !mentions('Lista rzeczy', 'Maria Lis'));
  assert.equal(phone.match('Zadzwoń do Ani')?.who, 'Ani'); assert.equal(phone.match('Przypomnij mi zadzwonić do Ani'), null); assert.equal(first('Zadzwoń do Ani')[0], 'telefon'); assert.equal((await phone.run({ who: '500 600 700' })).call.number, '500600700');
  assert.equal(pickPeople('Ani', [{ name: 'Ania', number: '500 600 700' }, { name: 'Ania', number: '+48500600700' }, { name: 'Ania', number: '22 111 22 33' }]).length, 2);
  const old = [store.get('clients', []), store.get('notes', [])]; store.set('notes', []);
  await clients.run(clients.match('Dodaj klienta Jan Kowalski, telefon 500 600 700, jan@example.com'), {}); assert.deepEqual((({ name, phone, email }) => ({ name, phone, email }))(C.allClients()[0]), { name: 'Jan Kowalski', phone: '500 600 700', email: 'jan@example.com' });
  N.addNote('Kowalski chce dach do maja'); N.addNote('coś innego', 'notatka', C.allClients()[0].id); N.addNote('Zakupy'); assert.equal(C.historyOf(C.allClients()[0]).notes.length, 2);
  assert.match((await clients.run(clients.match('Co ustaliłem z Kowalskim?'), {})).say, /Jan Kowalski: wpisów: 2/); assert.equal(clients.match('Co wiesz o Wenus?'), null); C.removeClient(C.allClients()[0].id); assert.ok(!N.allNotes().some(n => n.client)); store.set('clients', old[0]); store.set('notes', old[1]);
});
test('dokumenty Word i szablony', async () => {
  const D = await import('../src/docx.js'), { autoFill, fileName, BUILTIN } = await import('../src/docs.js'), { strFromU8, unzipSync, zipSync, strToU8 } = await import('fflate'), fs = await import('node:fs');
  const x = strFromU8(unzipSync(D.textToDocx('# A & B\n- punkt\n| Poz | Cena |\n|---|---|\n| **x** | 5 <zł> |\nźdźbło'))['word/document.xml']); assert.ok(x.includes('A &amp; B') && x.includes('5 &lt;zł&gt;') && x.includes('<w:tbl>') && x.includes('źdźbło') && !x.includes('---'));
  assert.deepEqual(D.fieldsOf('{{a}} {{ b c }} {{a}}'), ['a', 'b c']); assert.equal(D.fillText('{{a}} {{b}}', { a: 'X', b: '' }), 'X {{b}}');
  const p = '<w:p><w:r><w:t>Dla {{kli</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>ent}} z </w:t></w:r><w:r><w:t>{{miasto}}</w:t></w:r></w:p>', w = zipSync({ 'word/document.xml': strToU8(p), 'word/header1.xml': strToU8('<w:p><w:t>{{data}}</w:t></w:p>') });
  assert.deepEqual(D.docxFields(w).sort(), ['data', 'klient', 'miasto']); const o = strFromU8(unzipSync(D.fillDocx(w, { klient: 'A&B\nII', miasto: '{{klient}}' }))['word/document.xml']); assert.equal(o.replace(/<w:br\/>/g, '/').replace(/<[^>]+>/g, ''), 'Dla A&amp;B/II z {{klient}}');
  assert.throws(() => D.docxFields(new Uint8Array(9)), /nie jest dokument/); assert.equal(fileName('Oferta: Jan/Kowalski "x"'), 'Oferta Jan Kowalski x.docx'); assert.deepEqual(autoFill(['klient', 'telefon klienta', 'moje dane'], { name: 'J', phone: '5' }, 'Ja'), { klient: 'J', 'telefon klienta': '5', 'moje dane': 'Ja' });
  assert.equal(strFromU8(unzipSync(D.textToDocx('| a | b |\n|---|---|\n|  |  |'))['word/document.xml']).match(/<w:tr>/g).length, 2); // pusty wiersz na podpisy
  if (process.env.DOCX_OUT) for (const t of BUILTIN) fs.writeFileSync(`${process.env.DOCX_OUT}/${t.id}.docx`, D.textToDocx(D.fillText(t.body, Object.fromEntries(D.fieldsOf(t.body).map(f => [f, `Próba: ${f}`])))));
});
test('rachunki, podsumowania, kopia i wersje', async () => {
  const S = await import('../src/summary.js'), B = await import('../src/backup.js'), { newer } = await import('../src/update.js'), { store, settings } = await import('../src/settings.js'), { readJson } = await import('../src/brain.js'), { mailQuery } = await import('../src/mail.js'), N = await import('../src/notes-store.js');
  for (const [k, v] of [['1 234,56 zł', '1234,56'], ['1.234,56', '1234,56'], [99.9, '99,90'], ['1,234.56', ''], [null, '']]) assert.equal(S.cleanBill({ kwota: k }).amount.replace('NaN', ''), v, String(k));
  assert.equal(S.cleanBill({ termin: '2026-13-40' }).due, ''); assert.deepEqual(S.cleanSummary({ ustalenia: ['a', null], zadania: 'x', terminy: [{ nazwa: 'z', data: '2027-01-05', godzina: '25:00' }, { nazwa: 'y', data: 'jutro' }] }), { title: 'Rozmowa', facts: ['a'], tasks: [], open: [], dates: [{ text: 'z', date: '2027-01-05', time: null }] });
  assert.ok(newer('v1.10.0', '1.9.9') && !newer('1.6.0', '1.6.0') && !newer('1.5.9', '1.6.0')); assert.deepEqual(readJson('```json\n{"a":1}\n```'), { a: 1 }); assert.throws(() => readJson('nie wiem'));
  const old = ['notes', 'reminders', 'clients'].map(k => [k, store.get(k, [])]); Object.assign(settings, { apiKey: 'TAJNE1', geminiKey: 'TAJNE2', vtKey: 'TAJNE3', googleSyncSecret: 'TAJNE4' });
  store.set('notes', []); N.addNote('ważne'); store.set('reminders', [{ id: 5, at: Date.now() + 9e6, text: 'r', made: 1 }]); store.set('list-zakupy', ['mleko']); const f = JSON.stringify(await B.makeBackup(false)); assert.ok(!/TAJNE/.test(f));
  store.set('notes', []); store.set('reminders', []); store.set('list-zakupy', ['chleb']); assert.equal((await B.restoreBackup(f)).notes, 1); assert.deepEqual(store.get('list-zakupy'), ['chleb', 'mleko']); assert.equal(store.get('reminders').length, 1); assert.equal((await B.restoreBackup(f)).notes, 0); await assert.rejects(B.restoreBackup('{}'), /nie jest kopia/);
  Object.assign(settings, { apiKey: '', geminiKey: '', vtKey: '', googleSyncSecret: '' }); store.set('list-zakupy', []); for (const [k, v] of old) store.set(k, v); assert.match(mailQuery('reply', 'x', 'odmów', 'Jan').system, /odmów[\s\S]*Jan/);
  for (const [q, d] of [['Zeskanuj fakturę', 'bill'], ['Moje dokumenty', 'docs'], ['Zrób protokół odbioru', 'docs'], ['Zrób kopię zapasową', 'backup'], ['Poczta', 'mail']]) assert.deepEqual([first(q)[0], first(q)[1].do], ['biuro', d], q);
});
test('godzina i data w wielu wersjach, także bez polskich znaków', async () => {
  const strip = s => s.replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const hour = ['Która godzina?', 'Podaj godzinę', 'Powiedz mi godzinę', 'Sprawdź godzinę', 'Miko, podaj mi proszę godzinę', 'Jaka jest godzina?', 'Czy możesz sprawdzić godzinę?', 'Która teraz jest godzina', 'Ile jest godzin', 'Godzina', 'Jaki mamy czas?', 'Która jest?', 'Wiesz, która jest godzina?', 'Pokaż aktualną godzinę'], day = ['Jaki mamy dzień?', 'Jaki dziś dzień', 'Jaki dzisiaj jest dzień', 'Jaki mamy dziś dzień tygodnia?', 'Podaj datę', 'Jaka jest dzisiejsza data?', 'Którego dziś mamy?', 'Który dzisiaj?', 'Co dziś za dzień?', 'Powiedz mi, jaki mamy dzień', 'Jaka data?'];
  for (const [list, what] of [[hour, 'time'], [day, 'date']]) for (const q of list) for (const v of [q, strip(q)]) assert.deepEqual([first(v)?.[0], first(v)?.[1].what], ['data_i_godzina', what], v);
  assert.equal(first('Która godzina w Krakowie?')[1].city, 'Krakowie'); assert.equal(first('która godzina w Nairobi')[1].city, 'Nairobi'); assert.equal(first('Która jest najdłuższa rzeka świata?'), undefined); assert.notEqual(first('Ustaw budzik na godzinę 7')?.[0], 'data_i_godzina'); assert.notEqual(first('Przypomnij mi za godzinę o praniu')?.[0], 'data_i_godzina'); assert.notEqual(first('Dodaj spotkanie jutro o godzinie 10')?.[0], 'data_i_godzina');
});
test('kalendarz bez AI: święta, dni wolne, niedziele handlowe, Księżyc', async () => {
  const { default: D, matchDate, easter, tradingSundays, moonAt } = await import('../src/skills/dates.js'), { localDate: L } = await import('../src/skills/util.js'), now = new Date(2026, 11, 22, 12), say = async q => { const i = matchDate(q, now); assert.ok(i, q); return (await D.run(i, {}, now)).say; };
  assert.deepEqual([2024, 2025, 2026, 2027, 2038].map(y => L(easter(y))), ['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2038-04-25']);
  assert.deepEqual(tradingSundays(2026).map(L), ['2026-01-25', '2026-03-29', '2026-04-26', '2026-06-28', '2026-08-30', '2026-12-06', '2026-12-13', '2026-12-20']); assert.deepEqual(tradingSundays(2028).map(L).slice(-3), ['2028-12-03', '2028-12-10', '2028-12-17']);
  // Meeus, przykład 49.a: nów 18 lutego 1977, 3:37 czasu dynamicznego
  assert.ok(Math.abs(moonAt(-283) - Date.UTC(1977, 1, 18, 3, 37)) < 20 * 6e4);
  for (const [q, re] of [['Ile dni do świąt?', /Boże Narodzenie: .*25 grudnia 2026, za 3 dni/], ['Ile do Wigilii', /za 2 dni/], ['Kiedy jest Wielkanoc?', /28 marca 2027/], ['Kiedy Boże Ciało', /27 maja 2027/], ['Kiedy tłusty czwartek', /4 lutego 2027/], ['Jaki dzień tygodnia będzie 3 maja?', /^Poniedziałek, 3 maja 2027/], ['Za ile dni 15 marca', /za 83 dni/], ['Ile do weekendu', /Sobota, 26 grudnia/], ['Ile dni ma luty 2028', /29 dni/], ['Czy rok 2028 jest przestępny?', /^Tak/], ['Czy jutro jest wolne?', /^Nie/], ['Czy pojutrze jest wolne', /^Tak.*Wigilia/], ['Kiedy zmiana czasu?', /28 marca 2027.*letni/], ['Kiedy niedziela handlowa?', /31 stycznia 2027/], ['Czy jutro sklepy są otwarte', /^Tak/], ['Który tydzień roku', /52\./], ['Kiedy najbliższe święto', /Wigilia/], ['Kiedy dzień matki', /26 maja 2027/]]) assert.match(await say(q), re, q);
  for (const q of ['Kiedy mam spotkanie?', 'Ile kosztuje chleb', 'Czy jutro mam wolne?', 'Kiedy jest mecz', 'Ile to 100 euro', 'Ile dni gotować bigos', 'Kiedy jest spotkanie wigilijne']) assert.equal(matchDate(q, now), null, q);
});
test('drobiazgi bez AI', async () => {
  const { default: B, password } = await import('../src/skills/bits.js'), go = async (q, c = {}) => { const m = B.match(q); assert.ok(m, q); return B.run(m, c); };
  assert.equal((await go('Przeliteruj Łódź')).say, 'Ł, Ó, D, Ź.'); assert.match((await go('Ile liter ma słowo kot')).say, /3 litery/); assert.match((await go('Wylosuj liczbę od 5 do 5')).say, /5/); assert.match((await go('Wybierz pizza czy burger?')).say, /pizza|burger/);
  const p = await go('Wygeneruj hasło'); assert.ok(p.show.length === 16 && !p.say.includes(p.show)); assert.equal(new Set(Array.from({ length: 200 }, () => password())).size, 200); assert.equal((await go('Powtórz', { last: () => 'abc' })).say, 'abc'); assert.match((await go('Numer na pogotowie')).say, /999/);
  for (const q of ['Wybierz film na wieczór', 'Policz VAT od 100', 'Zapisz numer na policję w notatkach']) assert.equal(B.match(q), null, q);
});

test('codzienne polecenia działają bez AI', () => {
  localStorage.d = {};
  const is = (q, name, part = {}) => { const [n, i] = first(q) ?? []; assert.equal(n, name, q); for (const [k, v] of Object.entries(part)) assert.deepEqual(i[k], v, `${q}: ${k}`); };
  is('Kup mleko i chleb', 'listy', { list: 'zakupy', action: 'add', items: ['mleko', 'chleb'] });
  is('Dopisz jajka do listy', 'listy', { items: ['jajka'] });
  is('Usuń mleko z listy zakupów', 'listy', { action: 'done', items: ['mleko'] });
  is('Wyczyść listę zakupów', 'listy', { action: 'clear' });
  is('Nie zapomnij o praniu za godzinę', 'przypomnienia', { text: 'o praniu' });
  is('Mów wolniej', 'sterowanie', { k: 'rate' }); is('Tryb ciemny', 'sterowanie', { k: 'theme', name: 'ciemny' }); is('Włącz latarkę', 'sterowanie', { k: 'torch', on: true });
  is('Jak powiedzieć dziękuję po niemiecku', 'tlumacz', { lang: 'de-DE', text: 'dziękuję' });
  is('Stolica Australii', 'stolice'); is('Otwórz YouTube', 'otworz', { site: 'youtube' }); is('Znajdź notatkę o bramie', 'notatki', { action: 'find' });
  is('Co nowego w sporcie', 'wiadomosci', { topic: 'sport' }); is('Zapisz notatkę kod do bramy', 'notatki', { text: 'kod do bramy' });
  const calc = q => skills.find(s => s.name === 'kalkulator').run(first(q)[1]).say, unit = q => skills.find(s => s.name === 'jednostki').run(first(q)[1]).say;
  assert.match(calc('Ile to dwadzieścia pięć razy trzy'), /75/); assert.match(calc('Pierwiastek z 144'), /12/); assert.match(calc('Ile to 20 procent ze 150'), /30/); assert.match(calc('Połowa z 90'), /45/);
  assert.match(unit('Ile minut ma doba').replace(/\s/g, ''), /1440/); assert.match(unit('Ile to pół kilo w gramach'), /500/);
  for (const q of ['Kupić mieszkanie czy wynajmować', 'Muszę kupić prezent, jaki wybrać', 'Napisz bajkę o latarce', 'Jaki jest najlepszy motyw w muzyce']) assert.ok(!['listy', 'sterowanie'].includes(first(q)?.[0]), q);
});

test('poczta: tekst z programu, komunikaty i wersja wtyczki', async () => {
  const { mailText, trouble } = await import('../src/mail.js'), { readFileSync } = await import('node:fs');
  assert.equal(mailText({ subject: 'Oferta', from: 'Jan <jan@example.com>', text: 'Dzień dobry\r\nproszę o cenę\r\n' }), 'Temat: Oferta\nOd: Jan <jan@example.com>\n\nDzień dobry\nproszę o cenę');
  assert.match(trouble('brak', false), /nowym Outlooku/); assert.match(trouble('zgoda', true), /Automatyzacja/); assert.match(trouble('cokolwiek'), /Skopiuj/);
  assert.deepEqual(first('Odpisz na maila'), ['biuro', { do: 'mail', fetch: true }]); assert.deepEqual(first('Otwórz pocztę'), ['biuro', { do: 'mail' }]);
  const json = f => JSON.parse(readFileSync(new URL(f, import.meta.url))); assert.equal(json('../wtyczka/manifest.json').version, json('../package.json').version);
  const { scripts } = (await import('../desktop/mail.cjs')).default; for (const k of ['JXA_READ', 'JXA_REPLY']) assert.doesNotThrow(() => new Function(scripts[k]));
});

test('nagrywanie ekranu: polecenia', () => {
  assert.deepEqual(first('Nagraj ekran'), ['sterowanie', { k: 'screen', on: true }]); assert.deepEqual(first('Zatrzymaj nagrywanie'), ['sterowanie', { k: 'screen', on: false }]);
  assert.notEqual(first('Nagraj notatkę o ekranie')?.[0], 'sterowanie');
});
test('dźwięk Mika: cicho bez głośnika, każda melodia ma koniec', async () => {
  const { chirp } = await import('../src/chirp.js'); assert.equal(chirp(null), 0);
  let on = 0, off = 0; const par = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }), node = x => ({ connect: n => n, ...x });
  const audio = { currentTime: 0, destination: node(), createGain: () => node({ gain: par() }), createOscillator: () => node({ frequency: par(), start() { on++; }, stop: t => { off++; assert.ok(t <= 0.42 + 0.01); } }) };
  for (let i = 0; i < 4; i++) assert.equal(chirp(audio, i), 420); assert.equal(on, off); assert.ok(on >= 8);
});
test('jak podłączyć AI', () => { for (const q of ['Jak podłączyć AI?', 'Jak podpiąć Gemini?', 'Jak włączyć moduł AI?']) assert.deepEqual(first(q), ['sterowanie', { k: 'ai' }], q); });
test('wydatki: zapis i suma', async () => {
  const ok = { 'Wydałem 50 zł na paliwo': [50, 'PLN', 'paliwo'], 'wydałam 12,50 na kawę': [12.5, 'PLN', 'kawę'], 'Zapłaciłem 1 200 zł za czynsz': [1200, 'PLN', 'czynsz'], 'Dodaj wydatek 20 euro parking': [20, 'EUR', 'parking'] };
  for (const [q, [amount, currency, what]] of Object.entries(ok)) { const [n, i] = first(q); assert.equal(n, 'wydatki', q); assert.deepEqual([i.amount, i.currency, i.what], [amount, currency, what], q); }
  assert.deepEqual(first('Ile wydałem w tym miesiącu na paliwo?'), ['wydatki', { action: 'sum', period: 'month', what: 'paliwo' }]); assert.deepEqual(first('Ile wydałam wczoraj?'), ['wydatki', { action: 'sum', period: 'yesterday' }]); assert.equal(first('Pokaż wydatki')[0], 'wydatki');
  assert.notEqual(first('Ile kosztuje euro?')[0], 'wydatki');
  const s = skills.find(x => x.name === 'wydatki'); localStorage.removeItem('android-agent:expenses'); const r = await s.run(first('Wydałem 50 zł na paliwo')[1]); await s.run(first('Wydałem 30,50 zł na paliwo')[1]); await s.run(first('Wydałem 10 euro na lody')[1]);
  assert.match((await s.run({ action: 'sum', what: 'paliwa' })).say, /80,50 zł/); assert.match((await s.run({ action: 'sum' })).say, /80,50 zł i 10 EUR/); await r.undo(); assert.match((await s.run({ action: 'sum', what: 'paliwo' })).say, /30,50 zł/);
});
test('poranny skrót: godzina i spóźnienie', async () => {
  assert.deepEqual(first('Poranny skrót codziennie o 7:30'), ['poranny_skrot', { time: '07:30' }]); assert.deepEqual(first('Wyłącz poranny skrót'), ['poranny_skrot', { time: '' }]); assert.equal(first('Skrót dnia')[0], 'skrot_dnia'); assert.equal(first('Co mnie dziś czeka?')[0], 'skrot_dnia');
  const { isDue } = await import('../src/morning.js'), at = (h, m) => new Date(2026, 0, 5, h, m);
  assert.equal(isDue('07:30', null, at(7, 29)), false); assert.equal(isDue('07:30', null, at(7, 30)), true); assert.equal(isDue('07:30', '2026-01-05', at(8, 0)), false); assert.equal(isDue('07:30', null, at(11, 0)), false); assert.equal(isDue('', null, at(8, 0)), false);
});
test('Hej Miko: wołanie i pytanie w jednym zdaniu', async () => {
  const { wakeWord } = await import('../src/ear.js');
  assert.equal(wakeWord('Hej Miko, która jest godzina?'), 'która jest godzina?'); assert.equal(wakeWord('Hej Micho.'), ''); assert.equal(wakeWord('Hey Mika!'), '');
  for (const t of ['Hej Mikołaj, chodź tu', 'Która godzina?', 'Mówiłem hej Miko wczoraj', 'Hej, co słychać']) assert.equal(wakeWord(t), null, t);
});
test('ważne daty, urodziny i życzenia', async () => {
  const s = skills.find(x => x.name === 'wazne_daty'), now = new Date(2026, 0, 5), m = q => s.match(q, now);
  for (const [q, title, date, kind] of [['Zapamiętaj, że ubezpieczenie auta kończy się 15 maja', 'Ubezpieczenie auta', '2026-05-15', 'once'], ['Gwarancja na pralkę do 4 lipca 2027', 'Gwarancja na pralkę', '2027-07-04', 'once'], ['Mam przegląd auta 3.03.2026', 'Przegląd auta', '2026-03-03', 'once'], ['Dodaj ważną datę: paszport 12.08.2027', 'Paszport', '2027-08-12', 'once'], ['Rocznica ślubu 5 czerwca', 'Rocznica ślubu', '2026-06-05', 'yearly'], ['Anna ma urodziny 12 marca', 'Urodziny: Anna', '2026-03-12', 'birthday'], ['Zapisz, że urodziny Anny są 12 marca', 'Urodziny Anny', '2026-03-12', 'birthday'], ['Mam urodziny 2 lutego', 'Moje urodziny', '2026-02-02', 'birthday'], ['Jan Kowalski ma urodziny 1.02.1980', 'Urodziny: Jan Kowalski', '1980-02-01', 'birthday']]) { const r = m(q); assert.deepEqual([r?.title, r?.date, r?.kind], [title, date, kind], q); }
  for (const q of ['Przypomnij mi 15 maja o ubezpieczeniu', 'Zapisz, że trzeba kupić mleko', 'Ile dni do 15 maja', 'Dodaj spotkanie 15 maja', 'Umów wizytę 3 marca', 'Kiedy są święta?', 'Kiedy jest Wielkanoc?', 'Zapłaciłem 50 zł za ubezpieczenie']) assert.equal(m(q), null, q);
  assert.equal(first('Kto ma dziś imieniny?')?.[0], 'daty'); assert.equal(first('Napisz życzenia świąteczne')[1].kind, 'xmas'); assert.equal(first('Kto ma dziś urodziny?')[0], 'wazne_daty');
  const { nextOf, wanted, importBirthdays, allDates } = await import('../src/important.js'), leap = { id: 'a', title: 'x', kind: 'birthday', month: 2, day: 29, lead: 0 };
  assert.equal(nextOf(leap, now).getDate(), 28); assert.equal(nextOf(leap, new Date(2028, 0, 1)).getDate(), 29); assert.equal(nextOf({ ...leap, day: 1 }, new Date(2026, 1, 1, 20)).getFullYear(), 2026);
  const w = wanted([{ id: 'b', title: 'OC', kind: 'once', year: 2026, month: 5, day: 15, lead: 14 }], now); assert.deepEqual(w.map(x => new Date(x.at).getDate()), [1, 14]); assert.match(w[0].text, /OC: to za 14 dni/);
  assert.ok(wanted(Array.from({ length: 200 }, (_, i) => ({ ...leap, id: String(i) })), now).length <= 24);
  localStorage.removeItem('android-agent:important'); assert.equal(importBirthdays([{ name: 'Ala', date: '--03-12' }, { name: 'Ola', date: '1990-04-01' }, { name: 'Ola', date: '1990-04-01' }, { name: 'Zła', date: 'x' }]), 2); assert.equal(allDates()[0].year, null); assert.match((await s.run({ action: 'when', title: 'Ali' })).say, /Urodziny: Ala, 12 marca/);
});
test('nawyki i szukanie u mnie', async () => {
  assert.deepEqual(first('Dodaj nawyk szklanka wody o 10'), ['nawyki', { action: 'add', name: 'szklanka wody', time: '10:00' }]); assert.deepEqual(first('Nowy nawyk: ćwiczenia rano'), ['nawyki', { action: 'add', name: 'ćwiczenia', time: '08:00' }]); assert.equal(first('Pokaż nawyki')[0], 'nawyki');
  const { addHabit, allHabits, streak } = await import('../src/habits.js'), { tickHabit, markDone } = await import('../src/reminders.js'), { localDate, addDays } = await import('../src/skills/util.js');
  const h = await addHabit('szklanka wody', '10:00'), now = new Date(); for (const n of [-3, -2, -1]) tickHabit(h.id, true, localDate(addDays(now, n))); assert.equal(streak(allHabits()[0]), 3); await markDone(h.id); assert.equal(streak(allHabits()[0]), 4); tickHabit(h.id, false); assert.equal(streak(allHabits()[0]), 3); assert.equal(first('Odhacz szklankę wody')?.[0], 'nawyki');
  for (const [q, text] of [['Znajdź u mnie pralka', 'pralka'], ['Poszukaj Kowalskiego wszędzie', 'Kowalskiego'], ['Gdzie zapisałem numer polisy?', 'numer polisy']]) assert.deepEqual(first(q), ['szukaj_u_mnie', { text }], q);
  const { addNote } = await import('../src/notes-store.js'), { search } = await import('../src/find.js'); addNote('Numer polisy to 123 w szufladzie'); assert.equal(search('polisa')[0].kind, 'Notatka'); assert.equal(search('woda')[0]?.kind, 'Przypomnienie'); assert.equal(search('zzz').length, 0);
});
test('hasła z wtyczki', async () => {
  const { password, strength, SETS } = await import('../wtyczka/haslo.js'); const many = Array.from({ length: 300 }, () => password({ length: 12, clear: true })); assert.equal(new Set(many).size, 300);
  for (const p of many) { assert.equal(p.length, 12); assert.ok(!/[Il1O0o]/.test(p)); for (const s of Object.values(SETS)) assert.ok([...p].some(c => s.includes(c))); } assert.match(password({ length: 8, big: false, digits: false, signs: false }), /^[a-z]{8}$/); assert.equal(strength(20, { small: true, big: true, digits: true, signs: true }), 'Bardzo silne');
});
test('oferty: stany, przypomnienie i tabela z sumą', async () => {
  assert.deepEqual(first('Wysłałem ofertę Kowalskiemu'), ['oferty', { action: 'mark', state: 'sent', who: 'Kowalskiemu' }]); assert.deepEqual(first('Kowalski przyjął ofertę'), ['oferty', { action: 'mark', state: 'yes', who: 'Kowalski' }]); assert.deepEqual(first('Oferta dla Nowaka odrzucona'), ['oferty', { action: 'mark', state: 'no', who: 'Nowaka' }]); assert.equal(first('Które oferty czekają?')[0], 'oferty');
  const { priceTable } = await import('../src/docs.js'); const p = priceTable('Malowanie; 40 m2; 25\nGrunt; 1; 200,50 zł\nDojazd; 100').replace(/\u00a0/g, ' '); assert.match(p, /\| Malowanie \| 40 m2 \| 25,00 zł \| 1 000,00 zł \|/); assert.match(p, /Razem: 1 300,50 zł/); assert.match(priceTable('Gratis'), /nie ma ceny/);
  const { addNote, allNotes } = await import('../src/notes-store.js'), { allReminders } = await import('../src/reminders.js'), s = skills.find(x => x.name === 'oferty');
  const n = addNote('Oferta: malowanie dla Kowalskiego', 'oferta'), get = () => allNotes().find(x => x.id === n.id).offer; assert.match((await s.run({ action: 'mark', state: 'sent', who: 'Kowalskiemu' })).say, /wysłaną.*przypomnę/); const rem = allReminders().find(r => r.noteId === n.id); assert.match(rem.text, /Zapytaj o ofertę: malowanie/); assert.equal(get().rem, rem.id);
  assert.match((await s.run({ action: 'list' })).say, /malowanie dla Kowalskiego \(wysłana dziś\)/); await s.run({ action: 'mark', state: 'yes', who: 'Kowalski' }); assert.equal(get().state, 'yes'); assert.equal(allReminders().some(r => r.id === rem.id), false);
});
test('lokalizacja i najbliższe miejsca', async () => {
  for (const [q, want] of [['Wyślij moją lokalizację', { do: 'send', why: 'here' }], ['Wyślij moją lokalizację do Anny', { do: 'send', why: 'here', who: 'Anny' }], ['Miałem wypadek', { do: 'send', why: 'accident' }], ['Mam awarię samochodu', { do: 'send', why: 'broken' }], ['Gdzie jestem?', { do: 'where' }], ['Znajdź mi najbliższą stację benzynową i nawiguj do niej', { do: 'near', place: 'stacja benzynowa', go: true }], ['Gdzie jest najbliższa apteka?', { do: 'near', place: 'apteka', go: false }], ['Nawiguj do najbliższego szpitala', { do: 'near', place: 'szpital', go: true }]]) assert.deepEqual(first(q), ['lokalizacja', want], q);
  for (const q of ['Nawiguj do Krakowa', 'Kiedy jest najbliższa niedziela handlowa?', 'Znajdź najbliższy wolny termin', 'Jakie jest najbliższe święto?', 'Numer alarmowy']) assert.notEqual(first(q)?.[0], 'lokalizacja', q);
  const { helpText } = await import('../src/skills/place.js'); assert.equal(helpText('broken', { lat: 50.0614312, lon: 19.9365801, off: 12 }), 'Mam awarię i potrzebuję pomocy. https://maps.google.com/?q=50.061431,19.936580 (dokładność około 12 m)');
});
test('parkowanie, licznik pracy i lista zakupów SMS-em', async () => {
  for (const [q, want] of [['Zapamiętaj, gdzie zaparkowałem', ['lokalizacja', { do: 'park', note: '' }]], ['Zaparkowałem tutaj', ['lokalizacja', { do: 'park', note: '' }]], ['Zaparkowałam na poziomie -2, miejsce 14', ['lokalizacja', { do: 'park', note: 'na poziomie -2, miejsce 14' }]], ['Gdzie zaparkowałem?', ['lokalizacja', { do: 'car' }]], ['Gdzie jest moje auto?', ['lokalizacja', { do: 'car' }]], ['Gdzie stoi samochód', ['lokalizacja', { do: 'car' }]], ['Gdzie zostawiłem auto?', ['lokalizacja', { do: 'car' }]], ['Zaprowadź mnie do auta', ['lokalizacja', { do: 'car', go: true }]],
    ['Włącz licznik czasu pracy', ['czas_pracy', { action: 'start' }]], ['Zaczynam pracę u Kowalskiego', ['czas_pracy', { action: 'start', what: 'Kowalskiego' }]], ['Start licznik', ['czas_pracy', { action: 'start' }]], ['Stop licznik', ['czas_pracy', { action: 'stop' }]], ['Kończę pracę', ['czas_pracy', { action: 'stop' }]], ['Ile dziś pracowałem?', ['czas_pracy', { action: 'sum', period: 'day' }]], ['Ile godzin przepracowałem u Kowalskiego w tym miesiącu?', ['czas_pracy', { action: 'sum', period: 'month', what: 'kowalskiego' }]], ['Czas pracy', ['czas_pracy', { action: 'open' }]],
    ['Wyślij listę zakupów SMS-em', ['listy', { list: 'zakupy', action: 'send' }]], ['Wyślij listę zakupów do Anny', ['listy', { list: 'zakupy', action: 'send', who: 'Anny' }]], ['Wyślij Annie listę zakupów', ['listy', { list: 'zakupy', action: 'send', who: 'Annie' }]], ['Wyślij listę zakupów SMS-em do Anny', ['listy', { list: 'zakupy', action: 'send', who: 'Anny' }]]]) assert.deepEqual(first(q), want, q);
  for (const q of ['Gdzie jest parking?', 'Gdzie jest najbliższy parking?', 'Gdzie jest Kraków?']) assert.notEqual(first(q)?.[1]?.do, 'car', q); for (const q of ['Włącz stoper na 5 minut', 'Zatrzymaj minutnik', 'Wyłącz się']) assert.notEqual(first(q)?.[0], 'czas_pracy', q);
  const w = await import('../src/work.js'), t = new Date(2026, 4, 4, 8).getTime(); w.startWork('Płot', t); assert.throws(() => w.startWork('', t), /już działa/); assert.equal(w.stopWork(t + 5000), null); assert.equal(w.running(), null);
  w.startWork('Płot', t); const e = w.stopWork(t + 95 * 6e4); assert.equal(w.human(e.to - e.from), '1 godz. 35 min'); w.fixWork(e.id, '22:00', '01:30'); assert.equal(w.human(w.sum(w.allWork())), '3 godz. 30 min'); assert.throws(() => w.fixWork(e.id, '10:00', '10:00'), /takie same/); assert.equal(w.clock(3725000), '1:02:05'); w.removeWork(e.id); assert.equal(w.allWork().length, 0);
});
test('stawka, zestawienie, widżet i wspólne dane pracy', async () => {
  const w = await import('../src/work.js'), { store } = await import('../src/settings.js'), { snapshot, applyChanges } = await import('../src/sync.js'), { money } = await import('../src/expenses.js'), t = new Date(2026, 4, 4, 8).getTime(), H = 36e5;
  for (const [q, want] of [['Moja stawka to 80 zł za godzinę', { action: 'rate', rate: '80' }], ['Ustaw stawkę dla Kowalskiego na 95,50 zł', { action: 'rate', rate: '95,50', what: 'Kowalskiego' }], ['Zrób zestawienie godzin dla Kowalskiego', { action: 'open', what: 'Kowalskiego' }], ['Ile zarobiłem w tym miesiącu?', { action: 'sum', period: 'month' }]]) assert.deepEqual(first(q), ['czas_pracy', want], q);
  assert.equal(w.parseRate('80,5 zł'), 80.5); assert.throws(() => w.parseRate('dużo'), /liczbę/); for (const k of ['work', 'work-now', 'work-rates', 'important']) store.remove(k);
  w.startWork('Płot', t, 80); const e = w.stopWork(t + 95 * 6e4 + 20000); assert.equal(w.pay(e), 126.67); assert.equal(w.rateFor('Inny'), 80); w.setRate(100, 'Płot'); assert.equal(w.rateFor('Płot'), 100); assert.equal(w.rateFor(''), 80);
  assert.match(w.report(w.allWork(), { title: 'maj 2026', who: 'Płot', from: 'Jan\nTarnów' }), /Dla: Płot\nWykonawca: Jan, Tarnów\n[^]*\| 1 godz\. 35 min \| 80 zł\/godz\. \| 126,67 zł \|[^]*Razem: 1 godz\. 35 min, 126,67 zł/); assert.ok(money(1));
  const ev = [{ go: 'start', at: t + 5 * H }, { go: 'stop', at: t + 6 * H }]; w.replay(ev); w.replay(ev); assert.equal(w.allWork().length, 2, 'powtórka po przerwaniu niczego nie dubluje'); assert.equal(w.allWork()[1].rate, 80);
  w.replay([{ go: 'start', at: t + 8 * H }]); const snap = snapshot(); assert.equal(snap['A:work'].from, t + 8 * H); assert.equal(snap['P:Płot'], 100); assert.ok(snap[`W:${e.id}`]);
  await applyChanges([{ key: 'A:work', value: null }, { key: `W:${e.id}`, value: null }, { key: 'E:x1', value: { at: 5, amount: 9, currency: 'PLN', what: 'kawa' } }, { key: 'D:b', value: { title: 'Urodziny: Ola', kind: 'birthday', month: 3, day: 2, lead: 0 } }, { key: 'D:a', value: { title: 'Urodziny: Ola', kind: 'birthday', month: 3, day: 2, lead: 0 } }]);
  assert.equal(w.running(), null); assert.equal(w.allWork().length, 1); assert.ok(store.get('expenses', []).some(x => x.id === 'x1')); assert.deepEqual(store.get('important').filter(d => /Ola/.test(d.title)).map(d => d.id), ['a']);
  const lone = Date.now() - H; await applyChanges([{ key: 'A:work', value: { from: Date.now(), what: 'B' } }], [{ key: 'A:work', value: { from: lone, what: 'A' } }]); assert.equal(w.running().what, 'B'); assert.ok(w.allWork().some(x => x.from === lone && x.what === 'A'), 'drugi licznik zapisany jako wpis');
  for (const k of ['work', 'work-now', 'work-rates', 'expenses', 'important']) store.remove(k);
});
test('lista zakupów od innej osoby', async () => {
  const { parseList, listText, addShopping } = await import('../src/share-list.js'), { store } = await import('../src/settings.js'), a = ['mleko 3,2%', '2 x masło', 'pomidory (kiść)', 'sól - gruba'];
  assert.deepEqual(parseList(listText(a.slice(0, 3))), a.slice(0, 3)); assert.deepEqual(parseList('Hej!\nLista zakupów:\n• chleb\n• ser\n\nPozdrawiam'), ['chleb', 'ser']); assert.deepEqual(parseList('Zakupy: mleko, chleb, masło'), ['mleko', 'chleb', 'masło']); assert.deepEqual(parseList('Zakupy: - mleko - chleb'), ['mleko', 'chleb']);
  for (const t of ['Dzień dobry, przesyłam ofertę.\nPozdrawiam', 'Zakupy w tym sklepie były udane, polecam wszystkim znajomym', '', 'Zakupy:']) assert.equal(parseList(t), null, t); assert.deepEqual(parseList('jajka\nchleb', true), ['jajka', 'chleb']);
  store.set('list-zakupy', ['Mleko']); assert.deepEqual(addShopping(['mleko', 'chleb']).fresh, ['chleb']); assert.deepEqual(store.get('list-zakupy'), ['Mleko', 'chleb']); store.remove('list-zakupy');
  assert.deepEqual(first('Wklej listę zakupów'), ['listy', { list: 'zakupy', action: 'paste' }]); assert.deepEqual(first('Udostępnij listę zakupów'), ['listy', { list: 'zakupy', action: 'send' }]); assert.equal(first('Zakupy:\n- mleko\n- chleb')[1].action, 'offer'); assert.equal(first('Dodaj do listy zakupów: mleko, chleb')[1].action, 'add');
});
test('spotkania na komputerze: przypomnienie pół godziny wcześniej', async () => {
  const { dueMeetings } = await import('../src/meetings.js'), now = Date.UTC(2026, 11, 24, 9), e = (title, min, o) => ({ title, start: new Date(now + min * 6e4).toISOString(), ...o });
  const list = [e('za 20', 20), e('za 30', 30), e('za 31', 31), e('trwa', -5), e('wolne', 10, { free: true }), { title: 'dzień', start: '2026-12-24', allDay: true }];
  const due = dueMeetings(list, now); assert.deepEqual(due.map(x => x.title), ['za 20', 'za 30']); assert.deepEqual(dueMeetings(list, now, [due[0].key]).map(x => x.title), ['za 30']);
});
test('Zrobione na innym urządzeniu: co gasić', async () => {
  const { settled } = await import('../src/reminders.js'), { watchList } = await import('../src/widget.js'), { store } = await import('../src/settings.js'), now = new Date(2026, 11, 24, 8, 1).getTime(), M = 6e4;
  store.set('reminders', [{ id: 1, at: now - M, text: 'raz', made: 1, nids: [1, 21, 22] }, { id: 2, at: now + 60 * M, text: 'odłożone', made: 1, nids: [2] }, { id: 3, text: 'leki', repeat: { times: ['08:00'] }, at: 0, made: 1, last: now - 1440 * M, nids: [3] }, { id: 4, text: 'wzięte', repeat: { times: ['08:00'] }, at: 0, made: 1, last: now - 5000, nids: [4] }]);
  assert.deepEqual([1, 2, 3, 4, 5].map(id => settled(id, now)), [false, true, false, true, true]); assert.deepEqual(watchList(now), []); // bez konta nic
  store.set('account', { refresh: 'r' }); const w = Object.fromEntries(watchList(now).map(x => [x.id, x])); store.remove('account');
  assert.deepEqual(w[1], { id: 1, nids: [1, 21, 22], repeat: false, times: [now - M] }); assert.equal(w[3].times[0], now - M); assert.equal(w[3].times.length, 8); assert.equal(w[4].times.length, 7); assert.ok(w[4].times[0] > now); store.remove('reminders');
});

const { store: st } = await import('../src/settings.js'), wipe = () => { for (const k of ['bills', 'bill-rem', 'meds', 'car', 'car-rem', 'reminders', 'expenses', 'list-zakupy']) st.remove(k); };
test('rachunki: polecenia, przypomnienia, zapłata i cofnięcie', async () => {
  wipe(); const B = await import('../src/bills.js'), R = await import('../src/reminders.js'), E = await import('../src/expenses.js'), { default: skill } = await import('../src/skills/bills.js'), now = new Date(2027, 0, 2, 12);
  const m = t => skill.match(t, now); assert.deepEqual(m('Prąd 180 zł do 15 stycznia'), { action: 'add', name: 'Prąd', amount: 180, due: '2027-01-15' }); assert.deepEqual(m('Zapłać za internet 60,50 zł do 1 każdego miesiąca'), { action: 'add', name: 'internet', amount: 60.5, due: '2027-02-01', every: 1 });
  assert.equal(m('Czynsz 1 200 zł miesięcznie do 5.').amount, 1200); for (const t of ['Zapłaciłem 50 zł za obiad', 'Wydałem 50 zł na paliwo', 'Oferta dla Kowalskiego 500 zł do piątku', 'Ile to 180 zł w euro', 'Przypomnij mi zapłacić 180 zł do 15 stycznia', 'Mam 100 zł']) assert.equal(m(t), null, t);
  assert.equal(B.nextDue('2027-01-31', 1, 31), '2027-02-28'); assert.equal(B.nextDue('2027-02-28', 1, 31), '2027-03-31'); assert.equal(B.nextDue('2027-12-10', 2, 10), '2028-02-10');
  const far = new Date(Date.now() + 40 * 864e5), due = `${far.getFullYear()}-${String(far.getMonth() + 1).padStart(2, '0')}-${String(Math.min(far.getDate(), 28)).padStart(2, '0')}`, b = B.putBill({ name: 'prąd', amount: 180, due, every: 1 }); await B.planBills(); assert.equal(R.allReminders().length, 5); await B.planBills(); assert.equal(R.allReminders().length, 5, 'bez powtórzeń');
  const r = R.allReminders()[0]; st.set('reminders', R.allReminders().map(x => x.id === r.id ? { ...x, at: Date.now() - 1000 } : x)); assert.match(await R.markDone(r.id), /Zapłacone: Prąd, 180.*Następny termin/); assert.equal(E.allExpenses().length, 1); assert.equal(B.allBills()[0].due, B.nextDue(due, 1, b.day)); assert.ok(R.allReminders().every(x => x.link.key.includes(B.allBills()[0].due)));
  const p = await B.payBill(b.id, 200); assert.equal(E.allExpenses().at(-1).amount, 200); await p.undo(); assert.equal(E.allExpenses().length, 1); assert.equal(R.allReminders().length, 5); await B.removeBill(b.id); assert.equal(R.allReminders().length, 0);
  assert.equal(B.wantedBills([{ id: 'x', name: 'Gaz', amount: 0, due: '2027-01-10', lead: 3 }], +new Date(2027, 0, 20)).length, 1, 'po terminie zostaje jedno');
});
test('zapas leków: odejmowanie, ostrzeżenie i lista zakupów', async () => {
  wipe(); const M = await import('../src/meds.js'), R = await import('../src/reminders.js'), { basic, default: skill } = await import('../src/skills/meds.js');
  assert.deepEqual(skill.match('Mam 30 tabletek Euthyroxu'), { action: 'set', count: 30, name: 'Euthyroxu' }); assert.deepEqual(['Euthyroxu', 'Metforminy', 'witamina D'].map(basic), ['Euthyrox', 'Metformina', 'witamina D']);
  const rem = await R.addReminder({ text: 'Euthyrox', repeat: { times: ['08:00', '20:00'] } }), due = () => st.set('reminders', R.allReminders().map(x => ({ ...x, made: Date.now() - 3 * 864e5, last: undefined })));
  const out = await skill.run({ action: 'set', name: 'Euthyroxu', count: 17 }, {}); assert.match(out.say, /Euthyrox: 17 tabletek, wystarczy na 8 dni/); due(); assert.equal(await R.markDone(rem.id), ''); assert.equal(M.allMeds()[0].count, 16);
  assert.equal(await R.markDone(rem.id), '', 'drugi raz nic nie odejmuje'); assert.equal(M.allMeds()[0].count, 16); due(); assert.match(await R.markDone(rem.id), /Kończy się lek.*wystarczy na 7 dni.*listy zakupów/); assert.deepEqual(st.get('list-zakupy'), ['Euthyrox']); due(); assert.equal(await R.markDone(rem.id), '');
  const n = await R.moveReminder(rem.id, Date.now() + 6e5); await R.markDone(n.id); assert.equal(M.allMeds()[0].count, 13, 'odłożona dawka też się liczy'); M.refill(M.allMeds()[0].id, 60); assert.equal(M.allMeds()[0].warned, false);
});
test('apteczka: doraźne, ważność, opisy i koszty', async () => {
  wipe(); const M = await import('../src/meds.js'), E = await import('../src/expenses.js'), { parseItem, default: skill } = await import('../src/skills/meds.js'), run = (q, ctx = {}) => { const [n, i] = first(q) ?? []; assert.equal(n, 'zapas_lekow', q); return skill.run(i, ctx); };
  const now = new Date(2027, 0, 15); for (const [s, e] of [['05.2027', '2027-05'], ['5/27', '2027-05'], ['2027-05', '2027-05'], ['31.05.2027', '2027-05'], ['maja 2028', '2028-05'], ['końca grudnia', '2027-12'], ['stycznia', '2027-01'], ['13.2027', null], ['jutro', null], ['', null]]) assert.equal(M.parseExp(s, now), e, s);
  const m = { exp: '2027-02' }; assert.ok(!M.isOld(m, +new Date(2027, 1, 28, 23))); assert.ok(M.isOld(m, +new Date(2027, 2, 1))); assert.ok(M.isSoon(m, +new Date(2027, 1, 2))); assert.ok(!M.isSoon(m, +new Date(2027, 0, 2)));
  assert.deepEqual(M.wantedMeds([{ id: 'a', name: 'Apap', count: 3, exp: '2027-02' }, { id: 'b', name: 'Puste', count: 0, exp: '2027-02' }]).map(w => w.at), [+new Date(2027, 0, 30, 9), +new Date(2027, 2, 1, 9)]);
  assert.equal(parseItem('syrop na kaszel 150 ml').name, 'syrop na kaszel');
  const a = await run('Dodaj do apteczki ibuprofen, 2 tabletki, na ból głowy, ważny do maja 2090, za 15,50 zł'); assert.match(a.say, /Ibuprofen: 2 tabletki, na ból głowy, ważne do końca maja 2090.*15,50 zł/); assert.equal(M.allMeds()[0].rem, null); assert.match((await run('Ile wydałem na leki?')).say, /15,50 zł w tym miesiącu/);
  assert.match((await run('Co mam na ból głowy?')).say, /Ibuprofen.*ulotkę/); assert.equal(first('Co mam na obiad?')?.[0] === 'zapas_lekow', false); assert.equal(first('Wziąłem prysznic')?.[0] === 'zapas_lekow', false);
  const t = await run('Wziąłem ibuprofen'); assert.match(t.say, /1 tabletka/); await t.undo(); assert.equal(M.allMeds()[0].count, 2); assert.match((await run('Wzięłam 2 tabletki ibuprofenu')).say, /nic nie zostało.*listy zakupów/); assert.deepEqual(st.get('list-zakupy'), ['Ibuprofen']);
  const b = await run('Kupiłem 30 tabletek ibuprofenu za 20 zł'); assert.equal(M.allMeds()[0].count, 30); assert.equal(M.allMeds()[0].exp, '2090-05', 'doliczenie zostawia opis'); assert.equal(E.allExpenses().length, 2); await b.undo(); assert.equal(E.allExpenses().length, 1); assert.equal(M.allMeds()[0].count, 0);
  await run('Dodaj do apteczki syrop na kaszel 150 ml ważny do 05.2020'); assert.match((await run('Które leki są po terminie')).say, /Po terminie: Syrop na kaszel/); assert.match((await run('Co mam na kaszel?')).say, /tylko po terminie/);
  E.addExpense({ amount: 40, what: 'aptece' }); E.addExpense({ amount: 99, what: 'lekarz' }); assert.match((await run('Ile wydałem na leki?')).say, /55,50 zł/); const x = first('Ile wydałem na leki w tym roku?'); assert.equal(x[0], 'wydatki'); assert.match((await (await import('../src/skills/expense.js')).default.run(x[1])).say, /55,50 zł/); wipe();
});
test('dziennik auta: spalanie, olej, naprawy i koszty', async () => {
  wipe(); const C = await import('../src/car.js'), E = await import('../src/expenses.js'), { default: skill } = await import('../src/skills/car.js'), day = n => Date.now() - n * 864e5;
  assert.deepEqual(skill.match('Zatankowałem 40,5 litra za 260,30 zł, przebieg 123 400'), { action: 'add', kind: 'fuel', km: 123400, cost: 260.3, litres: 40.5 }); assert.deepEqual(skill.match('Naprawa auta: klocki hamulcowe 450 zł przy 123 tys. km'), { action: 'add', kind: 'repair', km: 123000, cost: 450, what: 'klocki hamulcowe' }); assert.equal(skill.match('Naprawiłem kran'), null);
  C.putCar({ kind: 'fuel', at: day(40), km: 100000, litres: 40 }); C.putCar({ kind: 'fuel', at: day(30), litres: 10, km: 100200, full: false }); const last = C.putCar({ kind: 'fuel', at: day(20), km: 100500, litres: 25, cost: 160 }); assert.equal(C.usage().average.toFixed(3), '7.000'); assert.throws(() => C.putCar({ kind: 'km', km: 90000 }), /mniejszy/);
  C.putCar({ kind: 'oil', at: day(39), km: 100000, nextKm: 1200, nextMonths: 12 }); assert.equal(C.oilDue().left, 700); assert.ok(C.oilDue().at < Date.now() + 30 * 864e5); await C.planCar(); assert.equal(st.get('reminders').length, 1);
  C.putCar({ kind: 'repair', km: 100600, cost: 450, what: 'klocki hamulcowe' }); assert.match((await skill.run(skill.match('Kiedy wymieniałem klocki?'), {})).say, /klocki hamulcowe, 450/); assert.equal(E.allExpenses().length, 2); assert.match(C.report(), /Historia napraw.*klocki hamulcowe/s); await C.removeCar(last.id); assert.equal(E.allExpenses().length, 1);
});
test('zmiana spotkań: rozumienie i nowy termin', async () => {
  const { newTime, parseChange, pickEvents } = await import('../src/skills/meeting.js'), now = new Date(2027, 0, 4, 9); const p = t => parseChange(t, now);
  assert.deepEqual(p('Przesuń spotkanie z Nowakiem na 15'), { action: 'move', who: 'Nowakiem', to: { time: 900 } }); assert.deepEqual(p('Przełóż jutrzejszą wizytę u dentysty na piątek o 10'), { action: 'move', day: '2027-01-05', who: 'dentysty', kind: 'wizyt', to: { day: '2027-01-08', time: 600 } }); assert.deepEqual(p('Przenieś spotkanie z Anią na jutro na 9').to, { day: '2027-01-05', time: 540 }); assert.deepEqual(p('Przesuń spotkanie o pół godziny wcześniej').to, { shift: -30 }); assert.deepEqual(p('Odwołaj spotkanie jutro o 10'), { action: 'drop', day: '2027-01-05', time: 600 }); assert.equal(p('Usuń przypomnienie o spotkaniu'), null);
  const e = { title: 'Nowak, wycena', start: new Date(2027, 0, 5, 10).toISOString(), end: new Date(2027, 0, 5, 11, 30).toISOString() }; assert.equal(pickEvents([e], { who: 'Nowakiem' }).length, 1); assert.equal(pickEvents([e], { who: 'Kowalskim' }).length, 0); const n = newTime(e, { day: '2027-01-08' }); assert.equal(+n.start, +new Date(2027, 0, 8, 10)); assert.equal(n.end - n.start, 54e5);
});
test('skan: znajduje kartkę, prostuje i składa poprawny PDF', async () => {
  const S = await import('../src/scan-image.js'), w = 300, h = 400, data = new Uint8ClampedArray(w * h * 4), q = [[60, 40], [250, 60], [240, 350], [40, 330]], inside = (x, y) => q.every((p, i) => { const n = q[(i + 1) % 4]; return (n[0] - p[0]) * (y - p[1]) - (n[1] - p[1]) * (x - p[0]) >= 0; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(inside(x, y) ? [200 - x / 5, 200 - x / 5, 190 - x / 5, 255] : [60 + (x * 7 + y * 13) % 25, 50, 40, 255], (y * w + x) * 4);
  const c = S.findSheet({ data, width: w, height: h }); c.forEach(([x, y], i) => assert.ok(Math.hypot(x * w - q[i][0], y * h - q[i][1]) < 5, `róg ${i}: ${x * w},${y * h}`)); const flat = S.clean(S.straighten({ data, width: w, height: h }, c, [200, 283]), 'color'); for (const [x, y] of [[20, 20], [180, 20], [100, 140], [20, 260], [180, 260]]) assert.ok(flat.data[(y * 200 + x) * 4] > 240, 'papier jest biały');
  assert.equal(S.findSheet({ data: new Uint8ClampedArray(w * h * 4).fill(230), width: w, height: h }), null); const pdf = Buffer.from(await S.toPdf([{ bytes: new Uint8Array([255, 216, 255, 217]), width: 100, height: 141 }], 'Umowa ąę').arrayBuffer()).toString('latin1'); const at = Number(pdf.match(/startxref\n(\d+)/)[1]); assert.ok(pdf.slice(at).startsWith('xref')); for (const [i, l] of pdf.slice(at).split('\n').slice(3, 9).entries()) assert.ok(pdf.slice(Number(l.slice(0, 10))).startsWith(`${i + 1} 0 obj`));
});

test('Gemini: przeciążenie jest ponawiane, a potem odpowiada inny lekki model', async () => {
  const { askGemini, WAITS } = await import('../src/gemini.js'), { explainError } = await import('../src/brain.js'), real = globalThis.fetch, seen = []; WAITS.splice(0, 2, 1, 1); let ok = () => true, code = 503;
  globalThis.fetch = async u => { u = String(u); if (/models\?/.test(u)) return Response.json({ models: ['gemini-3.8-flash', 'gemini-3.8-pro', 'gemini-3.5-flash-lite', 'gemini-3.9-flash-preview'].map(n => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) }); const m = u.match(/models\/([^:]+):/)[1]; seen.push(m); return ok(m) ? new Response('data: {"candidates":[{"content":{"parts":[{"text":"Cześć"}]}}]}\n\n') : Response.json({ error: { message: 'x' } }, { status: code }); };
  const ask = signal => askGemini({ key: 'k', model: 'gemini-3.8-flash', system: '', history: [], text: 'hej', skills: [], web: false, onText() {}, signal });
  try {
    ok = () => seen.length > 1; assert.equal((await ask()).text, 'Cześć'); assert.deepEqual(seen.splice(0), ['gemini-3.8-flash', 'gemini-3.8-flash']);
    ok = m => /lite/.test(m); assert.equal((await ask()).text, 'Cześć'); assert.deepEqual(seen.splice(0).slice(3), ['gemini-3.5-flash-lite']);
    ok = () => false; await assert.rejects(ask(), e => /problem z serwerem AI.*503.*nie wina Twojego klucza/.test(explainError(e))); assert.ok(!seen.splice(0).some(m => /pro/.test(m)));
    { const ov = Object.assign(new Error('{"type":"error","error":{"type":"overloaded_error"}}'), {}); assert.match(explainError(ov), /problem z serwerem AI\. To/); assert.match(explainError({ status: 529 }), /529/); } code = 429; await assert.rejects(ask(), { status: 429 }); assert.equal(seen.splice(0).length, 1); code = 503; WAITS[0] = 5000; const c = new AbortController(); setTimeout(() => c.abort(), 20); await assert.rejects(ask(c.signal), { name: 'AbortError' }); assert.equal(seen.length, 1);
  } finally { globalThis.fetch = real; }
});

test('wspólne klucze: szyfrowanie i łączenie', async () => {
  const V = await import('../src/vault.js'), { hash } = await import('../src/merge.js'), key = btoa('k'.repeat(32)), box = await V.seal(key, 'c29s', { apiKey: 'TAJNE' });
  assert.ok(!JSON.stringify(box).includes('TAJNE')); assert.deepEqual(await V.unseal(key, box), { apiKey: 'TAJNE' }); assert.equal(await V.unseal(btoa('x'.repeat(32)), box), null);
  const o = (apiKey, geminiKey = '', vtKey = '') => ({ apiKey, geminiKey, deepseekKey: '', openrouterKey: '', vtKey }), base = Object.fromEntries(Object.entries(o('a', 'g')).map(([k, v]) => [k, hash(v)]));
  assert.deepEqual(V.join(o('', 'moj'), o('wspolny'), null), o('wspolny', 'moj'), 'pierwsze włączenie nic nie kasuje'); assert.deepEqual(V.join(o('nowy', 'g'), o('a', 'g2'), base), o('nowy', 'g2')); assert.deepEqual(V.join(o('', 'g'), o('a', 'g'), base), o('', 'g'), 'usunięcie przechodzi dalej');
});

test('przełączanie AI poleceniem', async () => {
  const { findSkills } = await import('../src/skills/index.js'), f = q => { const r = findSkills(q)[0]; return r?.skill.name === 'sterowanie' ? [r.input.k, r.input.name] : r?.skill.name; };
  for (const q of ['Użyj Gemini', 'Przełącz na Gemini', 'Włącz Gemini', 'Przełącz się na Gemini']) assert.deepEqual(f(q), ['provider', 'gemini'], q); for (const q of ['Użyj Claude', 'Przełącz na Claude']) assert.deepEqual(f(q), ['provider', 'claude'], q);
  for (const [q, n] of [['Użyj DeepSeek', 'deepseek'], ['Przełącz na Deep Seek', 'deepseek'], ['Użyj OpenRouter', 'openrouter'], ['Przełącz na Qwen', 'qwen']]) assert.deepEqual(f(q), ['provider', n], q); assert.notEqual(f('Włącz radio')?.[0], 'provider');
  assert.deepEqual(f('Jakiej AI używasz?'), ['provider', undefined]); assert.deepEqual(f('Jak podłączyć Gemini?'), ['ai', undefined]);
});

test('czekanie na AI: zdania zależnie od czasu i zdarzeń', async () => {
  const { waitFace, waitNote } = await import('../src/wait.js'); assert.match(waitNote(1, '', 'Gemini'), /Łączę się z Gemini/); assert.match(waitNote(3, ''), /wysłane.*Czekam/); assert.match(waitNote(8, ''), /Szukam odpowiedzi/); assert.match(waitNote(8, 'web'), /internecie/); assert.match(waitNote(1, 'think'), /Zastanawiam/); assert.deepEqual([waitFace(1, ''), waitFace(1, 'got'), waitFace(8, ''), waitFace(8, 'busy')], ['klepsydra', 'lupa', 'lupa', 'klepsydra']); assert.match(waitNote(3, 'busy'), /zajęte/); assert.match(waitNote(5, 'other'), /inny/); assert.match(waitNote(50, 'busy'), /anulować/);
});
test('pamięć: osoby, fakty, własne polecenia i zapominanie', async () => {
  const m = await import('../src/memory.js'), { smsTo } = await import('../src/skills/phone.js'), ctx = { reply() {} }, say = async q => { const f = findSkills(q)[0]; return (await f.skill.run(f.input, ctx)).say; }; m.clearFacts();
  assert.deepEqual(m.parsePeople('Moje wnuki to Kuba i Zosia').map(p => p.rel), ['wnuk', 'wnuczka']); assert.deepEqual(m.parsePeople('Mój brat nazywa się Marek Nowak, a w telefonie jest zapisany jako Maro')[0], { rel: 'brat', name: 'Marek Nowak', contact: 'Maro' });
  for (const q of ['Moja żona jest chora', 'Mój samochód to Skoda', 'Czy moja żona to Anna?', 'Mama lubi storczyki']) assert.equal(m.parsePeople(q), null, q);
  await say('Moja mama ma na imię Krystyna, numer 600 100 200'); assert.deepEqual(await smsTo('mojej mamy'), { name: 'Krystyna', number: '600 100 200' }); assert.match(await say('Jak ma na imię moja mama?'), /Twoja mama to Krystyna/); assert.match(await say('Zadzwoń do teściowej'), /Nie wiem jeszcze/);
  await say('Zapamiętaj, że moja żona to Anna'); await say('Zapamiętaj, że żona jest w telefonie jako Ania K'); assert.equal(m.relatives('żony').list[0].name, 'Anna'); assert.equal(m.relatives('żony').list[0].contact, 'Ania K'); await say('Moja żona to Ewa'); assert.equal(m.relatives('żona').list.length, 1); assert.equal(m.relatives('żona').list[0].contact, undefined);
  await say('Zapamiętaj, że kod do bramy to 1234'); assert.match(await say('Jaki jest kod do bramy?'), /1234/); assert.match(await say('Zapamiętaj, że mój PIN to 9999'), /lepiej mi nie podawaj/); assert.ok(!m.allFacts().some(f => /9999/.test(f.text ?? '')));
  await say('Gdy powiem wychodzę, to pokaż listę zakupów'); assert.equal(m.expand('Wychodzę!').run, 'pokaż listę zakupów'); assert.equal(m.expand('wychodzę z domu'), null); assert.match(await say('Gdy powiem abc, to zrób bzdurę'), /Nie znam polecenia/);
  assert.doesNotMatch(m.forAI(), /600|wychodzę/); assert.match(m.forAI(), /mama: Krystyna/); for (const [q, n] of [['Zapamiętaj, gdzie zaparkowałem', 'lokalizacja'], ['Zapamiętaj, że ubezpieczenie auta kończy się 15 maja', 'wazne_daty'], ['Zapisz notatkę: kod do bramy', 'notatki'], ['Mam na imię Jan', 'pamiec']]) assert.equal(first(q)?.[0], n, q);
  const { snapshot, applyChanges } = await import('../src/sync.js'); assert.ok(Object.keys(snapshot()).some(k => k.startsWith('F:'))); await say('Zapomnij o kodzie do bramy'); assert.equal(m.recall('kod do bramy').length, 0); for (const r of m.RELATIONS) assert.notEqual(m.relGen(r.key), r.key, r.key), assert.equal(m.relOf(m.relGen(r.key))?.key, r.key, r.key); m.clearFacts();
});
test('co o mnie wiesz: Miko opowiada całą pamięć', async () => {
  const m = await import('../src/memory.js'), { saveSettings } = await import('../src/settings.js'), say = async q => { const f = findSkills(q)[0]; return (await f.skill.run(f.input, { reply() {} })).say; }; m.clearFacts(); saveSettings({ userName: '', city: '', sosName: '', sosPhone: '' });
  assert.match(await say('Co o mnie wiesz?'), /Jeszcze nic/); assert.match(await say('Jak mam na imię?'), /Jeszcze nie wiem/); saveSettings({ userName: 'Jan', city: 'Tarnów', sosName: 'Anna', sosPhone: '500600700' });
  for (const q of ['Mój brat to Adam', 'Moje wnuki to Kuba, Zosia i Jan', 'Zapamiętaj, że lubię pierogi', 'Zapamiętaj, że mam uczulenie na orzechy', 'Gdy powiem wychodzę, to pokaż listę zakupów']) await say(q);
  const all = 'Masz na imię Jan. Twoja miejscowość to Tarnów. Twój brat to Adam. Twoi wnukowie to Kuba i Jan. Twoja wnuczka to Zosia. Kontakt awaryjny to Anna. Lubisz pierogi. Masz uczulenie na orzechy. Znam też Twoje polecenia: „wychodzę”.';
  for (const q of ['Co o mnie wiesz?', 'Miko, powiedz mi co o mnie wiesz', 'Opowiedz o mnie', 'Co już o mnie pamiętasz?']) assert.equal(await say(q), all, q);
  assert.equal(await say('Co lubię?'), 'Lubisz pierogi.'); assert.equal(await say('Jak mam na imię?'), 'Masz na imię Jan.'); assert.match(await say('Na co mam uczulenie?'), /masz uczulenie/); assert.equal(first('Co lubisz?')[0], 'rozmowa'); assert.equal(first('Jak ma na imię mój brat?')[1].action, 'who'); m.clearFacts(); saveSettings({ userName: '', city: '', sosName: '', sosPhone: '' });
});
test('kontakty awaryjne: kilka osób i numer pod nazwą', async () => {
  const s = await import('../src/sos.js'), { saveSettings, settings } = await import('../src/settings.js'), { smsTo, smsPicks } = await import('../src/skills/phone.js'), ctx = { reply() {} }, run = async q => { const f = findSkills(q)[0]; return f.skill.run(f.input, ctx); }, say = async q => (await run(q)).say;
  saveSettings({ sosName: 'Anna', sosPhone: '500600700', sosMore: undefined }); assert.deepEqual(s.sosList(), [{ name: 'Anna', number: '500600700' }], 'stary zapis nadal działa');
  assert.match(await say('Dodaj kontakt awaryjny Marek 600 100 200'), /Marek.*Masz ich 2/); assert.match(await say('Moim kontaktem awaryjnym jest Ewa, numer 700800900'), /Ewa/); await say('Dodaj kontakt awaryjny Mareczek 600100200'); assert.deepEqual(s.sosList().map(p => p.name), ['Anna', 'Mareczek', 'Ewa']); assert.equal(settings.sosPhone, '500600700');
  assert.match(await say('Kto jest moim kontaktem awaryjnym?'), /Anna, Mareczek, Ewa/); const p = smsPicks('x', await smsTo(), ctx); assert.deepEqual(p.slice(0, 3).map(x => [x.label, x.small]), [['SMS: Anna', '500 600 700'], ['SMS: Mareczek', '600 100 200'], ['SMS: Ewa', '700 800 900']]);
  assert.equal((await run('Zadzwoń do kontaktu awaryjnego')).picks.length, 3); assert.match(await say('Usuń kontakt awaryjny Anna'), /Anna/); assert.equal(settings.sosName, 'Mareczek'); s.addSos({ name: 'c', number: '111111111' }); s.addSos({ name: 'd', number: '222222222' }); s.addSos({ name: 'e', number: '333333333' }); assert.throws(() => s.addSos({ name: 'f', number: '444444444' }), /najwyżej 5/);
  assert.equal(s.showNumber('+48500600700'), '+48 500 600 700'); assert.equal(s.showNumber('112'), '112'); assert.notEqual(first('Jaki jest numer alarmowy?')[0], 'pamiec'); s.setSos([]);
});
test('czekanie na AI: przycisk po 10 sekundach i koniec po 90', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1e6 }); globalThis.document ??= { body: { dataset: {}, classList: { add() {}, remove() {} } } };
  const { createWait } = await import('../src/wait.js'), el = () => ({ textContent: '', setAttribute() {}, removeAttribute() {} }), button = { hidden: true }, w = createWait({ text: el(), status: el(), face() {}, button }); let over = 0;
  const run = s => { for (let i = 0; i < s; i++) t.mock.timers.tick(1000); }; w.start('Myślę', () => over++); run(8); assert.equal(button.hidden, true); run(5); assert.equal(button.hidden, false); run(70); assert.equal(over, 0); run(12); assert.equal(over, 1); assert.equal(button.hidden, true); run(100); assert.equal(over, 1); w.start('x', () => over++); run(5); w.stop(); run(200); assert.equal(over, 1);
});

const sse = (...parts) => new Response(parts.map(p => typeof p === 'string' ? `${p}\n\n` : `data: ${JSON.stringify(p)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
test('DeepSeek i OpenRouter: funkcje, szukanie, źródła i błędy', async () => {
  const { askChat, chatModels } = await import('../src/chat.js'), { WAITS } = await import('../src/gemini.js'), { explainError } = await import('../src/brain.js'), real = globalThis.fetch, sent = []; WAITS.splice(0, 2, 1, 1);
  const d = (delta, more = {}) => ({ choices: [{ index: 0, delta, ...more }] }); let answers = [];
  globalThis.fetch = async (u, o) => { sent.push({ u: String(u), auth: o.headers.authorization, body: o.body && JSON.parse(o.body) }); return answers.shift()(); };
  const skills = [{ name: 'pogoda', description: 'x', inputSchema: { type: 'object', properties: { miasto: { type: 'string' } } }, run: async i => ({ say: `W ${i.miasto} 5 stopni`, links: [{ url: 'https://a.pl', title: 'A' }] }) }];
  const events = [], said = [], ask = o => askChat({ provider: 'deepseek', key: 'k', model: 'deepseek-flash', system: 'S', history: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }], text: 'Pogoda?', skills, web: true, ctx: {}, onText: x => said.push(x), onWait: e => events.push(e), ...o });
  try {
    answers = [() => sse(': czekaj', d({ tool_calls: [{ index: 0, id: 'c1', function: { name: 'pogoda', arguments: '{"mia' } }] }), d({ tool_calls: [{ index: 0, function: { arguments: 'sto":"Pile"}' } }] }), d({}, { finish_reason: 'tool_calls' }), 'data: [DONE]'),
      () => sse(d({}, { server_tool_event: { type: 'call_started' } }), d({}, { server_tool_event: { type: 'call_completed' } }), d({ content: 'Jest ' }), d({ content: '5 stopni.' }), d({ annotations: [{ type: 'url_citation', url_citation: { url: 'https://b.pl', title: 'B' } }] }, { finish_reason: 'stop' }), 'data: [DONE]')];
    const r = await ask(); assert.equal(r.text, 'Jest 5 stopni.'); assert.equal(said.join(''), 'Jest 5 stopni.'); assert.deepEqual(r.links.map(l => l.url), ['https://a.pl', 'https://b.pl']); assert.deepEqual(events, ['got', 'look', 'read', 'web', 'read']);
    assert.equal(sent[0].u, 'https://api.deepseek.com/chat/completions'); assert.equal(sent[0].auth, 'Bearer k'); assert.deepEqual(sent[0].body.thinking, { type: 'disabled' }); assert.deepEqual(sent[0].body.tools.map(x => x.type), ['function', 'deepseek_web_search']);
    assert.deepEqual(sent[1].body.messages.slice(-2).map(m => [m.role, m.tool_call_id ?? m.tool_calls[0].function.arguments, m.content]), [['assistant', '{"miasto":"Pile"}', ''], ['tool', 'c1', 'W Pile 5 stopni']]);
    sent.length = 0; answers = [() => new Response('{}', { status: 503 }), () => sse(d({ content: 'Hej' }))]; await ask({ provider: 'openrouter', model: 'openrouter/free' }); assert.equal(sent.length, 2, 'ponowienie'); assert.deepEqual(sent[1].body.tools.map(x => x.type), ['function'], 'darmowy model bez płatnego szukania');
    answers = [() => sse(d({ content: 'Hej' }))]; await ask({ provider: 'openrouter', model: 'qwen/qwen4-35b-a3b' }); assert.equal(sent.at(-1).body.tools.at(-1).type, 'openrouter:web_search');
    const err = async f => { answers = [f, f, f]; try { await ask(); } catch (e) { return explainError(e); } };
    assert.match(await err(() => new Response('{"error":{"message":"x"}}', { status: 402 })), /środki/); assert.match(await err(() => new Response('{}', { status: 401 })), /nieprawidłowy/); assert.match(await err(() => sse({ error: { code: 429, message: 'x' }, choices: [] })), /Za dużo/); answers = [() => sse(d({}, { finish_reason: 'content_filter' }))]; await assert.rejects(ask(), /nie mogę pomóc/);
    const m = (id, tools = ['tools'], out = ['text']) => ({ id, name: id, supported_parameters: tools, architecture: { output_modalities: out } });
    globalThis.fetch = async () => Response.json({ data: [m('qwen/a'), m('x/b:free'), m('qwen/a:batch'), m('x/c', []), m('x/d', ['tools'], ['text', 'image'])] }); assert.deepEqual((await chatModels('openrouter')).map(x => [x.id, x.free]), [['qwen/a', false], ['x/b:free', true]]);
  } finally { globalThis.fetch = real; }
});
test('nowe klucze przeżywają urządzenie ze starszą wersją', async () => {
  const { join, KEYS } = await import('../src/vault.js'), { hash } = await import('../src/merge.js'), all = o => Object.fromEntries(KEYS.map(k => [k, o[k] ?? ''])), h = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, hash(v)]));
  assert.equal(join(all({}), all({ deepseekKey: 'D' }), h({ apiKey: '', geminiKey: '', vtKey: '' })).deepseekKey, 'D', 'po aktualizacji drugie urządzenie dostaje klucz');
  assert.equal(join(all({ deepseekKey: 'D' }), { apiKey: '', geminiKey: '', vtKey: '' }, h(all({ deepseekKey: 'D' }))).deepseekKey, 'D', 'plik ze starej wersji nic nie kasuje');
  assert.equal(join(all({ deepseekKey: 'D' }), all({}), h(all({ deepseekKey: 'D' }))).deepseekKey, '', 'świadome usunięcie działa');
});

test('OpenRouter: „Tylko darmowe modele” nie przepuszcza płatnych', async () => {
  const { settings } = await import('../src/settings.js'), { modelOf, aiName, FREE } = await import('../src/providers.js'), { findSkills } = await import('../src/skills/index.js'), old = { ...settings }, sent = [], real = globalThis.fetch;
  try {
    assert.equal(settings.openrouterFree, true, 'domyślnie włączone'); Object.assign(settings, { provider: 'openrouter', openrouterKey: 'k', openrouterModel: 'qwen/qwen4-max' }); assert.equal(modelOf('openrouter'), FREE); assert.equal(aiName('openrouter'), 'OpenRouter');
    globalThis.fetch = async (u, o) => { sent.push(JSON.parse(o.body)); return sse({ choices: [{ delta: { content: 'Hej' } }] }); }; const { askOnce } = await import('../src/brain.js'); await askOnce({ system: 's', text: 't' }); assert.equal(sent[0].model, FREE);
    const replies = [], h = findSkills('Użyj Qwen')[0], r = await h.skill.run(h.input, { aiGuide() {}, reply: x => replies.push(x.say) }); assert.match(r.say, /płatny/); assert.equal(settings.openrouterFree, true, 'samo pytanie nic nie włącza'); r.picks[0].run(); assert.equal(settings.openrouterFree, false); assert.match(modelOf('openrouter'), /^qwen/); assert.match(replies[0], /Qwen/);
    settings.openrouterFree = true; settings.openrouterModel = 'x/y:free'; assert.equal(modelOf('openrouter'), 'x/y:free');
  } finally { Object.assign(settings, old); globalThis.fetch = real; }
});
test('dom i praca: adresy, trasa i odległość', async () => {
  const { default: home } = await import('../src/skills/home.js'), P = await import('../src/places.js'), { settings } = await import('../src/settings.js'), was = settings.city, say = async q => { const [m] = findSkills(q); assert.equal(m?.skill.name, 'dom_praca', q); return home.run(m.input, { ask() {} }); };
  assert.match((await say('Nawiguj do domu')).say, /Nie znam jeszcze adresu domu/); settings.city = 'Kraków'; await say('Mój adres domowy to Długa 5'); assert.equal(P.placeOf('home').address, 'Długa 5, Kraków'); settings.city = was;
  const r = await say('Jak dojechać do domu?'); assert.equal(r.links[0].url, 'https://www.google.com/maps/dir/?api=1&destination=D%C5%82uga%205%2C%20Krak%C3%B3w'); assert.match((await say('Ile mam do domu?')).say, /Mapy Google/);
  for (const q of ['Praca u Kowalskiego 5 godzin', 'Mój dom jest daleko 5 km', 'Praca jutro na 8', 'Dom na 100 procent', 'Praca: oddać raport do 15', 'Mój dom to 2 pokoje', 'Pracuję przy projekcie 5G', 'Mieszkam na Mokotowie 5 lat', 'Zaczynam pracę', 'Jak dojechać do domu kultury']) assert.notEqual(first(q)?.[0], 'dom_praca', q);
  assert.ok(Math.abs(P.distance({ lat: 50.06, lon: 19.94 }, { lat: 52.23, lon: 21.01 }) - 252) < 4); assert.equal(P.far(0.42), '400 m'); assert.equal(P.far(3.14), '3,1 km');
  const u = (await say('Usuń adres domu')).undo; assert.equal(P.placeOf('home'), null); u(); assert.ok(P.placeOf('home')); assert.ok(home.private); assert.match((await say('Mieszkam przy ulicy Długiej 5, Kraków')).say, /Długiej 5, Kraków/); P.putPlace('home', null);
});
test('podpowiedź prezentu trafia do przypomnienia tydzień przed urodzinami', async () => {
  const I = await import('../src/important.js'), M = await import('../src/memory.js'), G = await import('../src/gifts.js'), { store } = await import('../src/settings.js'); store.set('facts', []); store.set('important', []);
  M.putPerson({ rel: 'zona', name: 'Anna' }); const d = I.putDate({ title: 'Urodziny: Anna', kind: 'birthday', month: 6, day: 20 }), now = new Date(2026, 5, 1);
  assert.equal(I.wanted([d], now).filter(w => new Date(w.at).getDate() === 13).length, 0); const { default: gift } = await import('../src/skills/gift.js'), run = q => { const [m] = findSkills(q); assert.equal(m?.skill.name, 'prezenty', q); return gift.run(m.input, {}); };
  assert.match((await run('Moja żona lubi ceramikę')).say, /Przypomnę o tym tydzień/); const w = I.wanted([d], now); assert.match(w[0].text, /^Urodziny: Anna: to za 7 dni\. Na prezent: lubi ceramikę$/); assert.equal(w.at(1).text, 'Urodziny: Anna: to dziś');
  await run('Pomysł na prezent dla Anny: kubek'); assert.equal((await run('Co kupić Annie?')).say, 'Anna: lubi ceramikę, kubek.'); assert.equal((await run('Co kupić żonie na urodziny?')).say, 'Anna: lubi ceramikę, kubek.');
  assert.equal(first('Marek lubi wędkowanie')[0], 'prezenty');
  for (const q of ['Anna nie lubi kwiatów', 'Kot lubi mleko', 'Kto lubi kawę?', 'Co kupić na obiad?']) assert.notEqual(first(q)?.[0], 'prezenty', q); assert.equal(G.birthdayHints({ kind: 'birthday', title: 'Moje urodziny' }).length, 0); store.set('facts', []); store.set('important', []); await I.planDates();
});
test('gwarancje: koniec, przypomnienia, polecenia i kopia', async () => {
  const W = await import('../src/warranty.js'), { default: war } = await import('../src/skills/warranty.js'), { store } = await import('../src/settings.js'); store.set('warranty', []);
  assert.deepEqual(first('Kupiłem nową lodówkę z gwarancją na 5 lat')[1], { action: 'add', name: 'lodówka', months: 60 }); assert.equal(first('Mam rok gwarancji na ekspres')[1].name, 'ekspres'); assert.equal(first('Gwarancja na pralkę kończy się 15 maja 2038')[0], 'wazne_daty');
  const w = W.putWar({ name: 'pralka', bought: '2026-01-31', months: 13 }); assert.equal(W.endOf(w).getDate(), 28); assert.equal(W.endOf(w).getMonth(), 1); assert.equal(W.wantedWar([w]).length, 2); assert.equal(W.wantedWar([{ ...w, months: 0 }]).length, 0);
  assert.equal(first('Czy pralka ma gwarancję?')[1].action, 'find'); let open = null; await war.run(first('Gdzie mam paragon za pralkę?')[1], { openWarranty: o => { open = o; } }); assert.equal(open, null); store.set('warranty', [{ ...w, photo: true }]); await war.run(first('Gdzie mam paragon za pralkę?')[1], { openWarranty: o => { open = o; } }); assert.equal(open.view.id, w.id);
  const { snapshot, applyChanges } = await import('../src/sync.js'), s = snapshot(); assert.equal(s[`G:${w.id}`].name, 'Pralka'); const B = await import('../src/backup.js'), f = JSON.stringify(await B.makeBackup(false)); await applyChanges([{ key: `G:${w.id}`, value: null }]); assert.equal(W.allWar().length, 0); await B.restoreBackup(f); assert.equal(W.allWar().length, 1); store.set('warranty', []);
});
test('podsumowanie tygodnia i styl odpowiedzi', async () => {
  const { default: weekly, lastWeek } = await import('../src/skills/weekly.js'), { isDue } = await import('../src/morning.js'), { settings, store } = await import('../src/settings.js'), sun = new Date(2026, 11, 27, 18, 5);
  assert.deepEqual(first('Podsumowanie tygodnia w piątek o 17:30')[1], { time: '17:30', day: 5 }); assert.deepEqual(first('Podsumowanie tygodnia w niedzielę o 18')[1], { time: '18:00', day: 0 }); assert.deepEqual(first('Podsumuj tydzień')[1], {}); assert.equal(first('Co mam w przyszłym tygodniu?')[0], 'kalendarz_google');
  for (const q of ['Przypomnij mi w piątek o 15 o podsumowaniu tygodnia', 'Dodaj do listy zadań plan tygodnia', 'Zanotuj raport tygodnia dla szefa', 'Usuń z listy plan tygodnia']) assert.notEqual(first(q)?.[0], 'tydzien', q); for (const q of ['Zanotuj: gwarancja na dach 10 lat', 'Dopisz do zadań sprawdzić gwarancję na latarkę', 'Gwarancja na telewizor kończy się za rok']) assert.notEqual(first(q)?.[0], 'gwarancje', q);
  assert.ok(isDue('18:00', null, sun, 0)); assert.ok(!isDue('18:00', null, sun, 1)); assert.ok(!isDue('18:00', '2026-12-27', sun, 0));
  store.set('expenses', [{ id: 'a', at: +new Date(2026, 11, 23), amount: 50, currency: 'PLN', what: 'x' }]); assert.equal(lastWeek(sun).cost, '50 zł'); assert.equal(lastWeek(new Date(2026, 11, 28)).cost, '50 zł'); assert.equal(lastWeek(new Date(2026, 11, 31)).cost, ''); store.set('expenses', []);
  settings.byName = true; settings.userName = 'Marek'; store.set('list-zadania', ['Umyć auto']); assert.match((await weekly.run({}, {})).say, /^Marek, oto Twój tydzień\. .*Do zrobienia: Umyć auto/); settings.byName = false; settings.userName = ''; store.set('list-zadania', []);
  const { default: control } = await import('../src/skills/control.js'); await control.run(first('Mów do mnie krótko')[1], {}); assert.equal(settings.style, 'short'); await control.run(first('Mów normalnie')[1], {}); assert.equal(settings.style, ''); assert.equal(first('Mów wolniej')[1].k, 'rate');
});
test('ponów tylko przy kłopotach, które mijają, a wstrzymany czas nie liczy się do limitu', async t => {
  const { canRetry } = await import('../src/brain.js'); for (const e of [{ status: 503 }, { status: 429 }, { code: 'rate_limited' }, new TypeError('x'), { name: 'TimeoutError' }]) assert.ok(canRetry(e)); for (const e of [{ status: 401 }, { status: 402 }, { status: 404 }, new Error('Wpisz klucz.')]) assert.ok(!canRetry(e));
  const { createWait } = await import('../src/wait.js'), was = globalThis.document, el = () => ({ textContent: '', setAttribute() {}, removeAttribute() {} }), text = el(); globalThis.document = { body: { dataset: {}, classList: { add() {}, remove() {} } } }; t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  let over = false; const w = createWait({ text, status: el(), face() {}, button: {} }); w.start('Myślę', () => { over = true; }, 'AI'); t.mock.timers.tick(20000); w.hold(true); assert.match(text.textContent, /Wstrzymane/); t.mock.timers.tick(200000); assert.ok(!over); w.hold(false); t.mock.timers.tick(60000); assert.ok(!over); t.mock.timers.tick(12000); assert.ok(over); globalThis.document = was;
});
