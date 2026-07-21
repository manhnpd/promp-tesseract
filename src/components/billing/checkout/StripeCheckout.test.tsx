// @vitest-environment happy-dom

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { ToastProvider } from '@/components/ui/Toast';
import { StripeCheckout } from './StripeCheckout';

// Stub the i18n hook — ToastProvider calls useT() which reads localStorage,
// and StripeCheckout calls useT() too. We don't care about translations
// here; we just need a stable function reference so the effect doesn't
// re-fire on every render.
vi.mock('@/lib/i18n', () => ({
  useT: () => ({
    t: (key: string) => key,
    locale: 'vi' as const,
    setLocale: () => {},
  }),
}));

// Renders <StripeCheckout> inside a real ToastProvider and verifies the
// retry-cap guard. Without the cap, an unstable `toast` reference would
// re-trigger the fetch effect on every render — see Toast.tsx.
function renderStripeCheckout(plan: 'pro' | 'team' = 'pro') {
  return render(
    <ToastProvider>
      <StripeCheckout plan={plan} />
    </ToastProvider>,
  );
}

describe('StripeCheckout — retry cap', () => {
  let fetchSpy: ReturnType<typeof vi.fn>;
  const realFetch = global.fetch;

  beforeEach(() => {
    fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'Chưa đăng nhập' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    global.fetch = fetchSpy as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = realFetch;
    vi.restoreAllMocks();
  });

  it('caps fetch attempts at 3 even if the effect re-fires', async () => {
    renderStripeCheckout('pro');

    // Wait for the effect to settle. Without the guard, an infinite loop
    // would have made this assertion impossible (we'd still be spinning).
    await waitFor(
      () => {
        expect(fetchSpy).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );

    // Give any runaway re-renders a chance to fire more requests.
    await new Promise((r) => setTimeout(r, 200));

    // The cap is MAX_CHECKOUT_ATTEMPTS = 3. Allow a tiny slack to absorb
    // React 19 strict-mode double-invocation but assert we don't go past
    // 3 + 2 slack = 5 calls.
    expect(fetchSpy.mock.calls.length).toBeLessThanOrEqual(5);
    expect(fetchSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
  });

  it('does not call fetch after step transitions to "error"', async () => {
    fetchSpy.mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ message: 'Chưa đăng nhập' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    renderStripeCheckout('team');

    await waitFor(
      () => {
        expect(fetchSpy).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );

    // Wait long enough for the error path to render and the state to settle.
    await new Promise((r) => setTimeout(r, 200));
    const callsAfterFirstRender = fetchSpy.mock.calls.length;

    // If the cap works, no new fetch should be issued even after a delay.
    await new Promise((r) => setTimeout(r, 200));
    expect(fetchSpy.mock.calls.length).toBe(callsAfterFirstRender);
  });
});
