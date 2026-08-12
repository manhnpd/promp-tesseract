import OpenAI from 'openai';
import type { AIModel } from '@/lib/types';

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!client) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY not set');
    client = new OpenAI({ apiKey });
  }
  return client;
}

export interface OpenAIMessage {
  system: string;
  user: string;
}

export interface OpenAIResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export async function callOpenAI(
  msg: OpenAIMessage,
  model: AIModel = 'gpt-4o-mini',
  maxOutputTokens = 2_048,
): Promise<OpenAIResult> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('openai_unavailable');
  }
  const openai = getClient();
  const modelId =
    model === 'gpt-4o-mini' ? 'gpt-4o-mini' : 'gpt-4o-mini';

  const response = await openai.chat.completions.create({
    model: modelId,
    max_tokens: maxOutputTokens,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: msg.system },
      { role: 'user', content: msg.user },
    ],
  });

  const choice = response.choices[0];
  const text = choice?.message?.content ?? '';

  // Critical #6: when OpenAI hits max_tokens mid-generation, finish_reason
  // becomes 'length' and the JSON is truncated. Without this check the
  // route hands the half-built response to parseEnhanceResponse, which
  // throws on invalid JSON and surfaces 502 parse_failed to the user —
  // even though the other providers in FALLBACK_ORDER could have
  // succeeded. Throw a message containing 'truncated_max_tokens' so
  // provider.ts isRetryable() picks it up and tries the next model.
  if (choice?.finish_reason === 'length') {
    throw new Error('openai_response_truncated_max_tokens');
  }

  return {
    text,
    inputTokens: response.usage?.prompt_tokens ?? 0,
    outputTokens: response.usage?.completion_tokens ?? 0,
  };
}

/**
 * Streaming variant of callOpenAI — yields text chunks as the model
 * produces them. Used by the SSE endpoint.
 */
export interface OpenAIStreamResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export async function streamOpenAI(
  msg: OpenAIMessage,
  _model: AIModel = 'gpt-4o-mini',
  maxOutputTokens = 2_048,
): Promise<OpenAIStreamResult & { stream: AsyncIterable<string> }> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('openai_unavailable');
  }
  const openai = getClient();
  const modelId = 'gpt-4o-mini';

  const response = await openai.chat.completions.create({
    model: modelId,
    max_tokens: maxOutputTokens,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: msg.system },
      { role: 'user', content: msg.user },
    ],
    stream: true,
  });

  const queue: string[] = [];
  let resolveNext: (() => void) | null = null;
  let finished = false;
  let error: unknown = null;
  let finalUsage = { prompt_tokens: 0, completion_tokens: 0 };

  const wakeNext = () => {
    const r = resolveNext;
    resolveNext = null;
    if (r) r();
  };

  const done = (async () => {
    try {
      for await (const chunk of response) {
        const delta = chunk.choices?.[0]?.delta?.content ?? '';
        if (delta) {
          queue.push(delta);
          wakeNext();
        }
        const usage = (chunk as unknown as { usage?: { prompt_tokens?: number; completion_tokens?: number } }).usage;
        if (usage) {
          finalUsage = {
            prompt_tokens: usage.prompt_tokens ?? 0,
            completion_tokens: usage.completion_tokens ?? 0,
          };
        }
        if (chunk.choices?.[0]?.finish_reason === 'length') {
          error = new Error('openai_response_truncated_max_tokens');
        }
      }
    } catch (err) {
      error = err;
    } finally {
      finished = true;
      wakeNext();
    }
  })();

  async function* iterator(): AsyncIterable<string> {
    while (true) {
      if (queue.length > 0) {
        yield queue.shift() as string;
        continue;
      }
      if (error) throw error;
      if (finished) return;
      await new Promise<void>((resolve) => {
        resolveNext = resolve;
      });
    }
  }

  async function finish(): Promise<void> {
    await done;
    if (error) throw error;
  }

  return {
    text: '',
    inputTokens: finalUsage.prompt_tokens,
    outputTokens: finalUsage.completion_tokens,
    stream: wrapOpenAIIterator(iterator(), finish),
  };
}

async function* wrapOpenAIIterator(
  src: AsyncIterable<string>,
  finish: () => Promise<void>,
): AsyncIterable<string> {
  try {
    for await (const chunk of src) {
      yield chunk;
    }
    await finish();
  } catch (err) {
    await finish().catch(() => undefined);
    throw err;
  }
}
