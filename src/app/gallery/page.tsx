import Link from 'next/link';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataListPublicPrompts } from '@/lib/data';
import { listTrending } from '@/lib/repos/community-queries';
import { getPromptTagsBulk, type Tag } from '@/lib/repos/taxonomy';
import { RelativeTimeLazy } from '@/components/ui/RelativeTimeLazy';
import { TagPills } from '@/components/prompts/TagPills';
import { Thumbnail } from '@/components/gallery/Thumbnail';
import { getServerLocale, serverT } from '@/lib/i18n-server';

// Bust build-time static cache: gallery content changes whenever a user
// publishes a prompt, so we re-query Turso on every request.
export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return {
    title: `${serverT('gallery.title', locale)} · PrompTesseract`,
    description: serverT('gallery.metaDescription', locale),
  };
}

export default async function GalleryPage() {
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);
  const rows = await dataListPublicPrompts(60);
  const trending = await listTrending(6).catch(() => []);

  // Bulk-load tags for both lists to avoid N+1 queries
  const promptIds = [
    ...rows.map((r) => Number(r.id)),
    ...trending.map((p) => Number(p.id)),
  ];
  const tagsByPromptId: Map<number, Tag[]> = await getPromptTagsBulk(promptIds).catch(
    () => new Map<number, Tag[]>(),
  );

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-3xl font-bold sm:text-4xl">{t('gallery.title')}</h1>
            <p className="mt-2 text-muted-foreground">
              {rows.length} {t('gallery.subtitle')}
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            + Tạo prompt
          </Link>
        </div>

        {trending.length > 0 ? (
          <section className="mt-6">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <span>🔥</span> {t('gallery.trending')}
            </h2>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {trending.map((p) => {
                const trendingTags = tagsByPromptId.get(Number(p.id)) ?? [];
                return (
                  <Link
                    key={p.id}
                    href={`/gallery/${p.id}`}
                    className="group overflow-hidden rounded-xl border border-border bg-card/60 hover:border-primary/40 hover:shadow-lg"
                  >
                    <Thumbnail
                      id={p.id}
                      firstLine={(p.enhanced ?? p.original ?? '').split('\n')[0]}
                    />
                    <div className="p-3">
                      <div className="line-clamp-2 text-xs">{p.original}</div>
                      {trendingTags.length > 0 ? (
                        <div className="mt-2">
                          <TagPills tags={trendingTags} size="sm" clickable={false} />
                        </div>
                      ) : null}
                      <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                        <span>👁 {p.view_count}</span>
                        <span className="text-rose-500">❤ {p.like_count}</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}

        {rows.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-dashed border-border bg-card/30 p-12 text-center">
            <p className="text-muted-foreground">
              Chưa có prompt công khai nào. Hãy là người đầu tiên!
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((r) => {
              const q = r.quality ?? {};
              const vals = Object.values(q).filter((v) => typeof v === 'number') as number[];
              const avg = vals.length
                ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
                : 0;
              const cardTags = tagsByPromptId.get(Number(r.id)) ?? [];
              return (
                <Link
                  key={String(r.id)}
                  href={`/gallery/${r.id}`}
                  className="group overflow-hidden rounded-2xl border border-border bg-card/60 transition hover:border-primary/40 hover:shadow-lg"
                >
                  <Thumbnail
                    id={r.id}
                    firstLine={(r.enhanced ?? '').split('\n')[0]}
                  />
                  <div className="p-5">
                    <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                      <span><RelativeTimeLazy from={r.created_at} /></span>
                      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-primary">
                        {avg}/100
                      </span>
                    </div>
                    <div className="line-clamp-3 text-sm text-foreground/90 group-hover:text-foreground">
                      {r.enhanced}
                    </div>
                    {cardTags.length > 0 ? (
                      <div className="mt-3">
                        <TagPills tags={cardTags} size="sm" clickable={false} />
                      </div>
                    ) : null}
                    <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                      <span className="line-clamp-1">{r.original}</span>
                      <span>👁 {r.view_count}</span>
                    </div>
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
