import { NextResponse, type NextRequest } from 'next/server';
import { callWithFallback } from '@/lib/ai/provider';
import {
  buildMetadataSystemPrompt,
  buildMetadataUserPrompt,
  parseMetadataResponse,
} from '@/lib/prompts/metadata-system';
import { cacheKey, getCached, setCached } from '@/lib/cache';
import { detectSensitive, getClientId, rateLimit } from '@/lib/ratelimit';
import { dataGetUser } from '@/lib/data';
import { getTokenUsage, tryConsumeTokens } from '@/lib/subscriptions';
import type { Language } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 30;

const DEFAULT_LANGUAGE: Language = 'vi';
const MAX_INPUT_CHARS = 4_000;

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: NextRequest) {
  // 1. Auth — only logged-in sellers can generate metadata
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập để sử dụng AI gợi ý metadata.' },
      { status: 401 },
    );
  }

  // 2. Rate limit (per IP) — same budget as enhance since it's similar cost
  const clientId = getClientId(req.headers);
  const rl = await rateLimit({
    identifier: `metadata:${clientId}`,
    limit: 15,
    windowSec: 86_400,
  });
  if (!rl.success) {
    return NextResponse.json(
      {
        error: 'rate_limited',
        message: `Bạn đã dùng hết lượt miễn phí hôm nay. Thử lại sau ${Math.ceil(rl.resetInSec / 3600)} giờ.`,
        resetInSec: rl.resetInSec,
      },
      { status: 429, headers: { 'Retry-After': String(rl.resetInSec) } },
    );
  }

  // 3. Parse body
  let body: { prompt?: string; language?: Language };
  try {
    body = (await req.json()) as { prompt?: string; language?: Language };
  } catch {
    return jsonError('Invalid JSON body.');
  }

  if (!body || typeof body.prompt !== 'string' || !body.prompt.trim()) {
    return jsonError('Field "prompt" is required.');
  }
  if (body.prompt.length > MAX_INPUT_CHARS) {
    return jsonError(`Prompt too long (max ${MAX_INPUT_CHARS} chars).`);
  }

  const language: Language = body.language === 'en' ? 'en' : DEFAULT_LANGUAGE;

  // 4. Sensitive-data scan (non-blocking)
  const sensitive = detectSensitive(body.prompt);

  // 5. Cache check
  const cacheK = await cacheKey({
    prompt: body.prompt,
    model: 'metadata',
    framework: 'metadata',
    granularity: 'metadata',
    language,
    outputFormat: 'metadata',
    persona: 'metadata',
  });
  const cached = getCached(cacheK);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true }, {
      headers: {
        'X-Cache': 'HIT',
        'X-RateLimit-Remaining': String(rl.remaining),
      },
    });
  }

  // 6. Build prompts
  const system = buildMetadataSystemPrompt(language);
  const userMsg = buildMetadataUserPrompt(body.prompt);

  // 7. Call LLM
  let result;
  try {
    result = await callWithFallback({ system, user: userMsg });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { error: 'ai_failed', message: `AI provider failed: ${msg}` },
      { status: 502 },
    );
  }

  // 8. Parse model output
  let parsed;
  try {
    parsed = parseMetadataResponse(result.text);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Parse error';
    return NextResponse.json(
      { error: 'parse_failed', message: msg, raw: result.text.slice(0, 500) },
      { status: 502 },
    );
  }

  const response = {
    ...parsed,
    tokensUsed: result.inputTokens + result.outputTokens,
    createdAt: new Date().toISOString(),
  };

  setCached(cacheK, response);

  // Consume tokens for the authenticated user
  const totalTokens = result.inputTokens + result.outputTokens;
  const consume = await tryConsumeTokens(Number(user.id), totalTokens);

  return NextResponse.json(response, {
    headers: {
      'X-Cache': 'MISS',
      'X-Token-Used': String(consume.usage.used),
      'X-Token-Quota': String(consume.usage.quota),
      'X-Token-Remaining': String(consume.usage.remaining),
      ...(sensitive.length ? { 'X-Sensitive-Warning': '1' } : {}),
    },
  });
}