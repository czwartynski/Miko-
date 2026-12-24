import { core } from './util.js';
import { settings, saveSettings } from '../settings.js';
import { THEMES, applyTheme } from '../themes.js';
import { isNative, Assistant } from '../native.js';
// Polecenia do samej aplikacji: głos, wygląd, okna, latarka. Zawsze od ręki, bez AI.
const theme = t => /ciemn|nocn/.test(t) ? 'ciemny' : /jasn|dzienn/.test(t) ? 'jasny' : THEMES.find(([, name]) => t.includes(core(name)))?.[1] ?? null;
const RULES = [
  [/^(mow |badz )?(troche |duzo )?(glosniej|podglosnij|podglos)( sie)?$/, { k: 'volume', step: 1 }],
  [/^(mow |badz )?(troche |duzo )?(ciszej|scisz|przycisz)( sie)?$/, { k: 'volume', step: -1 }],
  [/^mow (troche |duzo )?(wolniej|powoli)$|^(troche )?wolniej$|^zwolnij$/, { k: 'rate', step: -0.15 }],
  [/^mow (troche |duzo )?szybciej$|^(troche )?szybciej$|^przyspiesz$/, { k: 'rate', step: 0.15 }],
  [/^(badz cicho|wycisz sie|cicho|cisza|milcz|zamilknij|nie mow( nic)?|wylacz (glos|dzwiek))$/, { k: 'mute', on: true }],
  [/^(wlacz (glos|dzwiek)|mow (znowu|znow|glosno|na glos)|odezwij sie|przestan milczec)$/, { k: 'mute', on: false }],
  [/^((otworz|wejdz w|idz do) )?ustawienia$/, { k: 'open', what: 'settings' }],
  [/^((otworz|cala|moja) )?(historia|historie)( rozmowy| rozmow)?$|^((wyczysc|skasuj|usun|nowa) (cala )?(rozmowe|rozmowa|historie))$|^(co|o czym) (mowilismy|rozmawialismy)$/, { k: 'open', what: 'history' }],
  [/^(zrob|strzel) (mi )?(zdjecie|fotke)$|^(wlacz|otworz|uruchom) (aparat|kamere)$/, { k: 'open', what: 'camera' }],
  [/^(wlacz|zapal|odpal) (latarke|swiatlo w telefonie)$|^(latarka|poswiec( mi)?)$/, { k: 'torch', on: true }],
  [/^(jak|pomoz) (podlaczyc|wlaczyc|podpiac|dodac|ustawic|mam podlaczyc|mam podpiac|podlacze) (modul |model |klucz )?(ai|gemini|claude|sztuczna inteligencje)$/, { k: 'ai' }],
  [/^(uzyj|uzywaj|wlacz|wybierz|przelacz( sie)?( na)?|zmien( ai| model)?( na)?|przejdz na|rozmawiaj (przez|z)) (ai |model )?(gemini|google ai)$/, { k: 'provider', name: 'gemini' }],
  [/^(uzyj|uzywaj|wlacz|wybierz|przelacz( sie)?( na)?|zmien( ai| model)?( na)?|przejdz na|rozmawiaj (przez|z)) (ai |model )?(claude|claudea|clauda|klod|kloda)$/, { k: 'provider', name: 'claude' }],
  [/^(jakiej|ktorej|jakiego|ktorego|jaka|ktora) (ai|modelu|sztucznej inteligencji|sztuczna inteligencje) (teraz )?(uzywasz|masz|wlaczona)$|^(przelacz|zmien) (ai|sztuczna inteligencje|model ai)$/, { k: 'provider' }],
  [/^(nagraj|nagrywaj|zacznij nagrywac|rozpocznij nagrywanie|wlacz nagrywanie) (moj )?(ekran|ekranu|pulpit)$/, { k: 'screen', on: true }],
  [/^(zatrzymaj|zakoncz|skoncz|wylacz|przerwij|stop) (nagrywanie|nagrywac)( ekranu| ekran)?$/, { k: 'screen', on: false }],
  [/^(wylacz|zgas) latarke$/, { k: 'torch', on: false }],
];
export default {
  name: 'sterowanie', direct: true, ui: true,
  description: 'Steruje aplikacją.', inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  match(text) {
    const t = core(text), hit = RULES.find(([re]) => re.test(t)); if (hit) return hit[1];
    if (!/^(?:(?:zmien|wlacz|ustaw|daj|przelacz)(?: na)? )?(?:(?:tryb|motyw|kolor|kolory|wyglad)\b.*|(?:ciemny|jasny|nocny) (?:tryb|motyw|wyglad))$/.test(t)) return null;
    const name = theme(t); return name ? { k: 'theme', name } : /^(zmien|ustaw|inny)|^(motyw|kolory|kolor)$/.test(t) ? { k: 'themes' } : null;
  },
  async run({ k, step, on, what, name }, ctx) {
    if (k === 'rate') {
      const v = Math.min(1.6, Math.max(0.6, Math.round((Number(settings.rate) + step) * 100) / 100)), same = v === Number(settings.rate); saveSettings({ rate: v });
      return { say: same ? step > 0 ? 'Szybciej już nie umiem.' : 'Wolniej już nie umiem.' : step > 0 ? 'Dobrze, mówię szybciej.' : 'Dobrze, mówię wolniej.' };
    }
    if (k === 'volume') {
      if (!isNative) return { say: 'Głośność zmienisz przyciskami urządzenia. Mogę się za to wyciszyć: powiedz „wycisz się”.' };
      await Assistant.volume({ step }); return { say: step > 0 ? 'Teraz głośniej.' : 'Teraz ciszej.' };
    }
    if (k === 'provider') {
      if (!ctx.aiGuide) return { say: 'Tutaj rozmawiasz ze mną przez swoje konto Claude. Wybór AI jest w aplikacji Miko.' };
      const N = { claude: 'Claude', gemini: 'Gemini' }, has = { claude: settings.apiKey, gemini: settings.geminiKey }, other = settings.provider === 'claude' ? 'gemini' : 'claude', pick = p => { saveSettings({ provider: p, aiEnabled: true }); ctx.aiChanged?.(); return { say: `Dobrze, od teraz odpowiada ${N[p]}.` }; };
      if (name) return has[name] ? pick(name) : { say: `Nie mam jeszcze klucza do ${N[name]}. Wklej go w ustawieniach.`, picks: [{ label: 'Jak to podłączyć?', run: () => ctx.aiGuide(name === 'gemini') }] };
      if (!has[settings.provider] && !has[other]) return { say: 'Nie mam jeszcze podłączonej AI. Powiedz „Jak podłączyć AI”.' };
      return { say: `Teraz używam ${N[settings.provider]}.`, picks: has[other] ? [{ label: `Przełącz na ${N[other]}`, run: () => ctx.reply(pick(other)) }] : [] };
    }
    if (k === 'mute') { ctx.mute?.(on); return { say: on ? 'Milczę. Powiedz „włącz głos”, gdy mam wrócić.' : 'Już mówię na głos.' }; }
    if (k === 'torch') {
      if (!isNative) return { say: 'Latarkę włączę tylko w aplikacji na telefonie z Androidem.' };
      await Assistant.torch({ on }); return { say: on ? 'Świecę.' : 'Latarka zgaszona.' };
    }
    if (k === 'ai') { ctx.openPart?.('ai'); return { say: 'W ustawieniach masz krótką instrukcję krok po kroku.' }; }
    if (k === 'screen') return ctx.screen?.(on) ? { say: on ? 'Wybierz, co nagrać.' : 'Kończę nagranie.' } : { say: on ? 'Ekran nagram w aplikacji Miko na Windowsie i Macu. W telefonie użyj nagrywania z paska szybkich ustawień.' : 'Teraz nie nagrywam ekranu.' };
    if (k === 'open') { ctx.openPart?.(what); return { say: { settings: 'Oto ustawienia.', history: 'Oto nasza rozmowa.', camera: 'Włączam aparat.' }[what] }; }
    const set = id => { saveSettings({ theme: id }); applyTheme(); };
    if (k === 'themes') return { say: 'Wybierz kolory.', picks: THEMES.map(([id, label]) => ({ label, run: () => { set(id); ctx.reply?.({ say: `Gotowe, teraz jestem: ${label}.` }); } })) };
    const t = THEMES.find(x => core(x[1]) === core(name)) ?? THEMES.find(x => core(x[1]).startsWith(core(name).slice(0, 4))); if (!t) return { say: 'Nie mam takiego wyglądu.' };
    set(t[0]); return { say: `Gotowe, teraz jestem: ${t[1]}.`, gesture: 'nod' };
  },
};
