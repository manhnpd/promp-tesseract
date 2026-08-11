import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { and, asc, desc, eq, isNull, gt, sql } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { db, queryOne, queryRun } from '@/lib/db';
import { getSqliteClient } from '@/lib/drizzle';
import { teams, teamMembers, teamInvites, users } from '@/lib/drizzle/schema.sqlite';
import { canManageTeam, getTeamMembership, isTeamOwner, type TeamRole } from '@/lib/teams/acl';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';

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

  // Phase A (1f): team + members + invites migrated to Drizzle.
  // The team row uses `select *` via the Drizzle builder; members +
  // invites use typed joins.
  const dbClient = getSqliteClient();
  const teamRows = await dbClient.select().from(teams).where(eq(teams.id, teamId)).limit(1);
  if (teamRows.length === 0) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const team = teamRows[0];

  const memberRows = await dbClient
    .select({
      userId: teamMembers.userId,
      email: users.email,
      name: users.name,
      role: teamMembers.role,
      joinedAt: teamMembers.joinedAt,
    })
    .from(teamMembers)
    .innerJoin(users, eq(users.id, teamMembers.userId))
    .where(eq(teamMembers.teamId, teamId))
    .orderBy(asc(teamMembers.joinedAt));

  const inviteRows = await dbClient
    .select({
      id: teamInvites.id,
      email: teamInvites.email,
      role: teamInvites.role,
      expiresAt: teamInvites.expiresAt,
      acceptedAt: teamInvites.acceptedAt,
    })
    .from(teamInvites)
    .where(
      and(
        eq(teamInvites.teamId, teamId),
        isNull(teamInvites.acceptedAt),
        gt(teamInvites.expiresAt, sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
      ),
    )
    .orderBy(desc(teamInvites.expiresAt));

  // Map to legacy snake_case shape so the client contract is preserved.
  const members = memberRows.map((r) => ({
    user_id: r.userId,
    email: r.email ?? '',
    name: r.name,
    role: r.role,
    joined_at: r.joinedAt ?? '',
  }));
  const invites = inviteRows.map((r) => ({
    id: r.id,
    email: r.email,
    role: r.role,
    expires_at: r.expiresAt ?? '',
    accepted_at: r.acceptedAt,
  }));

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
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[team PATCH] failed', err);
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}
