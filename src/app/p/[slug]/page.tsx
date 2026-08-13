/**
 * Public prompt page — S2 of the GTM plan.
 *
 * /p/[slug] renders a single published prompt. OpenGraph meta
 * tags produce rich previews when the link is shared to Facebook,
 * Zalo, or any OG-aware platform. The metadata is rendered via
 * Next.js's `generateMetadata` so the page also has the right
 * <title> + <meta name="description"> for SEO.
 *
 * The page is server-rendered. No client JS needed. Anonymous
 * visitors see the full prompt; signed-in viewers see the same
 * content (no edit affordance — that's on the dashboard).
 */
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { and, eq, isNull } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { users, prompts as promptsTable } from '@/lib/drizzle/schema.sqlite';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';

interface PublicPromptRow {
  id: number;
  user_id: number;
  slug: string;
  enhanced: string;
  changes: string; // JSON
  quality: string; // JSON
  model: string;
  framework: string;
  language: string;
  view_count: number;
  created_at: string;
  // published_at lives on the live DB (added by a legacy ALTER) but
  // isn't in the Drizzle prompts schema. TODO: add the column + new
  // migration in a follow-up so OG `publishedTime` can be restored.
  published_at: string | null;
  author_email: string;
  author_name: string | null;
}

async function getPublicPrompt(slug: string): Promise<PublicPromptRow | null> {
  const dbClient = getSqliteClient();
  const rows = await dbClient
    .select({
      id: promptsTable.id,
      userId: promptsTable.userId,
      slug: promptsTable.slug,
      enhanced: promptsTable.enhanced,
      changes: promptsTable.changes,
      quality: promptsTable.quality,
      model: promptsTable.model,
      framework: promptsTable.framework,
      language: promptsTable.language,
      viewCount: promptsTable.viewCount,
      createdAt: promptsTable.createdAt,
      authorEmail: users.email,
      authorName: users.name,
    })
    .from(promptsTable)
    .innerJoin(users, eq(users.id, promptsTable.userId))
    .where(
      and(
        eq(promptsTable.slug, slug),
        eq(promptsTable.isPublic, true),
        isNull(promptsTable.deletedAt),
      ),
    )
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  // published_at intentionally not yet projected (schema gap — see TODO).
  // Return null so the OG card simply omits `publishedTime`.
  return {
    id: r.id,
    user_id: r.userId,
    slug: r.slug,
    enhanced: r.enhanced,
    changes: r.changes,
    quality: r.quality,
    model: r.model,
    framework: r.framework,
    language: r.language,
    view_count: r.viewCount,
    created_at: r.createdAt ?? '',
    published_at: null,
    author_email: r.authorEmail,
    author_name: r.authorName,
  };
}

export async function generateMetadata(
  { params }: { params: { slug: string } },
): Promise<Metadata> {
  const row = await getPublicPrompt(params.slug);
  if (!row) return { title: 'Prompt not found' };

  // Trim the enhanced prompt to the first 160 chars for the meta
  // description. Most SEO crawlers + OG previews truncate around
  // 150-200 chars.
  const summary = row.enhanced
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const title = `${summary.slice(0, 60)} — ${row.framework} prompt`;

  return {
    title,
    description: summary,
    openGraph: {
      title,
      description: summary,
      type: 'article',
      authors: row.author_name ? [row.author_name] : undefined,
      publishedTime: row.published_at ?? undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: summary,
    },
  };
}

export default async function PublicPromptPage({ params }: { params: { slug: string } }) {
  const row = await getPublicPrompt(params.slug);
  if (!row) notFound();
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);

  // Parse the stored JSON fields. Fail-open to [] / {} on bad data
  // (legacy rows may have shapes the current parser doesn't know).
  let changes: Array<{ what: string; why: string }> = [];
  let quality: Record<string, number> = {};
  try { changes = JSON.parse(row.changes); } catch { /* noop */ }
  try { quality = JSON.parse(row.quality); } catch { /* noop */ }

  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <div className="mb-6 flex items-center gap-2 text-sm text-muted-foreground">
          <span className="rounded-full border border-border bg-secondary/50 px-2.5 py-0.5 text-xs">
            {row.framework}
          </span>
          <span>·</span>
          <span>{row.model}</span>
          <span>·</span>
          <span>{t('public.by')} {row.author_name ?? row.author_email}</span>
        </div>

        <article className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <h1 className="mb-4 text-2xl font-bold whitespace-pre-wrap">
            {row.enhanced.split('\n')[0]}
          </h1>
          <pre className="whitespace-pre-wrap rounded-lg bg-muted/40 p-4 text-sm font-mono">
            {row.enhanced}
          </pre>
        </article>

        {changes.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-3 text-lg font-semibold">{t('public.changes')}</h2>
            <ul className="space-y-2">
              {changes.map((c, i) => (
                <li key={i} className="rounded-lg border border-border bg-card p-3 text-sm">
                  <div className="font-medium">{c.what}</div>
                  {c.why && <div className="text-muted-foreground mt-1">{c.why}</div>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {Object.keys(quality).length > 0 && (
          <section className="mt-6">
            <h2 className="mb-3 text-lg font-semibold">{t('public.quality')}</h2>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Object.entries(quality).map(([k, v]) => (
                <div key={k} className="rounded-lg border border-border bg-card p-3">
                  <dt className="text-xs text-muted-foreground capitalize">{k}</dt>
                  <dd className="text-lg font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <div className="mt-8 text-center text-sm text-muted-foreground">
          {t('public.cta')}{' '}
          <a
            href={`/?ref=public-${row.slug}`}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('public.ctaLink')}
          </a>
        </div>
      </main>
      <Footer />
    </>
  );
}
