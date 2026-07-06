import { Suspense } from 'react';
import { MockPayContent } from './MockPayContent';

export const dynamic = 'force-dynamic';

export default function MockPayPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-16 text-center">
          <p className="text-muted-foreground">Đang tải...</p>
        </main>
      }
    >
      <MockPayContent />
    </Suspense>
  );
}