/**
 * Team ACL repository — Phase A (sub-task #1e.9).
 *
 * Drizzle port of the legacy `src/lib/teams/acl.ts` raw-SQL
 * functions. Public API preserved 1:1.
 */
import { and, eq } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { teamMembers, promptTeamShares, prompts } from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

export type TeamRole = 'owner' | 'admin' | 'member' | 'viewer';
export type SharePermission = 'read' | 'write' | 'admin';

export interface TeamMembership {
  team_id: number;
  user_id: number;
  role: TeamRole;
}

const ROLE_LEVEL: Record<TeamRole, number> = { viewer: 1, member: 2, admin: 3, owner: 4 };
const PERM_LEVEL: Record<SharePermission, number> = { read: 1, write: 2, admin: 3 };

export async function getTeamMembership(
  teamId: number,
  userId: number,
): Promise<TeamMembership | null> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select({
        teamId: teamMembers.teamId,
        userId: teamMembers.userId,
        role: teamMembers.role,
      })
      .from(teamMembers)
      .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)))
      .limit(1);
    if (rows.length === 0) return null;
    const r = rows[0];
    return { team_id: r.teamId, user_id: r.userId, role: r.role };
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listUserTeams(userId: number): Promise<TeamMembership[]> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select({
        teamId: teamMembers.teamId,
        userId: teamMembers.userId,
        role: teamMembers.role,
      })
      .from(teamMembers)
      .where(eq(teamMembers.userId, userId))
      .orderBy(teamMembers.joinedAt);
    return rows.map((r) => ({ team_id: r.teamId, user_id: r.userId, role: r.role }));
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getSharePermission(
  promptId: number,
  teamId: number,
): Promise<SharePermission | null> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select({ permission: promptTeamShares.permission })
      .from(promptTeamShares)
      .where(
        and(
          eq(promptTeamShares.promptId, promptId),
          eq(promptTeamShares.teamId, teamId),
        ),
      )
      .limit(1);
    return rows[0]?.permission ?? null;
  } catch (err) {
    throw asRepoError(err);
  }
}

export function rolePermits(
  role: TeamRole,
  required: 'read' | 'write' | 'admin',
): boolean {
  const need = required === 'read' ? 1 : required === 'write' ? 2 : 3;
  return ROLE_LEVEL[role] >= need;
}

export async function canReadPrompt(
  userId: number,
  promptOwnerId: number,
  promptId: number,
): Promise<boolean> {
  if (Number(userId) === Number(promptOwnerId)) return true;
  if (await promptIsPublic(promptId)) return true;
  const teams = await listUserTeams(Number(userId));
  for (const m of teams) {
    const share = await getSharePermission(promptId, m.team_id);
    if (share !== null) return true;
  }
  return false;
}

export async function canWritePrompt(
  userId: number,
  promptOwnerId: number,
  promptId: number,
): Promise<boolean> {
  if (Number(userId) === Number(promptOwnerId)) return true;
  const teams = await listUserTeams(Number(userId));
  for (const m of teams) {
    const share = await getSharePermission(promptId, m.team_id);
    if (share && PERM_LEVEL[share] >= PERM_LEVEL.write) return true;
  }
  return false;
}

export async function canAdminPrompt(
  userId: number,
  promptOwnerId: number,
  promptId: number,
): Promise<boolean> {
  if (Number(userId) === Number(promptOwnerId)) return true;
  const teams = await listUserTeams(Number(userId));
  for (const m of teams) {
    if (m.role !== 'admin' && m.role !== 'owner') continue;
    const share = await getSharePermission(promptId, m.team_id);
    if (share === 'admin') return true;
  }
  return false;
}

export async function canManageTeam(userId: number, teamId: number): Promise<boolean> {
  const m = await getTeamMembership(teamId, Number(userId));
  return !!m && (m.role === 'owner' || m.role === 'admin');
}

export async function isTeamOwner(userId: number, teamId: number): Promise<boolean> {
  const m = await getTeamMembership(teamId, Number(userId));
  return m?.role === 'owner';
}

async function promptIsPublic(promptId: number): Promise<boolean> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select({ isPublic: prompts.isPublic })
      .from(prompts)
      .where(eq(prompts.id, promptId))
      .limit(1);
    return rows[0]?.isPublic === true;
  } catch (err) {
    throw asRepoError(err);
  }
}
