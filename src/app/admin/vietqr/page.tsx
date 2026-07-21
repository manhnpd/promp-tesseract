import { Suspense } from 'react';
import nextDynamic from 'next/dynamic';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { getServerLocale, serverT } from '@/lib/i18n-server';

// VietQR admin client polls /api/admin/billing/confirm-vietqr — pull it
// in lazily so the admin shell + guard render first. Alias avoids
// shadowing the page's `export const dynamic = 'force-dynamic'`.
const VietQrClient = nextDynamic(
  () => import('@/components/admin/VietQrClient').then((m) => m.VietQrClient),
  {
    loading: () => (
      <div className="p-8 text-center text-muted-foreground">
        {serverT('common.loading', 'vi')}
      </div>
    ),
  },
);

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `VietQR · Admin · PrompTesseract` };
}


export default async function VietQrAdminPage() {
  const locale = await getServerLocale();
  return (
    <AdminGuard>
      <Suspense
        fallback={
          <div className="p-8 text-center text-muted-foreground">{serverT('common.loading', locale)}</div>
        }
      >
        <VietQrClient />
      </Suspense>
    </AdminGuard>
  );
}