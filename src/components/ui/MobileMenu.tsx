'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Menu,
  X,
  LogOut,
  LayoutDashboard,
  Settings as SettingsIcon,
  ListChecks,
  Shield,
  Crown,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/chat', label: 'AI Chat', icon: Sparkles, accent: true },
  { href: '/templates', label: 'Templates', icon: null, accent: false },
  { href: '/gallery', label: 'Gallery', icon: null, accent: false },
  { href: '/marketplace', label: 'Marketplace', icon: null, accent: false },
  { href: '/teams', label: 'Teams', icon: null, accent: false },
  { href: '/batch', label: 'Batch Enhance', icon: ListChecks, accent: false },
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, accent: false },
  { href: '/settings', label: 'Cài đặt', icon: SettingsIcon, accent: false },
  { href: '/about', label: 'About', icon: null, accent: false },
];

interface MobileUser {
  id: string;
  email: string;
  name: string | null;
  isAdmin?: boolean;
  plan?: 'free' | 'pro' | 'team';
}

const SWIPE_CLOSE_THRESHOLD = 80; // px swipe right to dismiss

export function MobileMenu({ user }: { user: MobileUser | null }) {
  const [open, setOpen] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const router = useRouter();
  const navRef = useRef<HTMLElement>(null);
  const dragStartXRef = useRef<number | null>(null);

  // Lock body scroll while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Focus management — move focus into panel on open, restore on close
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement as HTMLElement | null;
    const id = window.setTimeout(() => {
      navRef.current?.focus();
    }, 100);
    return () => {
      window.clearTimeout(id);
      trigger?.focus?.();
    };
  }, [open]);

  // Swipe-to-close (touch on the panel edge)
  function onTouchStart(e: React.TouchEvent) {
    // Only start tracking if touch began near the right edge
    const touch = e.touches[0];
    if (!touch) return;
    const target = e.currentTarget as HTMLElement;
    if (target.getBoundingClientRect().right - touch.clientX > 60) return;
    dragStartXRef.current = touch.clientX;
    setIsDragging(true);
  }

  function onTouchMove(e: React.TouchEvent) {
    if (dragStartXRef.current === null) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - dragStartXRef.current;
    if (dx > 0) setDragX(Math.min(dx, 320));
  }

  function onTouchEnd() {
    if (dragStartXRef.current === null) return;
    if (dragX > SWIPE_CLOSE_THRESHOLD) {
      setOpen(false);
    }
    setDragX(0);
    setIsDragging(false);
    dragStartXRef.current = null;
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setOpen(false);
    router.push('/');
    router.refresh();
  }

  return (
    <div className="md:hidden">
      {/* Hamburger / Close trigger — icon morphs with rotation */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="mobile-menu-panel"
        className={cn(
          'relative grid h-9 w-9 place-items-center rounded-md border border-border transition-all duration-200',
          'hover:bg-secondary active:scale-95',
          open && 'border-primary/50 bg-secondary',
        )}
      >
        <span
          className={cn(
            'absolute transition-all duration-300 ease-out',
            open ? 'rotate-90 opacity-0' : 'rotate-0 opacity-100',
          )}
        >
          <Menu className="h-5 w-5" />
        </span>
        <span
          className={cn(
            'absolute transition-all duration-300 ease-out',
            open ? 'rotate-0 opacity-100' : '-rotate-90 opacity-0',
          )}
        >
          <X className="h-5 w-5" />
        </span>
      </button>

      {open ? (
        <>
          {/* Backdrop — deeper blur + fade in */}
          <div
            onClick={() => setOpen(false)}
            aria-hidden
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-md animate-fade-in"
            style={{ animationDuration: '240ms' }}
          />

          {/* Slide-in panel */}
          <nav
            id="mobile-menu-panel"
            ref={navRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            tabIndex={-1}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onTouchCancel={onTouchEnd}
            className={cn(
              'fixed inset-y-0 right-0 z-50 flex w-[min(85vw,20rem)] flex-col bg-background shadow-[-8px_0_30px_rgba(0,0,0,0.18)] dark:shadow-[-8px_0_30px_rgba(0,0,0,0.5)]',
              'animate-slide-in-right',
              !isDragging && 'transition-transform duration-300 ease-out',
            )}
            style={{
              transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
              opacity: dragX > 0 ? Math.max(1 - dragX / 400, 0.5) : undefined,
              willChange: isDragging ? 'transform' : undefined,
            }}
          >
            {/* Glassmorphism header strip */}
            <div className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-primary/5 via-background to-pink-500/5 px-4 py-3">
              {/* Decorative shimmer */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent animate-shimmer"
                style={{ animationDuration: '3s', animationIterationCount: 'infinite' }}
              />
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span className="font-semibold">Menu</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close menu"
                  className="grid h-9 w-9 place-items-center rounded-md border border-border/60 bg-background/60 text-muted-foreground backdrop-blur-md transition-all hover:bg-secondary hover:text-foreground active:scale-90"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* User section */}
            {user ? (
              <div className="relative border-b border-border/60 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-pink-500 text-sm font-bold text-white shadow-sm"
                    aria-hidden
                  >
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/30 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                    />
                    {(user.name || user.email)[0]!.toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 truncate text-sm font-semibold text-foreground">
                        {user.name || 'No name'}
                      </span>
                      {user.isAdmin ? (
                        <span className="shrink-0 rounded-full bg-gradient-to-r from-rose-500/20 to-rose-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300">
                          Admin
                        </span>
                      ) : user.plan && user.plan !== 'free' ? (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-500/20 to-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300">
                          <Crown className="h-3 w-3" />
                          {user.plan === 'team' ? 'Team' : 'Pro'}
                        </span>
                      ) : null}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{user.email}</div>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-lg bg-secondary/40 px-3 py-1.5">
                  <span className="text-xs font-medium text-muted-foreground">Theme</span>
                  <ThemeToggle />
                </div>
              </div>
            ) : (
              <div className="border-b border-border/60 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Link
                    href="/login"
                    onClick={() => setOpen(false)}
                    className="flex-1 rounded-md px-3 py-1.5 text-center text-sm transition-colors hover:bg-secondary active:scale-95"
                  >
                    Đăng nhập
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setOpen(false)}
                    className="flex-1 rounded-md bg-primary px-3 py-1.5 text-center text-sm font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/90 hover:shadow-md active:scale-95"
                  >
                    Đăng ký
                  </Link>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-lg bg-secondary/40 px-3 py-1.5">
                  <span className="text-xs font-medium text-muted-foreground">Theme</span>
                  <ThemeToggle />
                </div>
              </div>
            )}

            {/* Nav links with staggered fade-in */}
            <ul className="flex-1 overflow-y-auto p-2 text-sm">
              {LINKS.map((l, i) => {
                const Icon = l.icon;
                return (
                  <li
                    key={l.href}
                    style={{
                      animation: `mobile-nav-in 320ms cubic-bezier(0.16, 1, 0.3, 1) both`,
                      animationDelay: `${120 + i * 35}ms`,
                    }}
                  >
                    <Link
                      href={l.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        'group relative flex items-center gap-3 overflow-hidden rounded-lg px-3 py-2.5 transition-all duration-150',
                        'hover:bg-secondary active:scale-[0.98] active:bg-secondary/80',
                        l.accent && 'font-medium text-primary',
                      )}
                    >
                      {/* Left accent bar on hover/active */}
                      <span
                        aria-hidden
                        className={cn(
                          'absolute inset-y-2 left-0 w-0.5 origin-center scale-y-0 rounded-full transition-transform duration-200',
                          'group-hover:scale-y-100 group-active:scale-y-100',
                          l.accent ? 'bg-primary' : 'bg-foreground/40',
                        )}
                      />
                      {Icon ? (
                        <Icon className={cn('h-4 w-4 transition-transform group-hover:scale-110', l.accent && 'text-primary')} />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40 transition-colors group-hover:bg-foreground/60" />
                      )}
                      <span className="flex-1 truncate">{l.label}</span>
                      {l.accent ? (
                        <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">
                          New
                        </span>
                      ) : null}
                      <ChevronRight className="h-3.5 w-3.5 -translate-x-1 text-muted-foreground opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
                    </Link>
                  </li>
                );
              })}

              {user?.isAdmin ? (
                <li
                  style={{
                    animation: `mobile-nav-in 320ms cubic-bezier(0.16, 1, 0.3, 1) both`,
                    animationDelay: `${120 + LINKS.length * 35}ms`,
                  }}
                >
                  <Link
                    href="/admin"
                    onClick={() => setOpen(false)}
                    className="group relative flex items-center gap-3 overflow-hidden rounded-lg bg-rose-500/5 px-3 py-2.5 font-medium text-rose-700 transition-all hover:bg-rose-500/15 active:scale-[0.98] dark:text-rose-300"
                  >
                    <Shield className="h-4 w-4 transition-transform group-hover:scale-110" />
                    <span className="flex-1">Admin Panel</span>
                    <Shield className="h-3 w-3 text-rose-500" />
                  </Link>
                </li>
              ) : null}

              {user && user.plan !== 'pro' && user.plan !== 'team' ? (
                <li
                  style={{
                    animation: `mobile-nav-in 320ms cubic-bezier(0.16, 1, 0.3, 1) both`,
                    animationDelay: `${120 + (LINKS.length + 1) * 35}ms`,
                  }}
                >
                  <Link
                    href="/pricing"
                    onClick={() => setOpen(false)}
                    className="group relative flex items-center gap-3 overflow-hidden rounded-lg bg-gradient-to-r from-amber-500/10 via-amber-400/10 to-amber-500/10 px-3 py-2.5 font-medium text-amber-700 transition-all hover:from-amber-500/20 hover:via-amber-400/20 hover:to-amber-500/20 active:scale-[0.98] dark:text-amber-300"
                  >
                    <Crown className="h-4 w-4 transition-transform group-hover:scale-110 group-hover:rotate-12" />
                    <span className="flex-1">Nâng cấp Pro</span>
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  </Link>
                </li>
              ) : null}
            </ul>

            {/* Footer sign-out */}
            {user ? (
              <div className="border-t border-border/60 p-3">
                <button
                  type="button"
                  onClick={logout}
                  className="group relative flex w-full items-center gap-2.5 overflow-hidden rounded-lg bg-destructive/15 px-3 py-2.5 text-sm font-semibold text-destructive ring-1 ring-inset ring-destructive/30 transition-all hover:bg-destructive/25 active:scale-[0.98]"
                >
                  {/* Animated red shimmer on hover */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-500 group-hover:translate-x-full"
                  />
                  <span className="relative grid h-6 w-6 place-items-center rounded-md bg-destructive/20 transition-transform group-hover:scale-110">
                    <LogOut className="h-3.5 w-3.5" />
                  </span>
                  <span className="relative flex-1 text-left">Đăng xuất</span>
                </button>
              </div>
            ) : null}
          </nav>
        </>
      ) : null}
    </div>
  );
}