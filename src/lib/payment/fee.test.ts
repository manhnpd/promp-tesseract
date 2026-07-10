import { describe, it, expect } from 'vitest';
import { splitAmount, isValidPrice, PLATFORM_FEE_BPS, MIN_PRICE_CENTS, MAX_PRICE_CENTS } from '@/lib/marketplace/fee';

describe('splitAmount', () => {
  it('extracts 30% platform fee from gross amount', () => {
    expect(splitAmount(10_000)).toEqual({ platformFeeCents: 3_000, sellerNetCents: 7_000 });
  });

  it('handles small amounts', () => {
    expect(splitAmount(100)).toEqual({ platformFeeCents: 30, sellerNetCents: 70 });
  });

  it('rounds fractional cents to nearest whole', () => {
    // 12345 * 3000 / 10000 = 3703.5 → rounds to 3704
    expect(splitAmount(12_345)).toEqual({ platformFeeCents: 3704, sellerNetCents: 8641 });
  });

  it('zero amount returns zero fees', () => {
    expect(splitAmount(0)).toEqual({ platformFeeCents: 0, sellerNetCents: 0 });
  });

  it('large amounts stay accurate', () => {
    // 1M * 30% = 300k fee, 700k to seller
    expect(splitAmount(1_000_000)).toEqual({ platformFeeCents: 300_000, sellerNetCents: 700_000 });
  });

  it('platform fee + seller net always equal gross', () => {
    for (const cents of [100, 1_000, 5_000, 9_999, 12_345, 100_000, 999_999]) {
      const { platformFeeCents, sellerNetCents } = splitAmount(cents);
      expect(platformFeeCents + sellerNetCents).toBe(cents);
    }
  });

  it('exposes the platform fee rate', () => {
    expect(PLATFORM_FEE_BPS).toBe(3000); // 30%
  });
});

describe('isValidPrice', () => {
  it('accepts prices within the valid range', () => {
    expect(isValidPrice(MIN_PRICE_CENTS)).toBe(true);
    expect(isValidPrice(5_000)).toBe(true);
    expect(isValidPrice(MAX_PRICE_CENTS)).toBe(true);
  });

  it('rejects prices below minimum', () => {
    expect(isValidPrice(MIN_PRICE_CENTS - 1)).toBe(false);
    expect(isValidPrice(0)).toBe(false);
  });

  it('rejects prices above maximum', () => {
    expect(isValidPrice(MAX_PRICE_CENTS + 1)).toBe(false);
    expect(isValidPrice(99_999_999)).toBe(false);
  });

  it('rejects non-integer values', () => {
    expect(isValidPrice(99.5)).toBe(false);
    expect(isValidPrice(NaN)).toBe(false);
    expect(isValidPrice(Infinity)).toBe(false);
  });
});