import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { ForgotPasswordFormLazy } from '@/components/forgot-password/ForgotPasswordFormLazy';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `$Quên mật khẩu · PrompTesseract` };
}


export default function ForgotPasswordPage() {
  return (
    <>
      <Header />
      <main className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-6xl items-center justify-center px-4 py-12">
        <ForgotPasswordFormLazy />
      </main>
      <LandingFooter />
    </>
  );
}
