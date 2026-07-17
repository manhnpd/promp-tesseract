'use client';

import { Sparkles, Wand2, Trophy } from 'lucide-react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useEffect, useRef } from 'react';
import { HeroTryItCTA } from './HeroTryItCTA';
import type { AbVariant } from '@/lib/ab';

interface Props {
  variant: AbVariant;
}

/**
 * Variant dispatcher — renders the right Hero content for the A/B variant.
 * Fires an exposure event exactly once per page load (sessionStorage dedup).
 */
export function HeroVariant({ variant }: Props) {
  const { t } = useT();
  const sentRef = useRef(false);

  useEffect(() => {
    if (sentRef.current) return;
    sentRef.current = true;
    if (typeof window === 'undefined') return;
    try {
      if (sessionStorage.getItem(`po_ab_${variant}`)) return;
      sessionStorage.setItem(`po_ab_${variant}`, '1');
      const sessionId =
        (typeof crypto !== 'undefined' && 'randomUUID' in crypto && crypto.randomUUID()) ||
        Math.random().toString(36).slice(2);
      fetch('/api/ab/exposure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variant, page: '/', sessionId }),
      }).catch(() => {
        /* best-effort — don't block UI */
      });
    } catch {
      /* sessionStorage may be unavailable in private mode */
    }
  }, [variant]);

  return (
    <div className="mt-8">
      {variant === 'A' ? <VariantA /> : null}
      {variant === 'B' ? <VariantB /> : null}
      {variant === 'C' ? <VariantC /> : null}
    </div>
  );
}

function VariantA() {
  return (
    <div className="mx-auto max-w-xl">
      <a
        href="#enhance-workspace"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('enhance-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          window.setTimeout(() => {
            const ta = document.querySelector<HTMLTextAreaElement>('#enhance-workspace textarea');
            ta?.focus();
          }, 400);
        }}
        className="group flex items-center gap-3 rounded-2xl border border-border bg-card/60 px-4 py-3 text-left shadow-sm transition hover:border-primary/40 hover:bg-card/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Sparkles className="h-5 w-5 shrink-0 text-primary" />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold">Bắt đầu với prompt của bạn</div>
          <div className="truncate text-xs text-muted-foreground">
            viết bài blog 1500 từ về AI cho doanh nghiệp SME Việt Nam…
          </div>
        </div>
        <span className="hidden text-xs font-medium text-primary sm:inline">Mở editor →</span>
      </a>
    </div>
  );
}

function VariantB() {
  return <HeroTryItCTA />;
}

function VariantC() {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-border bg-card/60 p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Trophy className="h-4 w-4 text-amber-500" />
        <span>Quality score sau khi tối ưu — ví dụ thật</span>
      </div>
      <div className="grid grid-cols-5 gap-2 text-center">
        {[
          { label: 'Clarity', before: 42, after: 92 },
          { label: 'Specificity', before: 35, after: 88 },
          { label: 'Complete', before: 28, after: 95 },
          { label: 'Structure', before: 50, after: 90 },
          { label: 'Effective', before: 40, after: 87 },
        ].map((m) => (
          <div key={m.label}>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{m.label}</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {m.after}
            </div>
            <div className="text-[10px] text-muted-foreground line-through tabular-nums">
              {m.before}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-center gap-1 text-xs text-muted-foreground">
        <Wand2 className="h-3 w-3" />
        AI viết lại prompt — tăng chất lượng trung bình <strong className="text-foreground">2.3×</strong>
      </div>
    </div>
  );
}