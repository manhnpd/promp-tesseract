/**
 * Content-Security-Policy builders.
 *
 * Two modes:
 *  - buildProductionCsp(nonce): strict CSP using the nonce and
 *    'strict-dynamic' (so the browser trusts transitively loaded
 *    scripts). Used in production.
 *  - buildDevCsp(): loose CSP that keeps 'unsafe-inline' and
 *    'unsafe-eval' so the App Router dev runtime (HMR, fast
 *    refresh) works. Used when NODE_ENV !== 'production'.
 *
 * The two policies cover the same set of allowed origins (AI
 * providers) so behaviour is consistent when switching modes.
 */

// Allowed origins (extracted to a constant so future additions are
// easy and consistent across both modes).
const AI_ORIGINS = [
  'https://api.anthropic.com',
  'https://api.openai.com',
  'https://generativelanguage.googleapis.com',
] as const;

export function buildProductionCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    // Style-src uses 'unsafe-inline' because the app emits runtime styles
    // (React particles, dynamic Tailwind arbitrary values, third-party
    // widget overrides) that can't realistically all be nonced. Inline
    // styles can't execute JavaScript — the XSS risk is much lower than
    // for inline script. Keep script-src strictly nonced.
    `style-src 'self' 'unsafe-inline'`,
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${AI_ORIGINS.join(' ')}`,
    "worker-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

/**
 * Dev CSP. Kept loose for HMR and the App Router dev runtime.
 * Do NOT use this in production.
 */
export function buildDevCsp(): string {
  return [
    "default-src 'self'",
    // Inline/eval remain enabled for the App Router dev runtime.
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${AI_ORIGINS.join(' ')}`,
    "worker-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
