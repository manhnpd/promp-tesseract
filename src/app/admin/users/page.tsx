import dynamic from 'next/dynamic';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser, dataListAllUsers } from '@/lib/data';
import { listAllUsers } from '@/lib/admin-queries';
import { getUserAccount } from '@/lib/subscriptions';
import type { AdminUserRowExt } from '@/components/admin/UsersClient';

// Users client is 267 lines with role/plan filter, debounced search,
// inline edit. Lazy-load so admin shell renders immediately.
const UsersClient = dynamic(
  () => import('@/components/admin/UsersClient').then((m) => m.UsersClient),
  {
    loading: () => (
      <div className="space-y-3">
        <div className="h-12 animate-pulse rounded-lg bg-secondary/40" />
        <div className="h-96 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Admin · Người dùng · PrompTesseract` };
}


export default async function AdminUsersPage() {
  return (
    <AdminGuard>
      <UsersInner />
    </AdminGuard>
  );
}

async function UsersInner() {
  const me = await dataGetUser();
  if (!me) return null;

  // Two parallel queries: prompt stats + role/plan/tokens view.
  const [users, accounts] = await Promise.all([
    listAllUsers(),
    dataListAllUsers(),
  ]);

  // Plan lookup per user — joins subscriptions via getUserAccount.
  const accountById = new Map<number, Awaited<ReturnType<typeof getUserAccount>>>();
  await Promise.all(
    accounts.map(async (a) => {
      const acc = await getUserAccount(a.id);
      accountById.set(a.id, acc);
    }),
  );

  const rows: AdminUserRowExt[] = users.map((u) => {
    const acc = accountById.get(u.id);
    const base = accounts.find((a) => a.id === u.id);
    return {
      ...u,
      role: acc?.role ?? base?.role ?? 'user',
      plan: acc?.plan ?? 'free',
      tokens_used: base?.tokens_used ?? 0,
      tokens_quota: base?.tokens_quota ?? 0,
      tokens_reset_at: base?.tokens_reset_at ?? '',
    };
  });

  return (
    <AdminShell
      me={{ id: me.id, email: me.email, name: me.name }}
      active="users"
    >
      <UsersClient users={rows} />
    </AdminShell>
  );
}