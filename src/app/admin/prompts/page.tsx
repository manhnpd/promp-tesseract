import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { listAllPrompts } from '@/lib/admin-queries';
import { PromptsClientLazy } from '@/components/admin/PromptsClientLazy';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Admin · Prompts · PrompTesseract` };
}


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
      <PromptsClientLazy prompts={prompts} />
    </AdminShell>
  );
}
