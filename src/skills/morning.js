// „Poranny skrót o 7:30”, „Wyłącz poranny skrót”.
import { norm } from './util.js';
import { parseTime } from './alarm.js';
import { settings } from '../settings.js';
import { setMorning } from '../morning.js';
import { isNative } from '../native.js';
export default {
  name: 'poranny_skrot', local: true, direct: true,
  description: 'Ustawia codzienny poranny skrót (pogoda, plany, zadania) na godzinę time w formacie GG:MM. Puste time wyłącza go.',
  inputSchema: { type: 'object', properties: { time: { type: 'string' } }, required: ['time'], additionalProperties: false },
  match(text) {
    const t = norm(text); if (!/(poranny skrot|skrot dnia|poranny raport|plan dnia|co mnie czeka)/.test(t)) return null;
    if (/^(wylacz|usun|anuluj|skasuj|nie chce)\b/.test(t)) return { time: '' };
    if (!/\bo \d|codziennie|rano o|kazdego dnia/.test(t)) return null; const p = parseTime(t.replace(/^.*?(?= o )/, '')); return p ? { time: `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}` } : null;
  },
  async run({ time }) {
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Nie rozumiem tej godziny.');
    const was = settings.morning; await setMorning(time); if (!time) return { say: was ? 'Wyłączyłem poranny skrót.' : 'Poranny skrót był już wyłączony.' };
    return { say: `Codziennie o ${time.replace(/^0/, '')} ${isNative ? 'wyślę powiadomienie. Dotknij go, a opowiem Ci o pogodzie, planach i zadaniach' : 'opowiem Ci o pogodzie, planach i zadaniach, jeśli będę włączony'}.` };
  },
};
