import Link from 'next/link';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { ArrowUpDown, ExternalLink, Filter } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { TEMPLATES, TEMPLATE_CATEGORIES, type TemplateCategory } from '@/data/templates';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function asString(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? '';
  return v ?? '';
}

type SortKey = 'title' | 'category' | 'subCategory' | 'popularity' | 'lastUpdated';

function compareFn(key: SortKey) {
  return (a: (typeof TEMPLATES)[number], b: (typeof TEMPLATES)[number]) => {
    const av = String(a[key] ?? '');
    const bv = String(b[key] ?? '');
    return av.localeCompare(bv);
  };
}

export default async function AdminTemplatesPage({ searchParams }: PageProps) {
  return (
    <AdminGuard>
      <TemplatesInner searchParams={searchParams} />
    </AdminGuard>
  );
}

async function TemplatesInner({ searchParams }: PageProps) {
  const user = await dataGetUser();
  if (!user || !(await isAdminUser(user))) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Không có quyền truy cập</h1>
        <p className="mt-2 text-muted-foreground">Email này không có quyền admin.</p>
      </main>
    );
  }

  const sp = await searchParams;
  const cat = asString(sp.cat);
  const sort = (asString(sp.sort) || 'title') as SortKey;
  const dir = asString(sp.dir) === 'desc' ? 'desc' : 'asc';

  const validCats = new Set(TEMPLATE_CATEGORIES.map((c) => c.id as string));
  const filtered = cat && validCats.has(cat)
    ? TEMPLATES.filter((t) => t.category === cat)
    : TEMPLATES;
  const sorted = [...filtered].sort(compareFn(sort));
  if (dir === 'desc') sorted.reverse();

  const sortIcon = (key: SortKey) => {
    if (key !== sort) return null;
    return (
      <ArrowUpDown className={dir === 'desc' ? 'rotate-180' : ''} aria-hidden />
    );
  };

  const sortLink = (key: SortKey) => {
    const isActive = sort === key;
    const nextDir = isActive ? (dir === 'asc' ? 'desc' : 'asc') : 'asc';
    const params = new URLSearchParams();
    if (cat) params.set('cat', cat);
    params.set('sort', key);
    params.set('dir', nextDir);
    return `/admin/templates?${params.toString()}`;
  };

  return (
    <>
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Admin · Templates
            </p>
            <h1 className="mt-1 text-3xl font-bold">Quản lý Templates</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {sorted.length} / {TEMPLATES.length} template · sắp xếp theo{' '}
              <strong>{sort}</strong> ({dir === 'asc' ? 'tăng dần' : 'giảm dần'})
            </p>
          </div>
          <Link
            href="/templates"
            target="_blank"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-3 text-sm hover:bg-secondary"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Xem public
          </Link>
        </div>

        {/* Filter chips */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            <Filter className="h-3 w-3" />
            Category
          </span>
          <Link
            href="/admin/templates"
            className={`rounded-full px-3 py-1 text-xs transition ${
              !cat
                ? 'bg-primary text-primary-foreground'
                : 'border border-border bg-secondary/40 text-muted-foreground hover:text-foreground'
            }`}
          >
            Tất cả ({TEMPLATES.length})
          </Link>
          {TEMPLATE_CATEGORIES.map((c) => {
            const count = TEMPLATES.filter((t) => t.category === c.id).length;
            const active = cat === c.id;
            return (
              <Link
                key={c.id}
                href={`/admin/templates?cat=${c.id}&sort=${sort}&dir=${dir}`}
                className={`rounded-full px-3 py-1 text-xs transition ${
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-secondary/40 text-muted-foreground hover:text-foreground'
                }`}
              >
                {c.icon} {c.name} ({count})
              </Link>
            );
          })}
        </div>

        {/* Table */}
        <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-card/30">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">
                  <Link href={sortLink('title')} className="inline-flex items-center gap-1">
                    ID / Title {sortIcon('title')}
                  </Link>
                </th>
                <th className="px-3 py-2 text-left">
                  <Link href={sortLink('category')} className="inline-flex items-center gap-1">
                    Category {sortIcon('category')}
                  </Link>
                </th>
                <th className="px-3 py-2 text-left">
                  <Link href={sortLink('subCategory')} className="inline-flex items-center gap-1">
                    Sub {sortIcon('subCategory')}
                  </Link>
                </th>
                <th className="px-3 py-2 text-left">Lang</th>
                <th className="px-3 py-2 text-right">
                  <Link href={sortLink('popularity')} className="inline-flex items-center gap-1">
                    Pop {sortIcon('popularity')}
                  </Link>
                </th>
                <th className="px-3 py-2 text-right">
                  <Link href={sortLink('lastUpdated')} className="inline-flex items-center gap-1">
                    Updated {sortIcon('lastUpdated')}
                  </Link>
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Không có template nào.
                  </td>
                </tr>
              ) : (
                sorted.map((t) => (
                  <tr key={t.id} className="border-t border-border/40 hover:bg-secondary/30">
                    <td className="px-3 py-2">
                      <Link
                        href={`/admin/templates/${t.id}`}
                        className="font-mono text-xs text-primary hover:underline"
                      >
                        {t.id}
                      </Link>
                      <p className="mt-0.5 text-sm">{t.title}</p>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {TEMPLATE_CATEGORIES.find((c) => c.id === t.category)?.name ?? t.category}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {t.subCategory ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-xs">{t.language}</td>
                    <td className="px-3 py-2 text-right text-xs tabular-nums">{t.popularity}</td>
                    <td className="px-3 py-2 text-right text-xs text-muted-foreground">
                      {t.lastUpdated}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
      <LandingFooter />
    </>
  );
}

// Type re-export so the admin-queries helper signatures stay compatible
export type _TemplateCategory = TemplateCategory;