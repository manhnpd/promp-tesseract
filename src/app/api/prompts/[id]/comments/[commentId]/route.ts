import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { eq, sql } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { getSqliteClient } from '@/lib/drizzle';
import { promptComments } from '@/lib/drizzle/schema.sqlite';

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

  const db = getSqliteClient();
  const rows = await db
    .select({ id: promptComments.id, userId: promptComments.userId, deletedAt: promptComments.deletedAt })
    .from(promptComments)
    .where(eq(promptComments.id, commentIdN))
    .limit(1);
  if (rows.length === 0) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const comment = rows[0];
  if (comment.deletedAt) {
    return NextResponse.json({ error: 'already_deleted' }, { status: 410 });
  }
  if (Number(user.id) !== comment.userId) {
    return NextResponse.json({ error: 'forbidden_not_author' }, { status: 403 });
  }

  const parsed = UpdateSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  }

  await db
    .update(promptComments)
    .set({
      body: parsed.data.body,
      updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
    })
    .where(eq(promptComments.id, commentIdN));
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

  const db = getSqliteClient();
  const rows = await db
    .select({ id: promptComments.id, userId: promptComments.userId, deletedAt: promptComments.deletedAt })
    .from(promptComments)
    .where(eq(promptComments.id, commentIdN))
    .limit(1);
  if (rows.length === 0) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const comment = rows[0];
  if (comment.deletedAt) {
    return NextResponse.json({ ok: true });
  }
  if (Number(user.id) !== comment.userId) {
    return NextResponse.json({ error: 'forbidden_not_author' }, { status: 403 });
  }

  // Soft-delete: keep row so children (replies) still resolve their parent.
  await db
    .update(promptComments)
    .set({
      deletedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
      body: '[deleted]',
    })
    .where(eq(promptComments.id, commentIdN));
  return NextResponse.json({ ok: true });
}
