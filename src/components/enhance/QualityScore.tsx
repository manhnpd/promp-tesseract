'use client';

import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer } from 'recharts';
import { useT } from '@/lib/i18n';
import type { EnhanceResponse } from '@/lib/types';

interface Props {
  quality: EnhanceResponse['quality'];
}

const LABELS: Record<keyof EnhanceResponse['quality'], string> = {
  clarity: 'Rõ ràng',
  specificity: 'Cụ thể',
  completeness: 'Đầy đủ',
  structure: 'Cấu trúc',
  effectiveness: 'Hiệu quả',
};

export function QualityScore({ quality }: Props) {
  const { t } = useT();
  const data = (Object.keys(quality) as Array<keyof typeof quality>).map((k) => ({
    dimension: LABELS[k],
    score: quality[k],
  }));

  const avg = Math.round(
    data.reduce((sum, d) => sum + d.score, 0) / data.length,
  );

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[140px_1fr]">
      <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-secondary/40 p-4 text-center">
        <div className="text-5xl font-bold text-gradient">{avg}</div>
        <div className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">
          Điểm trung bình
        </div>
      </div>
      <div className="h-48 w-full">
        <ResponsiveContainer>
          <RadarChart data={data} cx="50%" cy="50%" outerRadius="75%">
            <PolarGrid stroke="hsl(var(--border))" />
            <PolarAngleAxis
              dataKey="dimension"
              tick={{ fill: 'currentColor', fontSize: 11 }}
            />
            <Radar
              name="Score"
              dataKey="score"
              stroke="hsl(var(--primary))"
              fill="hsl(var(--primary))"
              fillOpacity={0.4}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
