import { Suspense } from 'react';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { VietQrClient } from '@/components/admin/VietQrClient';

export const dynamic = 'force-dynamic';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `VietQR · Admin · PrompTesseract` };
}


export default function VietQrAdminPage() {
  return (
    <AdminGuard>
      <Suspense
        fallback={
          <div className="p-8 text-center text-muted-foreground">t('common.loading')</div>
        }
      >
        <VietQrClient />
      </Suspense>
    </AdminGuard>
  );
}