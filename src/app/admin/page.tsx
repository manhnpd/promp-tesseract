import dynamic from 'next/dynamic';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { getAdminStats } from '@/lib/admin-queries';

// Overview client is 253 lines of stat cards + tables. Lazy-load so the
// admin shell renders while the overview chunk fetches. The admin
// sidebar (active route highlight, role guard) still ships eagerly.
const OverviewClient = dynamic(
  () => import('@/components/admin/OverviewClient').then((m) => m.OverviewClient),
  {
    loading: () => (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg bg-secondary/40" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Admin · Tổng quan · PrompTesseract` };
}


export default async function AdminOverviewPage() {
  return (
    <AdminGuard>
      <AdminInner />
    </AdminGuard>
  );
}

async function AdminInner() {
  // AdminGuard ensures this is reached only by admins
  const user = await dataGetUser();
  if (!user) return null; // already redirected
  const stats = await getAdminStats();
  return (
    <AdminShell
      me={{ id: user.id, email: user.email, name: user.name }}
      active="overview"
    >
      <OverviewClient stats={stats} />
    </AdminShell>
  );
}
