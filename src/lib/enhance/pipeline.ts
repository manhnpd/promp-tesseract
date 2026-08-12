/**
 * Shared pre-flight checks for the /api/enhance and /api/enhance/stream
 * routes. Performs steps 1–4 of the pipeline (caller identification,
 * body validation, model gate, quota + rate limit) and returns the
 * resolved model + plan so the caller can proceed with either a
 * buffered or streaming LLM call.
 *
 * The non-streaming route still does its own checks inline (too risky
 * to refactor for Phase E3); this module is consumed by the streaming
 * route as the single source of truth for the pre-LLM checks.
 */

import type { EnhanceRequest, EnhanceResponse } from '@/lib/types';
import type { Plan } from '@/lib/subscription-plans';
import {
  getTokenUsage,
  getUserPlan,
  maxOutputTokens,
  tryConsumeDailyCall,
} from '@/lib/repos/subscriptions';
import { enforceModelGate } from '@/lib/ai-gate';
import { detectSensitive, getClientId, rateLimit } from '@/lib/ratelimit';
import { dataGetUser } from '@/lib/data';
import { cacheKey, getCached } from '@/lib/cache';

export const DEFAULT_FRAMEWORK = 'auto' as const;
export const DEFAULT_LANGUAGE = 'vi' as const;
export const DEFAULT_GRANULARITY = 'moderate' as const;
export const MAX_INPUT_CHARS = 4_000;

export interface PreflightOk {
  ok: true;
  user: Awaited<ReturnType<typeof dataGetUser>>;
  plan: Plan;
  body: EnhanceRequest;
  sensitive: Array<{ type: string; match: string; masked: string }>;
  cacheKey: string;
  maxOutputTokens: number;
  resolvedModel: EnhanceRequest['model'];
}

export interface PreflightError {
  ok: false;
  status: number;
  body: unknown;
}

export type PreflightResult = PreflightOk | PreflightError;

export interface PreflightOptions {
  /** Raw request body parsed as JSON. */
  body: EnhanceRequest | null;
  /** NextRequest headers (used for IP-based rate limiting). */
  headers: Headers;
}

/**
 * Run the pre-LLM pipeline checks. Returns either the inputs the
 * route needs to start the LLM call, or a structured error response
 * (caller can short-circuit with `return NextResponse.json(...)`).
 */
export async function runEnhancePreflight(
  opts: PreflightOptions,
): Promise<PreflightResult> {
  const body = opts.body;
  if (!body || typeof body.prompt !== 'string' || !body.prompt.trim()) {
    return { ok: false, status: 400, body: { error: 'Field "prompt" is required.' } };
  }
  if (body.prompt.length > MAX_INPUT_CHARS) {
    return {
      ok: false,
      status: 400,
      body: { error: `Prompt too long (max ${MAX_INPUT_CHARS} chars).` },
    };
  }

  const gate = await enforceModelGate(body.model);
  if (gate.response) {
    return {
      ok: false,
      status: gate.response.status,
      body: await gate.response.json().catch(() => ({})),
    };
  }

  const user = await dataGetUser();
  let plan: Plan = 'free';
  if (user) {
    const [resolvedPlan, usage] = await Promise.all([
      getUserPlan(Number(user.id)),
      getTokenUsage(Number(user.id)),
    ]);
    plan = resolvedPlan;
    if (usage.dailyExceeded) {
      return {
        ok: false,
        status: 429,
        body: {
          error: 'daily_token_limit_exceeded',
          message: 'Đã đạt giới hạn token hàng ngày. Vui lòng quay lại vào ngày mai.',
          limit: usage.dailyTokenCap,
          used: usage.dailyTokensUsed,
          resetAt: usage.dailyTokensResetAt,
        },
      };
    }
    if (usage.exceeded) {
      return {
        ok: false,
        status: 429,
        body: {
          error: 'token_quota_exceeded',
          message: `Bạn đã dùng hết ${usage.quota.toLocaleString('vi-VN')} token trong tháng này. Nâng cấp Pro để tiếp tục.`,
          resetAt: usage.resetAt,
          upgradeUrl: '/pricing',
        },
      };
    }
    const daily = await tryConsumeDailyCall(Number(user.id), plan);
    if (!daily.ok) {
      return {
        ok: false,
        status: 429,
        body: {
          error: 'daily_limit_exceeded',
          message: `Bạn đã dùng hết ${daily.limit.toLocaleString('vi-VN')} lượt hôm nay. Nâng cấp Pro để tăng quota.`,
          limit: daily.limit,
          used: daily.used,
          upgradeUrl: '/pricing',
        },
      };
    }
  } else {
    const clientId = getClientId(opts.headers);
    const rl = await rateLimit({
      identifier: clientId,
      limit: 15,
      windowSec: 86_400,
    });
    if (!rl.success) {
      return {
        ok: false,
        status: 429,
        body: {
          error: 'rate_limited',
          message: `Bạn đã dùng hết lượt miễn phí hôm nay (15). Đăng ký tài khoản để có quota theo tháng.`,
          resetInSec: rl.resetInSec,
          upgradeUrl: '/signup',
        },
      };
    }
  }

  const sensitive = detectSensitive(body.prompt);
  const cacheK = await cacheKey({
    prompt: body.prompt,
    model: gate.model,
    framework: body.framework ?? DEFAULT_FRAMEWORK,
    granularity: body.granularity ?? DEFAULT_GRANULARITY,
    language: body.language ?? DEFAULT_LANGUAGE,
    outputFormat: body.outputFormat ?? 'markdown',
    persona: body.persona ?? 'general',
  });
  const cached = await getCached<EnhanceResponse>(cacheK);

  return {
    ok: true,
    user,
    plan,
    body: { ...body, model: gate.model },
    sensitive,
    cacheKey: cacheK,
    maxOutputTokens: maxOutputTokens(plan),
    resolvedModel: gate.model,
  };
}

export async function checkCachedResponse(cacheKey: string): Promise<EnhanceResponse | null> {
  return getCached<EnhanceResponse>(cacheKey);
}