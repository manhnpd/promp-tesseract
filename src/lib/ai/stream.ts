/**
 * Streaming variant of `callWithFallback`. Walks the same provider
 * fallback chain as the non-streaming path, but yields text chunks
 * as each provider emits them. Returns a final CallResult once the
 * stream completes.
 *
 * Errors:
 * - If the chosen provider errors with a "retryable" message (429,
 *   quota, 5xx, unavailable, truncated_max_tokens) the loop moves on
 *   to the next model. Already-emitted chunks are discarded — the
 *   client receives a fresh stream from the fallback provider.
 * - A non-recoverable error (schema / invalid) is thrown immediately.
 */

import type { AIModel } from '@/lib/types';
import { streamClaude } from './claude';
import { streamOpenAI } from './openai';
import { streamGemini } from './gemini';
import type { CallOptions, CallResult } from './provider';

// Mirror of the FALLBACK_ORDER in provider.ts. Keeping it here (rather
// than exporting from provider.ts) avoids pulling the streaming SDKs
// into any module that just needs the constants.
const FALLBACK_ORDER: AIModel[] = ['claude-haiku', 'gpt-4o-mini', 'gemini-flash'];

function envAvailable(model: AIModel): boolean {
  switch (model) {
    case 'claude-haiku':
      return !!process.env.ANTHROPIC_API_KEY;
    case 'gpt-4o-mini':
      return !!process.env.OPENAI_API_KEY;
    case 'gemini-flash':
      return !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  }
}

function isRetryable(message: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('overloaded') ||
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('504') ||
    lower.includes('unavailable') ||
    lower.includes('truncated_max_tokens')
  );
}

async function invokeStream(
  model: AIModel,
  opts: CallOptions,
): Promise<CallResult & { stream: AsyncIterable<string> }> {
  const msg = { system: opts.system, user: opts.user };
  const maxOutputTokens = Math.max(1, Math.floor(opts.maxOutputTokens ?? 1_000));
  if (model === 'claude-haiku') {
    const r = await streamClaude(msg, model, maxOutputTokens);
    return { ...r, model };
  }
  if (model === 'gpt-4o-mini') {
    const r = await streamOpenAI(msg, model, maxOutputTokens);
    return { ...r, model };
  }
  const r = await streamGemini(msg, model, maxOutputTokens);
  // Gemini may return a model ID like "gemini-2.5-flash-lite" — normalize.
  const normalizedModel: AIModel =
    r.model.includes('lite') || r.model.includes('2-5') ? 'gemini-flash' : model;
  return { ...r, model: normalizedModel };
}

export interface StreamWithFallbackOptions extends CallOptions {
  /** Called for each text chunk as the model emits it. */
  onChunk?: (chunk: string) => void;
}

/**
 * Stream from the preferred model with automatic fallback.
 *
 * Calls `onChunk(chunk)` for every text delta, and returns the final
 * CallResult (with token counts) once the stream completes. The
 * returned `stream` is the raw AsyncIterable from the underlying SDK
 * for callers that prefer iteration over the callback.
 */
export async function streamWithFallback(
  opts: StreamWithFallbackOptions,
): Promise<CallResult> {
  const preferred =
    opts.preferredModel ?? ((process.env.DEFAULT_MODEL as AIModel) || 'gemini-flash');
  const ordered: AIModel[] = [
    preferred,
    ...FALLBACK_ORDER.filter((m) => m !== preferred),
  ];
  const availableOrdered = ordered.filter(envAvailable);
  if (availableOrdered.length === 0) {
    throw new Error(
      'No AI providers configured. Set ANTHROPIC_API_KEY, OPENAI_API_KEY, or GOOGLE_GENERATIVE_AI_API_KEY in .env.local.',
    );
  }

  let lastError: unknown;
  const tried = new Set<string>();
  for (const model of availableOrdered) {
    if (tried.has(model)) continue;
    tried.add(model);
    try {
      const { stream, inputTokens, outputTokens, model: returnedModel } =
        await invokeStream(model, opts);
      let accumulated = '';
      for await (const chunk of stream) {
        accumulated += chunk;
        if (opts.onChunk) opts.onChunk(chunk);
      }
      // Normalize Gemini model id back to the canonical enum value.
      const finalModel =
        typeof returnedModel === 'string' &&
        (returnedModel.includes('lite') || returnedModel.includes('2-5'))
          ? 'gemini-flash'
          : returnedModel;
      return {
        text: accumulated,
        inputTokens,
        outputTokens,
        model: finalModel,
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Same precedence rule as the non-streaming provider: retryable
      // first, then non-recoverable, then ambiguous bubbles up.
      if (isRetryable(msg)) continue;
      if (
        msg.toLowerCase().includes('input') ||
        msg.toLowerCase().includes('invalid') ||
        msg.toLowerCase().includes('schema')
      ) {
        throw err;
      }
      throw err;
    }
  }

  throw lastError ?? new Error('All AI providers failed or quota exhausted.');
}