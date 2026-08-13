import { NextResponse, type NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { getSqliteClient } from '@/lib/drizzle';
import { teamInvites } from '@/lib/drizzle/schema.sqlite';
import { canManageTeam } from '@/lib/teams/acl';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';

/**
 * DELETE /api/teams/[id]/invites/[inviteId] — cancel a pending invite.
 * Admin/owner only. Removes the invite row (CASCADE-safe).
 *
 * Phase A (1f): invite lookup + delete migrated to Drizzle.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; inviteId: string }> },
) {
  const { id: rawTeamId, inviteId } = await params;
  const teamId = Number(rawTeamId);
  if (!Number.isFinite(teamId) || !inviteId) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await canManageTeam(Number(user.id), teamId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const dbClient = getSqliteClient();
  const inviteRows = await dbClient
    .select({ id: teamInvites.id, teamId: teamInvites.teamId, acceptedAt: teamInvites.acceptedAt })
    .from(teamInvites)
    .where(eq(teamInvites.id, inviteId))
    .limit(1);
  if (inviteRows.length === 0 || inviteRows[0].teamId !== teamId) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (inviteRows[0].acceptedAt) {
    return NextResponse.json({ error: 'already_accepted' }, { status: 409 });
  }

  await dbClient
    .delete(teamInvites)
    .where(and(eq(teamInvites.id, inviteId), eq(teamInvites.teamId, teamId)));
  await logAudit({
    actorId: Number(user.id),
    actorEmail: user.email,
    action: 'team_invite_cancelled',
    targetType: 'system',
    targetId: String(teamId),
    metadata: { invite_id: inviteId },
  }).catch(() => {/* noop */});

  return NextResponse.json({ ok: true });
}
