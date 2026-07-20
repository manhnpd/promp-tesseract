'use client';

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import type { MRRPoint } from '@/lib/admin-billing-metrics';

interface Props {
  trend: MRRPoint[];
  currentVnd: number;
}

const vndFormatter = new Intl.NumberFormat('vi-VN');

function formatCompactVnd(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

function formatFullVnd(n: number): string {
  return `${vndFormatter.format(n)} ₫`;
}

export function MrrChart({ trend, currentVnd }: Props) {
  const data = trend.map((p) => ({ label: p.date.slice(2), value: p.mrrVnd }));
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">MRR (tháng này)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatFullVnd(currentVnd)}</p>
        </div>
        <p className="text-xs text-muted-foreground">6 tháng gần nhất</p>
      </div>
      <div className="h-44 w-full">
        <ResponsiveContainer>
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <defs>
              <linearGradient id="mrrFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.5} />
                <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: 'currentColor', fontSize: 10 }}
              stroke="hsl(var(--border))"
            />
            <YAxis
              tickFormatter={formatCompactVnd}
              tick={{ fill: 'currentColor', fontSize: 10 }}
              stroke="hsl(var(--border))"
              width={48}
            />
            <Tooltip
              formatter={(value: number) => formatFullVnd(value)}
              labelFormatter={(l) => `Tháng ${l}`}
              contentStyle={{
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: 8,
                fontSize: 12,
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="hsl(var(--primary))"
              strokeWidth={2}
              fill="url(#mrrFill)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
