import { NextResponse, type NextRequest } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { queryOne, queryRun } from '@/lib/db';
import { canManageTeam } from '@/lib/teams/acl';
import { logAudit } from '@/lib/audit';

export const runtime = 'nodejs';

/**
 * DELETE /api/teams/[id]/invites/[inviteId] — cancel a pending invite.
 * Admin/owner only. Removes the invite row (CASCADE-safe).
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

  const invite = await queryOne<{ id: string; team_id: number; accepted_at: string | null }>(
    `SELECT id, team_id, accepted_at FROM team_invites WHERE id = ?`,
    [inviteId],
  );
  if (!invite || invite.team_id !== teamId) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (invite.accepted_at) {
    return NextResponse.json({ error: 'already_accepted' }, { status: 409 });
  }

  await queryRun(`DELETE FROM team_invites WHERE id = ?`, [inviteId]);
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