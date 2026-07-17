'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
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
  Search,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { cn } from '@/lib/utils';

interface LinkDef {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }> | null;
  accent?: boolean;
  keywords?: string[];
}

const LINKS: LinkDef[] = [
  { href: '/templates', label: 'Templates', icon: null, keywords: ['mẫu', 'thư viện', '24'] },
  { href: '/gallery', label: 'Gallery', icon: null, keywords: ['công khai', 'community'] },
  { href: '/marketplace', label: 'Marketplace', icon: null, keywords: ['mua', 'bán', 'seller'] },
  { href: '/teams', label: 'Teams', icon: null, keywords: ['nhóm', 'cộng tác', 'shared'] },
  { href: '/batch', label: 'Batch Enhance', icon: ListChecks, keywords: ['hàng loạt'] },
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, keywords: ['của tôi', 'library'] },
  { href: '/settings', label: 'Cài đặt', icon: SettingsIcon, keywords: ['account', 'api key'] },
  { href: '/about', label: 'About', icon: null, keywords: ['giới thiệu'] },
];

interface MobileUser {
  id: string;
  email: string;
  name: string | null;
  isAdmin?: boolean;
  plan?: 'free' | 'pro' | 'team';
}

const SWIPE_CLOSE_THRESHOLD = 80;

