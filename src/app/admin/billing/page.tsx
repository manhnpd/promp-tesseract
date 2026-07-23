import { Suspense } from 'react';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { BillingDashboardClient } from '@/components/admin/billing/BillingDashboardClient';
import { getAdminBillingMetrics } from '@/lib/admin-billing-metrics';
import { getServerLocale, serverT } from '@/lib/i18n-server';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Admin · Billing · PrompTesseract` };
}

export default async function AdminBillingPage() {
  return (
    <AdminGuard>
      <BillingInner />
    </AdminGuard>
  );
}

async function BillingInner() {
  // Fan out the two independent fetches in parallel. The previous
  // serial chain `user → locale → metrics` waited on sum(t); the
  // account lookup and the metrics block are independent so we can
  // overlap them. `dataGetUser` is request-cached via React.cache()
  // so the AdminGuard's own call doesn't double the DB load.
  const [me, locale] = await Promise.all([dataGetUser(), getServerLocale()]);
  if (!me) return null;
  const metrics = await getAdminBillingMetrics();
  return (
    <AdminShell
      me={{ id: me.id, email: me.email, name: me.name }}
      active="billing"
    >
      <Suspense
        fallback={
          <div className="p-8 text-center text-muted-foreground">
            {serverT('common.loading', locale)}
          </div>
        }
      >
        <BillingDashboardClient metrics={metrics} />
      </Suspense>
    </AdminShell>
  );
}
