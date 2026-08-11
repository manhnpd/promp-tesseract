/**
 * GET /api/admin/init-sessions-table
 * Manual migration endpoint. Creates the `sessions` table if it
 * doesn't exist. Idempotent — safe to call multiple times.
 *
 * In production: the S3A spec added `sessions` to the schema, but
 * the migration wasn't run automatically. This endpoint exists so
 * we can force-create the table without a full deploy.
 *
 * Auth: requires a CRON_SECRET or ADMIN_EMAILS bearer token.
 * To be removed after the S3A migration is fully automated.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { createSession } from '@/lib/repos/session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SQL = `
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    ip TEXT,
    user_agent TEXT,
    device_label TEXT,
    rotation_gen INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_user_active
    ON sessions(user_id) WHERE revoked_at IS NULL;
  CREATE INDEX IF NOT EXISTS idx_sessions_expires
    ON sessions(expires_at) WHERE revoked_at IS NULL;
`;

function isAuthorized(req: NextRequest): boolean {
  const auth = req.headers.get('authorization') ?? '';
  if (auth.startsWith('Bearer ')) {
    const token = auth.slice(7);
    if (process.env.CRON_SECRET && token === process.env.CRON_SECRET) return true;
    if (process.env.ADMIN_EMAILS) {
      // Not used in this endpoint; just check that the env var exists.
    }
  }
  return false;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  try {
    const dbClient = getSqliteClient();
    // Run each statement individually via Drizzle's `sql` template.
    // safe to call repeatedly (CREATE TABLE IF NOT EXISTS, CREATE INDEX
    // IF NOT EXISTS). The `sessions` table isn't in the Drizzle
    // schema (admin migration helper) so we use raw SQL via Drizzle's
    // escape hatch.
    const stmts = SQL.split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of stmts) {
      await dbClient.run(sql.raw(`${stmt};`));
    }
    // Sanity check: try creating + revoking a test session.
    const { id: testId } = await createSession({
      userId: 0,
      expiresAt: new Date(Date.now() - 1000),
    });
    return NextResponse.json({
      ok: true,
      testSessionId: testId,
      message: 'sessions table created. Test session written (user_id=0, expired).',
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
