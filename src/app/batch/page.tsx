import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import nextDynamic from 'next/dynamic';
import { dataGetUser } from '@/lib/data';
import { getUserPlan, dailyLimit } from '@/lib/repos/subscriptions';
import { getServerLocale, serverT } from '@/lib/i18n-server';

// BatchClient is 476 lines with file upload (drag/drop), CSV/JSON
// parsing, progress polling, and the bulk-submit state machine. Lazy-
// load so the marketing header + the route chrome render immediately
// while the upload chunk ships in the background. Aliasing the dynamic
// import as `nextDynamic` is defensive against future route config.
const BatchClient = nextDynamic(
  () => import('@/components/batch/BatchClient').then((m) => m.BatchClient),
  {
    loading: () => (
      <div className="mt-8 space-y-4">
        <div className="h-40 animate-pulse rounded-2xl border-2 border-dashed border-border bg-secondary/30" />
        <div className="h-12 animate-pulse rounded-lg bg-secondary/40" />
      </div>
    ),
  },
);

export async function generateMetadata() {
  const locale = await getServerLocale();
  return {
    title: `Batch Enhance · ${serverT('batch.title', locale)}`,
    description: serverT('batch.description', locale),
  };
}

export default async function BatchPage() {
  const user = await dataGetUser();
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);
  const plan = user ? await getUserPlan(Number(user.id)) : 'free';
  const limit = dailyLimit(plan as 'free' | 'pro' | 'team');

  // Note: remaining could be computed by reading ratelimit.ts in-memory store.
  // For accuracy, the real-time count comes from `/api/batch` returning 429.
  // We show `limit` as a conservative estimate here.
  const remaining = limit;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold sm:text-4xl">Batch Enhance</h1>
        <p className="mt-2 text-muted-foreground">
          {t('batch.subtitle')}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t('batch.requireAuth')}
        </p>
        <div className="mt-8">
          <BatchClient
            initialRemaining={remaining}
            initialLimit={limit}
            initialPlan={plan as 'free' | 'pro' | 'team'}
          />
        </div>
      </main>
      <LandingFooter />
    </>
  );
}
