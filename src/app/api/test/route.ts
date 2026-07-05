import { NextResponse, type NextRequest } from 'next/server';
import { callWithFallback } from '@/lib/ai/provider';
import type { TestRequest, TestResponse } from '@/lib/types';
import { getClientId, rateLimit } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_PROMPT_CHARS = 8_000;

export async function POST(req: NextRequest) {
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

  const start = Date.now();
  try {
    const result = await callWithFallback({
      system: 'You are a helpful assistant. Answer the user query directly and concisely.',
      user: body.prompt,
      preferredModel: body.model,
    });
    const response: TestResponse = {
      output: result.text,
      model: (result.model ?? 'gemini-flash') as TestResponse['model'],
      tokensUsed: result.inputTokens + result.outputTokens,
      durationMs: Date.now() - start,
    };
    return NextResponse.json(response);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: 'ai_failed', message: msg }, { status: 502 });
  }
}
