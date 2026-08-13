import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';
import { adminDeletePrompt, adminForceUnpublish } from '@/lib/admin-queries';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';

const ActionSchema = z.object({
  action: z.enum(['unpublish', 'delete']),
  promptId: z.coerce.number().int().positive(),
});

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const { id } = await ctx.params;
  const numeric = Number(id);
  if (!Number.isFinite(numeric)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  try {
    if (parsed.data.action === 'delete') {
      await adminDeletePrompt(numeric);
      await logAudit({
        actorId: Number(admin.id),
        actorEmail: admin.email,
        action: 'prompt.delete',
        targetType: 'prompt',
        targetId: numeric,
        ip: req.headers.get('x-forwarded-for') ?? undefined,
      });
      return NextResponse.json({ ok: true, deleted: true });
    }
    await adminForceUnpublish(numeric);
    await logAudit({
      actorId: Number(admin.id),
      actorEmail: admin.email,
      action: 'prompt.force_unpublish',
      targetType: 'prompt',
      targetId: numeric,
      ip: req.headers.get('x-forwarded-for') ?? undefined,
    });
    return NextResponse.json({ ok: true, unpublished: true });
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}
