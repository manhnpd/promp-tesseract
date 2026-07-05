import { Suspense } from 'react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';

export const metadata = { title: 'Đặt lại mật khẩu' };

export default function ResetPasswordPage() {
  return (
    <>
      <Header />
      <main className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-6xl items-center justify-center px-4 py-12">
        <Suspense>
          <ResetPasswordForm />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
