import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser, dataListMyPrompts } from '@/lib/data';
import { getServerLocale, serverT } from '@/lib/i18n-server';

// DashboardList is 442 lines with 14 lucide-react icons, search/filter
// state, bulk-action logic, and a CommandPalette import. Lazy-load so
// the dashboard route header renders immediately while the table chunk
// ships in the background. Server-component `next/dynamic` doesn't
// support `ssr: false`; the page stays interactive because the
// DashboardList chunk arrives after the rest of the chrome.
const DashboardList = dynamic(
  () => import('@/components/dashboard/DashboardList').then((m) => m.DashboardList),
  {
    loading: () => (
      <div className="mt-6 space-y-2">
        <div className="h-12 animate-pulse rounded-lg bg-secondary/40" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-lg bg-secondary/30" />
        ))}
      </div>
    ),
  },
);

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: serverT('dashboard.title', locale) };
}

export default async function DashboardPage() {
  const user = await dataGetUser();
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);
  if (!user) {
    return (
      <>
        <Header />
        <main className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">{t('error.unauthorized')}</h1>
          <p className="mt-2 text-muted-foreground">{t('auth.signinSubtitle')}</p>
          <Link
            href="/login?next=/dashboard"
            className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-6 font-medium text-primary-foreground"
          >
            {t('auth.signin')}
          </Link>
        </main>
        <LandingFooter />
      </>
    );
  }

  const rows = await dataListMyPrompts(user.id, 100);

  const prompts = rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    original: r.original,
    enhanced: r.enhanced,
    changes: Array.isArray(r.changes) ? r.changes : [],
    quality: r.quality ?? {},
    model: r.model,
    framework: r.framework,
    language: r.language,
    isPublic: !!r.is_public,
    viewCount: r.view_count,
    createdAt: r.created_at,
  }));

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-3xl font-bold">{t('dashboard.title')} — {user.name || user.email}</h1>
            <p className="mt-1 text-muted-foreground">
              {prompts.length} {t('dashboard.allPrompts')}
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            {t('dashboard.newPrompt')}
          </Link>
        </div>

        <DashboardList prompts={prompts} />
      </main>
      <LandingFooter />
    </>
  );
}
