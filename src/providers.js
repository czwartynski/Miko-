// Dostawcy AI do wyboru. Jedno miejsce z nazwami, kluczami i adresami.
import { settings } from './settings.js';

export const FREE = 'openrouter/free'; // OpenRouter sam dobiera darmowy model
export const QWEN = 'qwen/qwen4-35b-a3b'; // tani, ogląda też zdjęcia
export const PROVIDERS = {
  claude: { name: 'Claude', key: 'apiKey' },
  gemini: { name: 'Gemini', key: 'geminiKey' },
  deepseek: { name: 'DeepSeek', key: 'deepseekKey', model: 'deepseekModel', base: 'https://api.deepseek.com' },
  openrouter: { name: 'OpenRouter', key: 'openrouterKey', model: 'openrouterModel', base: 'https://openrouter.ai/api/v1' },
};
export const isFree = id => id === FREE || /:free$/.test(id);
// Przy „Tylko darmowe modele” płatny nigdy nie dostanie pytania, nawet gdy był wybrany wcześniej.
export const modelOf = p => p === 'openrouter' && settings.openrouterFree && !isFree(settings.openrouterModel) ? FREE : settings[PROVIDERS[p].model];
export const hasAI = p => Boolean(settings[PROVIDERS[p]?.key]);
export const readyAIs = () => Object.keys(PROVIDERS).filter(hasAI);
// Kolejność pytania: wybrana AI, potem reszta podłączonych tak, jak ustawił je użytkownik.
export const aiOrder = () => [...new Set([settings.provider, ...(settings.aiOrder ?? []), ...readyAIs()])].filter(p => PROVIDERS[p] && hasAI(p));
export const orderPatch = list => ({ provider: list[0], aiOrder: list, aiEnabled: true });
export function aiName(p = settings.provider) {
  if (p === 'openrouter' && /^qwen\//.test(modelOf(p))) return 'Qwen';
  return PROVIDERS[p]?.name ?? 'AI';
}
