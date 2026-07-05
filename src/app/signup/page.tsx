import { Suspense } from 'react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { SignupForm } from '@/components/auth/AuthForms';

export const metadata = { title: 'Đăng ký' };

export default function SignupPage() {
  return (
    <>
      <Header />
      <main className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-6xl items-center justify-center px-4 py-12">
        <Suspense>
          <SignupForm />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
