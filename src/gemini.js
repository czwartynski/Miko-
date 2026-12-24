// Drugi dostawca AI: Google Gemini z własnym kluczem użytkownika (Google AI Studio).
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

async function check(r) {
  if (r.ok) return r;
  const e = (await r.json().catch(() => null))?.error;
  const badKey = /API_KEY_INVALID/.test(JSON.stringify(e?.details ?? '')) || r.status === 401 || r.status === 403;
  throw Object.assign(new Error(e?.message ?? `HTTP ${r.status}`), { status: badKey ? 401 : r.status });
}
export async function listModels(key) {
  const r = await check(await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } }));
  return ((await r.json()).models ?? []).filter(m => m.supportedGenerationMethods?.includes('generateContent') && /^models\/gemini/.test(m.name) && !/image|tts|audio|live|embedding|robotics|computer/i.test(m.name))
    .map(m => ({ id: m.name.slice(7), name: m.displayName ?? m.name.slice(7) }));
}
// Gemini nie przyjmuje pustych schematów ani additionalProperties.
export function declaration(s) {
  const { additionalProperties, ...schema } = s.inputSchema;
  const d = { name: s.name, description: s.description };
  if (Object.keys(schema.properties ?? {}).length) d.parameters = schema;
  return d;
}
async function* stream(key, model, body, signal) {
  const r = await check(await fetch(`${BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body),
  }));
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    buf += value ?? '';
    const lines = buf.split(/\r?\n/); buf = done ? '' : lines.pop();
    for (const l of lines) if (l.startsWith('data:') && l.length > 6) yield JSON.parse(l.slice(5));
    if (done) return;
  }
}
// Mowa -> tekst, gdy urządzenie nie ma własnego rozpoznawania (wersja na komputer).
export async function transcribe({ key, model, wav, signal, anyLanguage = false }) {
  const r = await check(await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: wav } }, { text: `Zapisz dokładnie słowa z tego nagrania, ${anyLanguage ? 'w tym języku, w którym padły, bez tłumaczenia' : 'najpewniej po polsku'}. Nie odpowiadaj na nie i niczego nie dodawaj. Jeśli nie ma mowy, zwróć samo słowo BRAK.` }] }] }),
  }));
  const text = ((await r.json()).candidates?.[0]?.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? '').join('').trim();
  return /^BRAK[.]?$/.test(text) ? '' : text;
}
const grounding = c => (c?.groundingMetadata?.groundingChunks ?? []).filter(g => g.web?.uri).map(g => ({ url: g.web.uri, title: g.web.title ?? g.web.uri }));

export async function askGemini({ key, model, system, history, text, image, mime = 'image/jpeg', skills, web, ctx, signal, onText }) {
  const links = [];
  const functions = skills.map(declaration);
  // Szukanie w sieci to osobne zapytanie, bo Google nie zawsze pozwala łączyć je z funkcjami.
  if (web) functions.push({ name: 'szukaj_w_internecie', description: 'Szuka aktualnych informacji w Google i zwraca streszczenie.', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } });
  const search = async query => {
    let out = '';
    for await (const c of stream(key, model, { contents: [{ role: 'user', parts: [{ text: query }] }], tools: [{ google_search: {} }] }, signal)) {
      const cand = c.candidates?.[0]; links.push(...grounding(cand));
      out += (cand?.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? '').join('');
    }
    return out || 'Brak wyników.';
  };
  const contents = [...history.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    { role: 'user', parts: [...(image ? [{ inlineData: { mimeType: mime, data: image } }] : []), { text }] }];
  let full = '';
  for (let round = 0; round < 8; round++) {
    const parts = []; let finish = null;
    for await (const c of stream(key, model, { systemInstruction: { parts: [{ text: system }] }, contents, ...(functions.length ? { tools: [{ functionDeclarations: functions }] } : {}) }, signal)) {
      if (c.promptFeedback?.blockReason) throw new Error('W tej sprawie nie mogę pomóc.');
      const cand = c.candidates?.[0]; finish = cand?.finishReason ?? finish;
      for (const p of cand?.content?.parts ?? []) { parts.push(p); if (p.text && !p.thought) { full += p.text; onText(p.text); } }
    }
    const calls = parts.filter(p => p.functionCall);
    if (!calls.length) { if (finish === 'SAFETY' || finish === 'PROHIBITED_CONTENT') throw new Error('W tej sprawie nie mogę pomóc.'); break; }
    contents.push({ role: 'model', parts }); // razem z thoughtSignature, bez zmian
    contents.push({ role: 'user', parts: await Promise.all(calls.map(async ({ functionCall: f }) => {
      let result;
      try {
        if (f.name === 'szukaj_w_internecie') result = await search(String(f.args?.query ?? text));
        else {
          const s = skills.find(x => x.name === f.name); if (!s) throw new Error('nieznana funkcja');
          const r = await s.run(f.args ?? {}, ctx); if (r.links) links.push(...r.links); result = r.data ?? r.say;
        }
      } catch (e) { if (e?.name === 'AbortError') throw e; result = `Błąd: ${e.message}`; }
      return { functionResponse: { ...(f.id ? { id: f.id } : {}), name: f.name, response: { result } } };
    })) });
  }
  if (!full.trim()) throw new Error('Nie dostałem odpowiedzi. Spróbuj jeszcze raz.');
  return { text: full.trim(), links: [...new Map(links.map(l => [l.url, l])).values()].slice(0, 4) };
}
