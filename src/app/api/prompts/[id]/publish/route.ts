/**
 * Owner-facing publish toggle — S2 of the GTM plan.
 *
 * POST /api/prompts/[id]/publish   → set is_public = 1
 * DELETE /api/prompts/[id]/publish → set is_public = 0
 *
 * Both verify ownership (the prompt's user_id must match the
 * session user). The published_at column is set on first publish
 * so the public /p/[slug] page can show a timestamp.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { db, queryRun } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { dataGetUser } = await import('@/lib/data');
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { id } = await params;
  const numeric = Number(id);
  if (!Number.isFinite(numeric)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  // Verify ownership in a single UPDATE — only the owner can publish,
  // and published_at is set only on the first transition (when it
  // was previously NULL).
  const result = await queryRun(
    `UPDATE prompts
        SET is_public = 1,
            published_at = COALESCE(published_at, datetime('now'))
      WHERE id = ? AND user_id = ?`,
    [numeric, Number(user.id)],
  );
  if (result.changes === 0) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, isPublic: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { dataGetUser } = await import('@/lib/data');
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { id } = await params;
  const numeric = Number(id);
  if (!Number.isFinite(numeric)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  const result = await queryRun(
    `UPDATE prompts SET is_public = 0 WHERE id = ? AND user_id = ?`,
    [numeric, Number(user.id)],
  );
  if (result.changes === 0) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, isPublic: false });
}
