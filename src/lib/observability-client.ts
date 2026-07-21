'use client';

import type { PostHog } from 'posthog-js';

let posthogPromise: Promise<PostHog | null> | null = null;

function getPostHog(): Promise<PostHog | null> {
  if (posthogPromise) return posthogPromise;
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) {
    posthogPromise = Promise.resolve(null);
    return posthogPromise;
  }

  posthogPromise = import('posthog-js')
    .then(({ default: posthog }) => {
      posthog.init(key, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
        capture_pageview: false,
        capture_pageleave: true,
        autocapture: false,
      });
      return posthog;
    })
    .catch((error) => {
      console.warn('[observability] PostHog init failed', error);
      return null;
    });

  return posthogPromise;
}

/** Fire-and-forget analytics capture without importing server observability. */
export function captureClient(
  event: string,
  properties?: Record<string, unknown>,
): void {
  void getPostHog().then((posthog) => {
    try {
      posthog?.capture(event, properties);
    } catch (error) {
      console.warn(`[observability] capture(${event}) failed`, error);
    }
  });
}
