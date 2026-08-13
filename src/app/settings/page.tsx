import Link from 'next/link';
import nextDynamic from 'next/dynamic';
import { CheckCircle2, Info } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser } from '@/lib/data';
import { SettingsFormLazy } from '@/components/settingsLazy/SettingsFormLazy';
import { PlanCardLazy } from '@/components/settingsLazy/PlanCardLazy';
import { UsageStats } from '@/components/settings/UsageStats';
import { ApiKeyManagerLazy } from '@/components/apiLazy/ApiKeyManagerLazy';
import { getUserPlan } from '@/lib/repos/subscriptions';
import { getServerLocale, serverT } from '@/lib/i18n-server';

// SettingsTabs is the wrapper that ships the Tabs/TabPanel chrome +
// lazy-mounts each panel's client island. The page hands each panel
// as a JSX node — `<SettingsTabsLazy plan={<PlanCardLazy …/>} />` — so
// the four panels stay out of the page's initial chunk. Aliasing the
// dynamic import is defensive (in case a future refactor adds
// `export const dynamic` here).
const SettingsTabsLazy = nextDynamic(
  () => import('@/components/settings/SettingsTabs').then((m) => m.SettingsTabs),
  {
    loading: () => (
      <div className="mt-6 space-y-3">
        <div className="h-10 animate-pulse rounded-lg bg-secondary/40" />
        <div className="h-64 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: serverT('page.settings', locale) };
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ upgraded?: string; billing?: string }>;
}) {
  const user = await dataGetUser();
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);
  if (!user) {
    return (
      <>
        <Header />
        <main className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">{t('error.unauthorized')}</h1>
          <Link
            href="/login?next=/settings"
            className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-6 font-medium text-primary-foreground"
          >
            {t('auth.signin')}
          </Link>
        </main>
        <LandingFooter />
      </>
    );
  }

  const params = await searchParams;
  const plan = await getUserPlan(Number(user.id));
  // Phase A (1g): the Supabase backend indicator was cosmetic and
  // Supabase isn't in use. Always 'sqlite' now.
  const backend: 'sqlite' | 'supabase' = 'sqlite';

  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold">{t('page.settings')}</h1>
        <p className="mt-1 text-muted-foreground">{t('settings.subtitle')}</p>

        {params.upgraded === '1' ? (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="text-sm">
              <p className="font-semibold">{t('settings.upgradeSent')}</p>
              <p className="mt-1 text-emerald-700/80 dark:text-emerald-300/80">
                {t('settings.upgradeHint')}
              </p>
            </div>
          </div>
        ) : null}

        <div className="mt-6 flex items-start gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-700 dark:text-sky-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>{t('settings.vietqrNotice')}</p>
        </div>

        <SettingsTabsLazy
          usage={<UsageStats userId={user.id} />}
          plan={<PlanCardLazy plan={plan} />}
          apiKeys={
            <section className="rounded-2xl border border-border bg-card/40 p-6">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">API Keys</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t('settings.apiKeysDesc')}{' '}
                    <Link href="/docs/api" className="font-medium text-primary hover:underline">
                      /docs/api
                    </Link>
                    .
                  </p>
                </div>
              </div>
              <ApiKeyManagerLazy />
            </section>
          }
          profile={
            <SettingsFormLazy
              initial={{
                email: user.email,
                name: user.name ?? '',
              }}
              backend={backend}
            />
          }
        />
      </main>
      <LandingFooter />
    </>
  );
}
