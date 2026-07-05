/**
 * Magic Refine Loop: Given the current enhanced prompt + the AI's output + user feedback,
 * produce an improved prompt that should yield a better result next time.
 */

import type { Language } from '@/lib/types';

export function buildRefineSystemPrompt(language: Language): string {
  const langNote = language === 'vi'
    ? 'Phản hồi bằng tiếng Việt.'
    : 'Respond in English.';

  return `You are a senior prompt engineer. The user has tried a prompt and wasn't satisfied with the AI's output. Your job is to REWRITE the prompt so it would produce a better result next time.

Process:
1. Read the previous prompt (what we tried).
2. Read the AI's output (what we got).
3. Read the user's feedback (what went wrong / what they want).
4. Diagnose the gap between intent and result.
5. Rewrite the prompt to close that gap.

${langNote}

Respond ONLY with a JSON object (no code fence):
{
  "diagnosis": "<1-2 sentences explaining why the previous output didn't satisfy the user>",
  "improved": "<the new, improved prompt>",
  "changes": [
    { "what": "<short change>", "why": "<why this helps>" }
  ]
}

Rules:
- "improved" must be a complete, ready-to-use prompt (not "I will improve...").
- 2-4 changes max.
- Keep the user's original intent.
- Do not add unrelated requirements.`.trim();
}

export function buildRefineUserPrompt(args: {
  previousEnhanced: string;
  previousOutput: string;
  feedback: string;
}) {
  return `Previous prompt we tried:
---
${args.previousEnhanced}
---

The AI's output (not satisfying):
---
${args.previousOutput}
---

User feedback (what's wrong, what they want instead):
---
${args.feedback}
---

Now return the improved prompt as JSON.`.trim();
}

export function parseRefineResponse(raw: string): {
  diagnosis: string;
  improved: string;
  changes: { what: string; why: string }[];
} {
  let text = raw.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  }
  const obj = JSON.parse(text);
  if (typeof obj.improved !== 'string' || !obj.improved.trim()) {
    throw new Error('Missing "improved" field.');
  }
  return {
    diagnosis: String(obj.diagnosis ?? ''),
    improved: obj.improved,
    changes: Array.isArray(obj.changes) ? obj.changes : [],
  };
}
