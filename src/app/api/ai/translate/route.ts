import { NextRequest, NextResponse } from 'next/server';
import {
  AI_IDENTITY_RULE,
  AI_PUBLIC_NAME,
  callPinnedGroq,
  extractJsonObject,
  languageRule,
  normLang
} from '@/lib/groq';

export const runtime = 'nodejs';

/**
 * Re-writes AI-generated listing text (food name, notes, address, freshness tips...)
 * into the language the user just switched the app to.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { language?: string; items?: Record<string, unknown> };
    const lang = normLang(body?.language);

    const items: Record<string, string> = {};
    for (const [k, v] of Object.entries(body?.items || {}).slice(0, 12)) {
      if (typeof v === 'string' && v.trim() && /^[a-z_]{1,24}$/.test(k)) {
        items[k] = v.trim().slice(0, 600);
      }
    }
    const keys = Object.keys(items);
    if (!keys.length) return NextResponse.json({ model: AI_PUBLIC_NAME, items: {} });

    const raw = await callPinnedGroq({
      jsonMode: true,
      temperature: 0,
      maxTokens: 1400,
      messages: [
        {
          role: 'system',
          content: [
            AI_IDENTITY_RULE,
            'You translate short food-listing texts for the ZeroWasteBite app. The input is a JSON object; each value may currently be written in English, Hindi or Bengali.',
            'Return ONLY a JSON object with exactly the same keys, where every value is the same text rewritten in the target language.',
            'Keep the meaning, numbers, times and prices exactly. Keep it short and natural, like a food listing.',
            'If a value is already in the target language, return it unchanged.',
            'For the key "address": do not translate place names, write them (transliterate) in the target language script; keep house numbers and PIN codes.',
            'For the key "title" use the commonly used name of the dish in the target language (for example a biryani stays a biryani).',
            languageRule(lang)
          ].join('\n')
        },
        { role: 'user', content: JSON.stringify(items) }
      ]
    });

    const parsed = extractJsonObject<Record<string, unknown>>(raw);
    const out: Record<string, string> = {};
    for (const k of keys) {
      const v = parsed[k];
      if (typeof v === 'string' && v.trim()) out[k] = v.trim().slice(0, 600);
    }
    return NextResponse.json({ model: AI_PUBLIC_NAME, items: out });
  } catch (err) {
    return NextResponse.json(
      {
        model: AI_PUBLIC_NAME,
        error: err instanceof Error ? err.message : `${AI_PUBLIC_NAME} could not translate. Please try again.`
      },
      { status: 500 }
    );
  }
}
