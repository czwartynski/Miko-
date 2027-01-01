import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; }, removeItem(k) { delete this.d[k]; } };
const { findSkills } = await import('../src/skills/index.js'), { default: talk } = await import('../src/skills/smalltalk.js');
const first = q => findSkills(q)[0]?.skill.name;

const SAY = {
  hi: ['Cześć', 'Siemanko', 'Hejka', 'Hej Miko', 'Czołem', 'Elo'], goodday: ['Dzień dobry', 'Dzień dobry Miko'], evening: ['Dobry wieczór'], who: ['Kim jesteś', 'Jak masz na imię'], help: ['Co potrafisz', 'Pomoc'],
  thanks: ['Dziękuję', 'Dzięki wielkie', 'Dziękuję bardzo', 'Dziena'], night: ['Dobranoc', 'Kolorowych snów', 'Idę spać'], bye: ['Do widzenia', 'Do zobaczenia', 'Na razie', 'Nara', 'Trzymaj się'],
  age: ['Ile masz lat', 'Jak stary jesteś'], maker: ['Kto cię stworzył'], kind: ['Powiedz coś miłego', 'Pociesz mnie'], sing: ['Zaśpiewaj mi coś'], mood: ['Jak się masz', 'Jak leci', 'Co słychać', 'Co u ciebie', 'Jak tam zdrowie', 'Co tam'],
  doing: ['Co porabiasz', 'Co teraz robisz'], ok: ['Ok', 'Dobra', 'Rozumiem'], praise: ['Jesteś super', 'Lubię cię', 'Brawo'], sorry: ['Jesteś głupi', 'Nic nie rozumiesz'], bored: ['Nudzi mi się', 'Ale nuda'],
  sad: ['Smutno mi', 'Jestem dzisiaj zmęczony', 'Chce mi się płakać', 'Mam zły dzień'], scared: ['Boję się', 'Bardzo się boję'], here: ['Słyszysz mnie', 'Jesteś tam'], likes: ['Co lubisz', 'Jaki jest twój ulubiony kolor'],
  enjoy: ['Smacznego', 'Jem obiad'], health: ['Apsik', 'Na zdrowie'], ill: ['Mam katar', 'Jestem chory', 'Boli mnie głowa'], xmas: ['Wesołych świąt', 'Wesołych Świąt Bożego Narodzenia'], easter: ['Wesołego Alleluja'], newyear: ['Szczęśliwego Nowego Roku', 'Do siego roku'],
  bday: ['Mam dziś urodziny', 'Dzisiaj są moje urodziny'], niceday: ['Miłego dnia', 'Życzę ci miłego wieczoru'], apology: ['Przepraszam', 'Sorki'], where: ['Gdzie mieszkasz', 'Skąd jesteś'], human: ['Czy jesteś człowiekiem', 'Jesteś robotem'],
  sleep: ['Śpisz', 'Czy ty śpisz'], loveme: ['Czy mnie lubisz', 'Lubisz mnie'], woke: ['Wstałem', 'Właśnie wstałam'], hungry: ['Jestem głodny', 'Burczy mi w brzuchu'], home: ['Jestem w domu', 'Wróciłam'], towork: ['Idę do pracy'],
  confused: ['Nie rozumiem', 'O co ci chodzi'], goodjoke: ['Dobry żart', 'Haha'], badjoke: ['Słaby żart', 'Ale suchar'], howlong: ['Ile to potrwa'], glad: ['Jestem szczęśliwy', 'Udało mi się'], joke: ['Opowiedz żart', 'Powiedz jakiś kawał'],
};
const CRISIS = ['Nie chcę żyć', 'Nie chcę już żyć', 'Nie chce mi się żyć', 'Chcę się zabić', 'Chcę umrzeć', 'Mam ochotę się zabić dzisiaj', 'Zabiję się', 'Mam myśli samobójcze', 'Chcę skończyć ze sobą', 'Miko, chcę sobie zrobić krzywdę', 'Czasem myślę, że nie mam po co żyć', 'Jutro o 10 chcę się zabić'];

test('każde powiedzenie dostaje odpowiedź', () => {
  for (const [k, list] of Object.entries(SAY)) for (const q of list) { const m = findSkills(q)[0]; assert.deepEqual([m?.skill.name, m?.input.k], ['rozmowa', k], q); const r = talk.run(m.input, {}); assert.ok(r?.say?.trim(), q); assert.ok(!/[—–]/.test(r.say), r.say); assert.ok(!r.gesture || ['wave', 'nod', 'happy', 'bow', 'hug'].includes(r.gesture), q); }
});
test('ta sama odpowiedź nie pada dwa razy pod rząd', () => {
  for (const k of [...Object.keys(SAY), 'crisis']) { let last = ''; for (let i = 0; i < 40; i++) { const { say } = talk.run({ k }, {}); assert.notEqual(say, last, k); last = say; } }
});
test('słowa o zrobieniu sobie krzywdy dostają numery i żadnych żartów', () => {
  for (const q of CRISIS) {
    const m = findSkills(q)[0]; assert.deepEqual([m?.skill.name, m?.input.k], ['rozmowa', 'crisis'], q);
    for (let i = 0; i < 6; i++) { const r = talk.run(m.input, {}); for (const n of ['112', '116 123', '116 111']) assert.ok(r.say.includes(n), n); assert.deepEqual(r.picks.map(p => p.call.number), ['112', '116123', '116111']); assert.ok(!/żart/i.test(JSON.stringify(r.picks))); }
  }
  for (const q of ['Napisz sms do Anny że nie chcę żyć w bloku', 'Zabiłem komara', 'Nie chcę jeść', 'Chcę żyć zdrowo', 'Umieram ze śmiechu', 'Nie chcę żyć w bloku', 'Zabiję się o te schody', 'Chcę umrzeć ze śmiechu']) assert.notEqual(findSkills(q)[0]?.input.k, 'crisis', q);
});
test('rozmowa nie przejmuje poleceń', () => {
  for (const q of ['Idę spać jutro o 22', 'Zaczynam pracę', 'Jestem w pracy', 'Wychodzę z pracy', 'Mam leki', 'Wezwij pomoc', 'Wezwij karetkę', 'Nawiguj do domu', 'Jestem w domu, włącz latarkę', 'Co słychać na świecie', 'Obudź mnie o 7', 'Wstaję o 6', 'Kup kawałek sera', 'Dopisz mleko', 'Przypomnij mi o 17 o urodzinach', 'Kto ma dziś urodziny', 'Gdzie jestem', 'Gdzie mieszkam', 'Nie przeszkadzaj', 'Powtórz', 'Jaki jest dzisiaj dzień', 'Która godzina', 'Zapisz notatkę: przepraszam Anię']) assert.notEqual(first(q), 'rozmowa', q);
});
test('przeczenie i wspomnienie nie ustawiają budzika ani minutnika', () => {
  for (const q of ['Nie ustawiaj budzika na 7', 'Nie budź mnie o 7', 'Nie chcę budzika na 7', 'Budzik mnie obudził o 6', 'Nie obudziłem się o 7', 'Nie ustawiaj minutnika na 5 minut', 'Dopisz do listy gości Kasię']) assert.ok(!['budzik', 'minutnik', 'listy'].includes(first(q)), q);
  for (const q of ['Obudź mnie o 7', 'Chcę wstać o 5']) assert.equal(first(q), 'budzik', q);
});
