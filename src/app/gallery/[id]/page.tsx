import { notFound } from 'next/navigation';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import Link from 'next/link';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { eq } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { users } from '@/lib/drizzle/schema.sqlite';
import { dataGetPrompt, dataGetUser } from '@/lib/data';
import { getLikeCount, userLikesSet } from '@/lib/repos/community-queries';
import { getPromptTags } from '@/lib/repos/taxonomy';
import { RelativeTimeLazy } from '@/components/ui/RelativeTimeLazy';
import { DiffViewLazy } from '@/components/enhance/DiffViewLazy';
import { CommentSectionLazy } from '@/components/prompts/CommentSectionLazy';
import { ExplainPanel } from '@/components/enhance/ExplainPanel';
import { QualityScore } from '@/components/enhance/QualityScore';
import { TestButtonLazy } from '@/components/enhance/TestButtonLazy';
import { LikeButtonLazy } from '@/components/community/LikeButtonLazy';
import { TagPills, MetadataBadge } from '@/components/prompts/TagPills';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  const numeric = Number(id);
  const p = await dataGetPrompt(numeric, false);
  if (!p) return { title: 'Prompt' };
  const desc = p.enhanced.slice(0, 160).replace(/\s+/g, ' ');
  return {
    title: `Prompt: ${p.original.slice(0, 60)}`,
    description: desc,
    openGraph: { title: p.original.slice(0, 80), description: desc },
  };
}

export default async function GalleryDetail({ params }: PageProps) {
  const { id } = await params;
  const numeric = Number(id);
  const me = await dataGetUser();
  const row = await dataGetPrompt(numeric, false);
  if (!row || (!row.is_public && !me)) notFound();
  const owner = me?.id && row.user_id ? String(me.id) === String(row.user_id) : false;
  if (!row.is_public && !owner) notFound();

  // Phase A (1f): owner email + name lookup migrated to Drizzle.
  const db = getSqliteClient();
  const ownerRows = await db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, row.user_id))
    .limit(1);
  const ownerRow = ownerRows[0];
  const ownerEmail = ownerRow?.email ?? '';
  const ownerName = ownerRow?.name ?? '';
  const currentUserIdNum = me ? Number(me.id) : 0;

  const initialLikeCount = await getLikeCount(numeric);
  const initialLiked = currentUserIdNum
    ? (await userLikesSet([numeric], currentUserIdNum)).has(numeric)
    : false;

  const tags = await getPromptTags(numeric).catch(() => []);

  const changes = Array.isArray(row.changes) ? row.changes : [];
  const quality = {
    clarity: Number(row.quality?.clarity) || 0,
    specificity: Number(row.quality?.specificity) || 0,
    completeness: Number(row.quality?.completeness) || 0,
    structure: Number(row.quality?.structure) || 0,
    effectiveness: Number(row.quality?.effectiveness) || 0,
  };

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Link href="/gallery" className="hover:text-foreground">← Gallery</Link>
          <span>·</span>
          <RelativeTimeLazy from={row.created_at} />
          <span>·</span>
          <span>👁 {row.view_count + 1}</span>
        </div>

        <h1 className="text-2xl font-bold sm:text-3xl line-clamp-2">{row.original}</h1>

        {row.is_public ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <LikeButtonLazy
              promptId={numeric}
              initialCount={initialLikeCount}
              initialLiked={initialLiked}
            />
            {ownerEmail ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>bởi</span>
                {owner ? (
                  <span className="font-medium text-foreground">bạn</span>
                ) : (
                  <Link href={`/u/${encodeURIComponent(ownerEmail)}`} className="font-medium text-primary hover:underline">
                    {ownerName || ownerEmail.split('@')[0]}
                  </Link>
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {(tags.length > 0 || row.framework) && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {row.framework && row.framework !== 'auto' && (
              <MetadataBadge label={row.framework.toUpperCase()} variant="framework" />
            )}
            <TagPills tags={tags} size="sm" />
          </div>
        )}

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 font-semibold">Prompt tối ưu</h3>
            <div className="rounded-2xl border border-border bg-card/60 p-4">
              <pre className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                {row.enhanced}
              </pre>
            </div>
          </div>
          <div>
            <h3 className="mb-2 font-semibold">Chất lượng</h3>
            <div className="rounded-2xl border border-border bg-card/60 p-4">
              <QualityScore quality={quality} />
            </div>
          </div>
        </div>

        <div className="mt-6">
          <h3 className="mb-2 font-semibold">So sánh thay đổi</h3>
          <DiffViewLazy original={row.original} enhanced={row.enhanced} />
        </div>

        <div className="mt-6">
          <h3 className="mb-2 font-semibold">Vì sao có thay đổi</h3>
          <ExplainPanel changes={changes} />
        </div>

        <div className="mt-8 rounded-2xl border border-border bg-card/40 p-4">
          <h3 className="mb-2 font-semibold">Test prompt này</h3>
          <TestButtonLazy prompt={row.enhanced} />
        </div>

        <div className="mt-8">
          <CommentSectionLazy promptId={numeric} />
        </div>
      </main>
      <LandingFooter />
    </>
  );
}
