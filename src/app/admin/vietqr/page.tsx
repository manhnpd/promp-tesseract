import { Suspense } from 'react';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { VietQrClientLazy } from '@/components/admin/VietQrClientLazy';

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
        <VietQrClientLazy />
      </Suspense>
    </AdminGuard>
  );
}