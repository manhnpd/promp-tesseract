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
 * providers, Stripe) so behaviour is consistent when switching
 * modes.
 */

// Allowed origins (extracted to a constant so future additions are
// easy and consistent across both modes).
const AI_ORIGINS = [
  'https://api.anthropic.com',
  'https://api.openai.com',
  'https://generativelanguage.googleapis.com',
] as const;

const STRIPE_ORIGINS = [
  'https://js.stripe.com',
  'https://hooks.stripe.com',
] as const;

const STRIPE_IMG = ['https://*.stripe.com'] as const;

/**
 * Production CSP. nonce is required to inline any <script> tag
 * (Next.js <Script> components and any hand-written inline script).
 *
 * 'strict-dynamic' tells the browser: any script loaded by a
 * nonced script is also trusted, so we don't have to maintain a
 * fragile allowlist of AI/Stripe origins for runtime-loaded chunks.
 */
export function buildProductionCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${STRIPE_ORIGINS.join(' ')}`,
    // Style-src uses 'unsafe-inline' because the app emits runtime styles
    // (React particles, dynamic Tailwind arbitrary values, third-party
    // widget overrides) that can't realistically all be nonced. Inline
    // styles can't execute JavaScript — the XSS risk is much lower than
    // for inline script. Keep script-src strictly nonced.
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: https: ${STRIPE_IMG.join(' ')}`,
    `font-src 'self' data: ${STRIPE_ORIGINS[0]}`,
    `connect-src 'self' ${[...AI_ORIGINS, 'https://api.stripe.com'].join(' ')}`,
    `frame-src 'self' ${STRIPE_ORIGINS.join(' ')}`,
    "worker-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    `form-action 'self' ${STRIPE_ORIGINS[1]}`,
  ].join('; ');
}

/**
 * Dev CSP. Kept loose for HMR and the App Router dev runtime.
 * Do NOT use this in production.
 */
export function buildDevCsp(): string {
  return [
    "default-src 'self'",
    // script-src: Stripe.js loads from js.stripe.com; existing
    // inline/eval kept for the App Router dev runtime.
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${STRIPE_ORIGINS[0]}`,
    `style-src 'self' 'unsafe-inline' ${STRIPE_ORIGINS[0]}`,
    `img-src 'self' data: https: ${STRIPE_IMG.join(' ')}`,
    `font-src 'self' data: ${STRIPE_ORIGINS[0]}`,
    `connect-src 'self' ${[...AI_ORIGINS, 'https://api.stripe.com'].join(' ')}`,
    `frame-src 'self' ${STRIPE_ORIGINS.join(' ')}`,
    "worker-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    `form-action 'self' ${STRIPE_ORIGINS[1]}`,
  ].join('; ');
}
