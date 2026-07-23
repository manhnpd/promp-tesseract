import Link from 'next/link';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center px-4 py-16 text-center">
        <p className="text-7xl font-bold text-gradient">404</p>
        <h1 className="mt-4 text-2xl font-bold">Trang không tồn tại</h1>
        <p className="mt-2 text-muted-foreground">
          Liên kết có thể đã hết hạn hoặc bị xoá.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-6 font-medium text-primary-foreground hover:bg-primary/90"
        >
          ← Về trang chủ
        </Link>
      </main>
      <LandingFooter />
    </>
  );
}
