import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { getSqliteClient } from '@/lib/drizzle';
import { teamMembers } from '@/lib/drizzle/schema.sqlite';
import {
  canManageTeam,
  getTeamMembership,
  isTeamOwner,
} from '@/lib/teams/acl';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';

const UpdateMemberSchema = z.object({
  role: z.enum(['admin', 'member', 'viewer']),
});

/**
 * PATCH /api/teams/[id]/members/[userId] — change member role.
 * - admin <-> member: admin/owner
 * - promote to admin: owner only
 * - change to viewer: admin/owner
 * - cannot change owner role (must transfer ownership first)
 *
 * Phase A (1f): the UPDATE team_members SET role = ? migrated to
 * Drizzle. The read goes through getTeamMembership (Drizzle-backed
 * via repos/teams-acl.ts).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  const { id: rawTeamId, userId: rawUserId } = await params;
  const teamId = Number(rawTeamId);
  const targetUserId = Number(rawUserId);
  if (!Number.isFinite(teamId) || !Number.isFinite(targetUserId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await canManageTeam(Number(user.id), teamId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const parsed = UpdateMemberSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  }

  const target = await getTeamMembership(teamId, targetUserId);
  if (!target) {
    return NextResponse.json({ error: 'not_member' }, { status: 404 });
  }
  if (target.role === 'owner') {
    return NextResponse.json(
      { error: 'cannot_change_owner_role', message: 'Chuyển quyền sở hữu trước đã.' },
      { status: 400 },
    );
  }
  // Only owner can promote to admin
  if (parsed.data.role === 'admin' && target.role !== 'admin') {
    if (!(await isTeamOwner(Number(user.id), teamId))) {
      return NextResponse.json({ error: 'forbidden_owner_required' }, { status: 403 });
    }
  }

  const dbClient = getSqliteClient();
  await dbClient
    .update(teamMembers)
    .set({ role: parsed.data.role })
    .where(
      and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, targetUserId)),
    );
  await logAudit({
    actorId: Number(user.id),
    actorEmail: user.email,
    action: 'team_member_role_changed',
    targetType: 'system',
    targetId: String(teamId),
    metadata: { target_user_id: targetUserId, new_role: parsed.data.role, old_role: target.role },
  }).catch(() => {/* noop */});

  return NextResponse.json({ ok: true });
}

/**
 * DELETE /api/teams/[id]/members/[userId] — remove member from team.
 * - admin/owner can remove other members
 * - any member can remove themselves (leave team) — but owner must transfer first
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  const { id: rawTeamId, userId: rawUserId } = await params;
  const teamId = Number(rawTeamId);
  const targetUserId = Number(rawUserId);
  if (!Number.isFinite(teamId) || !Number.isFinite(targetUserId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const isSelf = Number(user.id) === targetUserId;
  if (!isSelf && !(await canManageTeam(Number(user.id), teamId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const target = await getTeamMembership(teamId, targetUserId);
  if (!target) {
    return NextResponse.json({ error: 'not_member' }, { status: 404 });
  }
  if (target.role === 'owner' && !isSelf) {
    return NextResponse.json(
      { error: 'cannot_remove_owner', message: 'Chuyển quyền sở hữu trước đã.' },
      { status: 400 },
    );
  }
  if (isSelf && target.role === 'owner') {
    return NextResponse.json(
      { error: 'owner_cannot_leave', message: 'Chuyển quyền sở hữu hoặc xoá team trước.' },
      { status: 400 },
    );
  }

  // FK CASCADE on shared prompts owned by this team won't remove the
  // prompt — only the share row. Prompt remains owned by original user.
  const dbClient = getSqliteClient();
  await dbClient
    .delete(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, targetUserId)));
  await logAudit({
    actorId: Number(user.id),
    actorEmail: user.email,
    action: isSelf ? 'team_member_left' : 'team_member_removed',
    targetType: 'system',
    targetId: String(teamId),
    metadata: { target_user_id: targetUserId },
  }).catch(() => {/* noop */});

  return NextResponse.json({ ok: true });
}
