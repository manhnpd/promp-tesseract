import { Suspense } from 'react';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { VietQrContent } from './VietQrContent';

export const dynamic = 'force-dynamic';

export default async function VietQrPayPage() {
  const locale = await getServerLocale();
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-16 text-center">
          <p className="text-muted-foreground">{serverT('common.loading', locale)}</p>
        </main>
      }
    >
      <VietQrContent />
    </Suspense>
  );
}