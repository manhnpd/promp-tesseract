'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { Coins, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MeUser {
  id: number;
  email: string;
  name: string | null;
  plan: 'free' | 'pro' | 'team';
  tokens: {
    used: number;
    quota: number;
    remaining: number;
    unlimited: boolean;
    exceeded: boolean;
    resetAt: string;
  };
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) {
    const v = n / 1_000_000;
    return `${v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)}M`;
  }
  if (n >= 1_000) {
    const v = n / 1_000;
    return `${v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)}K`;
  }
  return String(n);
}

function colorFor(pct: number): {
  pill: string;
  bar: string;
  text: string;
} {
  if (pct >= 0.85) {
    return {
      pill: 'border-red-500/40 bg-red-500/10',
      bar: 'bg-red-500',
      text: 'text-red-700 dark:text-red-300',
    };
  }
  if (pct >= 0.5) {
    return {
      pill: 'border-amber-500/40 bg-amber-500/10',
      bar: 'bg-amber-500',
      text: 'text-amber-700 dark:text-amber-300',
    };
  }
  return {
    pill: 'border-emerald-500/40 bg-emerald-500/10',
    bar: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-300',
  };
}

const POLL_INTERVAL_MS = 30_000;

export function TokenUsageBadge() {
  const { t } = useT();
  const router = useRouter();
  const [user, setUser] = useState<MeUser | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const r = await fetch('/api/auth/me', { cache: 'no-store' });
        if (!r.ok) {
          if (!cancelled) {
            setUser(null);
            setLoaded(true);
          }
          return;
        }
        const d = await r.json();
        if (!cancelled) {
          setUser((d.user ?? null) as MeUser | null);
          setLoaded(true);
        }
      } catch {
        if (!cancelled) {
          setLoaded(true);
        }
      }
    }

    load();
    const id = setInterval(load, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  if (!loaded) return null;
  if (!user) return null;

  const { tokens } = user;

  // Unlimited tier — show "∞ token"
  if (tokens.unlimited) {
    return (
      <button
        type="button"
        onClick={() => router.push('/pricing')}
        className={cn(
          'group flex items-center gap-1.5 rounded-full border border-border bg-card/40 px-2.5 py-1 text-xs font-medium text-muted-foreground backdrop-blur-md transition hover:bg-secondary hover:text-foreground',
        )}
        title="Bạn đang dùng gói Team — token không giới hạn"
      >
        <Coins className="h-3.5 w-3.5" />
        <span>∞ token</span>
      </button>
    );
  }

  const pct = tokens.quota > 0 ? Math.min(1, tokens.used / tokens.quota) : 0;
  const colors = colorFor(pct);
  const usagePct = Math.round(pct * 100);
  const showUpgrade = pct >= 0.8;

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => router.push('/pricing')}
        className={cn(
          'flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium backdrop-blur-md transition hover:opacity-90',
          colors.pill,
          colors.text,
        )}
        title={`Đã dùng ${tokens.used.toLocaleString('vi-VN')} / ${tokens.quota.toLocaleString('vi-VN')} token tháng này`}
      >
        <Coins className="h-3.5 w-3.5" />
        <span className="tabular-nums">
          {formatTokens(tokens.used)} / {formatTokens(tokens.quota)}
        </span>
        <span className="relative ml-1 hidden h-1.5 w-12 overflow-hidden rounded-full bg-foreground/10 sm:inline-block">
          <span
            className={cn('absolute inset-y-0 left-0 rounded-full', colors.bar)}
            style={{ width: `${Math.max(2, usagePct)}%` }}
          />
        </span>
      </button>
      {showUpgrade ? (
        <button
          type="button"
          onClick={() => router.push('/pricing')}
          className="flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-1 text-[11px] font-semibold uppercase text-amber-700 backdrop-blur-md transition hover:bg-amber-500/25 dark:text-amber-300"
          title="Nâng cấp Pro để có nhiều token hơn"
        >
          Upgrade
          <ArrowUpRight className="h-3 w-3" />
        </button>
      ) : null}
    </div>
  );
}