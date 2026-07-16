import { Suspense } from 'react';
import { AuthForm } from '@/components/auth/AuthForms';
import { AuthShell } from '@/components/auth/AuthShell';
import { isProviderConfigured } from '@/lib/oauth';
import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `${serverT('auth.signin', locale)} · PrompTesseract` };
}

export default async function LoginPage() {
  // Compute provider availability server-side so the OAuth buttons can be
  // disabled (instead of 503-failing on click) when an env is missing.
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
      mode="login"
      brandHeadline={t('auth.brandLoginHeadline')}
      brandDescription={t('auth.brandLoginDesc')}
      benefits={BENEFITS}
    >
      <Suspense>
        <AuthForm initialMode="login" providers={providers} />
      </Suspense>
    </AuthShell>
  );
}