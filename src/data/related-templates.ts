/**
 * Manual `relatedTemplateIds` for the 20 most-popular templates.
 * Picked by reading the data file: same sub-category first, then a
 * single cross-sub-category bridge when an obvious pairing exists.
 *
 * This map is merged into the auto-generated `relatedTemplateIds` on
 * each Template by lib/templates-similar (caller preference order:
 * manual overrides).
 *
 * Format: id → array of up to 4 ids.
 */
export const RELATED: Record<string, string[]> = {
  // ── Marketing: email outreach ─────────────────────────────
  'mkt-saas-cold-outreach': ['em-b2b-cold-first-touch', 'so-cold-call-60s'],
  'em-b2b-cold-first-touch': ['mkt-saas-cold-outreach', 'so-cold-call-60s', 'sal-cold-email-sequence'],

  // ── Marketing: social media ──────────────────────────────
  'sm-linkedin-thought-leadership': ['cnt-linkedin-post', 'so-linkedin-connection', 'cnt-linkedin-carousel'],
  'cnt-linkedin-post': ['sm-linkedin-thought-leadership', 'cnt-linkedin-carousel'],

  // ── Marketing: ads ───────────────────────────────────────
  'mkt-fb-ad-copy': ['pa-fb-ig-3-variants', 'pa-google-search-rsa'],

  // ── Marketing: content brief / lead magnet ───────────────
  'mkt-lead-magnet': ['cnt-ebook-chapter', 'cnt-blog-seo'],

  // ── Content: blog / listicle ─────────────────────────────
  'cnt-blog-seo': ['bl-seo-blog-1500', 'mkt-seo-meta-description', 'mkt-seo-content-brief'],
  'bl-seo-blog-1500': ['cnt-blog-seo', 'bl-listicle-top-10'],

  // ── Content: video ───────────────────────────────────────
  'cnt-youtube-script': ['vp-youtube-tutorial-8min', 'cnt-youtube-description'],
  'vp-youtube-tutorial-8min': ['cnt-youtube-script', 'vp-tiktok-reel-30'],

  // ── Content: newsletter ──────────────────────────────────
  'cnt-newsletter-curated': ['nl-weekly-digest', 'nl-product-update'],
  'nl-weekly-digest': ['cnt-newsletter-curated', 'cnt-blog-newsletter-hybrid'],

  // ── Engineering: code review / refactor ──────────────────
  'eng-code-review': ['cr-pr-review', 'eng-refactor-plan', 'cr-refactor-plan'],
  'cr-pr-review': ['eng-code-review', 'eng-pr-description'],

  // ── Engineering: incidents ───────────────────────────────
  'eng-bug-report': ['in-bug-report', 'in-postmortem', 'ct-bug-reply'],

  // ── Engineering: docs ────────────────────────────────────
  'dc-readme': ['dc-api-reference', 'dc-onboarding', 'sup-help-doc'],

  // ── Sales: cold outreach ─────────────────────────────────
  'sal-discovery-call': ['dp-discovery-questions', 'sal-objection-handling'],
  'so-cold-call-60s': ['sal-cold-call-script', 'so-cold-call-voicemail'],

  // ── Sales: closing ───────────────────────────────────────
  'sal-objection-handling': ['cl-objection-price', 'dp-discovery-questions'],
  'cl-objection-price': ['sal-objection-handling', 'sal-roi-calculator'],
};

/**
 * Helper: lookup helper for `Template.relatedTemplateIds`.
 * Returns the merged array (manual + the existing field on the Template).
 */
export function getRelatedIds(template: { id: string; relatedTemplateIds?: string[] }): string[] {
  const manual = RELATED[template.id] ?? [];
  const existing = template.relatedTemplateIds ?? [];
  // Preserve order, dedupe.
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of [...manual, ...existing]) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}