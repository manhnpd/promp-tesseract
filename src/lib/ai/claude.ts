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
    max_tokens: 2048,
    system: msg.system,
    messages: [{ role: 'user', content: msg.user }],
  });

  const text = response.content
    .filter((block) => block.type === 'text')
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('\n');

  return {
    text,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}
