import { langOf } from '../languages.js';
// Otwiera okno tłumacza z gotowym tekstem. Samo tłumaczenie rusza dopiero po dotknięciu przycisku.
const EMPTY = /^(to|tekst|coś|ten tekst|notatkę|nagranie|to nagranie|wiadomość)$/iu;
export default {
  name: 'tlumacz', direct: true, ui: true,
  description: 'Otwiera okno tłumacza.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  match(text) {
    const t = text.trim();
    if (/^(?:(?:otwórz|włącz|pokaż)\s+)?(?:tłumacza?|translator)[.!]?$/iu.test(t)) return {};
    const a = t.match(/^(?:proszę\s+)?przetłumacz(?:\s+mi)?\s+(?:to\s+|tekst\s+)?na\s+(?:język\s+)?([\p{L}]+)\s*[:,-]?\s*([\s\S]*)$/iu);
    if (a && langOf(a[1])) return { lang: langOf(a[1]), text: a[2].trim() };
    const b = t.match(/^(?:proszę\s+)?przetłumacz(?:\s+mi)?\s+([\s\S]+?)\s+na\s+(?:język\s+)?([\p{L}]+)[.!?]*$/iu);
    if (b && langOf(b[2])) return { lang: langOf(b[2]), text: EMPTY.test(b[1]) ? '' : b[1].replace(/^(?:tekst|zdanie)\s*:?\s+/iu, '').replace(/^[„"]|[”"]$/g, '') };
    const c = t.match(/^jak\s+(?:jest|będzie|brzmi|powiedzieć|(?:się\s+)?mówi(?:\s+się)?)\s+po\s+(\p{L}+)\s+(.+?)[.?!]*$/iu), d = c ? null : t.match(/^jak\s+(?:jest|będzie|brzmi|powiedzieć|(?:się\s+)?mówi(?:\s+się)?)\s+(.+?)\s+po\s+(\p{L}+)[.?!]*$/iu), say = c ? [c[1], c[2]] : d ? [d[2], d[1]] : null, code = say && langOf(say[0].replace(/u$/i, 'i'));
    if (code) return { lang: code, text: say[1].replace(/^[„"]|[”"]$/g, '') };
    return /^przetłumacz(?:\s+mi)?(?:\s+(?:tekst|coś|nagranie|notatkę))?[.!]?$/iu.test(t) ? {} : null;
  },
  async run({ text = '', lang }, ctx) { ctx.openTranslator?.({ text, lang }); return { say: text ? 'Tekst jest gotowy do przetłumaczenia.' : 'Wpisz albo podyktuj tekst do przetłumaczenia.' }; },
};
