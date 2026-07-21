import { redirect } from 'next/navigation';

/**
 * Redirect wrapper (Phase 4A) — the unified entry is /billing/checkout.
 *
 * Preserves every search param (session_id, plan, anything else) so the
 * VietQrContent flow that reads them from useSearchParams keeps working
 * unchanged. Just adds the `provider=vietqr` discriminator.
 */
export default async function VietQrPayPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  query.set('provider', 'vietqr');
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
