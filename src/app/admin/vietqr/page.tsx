import { Suspense } from 'react';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { VietQrClient } from '@/components/admin/VietQrClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'VietQR · Admin',
};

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