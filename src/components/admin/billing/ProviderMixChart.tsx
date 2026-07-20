'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { ProviderMix } from '@/lib/admin-billing-metrics';

interface Props {
  data: ProviderMix[];
}

const COLORS: Record<string, string> = {
  stripe: 'hsl(var(--primary))',
  payos: 'hsl(220 80% 55%)',
  vietqr: 'hsl(160 60% 45%)',
};

const LABEL: Record<string, string> = {
  stripe: 'Stripe',
  payos: 'PayOS',
  vietqr: 'VietQR',
};

const vndFormatter = new Intl.NumberFormat('vi-VN');

export function ProviderMixChart({ data }: Props) {
  const total = data.reduce((s, d) => s + d.amountVnd, 0);
  const chartData = data.map((d) => ({
    name: LABEL[d.provider] ?? d.provider,
    value: d.amountVnd,
    provider: d.provider,
    count: d.count,
  }));

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Doanh thu theo cổng</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {vndFormatter.format(total)} ₫
          </p>
        </div>
      </div>
      <div className="h-44 w-full">
        <ResponsiveContainer>
          <PieChart>
            <Tooltip
              formatter={(value: number, _name, item) => {
                const it = item as unknown as { payload?: { count?: number; name?: string } };
                const count = it?.payload?.count ?? 0;
                const name = it?.payload?.name ?? '';
                return [`${vndFormatter.format(value)} ₫ (${count} hoá đơn)`, name];
              }}
              contentStyle={{
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: 8,
                fontSize: 12,
              }}
            />
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              innerRadius={45}
              outerRadius={70}
              paddingAngle={2}
            >
              {chartData.map((d) => (
                <Cell key={d.provider} fill={COLORS[d.provider] ?? 'hsl(var(--muted-foreground))'} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-1.5">
        {chartData.map((d) => (
          <li key={d.provider} className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ background: COLORS[d.provider] ?? 'hsl(var(--muted-foreground))' }}
              />
              {d.name}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {total > 0 ? Math.round((d.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
