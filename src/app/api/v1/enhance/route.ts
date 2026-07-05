import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { callWithFallback } from '@/lib/ai/provider';
import {
  buildEnhanceSystemPrompt,
  buildEnhanceUserPrompt,
  parseEnhanceResponse,
} from '@/lib/prompts/enhance-system';
import { validateApiKey } from '@/lib/api-keys';

/** Public API for the v1 surface — auth via Bearer API key. */

const Schema = z.object({
  prompt: z.string().min(1).max(4000),
  model: z.string().optional(),
  framework: z.enum(['costar', 'crispe', 'risen', 'ape', 'auto']).default('auto'),
  language: z.enum(['vi', 'en']).default('en'),
  granularity: z.enum(['minimal', 'moderate', 'rewrite']).default('moderate'),
});

async function authenticate(req: NextRequest): Promise<{ userId: number } | NextResponse> {
  const auth = req.headers.get('authorization') || '';
  const m = auth.match(/^Bearer\s+(po_live_[A-Za-z0-9_-]+)$/);
  if (!m) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Provide Authorization: Bearer po_live_xxx' },
      { status: 401 },
    );
  }
  const result = await validateApiKey(m[1]);
  if (!result) {
    return NextResponse.json(
      { error: 'invalid_key', message: 'API key không hợp lệ hoặc đã bị thu hồi.' },
      { status: 401 },
    );
  }
  return { userId: result.userId };
}

export async function POST(req: NextRequest) {
  const auth = await authenticate(req);
  if (auth instanceof NextResponse) return auth;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'validation',
        issues: parsed.error.issues.map((i) => ({ path: i.path, msg: i.message })),
      },
      { status: 400 },
    );
  }

  const system = buildEnhanceSystemPrompt(
    parsed.data.framework,
    parsed.data.granularity,
    parsed.data.language,
    'markdown',
    'general',
  );
  const userMsg = buildEnhanceUserPrompt(parsed.data.prompt);

  try {
    const result = await callWithFallback({
      system,
      user: userMsg,
      preferredModel: parsed.data.model as never,
    });
    const parsed_ = parseEnhanceResponse(result.text);
    return NextResponse.json({
      enhanced: parsed_.enhanced,
      changes: parsed_.changes,
      quality: parsed_.quality,
      model: result.model,
      tokens: { input: result.inputTokens, output: result.outputTokens },
    });
  } catch (err) {
    return NextResponse.json(
      { error: 'ai_failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 502 },
    );
  }
}
