import { core } from './util.js';
import { settings, saveSettings } from '../settings.js';
import { THEMES, applyTheme } from '../themes.js';
import { isNative, Assistant } from '../native.js';
import { PROVIDERS, QWEN, aiName, aiOrder, hasAI, modelOf, orderPatch, readyAIs } from '../providers.js';
// Polecenia do samej aplikacji: głos, wygląd, okna, latarka. Zawsze od ręki, bez AI.
const theme = t => /ciemn|nocn/.test(t) ? 'ciemny' : /jasn|dzienn/.test(t) ? 'jasny' : THEMES.find(([, name]) => t.includes(core(name)))?.[1] ?? null;
const RULES = [
  [/^(zaktualizuj( sie| mika| aplikacje)?|(pobierz|zainstaluj|sprawdz) (aktualizacje|nowa wersje)|(czy )?(jest|masz|sa) (jakas |jakies )?(nowa wersja|aktualizacja|aktualizacje))$/, { k: 'update' }],
  [/^(wlacz|uruchom|rozpocznij|aktywuj) (ten |swoj )?(nasluch|nasluchiwanie|sluchanie)( na)?( hej( miko)?| mikrofonu)?( caly czas)?$|^nasluchuj( mnie)?$|^(nasluchuj|sluchaj)( mnie)? (caly czas|ciagle|stale)$|^(reaguj|czekaj) na hej( miko)?$/, { k: 'hey', minutes: -1 }],
  [/^(wylacz|zakoncz|zatrzymaj|przerwij) (ten |swoj )?(nasluch|nasluchiwanie|sluchanie|mikrofon)( na)?( hej( miko)?| mikrofonu)?$|^(przestan|nie) (mnie )?(nasluchiwac|sluchac|nasluchuj|sluchaj|podsluchuj|podsluchiwac)( mnie)?$|^koniec (nasluchu|nasluchiwania)$/, { k: 'hey', minutes: 0 }],
  [/^(mow |badz )?(troche |duzo )?(glosniej|podglosnij|podglos)( sie)?$/, { k: 'volume', step: 1 }],
  [/^(mow |badz )?(troche |duzo )?(ciszej|scisz|przycisz)( sie)?$/, { k: 'volume', step: -1 }],
  [/^mow (troche |duzo )?(wolniej|powoli)$|^(troche )?wolniej$|^zwolnij$/, { k: 'rate', step: -0.15 }],
  [/^mow (troche |duzo )?szybciej$|^(troche )?szybciej$|^przyspiesz$/, { k: 'rate', step: 0.15 }],
  [/^(mow|odpowiadaj|pisz)( do mnie| mi)? (bardzo )?(krotko|krocej|zwiezle|w skrocie)$|^(krotkie odpowiedzi|badz zwiezly|streszczaj sie)$/, { k: 'style', to: 'short' }],
  [/^(mow|odpowiadaj|pisz)( do mnie| mi)? (dokladnie|dokladniej|dluzej|wiecej|szczegolowo|pelniej)$|^(dlugie|dokladne|dluzsze) odpowiedzi$/, { k: 'style', to: 'long' }],
  [/^(mow|odpowiadaj|pisz)( do mnie| mi)? (normalnie|zwyczajnie|jak wczesniej|jak zwykle)$/, { k: 'style', to: '' }],
  [/^(zwracaj sie|mow|pisz) (do mnie |mi )?po imieniu$/, { k: 'byName', on: true }],
  [/^nie (zwracaj sie|mow|pisz) (do mnie |mi )?po imieniu$/, { k: 'byName', on: false }],
  [/^(badz cicho|wycisz sie|cicho|cisza|milcz|zamilknij|nie mow( nic)?|wylacz (glos|dzwiek))$/, { k: 'mute', on: true }],
  [/^(wlacz (glos|dzwiek)|mow (znowu|znow|glosno|na glos)|odezwij sie|przestan milczec)$/, { k: 'mute', on: false }],
  [/^((otworz|wejdz w|idz do) )?ustawienia$/, { k: 'open', what: 'settings' }],
  [/^((otworz|cala|moja) )?(historia|historie)( rozmowy| rozmow)?$|^((wyczysc|skasuj|usun|nowa) (cala )?(rozmowe|rozmowa|historie))$|^(co|o czym) (mowilismy|rozmawialismy)$/, { k: 'open', what: 'history' }],
  [/^(zrob|strzel) (mi )?(zdjecie|fotke)$|^(wlacz|otworz|uruchom) (aparat|kamere)$/, { k: 'open', what: 'camera' }],
  [/^(wlacz|zapal|odpal) (latarke|swiatlo w telefonie)$|^(latarka|poswiec( mi)?)$/, { k: 'torch', on: true }],
  [/^(jak|pomoz) (podlaczyc|wlaczyc|podpiac|dodac|ustawic|mam podlaczyc|mam podpiac|podlacze) (modul |model |klucz )?(ai|gemini|claude|deepseek|deep seek|open ?router|qwen|sztuczna inteligencje)$/, { k: 'ai' }],
  [/^(jakiej|ktorej|jakiego|ktorego|jaka|ktora) (ai|modelu|sztucznej inteligencji|sztuczna inteligencje) (teraz )?(uzywasz|masz|wlaczona)$|^(przelacz|zmien) (ai|sztuczna inteligencje|model ai)$/, { k: 'provider' }],
  [/^(jaka jest |pokaz |zmien |ustaw )?(moja )?(kolejnosc|priorytet|priorytety|hierarchi[ae]) (ai|modeli|modulow|modulow ai|sztucznej inteligencji)$|^w jakiej kolejnosci pytasz( ai)?$/, { k: 'order' }],
  [/^(nagraj|nagrywaj|zacznij nagrywac|rozpocznij nagrywanie|wlacz nagrywanie) (moj )?(ekran|ekranu|pulpit)$/, { k: 'screen', on: true }],
  [/^(zatrzymaj|zakoncz|skoncz|wylacz|przerwij|stop) (nagrywanie|nagrywac)( ekranu| ekran)?$/, { k: 'screen', on: false }],
  [/^(wylacz|zgas) latarke$/, { k: 'torch', on: false }],
];
// Wybór AI głosem. Rozpoznawanie mowy zapisuje te nazwy różnie.
const PICK = /^(?:uzyj|uzywaj|wlacz|wybierz|przelacz(?: sie)?(?: na)?|zmien(?: ai| model)?(?: na)?|przejdz na|rozmawiaj (?:przez|z)) (?:ai |model )?(.+)$/;
const AIS = [['gemini', /^(gemini|google ai)$/], ['claude', /^(claude|claudea|clauda|klod|kloda)$/], ['deepseek', /^(deep ?seek|deep ?seeka|dip ?sik|dip ?sika)$/], ['openrouter', /^open ?router(a)?$/], ['qwen', /^(qwen|qwena|kwen|kwena)$/]];
const ORDER = /^(?:najpierw (?:pytaj |uzywaj |zapytaj |uzyj )?|(?:ustaw )?kolejnosc(?: ai| modeli| modulow(?: ai)?)?:? |pytaj najpierw )(.+)$/;
export default {
  name: 'sterowanie', direct: true, ui: true,
  description: 'Steruje aplikacją.', inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  match(text) {
    const t = core(text), hit = RULES.find(([re]) => re.test(t)); if (hit) return hit[1];
    const ear = t.match(/^(?:(?:wlacz|uruchom) (?:nasluch|nasluchiwanie|sluchanie)|nasluchuj|sluchaj)(?: mnie)? (?:przez |na )(?:(\d{1,3}) )?(minut\w*|godzin\w*|kwadrans|pol godziny)$/); if (ear) { const m = ear[2] === 'kwadrans' ? 15 : ear[2].startsWith('pol') ? 30 : Number(ear[1] ?? 1) * (ear[2].startsWith('godz') ? 60 : 1); if (m > 0 && m <= 1440) return { k: 'hey', minutes: m }; }
    const ai = PICK.exec(t)?.[1], who = ai && AIS.find(([, re]) => re.test(ai)); if (who) return { k: 'provider', name: who[0] };
    const names = ORDER.exec(t)?.[1].split(/,\s*|\s+(?:a )?(?:potem|pozniej|nastepnie|i|dalej|a na koncu|na koncu)\s+/).map(x => x.replace(/^(?:pytaj |uzywaj |uzyj )/, '').trim()).filter(Boolean).map(x => AIS.find(([, re]) => re.test(x))?.[0]); if (names?.length && names.every(Boolean)) return { k: 'order', names };
    if (!/^(?:(?:zmien|wlacz|ustaw|daj|przelacz)(?: na)? )?(?:(?:tryb|motyw|kolor|kolory|wyglad)\b.*|(?:ciemny|jasny|nocny) (?:tryb|motyw|wyglad))$/.test(t)) return null;
    const name = theme(t); return name ? { k: 'theme', name } : /^(zmien|ustaw|inny)|^(motyw|kolory|kolor)$/.test(t) ? { k: 'themes' } : null;
  },
  async run({ k, step, on, what, name, to, names, minutes }, ctx) {
    if (k === 'update') { setTimeout(() => ctx.update?.(), 600); return { say: 'Sprawdzam, czy jest nowa wersja.' }; }
    if (k === 'hey') {
      const r = ctx.hey?.(minutes); if (!r) return { say: minutes ? 'Na „Hej Miko” reaguję tylko w aplikacji na komputerze. Tutaj dotknij mikrofonu.' : 'Tutaj nie nasłuchuję. Mikrofon działa tylko po dotknięciu.' };
      if (r === 'none') return { say: minutes ? 'Najpierw pobierz rozumienie mowy. Otwieram ustawienia.' : 'Nasłuch jest wyłączony.' };
      return { say: !minutes ? 'Nasłuch wyłączony. Mikrofon włączę dopiero, gdy go dotkniesz.' : minutes < 0 ? 'Słucham. Zawołaj „Hej Miko”.' : `Słucham przez ${minutes === 60 ? 'godzinę' : minutes % 60 ? `${minutes} min` : `${minutes / 60} godz.`}. Zawołaj „Hej Miko”, a potem sam wyłączę mikrofon.`, gesture: 'nod' };
    }
    if (k === 'style') { const was = settings.style; saveSettings({ style: to }); return { say: { short: 'Dobrze, będę mówił krótko.', long: 'Dobrze, będę odpowiadał dokładniej.', '': 'Dobrze, wracam do zwykłych odpowiedzi.' }[to], gesture: 'nod', undo: () => { saveSettings({ style: was }); return 'Cofnięte.'; } }; }
    if (k === 'byName') { saveSettings({ byName: on }); return { say: !on ? 'Dobrze, nie będę zwracał się po imieniu.' : settings.userName ? `Dobrze, ${settings.userName}.` : 'Chętnie, tylko nie wiem jeszcze, jak masz na imię. Powiedz „Mam na imię”, a potem swoje imię.', gesture: 'nod' }; }
    if (k === 'rate') {
      const v = Math.min(1.6, Math.max(0.6, Math.round((Number(settings.rate) + step) * 100) / 100)), same = v === Number(settings.rate); saveSettings({ rate: v });
      return { say: same ? step > 0 ? 'Szybciej już nie umiem.' : 'Wolniej już nie umiem.' : step > 0 ? 'Dobrze, mówię szybciej.' : 'Dobrze, mówię wolniej.' };
    }
    if (k === 'volume') {
      if (!isNative) return { say: 'Głośność zmienisz przyciskami urządzenia. Mogę się za to wyciszyć: powiedz „wycisz się”.' };
      await Assistant.volume({ step }); return { say: step > 0 ? 'Teraz głośniej.' : 'Teraz ciszej.' };
    }
    if (k === 'order') {
      if (!ctx.aiGuide) return { say: 'Tutaj rozmawiasz ze mną przez swoje konto Claude. Kolejność AI ustawisz w aplikacji Miko.' };
      const now = aiOrder(), tell = l => l.map(p => aiName(p)).join(', potem '); if (!now.length) return { say: 'Nie mam jeszcze podłączonej AI. Powiedz „Jak podłączyć AI”.' };
      if (!names) return { say: now.length < 2 ? `Masz podłączoną tylko jedną AI: ${aiName(now[0])}. Gdy dodasz drugą, zapytam ją, kiedy pierwsza będzie zajęta.` : `Pytam w tej kolejności: ${tell(now)}. Zmienisz to w „Agenci AI”.`, picks: now.length > 1 && ctx.openAgents ? [{ label: 'Zmień kolejność', run: () => ctx.openAgents() }] : [] };
      const want = [...new Set(names.map(n => n === 'qwen' ? 'openrouter' : n))], none = want.filter(p => !hasAI(p)); if (none.length) return { say: `Nie mam jeszcze klucza do: ${none.map(p => PROVIDERS[p].name).join(', ')}. Wklej go w ustawieniach.`, picks: [{ label: 'Jak to podłączyć?', run: () => ctx.aiGuide(none[0]) }] };
      const list = [...want, ...now.filter(p => !want.includes(p))], was = { provider: settings.provider, aiOrder: settings.aiOrder, aiEnabled: settings.aiEnabled }; saveSettings(orderPatch(list)); ctx.aiChanged?.();
      return { say: list.length > 1 ? `Dobrze. Najpierw pytam ${tell(list)}.` : `Dobrze, pytam ${aiName(list[0])}.`, gesture: 'nod', undo: () => { saveSettings(was); ctx.aiChanged?.(); return 'Cofnięte.'; } };
    }
    if (k === 'provider') {
      if (!ctx.aiGuide) return { say: 'Tutaj rozmawiasz ze mną przez swoje konto Claude. Wybór AI jest w aplikacji Miko.' };
      const pick = p => { saveSettings({ provider: p, aiEnabled: true }); ctx.aiChanged?.(); return { say: `Dobrze, od teraz odpowiada ${aiName(p)}.` }; }, ready = readyAIs();
      const p = name === 'qwen' ? 'openrouter' : name;
      if (p && !hasAI(p)) return { say: `Nie mam jeszcze klucza do ${PROVIDERS[p].name}. Wklej go w ustawieniach.`, picks: [{ label: 'Jak to podłączyć?', run: () => ctx.aiGuide(p) }] };
      if (name === 'qwen' && !/^qwen\//.test(modelOf('openrouter'))) {
        const qwen = () => { saveSettings({ openrouterModel: QWEN, openrouterFree: false }); return pick('openrouter'); };
        return settings.openrouterFree ? { say: 'Qwen jest płatny, a masz włączone „Tylko darmowe modele”. Płacisz z doładowania w OpenRouter.', picks: [{ label: 'Zezwól na płatne i użyj Qwen', run: () => ctx.reply(qwen()) }, { label: 'Użyj darmowego modelu', run: () => ctx.reply(pick('openrouter')) }] } : qwen();
      }
      if (p) return pick(p);
      if (!ready.length) return { say: 'Nie mam jeszcze podłączonej AI. Powiedz „Jak podłączyć AI”.' };
      return { say: hasAI(settings.provider) ? `Teraz używam ${aiName()}.` : 'Wybrana AI nie ma jeszcze klucza.', picks: ready.filter(x => x !== settings.provider).map(x => ({ label: `Przełącz na ${aiName(x)}`, run: () => ctx.reply(pick(x)) })) };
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
