import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { callWithFallback } from '@/lib/ai/provider';
import { enforceModelGate } from '@/lib/ai-gate';
import {
  buildEnhanceSystemPrompt,
  buildEnhanceUserPrompt,
  parseEnhanceResponse,
} from '@/lib/prompts/enhance-system';
import { validateApiKey } from '@/lib/repos/api-keys';
import type { AIModel, EnhanceResponse } from '@/lib/types';
import {
  getTokenUsage,
  getUserPlan,
  maxOutputTokens,
  tryConsumeDailyTokens,
  tryConsumeTokens,
} from '@/lib/repos/subscriptions';

/** Public API for the v1 surface — auth via X-API-Key (Bearer kept for compatibility). */

const Schema = z.object({
  prompt: z.string().min(1).max(4000),
  model: z.enum(['claude-haiku', 'gpt-4o-mini', 'gemini-flash']).optional(),
  framework: z.enum(['costar', 'crispe', 'risen', 'ape', 'auto']).default('auto'),
  language: z.enum(['vi', 'en']).default('en'),
  granularity: z.enum(['minimal', 'moderate', 'rewrite']).default('moderate'),
  outputFormat: z
    .enum(['paragraph', 'bullet', 'numbered', 'table', 'json', 'code', 'markdown'])
    .default('markdown'),
  persona: z
    .enum(['general', 'expert', 'teacher', 'developer', 'marketer', 'analyst', 'creative', 'support'])
    .default('general'),
});

async function authenticate(req: NextRequest): Promise<{ userId: number } | NextResponse> {
  const headerKey = req.headers.get('x-api-key')?.trim();
  const authorization = req.headers.get('authorization') ?? '';
  const bearerKey = authorization.match(/^Bearer\s+(po_live_[A-Za-z0-9_-]+)$/)?.[1];
  const apiKey = headerKey || bearerKey;

  if (!apiKey || !/^po_live_[A-Za-z0-9_-]+$/.test(apiKey)) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Provide a valid X-API-Key header.' },
      { status: 401 },
    );
  }

  const result = await validateApiKey(apiKey);
  if (!result) {
    return NextResponse.json(
      { error: 'invalid_key', message: 'API key không hợp lệ hoặc đã bị thu hồi.' },
      { status: 401 },
    );
  }
  return { userId: result.userId };
}

/** Cheap health check; intentionally does not authenticate or access the database. */
export function GET() {
  return NextResponse.json({
    status: 'ok',
    endpoint: '/api/v1/enhance',
    timestamp: new Date().toISOString(),
  });
}

export async function POST(req: NextRequest) {
  const auth = await authenticate(req);
  if (auth instanceof NextResponse) return auth;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json', message: 'Request body must be valid JSON.' },
      { status: 400 },
    );
  }

  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'validation',
        message: 'Request body is invalid.',
        issues: parsed.error.issues.map((issue) => ({ path: issue.path, msg: issue.message })),
      },
      { status: 400 },
    );
  }

  const gate = await enforceModelGate(parsed.data.model, auth.userId);
  if (gate.response) return gate.response;

  const plan = await getUserPlan(auth.userId);
  const usage = await getTokenUsage(auth.userId);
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
        message: 'Đã đạt giới hạn token hàng tháng.',
        resetAt: usage.resetAt,
      },
      { status: 429 },
    );
  }

  const system = buildEnhanceSystemPrompt(
    parsed.data.framework,
    parsed.data.granularity,
    parsed.data.language,
    parsed.data.outputFormat,
    parsed.data.persona,
  );
  const userMsg = buildEnhanceUserPrompt(parsed.data.prompt);

  try {
    const result = await callWithFallback({
      system,
      user: userMsg,
      preferredModel: gate.model,
      maxOutputTokens: maxOutputTokens(plan),
    });
    const totalTokens = result.inputTokens + result.outputTokens;
    const dailyConsume = await tryConsumeDailyTokens(auth.userId, totalTokens, plan);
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
    await tryConsumeTokens(auth.userId, totalTokens);
    const enhanced = parseEnhanceResponse(result.text);
    const response: EnhanceResponse & {
      /** @deprecated Use tokensUsed. Retained for existing v1 clients. */
      tokens: { input: number; output: number };
    } = {
      original: parsed.data.prompt,
      enhanced: enhanced.enhanced,
      changes: enhanced.changes,
      quality: enhanced.quality,
      model: result.model as AIModel,
      tokensUsed: result.inputTokens + result.outputTokens,
      framework: parsed.data.framework,
      createdAt: new Date().toISOString(),
      tokens: { input: result.inputTokens, output: result.outputTokens },
    };
    return NextResponse.json(response);
  } catch (err) {
    return NextResponse.json(
      { error: 'ai_failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 502 },
    );
  }
}
