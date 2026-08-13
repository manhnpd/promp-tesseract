import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';
import { setUserRole } from '@/lib/repos/subscriptions';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';

const BodySchema = z.object({
  userId: z.coerce.number().int().positive(),
  role: z.enum(['user', 'admin']),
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
      { error: 'validation', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { userId, role } = parsed.data;

  try {
    await setUserRole(userId, role);

    // Audit log — persistence layer
    await logAudit({
      actorId: Number(admin.id),
      actorEmail: admin.email,
      action: 'user.role.change',
      targetType: 'user',
      targetId: userId,
      metadata: { newRole: role },
      ip: req.headers.get('x-forwarded-for') ?? undefined,
    });

    // Audit log — immediate console trail
    console.log(
      `[admin] user.role.change actor=${admin.email} (id=${admin.id}) target=user#${userId} new_role=${role} ip=${req.headers.get('x-forwarded-for') ?? 'unknown'}`,
    );

    return NextResponse.json({ success: true, userId, role });
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}