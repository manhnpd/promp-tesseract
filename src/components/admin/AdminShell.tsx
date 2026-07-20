import Link from 'next/link';
import {
  LayoutDashboard,
  Users as UsersIcon,
  FileText,
  ShieldAlert,
  ExternalLink,
  ArrowLeft,
  Activity,
  QrCode,
  BarChart3,
} from 'lucide-react';
import type { AdminUser } from '@/lib/admin';
import { cn } from '@/lib/utils';

interface Props {
  me: AdminUser;
  active:
    | 'overview'
    | 'users'
    | 'prompts'
    | 'audit'
    | 'beta'
    | 'invoices'
    | 'billing';
  children: React.ReactNode;
}

const TABS = [
  { key: 'overview' as const, label: 'Tổng quan', href: '/admin', icon: LayoutDashboard },
  { key: 'vietqr' as const, label: 'VietQR', href: '/admin/vietqr', icon: QrCode },
  { key: 'invoices' as const, label: 'Hoá đơn', href: '/admin/billing/invoices', icon: FileText },
  { key: 'billing' as const, label: 'Billing', href: '/admin/billing', icon: BarChart3 },
  { key: 'users' as const, label: 'Người dùng', href: '/admin/users', icon: UsersIcon },
  { key: 'prompts' as const, label: 'Prompts', href: '/admin/prompts', icon: FileText },
  { key: 'audit' as const, label: 'Audit Log', href: '/admin/audit', icon: Activity },
];

export function AdminShell({ me, active, children }: Props) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border/40 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-5 w-5 text-primary" />
              <span className="hidden sm:inline">Admin Panel</span>
            </Link>
            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">
              Production-visible
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground">{me.email}</span>
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-secondary"
            >
              <ArrowLeft className="h-3 w-3" /> Site
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4">
          <nav className="flex gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <Link
                key={t.key}
                href={t.href}
                className={cn(
                  'flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition',
                  active === t.key
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <t.icon className="h-4 w-4" />
                {t.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:py-8">{children}</main>
    </div>
  );
}
