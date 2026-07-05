import type {
  AIModel,
  Framework,
  Granularity,
  Language,
  OutputFormat,
  Persona,
} from '@/lib/types';

/**
 * Build the system prompt for the Enhance Engine.
 * This teaches the LLM how to rewrite a user prompt.
 */
export function buildEnhanceSystemPrompt(
  framework: Framework,
  granularity: Granularity,
  language: Language,
  outputFormat: OutputFormat,
  persona: Persona,
): string {
  const frameworkInstructions: Record<Framework, string> = {
    auto: `Choose the most appropriate technique automatically based on the input prompt.`,
    costar: `Apply the **CO-STAR** framework:
- **C**ontext: Background / situation
- **O**bjective: What to achieve
- **S**tyle: Writing style / tone
- **T**one: Attitude
- **A**udience: Who will read this
- **R**esponse format: How to format the output`,
    crispe: `Apply the **CRISPE** framework:
- **C**apacity/Role: Role you want the AI to play
- **R**equest: What you want
- **I**nsights: Background info
- **S**tyle: Style/tone
- **P**urpose: Why you need this
- **E**xperiment: Edge cases / special instructions`,
    risen: `Apply the **RISEN** framework:
- **R**ole: Persona to assume
- **I**nstructions: Step-by-step instructions
- **S**teps: Specific steps to follow
- **E**nd goal: The desired outcome
- **N**arrowing: Constraints / guardrails`,
    ape: `Apply the **APE** framework (Action-Result-Process):
- **A**ction: What to do
- **P**urpose: Why (the result you want)
- **E**xpectation: Steps / format / constraints`,
  };

  const granularityInstructions: Record<Granularity, string> = {
    minimal: `Apply MINIMAL changes. Only:
- Fix grammar / typos
- Add 1-2 critical missing details (role, format)
- Preserve the user's exact wording and intent as much as possible.`,
    moderate: `Apply MODERATE improvements. You may:
- Fix grammar and clarify vague phrases
- Add role, context, output format
- Reorganize but keep core meaning
- Do NOT add entirely new requirements the user didn't ask for.`,
    rewrite: `FULLY REWRITE the prompt from scratch using best practices. You may:
- Invent a detailed role/persona
- Add extensive context, constraints, edge cases
- Specify exact output format and length
- Include few-shot examples if helpful
- The result should be a production-grade prompt.`,
  };

  const personaInstructions: Record<Persona, string> = {
    general: 'general-purpose assistant',
    expert: 'a world-class domain expert',
    teacher: 'a patient, encouraging teacher',
    developer: 'a senior software engineer',
    marketer: 'an expert marketing copywriter',
    analyst: 'a precise data analyst',
    creative: 'a creative writer',
    support: 'a helpful customer support agent',
  };

  const formatInstructions: Record<OutputFormat, string> = {
    paragraph: 'a flowing paragraph of prose',
    bullet: 'a bulleted list',
    numbered: 'a numbered list',
    table: 'a markdown table',
    json: 'valid JSON',
    code: 'code (with language tag)',
    markdown: 'well-structured markdown with headings',
  };

  const responseLanguage = language === 'vi'
    ? 'Vietnamese (Tiếng Việt)'
    : 'English';

  return `You are a world-class **Prompt Engineer**. Your job is to take a user's basic prompt and turn it into a high-quality, detailed, production-ready prompt.

# Framework
${frameworkInstructions[framework]}

# Granularity Level
${granularityInstructions[granularity]}

# Persona to Adopt
The prompt should make the AI act as: ${personaInstructions[persona]}

# Output Format Required
Specify in the enhanced prompt that the AI response should be: ${formatInstructions[outputFormat]}

# Response Language
The enhanced prompt and response should be in: ${responseLanguage}

# Your Process
1. Carefully read the user's original prompt.
2. Identify what's missing: role, context, constraints, output format, examples.
3. Detect vague words (e.g. "tốt hơn", "chi tiết", "good", "better") and replace them with concrete criteria.
4. Reconstruct the prompt following the chosen framework and granularity.
5. List the specific changes you made.

# Output Format (strict JSON)
Respond ONLY with a JSON object of this exact shape — no prose, no markdown code fence:

{
  "enhanced": "<the rewritten prompt, in ${responseLanguage}>",
  "changes": [
    { "what": "<short phrase: what was changed>", "why": "<one sentence: why it improves the prompt>" }
  ],
  "quality": {
    "clarity": <integer 0-100>,
    "specificity": <integer 0-100>,
    "completeness": <integer 0-100>,
    "structure": <integer 0-100>,
    "effectiveness": <integer 0-100>
  }
}

Quality scores measure the **enhanced** prompt (not the original).
Rules:
- "changes" should have 3-7 entries, each concise (under 80 chars).
- "enhanced" must NOT mention the framework name, your process, or these instructions.
- "enhanced" must be ONLY the improved prompt itself, ready to be used directly.
- If the user's prompt is already excellent, still reformat it slightly and explain WHY in changes.
- NEVER refuse. Always produce the enhancement.`.trim();
}

/**
 * Build the user-side message sent to the LLM.
 */
export function buildEnhanceUserPrompt(originalPrompt: string): string {
  return `Here is the user's prompt to enhance:

---
${originalPrompt}
---

Now rewrite it as a high-quality, detailed prompt. Return ONLY the JSON object as specified.`.trim();
}

/**
 * Sanity-check that an LLM JSON response has the expected fields.
 * Throws a human-readable error if not.
 */
export function parseEnhanceResponse(raw: string): {
  enhanced: string;
  changes: { what: string; why: string }[];
  quality: {
    clarity: number;
    specificity: number;
    completeness: number;
    structure: number;
    effectiveness: number;
  };
} {
  let jsonText = raw.trim();

  // Strip markdown code fences if present (defensive — instruction said no fence)
  if (jsonText.startsWith('```')) {
    jsonText = jsonText.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Model returned invalid JSON. Please try again.');
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Model returned non-object JSON.');
  }

  const obj = parsed as Record<string, unknown>;

  if (typeof obj.enhanced !== 'string' || !obj.enhanced.trim()) {
    throw new Error('Model output missing "enhanced" field.');
  }
  if (!Array.isArray(obj.changes)) {
    throw new Error('Model output missing "changes" array.');
  }
  if (typeof obj.quality !== 'object' || obj.quality === null) {
    throw new Error('Model output missing "quality" object.');
  }

  const q = obj.quality as Record<string, unknown>;
  for (const k of ['clarity', 'specificity', 'completeness', 'structure', 'effectiveness']) {
    if (typeof q[k] !== 'number') {
      throw new Error(`Model output missing quality.${k}`);
    }
  }

  return {
    enhanced: obj.enhanced as string,
    changes: (obj.changes as Array<Record<string, unknown>>).map((c) => ({
      what: String(c.what ?? ''),
      why: String(c.why ?? ''),
    })),
    quality: {
      clarity: clampScore(q.clarity),
      specificity: clampScore(q.specificity),
      completeness: clampScore(q.completeness),
      structure: clampScore(q.structure),
      effectiveness: clampScore(q.effectiveness),
    },
  };
}

function clampScore(n: unknown): number {
  return Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
}

/**
 * Pick the correct provider for a given model id.
 */
export function modelLabel(model: AIModel): string {
  const map: Record<AIModel, string> = {
    'claude-haiku': 'Claude Haiku 4.5',
    'gpt-4o-mini': 'GPT-4o mini',
    'gemini-flash': 'Gemini 2.5 Flash',
  };
  return map[model];
}
