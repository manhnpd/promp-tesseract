import { describe, it, expect } from 'vitest';
import {
  verifyVnpayAmount,
  verifySepayAmount,
  verifyMomoAmount,
} from '@/lib/payment/guards';

/**
 * Contract: DB stores amount_cents = VND × 100.
 *   - 10,000 VND listing  →  amount_cents = 1,000,000
 *   - 50,000 VND listing  →  amount_cents = 5,000,000
 */

describe('verifyVnpayAmount (units: both sides are VND×100)', () => {
  it('accepts matching cents as a string', () => {
    expect(verifyVnpayAmount(1_000_000, '1000000')).toBe(true);
  });

  it('accepts matching cents as a number', () => {
    expect(verifyVnpayAmount(1_000_000, 1_000_000)).toBe(true);
  });

  it('rejects when the received amount differs by a unit', () => {
    expect(verifyVnpayAmount(1_000_000, '1000001')).toBe(false);
  });

  it('rejects when received is whole VND instead of cents (×100 off)', () => {
    // 10,000 VND sent as 10000, but DB expects 1,000,000 cents
    expect(verifyVnpayAmount(1_000_000, 10_000)).toBe(false);
  });

  it('rejects undefined, null, and empty strings', () => {
    expect(verifyVnpayAmount(1_000_000, undefined)).toBe(false);
    expect(verifyVnpayAmount(1_000_000, null)).toBe(false);
    expect(verifyVnpayAmount(1_000_000, '')).toBe(false);
    expect(verifyVnpayAmount(1_000_000, '   ')).toBe(false);
  });

  it('rejects non-numeric strings', () => {
    expect(verifyVnpayAmount(1_000_000, 'abc')).toBe(false);
    expect(verifyVnpayAmount(1_000_000, 'NaN')).toBe(false);
  });

  it('rejects NaN and Infinity', () => {
    expect(verifyVnpayAmount(1_000_000, NaN)).toBe(false);
    expect(verifyVnpayAmount(1_000_000, Infinity)).toBe(false);
  });
});

describe('verifySepayAmount (units: received is whole VND)', () => {
  it('accepts matching VND amount', () => {
    // listing 10,000 VND → amount_cents 1_000_000; webhook says amount=10000
    expect(verifySepayAmount(1_000_000, 10_000)).toBe(true);
  });

  it('accepts received as a numeric string', () => {
    expect(verifySepayAmount(1_000_000, '10000')).toBe(true);
  });

  /** The bug that motivated extracting these helpers. */
  it('rejects when received is raw cents instead of whole VND (×100 off)', () => {
    // Pre-fix comparison: payload.amount (whole VND) vs sale.amount_cents
    // would have falsely passed when an attacker sent 1_000_000 (raw cents).
    // After fix: this should NOT pass — it's a 10,000× overpay.
    expect(verifySepayAmount(1_000_000, 1_000_000)).toBe(false);
  });

  it('rejects underpayment', () => {
    expect(verifySepayAmount(1_000_000, 9_999)).toBe(false);
    expect(verifySepayAmount(1_000_000, 5_000)).toBe(false);
  });

  it('rejects missing value', () => {
    expect(verifySepayAmount(1_000_000, undefined)).toBe(false);
    expect(verifySepayAmount(1_000_000, null)).toBe(false);
    expect(verifySepayAmount(1_000_000, '')).toBe(false);
  });

  it('handles fractional cents gracefully (rounds expected to whole VND)', () => {
    // amount_cents = 1_000_050 → expectedVnd = round(1000050/100) = 10001 (rounded)
    // receive exact rounded amount should match.
    expect(verifySepayAmount(1_000_050, 10_001)).toBe(true);
  });
});

describe('verifyMomoAmount (units: received is whole VND)', () => {
  it('accepts matching VND amount', () => {
    expect(verifyMomoAmount(5_000_000, 50_000)).toBe(true);
  });

  it('accepts received as a numeric string', () => {
    expect(verifyMomoAmount(5_000_000, '50000')).toBe(true);
  });

  it('rejects when received is raw cents (×100 off) — same shape as SePay bug', () => {
    expect(verifyMomoAmount(5_000_000, 5_000_000)).toBe(false);
  });

  it('rejects partial / zero payments', () => {
    expect(verifyMomoAmount(5_000_000, 0)).toBe(false);
    expect(verifyMomoAmount(5_000_000, 49_999)).toBe(false);
  });

  it('rejects missing value', () => {
    expect(verifyMomoAmount(5_000_000, undefined)).toBe(false);
    expect(verifyMomoAmount(5_000_000, null)).toBe(false);
    expect(verifyMomoAmount(5_000_000, '')).toBe(false);
    expect(verifyMomoAmount(5_000_000, 'abc')).toBe(false);
  });

  it('handles large typical listing amounts', () => {
    // 1,000,000 VND listing (≈ $40 USD) → amount_cents = 100_000_000
    expect(verifyMomoAmount(100_000_000, 1_000_000)).toBe(true);
    expect(verifyMomoAmount(100_000_000, 999_999)).toBe(false);
  });
});
