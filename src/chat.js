// Dostawcy ze wspólnym formatem „chat completions”: DeepSeek i OpenRouter (Qwen, Mistral i inne).
import { WAITS, pause } from './gemini.js';
import { PROVIDERS, isFree } from './providers.js';

const busy = e => [500, 502, 503, 504].includes(e?.status);
const headers = key => ({ 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) });
const fail = (e, status) => Object.assign(new Error(e?.message ?? `HTTP ${status}`), { status: Number(e?.code) || status });
async function call(p, key, path, init) {
  const r = await fetch(PROVIDERS[p].base + path, { ...init, headers: headers(key) });
  if (!r.ok) throw fail({ message: (await r.json().catch(() => null))?.error?.message }, r.status);
  return r;
}
// Modele do wyboru z OpenRoutera, tylko te, które piszą tekst i umieją używać funkcji Mika.
export async function chatModels() {
  const list = (await (await call('openrouter', '', '/models')).json()).data ?? [];
  return list.filter(m => m.supported_parameters?.includes('tools') && m.architecture?.output_modalities?.every(x => x === 'text') && !/^~|:(batch|tee)$/.test(m.id))
    .map(m => ({ id: m.id, name: m.name ?? m.id, free: isFree(m.id), vendor: m.id.split('/')[0] }));
}
// Od pierwszego znaku odpowiedzi nie ponawiam, żeby nic nie padło dwa razy.
async function* stream(p, key, body, signal, onWait) {
  let r, last; for (const wait of [0, ...WAITS]) { if (wait) { onWait?.('busy'); await pause(wait, signal); } try { r = await call(p, key, '/chat/completions', { method: 'POST', signal, body: JSON.stringify({ ...body, stream: true }) }); break; } catch (e) { if (!busy(e)) throw e; last = e; } }
  if (!r) throw last; onWait?.('got');
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '';
  for (;;) {
    const { value, done } = await reader.read(); buf += value ?? '';
    const lines = buf.split(/\r?\n/); buf = done ? '' : lines.pop();
    for (const l of lines) if (l.startsWith('data:') && !/^data:\s*(\[DONE\])?\s*$/.test(l)) { const c = JSON.parse(l.slice(5)), e = c.error ?? c.choices?.[0]?.error; if (e) throw fail(e, 500); yield c; }
    if (done) return;
  }
}
const func = s => ({ type: 'function', function: { name: s.name, description: s.description, parameters: s.inputSchema } });
function options(p, model, effort) {
  // DeepSeek z włączonym myśleniem wymaga odsyłania całego toku myśli z poprzednich pytań, a do rozmowy głosowej i tak jest za wolny.
  if (p === 'deepseek') return { thinking: { type: 'disabled' } };
  return p === 'openrouter' ? { reasoning: { effort: effort === 'high' ? 'high' : 'low' } } : {};
}
function webTool(p, model) {
  if (p === 'deepseek') return model === 'deepseek-v4-pro' ? [] : [{ type: 'deepseek_web_search' }];
  return p === 'openrouter' && !isFree(model) ? [{ type: 'openrouter:web_search' }] : []; // szukanie jest płatne także przy darmowych modelach
}
export async function askChat({ provider: p, key, model, system, history, text, image, skills, web, ctx, signal, onText, onWait, effort }) {
  if (image && p === 'deepseek' && model === 'deepseek-v4-pro') throw new Error('Ten model nie ogląda zdjęć. Wybierz w ustawieniach DeepSeek Flash.');
  const links = [], tools = [...skills.map(func), ...(web ? webTool(p, model) : [])];
  const messages = [{ role: 'system', content: system }, ...history, { role: 'user', content: image ? [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } }, { type: 'text', text }] : text }];
  let full = '', stop = null;
  for (let round = 0; round < 8; round++) {
    const calls = [], thoughts = []; let said = '', extra = null;
    for await (const c of stream(p, key, { model, messages, max_tokens: 8000, ...options(p, model, effort), ...(tools.length ? { tools } : {}) }, signal, e => onWait?.(e === 'got' && round ? 'read' : e))) {
      const ch = c.choices?.[0]; if (!ch) continue; const d = ch.delta ?? {}, ev = ch.server_tool_event; stop = ch.finish_reason ?? stop;
      if (ev?.type === 'call_started') onWait?.('web'); if (ev?.type === 'call_completed') onWait?.('read');
      if (d.reasoning || d.reasoning_content) onWait?.('think');
      if (d.reasoning_details) thoughts.push(...d.reasoning_details); if (d.server_tool_calls) extra = d.server_tool_calls;
      for (const a of d.annotations ?? []) if (a.url_citation?.url) links.push({ url: a.url_citation.url, title: a.url_citation.title || a.url_citation.url });
      for (const t of d.tool_calls ?? []) { const x = calls[t.index ?? 0] ??= { id: '', type: 'function', function: { name: '', arguments: '' } }; if (t.id) x.id = t.id; if (t.function?.name) x.function.name = t.function.name; x.function.arguments += t.function?.arguments ?? ''; }
      if (d.content) { said += d.content; full += d.content; onText(d.content); }
    }
    const use = calls.filter(Boolean); if (!use.length) break;
    if (said && !/\s$/.test(said)) { full += ' '; onText(' '); }
    onWait?.('look');
    messages.push({ role: 'assistant', content: said, tool_calls: use, ...(thoughts.length ? { reasoning_details: thoughts } : {}), ...(extra ? { server_tool_calls: extra } : {}) });
    messages.push(...await Promise.all(use.map(async t => {
      let result; try {
        const s = skills.find(x => x.name === t.function.name); if (!s) throw new Error('nieznana funkcja');
        await ctx.ready?.(); const r = await s.run(JSON.parse(t.function.arguments || '{}'), ctx); if (r.links) links.push(...r.links); result = r.data ?? r.say;
      } catch (e) { if (e?.name === 'AbortError') throw e; result = `Błąd: ${e.message}`; }
      return { role: 'tool', tool_call_id: t.id, content: typeof result === 'string' ? result : JSON.stringify(result) ?? 'Gotowe.' };
    })));
  }
  if (stop === 'content_filter') throw new Error('W tej sprawie nie mogę pomóc.');
  full = full.replace(/<think>[\s\S]*?<\/think>/g, '').trim(); if (!full) throw new Error('Nie dostałem odpowiedzi. Spróbuj jeszcze raz.');
  return { text: full, stop, links: [...new Map(links.map(l => [l.url, l])).values()].slice(0, 4) };
}
export const pingChat = async (p, key, model) => { await (await call(p, key, '/chat/completions', { method: 'POST', body: JSON.stringify({ model, max_tokens: 200, ...options(p, model), messages: [{ role: 'user', content: 'Odpowiedz: OK' }] }) })).json(); };
