const KEY = 'android-agent';
const defaults = {
  agentName: 'Miko', userName: '', city: '', voice: '', rate: 1.05, handsFree: true, aiEnabled: true,
  provider: 'claude', aiOrder: [], aiNext: true, heyTill: 0, heyMinutes: 0, apiKey: '', geminiKey: '', geminiModel: 'gemini-3.8-flash', deepseekKey: '', deepseekModel: 'deepseek-flash', openrouterKey: '', openrouterModel: 'openrouter/free', openrouterFree: true, model: 'claude-opus-5-6', agent: '', offerFrom: '', topics: [], topicsDaily: false, alertsDaily: false, theme: '', vtKey: '', trTo: 'en-GB', updates: true, morning: '', weekly: '', weeklyDay: 0, style: '', byName: false, favs: [], sosName: '', sosPhone: '', sosMore: [], hey: false, googleSyncId: '', googleSyncSecret: '', googleClientId: '',
};
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const watchers = [], tell = k => watchers.forEach(f => f(k));
export const store = {
  watch(f) { watchers.push(f); }, // synchronizacja i widżet
  get: (k, d = null) => read(`${KEY}:${k}`) ?? d,
  set(k, v) { try { localStorage.setItem(`${KEY}:${k}`, JSON.stringify(v)); } catch { return false; /* tryb prywatny albo brak miejsca */ } tell(k); return true; },
  remove(k) { try { localStorage.removeItem(`${KEY}:${k}`); } catch { /* jw. */ } tell(k); },
};
export const settings = { ...defaults, ...store.get('settings', {}) };
export function saveSettings(patch) { Object.assign(settings, patch); store.set('settings', settings); }
