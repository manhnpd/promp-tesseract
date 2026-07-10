import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { queryOne, queryRun } from '@/lib/db';

export const runtime = 'nodejs';

const UpdateSchema = z.object({
  body: z.string().min(1).max(2000),
});

/**
 * PATCH /api/prompts/[id]/comments/[commentId] — edit comment.
 * Only the comment author can edit. Sets `updated_at`.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; commentId: string }> },
) {
  const { id: _promptId, commentId } = await params;
  const commentIdN = Number(commentId);
  if (!Number.isFinite(commentIdN)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const comment = await queryOne<{ id: number; user_id: number; deleted_at: string | null }>(
    `SELECT id, user_id, deleted_at FROM prompt_comments WHERE id = ?`,
    [commentIdN],
  );
  if (!comment) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (comment.deleted_at) {
    return NextResponse.json({ error: 'already_deleted' }, { status: 410 });
  }
  if (Number(user.id) !== comment.user_id) {
    return NextResponse.json({ error: 'forbidden_not_author' }, { status: 403 });
  }

  const parsed = UpdateSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  }

  await queryRun(
    `UPDATE prompt_comments SET body = ?, updated_at = datetime('now') WHERE id = ?`,
    [parsed.data.body, commentIdN],
  );
  return NextResponse.json({ ok: true });
}

/**
 * DELETE /api/prompts/[id]/comments/[commentId] — soft-delete comment.
 * Only the author can delete. Sets `deleted_at` + replaces body with
 * placeholder so reply threads stay intact.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; commentId: string }> },
) {
  const { commentId } = await params;
  const commentIdN = Number(commentId);
  if (!Number.isFinite(commentIdN)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const comment = await queryOne<{ id: number; user_id: number; deleted_at: string | null }>(
    `SELECT id, user_id, deleted_at FROM prompt_comments WHERE id = ?`,
    [commentIdN],
  );
  if (!comment) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (comment.deleted_at) {
    return NextResponse.json({ ok: true });
  }
  if (Number(user.id) !== comment.user_id) {
    return NextResponse.json({ error: 'forbidden_not_author' }, { status: 403 });
  }

  // Soft-delete: keep row so children (replies) still resolve their parent.
  await queryRun(
    `UPDATE prompt_comments
        SET deleted_at = datetime('now'), body = '[deleted]'
      WHERE id = ?`,
    [commentIdN],
  );
  return NextResponse.json({ ok: true });
}