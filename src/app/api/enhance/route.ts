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

export const runtime = 'nodejs';
export const maxDuration = 30;

const DEFAULT_FRAMEWORK = 'auto' as const;
const DEFAULT_LANGUAGE = 'vi' as const;
const DEFAULT_GRANULARITY = 'moderate' as const;
const MAX_INPUT_CHARS = 4_000;

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: NextRequest) {
  // 1. Rate limiting
  const clientId = getClientId(req.headers);
  const rl = await rateLimit({
    identifier: clientId,
    limit: 15,        // 15 enhancements / window
    windowSec: 86_400, // 24h
  });
  if (!rl.success) {
    return NextResponse.json(
      {
        error: 'rate_limited',
        message: `Bạn đã dùng hết lượt miễn phí hôm nay (${process.env.NODE_ENV === 'production' ? '15' : '15'}). Thử lại sau ${Math.ceil(rl.resetInSec / 3600)} giờ.`,
        resetInSec: rl.resetInSec,
      },
      { status: 429, headers: { 'Retry-After': String(rl.resetInSec) } },
    );
  }

  // 2. Parse body
  let body: EnhanceRequest;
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

  // 3. Sensitive data warning (non-blocking — just a header flag)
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
  const cached = getCached(cacheK);
  if (cached) {
    return NextResponse.json(cached, {
      headers: {
        'X-Cache': 'HIT',
        'X-RateLimit-Remaining': String(rl.remaining),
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

  // 6. Call LLM
  let result;
  try {
    result = await callWithFallback({
      system,
      user: userMsg,
      preferredModel: body.model,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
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

  setCached(cacheK, response);

  return NextResponse.json(response, {
    headers: {
      'X-Cache': 'MISS',
      'X-RateLimit-Remaining': String(rl.remaining),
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
