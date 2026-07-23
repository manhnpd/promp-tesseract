import Link from 'next/link';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { notFound } from 'next/navigation';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { db, queryAll, queryOne } from '@/lib/db';
import { RelativeTime } from '@/components/ui/RelativeTime';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
}

interface PromptCard {
  id: number;
  original: string;
  enhanced: string;
  quality: Record<string, number>;
  view_count: number;
  created_at: string;
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  return {
    title: `#${slug} · Prompt theo tag`,
    description: `Khám phá các prompt được gắn tag #${slug}.`,
  };
}

export default async function TagPage({ params }: PageProps) {
  const { slug } = await params;
  const normalized = slug.toLowerCase();

  await db.ready();

  const tagRow = await queryOne<{ id: number; name: string; color: string }>(
    'SELECT id, name, color FROM tags WHERE slug = ?',
    [normalized],
  );

  if (!tagRow) {
    // Try to find any prompt with a public prompt that has this tag via join
    const anyRow = await queryOne<{ id: number; name: string; color: string }>(
      `SELECT t.id, t.name, t.color
       FROM tags t
       WHERE LOWER(t.slug) = ?
       LIMIT 1`,
      [normalized],
    );
    if (!anyRow) notFound();
    // Use that row
    return renderTagPage(anyRow.id, anyRow.name, anyRow.color);
  }

  return renderTagPage(tagRow.id, tagRow.name, tagRow.color);
}

async function renderTagPage(tagId: number, tagName: string, tagColor: string) {
  await db.ready();
  const prompts = await queryAll<PromptCard>(
    `SELECT p.id, p.original, p.enhanced, p.quality, p.view_count, p.created_at
     FROM prompts p
     JOIN prompt_tags pt ON pt.prompt_id = p.id
     WHERE pt.tag_id = ? AND p.is_public = 1 AND p.deleted_at IS NULL
     ORDER BY p.view_count DESC, p.created_at DESC
     LIMIT 60`,
    [tagId],
  );

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex items-end justify-between gap-2">
          <div>
            <Link
              href="/gallery"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              ← Gallery
            </Link>
            <h1 className="mt-2 flex items-center gap-2 text-3xl font-bold sm:text-4xl">
              <span
                className="inline-flex items-center rounded-full px-3 py-1 text-2xl"
                style={{
                  backgroundColor: tagColor === 'gray' ? undefined : undefined,
                }}
              >
                <span className="rounded-full bg-primary/15 px-3 py-1 text-primary">
                  #{tagName}
                </span>
              </span>
            </h1>
            <p className="mt-2 text-muted-foreground">
              {prompts.length} prompt công khai được gắn tag này.
            </p>
          </div>
        </div>

        {prompts.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-dashed border-border bg-card/30 p-12 text-center">
            <p className="text-muted-foreground">
              Chưa có prompt nào với tag này.
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Tạo prompt đầu tiên
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {prompts.map((r) => {
              const q = parseQuality(r.quality);
              const vals = Object.values(q);
              const avg = vals.length
                ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
                : 0;
              return (
                <Link
                  key={r.id}
                  href={`/gallery/${r.id}`}
                  className="group rounded-2xl border border-border bg-card/60 p-5 transition hover:border-primary/40 hover:shadow-lg"
                >
                  <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      <RelativeTime from={r.created_at} />
                    </span>
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-primary">
                      {avg}/100
                    </span>
                  </div>
                  <div className="line-clamp-4 text-sm text-foreground/90 group-hover:text-foreground">
                    {r.enhanced}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="line-clamp-1">{r.original}</span>
                    <span>👁 {r.view_count}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
      <LandingFooter />
    </>
  );
}

function parseQuality(raw: unknown): Record<string, number> {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Record<string, number>;
    } catch {
      return {};
    }
  }
  if (raw && typeof raw === 'object') return raw as Record<string, number>;
  return {};
}