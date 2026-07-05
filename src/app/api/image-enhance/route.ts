import { NextResponse, type NextRequest } from 'next/server';
import { callWithFallback } from '@/lib/ai/provider';
import { buildImageSystemPrompt } from '@/lib/prompts/image-system';
import { getClientId, rateLimit } from '@/lib/ratelimit';
import { estimateTokens } from '@/lib/utils';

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
  const clientId = getClientId(req.headers);
  const rl = await rateLimit({
    identifier: `image:${clientId}`,
    limit: 30,
    windowSec: 86_400,
  });
  if (!rl.success) {
    return NextResponse.json({ error: 'rate_limited', message: 'Hết lượt image.' }, { status: 429 });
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

  const lang = body.language ?? 'vi';
  const system = buildImageSystemPrompt(lang);
  const userMsg = `User prompt:\n---\n${body.prompt}\n---\nReturn the JSON.`;

  try {
    const result = await callWithFallback({
      system,
      user: userMsg,
      preferredModel: undefined,
    });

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
      tokensUsed: result.inputTokens + result.outputTokens + estimateTokens(body.prompt, lang),
    };
    return NextResponse.json(response);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ai_failed';
    return NextResponse.json({ error: 'ai_failed', message: msg }, { status: 502 });
  }
}
