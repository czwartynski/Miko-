// Dziennik błędów: ostatnie 100 wpisów, tylko w tym urządzeniu. Bez kluczy, parametrów adresów i dłuższych cytatów.
import { store } from './settings.js';
const KEEP = 100;
export const redact = s => String(s)
  .replace(/(?<!\w)(?<!:)(sk-ant-|AIza|GOCSPX-|1\/\/|ya29\.|Bearer\s+)[\w.~+/-]+/g, '[klucz]')
  .replace(/\b[0-9a-f]{64}\b/gi, '[klucz]')
  .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"')]*/g, '$1?…')
  .replace(/([a-z]+:\/\/)[^/\s:@]+:[^/\s@]+@/gi, '$1')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]')
  .replace(/(["'„`])([^"'”`\n]{25,})(["'”`])/g, '$1…$3')
  .slice(0, 400);
export function describe(x) {
  if (!(x instanceof Error) && !(x && typeof x === 'object' && 'message' in x)) return typeof x === 'string' ? redact(x) : typeof x === 'object' ? '[obiekt]' : String(x);
  const where = String(x.stack ?? '').split('\n').filter(l => /:\d+:\d+/.test(l)).slice(0, 3).map(l => l.trim().replace(/(?:https?|app):\/\/[^/]+\//g, '')).join(' < ');
  return [x.name ?? 'Błąd', x.status && `(${x.status})`, x.code && `[${x.code}]`, redact(x.message)].filter(Boolean).join(' ') + (where ? `\n  ${redact(where)}` : '');
}
export const entries = () => store.get('log', []);
export const clearLog = () => store.remove('log');
export function log(kind, ...args) {
  const text = args.map(describe).join(' '), list = entries(), last = list.at(-1);
  if (last?.text === text && last.kind === kind) { last.n = (last.n ?? 1) + 1; last.at = Date.now(); } else list.push({ at: Date.now(), kind, text });
  store.set('log', list.slice(-KEEP));
}
export function report(about) {
  const rows = entries().map(e => `${new Date(e.at).toISOString().slice(0, 19).replace('T', ' ')} UTC  ${e.kind}${e.n ? ` x${e.n}` : ''}\n${e.text}`);
  return `${about}\n\n${rows.length ? rows.reverse().join('\n\n') : 'Brak błędów.'}`;
}
export function watchErrors() {
  let inside = false; // błąd samego dziennika nie może go zapętlić
  const safe = (...a) => { if (inside) return; inside = true; try { log(...a); } catch { /* bez dziennika aplikacja działa dalej */ } inside = false; };
  for (const [name, kind] of [['error', 'błąd'], ['warn', 'ostrzeżenie']]) { const old = console[name].bind(console); console[name] = (...a) => { old(...a); safe(kind, ...a); }; }
  addEventListener('error', e => { if (e.message) safe('awaria', e.error ?? e.message); });
  addEventListener('unhandledrejection', e => { if (e.reason?.name !== 'AbortError') safe('awaria', e.reason); });
}
