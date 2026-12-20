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

interface DonationContextItem {
  id: string;
  index: number;
  title: string;
  category: string;
  servings: number;
  address: string;
  best_before: string;
  dist_km: number | null;
  status: string;
}

interface PickupContextItem {
  id: string;
  index: number;
  title: string;
  servings: number;
  status: string;
  workflow_stage: string;
  pickup_code: string | null;
  address: string;
}

export type NgoCommandAction =
  | {
      action: 'accept_donation';
      donation_id: string;
      reply: string;
    }
  | {
      action: 'mark_collected';
      donation_id: string;
      pickup_code?: string | null;
      reply: string;
    }
  | {
      action: 'complete_donation';
      donation_id: string;
      people_served: number;
      reply: string;
    }
  | {
      action: 'filter_available';
      category?: string | null;
      max_km?: number | null;
      reply: string;
    }
  | {
      action: 'show_pickups';
      reply: string;
    }
  | {
      action: 'reply_only';
      reply: string;
    };

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      command?: string;
      language?: string;
      available?: DonationContextItem[];
      pickups?: PickupContextItem[];
    };

    const command = body?.command?.trim() || '';
    if (command.length < 2) {
      return NextResponse.json({ error: 'Please type or speak a command.' }, { status: 400 });
    }

    const available = Array.isArray(body?.available) ? body.available.slice(0, 30) : [];
    const pickups = Array.isArray(body?.pickups) ? body.pickups.slice(0, 20) : [];

    const lang = normLang(body?.language);

    const raw = await callPinnedGroq({
      jsonMode: true,
      temperature: 0.1,
      maxTokens: 550,
      messages: [
        {
          role: 'system',
          content: [
            AI_IDENTITY_RULE,
            'You are the ZeroWasteBite NGO Coordinator.',
            'Translate the NGO user\'s natural-language command (English, Hindi, or Bengali) into a SINGLE structured JSON action using ONLY the provided live donation IDs and pickup IDs.',
            'NEVER invent UUIDs. If ambiguous or missing, use "reply_only" and ask a brief clarifying question.',
            'Allowed JSON shapes:',
            '1) {"action":"accept_donation","donation_id":"<exact uuid from available>","reply":"short confirmation message"}',
            '2) {"action":"mark_collected","donation_id":"<exact uuid from pickups>","pickup_code":null,"reply":"short confirmation message"}',
            '3) {"action":"complete_donation","donation_id":"<exact uuid from pickups>","people_served":<int>,"reply":"short confirmation message"}',
            '4) {"action":"filter_available","category":"cooked|packaged|bakery|produce|other|null","max_km":<number or null>,"reply":"short reply"}',
            '5) {"action":"show_pickups","reply":"short reply"}',
            '6) {"action":"reply_only","reply":"helpful concise answer listing real matching items"}',
            languageRule(lang),
            'The "reply" text is in the output language; the "action" value, ids and category values stay in English.'
          ].join('\n')
        },
        {
          role: 'user',
          content: JSON.stringify({
            command: command.slice(0, 600),
            available_donations: available,
            active_pickups: pickups
          })
        }
      ]
    });

    const parsed = extractJsonObject<NgoCommandAction>(raw);

    // Server-side safety check: only allow IDs that actually existed in context
    const validAvailableIds = new Set(available.map((d) => d.id));
    const validPickupIds = new Set(pickups.map((p) => p.id));

    if (parsed.action === 'accept_donation' && !validAvailableIds.has(parsed.donation_id)) {
      return NextResponse.json({
        model: AI_PUBLIC_NAME,
        result: {
          action: 'reply_only',
          reply: 'I could not match that donation from the current live list. Please specify the food name or number.'
        } satisfies NgoCommandAction
      });
    }

    if (
      (parsed.action === 'mark_collected' || parsed.action === 'complete_donation') &&
      !validPickupIds.has(parsed.donation_id)
    ) {
      return NextResponse.json({
        model: AI_PUBLIC_NAME,
        result: {
          action: 'reply_only',
          reply: 'I could not find that active pickup. Check My pickups and mention the listing title.'
        } satisfies NgoCommandAction
      });
    }

    return NextResponse.json({
      model: AI_PUBLIC_NAME,
      result: parsed
    });
  } catch (err) {
    return NextResponse.json(
      {
        model: AI_PUBLIC_NAME,
        error: err instanceof Error ? err.message : 'Could not understand command.'
      },
      { status: 500 }
    );
  }
}
