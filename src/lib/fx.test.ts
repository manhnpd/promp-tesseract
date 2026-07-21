import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('fx module', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('converts USD cents to a positive VND amount', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(
          JSON.stringify({ base: 'USD', rates: { VND: 25_000, EUR: 0.9 } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );

    const { getVndFromUsdCents, FALLBACK_USD_TO_VND } = await import('./fx');
    const vnd = await getVndFromUsdCents(100); // $1.00

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vnd).toBeGreaterThan(0);
    // 100 cents = $1 → 1 USD * 25_000 VND/USD = 25_000 VND
    expect(vnd).toBe(25_000);
    // Sanity check the fallback export stays in lockstep with the test expectation.
    expect(FALLBACK_USD_TO_VND).toBe(25_000);
  });

  it('falls back to the static rate when fetch throws', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network down'));

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { getUsdToVndRate, getVndFromUsdCents, FALLBACK_USD_TO_VND } =
      await import('./fx');

    const rate = await getUsdToVndRate();
    expect(rate).toBe(FALLBACK_USD_TO_VND);

    // 200 USD cents → 2 USD * 25_000 = 50_000 VND via the fallback rate.
    const vnd = await getVndFromUsdCents(200);
    expect(vnd).toBe(2 * FALLBACK_USD_TO_VND);

    expect(warnSpy).toHaveBeenCalled();
  });

  it('falls back to the static rate when the payload is malformed', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ base: 'USD' /* no rates */ }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const { getUsdToVndRate, FALLBACK_USD_TO_VND } = await import('./fx');
    const rate = await getUsdToVndRate();
    expect(rate).toBe(FALLBACK_USD_TO_VND);
  });
});
