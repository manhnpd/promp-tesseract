'use client';

import { useEffect } from 'react';
import Link from 'next/link';

/**
 * Global error boundary.
 *
 * IMPORTANT: do NOT import `Header` / `Footer` from the layout here.
 * `error.tsx` is bundled as a client component, and the layout's server
 * components (which depend on `next/headers` via iron-session) would be
 * pulled into the client chunk, breaking the production build.
 * We duplicate the minimal chrome here to keep this file self-contained.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="vi">
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <main className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center px-4 py-16 text-center">
          <p className="text-5xl font-bold text-destructive">⚠</p>
          <h1 className="mt-4 text-2xl font-bold">Có lỗi xảy ra</h1>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            {error.message || 'Lỗi không xác định. Vui lòng thử lại.'}
          </p>
          <div className="mt-6 flex gap-3">
            <button
              onClick={reset}
              className="inline-flex h-10 items-center rounded-lg bg-primary px-6 font-medium text-primary-foreground hover:bg-primary/90"
            >
              Thử lại
            </button>
            <Link
              href="/"
              className="inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-secondary"
            >
              Về trang chủ
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}