'use client';

import Link from 'next/link';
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

interface User {
  id: string;
  email: string;
  name: string | null;
  isAdmin?: boolean;
  plan?: 'free' | 'pro' | 'team';
}

export function AccountMenu() {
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
  const showAdmin = !!user.isAdmin;
  const showProLink = !showProBadge;
  // Stagger indices — cascade in from top of panel to bottom.
  const settingsIndex = showAdmin ? 3 : 2;
  const proIndex = showAdmin ? 4 : 3;
  const logoutIndex = settingsIndex + (showProLink ? 1 : 0);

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
        <>
          {/* Contextual backdrop — only blurs the rectangle directly
              behind the panel (not the whole page). Positioned at the
              same origin + size as the panel, with a heavy
              backdrop-filter so the glass has something colorful to
              refract. */}
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="absolute right-0 z-40 mt-2 h-[420px] w-64 origin-top-right rounded-xl bg-transparent animate-fade-in motion-reduce:animate-none"
            style={{
              WebkitBackdropFilter: 'blur(36px) saturate(180%) brightness(0.9)',
              backdropFilter: 'blur(36px) saturate(180%) brightness(0.9)',
            }}
          />
          <div
            role="menu"
            className={cn(
              'account-menu-panel absolute right-0 z-50 mt-2 w-64 origin-top-right rounded-xl border border-white/20 bg-card/15 p-1.5 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.5),0_0_0_1px_rgba(255,255,255,0.1)_inset] backdrop-saturate-150 dark:border-white/10 dark:bg-popover/15',
              // Floating liquid-glass container effects (see globals.css):
              // gentle bob + entrance, pulsing glow halo + specular edges,
              // and a rotating conic-gradient border ring.
              'panel-liquid-float panel-glow panel-liquid-border',
            )}
            style={{
              WebkitBackdropFilter: 'blur(40px) saturate(180%)',
              backdropFilter: 'blur(40px) saturate(180%)',
              /* clip-path contains the backdrop-filter blur + shadow
                 to the panel's rounded rectangle so the visual effect
                 doesn't bleed past the border. Doesn't trap stacking
                 context (unlike overflow: hidden). */
              clipPath: 'inset(0 round 0.75rem)',
            }}
          >
          {/* Header — iOS-style liquid glass (shimmer + parallax + depth avatar) */}
          <div className="glass-header relative overflow-hidden rounded-lg border border-border/40 bg-gradient-to-br from-primary/5 via-transparent to-pink-500/5 px-3 py-2.5">
            <div className="flex items-center gap-2.5">
              <div
                className="liquid-avatar grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-pink-500 text-xs font-bold text-white"
                aria-hidden="true"
              >
                <span className="relative">{(user.name || user.email)[0]!.toUpperCase()}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="liquid-name min-w-0 truncate text-sm font-semibold text-foreground">
                    {user.name || 'No name'}
                  </span>
                  {user.isAdmin ? (
                    <span className="badge-glow-admin shrink-0 rounded-full bg-gradient-to-r from-rose-500/20 to-rose-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300">
                      Admin
                    </span>
                  ) : showProBadge ? (
                    <span className="badge-glow-pro inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-500/20 to-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300">
                      <Crown className="h-3 w-3" />
                      {user.plan === 'team' ? 'Team' : 'Pro'}
                    </span>
                  ) : null}
                </div>
                <div className="liquid-email mt-0.5 truncate text-xs text-muted-foreground">{user.email}</div>
              </div>
            </div>
          </div>

          {/* Items */}
          <div className="mt-1.5 space-y-0.5">
            <Item href="/dashboard" icon={LayoutDashboard} i={0} iconRotate={-6}>
              Dashboard
            </Item>
            <Item href="/batch" icon={ListChecks} i={1} iconRotate={8}>
              Batch Enhance
            </Item>
            {showAdmin ? (
              <Item href="/admin" icon={Shield} highlight i={2} iconRotate={-10}>
                <span className="font-medium">Admin Panel</span>
                <Shield className="ml-auto h-3 w-3 text-rose-500" />
              </Item>
            ) : null}
            <Item href="/settings" icon={SettingsIcon} i={settingsIndex} iconRotate={6}>
              Cài đặt
            </Item>
            {showProLink ? (
              <Link
                href="/pricing"
                role="menuitem"
                style={{ '--i': proIndex } as React.CSSProperties}
                className={cn(
                  'menu-item menu-item-pro menu-item-enter group/pro group relative flex items-center gap-2 overflow-hidden rounded-md px-3 py-2 text-sm font-medium text-amber-700 dark:text-amber-300',
                )}
              >
                <span className="absolute inset-y-0 left-0 w-0.5 bg-gradient-to-b from-amber-400 to-amber-600 transition-all duration-200 group-hover:w-1" />
                <Crown
                  style={{ '--icon-rotate': '12deg' } as React.CSSProperties}
                  className="menu-item-icon h-4 w-4"
                />
                <span>Nâng cấp Pro</span>
                <Sparkles className="ml-auto h-3 w-3 text-amber-500 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
              </Link>
            ) : null}
          </div>

          {/* Logout */}
          <div className="mt-1 border-t border-border/40 pt-1">
            <button
              onClick={logout}
              style={{ '--i': logoutIndex } as React.CSSProperties}
              className={cn(
                'menu-item menu-item-enter menu-item-logout group flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-destructive transition-all duration-150 hover:bg-destructive/10 hover:pl-4',
              )}
            >
              <LogOut
                style={{ '--icon-rotate': '-10deg' } as React.CSSProperties}
                className="menu-item-icon h-4 w-4"
              />
              Đăng xuất
            </button>
          </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function Item({
  href,
  icon: Icon,
  children,
  highlight,
  i = 0,
  iconRotate = -6,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  highlight?: boolean;
  i?: number;
  iconRotate?: number;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      style={
        {
          '--i': i,
          '--icon-rotate': `${iconRotate}deg`,
        } as React.CSSProperties
      }
      className={cn(
        'menu-item menu-shimmer menu-item-enter group relative flex items-center gap-2 overflow-hidden rounded-md px-3 py-2 text-sm transition-all duration-150',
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
          'menu-item-icon h-4 w-4 text-muted-foreground',
          'group-hover:text-foreground',
          highlight && 'group-hover:text-rose-500',
        )}
      />
      <span className="flex-1">{children}</span>
    </Link>
  );
}