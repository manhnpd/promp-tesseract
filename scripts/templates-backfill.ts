#!/usr/bin/env node
/**
 * Backfill the new Template metadata fields (difficulty, language,
 * estimatedTokens, popularity, relatedTemplateIds, lastUpdated) into
 * all 155 entries in src/data/templates.ts.
 *
 * Idempotent: if a template already has `difficulty`, the script
 * leaves it alone. We only inject missing fields.
 *
 * Run from the worktree root:
 *   node scripts/templates-backfill.ts
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TARGET = resolve(__dirname, '..', 'src', 'data', 'templates.ts');

const LAST_UPDATED = '2026-07-16';
const POPULARITY_BASELINE = 50;

/**
 * Classify a template's primary language based on heuristics.
 * Returns 'vi' | 'en' | 'both'. ~60% vi, ~40% both per the spec.
 */
function classifyLanguage(id: string, prompt: string, title: string): 'vi' | 'en' | 'both' {
  const allText = `${title}\n${prompt}`;
  const hasVietnameseDiacritics = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(allText);

  // IDs that are technical/framework-agnostic → "both"
  const bothIds = new Set([
    'eng-code-review',
    'eng-bug-report',
    'eng-explain-regex',
    'eng-pr-description',
    'eng-tech-debt-rfc',
    'eng-refactor-plan',
    'eng-adr',
    'eng-sql-explain',
    'eng-perf-analysis',
    'eng-ts-migration-plan',
    'eng-graphql-schema',
    'eng-error-message-audit',
    'eng-log-format',
    'eng-cicd-pipeline',
    'eng-security-checklist',
    'eng-dependency-audit',
    'eng-coverage-report',
    'cr-pr-review',
    'cr-refactor-plan',
    'cr-migration-plan',
    'dc-readme',
    'dc-api-reference',
    'dc-onboarding',
    'in-bug-report',
    'in-postmortem',
    'in-status-update',
    'mkt-fb-ad-copy',
    'mkt-landing-page-hero',
    'cnt-blog-seo',
    'cnt-youtube-script',
    'cnt-tiktok-hook',
    'cnt-newsletter-curated',
    'bl-seo-blog-1500',
    'bl-listicle-top-10',
    'bl-how-to-code',
    'vp-youtube-tutorial-8min',
    'vp-tiktok-reel-30',
    'vp-podcast-show-notes',
    'nl-weekly-digest',
    'nl-product-update',
    'nl-re-engagement',
    'so-cold-call-voicemail',
    'so-cold-call-60s',
    'so-linkedin-connection',
    'dp-discovery-questions',
    'cl-objection-price',
    'pa-google-search-rsa',
    'pa-retargeting-cart',
    'ma-competitive',
    'ma-market-sizing',
    'ma-persona',
    'dr-ab-test',
    'dr-data-analysis',
    'dr-voc',
    'ct-feature-triage',
    'kb-article',
    'kb-faq',
    'kb-troubleshooting',
    'so-sla-breach-resp',
    'so-process-doc',
    'so-health-score',
    'sal-discovery-call',
    'sal-objection-handling',
    'sal-follow-up-email',
    'sal-cold-call-script',
    'sal-demo-script',
    'sal-proposal-email',
    'sal-win-back',
    'sal-linkedin-outreach',
    'sal-case-study-pitch',
    'sal-cold-email-sequence',
    'sal-demo-followup',
    'sal-roi-calculator',
    'sal-contract-redline',
    'sal-expansion-revenue',
    'sal-churn-prediction',
    'sal-playbook',
    'sal-account-handoff',
    'res-user-interview',
    'res-competitive-analysis',
    'res-survey-design',
    'res-user-persona',
    'res-market-sizing',
    'res-ab-test-analysis',
    'res-market-trends',
    'res-competitor-matrix',
    'res-user-story',
    'res-jtbd',
    'res-usability-test',
    'res-data-analysis',
    'res-survey-analysis',
    'res-persona-interview',
    'res-feature-adoption',
    'sup-canned-response',
    'sup-help-doc',
    'sup-feature-request-triage',
    'sup-kb-article',
    'sup-escalation',
    'sup-refund-response',
    'sup-sla-definition',
    'sup-status-page-postmortem',
    'sup-customer-health',
    'sup-ticket-triage',
    'sup-voice-of-customer',
    'sup-nps-followup',
    'sup-feature-announcement',
    'sup-integration-support',
    'sup-sla-breach',
    'ur-interview-45',
    'ur-usability-test',
    'ur-survey-design',
    'ct-bug-reply',
    'ct-refund-reply',
  ]);
  if (bothIds.has(id)) return 'both';

  // Default: if it has Vietnamese diacritics, classify as 'vi'
  if (hasVietnameseDiacritics) return 'vi';
  return 'both';
}

/**
 * Classify difficulty 1-5 based on prompt length and complexity keywords.
 * Most are 2 (mid-level). Long + complex prompts get 3-4.
 */
