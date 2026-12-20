import { NextRequest, NextResponse } from 'next/server';
import {
  AI_IDENTITY_RULE,
  AI_PUBLIC_NAME,
  callPinnedGroq,
  extractJsonObject,
  languageRule,
  normLang
} from '@/lib/groq';
import type { FoodCategory } from '@/lib/types';

export const runtime = 'nodejs';

interface VisionResult {
  title: string;
  category: FoodCategory;
  estimated_servings: number;
  estimated_weight_kg: number;
  freshness_note: string;
  dietary: string;
  safety_notes: string;
  confidence: string;
}

function normDietary(v: unknown): string {
  const t = String(v || '').toLowerCase();
  if (/non[\s_-]?veg|मांस|आमिष|আমিষ/.test(t)) return 'Non-vegetarian';
  if (/vegan|वीगन|ভেগান/.test(t)) return 'Vegan';
  if (/veg|शाकाहार|নিরামিষ|ভেজ/.test(t)) return 'Vegetarian';
  return 'Check ingredients';
}

const VALID_CATEGORIES = new Set<FoodCategory>(['cooked', 'packaged', 'bakery', 'produce', 'other']);

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { imageDataUrl?: string; language?: string };
    const imageDataUrl = body?.imageDataUrl?.trim() || '';

    if (!imageDataUrl.startsWith('data:image/')) {
      return NextResponse.json(
        { error: 'Please upload a valid food image (JPG, PNG, or WebP).' },
        { status: 400 }
      );
    }

    if (imageDataUrl.length > 6_000_000) {
      return NextResponse.json(
        { error: 'Image is too large. Please choose a smaller photo.' },
        { status: 400 }
      );
    }

    const lang = normLang(body?.language);

    const raw = await callPinnedGroq({
      jsonMode: true,
      temperature: 0.2,
      maxTokens: 700,
      messages: [
        {
          role: 'system',
          content: [
            AI_IDENTITY_RULE,
            'You are a food rescue vision assistant for ZeroWasteBite.',
            'Inspect the uploaded food image and respond ONLY with a JSON object having these exact keys:',
            '- "title": concise food name (2-6 words, e.g. "Vegetable Biryani")',
            '- "category": one of "cooked", "packaged", "bakery", "produce", "other"',
            '- "estimated_servings": integer estimate of plates/portions visible (1 to 500)',
            '- "estimated_weight_kg": number estimate of total weight in kg (e.g. 2.5)',
            '- "freshness_note": brief visual freshness observation (1 sentence; remind supplier to verify smell/temp)',
            '- "dietary": EXACTLY one of these English labels: "Vegetarian", "Vegan", "Non-vegetarian", "Check ingredients" (never translate this value)',
            '- "safety_notes": concise storage/handling tip (e.g. "Keep covered, distribute within 3-4 hours")',
            '- "confidence": one of "high", "medium", "low"',
            'Do not invent expired dates or guarantee safety from an image alone.',
            languageRule(lang)
          ].join('\n')
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Identify this surplus food image and estimate listing details for ZeroWasteBite.'
            },
            {
              type: 'image_url',
              image_url: { url: imageDataUrl }
            }
          ]
        }
      ]
    });

    const parsed = extractJsonObject<Partial<VisionResult>>(raw);
    const category: FoodCategory =
      parsed.category && VALID_CATEGORIES.has(parsed.category) ? parsed.category : 'other';

    const result: VisionResult = {
      title: String(parsed.title || 'Surplus food').slice(0, 120),
      category,
      estimated_servings: Math.max(1, Math.min(10000, Math.round(Number(parsed.estimated_servings || 10)))),
      estimated_weight_kg: Math.max(0.1, Number(Number(parsed.estimated_weight_kg || 2).toFixed(1))),
      freshness_note: String(
        parsed.freshness_note || 'Looks suitable visually; please verify freshness and temperature before listing.'
      ).slice(0, 240),
      dietary: normDietary(parsed.dietary),
      safety_notes: String(parsed.safety_notes || 'Keep covered and share within the safe pickup window.').slice(0, 240),
      confidence: ['high', 'medium', 'low'].includes(String(parsed.confidence))
        ? String(parsed.confidence)
        : 'medium'
    };

    return NextResponse.json({
      model: AI_PUBLIC_NAME,
      result
    });
  } catch (err) {
    return NextResponse.json(
      {
        model: AI_PUBLIC_NAME,
        error: err instanceof Error ? err.message : `${AI_PUBLIC_NAME} could not read the photo. Please try again.`
      },
      { status: 500 }
    );
  }
}
