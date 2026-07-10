import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { queryAll, queryOne, queryRun } from '@/lib/db';
import { canReadPrompt } from '@/lib/teams/acl';

export const runtime = 'nodejs';

const CommentSchema = z.object({
  body: z.string().min(1).max(2000),
  parentId: z.number().int().positive().optional(),
});

interface Params {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const promptId = Number((await params).id);
  if (!Number.isFinite(promptId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // Need read access to view comments (owner / public / shared)
  const prompt = await queryOne<{ user_id: number; is_public: number }>(
    `SELECT user_id, is_public FROM prompts WHERE id = ?`,
    [promptId],
  );
  if (!prompt) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  if (!(await canReadPrompt(Number(user.id), prompt.user_id, promptId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const comments = await queryAll<{
    id: number;
    user_id: number;
    body: string;
    parent_id: number | null;
    created_at: string;
    author_name: string | null;
    author_email: string;
  }>(
    `SELECT c.id, c.user_id, c.body, c.parent_id, c.created_at, u.name AS author_name, u.email AS author_email
     FROM prompt_comments c
     JOIN users u ON u.id = c.user_id
     WHERE c.prompt_id = ?
     ORDER BY c.created_at ASC`,
    [promptId],
  );

  return NextResponse.json({ comments });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const promptId = Number((await params).id);
  if (!Number.isFinite(promptId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // Same read access — only people who can see the prompt can comment
  const prompt = await queryOne<{ user_id: number; is_public: number }>(
    `SELECT user_id, is_public FROM prompts WHERE id = ?`,
    [promptId],
  );
  if (!prompt) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (!(await canReadPrompt(Number(user.id), prompt.user_id, promptId))) {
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

  const result = await queryRun(
    `INSERT INTO prompt_comments (prompt_id, user_id, body, parent_id) VALUES (?, ?, ?, ?)`,
    [promptId, Number(user.id), parsed.data.body, parsed.data.parentId ?? null],
  );
  return NextResponse.json({ id: Number(result.lastInsertRowid) });
}