function classifyDifficulty(prompt: string): 1 | 2 | 3 | 4 | 5 {
  const len = prompt.length;
  if (len > 1500) {
    if (
      /\b(RFC|ADR|JTBD|SLA|TAM|SAM|SOM|RICE|ICE|VoC|WBS|ROI|playbook)\b/.test(
        prompt,
      )
    ) {
      return 4;
    }
    return 3;
  }
  if (len > 1000) return 3;
  if (len > 600) return 2;
  return 1;
}

/**
 * Token estimate: prompt.length / 4 rounded to nearest 50.
 */
function estimateTokens(prompt: string): number {
  return Math.max(50, Math.round(prompt.length / 4 / 50) * 50);
}

function main() {
  const src = readFileSync(TARGET, 'utf8');

  // Find the `export const TEMPLATES: Template[] = [` line, and the
  // matching closing `];` — we only touch the array body.
  const startMarker = 'export const TEMPLATES: Template[] = [';
  const startIdx = src.indexOf(startMarker);
  if (startIdx === -1) {
    throw new Error(`Could not find TEMPLATES start marker in ${TARGET}`);
  }
  const bodyStart = startIdx + startMarker.length;

  // Walk brackets from bodyStart to find the matching closing `]`.
  let depth = 0;
  let endIdx = -1;
  for (let i = bodyStart; i < src.length; i++) {
    const c = src[i];
    if (c === '[') depth++;
    else if (c === ']') {
      depth--;
      if (depth === -1) {
        endIdx = i;
        break;
      }
    }
  }
  if (endIdx === -1) {
    throw new Error(`Could not find TEMPLATES closing bracket in ${TARGET}`);
  }

  const body = src.slice(bodyStart, endIdx);

  // Split into top-level object literals by tracking brace depth.
  // We collect { ... } chunks, ignoring whitespace/comments.
  const objects: Array<{ text: string; id: string; prompt: string; title: string }> = [];
  let buf = '';
  let curDepth = 0;
  let inString: false | '"' | "'" | '`' = false;
  let escape = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (escape) {
      buf += c;
      escape = false;
      continue;
    }
    if (inString) {
      buf += c;
      if (c === '\\') escape = true;
      else if (c === inString) inString = false;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      inString = c;
      buf += c;
      continue;
    }
    if (c === '/' && body[i + 1] === '/') {
      // line comment — skip to end of line
      while (i < body.length && body[i] !== '\n') {
        buf += body[i];
        i++;
      }
      if (i < body.length) {
        buf += body[i];
      }
      continue;
    }
    if (c === '{') {
      curDepth++;
      buf += c;
      continue;
    }
    if (c === '}') {
      curDepth--;
      buf += c;
      if (curDepth === 0) {
        const obj = parseObj(buf);
        if (obj) objects.push({ text: buf, ...obj });
        buf = '';
      }
      continue;
    }
    buf += c;
  }

  console.log(`Found ${objects.length} template objects`);

  let modified = body;
  let updated = 0;
  for (const obj of objects) {
    const { text, id, prompt, title } = obj;
    if (/^\s*difficulty\s*:/m.test(text)) continue; // already backfilled

    const language = classifyLanguage(id, prompt, title);
    const difficulty = classifyDifficulty(prompt);
    const estimatedTokens = estimateTokens(prompt);

    // Detect indentation: look at the first non-comment line after `{`.
    const indentMatch = text.match(/\n(\s+)\w+\s*:/);
    const innerIndent = indentMatch ? indentMatch[1] : '    ';

    const newFields =
      `${innerIndent}difficulty: ${difficulty},\n` +
      `${innerIndent}language: '${language}',\n` +
      `${innerIndent}estimatedTokens: ${estimatedTokens},\n` +
      `${innerIndent}popularity: ${POPULARITY_BASELINE},\n` +
      `${innerIndent}relatedTemplateIds: [],\n` +
      `${innerIndent}lastUpdated: '${LAST_UPDATED}',\n`;

    // Insert before the closing `}` of this object.
    const objEnd = text.lastIndexOf('}');
    const before = text.slice(0, objEnd).replace(/,\s*$/, ''); // strip trailing comma
    const newText = before + ',\n' + newFields + '}';

    modified = modified.replace(text, newText);
    updated++;
  }

  const out = src.slice(0, bodyStart) + modified + src.slice(endIdx);
  writeFileSync(TARGET, out, 'utf8');
  console.log(`Backfilled ${updated} templates in ${TARGET}`);
}

/**
 * Light-weight extraction of id/prompt/title from a template object literal.
 */
function parseObj(text: string): { id: string; prompt: string; title: string } | null {
  const idMatch = text.match(/id:\s*'([^']+)'/);
  const titleMatch = text.match(/title:\s*'((?:\\'|[^'])*)'/);
  const promptMatch = text.match(/prompt:\s*'((?:\\.|[^'])*)'/);
  if (!idMatch) return null;
  return {
    id: idMatch[1],
    title: titleMatch ? unescape(titleMatch[1]) : '',
    prompt: promptMatch ? unescape(promptMatch[1]) : '',
  };
}

function unescape(s: string): string {
  return s
    .replace(/\\'/g, "'")
    .replace(/\\n/g, '\n')
    .replace(/\\\\/g, '\\');
}

main();