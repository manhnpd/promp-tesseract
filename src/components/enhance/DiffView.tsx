'use client';

import { useMemo } from 'react';
import { diffWords } from 'diff';

interface Props {
  original: string;
  enhanced: string;
}

export function DiffView({ original, enhanced }: Props) {
  const parts = useMemo(() => diffWords(original, enhanced), [original, enhanced]);

  if (!original.trim()) {
    // No original — render enhanced fully
    return (
      <div className="rounded-lg border border-border bg-secondary/40 p-3 text-sm leading-relaxed">
        <ins className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 no-underline">
          {enhanced}
        </ins>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-secondary/40 p-3 text-sm leading-relaxed whitespace-pre-wrap">
      {parts.map((p, i) => {
        if (p.added) {
          return (
            <ins
              key={i}
              className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 no-underline"
            >
              {p.value}
            </ins>
          );
        }
        if (p.removed) {
          return (
            <del
              key={i}
              className="bg-rose-500/15 text-rose-700 dark:text-rose-300"
            >
              {p.value}
            </del>
          );
        }
        return <span key={i}>{p.value}</span>;
      })}
    </div>
  );
}
