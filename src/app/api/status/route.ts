/**
 * GET /api/status
 *
 * Lightweight health endpoint. Returns basic system info + DB
 * liveness check. Cached for 30s by the browser/CDN to absorb load.
 */
import { NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';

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
    const r = await queryOne<{ 1: number }>('SELECT 1 AS "1"');
    checks.database = r ? { ok: true } : { ok: false, detail: 'no response' };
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
