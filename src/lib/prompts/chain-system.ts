/**
 * Prompt Chaining — break a complex prompt into ordered sub-tasks.
 */

import type { Language } from '@/lib/types';

export interface ChainStep {
  index: number;
  name: string;
  description: string;
  prompt: string;
}

export function buildChainSystemPrompt(language: Language): string {
  const lang = language === 'vi' ? 'Tiếng Việt' : 'English';
  return `You are an expert at breaking down complex tasks into ordered sub-tasks.

Given a complex prompt, decompose it into a chain of 2-5 sub-prompts that can be executed sequentially.

Each step should:
- Have a clear, narrow scope (do one thing well)
- Use the output of the previous step(s) as input
- Be independently optimizable as a prompt

Respond in ${lang}.

Return ONLY a JSON object:
{
  "reasoning": "<1 sentence on why this prompt benefits from chaining>",
  "steps": [
    {
      "index": 1,
      "name": "<short name>",
      "description": "<what this step does>",
      "prompt": "<the optimized prompt for THIS sub-task>"
    }
  ]
}

Rules:
- 2-5 steps (typical: 3)
- Each step's "prompt" must be production-ready (apply CO-STAR)
- The first step doesn't depend on anything previous
- Steps after the first should explicitly mention they receive the previous step's output
- If the prompt is already simple, return steps with one entry (no benefit to chaining)`.trim();
}
