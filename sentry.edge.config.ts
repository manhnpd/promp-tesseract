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
    // Phase B (B1): mirror the server release tagging so middleware
    // errors line up with the same deploy in the Sentry UI.
    release: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.SENTRY_RELEASE ?? 'local',
  });
}
