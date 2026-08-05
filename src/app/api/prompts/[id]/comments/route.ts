import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { asc, eq } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { getSqliteClient } from '@/lib/drizzle';
import { prompts, promptComments, users } from '@/lib/drizzle/schema.sqlite';
import { canReadPrompt } from '@/lib/teams/acl';

export const runtime = 'nodejs';

const CommentSchema = z.object({
  body: z.string().min(1).max(2000),
  parentId: z.number().int().positive().optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const promptId = Number((await params).id);
  if (!Number.isFinite(promptId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const db = getSqliteClient();
  const promptRows = await db
    .select({ userId: prompts.userId })
    .from(prompts)
    .where(eq(prompts.id, promptId))
    .limit(1);
  if (promptRows.length === 0) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const prompt = promptRows[0];

  if (!(await canReadPrompt(Number(user.id), prompt.userId, promptId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const rows = await db
    .select({
      id: promptComments.id,
      userId: promptComments.userId,
      body: promptComments.body,
      parentId: promptComments.parentId,
      createdAt: promptComments.createdAt,
      authorName: users.name,
      authorEmail: users.email,
    })
    .from(promptComments)
    .innerJoin(users, eq(users.id, promptComments.userId))
    .where(eq(promptComments.promptId, promptId))
    .orderBy(asc(promptComments.createdAt));

  // Flatten to the legacy snake_case shape so the client contract
  // doesn't change.
  const comments = rows.map((r) => ({
    id: r.id,
    user_id: r.userId,
    body: r.body,
    parent_id: r.parentId,
    created_at: r.createdAt ?? '',
    author_name: r.authorName,
    author_email: r.authorEmail ?? '',
  }));

  return NextResponse.json({ comments });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const promptId = Number((await params).id);
  if (!Number.isFinite(promptId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const db = getSqliteClient();
  const promptRows = await db
    .select({ userId: prompts.userId })
    .from(prompts)
    .where(eq(prompts.id, promptId))
    .limit(1);
  if (promptRows.length === 0) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const prompt = promptRows[0];
  if (!(await canReadPrompt(Number(user.id), prompt.userId, promptId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = CommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation', message: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const inserted = await db
    .insert(promptComments)
    .values({
      promptId,
      userId: Number(user.id),
      body: parsed.data.body,
      parentId: parsed.data.parentId ?? null,
    })
    .returning({ id: promptComments.id });
  return NextResponse.json({ id: inserted[0].id });
}
