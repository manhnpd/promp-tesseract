/**
 * Observability layer — M5 of the GTM plan.
 *
 * Wraps PostHog (product analytics) + Sentry (error tracking) with
 * no-op fallbacks when the env keys are missing. This lets the
 * codebase ship the integration without forcing every developer (or
 * every preview deploy) to have accounts configured.
 *
 * Setup:
 *   1. Sign up at https://posthog.com (free tier: 1M events/mo)
 *      Add to .env.local:
 *        NEXT_PUBLIC_POSTHOG_KEY=phc_xxx
 *        NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
 *
 *   2. Sign up at https://sentry.io (free tier: 5K errors/mo)
 *      Add to .env.local:
 *        SENTRY_DSN=https://xxx@sentry.io/yyy
 *        NEXT_PUBLIC_SENTRY_DSN=https://xxx@sentry.io/yyy
 *      Run \`npx @sentry/wizard@latest -i nextjs\` once to wire up
 *      next.config.mjs + sentry.client.config.ts + sentry.server.config.ts.
 *      (The init below is a thin fallback if the wizard hasn't run.)
 *
 * Events emitted (server-side):
 *   - user_signed_up        { provider: 'email' | 'google' | 'github' }
 *   - enhance_started       { framework, model }
 *   - enhance_completed     { framework, model, tokens_in, tokens_out, ms }
 *   - enhance_failed        { framework, model, stage: 'llm'|'parse', message }
 *   - payment_completed     { gateway, plan, amount_vnd | amount_cents }
 *   - payment_failed        { gateway, reason }
 *   - quota_exceeded        { kind: 'token'|'daily', plan, used, limit }
 *
 * Server-side errors are caught by Sentry automatically when
 * @sentry/nextjs is configured.
 */

import type { PostHog } from 'posthog-js';

// Minimal logger — wraps console so we can swap it for pino later
// without touching call sites.
const logger = {
  debug: (...args: unknown[]) => {
    if (process.env.NODE_ENV !== 'production') console.debug(...args);
  },
  info: (...args: unknown[]) => console.info(...args),
  warn: (...args: unknown[]) => console.warn(...args),
  error: (...args: unknown[]) => console.error(...args),
};

// ---- PostHog (client + server) ----------------------------------------

let _posthogPromise: Promise<PostHog | null> | null = null;

function getPostHog(): Promise<PostHog | null> {
  if (_posthogPromise) return _posthogPromise;
  if (typeof window === 'undefined') return Promise.resolve(null);

  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) {
    logger.debug('[observability] NEXT_PUBLIC_POSTHOG_KEY not set — events are dropped');
    _posthogPromise = Promise.resolve(null);
    return _posthogPromise;
  }

  _posthogPromise = import('posthog-js')
    .then(({ default: posthog }) => {
      posthog.init(key, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
        capture_pageview: false,
        capture_pageleave: true,
        autocapture: false,
      });
      return posthog;
    })
    .catch((err) => {
      logger.warn('[observability] PostHog init failed', err);
      return null;
    });

  return _posthogPromise;
}

/**
 * Fire-and-forget event capture. Safe to call on both server and
 * client. On the client we use posthog-js; on the server we delegate
 * to `observability.server` which wraps posthog-node (with a
 * `console.info('[obs] ...')` fallback when no key is set). The
 * function never throws.
 */
export function capture(event: string, properties?: Record<string, unknown>): void {
  try {
    if (typeof window === 'undefined') {
      // Server-side: delegate to the server module so webhook handlers
      // (Stripe, PayOS, VND providers) actually emit funnel events.
      // Lazy import to keep the client bundle free of `server-only`.
      void import('./observability.server').then(({ captureServer }) =>
        captureServer(event, properties),
      );
      return;
    }
    void getPostHog().then((posthog) => {
      try {
        posthog?.capture(event, properties);
      } catch (err) {
        logger.warn(`[observability] capture(${event}) failed`, err);
      }
    });
  } catch (err) {
    logger.warn(`[observability] capture(${event}) failed`, err);
  }
}

/**
 * Identify the current user for PostHog's person profile. Call this
 * once after login. Safe to call repeatedly with the same id.
 */
export function identify(userId: string, traits?: Record<string, unknown>): void {
  try {
    if (typeof window === 'undefined') return;
    void getPostHog().then((posthog) => {
      try {
        posthog?.identify(userId, traits);
      } catch (err) {
        logger.warn('[observability] identify failed', err);
      }
    });
  } catch (err) {
    logger.warn('[observability] identify failed', err);
  }
}

export function reset(): void {
  try {
    if (typeof window === 'undefined') return;
    void getPostHog().then((posthog) => {
      try {
        posthog?.reset();
      } catch {
        /* noop */
      }
    });
  } catch {
    /* noop */
  }
}

// ---- Sentry (errors) -------------------------------------------------

let _sentryInited = false;
let _sentryAvailable = false;

function initSentry(): boolean {
  if (_sentryInited) return _sentryAvailable;
  _sentryInited = true;
  const dsn = process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) {
    logger.debug('[observability] SENTRY_DSN not set — errors are logged only');
    return false;
  }
  // Sentry init is normally handled by @sentry/nextjs's wizard-generated
  // sentry.{client,server,edge}.config.ts files. This is a fallback for
  // if those haven't been generated yet.
  try {
    const Sentry = require('@sentry/nextjs') as typeof import('@sentry/nextjs');
    if (typeof window === 'undefined' && !Sentry.getClient()) {
      Sentry.init({ dsn, tracesSampleRate: 0.1, environment: process.env.NODE_ENV });
    }
    _sentryAvailable = true;
    return true;
  } catch (err) {
    logger.warn('[observability] Sentry init failed', err);
    return false;
  }
}

/** Capture an exception. Safe to call when Sentry isn't configured. */
export function captureException(err: unknown, context?: Record<string, unknown>): void {
  try {
    if (!initSentry()) {
      logger.error('[observability] unhandled error', err, context);
      return;
    }
    const Sentry = require('@sentry/nextjs') as typeof import('@sentry/nextjs');
    Sentry.captureException(err, { extra: context });
  } catch (sentryErr) {
    logger.error('[observability] captureException failed', err, sentryErr, context);
  }
}

/** Capture a message. */
export function captureMessage(
  msg: string,
  level: 'info' | 'warning' | 'error' = 'info',
  context?: Record<string, unknown>,
): void {
  try {
    if (!initSentry()) {
      logger.info(`[observability] ${level}: ${msg}`, context);
      return;
    }
    const Sentry = require('@sentry/nextjs') as typeof import('@sentry/nextjs');
    Sentry.captureMessage(msg, { level, extra: context });
  } catch (err) {
    logger.warn('[observability] captureMessage failed', err);
  }
}
