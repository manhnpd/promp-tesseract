'use client';

import { useEffect } from 'react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';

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
    <>
      <Header />
      <main className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center px-4 py-16 text-center">
        <p className="text-5xl font-bold text-destructive">⚠</p>
        <h1 className="mt-4 text-2xl font-bold">Có lỗi xảy ra</h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          {error.message || 'Lỗi không xác định. Vui lòng thử lại.'}
        </p>
        <button
          onClick={reset}
          className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-6 font-medium text-primary-foreground hover:bg-primary/90"
        >
          Thử lại
        </button>
      </main>
      <Footer />
    </>
  );
}
