import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { listAllPrompts } from '@/lib/admin-queries';
import { PromptsClient } from '@/components/admin/PromptsClient';

export const metadata = { title: 'Admin · Prompts' };

export default async function AdminPromptsPage() {
  return (
    <AdminGuard>
      <PromptsInner />
    </AdminGuard>
  );
}

async function PromptsInner() {
  const user = await dataGetUser();
  if (!user) return null;
  const prompts = await listAllPrompts({ limit: 200 });
  return (
    <AdminShell
      me={{ id: user.id, email: user.email, name: user.name }}
      active="prompts"
    >
      <PromptsClient prompts={prompts} />
    </AdminShell>
  );
}
