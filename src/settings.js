const KEY = 'android-agent';
const defaults = {
  agentName: 'Miko', userName: '', city: '', voice: '', rate: 1.05, handsFree: true, aiEnabled: true,
  provider: 'claude', apiKey: '', geminiKey: '', geminiModel: 'gemini-3.8-flash', model: 'claude-opus-5-6', agent: '', offerFrom: '', topics: [], topicsDaily: false, alertsDaily: false, theme: '', vtKey: '', trTo: 'en-GB', googleSyncId: '', googleSyncSecret: '', googleClientId: '',
};
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let watcher = null;
export const store = {
  watch(f) { watcher = f; }, // jeden słuchacz: synchronizacja
  get: (k, d = null) => read(`${KEY}:${k}`) ?? d,
  set(k, v) { try { localStorage.setItem(`${KEY}:${k}`, JSON.stringify(v)); } catch { return false; /* tryb prywatny albo brak miejsca */ } watcher?.(k); return true; },
  remove(k) { try { localStorage.removeItem(`${KEY}:${k}`); } catch { /* jw. */ } watcher?.(k); },
};
export const settings = { ...defaults, ...store.get('settings', {}) };
export function saveSettings(patch) { Object.assign(settings, patch); store.set('settings', settings); }
