const FX_API_URL = 'https://api.exchangerate-api.com/v4/latest/USD';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5_000;

export const FALLBACK_USD_TO_VND = 25_000;

let cachedRate: number | null = null;
let cachedAt = 0;

/**
 * Get the current USD→VND exchange rate. Fetches from a free public API,
 * caches for 24h via module-level memo, falls back to FALLBACK_USD_TO_VND on
 * any network/parse error so payment webhooks never block on a flaky FX
 * provider.
 */
export async function getUsdToVndRate(): Promise<number> {
  const now = Date.now();
  if (cachedRate !== null && now - cachedAt < CACHE_TTL_MS) {
    return cachedRate;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(FX_API_URL, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`FX API returned HTTP ${response.status}`);
    }

    const payload: unknown = await response.json();
    const rawRate =
      typeof payload === 'object' && payload !== null && 'rates' in payload
        ? (payload.rates as unknown)
        : undefined;
    const rawVnd =
      typeof rawRate === 'object' && rawRate !== null && 'VND' in rawRate
        ? (rawRate.VND as unknown)
        : undefined;
    const rate = typeof rawVnd === 'number' ? rawVnd : Number(rawVnd);

    if (!Number.isFinite(rate) || rate <= 0) {
      throw new Error('FX API returned an invalid USD/VND rate');
    }

    cachedRate = rate;
    cachedAt = Date.now();
    return rate;
  } catch (err) {
    console.warn(
      '[fx] USD/VND lookup failed; using fallback rate',
      err instanceof Error ? err.message : err,
    );
    cachedRate = FALLBACK_USD_TO_VND;
    cachedAt = Date.now();
    return FALLBACK_USD_TO_VND;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getVndFromUsdCents(usdCents: number): Promise<number> {
  const rate = await getUsdToVndRate();
  return Math.round((usdCents / 100) * rate);
}
