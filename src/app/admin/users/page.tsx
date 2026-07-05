import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { listAllUsers } from '@/lib/admin-queries';
import { UsersClient } from '@/components/admin/UsersClient';

export const metadata = { title: 'Admin · Người dùng' };

export default async function AdminUsersPage() {
  return (
    <AdminGuard>
      <UsersInner />
    </AdminGuard>
  );
}

async function UsersInner() {
  const user = await dataGetUser();
  if (!user) return null;
  const users = await listAllUsers();
  return (
    <AdminShell
      me={{ id: user.id, email: user.email, name: user.name }}
      active="users"
    >
      <UsersClient users={users} />
    </AdminShell>
  );
}
