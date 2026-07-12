/**
 * Per-provider amount-guard helpers for IPN / webhook verification.
 *
 * Each marketplace-sale row stores `amount_cents` = VND × 100 (a 10,000 VND
 * listing has `amount_cents = 1_000_000`). The three VND providers represent
 * the same number in different units on the wire:
 *
 *   - VNPay  → `vnp_Amount` is VND × 100       (matches DB unit, no conversion)
 *   - SePay  → `amount`     is whole VND       (DB / 100)
 *   - MoMo   → `amount`     is whole VND       (DB / 100)
 *
 * Before these helpers the inline guards duplicated the unit-conversion
 * logic inline, which previously shipped with a ×100 bug on SePay. Keeping
 * the conversion in one place makes the contract auditable via unit tests.
 */

export type AmountMismatch = {
  ok: false;
  expected: number;
  received: number | null;
  reason: 'nan' | 'mismatch';
};

export type AmountMatch = {
  ok: true;
  expected: number;
  received: number;
};

/** VNPay: both sides are VND × 100 (cents). */
export function verifyVnpayAmount(
  expectedCents: number,
  receivedCents: number | string | undefined | null,
): boolean {
  const received = toFiniteNumber(receivedCents);
  if (received === null) return false;
  return received === expectedCents;
}

/** SePay: `amount` is whole VND. DB is cents×100 → divide by 100. */
export function verifySepayAmount(
  expectedCents: number,
  receivedVnd: number | string | undefined | null,
): boolean {
  const received = toFiniteNumber(receivedVnd);
  if (received === null) return false;
  // expectedCents is X * 100; divide to whole VND. Allow minor float drift
  // by rounding to integer VND before compare.
  const expectedVnd = Math.round(expectedCents / 100);
  return received === expectedVnd;
}

/** MoMo: `amount` is whole VND. DB is cents×100 → divide by 100. */
export function verifyMomoAmount(
  expectedCents: number,
  receivedVnd: number | string | undefined | null,
): boolean {
  const received = toFiniteNumber(receivedVnd);
  if (received === null) return false;
  const expectedVnd = Math.round(expectedCents / 100);
  return received === expectedVnd;
}

/**
 * Coerce a value to a finite number. Returns `null` for undefined, empty
 * strings, NaN, Infinity, or any non-numeric input. Strings are parsed as
 * decimals (matches `Number()` semantics, but rejects whitespace / "").
 */
function toFiniteNumber(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
