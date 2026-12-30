import { getVercelOidcToken } from '@vercel/oidc';

/**
 * Models on Vercel's AI Gateway, all on its free tier. That allows only a few requests a minute per model,
 * so when the first is busy or down the gateway tries the next. AI_MODELS replaces the list.
 */
export const AI_MODELS = (process.env.AI_MODELS || 'openai/gpt-4.1-mini,google/gemini-2.5-flash-lite,mistral/mistral-small').split(',').map((model) => model.trim());

/** On Vercel the project's own identity is the key. Elsewhere there may be none, and the app does without AI. */
export async function aiToken(): Promise<string | null> {
  if (process.env.AI_GATEWAY_API_KEY) return process.env.AI_GATEWAY_API_KEY;
  try {
    return await getVercelOidcToken();
  } catch {
    return null;
  }
}

/** Sends one chat request and returns the text of the answer. */
export async function askAi(token: string, body: object): Promise<string> {
  const response = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`AI Gateway answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? '';
}
