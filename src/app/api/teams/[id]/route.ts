import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { queryAll, queryOne, queryRun } from '@/lib/db';
import { canManageTeam, getTeamMembership, isTeamOwner, type TeamRole } from '@/lib/teams/acl';
import { logAudit } from '@/lib/audit';

export const runtime = 'nodejs';

interface Params {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const teamId = Number((await params).id);
  if (!Number.isFinite(teamId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const membership = await getTeamMembership(teamId, Number(user.id));
  if (!membership) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const team = await queryOne<{
    id: number;
    name: string;
    slug: string;
    owner_id: number;
    plan: string;
    created_at: string;
  }>(`SELECT * FROM teams WHERE id = ?`, [teamId]);
  if (!team) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const members = await queryAll<{
    user_id: number;
    email: string;
    name: string | null;
    role: TeamRole;
    joined_at: string;
  }>(
    `SELECT m.user_id, u.email, u.name, m.role, m.joined_at
     FROM team_members m
     JOIN users u ON u.id = m.user_id
     WHERE m.team_id = ?
     ORDER BY m.joined_at ASC`,
    [teamId],
  );

  const invites = await queryAll<{
    id: string;
    email: string;
    role: TeamRole;
    expires_at: string;
    accepted_at: string | null;
  }>(
    `SELECT id, email, role, expires_at, accepted_at
     FROM team_invites
     WHERE team_id = ? AND accepted_at IS NULL AND expires_at > datetime('now')
     ORDER BY created_at DESC`,
    [teamId],
  );

  return NextResponse.json({ team, members, invites, yourRole: membership.role });
}

const UpdateTeamSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  slug: z
    .string()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9-]+$/, 'chỉ chữ thường, số, dấu -')
    .optional(),
  newOwnerId: z.number().int().positive().optional(),
});

/**
 * PATCH /api/teams/[id] — update team name/slug/owner.
 * - Rename (name): owner or admin
 * - Change slug: owner only
 * - Transfer ownership (newOwnerId): owner only; new owner must already be a member
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const teamId = Number((await params).id);
  if (!Number.isFinite(teamId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await canManageTeam(Number(user.id), teamId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const parsed = UpdateTeamSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  }

  // Slug changes are owner-only
  if (parsed.data.slug && !(await isTeamOwner(Number(user.id), teamId))) {
    return NextResponse.json({ error: 'forbidden_owner_required' }, { status: 403 });
  }
  // Transfer ownership is owner-only
  if (parsed.data.newOwnerId !== undefined && !(await isTeamOwner(Number(user.id), teamId))) {
    return NextResponse.json({ error: 'forbidden_owner_required' }, { status: 403 });
  }

  try {
    if (parsed.data.name) {
      await queryRun(`UPDATE teams SET name = ?, updated_at = datetime('now') WHERE id = ?`, [
        parsed.data.name,
        teamId,
      ]);
    }
    if (parsed.data.slug) {
      const dup = await queryOne<{ id: number }>(`SELECT id FROM teams WHERE slug = ? AND id != ?`, [
        parsed.data.slug,
        teamId,
      ]);
      if (dup) {
        return NextResponse.json({ error: 'slug_taken' }, { status: 409 });
      }
      await queryRun(`UPDATE teams SET slug = ?, updated_at = datetime('now') WHERE id = ?`, [
        parsed.data.slug,
        teamId,
      ]);
    }
    if (parsed.data.newOwnerId !== undefined) {
      // Confirm new owner is a current member
      const member = await queryOne<{ role: TeamRole }>(
        `SELECT role FROM team_members WHERE team_id = ? AND user_id = ?`,
        [teamId, parsed.data.newOwnerId],
      );
      if (!member) {
        return NextResponse.json({ error: 'target_not_member' }, { status: 400 });
      }
      // Demote current owner to admin, promote new owner
      await queryRun(`UPDATE team_members SET role = 'admin' WHERE team_id = ? AND user_id = ?`, [
        teamId,
        Number(user.id),
      ]);
      await queryRun(`UPDATE team_members SET role = 'owner' WHERE team_id = ? AND user_id = ?`, [
        teamId,
        parsed.data.newOwnerId,
      ]);
      await queryRun(`UPDATE teams SET owner_id = ?, updated_at = datetime('now') WHERE id = ?`, [
        parsed.data.newOwnerId,
        teamId,
      ]);
    }
    await logAudit({
      actorId: Number(user.id),
      actorEmail: user.email,
      action: 'team_updated',
      targetType: 'system',
      targetId: String(teamId),
      metadata: { changes: parsed.data },
    }).catch(() => {/* noop */});
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: 'update_failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}

/**
 * DELETE /api/teams/[id] — delete team (owner only).
 * Removes team_members, team_invites, prompt_team_shares for this team.
 * Team-shared prompts revert to owner-only visibility.
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const teamId = Number((await params).id);
  if (!Number.isFinite(teamId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await isTeamOwner(Number(user.id), teamId))) {
    return NextResponse.json({ error: 'forbidden_owner_required' }, { status: 403 });
  }
  // FK ON DELETE CASCADE handles team_members, team_invites, prompt_team_shares
  await queryRun(`DELETE FROM teams WHERE id = ?`, [teamId]);
  await logAudit({
    actorId: Number(user.id),
    actorEmail: user.email,
    action: 'team_deleted',
    targetType: 'system',
    targetId: String(teamId),
  }).catch(() => {/* noop */});
  return NextResponse.json({ ok: true });
}