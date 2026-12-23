import { norm } from './util.js';
const side = (t, l, r, def = r) => /\blew/.test(t) ? l : /\bpraw/.test(t) ? r : def;
// [wzorzec, ruch albo funkcja, opis dla AI]
const RULES = [
  [/pomachaj|machnij|\bmachaj/, t => /obiema|dwiema|rekami/.test(t) ? 'waveBoth' : side(t, 'waveLeft', 'wave')],
  [/rece do gory|rece w gore|(podnies|unies)\w* (obie |obydwie |swoje )?rece/, 'armsUp'],
  [/(podnies|unies)\w* .*\b(reke|dlon|ramie)\b/, t => side(t, 'leftArmUp', 'rightArmUp')],
  [/(podnies|unies)\w* .*\b(noge|nozke|kolano)\b/, t => side(t, 'leftLegUp', 'rightLegUp')],
  [/rozloz\w* (rece|ramiona)|rece na boki/, 'armsSide'],
  [/klasnij|klaszcz|zaklaszcz|bij brawo/, 'clap'], [/kciuk/, 'thumbsUp'], [/miesnie|bicep/, 'flex'], [/przytul/, 'hug'],
  [/kiwnij|pokiwaj|przytaknij/, 'nod'], [/pokrec glowa|potrzasnij glowa/, 'shake'], [/usmiechnij/, 'happy'],
  [/\buklon|poklon/, 'bow'], [/podskocz|\bskacz|skocz(?! do| po)|podskakuj/, 'jump'], [/przysiad|kucnij/, 'squat'],
  [/pomaszeruj|maszeruj|pobiegaj|przebieraj nogami/, 'march'], [/kopnij/, 'kick'], [/obroc sie|okrec sie|zakrec sie|piruet/, 'spin'], [/zatancz|\btancz|potancz/, 'dance'],
];
const ROUTINE = ['armsUp', 'armsSide', 'squat', 'march'];
const NAMES = ['wave', 'waveLeft', 'waveBoth', 'armsUp', 'leftArmUp', 'rightArmUp', 'armsSide', 'clap', 'thumbsUp', 'flex', 'hug', 'nod', 'shake', 'happy', 'bow', 'jump', 'squat', 'march', 'kick', 'leftLegUp', 'rightLegUp', 'spin', 'dance'];
const pick = a => a[Math.floor(Math.random() * a.length)];
export default {
  name: 'ruch',
  description: 'Porusza Twoim ciałem na ekranie: machanie, ręce, nogi, taniec, ukłon, podskok i inne, po kolei. Użyj, gdy użytkownik o to prosi albo gdy gest pasuje do chwili.',
  inputSchema: { type: 'object', properties: { moves: { type: 'array', items: { type: 'string', enum: NAMES }, description: 'najwyżej 5 ruchów w kolejności' } }, required: ['moves'], additionalProperties: false },
  match(text) {
    const t = norm(text).replace(/^(miko |prosze |hej |a teraz |teraz )+/, '');
    if (t.split(' ').length > 12 || /^(jak|dlaczego|kiedy|gdzie|co|kto|ile|naucz|napisz|opowiedz|przypomnij|ustaw|dodaj|dopisz|zapisz|zanotuj|wlacz)\b/.test(t)) return null;
    if (/^(przestan|stop|wystarczy|stoj|nie ruszaj sie)\b/.test(t)) return { moves: [], view: 'stop' };
    if (/pokaz (mi )?(sie caly|cala sylwetke|nogi|swoje nogi)|odejdz (kawalek|dalej)|cofnij sie/.test(t)) return { moves: [], view: 'full' };
    if (/podejdz|zbliz sie/.test(t)) return { moves: [], view: 'near' };
    if (/konczyn|rozruszaj sie|pogimnastykuj|pocwicz|porusz(aj)? sie/.test(t)) return { moves: ROUTINE };
    const found = RULES.map(([re, m]) => { const hit = t.match(re); return hit && [hit.index, typeof m === 'function' ? m(t) : m]; }).filter(Boolean).sort((a, b) => a[0] - b[0]);
    return found.length ? { moves: found.map(f => f[1]) } : null;
  },
  run({ moves = [], view }, ctx) {
    const list = moves.filter(m => NAMES.includes(m)).slice(0, 5);
    ctx.move?.(list, view);
    if (view) return { say: { stop: 'Dobrze, stoję spokojnie.', full: 'Oto ja, w całej okazałości.', near: 'Już jestem bliżej.' }[view] };
    if (!list.length) return { say: 'Tego ruchu jeszcze nie umiem.' };
    return { say: list.length > 1 ? 'Rozruszajmy się!' : ({ dance: 'Muzyka gra mi w głowie!', bow: 'Do usług!', hug: 'Chodź tu, przytulam!', wave: 'Cześć, cześć!', flex: 'Czysta stal!', spin: 'I hop, dookoła!' })[list[0]] ?? pick(['Proszę bardzo!', 'Już się robi!', 'Patrz na to!']), data: { wykonane: list } };
  },
};
