import { Suspense } from 'react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { LoginForm } from '@/components/auth/AuthForms';

export const metadata = { title: 'Đăng nhập' };

export default function LoginPage() {
  return (
    <>
      <Header />
      <main className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-6xl items-center justify-center px-4 py-12">
        <Suspense>
          <LoginForm />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
