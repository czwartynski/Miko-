// Każde zdanie z ramek instrukcji musi działać bez AI.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
// Pytanie o zapamiętany fakt ma sens dopiero, gdy fakt jest w pamięci, więc zapisuję go tak, jak każe instrukcja.
const facts = JSON.stringify([{ id: 'a', at: 1, kind: 'fact', text: 'mam uczulenie na orzechy' }]);
globalThis.localStorage ??= { getItem: k => k.endsWith(':facts') ? facts : null, setItem() {}, removeItem() {} };
const { findSkills } = await import('../src/skills/index.js');
test('zdania z instrukcji są zrozumiałe bez AI', () => {
  const html = readFileSync(new URL('../docs/instrukcja/instrukcja.html', import.meta.url), 'utf8');
  const all = [...html.matchAll(/class="say">(.*?)<\/div>/gs)].flatMap(m => [...m[1].matchAll(/<span>(.*?)<\/span>/g)].map(x => x[1].replace(/ \(telefon\)/, '')));
  assert.ok(all.length > 12); assert.deepEqual(all.filter(q => !findSkills(q).length), []);
});
