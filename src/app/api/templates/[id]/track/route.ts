import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { recordUse } from '@/lib/templates-analytics.server';

export const runtime = 'nodejs';

const TrackBodySchema = z.object({
  action: z.enum(['view', 'use', 'copy']),
});

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  if (!id || typeof id !== 'string' || id.length > 200) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const parsed = TrackBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_action' }, { status: 400 });
  }

  // user_id is nullable — anonymous viewers are valid for 'view'/'use'.
  const user = await dataGetUser();
  const userId = user?.id ? Number(user.id) : null;

  try {
    await recordUse(id, parsed.data.action, userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    // Best-effort — never 500 the page just because telemetry failed.
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'unknown' },
      { status: 200 },
    );
  }
}