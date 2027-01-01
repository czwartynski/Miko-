// Nagranie -> tekst przez Gemini. Długie nagrania idą w częściach. Wspólne dla tłumacza i notatnika.
import { settings } from './settings.js';
import { desktop } from './native.js';
import { earReady, hearLocal } from './ear.js';
import { samples, toWavs } from './recorder.js';
import { transcribe } from './gemini.js';
export const RAW = /^(?:Nagranie|Film), \d+:\d\d$/; // notatka z nagraniem, którego nikt jeszcze nie zamienił na tekst
export async function hearBlob(blob, { signal, info = () => {} } = {}) {
  if (earReady()) {
    info('Zamieniam nagranie na tekst.'); let pcm; try { pcm = await samples(blob); } catch (e) { console.warn(e); throw new Error('Nie umiem odczytać tego nagrania.'); }
    const said = await hearLocal(pcm); if (signal?.aborted) throw new DOMException('przerwane', 'AbortError'); if (!said) throw new Error('W tym nagraniu nie słyszę mowy.'); return said;
  }
  if (!settings.geminiKey) throw new Error(desktop?.ear ? 'Żeby zamieniać nagrania na tekst, pobierz w ustawieniach rozumienie mowy.' : 'Do nagrań potrzebuję klucza Gemini. Wpiszesz go w ustawieniach.');
  info('Zamieniam nagranie na tekst.'); let parts;
  try { parts = await toWavs(blob); } catch (e) { console.warn(e); throw new Error('Nie umiem odczytać tego nagrania.'); }
  const out = [];
  for (const [i, wav] of parts.entries()) {
    if (parts.length > 1) info(`Zamieniam nagranie na tekst, część ${i + 1} z ${parts.length}.`);
    out.push(await transcribe({ key: settings.geminiKey, model: settings.geminiModel, wav, signal, anyLanguage: true }));
  }
  const text = out.filter(Boolean).join('\n\n').trim(); if (!text) throw new Error('W tym nagraniu nie słyszę mowy.');
  return text;
}
