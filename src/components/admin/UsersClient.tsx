'use client';

import { useState, useMemo } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { Search, Filter, Loader2, Shield, ShieldCheck, ChevronDown } from 'lucide-react';
import { Card } from '@/components/enhance/Select';
import { RelativeTime } from '@/components/ui/RelativeTime';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';
import type { AdminUserRow } from '@/lib/admin-queries';

export interface AdminUserRowExt extends AdminUserRow {
  role: 'user' | 'admin';
  plan: 'free' | 'pro' | 'team';
  tokens_used: number;
  tokens_quota: number;
  tokens_reset_at: string;
}

interface Props {
  users: AdminUserRowExt[];
}

type Role = 'user' | 'admin';
type Sort = 'newest' | 'oldest' | 'most-prompts' | 'most-views';

const PLAN_STYLES: Record<AdminUserRowExt['plan'], string> = {
  free: 'bg-secondary text-secondary-foreground',
  pro: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  team: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
};

export function UsersClient({ users: initial }: Props) {
  const { t } = useT();
  const router = useRouter();
  const [users, setUsers] = useState(initial);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const [busyId, setBusyId] = useState<number | null>(null);
  const toast = useToast();

  const filtered = useMemo(() => {
    let result = users;
    if (search) {
      const s = search.toLowerCase();
      result = result.filter(
        (u) =>
          u.email.toLowerCase().includes(s) ||
          (u.name?.toLowerCase().includes(s) ?? false),
      );
    }
    result = [...result].sort((a, b) => {
      if (sort === 'newest') return b.created_at.localeCompare(a.created_at);
      if (sort === 'oldest') return a.created_at.localeCompare(b.created_at);
      if (sort === 'most-prompts') return b.prompt_count - a.prompt_count;
      return b.total_views - a.total_views;
    });
    return result;
  }, [users, search, sort]);

  async function changeRole(userId: number, currentRole: Role, nextRole: Role) {
    if (currentRole === nextRole) return;
    const verb = nextRole === 'admin' ? 'cấp quyền admin' : 'huỷ quyền admin';
    const ok = window.confirm(
      `Xác nhận ${verb} cho user #${userId}? Hành động này sẽ được ghi log.`,
    );
    if (!ok) return;
    setBusyId(userId);
    try {
      const res = await fetch('/api/admin/users/role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, role: nextRole }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message || body.error || 'Không thể đổi role');
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: nextRole } : u)),
      );
      toast.success('Đã cập nhật role', `${users.find((u) => u.id === userId)?.email ?? `#${userId}`} → ${nextRole}`);
      router.refresh();
    } catch (err) {
      toast.error('Lỗi', err instanceof Error ? err.message : 'Không xác định');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo email hoặc tên..."
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="newest">Mới nhất</option>
            <option value="oldest">Cũ nhất</option>
            <option value="most-prompts">Nhiều prompts nhất</option>
            <option value="most-views">Nhiều views nhất</option>
          </select>
        </div>
        <span className="text-sm text-muted-foreground">
          {filtered.length} / {users.length} users
        </span>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left">Email</th>
                <th className="px-4 py-2 text-left">Tên</th>
                <th className="px-4 py-2 text-left">Role</th>
                <th className="px-4 py-2 text-left">Plan</th>
                <th className="px-4 py-2 text-right">Tokens</th>
                <th className="px-4 py-2 text-right">Prompts</th>
                <th className="px-4 py-2 text-right">Views</th>
                <th className="px-4 py-2 text-right">Đăng ký</th>
                <th className="px-4 py-2 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">
                    Không tìm thấy user nào.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => (
                  <tr key={u.id} className="border-t border-border/40 hover:bg-secondary/30">
                    <td className="px-4 py-2 font-mono text-xs">{u.email}</td>
                    <td className="px-4 py-2">{u.name ?? '—'}</td>
                    <td className="px-4 py-2">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-4 py-2">
                      <PlanBadge plan={u.plan} />
                    </td>
                    <td className="px-4 py-2 text-right text-xs">
                      <TokenUsageCell used={u.tokens_used} quota={u.tokens_quota} />
                    </td>
                    <td className="px-4 py-2 text-right font-medium">{u.prompt_count}</td>
                    <td className="px-4 py-2 text-right">{u.total_views}</td>
                    <td className="px-4 py-2 text-right text-xs text-muted-foreground">
                      <RelativeTime from={u.created_at} />
                    </td>
                    <td className="px-4 py-2 text-right">
                      <RoleSelect
                        userId={u.id}
                        role={u.role}
                        busy={busyId === u.id}
                        onChange={(next) => changeRole(u.id, u.role, next)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function RoleBadge({ role }: { role: Role }) {
  if (role === 'admin') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
        <ShieldCheck className="h-3 w-3" />
        admin
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
      <Shield className="h-3 w-3" />
      user
    </span>
  );
}

function PlanBadge({ plan }: { plan: AdminUserRowExt['plan'] }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium uppercase',
        PLAN_STYLES[plan],
      )}
    >
      {plan}
    </span>
  );
}

function TokenUsageCell({ used, quota }: { used: number; quota: number }) {
  const unlimited = quota >= 10_000_000;
  const pct = unlimited ? 0 : quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0;
  const color =
    pct >= 90
      ? 'bg-destructive'
      : pct >= 70
        ? 'bg-amber-500'
        : 'bg-emerald-500';
  return (
    <div className="inline-flex flex-col items-end gap-1">
      <span className="font-mono">
        {used.toLocaleString('vi-VN')}
        <span className="text-muted-foreground"> / {unlimited ? '∞' : quota.toLocaleString('vi-VN')}</span>
      </span>
      {!unlimited ? (
        <div className="h-1 w-20 overflow-hidden rounded-full bg-secondary">
          <div className={cn('h-full', color)} style={{ width: `${pct}%` }} />
        </div>
      ) : null}
    </div>
  );
}

function RoleSelect({
  userId,
  role,
  busy,
  onChange,
}: {
  userId: number;
  role: Role;
  busy: boolean;
  onChange: (_next: Role) => void;
}) {
  return (
    <div className="relative inline-flex items-center">
      <select
        value={role}
        disabled={busy}
        onChange={(e) => onChange(e.target.value as Role)}
        aria-label={`Đổi role cho user #${userId}`}
        className="appearance-none rounded-md border border-border bg-background py-1 pl-2 pr-7 text-xs hover:bg-secondary disabled:opacity-50"
      >
        <option value="user">user</option>
        <option value="admin">admin</option>
      </select>
      {busy ? (
        <Loader2 className="pointer-events-none absolute right-1 h-3 w-3 animate-spin text-muted-foreground" />
      ) : (
        <ChevronDown className="pointer-events-none absolute right-1 h-3 w-3 text-muted-foreground" />
      )}
    </div>
  );
}