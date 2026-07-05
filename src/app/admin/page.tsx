import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { getAdminStats } from '@/lib/admin-queries';
import { OverviewClient } from '@/components/admin/OverviewClient';

export const metadata = { title: 'Admin · Tổng quan' };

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
