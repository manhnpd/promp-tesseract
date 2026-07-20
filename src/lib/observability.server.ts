/**
 * Server-only observability — Phase 2.
 *
 * Mirrors the client-side `observability.ts` API but routes through a
 * Node PostHog SDK (posthog-node) when `POSTHOG_API_KEY` is set, otherwise
 * falls back to structured `console.info('[obs] ...')` lines. Stripe webhooks
 * and admin-confirm flows call `captureServer(...)` here so funnel events
 * actually reach analytics — previously these were silent no-ops because the
 * client PostHog SDK can't run in a Node request context.
 *
 * Lazy-loaded SDK + env-gated init keeps cold start cheap and avoids crashing
 * when no key is configured (e.g. local dev, preview deploys).
 */

import 'server-only';

interface PostHogLike {
  capture: (props: {
    distinctId: string;
    event: string;
    properties?: Record<string, unknown>;
    timestamp?: Date;
  }) => void;
  flush?: () => Promise<void> | void;
  shutdown?: () => Promise<void> | void;
}

let _ph: PostHogLike | null = null;
let _phInitTried = false;
let _phAvailable = false;

function getPostHog(): PostHogLike | null {
  if (_phInitTried) return _ph;
  _phInitTried = true;

  const key = process.env.POSTHOG_API_KEY ?? process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return null;

  // posthog-node is an optional peer dep — install only when analytics
  // is needed. Until then we fall back to console.info so event ordering
  // is preserved in Vercel logs.
  try {
    const { PostHog } = require('posthog-node') as {
      PostHog: new (apiKey: string, opts: { host: string }) => PostHogLike;
    };
    _ph = new PostHog(key, {
      host: process.env.POSTHOG_HOST ?? process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
    });
    _phAvailable = true;
    return _ph;
  } catch {
    // posthog-node not installed; fall through to console.info
    return null;
  }
}

/**
 * Server-side event capture. Called from webhook handlers (Stripe, PayOS,
 * VND providers), admin confirm flows, and the reconciliation cron.
 *
 * Never throws — every error path returns silently so a failed analytics
 * call never blocks a payment handler.
 */
export function captureServer(
  event: string,
  properties?: Record<string, unknown>,
  options: { distinctId?: string; timestamp?: Date } = {},
): void {
  const props = { ...properties, server: true };
  try {
    const ph = getPostHog();
    if (ph) {
      ph.capture({
        distinctId: options.distinctId ?? 'system',
        event,
        properties: props,
        timestamp: options.timestamp,
      });
      return;
    }
    // Fallback: structured console line so events remain visible in
    // Vercel logs when no analytics SDK is configured.
    console.info('[obs]', event, JSON.stringify(props));
  } catch (err) {
    console.warn('[observability.server] capture failed', event, err);
  }
}

/**
 * Identify a user to PostHog server-side. Used by webhook handlers when
 * a payment completes for a known user_id so the funnel shows up under
 * the right person profile.
 */
export function setUserServer(
  userId: string | number,
  traits?: Record<string, unknown>,
): void {
  try {
    const ph = getPostHog();
    if (!ph) return;
    // posthog-node uses identify() on the PostHog class; we don't have
    // a typed shape here, so we approximate via a capture with $identify.
    if (typeof (ph as unknown as { identify?: (props: unknown) => void }).identify === 'function') {
      (ph as unknown as { identify: (p: unknown) => void }).identify({
        distinctId: String(userId),
        properties: traits,
      });
    }
  } catch (err) {
    console.warn('[observability.server] setUser failed', err);
  }
}

/**
 * Best-effort flush — call from request `unhandledrejection` paths or
 * when the server is shutting down to make sure queued events land.
 */
export async function flushServer(): Promise<void> {
  try {
    const ph = getPostHog();
    if (ph?.flush) await ph.flush();
  } catch {
    /* noop */
  }
}

export function isServerObservabilityAvailable(): boolean {
  return _phAvailable;
}
