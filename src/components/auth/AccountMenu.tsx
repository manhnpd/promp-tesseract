'use client';

import Link from 'next/link';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  LogOut,
  Settings as SettingsIcon,
  LayoutDashboard,
  ListChecks,
  Shield,
  Crown,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';

interface User {
  id: string;
  email: string;
  name: string | null;
  isAdmin?: boolean;
  plan?: 'free' | 'pro' | 'team';
}

export function AccountMenu() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  async function fetchUser() {
    try {
      const r = await fetch('/api/auth/me');
      const d = await r.json();
      setUser(d.user ?? null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchUser();
  }, []);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('click', onClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setOpen(false);
    router.push('/');
    router.refresh();
  }

  if (loading) {
    return (
      <div className="h-8 w-20 animate-pulse rounded-md bg-secondary" aria-hidden />
    );
  }

  if (!user) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Link
          href="/login"
          className="rounded-md px-3 py-1.5 transition-colors hover:bg-secondary"
        >
          Đăng nhập
        </Link>
        <Link
          href="/signup"
          className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/90 hover:shadow-md active:scale-95"
        >
          Đăng ký
        </Link>
      </div>
    );
  }

  const showProBadge = user.plan === 'pro' || user.plan === 'team';

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn(
          'group flex items-center gap-2 rounded-md border bg-popover/60 px-2 py-1.5 text-sm transition-all duration-200',
          'hover:border-primary/40 hover:bg-secondary hover:shadow-sm',
          open && 'border-primary/50 bg-secondary shadow-sm',
        )}
      >
        <div className="relative grid h-7 w-7 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-pink-500 text-xs font-bold text-white shadow-sm">
          <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
          <span className="relative">{(user.name || user.email)[0]!.toUpperCase()}</span>
        </div>
        <span className="hidden text-sm font-medium sm:inline">
          {user.name || user.email.split('@')[0]}
        </span>
        {showProBadge ? (
          <span
            title={`Gói ${user.plan?.toUpperCase()}`}
            className="hidden items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-500/20 to-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300 sm:inline-flex"
          >
            <Crown className="h-3 w-3" />
            {user.plan === 'team' ? 'Team' : 'Pro'}
          </span>
        ) : user.isAdmin ? (
          <span
            title="Admin"
            className="hidden rounded-full bg-gradient-to-r from-rose-500/20 to-rose-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300 sm:inline"
          >
            Admin
          </span>
        ) : null}
        <ChevronDown
          className={cn(
            'hidden h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 sm:inline-block',
            open && 'rotate-180',
          )}
        />
      </button>

      {open ? (
        <div
          role="menu"
          className="account-menu-panel absolute right-0 z-50 mt-2 w-64 origin-top-right rounded-2xl border border-white/25 p-1.5 motion-reduce:animate-none dark:border-white/15 animate-fade-up"
          style={{
            // macOS Liquid Glass — layered animations contained by
            // clip-path + contain + isolation. transform/opacity-only.
            //
            // 1. clip-path: contains the backdrop-filter blur to the
            //    rounded rectangle — visual effect cannot escape border
            // 2. contain: paint — self-contained paint layer
            // 3. isolation: isolate — own stacking context
            //
            // Visual layers (all clipped by clip-path):
            // - backdrop-filter: 40px blur + 180% saturate → macOS tint
            // - bg-card/12 (slightly more opaque than before) → readable
            //   text against any backdrop
            // - filter: drop-shadow pulsing — soft purple halo,
            //   CONTAINED by clip-path (unlike box-shadow)
            // - animation: panel-float 4.5s gentle vertical bob + sway
            WebkitBackdropFilter: 'blur(40px) saturate(180%)',
            backdropFilter: 'blur(40px) saturate(180%)',
            backgroundColor: 'hsl(var(--card) / 0.12)',
            clipPath: 'inset(0 round 1rem)',
            contain: 'paint layout style',
            isolation: 'isolate',
            animation: 'panel-float 4.5s ease-in-out infinite',
            willChange: 'transform',
          }}
        >
          {/* Header section */}
          <div className="relative overflow-hidden rounded-lg border border-border/40 bg-gradient-to-br from-primary/5 via-transparent to-pink-500/5 px-3 py-2.5">
            <div className="flex items-center gap-2.5">
              <div
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-pink-500 text-xs font-bold text-white"
                aria-hidden="true"
              >
                <span className="relative">{(user.name || user.email)[0]!.toUpperCase()}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-foreground">
                    {user.name || 'No name'}
                  </span>
                  {user.isAdmin ? (
                    <span className="shrink-0 rounded-full bg-gradient-to-r from-rose-500/20 to-rose-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300">
                      Admin
                    </span>
                  ) : showProBadge ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-500/20 to-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300">
                      <Crown className="h-3 w-3" />
                      {user.plan === 'team' ? 'Team' : 'Pro'}
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">{user.email}</div>
              </div>
            </div>
          </div>

          {/* Items */}
          <div className="mt-1.5 space-y-0.5">
            <Item href="/dashboard" icon={LayoutDashboard}>
              {t('account.dashboard')}
            </Item>
            <Item href="/batch" icon={ListChecks}>
              Batch Enhance
            </Item>
            {user.isAdmin ? (
              <Item href="/admin" icon={Shield} highlight>
                <span className="font-medium">Admin Panel</span>
                <Shield className="ml-auto h-3 w-3 text-rose-500" />
              </Item>
            ) : null}
            <Item href="/settings" icon={SettingsIcon}>
              Cài đặt
            </Item>
            {!showProBadge ? (
              <Link
                href="/pricing"
                role="menuitem"
                className="group relative flex items-center gap-2 overflow-hidden rounded-md bg-gradient-to-r from-amber-500/10 via-amber-400/10 to-amber-500/10 px-3 py-2 text-sm font-medium text-amber-700 transition-all duration-200 hover:from-amber-500/20 hover:via-amber-400/20 hover:to-amber-500/20 hover:shadow-sm dark:text-amber-300"
              >
                <span className="absolute inset-y-0 left-0 w-0.5 bg-gradient-to-b from-amber-400 to-amber-600 transition-all duration-200 group-hover:w-1" />
                <Crown className="h-4 w-4 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-12" />
                <span>Nâng cấp Pro</span>
                <Sparkles className="ml-auto h-3 w-3 text-amber-500 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
              </Link>
            ) : null}
          </div>

          {/* Logout — solid background so it doesn't blend with the
              translucent panel tint. Slight red ring for definition. */}
          <div className="mt-1.5 border-t border-border/40 pt-1.5">
            <button
              onClick={logout}
              className="group relative flex w-full items-center gap-2.5 overflow-hidden rounded-lg bg-destructive/15 px-3 py-2 text-sm font-semibold text-destructive ring-1 ring-inset ring-destructive/30 transition-all duration-200 hover:bg-destructive/25 hover:pl-4 hover:ring-destructive/50 active:scale-[0.98] motion-reduce:active:scale-100"
            >
              {/* Animated red shimmer on hover */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-500 group-hover:translate-x-full"
              />
              <span className="relative grid h-6 w-6 place-items-center rounded-md bg-destructive/20 transition-transform duration-200 group-hover:scale-110">
                <LogOut className="h-3.5 w-3.5" />
              </span>
              <span className="relative flex-1 text-left">{t('account.signout')}</span>
              <span
                aria-hidden="true"
                className="relative h-1.5 w-1.5 rounded-full bg-destructive opacity-0 transition-opacity duration-200 group-hover:opacity-100 motion-reduce:transition-none"
              />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Item({
  href,
  icon: Icon,
  children,
  highlight,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      className={cn(
        'group relative flex items-center gap-2 overflow-hidden rounded-md px-3 py-2 text-sm transition-all duration-150',
        'hover:bg-secondary hover:pl-4',
        highlight && 'text-rose-700 dark:text-rose-300',
      )}
    >
      {/* Left accent bar on hover */}
      <span
        className={cn(
          'absolute inset-y-1 left-0 w-0.5 origin-center scale-y-0 rounded-full bg-primary transition-all duration-200',
          'group-hover:scale-y-100',
          highlight && 'bg-rose-500',
        )}
      />
      <Icon
        className={cn(
          'h-4 w-4 text-muted-foreground transition-colors',
          'group-hover:text-foreground',
          highlight && 'group-hover:text-rose-500',
        )}
      />
      <span className="flex-1">{children}</span>
    </Link>
  );
}