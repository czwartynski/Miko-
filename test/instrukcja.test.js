// Każde zdanie z ramek instrukcji musi działać bez AI.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { findSkills } = await import('../src/skills/index.js');
test('zdania z instrukcji są zrozumiałe bez AI', () => {
  const html = readFileSync(new URL('../docs/instrukcja/instrukcja.html', import.meta.url), 'utf8');
  const all = [...html.matchAll(/class="say">(.*?)<\/div>/gs)].flatMap(m => [...m[1].matchAll(/<span>(.*?)<\/span>/g)].map(x => x[1].replace(/ \(telefon\)/, '')));
  assert.ok(all.length > 12); assert.deepEqual(all.filter(q => !findSkills(q).length), []);
});
