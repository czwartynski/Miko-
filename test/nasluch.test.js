import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { default: control } = await import('../src/skills/control.js');
const min = t => { const m = control.match(t); return m?.k === 'hey' ? m.minutes : null; };
test('nasłuch: włączanie na stałe, na czas i wyłączanie', () => {
  for (const t of ['Włącz nasłuch', 'Włącz nasłuch „Hej Miko”', 'Nasłuchuj cały czas', 'Reaguj na Hej Miko']) assert.equal(min(t), -1, t);
  for (const t of ['Wyłącz nasłuch', 'Przestań słuchać', 'Nie słuchaj mnie', 'Wyłącz mikrofon', 'Koniec nasłuchu']) assert.equal(min(t), 0, t);
  assert.equal(min('Włącz nasłuch na godzinę'), 60); assert.equal(min('Słuchaj przez 15 minut'), 15); assert.equal(min('Nasłuchuj przez pół godziny'), 30); assert.equal(min('Włącz nasłuch na 2 godziny'), 120);
});
test('nasłuch: zwykłe zdania nie otwierają mikrofonu', () => {
  for (const t of ['Słuchaj', 'Słuchaj, jaka jest pogoda', 'Słuchaj uważnie', 'Włącz radio na godzinę', 'Nasłuchuj przez 0 minut', 'Słuchaj muzyki przez godzinę']) assert.equal(min(t), null, t);
});
test('nasłuch: poza komputerem i bez modelu mowy Miko mówi, co zrobić', async () => {
  assert.match((await control.run({ k: 'hey', minutes: -1 }, {})).say, /na komputerze/);
  assert.match((await control.run({ k: 'hey', minutes: 60 }, { hey: () => 'none' })).say, /pobierz/);
  assert.match((await control.run({ k: 'hey', minutes: 60 }, { hey: () => 'ok' })).say, /przez godzinę/);
});
