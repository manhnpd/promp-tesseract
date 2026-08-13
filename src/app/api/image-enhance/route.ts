import { NextResponse, type NextRequest } from 'next/server';
import { callWithFallback } from '@/lib/ai/provider';
import { buildImageSystemPrompt } from '@/lib/prompts/image-system';
import { getClientId, rateLimit } from '@/lib/ratelimit';
import { estimateTokens } from '@/lib/utils';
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

interface ImageResponse {
  original: string;
  enhanced: string;
  negative: string;
  parameters: Record<string, string | number>;
  changes: { what: string; why: string }[];
  model: string;
  tokensUsed: number;
}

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
      identifier: `image:${clientId}`,
      limit: 30,
      windowSec: 86_400,
    });
    if (!rl.success) {
      return NextResponse.json({ error: 'rate_limited', message: 'Hết lượt image.' }, { status: 429 });
    }
  }

  let body: { prompt?: string; language?: 'vi' | 'en' } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  if (!body.prompt || !body.prompt.trim()) {
    return NextResponse.json({ error: 'prompt_required' }, { status: 400 });
  }
  if (body.prompt.length > 2000) {
    return NextResponse.json({ error: 'too_long' }, { status: 400 });
  }

  // Plan-based model gate
  const gate = await enforceModelGate(undefined);
  if (gate.response) return gate.response;

  const lang = body.language ?? 'vi';
  const system = buildImageSystemPrompt(lang);
  const userMsg = `User prompt:\n---\n${body.prompt}\n---\nReturn the JSON.`;

  try {
    const result = await callWithFallback({
      system,
      user: userMsg,
      preferredModel: gate.model,
      maxOutputTokens: maxOutputTokens(plan),
    });

    const tokensUsed = result.inputTokens + result.outputTokens + estimateTokens(body.prompt, lang);

    // Consume tokens for authenticated users
    let tokenHeaders: Record<string, string> = {};
    if (user) {
      const dailyConsume = await tryConsumeDailyTokens(Number(user.id), tokensUsed, plan);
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
      const consume = await tryConsumeTokens(Number(user.id), tokensUsed);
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
    const response: ImageResponse = {
      original: body.prompt,
      enhanced: String(obj.enhanced ?? ''),
      negative: String(obj.negative ?? ''),
      parameters: obj.parameters ?? {},
      changes: Array.isArray(obj.changes) ? obj.changes : [],
      model: result.model,
      tokensUsed,
    };

    return NextResponse.json(response, { headers: tokenHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ai_failed';
    return NextResponse.json({ error: 'ai_failed', message: msg }, { status: 502 });
  }
}
