// Lista zakupów między ludźmi: wysyłam zwykły tekst dowolnym komunikatorem, a drugi Miko rozpoznaje go i pyta, czy dopisać. Bez konta i bez AI.
import { store } from './settings.js';
import { isNative, Assistant } from './native.js';
import { norm, plural } from './skills/util.js';
export const listText = all => `Zakupy:\n${all.map(x => `- ${x}`).join('\n')}`;
const HEAD = /^[^\p{L}\d]*(?:(?:moja |nasza )?lista zakupów|zakupy|do kupienia)[^:\n]{0,30}(?::|$)/iu, MARK = /(?:^|\s)(?:[-•*–—▪◦☐□]|\[ ?\]|\d{1,2}[.)])\s+/u;
// Zwraca produkty albo null, gdy tekst nie jest listą zakupów. any: true przyjmuje też wiersze bez nagłówka (wklejone wprost w okno list).
export function parseList(text, any = false) {
  const lines = String(text ?? '').normalize('NFC').replace(/\r/g, '').slice(0, 20000).split('\n').map(l => l.trim()), at = lines.findIndex(l => HEAD.test(l)); if (at < 0 && !any) return null;
  let rows; if (at < 0) rows = lines.filter(Boolean); else {
    rows = [lines[at].replace(HEAD, '').trim()].filter(Boolean); for (const l of lines.slice(at + 1)) { if (l) rows.push(l); else if (rows.length) break; } // po pustym wierszu bywa podpis
  }
  let out = rows.flatMap(l => l.split(MARK)); if (rows.length === 1 && out.filter(x => x.trim()).length === 1) out = rows[0].split(/[,;]/);
  out = out.map(x => x.replace(/^[\s\-•*–—]+|[\s,;]+$/g, '').slice(0, 80)).filter(x => /[\p{L}\d]/u.test(x)); const seen = new Set(); out = out.filter(x => !seen.has(norm(x)) && seen.add(norm(x))).slice(0, 100);
  return out.length ? out : null;
}
export function addShopping(items) {
  const have = new Set(store.get('list-zakupy', []).map(norm)), fresh = items.filter(x => !have.has(norm(x)));
  if (fresh.length && !store.set('list-zakupy', [...store.get('list-zakupy', []), ...fresh])) throw new Error('Pamięć urządzenia jest pełna.');
  return { fresh, say: fresh.length ? `Dopisałem ${fresh.length} ${plural(fresh.length, 'produkt', 'produkty', 'produktów')}.${items.length > fresh.length ? ` Już na liście: ${items.length - fresh.length}.` : ''}` : 'Wszystko to już masz na liście.' };
}
export function offerList(items, ctx) {
  return { say: `To lista zakupów: ${items.length} ${plural(items.length, 'produkt', 'produkty', 'produktów')}. Dopisać do Twojej?`, lines: [items.join(', ')], picks: [{ label: 'Dopisz do zakupów', run: () => { try { ctx.reply({ say: addShopping(items).say, picks: [{ label: 'Pokaż listę', run: () => ctx.openLists?.('zakupy') }], gesture: 'nod' }); } catch (e) { ctx.reply({ say: e.message }); } } }, { label: 'Nie dodawaj', run: () => ctx.reply({ say: 'Dobrze, nic nie dodałem.' }) }] };
}
// Systemowe okno kontaktów daje mi tylko wskazaną osobę. Potem otwiera się gotowy SMS do niej.
export async function sendToPerson(text) { const p = await Assistant.pickContact(); if (!p?.number) return null; await Assistant.sms({ number: p.number.replace(/[^\d+]/g, ''), body: text }); return p.name || p.number; }
export const canShare = isNative || Boolean(globalThis.navigator?.share);
export async function shareText(text) { // systemowe okno: osoba i komunikator
  if (isNative) return Assistant.shareText({ text });
  if (navigator.share) { try { await navigator.share({ text }); } catch (e) { if (e.name !== 'AbortError') throw new Error('Nie udało się otworzyć udostępniania.'); } return; }
  await navigator.clipboard.writeText(text);
}
export async function pasted() { try { return isNative ? (await Assistant.clipboard()).text : await navigator.clipboard.readText(); } catch (e) { console.warn(e); throw new Error('Nie mam dostępu do schowka. Przytrzymaj pole „Dopisz” i wybierz „Wklej”.'); } }
