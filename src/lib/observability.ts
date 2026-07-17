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

let _posthog: PostHog | null = null;
let _posthogInitTried = false;

function getPostHog(): PostHog | null {
  if (_posthogInitTried) return _posthog;
  _posthogInitTried = true;
  if (typeof window === 'undefined') return null; // server: use server SDK if needed
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) {
    logger.debug('[observability] NEXT_PUBLIC_POSTHOG_KEY not set — events are dropped');
    return null;
  }
  try {
    // Lazy import so the SDK doesn't crash on the server (where window
    // is undefined and posthog-js throws on construction).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const posthog = require('posthog-js').default as typeof import('posthog-js').default;
    posthog.init(key, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
      capture_pageview: false, // we'll capture manually on enhance events
      capture_pageleave: true,
      autocapture: false, // explicit only
      // Don't double-init if Next.js HMR re-evaluates the module
      loaded: (_posthog) => {
        _posthog = _posthog;
      },
    });
    _posthog = posthog;
    return posthog;
  } catch (err) {
    logger.warn('[observability] PostHog init failed', err);
    return null;
  }
}

/**
 * Fire-and-forget event capture. Safe to call on both server and
 * client; on the server we currently no-op (no server PostHog SDK
 * installed — add posthog-node later if server-side analytics are
 * needed). The function never throws.
 */
export function capture(event: string, properties?: Record<string, unknown>): void {
  try {
    if (typeof window === 'undefined') return; // server-side: no-op for now
    const ph = getPostHog();
    if (!ph) return;
    ph.capture(event, properties);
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
    const ph = getPostHog();
    if (!ph) return;
    ph.identify(userId, traits);
  } catch (err) {
    logger.warn('[observability] identify failed', err);
  }
}

export function reset(): void {
  try {
    if (typeof window === 'undefined') return;
    const ph = getPostHog();
    if (!ph) return;
    ph.reset();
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
    // eslint-disable-next-line @typescript-eslint/no-require-imports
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
    // eslint-disable-next-line @typescript-eslint/no-require-imports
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
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Sentry = require('@sentry/nextjs') as typeof import('@sentry/nextjs');
    Sentry.captureMessage(msg, { level, extra: context });
  } catch (err) {
    logger.warn('[observability] captureMessage failed', err);
  }
}
