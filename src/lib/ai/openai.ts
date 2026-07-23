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
