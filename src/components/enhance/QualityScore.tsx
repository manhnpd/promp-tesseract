'use client';

import dynamic from 'next/dynamic';
import type { EnhanceResponse } from '@/lib/types';

const QualityRadar = dynamic(
  () => import('./QualityRadar').then((module) => module.QualityRadar),
  {
    ssr: false,
    loading: () => <div className="h-full animate-pulse rounded-lg bg-secondary/40" />,
  },
);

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
        <QualityRadar data={data} />
      </div>
    </div>
  );
}
