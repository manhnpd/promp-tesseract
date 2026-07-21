/**
 * /admin/beta — Phase 2 admin page
 *
 * Lists beta_signups + feedback. The admin uses this for outreach
 * (which leads to convert) and product decisions (which feedback
 * categories to prioritize).
 */
import dynamic from 'next/dynamic';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import {
  getBetaStats,
  listBetaSignups,
  listFeedback,
  type BetaSignupRow,
  type FeedbackRow,
} from '@/lib/admin-queries';
import { getServerLocale, serverT } from '@/lib/i18n-server';

// Beta admin client is 242 lines of tab logic + CSV export. Lazy-load so
// the rest of the admin shell can render immediately.
const BetaAdminClient = dynamic(
  () => import('@/components/admin/BetaAdminClient').then((m) => m.BetaAdminClient),
  {
    loading: () => (
      <div className="space-y-3">
        <div className="h-10 w-48 animate-pulse rounded bg-secondary/40" />
        <div className="h-72 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Admin · Beta · PrompTesseract` };
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const PAGE_SIZE = 100;

export default async function AdminBetaPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const user = await dataGetUser();
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);

  if (!(await isAdminUser(user))) {
    return (
      <AdminGuard>
        <AdminShell me={user ? { id: String(user.id), email: user.email ?? '', name: user.name ?? null } : { id: '', email: '', name: null }} active="beta">
          <p className="text-muted-foreground">{t('error.unauthorized')}</p>
        </AdminShell>
      </AdminGuard>
    );
  }

  const tab = (Array.isArray(sp.tab) ? sp.tab[0] : sp.tab) ?? 'signups';
  const signups: BetaSignupRow[] = await listBetaSignups(PAGE_SIZE);
  const feedback: FeedbackRow[] = await listFeedback(PAGE_SIZE);
  const stats = await getBetaStats();

  return (
    <AdminGuard>
      <AdminShell me={user ? { id: String(user.id), email: user.email ?? '', name: user.name ?? null } : { id: '', email: '', name: null }} active="beta">
        <h1 className="mb-4 text-2xl font-bold tracking-tight">Beta & Feedback</h1>
        <BetaAdminClient
          initialTab={tab}
          signups={signups}
          feedback={feedback}
          stats={stats}
        />
      </AdminShell>
    </AdminGuard>
  );
}
