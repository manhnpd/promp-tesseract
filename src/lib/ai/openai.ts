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
): Promise<OpenAIResult> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('openai_unavailable');
  }
  const openai = getClient();
  const modelId =
    model === 'gpt-4o-mini' ? 'gpt-4o-mini' : 'gpt-4o-mini';

  const response = await openai.chat.completions.create({
    model: modelId,
    max_tokens: 2048,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: msg.system },
      { role: 'user', content: msg.user },
    ],
  });

  const text = response.choices[0]?.message?.content ?? '';
  return {
    text,
    inputTokens: response.usage?.prompt_tokens ?? 0,
    outputTokens: response.usage?.completion_tokens ?? 0,
  };
}
