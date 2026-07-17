'use client';

import { useMemo } from 'react';
import { useT } from '@/lib/i18n';
import { diffText } from '@/lib/diff';

interface Props {
  original: string;
  enhanced: string;
  /** When true, token-level fade-in animation plays (default true). */
  animated?: boolean;
}

/**
 * Inline word-level diff with optional stagger animation.
 *
 * Uses the existing `diffWords` from the `diff` library (already a dependency).
 * `original.trim()` empty => render enhanced as fully-added.
 */
export function DiffView({ original, enhanced, animated = true }: Props) {
  const { t } = useT();
  const parts = useMemo(() => diffText(original, enhanced), [original, enhanced]);

  if (!original.trim()) {
    return (
      <div
        className={
          'rounded-lg border border-border bg-secondary/40 p-3 text-sm leading-relaxed whitespace-pre-wrap ' +
          (animated ? 'animate-fade-in' : '')
        }
      >
        <ins className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 no-underline">
          {enhanced}
        </ins>
      </div>
    );
  }

  return (
    <div
      className={
        'rounded-lg border border-border bg-secondary/40 p-3 text-sm leading-relaxed whitespace-pre-wrap ' +
        (animated ? 'animate-fade-up' : '')
      }
    >
      {parts.map((p, i) => {
        const baseDelay = `${Math.min(i, 8) * 25}ms`;
        if (p.added) {
          return (
            <ins
              key={i}
              className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 no-underline"
              style={animated ? { animationDelay: baseDelay } : undefined}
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
              style={animated ? { animationDelay: baseDelay } : undefined}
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