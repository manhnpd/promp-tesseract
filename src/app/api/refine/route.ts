import { NextResponse, type NextRequest } from 'next/server';
import { RefineSchema } from '@/lib/schemas';
import { callWithFallback } from '@/lib/ai/provider';
import {
  buildRefineSystemPrompt,
  buildRefineUserPrompt,
  parseRefineResponse,
} from '@/lib/prompts/refine-system';
import { getClientId, rateLimit } from '@/lib/ratelimit';
import { dataGetUser } from '@/lib/data';
import { getTokenUsage, getUserPlan, tryConsumeDailyCall, tryConsumeTokens } from '@/lib/subscriptions';
import { enforceModelGate } from '@/lib/ai-gate';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  // Per-user token quota (authenticated) vs IP rate limit (anonymous)
  const user = await dataGetUser();
  if (user) {
    const plan = await getUserPlan(Number(user.id));
    const usage = await getTokenUsage(Number(user.id));
    if (usage.exceeded) {
      return NextResponse.json(
        {
          error: 'token_quota_exceeded',
          message: `Bạn đã dùng hết ${usage.quota.toLocaleString('vi-VN')} token trong tháng này. Nâng cấp Pro để tiếp tục.`,
          resetAt: usage.resetAt,
          upgradeUrl: '/pricing',
        },
        { status: 429, headers: { 'Retry-After': '2592000' } },
      );
    }
    const daily = await tryConsumeDailyCall(Number(user.id), plan);
    if (!daily.ok) {
      return NextResponse.json(
        {
          error: 'daily_limit_exceeded',
          message: `Bạn đã dùng hết ${daily.limit.toLocaleString('vi-VN')} lượt hôm nay. Nâng cấp Pro để tăng quota.`,
          limit: daily.limit,
          used: daily.used,
          upgradeUrl: '/pricing',
        },
        { status: 429, headers: { 'Retry-After': '86400' } },
      );
    }
  } else {
    const clientId = getClientId(req.headers);
    const rl = await rateLimit({
      identifier: `refine:${clientId}`,
      limit: 30,
      windowSec: 86_400,
    });
    if (!rl.success) {
      return NextResponse.json(
        { error: 'rate_limited', message: 'Bạn đã dùng hết lượt refine hôm nay.' },
        { status: 429 },
      );
    }
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = RefineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  // Plan-based model gate
  const gate = await enforceModelGate(parsed.data.model as never);
  if (gate.response) return gate.response;

  const system = buildRefineSystemPrompt(parsed.data.language);
  const userMsg = buildRefineUserPrompt(parsed.data);

  try {
    const result = await callWithFallback({
      system,
      user: userMsg,
      preferredModel: gate.model,
    });
    const refined = parseRefineResponse(result.text);

    // Consume tokens for authenticated users
    let tokenHeaders: Record<string, string> = {};
    if (user) {
      const totalTokens = result.inputTokens + result.outputTokens;
      const consume = await tryConsumeTokens(Number(user.id), totalTokens);
      tokenHeaders = {
        'X-Token-Used': String(consume.usage.used),
        'X-Token-Quota': String(consume.usage.quota),
        'X-Token-Remaining': String(consume.usage.remaining),
        ...(consume.usage.unlimited ? { 'X-Token-Unlimited': '1' } : {}),
      };
    }

    return NextResponse.json(
      {
        ...refined,
        model: result.model,
        tokensUsed: result.inputTokens + result.outputTokens,
      },
      { headers: tokenHeaders },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { error: 'ai_failed', message: msg },
      { status: 502 },
    );
  }
}
