import { NextResponse, type NextRequest } from 'next/server';
import { callWithFallback } from '@/lib/ai/provider';
import { buildChainSystemPrompt } from '@/lib/prompts/chain-system';
import { getClientId, rateLimit } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const clientId = getClientId(req.headers);
  const rl = await rateLimit({
    identifier: `chain:${clientId}`,
    limit: 20,
    windowSec: 86_400,
  });
  if (!rl.success) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let body: { prompt?: string; language?: 'vi' | 'en' } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  if (!body.prompt?.trim()) {
    return NextResponse.json({ error: 'prompt_required' }, { status: 400 });
  }

  const lang = body.language ?? 'vi';
  const system = buildChainSystemPrompt(lang);
  const userMsg = `Prompt to decompose:\n---\n${body.prompt}\n---\nReturn the JSON.`;

  try {
    const result = await callWithFallback({ system, user: userMsg, preferredModel: undefined });
    let text = result.text.trim();
    if (text.startsWith('```')) {
      text = text.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
    }
    const obj = JSON.parse(text);
    return NextResponse.json({
      reasoning: String(obj.reasoning ?? ''),
      steps: Array.isArray(obj.steps) ? obj.steps : [],
      model: result.model,
      tokensUsed: result.inputTokens + result.outputTokens,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ai_failed';
    return NextResponse.json({ error: 'ai_failed', message: msg }, { status: 502 });
  }
}
