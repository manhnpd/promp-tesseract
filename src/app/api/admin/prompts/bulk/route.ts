import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';
import { adminBulkDelete, adminBulkUnpublish } from '@/lib/admin-queries';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';

/**
 * POST /api/admin/prompts/bulk
 *
 * Apply a destructive action to many prompt ids at once. Used by the
 * /admin/prompts page's checkbox toolbar.
 *
 *   { ids: number[], action: 'delete' | 'unpublish' }
 *
 * Each processed id is recorded in the audit log individually so it can
 * be traced back if a buyer disputes a refund. The endpoint returns
 *   { ok: true, action, deleted: number[], updated: number[], failed: [...] }
 * so the client can update its local state correctly when some rows fail.
 */
const BodySchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1).max(200),
  action: z.enum(['delete', 'unpublish']),
});

export async function POST(req: NextRequest) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { ids, action } = parsed.data;
  const ip = req.headers.get('x-forwarded-for') ?? undefined;

  if (action === 'delete') {
    const { deleted, failed } = await adminBulkDelete(ids);
    // Audit each successful delete individually.
    for (const id of deleted) {
      await logAudit({
        actorId: Number(admin.id),
        actorEmail: admin.email,
        action: 'prompt.bulk_delete',
        targetType: 'prompt',
        targetId: id,
        ip,
        metadata: { batch_size: ids.length, batch_failed: failed.length },
      });
    }
    return NextResponse.json({
      ok: true,
      action,
      deleted,
      failed,
    });
  }

  const { updated, failed } = await adminBulkUnpublish(ids);
  for (const id of updated) {
    await logAudit({
      actorId: Number(admin.id),
      actorEmail: admin.email,
      action: 'prompt.bulk_unpublish',
      targetType: 'prompt',
      targetId: id,
      ip,
      metadata: { batch_size: ids.length, batch_failed: failed.length },
    });
  }
  return NextResponse.json({
    ok: true,
    action,
    updated,
    failed,
  });
}
