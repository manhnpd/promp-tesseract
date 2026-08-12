import { NextResponse, type NextRequest } from 'next/server';
import { callWithFallback } from '@/lib/ai/provider';
import {
  buildEnhanceSystemPrompt,
  buildEnhanceUserPrompt,
  parseEnhanceResponse,
} from '@/lib/prompts/enhance-system';
import type { EnhanceRequest, EnhanceResponse } from '@/lib/types';
import { cacheKey, getCached, setCached } from '@/lib/cache';
import { detectSensitive, getClientId, rateLimit } from '@/lib/ratelimit';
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

const DEFAULT_FRAMEWORK = 'auto' as const;
const DEFAULT_LANGUAGE = 'vi' as const;
const DEFAULT_GRANULARITY = 'moderate' as const;
const MAX_INPUT_CHARS = 4_000;

function cryptoRandomId(): string {
  // 96 bits of entropy — collision-safe for a per-user ledger
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: NextRequest) {
  // 1. Identify the caller — anonymous users use IP rate limit; authenticated
  //    users get per-account token quota + daily call limit.
  const user = await dataGetUser();

  // High #5: parse the body first so enforceModelGate can run before any
  // quota-burning work. An anonymous user spamming `model: claude-haiku`
  // used to burn their daily IP rate-limit slot on every 401/403, so the
  // legitimate free quota got eaten before the model gate ever ran.
  let body: EnhanceRequest | null = null;
  try {
    body = (await req.json()) as EnhanceRequest;
  } catch {
    return jsonError('Invalid JSON body.');
  }
  if (!body || typeof body.prompt !== 'string' || !body.prompt.trim()) {
    return jsonError('Field "prompt" is required.');
  }
  if (body.prompt.length > MAX_INPUT_CHARS) {
    return jsonError(`Prompt too long (max ${MAX_INPUT_CHARS} chars).`);
  }

  const gate = await enforceModelGate(body.model);
  if (gate.response) return gate.response;

  let plan: Plan = 'free';
  if (user) {
    // Authenticated: per-user plan-based limits
    const usageResult = await Promise.all([
      getUserPlan(Number(user.id)),
      getTokenUsage(Number(user.id)),
    ]);
    plan = usageResult[0];
    const usage = usageResult[1];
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
      // S5: quota_exceeded — funnel signal for the conversion team.
      void import('@/lib/observability').then(({ capture }) =>
        capture('quota_exceeded', {
          kind: 'token',
          plan,
          used: usage.used,
          limit: usage.quota,
          user_id: user.id,
        }),
      );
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
    // Critical #4: enforce per-plan daily call limit (free=15, pro=300,
    // team=2000). Both the token cap and the daily cap are evaluated
    // before the LLM call so the caller gets a clean 429.
    const daily = await tryConsumeDailyCall(Number(user.id), plan);
    if (!daily.ok) {
      // S5: daily quota exceeded — high-intent upgrade signal.
      void import('@/lib/observability').then(({ capture }) =>
        capture('quota_exceeded', {
          kind: 'daily',
          plan,
          used: daily.used,
          limit: daily.limit,
          user_id: user.id,
        }),
      );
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
    // Anonymous: per-IP rate limit
    const clientId = getClientId(req.headers);
    const rl = await rateLimit({
      identifier: clientId,
      limit: 15,
      windowSec: 86_400,
    });
    if (!rl.success) {
      return NextResponse.json(
        {
          error: 'rate_limited',
          message: `Bạn đã dùng hết lượt miễn phí hôm nay (15). Đăng ký tài khoản để có quota theo tháng.`,
          resetInSec: rl.resetInSec,
          upgradeUrl: '/signup',
        },
        { status: 429, headers: { 'Retry-After': String(rl.resetInSec) } },
      );
    }
  }

  // Plan-based model gate — free users can only use gemini-flash
  body.model = gate.model; // use the resolved model for the rest of the request

  // 3. Sensitive data warning (non-blocking)
  const sensitive = detectSensitive(body.prompt);

  // 4. Cache check
  const cacheK = await cacheKey({
    prompt: body.prompt,
    model: body.model ?? (process.env.DEFAULT_MODEL || 'claude-haiku'),
    framework: body.framework ?? DEFAULT_FRAMEWORK,
    granularity: body.granularity ?? DEFAULT_GRANULARITY,
    language: body.language ?? DEFAULT_LANGUAGE,
    outputFormat: body.outputFormat ?? 'markdown',
    persona: body.persona ?? 'general',
  });
  const cached = await getCached<EnhanceResponse>(cacheK);
  if (cached) {
    return NextResponse.json(cached, {
      headers: {
        'X-Cache': 'HIT',
        ...(user ? {} : { 'X-RateLimit-Remaining': '15' }),
      },
    });
  }

  // 5. Build prompts
  const system = buildEnhanceSystemPrompt(
    body.framework ?? DEFAULT_FRAMEWORK,
    body.granularity ?? DEFAULT_GRANULARITY,
    body.language ?? DEFAULT_LANGUAGE,
    body.outputFormat ?? 'markdown',
    body.persona ?? 'general',
  );
  const userMsg = buildEnhanceUserPrompt(body.prompt);

  // 6. Call LLM. M5 (observability): fire enhance_started before the call
  // so funnel analysis can compute drop-off between start and completion.
  const enhanceStart = Date.now();
  // Lazy import so the SDK cost isn't paid on every cold start when
  // no env keys are set (the wrapper no-ops in that case).
  void import('@/lib/observability').then(({ capture }) =>
    capture('enhance_started', {
      framework: body.framework ?? DEFAULT_FRAMEWORK,
      model: body.model ?? 'gemini-flash',
      user_id: user?.id ?? null,
    }),
  );
  let result;
  try {
    result = await callWithFallback({
      system,
      user: userMsg,
      preferredModel: body.model,
      maxOutputTokens: maxOutputTokens(plan),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    // M5: enhance_failed at the LLM stage. Reference msg here (it's
    // only in scope inside the catch block) and the model that was
    // requested — `result` isn't defined yet at this point.
    void import('@/lib/observability').then(({ capture }) =>
      capture('enhance_failed', {
        stage: 'llm',
        model: body.model ?? 'gemini-flash',
        user_id: user?.id ?? null,
        message: msg,
      }),
    );
    return NextResponse.json(
      { error: 'ai_failed', message: `AI provider failed: ${msg}` },
      { status: 502 },
    );
  }

  // 7. Parse model output
  let parsed;
  try {
    parsed = parseEnhanceResponse(result.text);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Parse error';
    // Critical #7: the model already billed us for the tokens even if we
    // couldn't parse the response. Charge the user so the LLM spend is
    // recovered instead of leaking as revenue loss. Without this, a
    // user could intentionally send garbage that triggers parse failures
    // and we eat the cost.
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
      await tryConsumeTokens(Number(user.id), totalTokens);
    }
    return NextResponse.json(
      { error: 'parse_failed', message: msg, raw: result.text.slice(0, 500) },
      { status: 502 },
    );
  }

  const response: EnhanceResponse = {
    original: body.prompt,
    enhanced: parsed.enhanced,
    changes: parsed.changes,
    quality: parsed.quality,
    model: (result.model ?? 'gemini-flash') as EnhanceResponse['model'],
    tokensUsed: result.inputTokens + result.outputTokens,
    framework: body.framework ?? DEFAULT_FRAMEWORK,
    createdAt: new Date().toISOString(),
  };

  // 7.5 Fire-and-forget ledger write — feeds weekly digest "tokens used this
  // week" + future "hours saved" telemetry. Never blocks the enhance response.
  if (user) {
    const uid = Number(user.id);
    const eventId = cryptoRandomId();
    const model = String(result.model ?? 'gemini-flash');
    const framework = String(body.framework ?? DEFAULT_FRAMEWORK);
    const language = String(body.language ?? DEFAULT_LANGUAGE);
    void Promise.all([
      import('drizzle-orm'),
      import('@/lib/drizzle'),
      import('@/lib/drizzle/schema.sqlite'),
    ]).then(([{ sql: drizzleSql }, { getSqliteClient }, { enhanceEvents }]) => {
      getSqliteClient()
        .insert(enhanceEvents)
        .values({
          id: eventId,
          userId: String(uid),
          tokensIn: result.inputTokens,
          tokensOut: result.outputTokens,
          model,
          framework,
          language,
          createdAt: drizzleSql`datetime('now')`,
        })
        .catch((err: unknown) => console.error('[enhance_events] write failed:', err));
    });

    // S5 (analytics): enhance_completed — fired on the success path,
    // after the LLM call returns, the response is built, and the
    // ledger write is queued. Latency (ms) is captured for p50/p95
    // SLO dashboards.
    void import('@/lib/observability').then(({ capture }) =>
      capture('enhance_completed', {
        framework: body.framework ?? DEFAULT_FRAMEWORK,
        model: result.model ?? 'gemini-flash',
        tokens_in: result.inputTokens,
        tokens_out: result.outputTokens,
        ms: Date.now() - enhanceStart,
        cached: false,
        user_id: user.id,
      }),
    );
  }

  // 8. Consume tokens for authenticated users. Cache HIT path doesn't consume.
  let tokenHeaders: Record<string, string> = {};
  let tokenOverage = false;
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
    // High #6: the pre-LLM snapshot at the top of the handler can race
    // with another concurrent call — both pass the check at e.g. 49,500
    // tokens, but the conditional UPDATE in tryConsumeTokens (now atomic)
    // rejects the second. Without honoring consume.ok, the user got the
    // result "for free" anyway. Flag it via X-Token-Overage.
    if (!consume.ok) tokenOverage = true;
    tokenHeaders = {
      'X-Token-Used': String(consume.usage.used),
      'X-Token-Quota': String(consume.usage.quota),
      'X-Token-Remaining': String(consume.usage.remaining),
      ...(consume.usage.unlimited ? { 'X-Token-Unlimited': '1' } : {}),
      ...(tokenOverage ? { 'X-Token-Overage': '1' } : {}),
    };
  }

  await setCached(cacheK, response);

  // S5 (analytics): enhance_completed for anonymous users. The
  // authenticated path already emitted this from inside the
  // if (user) block above; anon users need their own event for the
  // funnel (visit → enhance → signup) to compute correctly.
  if (!user) {
    void import('@/lib/observability').then(({ capture }) =>
      capture('enhance_completed', {
        framework: body.framework ?? DEFAULT_FRAMEWORK,
        model: result.model ?? 'gemini-flash',
        tokens_in: result.inputTokens,
        tokens_out: result.outputTokens,
        ms: Date.now() - enhanceStart,
        cached: false,
        user_id: null,
      }),
    );
  }

  return NextResponse.json(response, {
    headers: {
      'X-Cache': 'MISS',
      ...tokenHeaders,
      ...(sensitive.length ? { 'X-Sensitive-Warning': '1' } : {}),
    },
  });
}

// Cheap health check
export async function GET() {
  return NextResponse.json({
    status: 'ok',
    endpoint: 'enhance',
    timestamp: new Date().toISOString(),
  });
}