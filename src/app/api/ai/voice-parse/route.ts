import { NextRequest, NextResponse } from 'next/server';
import {
  AI_IDENTITY_RULE,
  AI_PUBLIC_NAME,
  callPinnedGroq,
  extractJsonObject,
  languageRule,
  normLang
} from '@/lib/groq';
import type { FoodCategory, ListingKind } from '@/lib/types';

export const runtime = 'nodejs';

interface VoiceParseResult {
  title: string;
  category: FoodCategory;
  servings: number | null;
  weight_kg: number | null;
  kind: ListingKind;
  orig_price: number | null;
  price: number | null;
  hours_valid: number | null;
  best_before_local: string | null; // YYYY-MM-DDTHH:mm in the user's local time
  pickup_address: string;
  pickup_address_en: string;
  contact_phone: string | null;
  notes: string;
  summary: string;
}

const VALID_CATEGORIES = new Set<FoodCategory>(['cooked', 'packaged', 'bakery', 'produce', 'other']);
const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Convert Devanagari and Bengali digits to 0-9. */
function asciiDigits(s: string): string {
  return s
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
}

function localToMs(s: string): number | null {
  const m = LOCAL_RE.exec(s);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      transcript?: string;
      language?: string;
      nowLocal?: string;
      weekday?: string;
    };
    const transcript = body?.transcript?.trim() || '';

    if (transcript.length < 3) {
      return NextResponse.json(
        { error: 'Please speak or type a short description of your surplus food.' },
        { status: 400 }
      );
    }

    const lang = normLang(body?.language);
    const nowLocal = body?.nowLocal && LOCAL_RE.test(body.nowLocal) ? body.nowLocal : null;
    const nowMs = nowLocal ? localToMs(nowLocal) : null;

    const raw = await callPinnedGroq({
      jsonMode: true,
      temperature: 0.1,
      maxTokens: 1100,
      messages: [
        {
          role: 'system',
          content: [
            AI_IDENTITY_RULE,
            'You convert a restaurant owner or vendor voice transcript (English, Hindi, or Bengali, possibly mixed) into a structured ZeroWasteBite food listing JSON object.',
            'Understand Devanagari and Bengali numerals and words such as aaj/आज/আজ (today), kal/कल/কাল (tomorrow when it refers to the future), raat/रात/রাত (night), shaam/शाम/বিকেল/সন্ধ্যা (evening), subah/सुबह/সকাল (morning), dopahar/दोपहर/দুপুর (noon/afternoon), baje/बजे/টা (o\'clock).',
            'Return ONLY valid JSON with these keys:',
            '- "title": clean food title (max 100 chars)',
            '- "category": one of "cooked", "packaged", "bakery", "produce", "other"',
            '- "servings": integer or null if unmentioned',
            '- "weight_kg": positive number or null if unmentioned',
            '- "kind": "free" (donation/free) or "discount" (selling at a discount)',
            '- "orig_price": positive number in INR or null',
            '- "price": positive discounted sale price in INR or null',
            '- "best_before_local": the best-before / pickup deadline as local date-time "YYYY-MM-DDTHH:mm" (24-hour clock) or null. See TIME RULES.',
            '- "hours_valid": integer hours from now until that deadline (1 to 72) or null',
            '- "pickup_address": the pickup address / place / landmark exactly as spoken, written cleanly (max 250 chars), or "" if none was mentioned',
            '- "pickup_address_en": the SAME address written in English letters (transliterated if needed) so it can be searched on a map, or "" if none',
            '- "contact_phone": phone number as digits (keep a leading + if said) or null',
            '- "notes": short helpful notes (veg only, bring containers, pickup time window, contact person, etc.)',
            '- "summary": 1-sentence confirmation of what you understood, mentioning the pickup time and place if given',
            'TIME RULES:',
            nowLocal
              ? `The user's current local date and time is ${nowLocal} (${body?.weekday || 'weekday unknown'}). Resolve every spoken time against it.`
              : 'The current local time is unknown, so set best_before_local to null and use hours_valid only.',
            '- "for 4 hours" / "4 ghante" / "৪ ঘণ্টা" means the deadline is now plus 4 hours.',
            '- "till/by/before 9 PM", "রাত ৯টা পর্যন্ত", "रात 9 बजे तक" means the next time the clock shows that time (today if still ahead, otherwise tomorrow).',
            '- A pickup window such as "between 7 and 9 PM" means the deadline is the END of the window; also write the window in notes.',
            '- "tomorrow 10 AM" means tomorrow at 10:00. Use 24-hour time in the output.',
            '- If the AM/PM is not said, pick the sensible one for food (lunch/dinner hours) that is still in the future.',
            '- The deadline must be after the current time and within 72 hours. If no time is mentioned at all, use null for both best_before_local and hours_valid.',
            'ADDRESS RULES: use only what the speaker said (area, street, landmark, city). Never invent or complete an address that was not spoken.',
            languageRule(lang),
            'The "pickup_address_en" key is the one exception to the language rule: it is always in English letters.'
          ].join('\n')
        },
        {
          role: 'user',
          content: `Speech language: ${body?.language || 'auto'}\nSpoken transcript: "${transcript.slice(0, 1500)}"`
        }
      ]
    });

    const p = extractJsonObject<Partial<VoiceParseResult>>(raw);
    const category: FoodCategory =
      p.category && VALID_CATEGORIES.has(p.category) ? p.category : 'cooked';
    const kind: ListingKind = p.kind === 'discount' ? 'discount' : 'free';

    // Validate the deadline against the user's clock.
    let bestLocal: string | null = null;
    let hours: number | null =
      p.hours_valid != null && Number(p.hours_valid) >= 1
        ? Math.min(72, Math.round(Number(p.hours_valid)))
        : null;
    if (typeof p.best_before_local === 'string' && nowMs != null) {
      const cleaned = asciiDigits(p.best_before_local).trim().slice(0, 16);
      const ms = localToMs(cleaned);
      if (ms != null && ms > nowMs && ms - nowMs <= 72 * 36e5) {
        bestLocal = cleaned;
        hours = Math.max(1, Math.min(72, Math.ceil((ms - nowMs) / 36e5)));
      }
    }

    const phoneDigits = p.contact_phone ? asciiDigits(String(p.contact_phone)).replace(/[^\d+]/g, '') : '';

    const result: VoiceParseResult = {
      title: String(p.title || '').slice(0, 120),
      category,
      servings: p.servings != null && Number(p.servings) > 0 ? Math.min(10000, Math.round(Number(p.servings))) : null,
      weight_kg: p.weight_kg != null && Number(p.weight_kg) > 0 ? Number(Number(p.weight_kg).toFixed(1)) : null,
      kind,
      orig_price: kind === 'discount' && Number(p.orig_price) > 0 ? Number(p.orig_price) : null,
      price: kind === 'discount' && Number(p.price) > 0 ? Number(p.price) : null,
      hours_valid: bestLocal || hours != null ? hours : null,
      best_before_local: bestLocal,
      pickup_address: String(p.pickup_address || '').trim().slice(0, 300),
      pickup_address_en: String(p.pickup_address_en || '').trim().slice(0, 300),
      contact_phone: phoneDigits.replace(/\D/g, '').length >= 8 ? phoneDigits.slice(0, 20) : null,
      notes: String(p.notes || '').slice(0, 500),
      summary: String(p.summary || '').slice(0, 300)
    };

    return NextResponse.json({ model: AI_PUBLIC_NAME, result });
  } catch (err) {
    return NextResponse.json(
      {
        model: AI_PUBLIC_NAME,
        error: err instanceof Error ? err.message : `${AI_PUBLIC_NAME} could not read that. Please try again.`
      },
      { status: 500 }
    );
  }
}
