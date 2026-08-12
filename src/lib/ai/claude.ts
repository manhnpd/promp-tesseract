import Anthropic from '@anthropic-ai/sdk';
import type { AIModel } from '@/lib/types';

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY not set');
    client = new Anthropic({ apiKey });
  }
  return client;
}

export interface ClaudeMessage {
  system: string;
  user: string;
}

export interface ClaudeResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export async function callClaude(
  msg: ClaudeMessage,
  _model: AIModel = 'claude-haiku',
  maxOutputTokens = 2_048,
): Promise<ClaudeResult> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('claude_unavailable');
  }
  const anthropic = getClient();
  // Claude Haiku 4.5 — dated snapshot for stability (Anthropic uses pinned model IDs).
  // Alias: claude-haiku-4-5 (resolves to this version)
  const modelId = 'claude-haiku-4-5-20251001';

  const response = await anthropic.messages.create({
    model: modelId,
    max_tokens: maxOutputTokens,
    system: msg.system,
    messages: [{ role: 'user', content: msg.user }],
  });

  const text = response.content
    .filter((block) => block.type === 'text')
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('\n');

  // Critical #6: when Claude hits max_tokens mid-generation, stop_reason
  // becomes 'max_tokens' and the JSON is truncated. Without this check
  // the route hands the half-built response to parseEnhanceResponse,
  // which throws on invalid JSON and surfaces 502 parse_failed to the
  // user — even though the other providers in FALLBACK_ORDER could have
  // succeeded. Throw a message containing 'truncated_max_tokens' so
  // provider.ts isRetryable() picks it up and tries the next model.
  if (response.stop_reason === 'max_tokens') {
    throw new Error('claude_response_truncated_max_tokens');
  }

  return {
    text,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}

/**
 * Streaming variant of callClaude — yields text chunks as the model
 * produces them. Used by the SSE endpoint so the user sees progressive
 * output for long prompts.
 */
export interface ClaudeStreamResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export async function streamClaude(
  msg: ClaudeMessage,
  _model: AIModel = 'claude-haiku',
  maxOutputTokens = 2_048,
): Promise<ClaudeStreamResult & { stream: AsyncIterable<string> }> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('claude_unavailable');
  }
  const anthropic = getClient();
  const modelId = 'claude-haiku-4-5-20251001';

  const eventStream = anthropic.messages.stream({
    model: modelId,
    max_tokens: maxOutputTokens,
    system: msg.system,
    messages: [{ role: 'user', content: msg.user }],
  });

  const queue: string[] = [];
  let resolveNext: (() => void) | null = null;
  let finished = false;
  let error: unknown = null;
  let finalUsage = { input_tokens: 0, output_tokens: 0 };

  const wakeNext = () => {
    const r = resolveNext;
    resolveNext = null;
    if (r) r();
  };

  const donePromise = eventStream
    .on('message', (msg) => {
      finalUsage = {
        input_tokens: msg.usage?.input_tokens ?? 0,
        output_tokens: msg.usage?.output_tokens ?? 0,
      };
    })
    .finalMessage()
    .then((final) => {
      if (final?.stop_reason === 'max_tokens') {
        error = new Error('claude_response_truncated_max_tokens');
      }
      finished = true;
      wakeNext();
    })
    .catch((err: unknown) => {
      error = err;
      finished = true;
      wakeNext();
    });

  eventStream.on('text', (delta: string) => {
    queue.push(delta);
    wakeNext();
  });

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
    await donePromise;
    if (error) throw error;
  }

  return {
    text: '',
    inputTokens: finalUsage.input_tokens,
    outputTokens: finalUsage.output_tokens,
    stream: wrapClaudeIterator(iterator(), finish),
  };
}

async function* wrapClaudeIterator(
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
