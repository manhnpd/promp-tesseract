'use client';

import dynamic from 'next/dynamic';
import { Card } from '@/components/enhance/Select';
import type { AdminBillingMetrics } from '@/lib/admin-billing-metrics';

// All four sub-components are lazy-loaded so recharts (~400KB) and any
// future heavier dep (date pickers, table libs) don't ship until an admin
// actually visits this page. Each `dynamic` boundary becomes its own chunk
// and only the sub-tree the user is looking at gets pulled in. MrrChart /
// ProviderMixChart already imported recharts — funnel + dunning get the
// same isolation so the wrapper isn't the boundary that drags recharts
// into the parent admin chunk.
const MrrChart = dynamic(
  () => import('./MrrChart').then((module) => module.MrrChart),
  {
    ssr: false,
    loading: () => <div className="h-56 animate-pulse rounded-lg bg-secondary/40" />,
  },
);

const ProviderMixChart = dynamic(
  () => import('./ProviderMixChart').then((module) => module.ProviderMixChart),
  {
    ssr: false,
    loading: () => <div className="h-72 animate-pulse rounded-lg bg-secondary/40" />,
  },
);

const ConversionFunnelChart = dynamic(
  () => import('./ConversionFunnelChart').then((module) => module.ConversionFunnelChart),
  {
    ssr: false,
    loading: () => <div className="h-56 animate-pulse rounded-lg bg-secondary/40" />,
  },
);

const DunningQueueTable = dynamic(
  () => import('./DunningQueueTable').then((module) => module.DunningQueueTable),
  {
    ssr: false,
    loading: () => <div className="h-56 animate-pulse rounded-lg bg-secondary/40" />,
  },
);

interface Props {
  metrics: AdminBillingMetrics;
}

const vndFormatter = new Intl.NumberFormat('vi-VN');

export function BillingDashboardClient({ metrics }: Props) {
  const { mrr, arpu, conversionFunnel, providerMix, dunningQueue } = metrics;
  return (
    <div className="space-y-6 animate-fade-in">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Billing Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            MRR · ARPU · phễu chuyển đổi · dunning queue
          </p>
        </div>
      </header>

      {/* Top KPI row */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">MRR (tháng này)</p>
          <p className="mt-2 text-2xl font-bold tabular-nums">{vndFormatter.format(mrr.current)} ₫</p>
          <p className="text-xs text-muted-foreground">
            {mrr.trend.length} điểm dữ liệu
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">ARPU (tháng này)</p>
          <p className="mt-2 text-2xl font-bold tabular-nums">{vndFormatter.format(arpu.arpuVnd)} ₫</p>
          <p className="text-xs text-muted-foreground">
            {arpu.payingUsers} paying users
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">
            Dunning queue
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums">{dunningQueue.length}</p>
          <p className="text-xs text-muted-foreground">users cần nhắc nhở</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">
            Conversion (cuối cùng)
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {conversionFunnel[conversionFunnel.length - 1]?.count ?? 0}
          </p>
          <p className="text-xs text-muted-foreground">active subscriber (tháng)</p>
        </Card>
      </section>

      {/* Charts row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <MrrChart trend={mrr.trend} currentVnd={mrr.current} />
        </Card>
        <Card className="p-5">
          <ProviderMixChart data={providerMix} />
        </Card>
      </div>

      {/* Funnel + Dunning */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <ConversionFunnelChart data={conversionFunnel} />
        </Card>
        <Card className="p-5">
          <DunningQueueTable rows={dunningQueue} />
        </Card>
      </div>
    </div>
  );
}
