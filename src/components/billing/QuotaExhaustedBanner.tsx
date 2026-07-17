'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { AlertTriangle, X, Crown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MeUser {
  id: number;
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

const DISMISS_KEY = 'quota_banner_dismissed_until';
const DISMISS_DAYS = 7;

function readDismissedUntil(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const v = window.localStorage.getItem(DISMISS_KEY);
    if (!v) return 0;
    const n = Number.parseInt(v, 10);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

function setDismissedUntil(): void {
  if (typeof window === 'undefined') return;
  try {
    const until = Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000;
    window.localStorage.setItem(DISMISS_KEY, String(until));
  } catch {
    /* noop */
  }
}

function daysUntilReset(resetAt: string): number {
  const ms = new Date(resetAt).getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.max(1, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

export function QuotaExhaustedBanner() {
  const { t } = useT();
  const router = useRouter();
  const [user, setUser] = useState<MeUser | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDismissed(readDismissedUntil() > Date.now());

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
    const id = setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  function handleDismiss() {
    setDismissedUntil();
    setDismissed(true);
  }

  if (!loaded) return null;
  if (!user) return null;
  if (dismissed) return null;
  if (user.plan === 'team') return null; // unlimited tier
  if (!user.tokens.exceeded) return null;

  const days = daysUntilReset(user.tokens.resetAt);

  return (
    <div
      role="alert"
      className={cn(
        'fixed inset-x-0 top-14 z-40 border-b border-red-500/40 bg-red-500/95 text-white shadow-lg backdrop-blur animate-fade-in',
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 text-sm">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <div className="flex-1 min-w-0">
          <span className="font-medium">Đã dùng hết token tháng này.</span>
          <span className="ml-1 opacity-90">Reset sau {days} ngày.</span>
          <button
            type="button"
            onClick={() => router.push('/pricing')}
            className="ml-3 inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold hover:bg-white/25"
          >
            <Crown className="h-3.5 w-3.5" />
            Nâng cấp Pro
          </button>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Đóng"
          className="rounded p-1 opacity-80 hover:bg-white/15 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}