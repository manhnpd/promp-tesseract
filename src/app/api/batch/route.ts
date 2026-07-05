import { NextResponse, type NextRequest } from 'next/server';
import { BatchSchema } from '@/lib/schemas';
import { callWithFallback } from '@/lib/ai/provider';
import {
  buildEnhanceSystemPrompt,
  buildEnhanceUserPrompt,
  parseEnhanceResponse,
} from '@/lib/prompts/enhance-system';
import { dataGetUser, dataSavePrompt } from '@/lib/data';
import { getClientId, rateLimit } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const maxDuration = 120;

interface BatchResult {
  original: string;
  enhanced?: string;
  changes?: { what: string; why: string }[];
  quality?: {
    clarity: number;
    specificity: number;
    completeness: number;
    structure: number;
    effectiveness: number;
  };
  error?: string;
  model?: string;
  tokensUsed?: number;
}

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Batch Enhance yêu cầu đăng nhập.' },
      { status: 401 },
    );
  }

  const clientId = getClientId(req.headers);
  const rl = await rateLimit({
    identifier: `batch:${clientId}`,
    limit: 20,
    windowSec: 86_400,
  });
  if (!rl.success) {
    return NextResponse.json(
      { error: 'rate_limited', message: 'Bạn đã dùng hết lượt batch hôm nay.' },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = BatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  const results: BatchResult[] = [];
  let totalTokens = 0;

  for (const item of parsed.data.items) {
    const system = buildEnhanceSystemPrompt('auto', 'moderate', 'vi', 'markdown', 'general');
    const userMsg = buildEnhanceUserPrompt(item.original);

    try {
      const out = await callWithFallback({
        system,
        user: userMsg,
        preferredModel: undefined,
      });
      const parsedEnhanced = parseEnhanceResponse(out.text);
      totalTokens += out.inputTokens + out.outputTokens;

      try {
        await dataSavePrompt({
          userId: user.id,
          original: item.original,
          enhanced: parsedEnhanced.enhanced,
          changes: parsedEnhanced.changes,
          quality: parsedEnhanced.quality,
          model: out.model,
          framework: 'auto',
          language: 'vi',
          granularity: 'moderate',
          outputFormat: 'markdown',
          isPublic: parsed.data.publishAll ?? false,
        });
      } catch {
        /* save failure should not block batch return */
      }

      results.push({
        original: item.original,
        enhanced: parsedEnhanced.enhanced,
        changes: parsedEnhanced.changes,
        quality: parsedEnhanced.quality,
        model: out.model,
        tokensUsed: out.inputTokens + out.outputTokens,
      });
    } catch (err) {
      results.push({
        original: item.original,
        error: err instanceof Error ? err.message : 'failed',
      });
    }
  }

  return NextResponse.json({
    count: results.length,
    successCount: results.filter((r) => r.enhanced).length,
    totalTokens,
    results,
  });
}
