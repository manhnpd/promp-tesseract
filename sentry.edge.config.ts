// Sentry edge init — Phase A (M5 of GTM plan).
// Loaded by @sentry/nextjs for the proxy.ts middleware.
import * as Sentry from '@sentry/nextjs';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: 0.1,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    enabled: process.env.NODE_ENV === 'production',
  });
}
