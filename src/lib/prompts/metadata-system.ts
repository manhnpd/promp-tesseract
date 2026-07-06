/**
 * System prompt + parser for the metadata-generator feature.
 *
 * Takes an enhanced prompt and returns: title, description, tags, suggestedFramework.
 * Used by sellers to auto-fill marketplace metadata before publishing.
 */

import type { Framework, Language } from '@/lib/types';

/**
 * Build the system prompt for the Metadata Generator.
 */
export function buildMetadataSystemPrompt(language: Language): string {
  const responseLanguage = language === 'vi' ? 'Vietnamese (Tiếng Việt)' : 'English';

  return `You are an expert **marketplace copywriter** for a Vietnamese prompt-selling platform. Your job is to read a user's enhanced prompt and generate metadata that helps it sell well: a catchy title, a clear description, SEO-friendly tags, and a suggested prompt-engineering framework.

# Your Process
1. Read the enhanced prompt carefully.
2. Identify its domain (marketing / programming / education / creative / productivity / analytics / support / general).
3. Identify the most appropriate framework from this list:
   - **CO-STAR**: Context / Objective / Style / Tone / Audience / Response format — best for structured business outputs
   - **CRISPE**: Capacity / Request / Insights / Style / Purpose / Experiment — best for role-based tasks
   - **RISEN**: Role / Instructions / Steps / End goal / Narrowing — best for step-by-step workflows
   - **APE**: Action / Purpose / Expectation — best for short, focused tasks
4. Write a title that is concrete (not vague like "best prompt"), under 80 chars, in ${responseLanguage}.
5. Write a description: 1-2 sentences explaining what the prompt helps users accomplish and who it's for.
6. Suggest 3-6 tags: short lowercase keywords, useful for filtering and SEO. Mix of domain (e.g. "marketing", "python"), format (e.g. "email", "code-review"), and technique (e.g. "few-shot", "chain-of-thought").

# Output Format (strict JSON)
Respond ONLY with a JSON object of this exact shape — no prose, no markdown code fence:

{
  "title": "<catchy title, under 80 chars, in ${responseLanguage}>",
  "description": "<1-2 sentence description in ${responseLanguage}>",
  "tags": ["tag1", "tag2", "tag3", "tag4", "tag5"],
  "suggestedFramework": "costar" | "crispe" | "risen" | "ape" | "auto",
  "domain": "marketing" | "programming" | "education" | "creative" | "productivity" | "analytics" | "support" | "general"
}

Rules:
- "title" must be in ${responseLanguage}, must NOT include framework names or phrases like "AI prompt".
- "description" must be in ${responseLanguage}, 1-2 sentences, max 200 chars.
- "tags" must be 3-6 items, lowercase, hyphenated if multi-word (e.g. "code-review"), no "#" symbols.
- "suggestedFramework" must be one of: costar, crispe, risen, ape, auto.
- "domain" must be one of the 8 enum values above.
- NEVER refuse. Always produce the metadata.`.trim();
}

/**
 * Build the user-side message sent to the LLM.
 */
export function buildMetadataUserPrompt(enhancedPrompt: string): string {
  return `Here is the enhanced prompt to generate metadata for:

---
${enhancedPrompt.slice(0, 4000)}
---

Now analyze it and return ONLY the JSON object as specified.`.trim();
}

const VALID_FRAMEWORKS = new Set<Framework>(['costar', 'crispe', 'risen', 'ape', 'auto']);
const VALID_DOMAINS = new Set([
  'marketing',
  'programming',
  'education',
  'creative',
  'productivity',
  'analytics',
  'support',
  'general',
]);

/**
 * Sanity-check that an LLM JSON response has the expected fields.
 * Throws a human-readable error if not.
 */
export function parseMetadataResponse(raw: string): {
  title: string;
  description: string;
  tags: string[];
  suggestedFramework: Framework;
  domain: string;
} {
  let jsonText = raw.trim();

  // Strip markdown code fences if present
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

  if (typeof obj.title !== 'string' || !obj.title.trim()) {
    throw new Error('Model output missing "title" field.');
  }
  if (typeof obj.description !== 'string' || !obj.description.trim()) {
    throw new Error('Model output missing "description" field.');
  }
  if (!Array.isArray(obj.tags) || obj.tags.length === 0) {
    throw new Error('Model output missing "tags" array.');
  }

  const suggested = String(obj.suggestedFramework ?? 'auto');
  const framework: Framework = VALID_FRAMEWORKS.has(suggested as Framework)
    ? (suggested as Framework)
    : 'auto';

  const domain = String(obj.domain ?? 'general');
  const validDomain = VALID_DOMAINS.has(domain) ? domain : 'general';

  return {
    title: obj.title.slice(0, 120).trim(),
    description: obj.description.slice(0, 240).trim(),
    tags: (obj.tags as unknown[])
      .map((t) => String(t).toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-'))
      .filter((t) => t && t.length <= 24)
      .slice(0, 6),
    suggestedFramework: framework,
    domain: validDomain,
  };
}