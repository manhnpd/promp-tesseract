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
import { and, eq, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { prompts as promptsTable } from '@/lib/drizzle/schema.sqlite';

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
  //
  // Note: `published_at` lives on the live DB via a legacy ALTER but
  // isn't in the Drizzle prompts schema. The two-column UPDATE uses
  // a raw `sql\`\`` template that references both the Drizzle column
  // (`is_public`) and the raw `published_at` column together. TODO:
  // add `publishedAt` to the Drizzle schema + a new migration in a
  // follow-up so we can use the typed update.
  const dbClient = getSqliteClient();
  const result = await dbClient.run(sql`
    UPDATE prompts
       SET is_public = 1,
           published_at = COALESCE(published_at, datetime('now'))
     WHERE id = ${numeric} AND user_id = ${Number(user.id)}
  `);
  if ((result as unknown as { changes?: number }).changes === 0) {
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
  const dbClient = getSqliteClient();
  const result = await dbClient.run(sql`
    UPDATE prompts SET is_public = 0 WHERE id = ${numeric} AND user_id = ${Number(user.id)}
  `);
  if ((result as unknown as { changes?: number }).changes === 0) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, isPublic: false });
}
