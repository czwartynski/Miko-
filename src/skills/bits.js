// Drobiazgi, do których szkoda AI: losowanie, literowanie, hasło, bateria, zagadki, numery alarmowe.
import { core, plural } from './util.js';
export const rnd = n => { const a = new Uint32Array(1), max = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= max); return a[0] % n; };
const pick = a => a[rnd(a.length)];
const FACTS = ['Ośmiornica ma trzy serca i niebieską krew.', 'Na Wenus doba trwa dłużej niż rok.', 'Dla botanika banan jest jagodą, a truskawka nie.', 'Światło ze Słońca biegnie do nas około ośmiu minut.', 'Żyrafa ma w szyi siedem kręgów, tyle samo co człowiek.', 'Słowo „robot” pochodzi z czeskiej sztuki Karela Čapka z 1920 roku. Podsunął mu je brat Josef.', 'Kostkę Rubika można ułożyć na ponad 43 tryliony sposobów.', 'Dobrze zamknięty miód praktycznie się nie psuje.'];
const RIDDLES = [['Im więcej z niej zabierasz, tym jest większa. Co to?', 'Dziura.'], ['Ma zęby, a nie gryzie. Co to?', 'Grzebień.'], ['Chodzi, a nie ma nóg. Co to?', 'Zegar.'], ['Należy do Ciebie, a częściej używają go inni. Co to?', 'Twoje imię.'], ['Co rośnie korzeniami do góry?', 'Sopel albo ząb górny.'], ['Co można złamać, nie dotykając?', 'Obietnicę.']];
const SETS = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%&*+-='];
export function password(n = 16) { const all = SETS.join(''), c = [...SETS.map(s => s[rnd(s.length)]), ...Array.from({ length: n - 4 }, () => all[rnd(all.length)])]; for (let i = c.length - 1; i > 0; i--) { const j = rnd(i + 1); [c[i], c[j]] = [c[j], c[i]]; } return c.join(''); }
const SOS = { alarmowy: ['Numer alarmowy', '112'], pogotowie: ['Pogotowie', '999'], policj: ['Policja', '997'], straz: ['Straż pożarna', '998'] };
export default {
  name: 'drobiazgi', direct: true, ui: true, description: 'Losowanie, literowanie, hasła, bateria.', inputSchema: { type: 'object', properties: {} },
  match(text) {
    const t = core(text), raw = text.normalize('NFC').replace(/[?!.„”"]+/g, '').trim(); let m;
    if (/^(rzuc|rzut) (kostk[aą]|koscia)$/.test(t)) return { k: 'dice' };
    if (/^(rzuc|rzut) moneta$|^orzel czy reszka$/.test(t)) return { k: 'coin' };
    if ((m = t.match(/^(?:wy)?losuj(?: mi)?(?: jakas)? (?:liczbe|numer|cyfre)(?: (?:od|z zakresu) (\d+))?(?: do (\d+))?$/))) return { k: 'number', a: +(m[1] ?? 1), b: +(m[2] ?? 100) };
    if ((m = raw.match(/^(?:miko[, ]+)?(?:wybierz|zdecyduj|co wybrać|wylosuj)(?: za mnie| mi)?[: ,]+(.+)$/iu)) && /\s(czy|albo|lub)\s/i.test(m[1])) return { k: 'choose', list: m[1].split(/\s+(?:czy|albo|lub)\s+|\s*,\s*/i).filter(Boolean) };
    if ((m = raw.match(/^(?:przeliteruj|jak się pisze)(?: słowo| wyraz| mi)*\s+([\p{L}-]{2,30})$/iu))) return { k: 'spell', word: m[1] };
    if ((m = raw.match(/^ile liter ma(?: słowo| wyraz)?\s+([\p{L}-]{1,40})$/iu))) return { k: 'letters', word: m[1] };
    if ((m = t.match(/^policz do (\d{1,2})$/)) && +m[1] >= 2 && +m[1] <= 30) return { k: 'count', n: +m[1] };
    if (/^(wygeneruj|wymysl|zrob|losuj|wylosuj|utworz)( mi)?( nowe)?( silne| mocne| bezpieczne)? haslo$/.test(t)) return { k: 'pass' };
    if (/^(jaka |jaki |ile )?(mam |jest )?(stan |poziom )?(bateri[aei]|akumulator)( mam| zostalo| jest)?$|^ile (mam |zostalo )?(procent )?baterii$/.test(t)) return { k: 'battery' };
    if (/^(ktora|jaka)( to| jest| masz)? (twoja )?wersja( aplikacji| masz)?$|^(jaka|ktora) masz wersje$|^wersja( aplikacji)?$/.test(t)) return { k: 'version' };
    if (/^(jaki (jest|to) )?numer (alarmowy|na (pogotowie|policje|straz( pozarna)?))$|^numery alarmowe$/.test(t)) return { k: 'sos', w: Object.keys(SOS).find(w => t.includes(w)) ?? 'alarmowy' };
    if (/^(zadaj |daj |opowiedz )?(mi )?(jakas |nastepna )?zagadk[aeię]$/.test(t)) return { k: 'riddle' };
    if (/^(opowiedz |daj )?(mi )?(jakas |nastepna )?ciekawostk[aeię]$|^powiedz cos ciekawego$|^cos ciekawego$/.test(t)) return { k: 'fact' };
    if (/^(powtorz|co powiedziales|jeszcze raz|nie doslyszalem|slucham)$/.test(t)) return { k: 'again' };
    return null;
  },
  async run({ k, a, b, n, list, word, w }, ctx) {
    if (k === 'dice') return { say: `Wypadło ${1 + rnd(6)}.` };
    if (k === 'coin') return { say: pick(['Wypadł orzeł.', 'Wypadła reszka.']) };
    if (k === 'number') { if (a > b) [a, b] = [b, a]; return b - a > 1e9 ? { say: 'To za duży zakres.' } : { say: `Wylosowałem ${a + rnd(b - a + 1)}.` }; }
    if (k === 'choose') return { say: `Wybieram: ${pick(list)}.`, gesture: 'nod' };
    if (k === 'spell') return { say: `${[...word.toUpperCase()].join(', ')}.` };
    if (k === 'letters') { const c = [...word].filter(x => /\p{L}/u.test(x)).length; return { say: `Słowo ${word} ma ${c} ${plural(c, 'literę', 'litery', 'liter')}.` }; }
    if (k === 'count') return { say: `${Array.from({ length: n }, (_, i) => i + 1).join(', ')}.` };
    if (k === 'pass') { const p = password(); return { say: 'Hasło masz na ekranie. Zapisz je w menedżerze haseł, bo ja go nie zapamiętam.', show: p, picks: [{ label: 'Kopiuj hasło', run: () => navigator.clipboard?.writeText(p) }] }; }
    if (k === 'battery') { const s = await globalThis.navigator?.getBattery?.().catch(() => null); return { say: s ? `Bateria: ${Math.round(s.level * 100)} procent${s.charging ? ', ładuje się' : ''}.` : 'To urządzenie nie pokazuje mi stanu baterii.' }; }
    if (k === 'version') return { say: `Mam wersję ${typeof __APP__ === 'undefined' ? 'testową' : __APP__}.` };
    if (k === 'sos') { const [name, number] = SOS[w]; return { say: `${name}: ${number}.${number === '112' ? '' : ' Możesz też zawsze dzwonić pod 112.'}`, picks: [...new Set([number, '112'])].map(x => ({ label: `Zadzwoń pod ${x}`, call: { name: x, number: x } })) }; }
    if (k === 'riddle') { const [q, r] = pick(RIDDLES); return { say: q, picks: [{ label: 'Pokaż odpowiedź', run: () => ctx.reply({ say: r }) }] }; }
    if (k === 'fact') return { say: pick(FACTS) };
    return { say: ctx.last?.() || 'Jeszcze nic nie mówiłem.' };
  },
};
