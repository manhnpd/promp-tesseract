'use client';

import { Check, Pencil } from 'lucide-react';
import { useT } from '@/lib/i18n';
import type { EnhanceChange } from '@/lib/types';

interface Props {
  changes: EnhanceChange[];
}

export function ExplainPanel({ changes }: Props) {
  const { t } = useT();
  if (!changes.length) return null;
  return (
    <ol className="space-y-2">
      {changes.map((c, i) => (
        <li
          key={i}
          className="flex items-start gap-3 rounded-lg border border-border bg-card/50 p-3 text-sm"
        >
          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <Check className="h-3 w-3" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-medium">{c.what}</div>
            <div className="mt-0.5 text-muted-foreground">{c.why}</div>
          </div>
          <Pencil className="mt-1 h-3.5 w-3.5 text-muted-foreground/60" />
        </li>
      ))}
    </ol>
  );
}
