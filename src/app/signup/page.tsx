import { Suspense } from 'react';
import { AuthForm } from '@/components/auth/AuthForms';
import { AuthShell } from '@/components/auth/AuthShell';
import { isProviderConfigured } from '@/lib/oauth';
import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `${serverT('auth.signup', locale)} · PrompTesseract` };
}

export default async function SignupPage() {
  const providers = {
    google: isProviderConfigured('google'),
    github: isProviderConfigured('github'),
  };
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);
  const BENEFITS = [
    { text: t('auth.benefit1') },
    { text: t('auth.benefit2') },
    { text: t('auth.benefit3') },
  ];
  return (
    <AuthShell
      mode="signup"
      brandHeadline={t('auth.brandSignupHeadline')}
      brandDescription={t('auth.brandSignupDesc')}
      benefits={BENEFITS}
    >
      <Suspense>
        <AuthForm initialMode="signup" providers={providers} />
      </Suspense>
    </AuthShell>
  );
}
