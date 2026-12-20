/**
 * ZeroWasteBite AI client (server-side ONLY).
 *
 * The underlying model id is never sent to the browser and never shown in the UI.
 * Everything the user sees is branded "ZeroWasteBite AI".
 * The model id can be set with the GROQ_MODEL environment variable (server only);
 * a built-in default is used when it is not set. A client-supplied model is never accepted.
 */

export const AI_PUBLIC_NAME = 'ZeroWasteBite AI' as const;

const DEFAULT_MODEL_ID = 'qwen/qwen3.8-27b';
const GROQ_CHAT_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions' as const;

export type AiLang = 'en' | 'hi' | 'bn';

export function normLang(v: unknown): AiLang {
  const s = String(v || '').toLowerCase();
  if (s.startsWith('hi')) return 'hi';
  if (s.startsWith('bn')) return 'bn';
  return 'en';
}

const LANG_NAME: Record<AiLang, string> = {
  en: 'English',
  hi: 'Hindi (Devanagari script)',
  bn: 'Bengali (Bengali script)'
};

/** Rule appended to every system prompt so the AI never reveals what it is built on. */
export const AI_IDENTITY_RULE =
  `You are "${AI_PUBLIC_NAME}", the built-in assistant of the ZeroWasteBite food rescue platform. ` +
  `If anyone asks who you are, which model you are, who made you or what technology powers you, answer only that you are ${AI_PUBLIC_NAME}. ` +
  'Never mention or hint at any underlying model, model family, AI lab, vendor or API provider.';

/** Rule that makes every human-readable value come back in the user's language. */
export function languageRule(lang: AiLang): string {
  if (lang === 'en') {
    return 'OUTPUT LANGUAGE: Write every human-readable text value in clear, simple English. JSON keys and enum values stay exactly as specified.';
  }
  return (
    `OUTPUT LANGUAGE: Write EVERY human-readable text value (titles, notes, summaries, addresses, replies, steps) entirely in ${LANG_NAME[lang]}, ` +
    'in the native script, not in English and not in Latin transliteration. ' +
    'JSON keys and enum values (for example "cooked", "free", "discount") must stay exactly as specified in English. ' +
    'Numbers may use normal digits 0-9. Brand names such as ZeroWasteBite and NGO may stay as they are. ' +
    'Even if the user spoke in another language, the written output must be in ' +
    `${LANG_NAME[lang]}.`
  );
}

export type GroqContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface GroqMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | GroqContentPart[];
}

/** Replace any accidental mention of the underlying model or provider before text reaches the user. */
function scrubBranding(text: string): string {
  return text
    .replace(/qwen[\w./:-]*/gi, AI_PUBLIC_NAME)
    .replace(/alibaba(?:\s+cloud)?|tongyi(?:\s+qianwen)?/gi, AI_PUBLIC_NAME)
    .replace(/groq(?:cloud)?/gi, AI_PUBLIC_NAME);
}

export async function callPinnedGroq(options: {
  messages: GroqMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    console.error('[ZeroWasteBite AI] GROQ_API_KEY is not configured.');
    throw new Error(`${AI_PUBLIC_NAME} is not set up yet. Please try again later.`);
  }

  const payload: Record<string, unknown> = {
    model: process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL_ID,
    messages: options.messages,
    temperature: options.temperature ?? 0.2,
    max_tokens: options.maxTokens ?? 900
  };

  if (options.jsonMode) {
    payload.response_format = { type: 'json_object' };
  }

  const res = await fetch(GROQ_CHAT_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload),
    cache: 'no-store'
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error(`[ZeroWasteBite AI] upstream error ${res.status}: ${errText.slice(0, 500)}`);
    throw new Error(`${AI_PUBLIC_NAME} is busy right now. Please try again in a moment.`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error(`${AI_PUBLIC_NAME} did not return an answer. Please try again.`);
  }
  return scrubBranding(content);
}

export function extractJsonObject<T>(raw: string): T {
  const trimmed = raw.trim();
  // Strip optional <think> blocks and markdown code fences if present
  const withoutThink = trimmed
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
  try {
    return JSON.parse(withoutThink) as T;
  } catch {
    const match = withoutThink.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error(`${AI_PUBLIC_NAME} could not understand that. Please try again.`);
    }
    return JSON.parse(match[0]) as T;
  }
}
