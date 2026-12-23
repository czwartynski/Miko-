// Wersja uruchomiona jako artefakt na claude.ai: mózg, głos i kalendarz daje platforma.
import { calendarRange } from './skills/calendar.js';
export const isClaudeHost = typeof globalThis.claude?.use === 'function';
let mcp = null;
export async function connectHost({ sample, dictation, tts }) {
  const use = (n, f) => globalThis.claude.use(n).then(v => v && f(v)).catch(() => {});
  use('sample', sample); use('dictation', dictation); use('tts', tts); use('mcp', v => { mcp = v; });
}
const SERVER = 'Google Calendar', TOOL = 'list_events';
// Nazwy pól odczytujemy ze schematu narzędzia, zamiast je zakładać.
export function calendarArgs(schema, from, to) {
  const args = {};
  for (const [k, v] of Object.entries(schema?.properties ?? {})) {
    if (/^(time_?min|start(_?(time|date|date_?time))?|from)$/i.test(k)) args[k] = from.toISOString();
    else if (/^(time_?max|end(_?(time|date|date_?time))?|to)$/i.test(k)) args[k] = to.toISOString();
    else if (/^time_?zone$/i.test(k)) args[k] = Intl.DateTimeFormat().resolvedOptions().timeZone;
    else if (/^calendar_?id$/i.test(k) && schema.required?.includes(k)) args[k] = v.default ?? 'primary';
  }
  return args;
}
export async function hostCalendar(input) {
  if (!mcp) throw new Error('Połącz Kalendarz Google w ustawieniach konektorów na claude.ai i otwórz mnie ponownie.');
  const { from, to } = calendarRange(input);
  try {
    const tool = await mcp.describeTool(SERVER, TOOL);
    const r = await mcp.callTool(SERVER, TOOL, calendarArgs(tool.inputSchema, from, to));
    const text = (r.content ?? []).map(b => b.text ?? '').join('\n') || JSON.stringify(r.payload);
    return `Zakres: ${from.toLocaleString('pl')} do ${to.toLocaleString('pl')}\n${text.slice(0, 20000)}`;
  } catch (e) {
    if (e?.code === 'server_not_connected') throw new Error('Kalendarz Google nie jest połączony. Dodaj konektor Google Calendar w ustawieniach claude.ai.');
    if (e?.code) throw new Error('Nie udało się odczytać kalendarza. Sprawdź, czy konektor ma Twoją zgodę.');
    throw e;
  }
}
