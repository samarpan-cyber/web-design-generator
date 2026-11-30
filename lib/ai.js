// Optional AI for the standalone generator, configured only by environment variables (never sent to the browser):
//   AI_PROVIDER = gemini | groq | openrouter | openai | compatible | anthropic
//   AI_API_KEY, AI_MODEL, and AI_BASE_URL (only for "compatible")
// Free tiers exist for gemini, groq and openrouter (model names ending in :free). Nothing is called unless a key is set.
const BASES = { groq: 'https://api.groq.com/openai', openrouter: 'https://openrouter.ai/api', openai: 'https://api.openai.com', anthropic: 'https://api.anthropic.com', gemini: 'https://generativelanguage.googleapis.com' };
export const AI_PROVIDERS = { gemini: 'Google Gemini (free tier)', groq: 'Groq (free tier)', openrouter: 'OpenRouter (free models)', openai: 'OpenAI', anthropic: 'Anthropic Claude', compatible: 'OpenAI-compatible' };
const join = (b, p) => String(b).replace(/\/+$/, '') + p;

export function aiConfig(env = process.env) {
  const provider = String(env.AI_PROVIDER || '').toLowerCase(); const key = String(env.AI_API_KEY || '').trim(); const model = String(env.AI_MODEL || '').trim();
  const base = provider === 'compatible' ? String(env.AI_BASE_URL || '') : BASES[provider] || '';
  return { provider, key, model, base, ready: !!(AI_PROVIDERS[provider] && key && model && base) };
}

async function post(url, headers, body, fetchImpl = fetch) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 45000);
  try {
    const r = await fetchImpl(url, { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (!r.ok) { const m = (j && (j.error && (j.error.message || j.error) || j.message)) || 'HTTP ' + r.status; throw new Error((r.status === 429 ? 'Rate limit reached. Try again in a minute. ' : '') + String(m).slice(0, 200)); }
    if (!j) throw new Error('Unreadable answer from the AI provider');
    return j;
  } finally { clearTimeout(t); }
}

/** Returns a function (system, user) => text, or null when no AI is configured. */
export function makeAiCall(env = process.env, fetchImpl = fetch) {
  const c = aiConfig(env); if (!c.ready) return null;
  return async (system, user) => {
    if (c.provider === 'gemini') {
      const j = await post(join(c.base, `/v1beta/models/${encodeURIComponent(c.model)}:generateContent`), { 'x-goog-api-key': c.key }, { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 900 } }, fetchImpl);
      return ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(p => p.text || '').join('');
    }
    if (c.provider === 'anthropic') {
      const j = await post(join(c.base, '/v1/messages'), { 'x-api-key': c.key, 'anthropic-version': '2023-06-01' }, { model: c.model, max_tokens: 900, system, messages: [{ role: 'user', content: user }] }, fetchImpl);
      return (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    }
    const j = await post(join(c.base, '/v1/chat/completions'), { authorization: 'Bearer ' + c.key, ...(c.provider === 'openrouter' ? { 'x-title': 'Design Generator' } : {}) }, { model: c.model, max_tokens: 900, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }, fetchImpl);
    return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
  };
}
export async function testAi(env = process.env, fetchImpl = fetch) {
  const call = makeAiCall(env, fetchImpl); if (!call) return { ok: false, error: 'Set AI_PROVIDER, AI_API_KEY and AI_MODEL first.' };
  try { const t = await call('Reply with the single word OK.', 'Say OK'); return { ok: /ok/i.test(t), sample: String(t).slice(0, 40) }; } catch (e) { return { ok: false, error: e.message }; }
}
