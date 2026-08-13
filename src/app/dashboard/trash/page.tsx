import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser } from '@/lib/data';
import { listDeletedPrompts } from '@/lib/repos/taxonomy';

// TrashList is 150 lines with restore/permanent-delete handlers. Lazy
// so the header + "back to dashboard" link render immediately.
const TrashList = dynamic(
  () => import('@/components/dashboard/TrashList').then((m) => m.TrashList),
  {
    loading: () => (
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg bg-secondary/30" />
        ))}
      </div>
    ),
  },
);

export const metadata = { title: 'Thùng rác · Dashboard' };

export default async function TrashPage() {
  const user = await dataGetUser();
  if (!user) {
    return (
      <>
        <Header />
        <main className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">Vui lòng đăng nhập</h1>
          <Link
            href="/login?next=/dashboard/trash"
            className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-6 font-medium text-primary-foreground"
          >
            Đăng nhập
          </Link>
        </main>
        <LandingFooter />
      </>
    );
  }

  // Phase A (1e.1): the Drizzle repo returns camelCase rows. The
  // TrashList component reads `deleted_at` / `created_at`, so we map
  // once at the boundary. Once queries.ts is ported (1e.3) the page
  // can read Drizzle's shape directly.
  const rows = await listDeletedPrompts(Number(user.id));
  const items = rows.map((r) => ({
    id: r.id,
    enhanced: r.enhanced,
    original: r.original,
    deleted_at: r.deletedAt ?? '',
    created_at: r.createdAt ?? '',
  }));

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground">
          ← Về Dashboard
        </Link>
        <h1 className="mt-2 text-3xl font-bold">🗑 Thùng rác</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {items.length} prompt đã xoá. Khôi phục hoặc xoá vĩnh viễn.
        </p>
        <div className="mt-8">
          <TrashList items={items} />
        </div>
      </main>
      <LandingFooter />
    </>
  );
}
