import { Suspense } from 'react';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { BillingSuccessClient } from './BillingSuccessClient';

export const dynamic = 'force-dynamic';

export default function BillingSuccessPage() {
  return (
    <Suspense fallback={<BillingSuccessLoading />}>
      <BillingSuccessClient />
    </Suspense>
  );
}

function BillingSuccessLoading() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-muted-foreground">Đang tải...</p>
    </main>
  );
}
