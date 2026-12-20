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

interface MatchBrief {
  priority_ngo_id: string | null;
  recommendation: string;
  coordination_plan: string[];
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      language?: string;
      donation?: {
        title: string;
        category: string;
        servings: number;
        address: string;
        best_before: string;
      };
      ngos?: Array<{
        id: string;
        org_name: string;
        address: string;
        dist_km: number | null;
        completed_pickups: number;
        match_score?: number;
      }>;
    };

    if (!body?.donation || !Array.isArray(body?.ngos) || body.ngos.length === 0) {
      return NextResponse.json(
        { error: 'Need donation details and at least one matched NGO.' },
        { status: 400 }
      );
    }

    const lang = normLang(body?.language);

    const raw = await callPinnedGroq({
      jsonMode: true,
      temperature: 0.2,
      maxTokens: 450,
      messages: [
        {
          role: 'system',
          content: [
            AI_IDENTITY_RULE,
            'You are the ZeroWasteBite Smart NGO Matching & Coordination assistant.',
            'Given a surplus food donation and nearby NGOs, return ONLY JSON with:',
            '- "priority_ngo_id": exact id string of the best NGO candidate',
            '- "recommendation": 1-2 sentence explanation of why that NGO is best suited (distance + reliability)',
            '- "coordination_plan": array of 3 concise step strings for fast pickup before best-before expires',
            languageRule(lang)
          ].join('\n')
        },
        {
          role: 'user',
          content: JSON.stringify({
            donation: body.donation,
            candidate_ngos: body.ngos.slice(0, 10)
          })
        }
      ]
    });

    const parsed = extractJsonObject<Partial<MatchBrief>>(raw);
    const validIds = new Set(body.ngos.map((n) => n.id));
    const result: MatchBrief = {
      priority_ngo_id:
        parsed.priority_ngo_id && validIds.has(parsed.priority_ngo_id)
          ? parsed.priority_ngo_id
          : body.ngos[0].id,
      recommendation: String(
        parsed.recommendation || `Prioritize ${body.ngos[0].org_name} based on proximity and rescue history.`
      ).slice(0, 320),
      coordination_plan: Array.isArray(parsed.coordination_plan)
        ? parsed.coordination_plan.slice(0, 4).map((s) => String(s).slice(0, 180))
        : [
            'Keep food covered and ready for pickup.',
            'Share the auto-generated pickup code upon arrival.',
            'Confirm collection so the NGO can record distribution impact.'
          ]
    };

    return NextResponse.json({
      model: AI_PUBLIC_NAME,
      result
    });
  } catch (err) {
    return NextResponse.json(
      {
        model: AI_PUBLIC_NAME,
        error: err instanceof Error ? err.message : 'Smart match summary failed.'
      },
      { status: 500 }
    );
  }
}
