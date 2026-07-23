import type { AIModel } from '@/lib/types';
import { callClaude, type ClaudeResult } from './claude';
import { callOpenAI, type OpenAIResult } from './openai';
import { callGemini, type GeminiResult } from './gemini';

export interface CallOptions {
  system: string;
  user: string;
  preferredModel?: AIModel;
  maxOutputTokens?: number;
}

export interface CallResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  model: AIModel | string;
}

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

/** Detect transient errors that warrant trying the next provider. */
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
    // Gemini ran out of output tokens mid-generation; lite model may handle it.
    lower.includes('truncated_max_tokens')
  );
}

function isNonRecoverable(message: string): boolean {
  // Things like invalid input, schema error, etc. shouldn't trigger fallback
  if (!message) return false;
  const lower = message.toLowerCase();
  return lower.includes('input') || lower.includes('invalid') || lower.includes('schema');
}

async function invoke(
  model: AIModel,
  opts: CallOptions,
): Promise<CallResult> {
  const msg = { system: opts.system, user: opts.user };
  const maxOutputTokens = Math.max(1, Math.floor(opts.maxOutputTokens ?? 1_000));
  if (model === 'claude-haiku') {
    const r: ClaudeResult = await callClaude(msg, model, maxOutputTokens);
    return { ...r, model };
  }
  if (model === 'gpt-4o-mini') {
    const r: OpenAIResult = await callOpenAI(msg, model, maxOutputTokens);
    return { ...r, model };
  }
  const r: GeminiResult = await callGemini(msg, model, maxOutputTokens);
  // Gemini may return a model ID like "gemini-2.5-flash-lite" — normalize to our enum
  if (r.model.includes('lite') || r.model.includes('2-5')) return { ...r, model: 'gemini-flash' };
  return { ...r, model };
}

/**
 * Call the LLM with automatic fallback.
 *
 * Tries the preferred model first, then walks down FALLBACK_ORDER. Skips
 * providers that return retryable errors (429 / quota / 5xx / unavailable)
 * and surfaces everything else immediately (e.g. validation errors).
 */
export async function callWithFallback(opts: CallOptions): Promise<CallResult> {
  const preferred = opts.preferredModel ?? (process.env.DEFAULT_MODEL as AIModel) ?? 'gemini-flash';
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
      return await invoke(model, opts);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Critical #8: check retryable FIRST. A revoked Anthropic key returns
      // 'Invalid API Key' — which matches both isNonRecoverable ('invalid')
      // and isRetryable (Anthropic's overloaded response sometimes includes
      // '429' as a substring). With the old order, isNonRecoverable fired
      // first and threw 502 before the fallback to OpenAI/Gemini could run.
      if (isRetryable(msg)) continue;
      // Clearly non-recoverable (schema error, malformed input) — throw.
      if (isNonRecoverable(msg)) throw err;
      // Ambiguous: bubble up so we don't silently retry something that
      // might be deterministic per provider.
      throw err;
    }
  }

  throw lastError ?? new Error('All AI providers failed or quota exhausted.');
}
