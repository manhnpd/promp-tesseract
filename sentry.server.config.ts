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
