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
  const me = await dataGetUser();
  if (!me) return null;
  const locale = await getServerLocale();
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
