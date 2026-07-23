/**
 * /admin/beta — Phase 2 admin page
 *
 * Lists beta_signups + feedback. The admin uses this for outreach
 * (which leads to convert) and product decisions (which feedback
 * categories to prioritize).
 */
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
import { BetaAdminClientLazy } from '@/components/admin/BetaAdminClientLazy';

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
        <BetaAdminClientLazy
          initialTab={tab}
          signups={signups}
          feedback={feedback}
          stats={stats}
        />
      </AdminShell>
    </AdminGuard>
  );
}
