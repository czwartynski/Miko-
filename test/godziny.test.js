import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; }, removeItem(k) { delete this.d[k]; } };
const { findSkills } = await import('../src/skills/index.js'), { spokenTime } = await import('../src/skills/clock.js');
test('budzik: minuty nie giną, jakkolwiek zapisze je rozpoznawanie mowy', () => {
  for (const g of ['6:20', '6 20', '6.20', '6,20', '620', '6-20', '6 dwadzieścia', 'szóstą dwadzieścia', 'szósta 20', '6 i 20 minut', 'sześć dwadzieścia', 'dwadzieścia po szóstej', '20 po 6', 'godzinę 6 minut 20']) { const m = findSkills(`Ustaw budzik na ${g}`)[0]; assert.deepEqual([m?.skill.name, m?.input.hour, m?.input.minute, m?.input.label], ['budzik', 6, 20, undefined], g); }
  for (const [q, h, min] of [['Obudź mnie za dwadzieścia siódma', 6, 40], ['Pobudka szósta trzydzieści pięć', 6, 35], ['Obudź mnie o siódmej zero pięć', 7, 5], ['Budzik na dwudziestą pierwszą pięćdziesiąt', 21, 50], ['Budzik na szóstą', 6, 0], ['Budzik na wpół do siódmej', 6, 30]]) { const m = findSkills(q)[0]; assert.deepEqual([m?.skill.name, m?.input.hour, m?.input.minute], ['budzik', h, min], q); }
});
test('przypomnienia: minuty trafiają do godziny, a nie do treści', () => {
  for (const g of ['6 20', '6,20', 'szóstej dwadzieścia', '6 dwadzieścia', 'dwadzieścia po szóstej']) { const m = findSkills(`Przypomnij mi jutro o ${g} o lekach`)[0]; assert.match(m.input.at, /T06:20$/, g); assert.equal(m.input.text, 'o lekach', g); }
});
test('liczby, które nie są minutami, zostają na miejscu', () => {
  for (const t of ['Przypominaj mi codziennie o 8 i 20 o lekach', 'Przypomnij mi o 6 20 tabletek', 'Przypomnij mi o 17 kupić 20 jajek', 'Przypomnij mi o pierwszej randce', 'Obudź mnie za dwadzieścia minut', 'Dodaj spotkanie jutro od 10 do 12', 'Zapisz notatkę: spotkanie o szóstej dwadzieścia', 'Kup 6 20 litrowych worków']) assert.equal(spokenTime(t), t);
});
