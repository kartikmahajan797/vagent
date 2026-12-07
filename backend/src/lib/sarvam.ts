// Sarvam AI chat completions: https://docs.sarvam.ai/api-reference-docs/chat/completions
const SARVAM_URL = 'https://api.sarvam.ai/v1/chat/completions';
export const SARVAM_MODEL = process.env.SARVAM_MODEL || 'sarvam-105b-conversations';

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export async function sarvamChat(apiKey: string, messages: ChatMessage[], opts: { maxTokens?: number; temperature?: number; timeoutMs?: number } = {}): Promise<string> {
  const res = await fetch(SARVAM_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: SARVAM_MODEL, messages, max_tokens: opts.maxTokens ?? 300, temperature: opts.temperature ?? 0.5 }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 12000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || data?.message || `Sarvam API error ${res.status}`);
  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw new Error('Sarvam returned an empty reply');
  // Strip any <think>…</think> reasoning blocks some models emit.
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}
