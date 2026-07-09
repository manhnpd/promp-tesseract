/**
 * Marketplace fee math. Centralized so we can tweak the platform %
 * without hunting through API routes.
 */

export const PLATFORM_FEE_BPS = 3000; // 30% in basis points (1 bp = 0.01%)
export const MIN_PRICE_CENTS = 100; // $1.00 floor (prevents sub-cent edge cases)
export const MAX_PRICE_CENTS = 100_000; // $1000 ceiling for v1

/** Compute platform + seller amounts from a gross price. */
export function splitAmount(grossCents: number): {
  platformFeeCents: number;
  sellerNetCents: number;
} {
  const platformFeeCents = Math.round((grossCents * PLATFORM_FEE_BPS) / 10_000);
  const sellerNetCents = grossCents - platformFeeCents;
  return { platformFeeCents, sellerNetCents };
}

export function isValidPrice(priceCents: number): boolean {
  return Number.isInteger(priceCents) && priceCents >= MIN_PRICE_CENTS && priceCents <= MAX_PRICE_CENTS;
}