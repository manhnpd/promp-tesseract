/**
 * Streaming variant of /api/enhance. Returns Server-Sent Events so the
 * UI can show progressive output for long responses. Same body shape
 * and auth/quota/cache contract as the buffered route.
 *
 * Event protocol:
 *   event: meta
 *   data: {"model":"gemini-flash","cached":false}
 *
 *   event: chunk
 *   data: {"text":"partial json"}
 *
 *   event: done
 *   data: {"full":"...","tokens":1234,"model":"gemini-flash"}
 *
 *   event: error
 *   data: {"message":"ai_failed: ..."}
 */

import type { NextRequest } from 'next/server';
import { streamWithFallback } from '@/lib/ai/stream';
import {
  buildEnhanceSystemPrompt,
  buildEnhanceUserPrompt,
  parseEnhanceResponse,
} from '@/lib/prompts/enhance-system';
import { setCached } from '@/lib/cache';
import type { EnhanceRequest, EnhanceResponse } from '@/lib/types';
import { tryConsumeDailyTokens, tryConsumeTokens } from '@/lib/repos/subscriptions';
import {
  DEFAULT_FRAMEWORK,
  DEFAULT_GRANULARITY,
  DEFAULT_LANGUAGE,
  MAX_INPUT_CHARS,
  checkCachedResponse,
  runEnhancePreflight,
} from '@/lib/enhance/pipeline';

export const runtime = 'nodejs';
// Streaming connections need a higher timeout than the buffered route — the
// buffered one has maxDuration=30; bump to 60 to let longer prompts complete.
export const maxDuration = 60;

/**
 * SSE event emitter. Encodes one event as
 *   event: <name>\n
 *   data: <json>\n\n
 */
