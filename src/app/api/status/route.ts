/**
 * GET /api/status
 *
 * Lightweight health endpoint. Returns basic system info + DB
 * liveness check. Cached for 30s by the browser/CDN to absorb load.
 *
 * Phase A (1f): DB liveness check migrated from raw `queryOne`
 * (lib/db) to a Drizzle raw SQL via the shared client. The query
 * still uses `SELECT 1` so the round-trip is identical; only the
 * connection source changed.
 */
import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';

export const runtime = 'nodejs';

interface ServiceCheck {
  ok: boolean;
  detail?: string;
}

export async function GET() {
  const checks: Record<string, ServiceCheck> = {
    api: { ok: true, detail: 'responding' },
  };

  // DB liveness — cheap query, ~1ms on local.
  try {
    const db = getSqliteClient();
    const result = await db.run(sql`SELECT 1 AS ok`);
    checks.database = result.rows ? { ok: true } : { ok: false, detail: 'no response' };
  } catch (err) {
    checks.database = {
      ok: false,
      detail: err instanceof Error ? err.message : 'unknown error',
    };
  }

  const allOk = Object.values(checks).every((c) => c.ok);
  return NextResponse.json(
    {
      ok: allOk,
      ts: new Date().toISOString(),
      version: process.env.npm_package_version ?? '0.1.0',
      services: checks,
    },
    {
      status: allOk ? 200 : 503,
      headers: {
        'Cache-Control': 'public, max-age=30, s-maxage=60',
      },
    },
  );
}
