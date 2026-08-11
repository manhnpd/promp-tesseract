import { NextResponse, type NextRequest } from 'next/server';
import { callWithFallback } from '@/lib/ai/provider';
import { buildChainSystemPrompt } from '@/lib/prompts/chain-system';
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
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  // Per-user token quota (authenticated) vs IP rate limit (anonymous)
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
      identifier: `chain:${clientId}`,
      limit: 20,
      windowSec: 86_400,
    });
    if (!rl.success) {
      return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    }
  }

  let body: { prompt?: string; language?: 'vi' | 'en' } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  if (!body.prompt?.trim()) {
    return NextResponse.json({ error: 'prompt_required' }, { status: 400 });
  }

  // Plan-based model gate (chain endpoint doesn't accept a model param —
  // we use the gate anyway to enforce tier on the result)
  const gate = await enforceModelGate(undefined);
  if (gate.response) return gate.response;

  const lang = body.language ?? 'vi';
  const system = buildChainSystemPrompt(lang);
  const userMsg = `Prompt to decompose:\n---\n${body.prompt}\n---\nReturn the JSON.`;

  try {
    const result = await callWithFallback({
      system,
      user: userMsg,
      preferredModel: gate.model,
      maxOutputTokens: maxOutputTokens(plan),
    });
    // Consume tokens for authenticated users
    let tokenHeaders: Record<string, string> = {};
    if (user) {
      const totalTokens = result.inputTokens + result.outputTokens;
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
      tokenHeaders = {
        'X-Token-Used': String(consume.usage.used),
        'X-Token-Quota': String(consume.usage.quota),
        'X-Token-Remaining': String(consume.usage.remaining),
        ...(consume.usage.unlimited ? { 'X-Token-Unlimited': '1' } : {}),
      };
    }

    let text = result.text.trim();
    if (text.startsWith('```')) {
      text = text.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
    }
    const obj = JSON.parse(text);

    return NextResponse.json(
      {
        reasoning: String(obj.reasoning ?? ''),
        steps: Array.isArray(obj.steps) ? obj.steps : [],
        model: result.model,
        tokensUsed: result.inputTokens + result.outputTokens,
      },
      { headers: tokenHeaders },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ai_failed';
    return NextResponse.json({ error: 'ai_failed', message: msg }, { status: 502 });
  }
}
