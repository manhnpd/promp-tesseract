import { NextResponse, type NextRequest } from 'next/server';
import { callWithFallback } from '@/lib/ai/provider';
import type { TestRequest, TestResponse } from '@/lib/types';
import { getClientId, rateLimit } from '@/lib/ratelimit';
import { dataGetUser } from '@/lib/data';
import {
  getTokenUsage,
  getUserPlan,
  maxOutputTokens,
  tryConsumeDailyCall,
  tryConsumeDailyTokens,
  tryConsumeTokens,
} from '@/lib/repos/subscriptions';
import type { Plan } from '@/lib/subscription-plans';
import { enforceModelGate } from '@/lib/ai-gate';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_PROMPT_CHARS = 8_000;

export async function POST(req: NextRequest) {
  // 1. Per-user token quota for authenticated, per-IP for anonymous
  const user = await dataGetUser();
  let plan: Plan = 'free';
  if (user) {
    plan = await getUserPlan(Number(user.id));
    const usage = await getTokenUsage(Number(user.id));
    if (usage.dailyExceeded) {
      return NextResponse.json(
        {
          error: 'daily_token_limit_exceeded',
          message: 'Đã đạt giới hạn token hàng ngày. Vui lòng quay lại vào ngày mai.',
          limit: usage.dailyTokenCap,
          used: usage.dailyTokensUsed,
          resetAt: usage.dailyTokensResetAt,
        },
        { status: 429, headers: { 'Retry-After': '86400' } },
      );
    }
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
      identifier: `test:${clientId}`,
      limit: 20,
      windowSec: 86_400,
    });
    if (!rl.success) {
      return NextResponse.json(
        { error: 'rate_limited', message: 'Bạn đã dùng hết lượt test hôm nay.' },
        { status: 429 },
      );
    }
  }

  let body: TestRequest;
  try {
    body = (await req.json()) as TestRequest;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  if (!body || typeof body.prompt !== 'string' || !body.prompt.trim()) {
    return NextResponse.json({ error: 'Field "prompt" is required.' }, { status: 400 });
  }
  if (body.prompt.length > MAX_PROMPT_CHARS) {
    return NextResponse.json({ error: 'Prompt too long.' }, { status: 400 });
  }

  // Plan-based model gate
  const gate = await enforceModelGate(body.model);
  if (gate.response) return gate.response;
  body.model = gate.model;

  const start = Date.now();
  try {
    const result = await callWithFallback({
      system: 'You are a helpful assistant. Answer the user query directly and concisely.',
      user: body.prompt,
      preferredModel: body.model,
      maxOutputTokens: maxOutputTokens(plan),
    });
    const totalTokens = result.inputTokens + result.outputTokens;
    const response: TestResponse = {
      output: result.text,
      model: (result.model ?? 'gemini-flash') as TestResponse['model'],
      tokensUsed: totalTokens,
      durationMs: Date.now() - start,
    };

    let headers: Record<string, string> = {};
    if (user) {
      const dailyConsume = await tryConsumeDailyTokens(Number(user.id), totalTokens, plan);
      if (!dailyConsume.ok) {
        return NextResponse.json(
          {
            error: 'daily_token_limit_exceeded',
            message: 'Đã đạt giới hạn token hàng ngày. Vui lòng quay lại vào ngày mai.',
            limit: dailyConsume.usage.dailyTokenCap,
            used: dailyConsume.usage.dailyTokensUsed,
            resetAt: dailyConsume.usage.dailyTokensResetAt,
          },
          { status: 429, headers: { 'Retry-After': '86400' } },
        );
      }
      const consume = await tryConsumeTokens(Number(user.id), totalTokens);
      headers = {
        'X-Token-Used': String(consume.usage.used),
        'X-Token-Quota': String(consume.usage.quota),
        'X-Token-Remaining': String(consume.usage.remaining),
      };
    }

    return NextResponse.json(response, { headers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: 'ai_failed', message: msg }, { status: 502 });
  }
}
