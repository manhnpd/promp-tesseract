'use client';

import nextDynamic from 'next/dynamic';

/**
 * Client-only lazy boundary for the VietQR admin client. Lives in
 * its own 'use client' file so the server-component page can import
 * it without tripping Next.js 16's "ssr: false not allowed in Server
 * Component" check. The route already declares
 * `export const dynamic = 'force-dynamic'`, so the import MUST be
 * aliased as `nextDynamic` to avoid the route-config-vs-import
 * shadow trap.
 *
 * VietQrClient polls /api/admin/billing/confirm-vietqr — pulling it
 * out of the admin chunk keeps the AdminGuard + AdminShell
 * responsive while the polling client hydrates.
 */
const VietQrClient = nextDynamic(
  () =>
    import('@/components/admin/VietQrClient').then((m) => m.VietQrClient),
  {
    ssr: false,
    loading: () => (
      <div className="p-8 text-center text-muted-foreground">Đang tải…</div>
    ),
  },
);

export function VietQrClientLazy() {
  return <VietQrClient />;
}