export function MobileMenu({ user }: { user: MobileUser | null }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [search, setSearch] = useState('');
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number; key: string }[]>([]);
  const router = useRouter();
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const dragStartXRef = useRef<number | null>(null);
  const rippleIdRef = useRef(0);

  // Body scroll lock
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Focus management
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement as HTMLElement | null;
    const id = window.setTimeout(() => navRef.current?.focus(), 100);
    return () => {
      window.clearTimeout(id);
      trigger?.focus?.();
    };
  }, [open]);

  // Swipe-to-close
  function onTouchStart(e: React.TouchEvent) {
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
    if (dragX > SWIPE_CLOSE_THRESHOLD) setOpen(false);
    setDragX(0);
    setIsDragging(false);
    dragStartXRef.current = null;
  }

  // Touch ripple effect — Material-inspired. Captures click position
  // and renders an expanding circle that fades out.
  function spawnRipple(e: React.MouseEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const id = ++rippleIdRef.current;
    const href = e.currentTarget.getAttribute('href') ?? '';
    const key = `${href}-${Date.now()}-${id}`;
    setRipples((prev) => [...prev, { id, x: e.clientX - rect.left, y: e.clientY - rect.top, key }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.key !== key));
    }, 600);
  }

  // Filter links by search
  const filteredLinks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return LINKS;
    return LINKS.filter(
      (l) =>
        l.label.toLowerCase().includes(q) ||
        l.href.toLowerCase().includes(q) ||
        (l.keywords ?? []).some((k) => k.includes(q)),
    );
  }, [search]);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setOpen(false);
    setSearch('');
    router.push('/');
    router.refresh();
  }

  return (
    <div className="md:hidden">
      {/* Hamburger trigger — icon morphs with rotation + scale */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="mobile-menu-panel"
        className={cn(
          'group relative grid h-9 w-9 place-items-center rounded-md border transition-all duration-200',
          'hover:bg-secondary active:scale-95',
          open && 'border-primary/50 bg-secondary shadow-[0_0_0_4px_hsl(var(--primary)/0.1)]',
        )}
      >
        <span
          className={cn(
            'absolute transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
            open ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100',
          )}
        >
          <Menu className="h-5 w-5 transition-transform group-hover:scale-110" />
        </span>
        <span
          className={cn(
            'absolute transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
            open ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0',
          )}
        >
          <X className="h-5 w-5" />
        </span>
      </button>

      {open ? (
        <>
          {/* Backdrop — gradient + blur */}
          <div
            onClick={() => setOpen(false)}
            aria-hidden
            className="fixed inset-0 z-40 animate-fade-in"
            style={{
              background:
                'radial-gradient(circle at 70% 30%, rgba(124, 58, 237, 0.15), transparent 60%), rgba(0, 0, 0, 0.55)',
              backdropFilter: 'blur(12px) saturate(180%)',
              WebkitBackdropFilter: 'blur(12px) saturate(180%)',
              animationDuration: '280ms',
            }}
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
              'fixed inset-y-0 right-0 z-50 flex w-[min(86vw,20rem)] flex-col bg-background',
              'shadow-[-12px_0_40px_rgba(0,0,0,0.18),-2px_0_8px_rgba(124,58,237,0.08)] dark:shadow-[-12px_0_40px_rgba(0,0,0,0.5)]',
              'animate-slide-in-right',
              !isDragging && 'transition-transform duration-300 ease-out',
            )}
            style={{
              transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
              opacity: dragX > 0 ? Math.max(1 - dragX / 400, 0.5) : undefined,
              willChange: isDragging ? 'transform' : undefined,
            }}
          >
            {/* Header strip — animated logo + close + decorative shimmer */}
            <div className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-primary/10 via-background to-pink-500/10 px-4 py-3">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent animate-shimmer"
                style={{ backgroundSize: '200% 100%' }}
              />
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm transition-transform duration-500',
                      open && 'rotate-[20deg] scale-110',
                    )}
                  >
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span className="font-semibold">Menu</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close menu"
                  className="group relative grid h-9 w-9 place-items-center rounded-md border border-border/60 bg-background/60 text-muted-foreground backdrop-blur-md transition-all hover:bg-secondary hover:text-foreground active:scale-90"
                >
                  <X className="h-5 w-5 transition-transform group-hover:rotate-90" />
                </button>
              </div>
            </div>

            {/* Search input */}
            <div className="border-b border-border/60 px-3 py-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm trang…"
                  aria-label="Tìm trang trong menu"
                  className="h-9 w-full rounded-lg border border-border/60 bg-secondary/40 pl-8 pr-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Xoá tìm kiếm"
                    className="absolute right-2 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
            </div>

            {/* User section */}
            {user ? (
              <div className="relative border-b border-border/60 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-pink-500 text-sm font-bold text-white shadow-sm transition-transform hover:scale-105"
                    aria-hidden
                  >
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/30 to-transparent opacity-0 transition-opacity duration-500 hover:opacity-100"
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
                  <span className="text-xs font-medium text-muted-foreground">Theme / Ngôn ngữ</span>
                  <div className="flex items-center gap-2"><LanguageSwitcher variant="inline" /><ThemeToggle /></div>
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
                  <span className="text-xs font-medium text-muted-foreground">Theme / Ngôn ngữ</span>
                  <div className="flex items-center gap-2"><LanguageSwitcher variant="inline" /><ThemeToggle /></div>
                </div>
              </div>
            )}

            {/* Nav links with staggered fade-in + touch ripples + active-route highlight */}
            {filteredLinks.length === 0 ? (
              <div className="flex-1 px-4 py-12 text-center text-sm text-muted-foreground">
                Không tìm thấy trang khớp "{search}".
              </div>
            ) : (
              <ul className="flex-1 overflow-y-auto p-2 text-sm">
                {filteredLinks.map((l, i) => {
                  const Icon = l.icon;
                  const isActive = pathname === l.href || (l.href !== '/' && pathname.startsWith(l.href));
                  return (
                    <li
                      key={l.href}
                      style={{
                        animation: `mobile-nav-in 320ms cubic-bezier(0.16, 1, 0.3, 1) both`,
                        animationDelay: `${80 + i * 32}ms`,
                      }}
                    >
                      <Link
                        href={l.href}
                        onClick={(e) => {
                          spawnRipple(e);
                          setOpen(false);
                        }}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                          'group relative flex items-center gap-3 overflow-hidden rounded-lg px-3 py-2.5 transition-all duration-150',
                          'hover:bg-secondary active:scale-[0.98] active:bg-secondary/80',
                          isActive && 'bg-primary/10 font-medium text-primary',
                          l.accent && !isActive && 'font-medium text-primary',
                        )}
                      >
                        {/* Active-route indicator bar (left edge) */}
                        <span
                          aria-hidden
                          className={cn(
                            'absolute inset-y-2 left-0 w-0.5 origin-center rounded-full transition-all duration-200',
                            isActive
                              ? 'scale-y-100 bg-primary'
                              : 'scale-y-0 bg-foreground/40 group-hover:scale-y-100',
                            l.accent && !isActive && 'bg-primary/60',
                          )}
                        />
                        {/* Active-route background tint */}
                        {isActive ? (
                          <span
                            aria-hidden
                            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent"
                          />
                        ) : null}
                        {Icon ? (
                          <Icon className={cn('relative h-4 w-4 transition-transform group-hover:scale-110', (isActive || l.accent) && 'text-primary')} />
                        ) : (
                          <span
                            className={cn(
                              'relative h-1.5 w-1.5 rounded-full bg-muted-foreground/40 transition-colors group-hover:bg-foreground/60',
                              isActive && 'bg-primary',
                            )}
                          />
                        )}
                        <span className="relative flex-1 truncate">{l.label}</span>
                        {l.accent && !isActive ? (
                          <span className="relative rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">
                            New
                          </span>
                        ) : null}
                        {isActive ? (
                          <span className="relative h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                        ) : (
                          <ChevronRight className="relative h-3.5 w-3.5 -translate-x-1 text-muted-foreground opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
                        )}
                        {/* Touch ripple */}
                        {ripples
                          .filter((r) => r.key.startsWith(l.href))
                          .map((r) => (
                            <span
                              key={r.key}
                              aria-hidden
                              className="pointer-events-none absolute rounded-full bg-primary/30 animate-ripple"
                              style={{
                                left: r.x - 50,
                                top: r.y - 50,
                                width: 100,
                                height: 100,
                              }}
                            />
                          ))}
                      </Link>
                    </li>
                  );
                })}

                {user?.isAdmin && !search ? (
                  <li
                    style={{
                      animation: `mobile-nav-in 320ms cubic-bezier(0.16, 1, 0.3, 1) both`,
                      animationDelay: `${80 + filteredLinks.length * 32}ms`,
                    }}
                  >
                    <Link
                      href="/admin"
                      onClick={(e) => {
                        spawnRipple(e);
                        setOpen(false);
                      }}
                      className="group relative flex items-center gap-3 overflow-hidden rounded-lg bg-rose-500/5 px-3 py-2.5 font-medium text-rose-700 transition-all hover:bg-rose-500/15 active:scale-[0.98] dark:text-rose-300"
                    >
                      <Shield className="relative h-4 w-4 transition-transform group-hover:scale-110" />
                      <span className="relative flex-1">Admin Panel</span>
                      <Shield className="relative h-3 w-3 text-rose-500" />
                    </Link>
                  </li>
                ) : null}

                {user && user.plan !== 'pro' && user.plan !== 'team' && !search ? (
                  <li
                    style={{
                      animation: `mobile-nav-in 320ms cubic-bezier(0.16, 1, 0.3, 1) both`,
                      animationDelay: `${80 + (filteredLinks.length + 1) * 32}ms`,
                    }}
                  >
                    <Link
                      href="/pricing"
                      onClick={() => setOpen(false)}
                      className="group relative flex items-center gap-3 overflow-hidden rounded-lg bg-gradient-to-r from-amber-500/10 via-amber-400/10 to-amber-500/10 px-3 py-2.5 font-medium text-amber-700 transition-all hover:from-amber-500/20 hover:via-amber-400/20 hover:to-amber-500/20 active:scale-[0.98] dark:text-amber-300"
                    >
                      <Crown className="relative h-4 w-4 transition-transform group-hover:scale-110 group-hover:rotate-12" />
                      <span className="relative flex-1">Nâng cấp Pro</span>
                      <Sparkles className="relative h-3.5 w-3.5 text-amber-500" />
                    </Link>
                  </li>
                ) : null}
              </ul>
            )}

            {/* Footer sign-out */}
            {user ? (
              <div className="border-t border-border/60 p-3">
                <button
                  type="button"
                  onClick={(e) => {
                    spawnRipple(e);
                    logout();
                  }}
                  className="group relative flex w-full items-center gap-2.5 overflow-hidden rounded-lg bg-destructive/15 px-3 py-2.5 text-sm font-semibold text-destructive ring-1 ring-inset ring-destructive/30 transition-all hover:bg-destructive/25 active:scale-[0.98]"
                >
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-500 group-hover:translate-x-full"
                  />
                  <span className="relative grid h-6 w-6 place-items-center rounded-md bg-destructive/20 transition-transform group-hover:scale-110">
                    <LogOut className="h-3.5 w-3.5" />
                  </span>
                  <span className="relative flex-1 text-left">t('auth.signout')</span>
                </button>
              </div>
            ) : null}
          </nav>
        </>
      ) : null}
    </div>
  );
}