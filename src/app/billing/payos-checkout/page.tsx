import { redirect } from 'next/navigation';

/**
 * Redirect wrapper (Phase 4A) — the unified entry is /billing/checkout.
 *
 * Preserves every search param (status, orderCode, plan, ...) so PayOS's
 * success/cancel return URLs continue to work after this wrapper takes
 * over. The PayOSCheckout component reads `status` and `orderCode` from
 * useSearchParams and renders the right branch.
 */
export default async function PayosCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  query.set('provider', 'payos');
  for (const [key, value] of Object.entries(params)) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      for (const v of value) query.append(key, v);
    } else {
      query.set(key, value);
    }
  }
  redirect(`/billing/checkout?${query.toString()}`);
}