function sse(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(req: NextRequest) {
  // Parse body.
  let body: EnhanceRequest | null = null;
  try {
    body = (await req.json()) as EnhanceRequest;
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON body.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    );
  }
  if (!body || typeof body.prompt !== 'string' || !body.prompt.trim()) {
    return new Response(
      JSON.stringify({ error: 'Field "prompt" is required.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    );
  }
  if (body.prompt.length > MAX_INPUT_CHARS) {
    return new Response(
      JSON.stringify({ error: `Prompt too long (max ${MAX_INPUT_CHARS} chars).` }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    );
  }

  // Pre-flight (auth, quota, cache, model gate).
  const pre = await runEnhancePreflight({ body, headers: req.headers });
  if (!pre.ok) {
    return new Response(JSON.stringify(pre.body), {
      status: pre.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const resolvedBody = pre.body;
  const cacheKeyStr = pre.cacheKey;
  const sensitiveHeaders: Record<string, string> = pre.sensitive.length
    ? { 'X-Sensitive-Warning': '1' }
    : {};

  // Cache hit — emit the full response as a single SSE event (no
  // streaming, no token consumption).
  const cached = await checkCachedResponse(cacheKeyStr);
  if (cached) {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(sse('meta', { model: cached.model, cached: true }));
        // One chunk containing the full parsed response — preserves
        // the SSE contract but skips per-token iteration.
        controller.enqueue(sse('chunk', { text: cached.enhanced }));
        controller.enqueue(
          sse('done', {
            full: cached,
            tokens: cached.tokensUsed,
            model: cached.model,
            cached: true,
          }),
        );
        controller.close();
      },
    });
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'X-Cache': 'HIT',
        ...sensitiveHeaders,
      },
    });
  }

  // Build prompts.
  const system = buildEnhanceSystemPrompt(
    resolvedBody.framework ?? DEFAULT_FRAMEWORK,
    resolvedBody.granularity ?? DEFAULT_GRANULARITY,
    resolvedBody.language ?? DEFAULT_LANGUAGE,
    resolvedBody.outputFormat ?? 'markdown',
    resolvedBody.persona ?? 'general',
  );
  const userMsg = buildEnhanceUserPrompt(resolvedBody.prompt);

  // Stream the LLM. Chunks are emitted as `chunk` events; the final
  // `done` event is emitted after the stream finishes, the response
  // is parsed, and tokens are consumed.
  const encoder = new TextEncoder();
  let finalResult: { text: string; inputTokens: number; outputTokens: number; model: string } | null = null;
  // streamError is captured here for diagnostic logging — the SSE
  // protocol itself signals errors through `event: error` events.
  let streamError: { status: number; body: unknown } | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(sse('meta', { model: pre.resolvedModel, cached: false }));
      try {
        finalResult = await streamWithFallback({
          system,
          user: userMsg,
          preferredModel: resolvedBody.model,
          maxOutputTokens: pre.maxOutputTokens,
          onChunk: (chunk) => {
            controller.enqueue(sse('chunk', { text: chunk }));
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        controller.enqueue(sse('error', { message: `ai_failed: ${msg}` }));
        streamError = { status: 502, body: { error: 'ai_failed', message: msg } };
        controller.close();
        return;
      }

      // Parse the assembled response.
      let parsed;
      try {
        parsed = parseEnhanceResponse(finalResult.text);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Parse error';
        // Bill the tokens even on parse failure — same policy as the
        // buffered route.
        if (pre.user) {
          const totalTokens = finalResult.inputTokens + finalResult.outputTokens;
          await tryConsumeDailyTokens(Number(pre.user.id), totalTokens, pre.plan);
          await tryConsumeTokens(Number(pre.user.id), totalTokens);
        }
        controller.enqueue(sse('error', { message: `parse_failed: ${msg}` }));
        streamError = { status: 502, body: { error: 'parse_failed', message: msg } };
        controller.close();
        return;
      }

      // Consume tokens for authenticated users (end-of-stream, not per chunk).
      let tokenUsage: Record<string, string> = {};
      if (pre.user) {
        const totalTokens = finalResult.inputTokens + finalResult.outputTokens;
        const dailyConsume = await tryConsumeDailyTokens(
          Number(pre.user.id),
          totalTokens,
          pre.plan,
        );
        if (!dailyConsume.ok) {
          controller.enqueue(
            sse('error', { message: 'daily_token_limit_exceeded' }),
          );
          streamError = {
            status: 429,
            body: {
              error: 'daily_token_limit_exceeded',
              limit: dailyConsume.usage.dailyTokenCap,
              used: dailyConsume.usage.dailyTokensUsed,
              resetAt: dailyConsume.usage.dailyTokensResetAt,
            },
          };
          controller.close();
          return;
        }
        const consume = await tryConsumeTokens(Number(pre.user.id), totalTokens);
        // Token headers can't be attached to an SSE response once the
        // stream has started, but we still call tryConsumeTokens so
        // the user's monthly quota is decremented.
        void consume;
      }

      // Persist to cache.
      const response: EnhanceResponse = {
        original: resolvedBody.prompt,
        enhanced: parsed.enhanced,
        changes: parsed.changes,
        quality: parsed.quality,
        model: (finalResult.model ?? pre.resolvedModel ?? 'gemini-flash') as EnhanceResponse['model'],
        tokensUsed: finalResult.inputTokens + finalResult.outputTokens,
        framework: resolvedBody.framework ?? DEFAULT_FRAMEWORK,
        createdAt: new Date().toISOString(),
      };
      await setCached(cacheKeyStr, response);

      controller.enqueue(
        sse('done', {
          full: response,
          tokens: response.tokensUsed,
          model: response.model,
          cached: false,
        }),
      );
      controller.close();
    },
  });

  // We can't set headers after the stream starts, so attach the
  // X-Cache/X-Sensitive hints now. The actual error status code is
  // communicated through SSE error events when the stream fails
  // (browsers can't change the HTTP status mid-stream).
  void encoder;
  void streamError;

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Cache': 'MISS',
      ...sensitiveHeaders,
    },
  });
}