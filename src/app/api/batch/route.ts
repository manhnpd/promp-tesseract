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
import {
  getTokenUsage,
  getUserPlan,
  maxOutputTokens,
  tryConsumeDailyCall,
  tryConsumeDailyTokens,
  tryConsumeTokens,
} from '@/lib/repos/subscriptions';
import { enforceModelGate } from '@/lib/ai-gate';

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

  // Per-user token quota
  const plan = await getUserPlan(Number(user.id));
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

  // Critical #4: enforce per-plan daily call limit. Batch uses ONE call
  // regardless of item count, so the daily counter still increments by 1.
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

  // Plan-based model gate (batch uses one model for all items)
  const gate = await enforceModelGate(undefined);
  if (gate.response) return gate.response;

  const results: BatchResult[] = [];
  let totalTokens = 0;

  for (const item of parsed.data.items) {
    const system = buildEnhanceSystemPrompt('auto', 'moderate', 'vi', 'markdown', 'general');
    const userMsg = buildEnhanceUserPrompt(item.original);

    try {
      const out = await callWithFallback({
        system,
        user: userMsg,
        preferredModel: gate.model,
        maxOutputTokens: maxOutputTokens(plan),
      });
      const itemTokens = out.inputTokens + out.outputTokens;
      const dailyConsume = await tryConsumeDailyTokens(Number(user.id), itemTokens, plan);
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
      await tryConsumeTokens(Number(user.id), itemTokens);
      const parsedEnhanced = parseEnhanceResponse(out.text);
      totalTokens += itemTokens;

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

  // Each completed item is charged immediately so a long batch cannot race
  // through the daily safety cap before accounting catches up.
  const finalUsage = await getTokenUsage(Number(user.id));
  const tokenHeaders: Record<string, string> = {
    'X-Token-Used': String(finalUsage.used),
    'X-Token-Quota': String(finalUsage.quota),
    'X-Token-Remaining': String(finalUsage.remaining),
    ...(finalUsage.unlimited ? { 'X-Token-Unlimited': '1' } : {}),
  };

  return NextResponse.json(
    {
      count: results.length,
      successCount: results.filter((r) => r.enhanced).length,
      totalTokens,
      results,
    },
    { headers: tokenHeaders },
  );
}
