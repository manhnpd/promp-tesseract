import dynamic from 'next/dynamic';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { listAllPrompts } from '@/lib/admin-queries';

// Prompts client is 363 lines of bulk-edit/delete UI with checkboxes +
// toast feedback. Lazy-load so the shell renders first and the heavy
// filter state only ships when admins actually open this route.
const PromptsClient = dynamic(
  () => import('@/components/admin/PromptsClient').then((m) => m.PromptsClient),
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
      <PromptsClient prompts={prompts} />
    </AdminShell>
  );
}
