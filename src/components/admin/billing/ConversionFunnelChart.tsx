'use client';

import type { ConversionFunnelPoint } from '@/lib/admin-billing-metrics';

interface Props {
  data: ConversionFunnelPoint[];
}

const STAGE_LABEL: Record<string, string> = {
  pricing_visit: 'Pricing visit',
  checkout_click: 'Checkout click',
  payment_completed: 'Payment completed',
  active_subscriber: 'Active subscriber',
};

export function ConversionFunnelChart({ data }: Props) {
  const max = data.reduce((acc, d) => Math.max(acc, d.count), 1);
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">
          Phễu chuyển đổi (tháng này)
        </p>
      </div>
      <ul className="space-y-2">
        {data.map((d, idx) => {
          const width = max > 0 ? Math.max(4, (d.count / max) * 100) : 4;
          const isTop = idx === 0;
          const conversionVsTop =
            isTop || data[0].count === 0
              ? null
              : Math.round((d.count / data[0].count) * 100);
          return (
            <li key={d.stage}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium">
                  {STAGE_LABEL[d.stage] ?? d.stage}
                  {!d.measured && (
                    <span className="ml-1.5 rounded bg-amber-500/15 px-1 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      ước tính
                    </span>
                  )}
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {d.count}
                  {conversionVsTop !== null && data[0].count > 0 && (
                    <span className="ml-2 text-[10px]">({conversionVsTop}%)</span>
                  )}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded bg-secondary">
                <div
                  className="h-full bg-primary/80 transition-all"
                  style={{ width: `${width}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
