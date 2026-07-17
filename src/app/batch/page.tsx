import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { BatchClient } from '@/components/batch/BatchClient';
import { dataGetUser } from '@/lib/data';
import { getUserPlan, dailyLimit } from '@/lib/subscriptions';
import { getServerLocale, serverT } from '@/lib/i18n-server';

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
      <Footer />
    </>
  );
}
