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
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, []);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setOpen(false);
    router.push('/');
    router.refresh();
  }

  if (loading) {
    return <div className="h-8 w-20 animate-pulse rounded-md bg-secondary" />;
  }

  if (!user) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Link href="/login" className="rounded-md px-3 py-1.5 hover:bg-secondary">
          Đăng nhập
        </Link>
        <Link
          href="/signup"
          className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground hover:bg-primary/90"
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
        className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5 hover:bg-secondary"
      >
        <div className="grid h-7 w-7 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary">
          {(user.name || user.email)[0]!.toUpperCase()}
        </div>
        <span className="hidden sm:inline text-sm font-medium">
          {user.name || user.email.split('@')[0]}
        </span>
        {showProBadge ? (
          <span
            title={`Gói ${user.plan?.toUpperCase()}`}
            className="hidden rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300 sm:inline"
          >
            <Crown className="mr-0.5 inline h-3 w-3" />
            {user.plan === 'team' ? 'Team' : 'Pro'}
          </span>
        ) : user.isAdmin ? (
          <span
            title="Admin"
            className="hidden rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300 sm:inline"
          >
            Admin
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 mt-2 w-60 rounded-lg border border-border bg-popover p-1 shadow-2xl animate-fade-in">
          <div className="border-b border-border/60 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 text-sm font-semibold">
                {user.name || 'No name'}
              </div>
              {user.isAdmin ? (
                <span className="rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">
                  Admin
                </span>
              ) : showProBadge ? (
                <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                  <Crown className="mr-0.5 inline h-3 w-3" />
                  {user.plan === 'team' ? 'Team' : 'Pro'}
                </span>
              ) : null}
            </div>
            <div className="truncate text-xs text-muted-foreground">{user.email}</div>
          </div>
          <Item href="/dashboard" icon={LayoutDashboard}>Dashboard</Item>
          <Item href="/batch" icon={ListChecks}>Batch Enhance</Item>
          {user.isAdmin ? (
            <Item href="/admin" icon={Shield}>
              <span className="font-medium">Admin Panel</span>
              <Shield className="ml-auto h-3 w-3 text-rose-500" />
            </Item>
          ) : null}
          <Item href="/settings" icon={SettingsIcon}>Cài đặt</Item>
          {!showProBadge ? (
            <Link
              href="/pricing"
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
            >
              <Crown className="h-4 w-4" />
              Nâng cấp Pro
            </Link>
          ) : null}
          <button
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
          >
            <LogOut className="h-4 w-4" /> Đăng xuất
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Item({
  href,
  icon: Icon,
  children,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-secondary',
      )}
    >
      <Icon className="h-4 w-4" />
      {children}
    </Link>
  );
}
