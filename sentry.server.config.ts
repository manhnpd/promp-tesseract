// Sentry server init — Phase A (M5 of GTM plan).
// Loaded by @sentry/nextjs for any code path that runs in Node
// (API routes, server components, middleware).
//
// Reference: https://docs.sentry.io/platforms/javascript/guides/nextjs/
import * as Sentry from '@sentry/nextjs';

const dsn = process.env.SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: 0.1,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    enabled: process.env.NODE_ENV === 'production',
    // Phase B (B1): tag every event with the deploy commit so Sentry
    // can group crashes by release. VERCEL_GIT_COMMIT_SHA is set by
    // Vercel on every deployment; local builds use "local".
    release: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.SENTRY_RELEASE ?? 'local',
    // Server-side breadcrumbs for our funnel events (enhance_started,
    // payment_completed) so the Sentry timeline shows them.
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.category === 'console') {
        // Drop the noisy [obs] log breadcrumbs that observability.ts
        // emits when Sentry isn't configured.
        const msg = typeof breadcrumb.data?.payload === 'string' ? breadcrumb.data.payload : '';
        if (msg.startsWith('[obs]')) return null;
      }
      return breadcrumb;
    },
  });
}
