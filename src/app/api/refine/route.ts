import { NextResponse, type NextRequest } from 'next/server';
import { RefineSchema } from '@/lib/schemas';
import { callWithFallback } from '@/lib/ai/provider';
import {
  buildRefineSystemPrompt,
  buildRefineUserPrompt,
  parseRefineResponse,
} from '@/lib/prompts/refine-system';
import { getClientId, rateLimit } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const clientId = getClientId(req.headers);
  const rl = await rateLimit({
    identifier: `refine:${clientId}`,
    limit: 30,
    windowSec: 86_400,
  });
  if (!rl.success) {
    return NextResponse.json(
      { error: 'rate_limited', message: 'Bạn đã dùng hết lượt refine hôm nay.' },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = RefineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  const system = buildRefineSystemPrompt(parsed.data.language);
  const userMsg = buildRefineUserPrompt(parsed.data);

  try {
    const result = await callWithFallback({
      system,
      user: userMsg,
      preferredModel: (parsed.data.model as never) ?? undefined,
    });
    const refined = parseRefineResponse(result.text);
    return NextResponse.json({
      ...refined,
      model: result.model,
      tokensUsed: result.inputTokens + result.outputTokens,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { error: 'ai_failed', message: msg },
      { status: 502 },
    );
  }
}
