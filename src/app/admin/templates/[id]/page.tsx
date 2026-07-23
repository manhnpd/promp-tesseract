import Link from 'next/link';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { notFound } from 'next/navigation';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { findTemplate, TEMPLATES } from '@/data/templates';
import { getSimilar } from '@/lib/templates-similar';
import { getDifficultyStars, getLanguageFlag, getLanguageLabel } from '@/lib/templates-meta';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  const t = findTemplate(id);
  if (!t) return { title: 'Template không tìm thấy · Admin' };
  return { title: `${t.title} · Admin · Template` };
}

export default async function AdminTemplateDetailPage({ params }: PageProps) {
  return (
    <AdminGuard>
      <TemplateInner params={params} />
    </AdminGuard>
  );
}

async function TemplateInner({ params }: PageProps) {
  const { id } = await params;
  const user = await dataGetUser();
  if (!user || !(await isAdminUser(user))) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Không có quyền truy cập</h1>
      </main>
    );
  }

  const template = findTemplate(id);
  if (!template) notFound();

  const related = getSimilar(id, 4);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Link
          href="/admin/templates"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-3 w-3" />
          Admin · Templates
        </Link>

        <header className="mt-3">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {template.category} · {template.subCategory ?? 'no sub'} ·{' '}
            {getDifficultyStars(template.difficulty)} ({template.difficulty}/5)
          </p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
            <h1 className="font-serif text-3xl font-light tracking-tight">{template.title}</h1>
            <div className="flex gap-2">
              <Link
                href={`/templates/${template.id}`}
                target="_blank"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-3 text-xs hover:bg-secondary"
              >
                <ExternalLink className="h-3 w-3" />
                Xem public
              </Link>
              <Link
                href={`/admin/templates/${template.id}/edit`}
                className="inline-flex h-9 items-center rounded-lg border border-primary/40 bg-primary/10 px-3 text-xs text-primary hover:bg-primary/20"
              >
                Edit (coming soon)
              </Link>
            </div>
          </div>
        </header>

        {/* Metadata grid */}
        <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Meta label="ID" value={template.id} mono />
          <Meta label="Language" value={`${getLanguageFlag(template.language)} ${getLanguageLabel(template.language)}`} />
          <Meta label="Difficulty" value={getDifficultyStars(template.difficulty)} />
          <Meta label="Estimated tokens" value={String(template.estimatedTokens)} />
          <Meta label="Popularity" value={`${template.popularity}/100`} />
          <Meta label="Last updated" value={template.lastUpdated} />
          <Meta label="Framework" value={template.framework ?? '—'} />
          <Meta label="Tags" value={template.tags.join(', ') || '—'} />
        </section>

        {/* Blurb */}
        <section className="mt-6 rounded-2xl border border-border bg-card/30 p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Blurb
          </p>
          <p className="mt-2 text-sm">{template.blurb}</p>
        </section>

        {/* Prompt body */}
        <section className="mt-6">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Prompt body · {template.prompt.length} chars
          </p>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-2xl border border-border bg-slate-950 p-4 font-mono text-xs text-stone-100">
            {template.prompt}
          </pre>
        </section>

        {/* Related */}
        {related.length > 0 ? (
          <section className="mt-10">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Related ({related.length})
            </p>
            <ul className="mt-2 space-y-1">
              {related.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/admin/templates/${r.id}`}
                    className="flex items-center justify-between rounded-lg border border-border bg-card/30 px-3 py-2 text-sm transition hover:bg-secondary/50"
                  >
                    <span>
                      <span className="font-mono text-xs text-primary">{r.id}</span>
                      <span className="ml-2">{r.title}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      pop {r.popularity}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Raw data dump for quick reference */}
        <section className="mt-10">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Raw entry
          </p>
          <pre className="mt-2 overflow-x-auto rounded-2xl border border-border bg-card/30 p-4 font-mono text-xs">
            {JSON.stringify(
              TEMPLATES.find((t) => t.id === id),
              null,
              2,
            )}
          </pre>
        </section>
      </main>
      <LandingFooter />
    </>
  );
}

function Meta({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-card/30 p-3">
      <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
        {label}
      </p>
      <p className={`mt-1 text-sm ${mono ? 'font-mono' : ''}`}>{value}</p>
    </div>
  );
}