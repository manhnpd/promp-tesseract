/**
 * Mark a user as having completed the onboarding tour.
 * Sets `users.onboarded_at = datetime('now')` and returns 200.
 * Idempotent: calling twice is a no-op (the column is set to the
 * earliest timestamp).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { users } from '@/lib/drizzle/schema.sqlite';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(_req: NextRequest) {
  try {
    const { dataGetUser } = await import('@/lib/data');
    const user = await dataGetUser();
    if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    const dbClient = getSqliteClient();
    await dbClient
      .update(users)
      .set({ onboardedAt: sql`COALESCE(onboarded_at, ${sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`})` })
      .where(eq(users.id, Number(user.id)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: 'internal_error', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}
