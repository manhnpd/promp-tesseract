/**
 * Team repository — teams, members, invites.
 * ⚠️ Postgres-only (Drizzle schema.pg + getPgClient). With the default
 * SQLite dialect these throw "POSTGRES_URL is required" at runtime.
 * No callers exist in src/ today — these are scaffolds for the planned
 * v2 Supabase-Auth port. See Critical #12 in the audit.
 */

import { eq, and, desc, inArray } from 'drizzle-orm';
import type { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { getPgClient } from '@/lib/drizzle/client.pg';
import { teams, teamMembers, teamInvites } from '@/lib/drizzle/schema.pg';
import { RepoError, asRepoError } from '@/lib/drizzle/errors';

type Team = InferSelectModel<typeof teams>;
type TeamMember = InferSelectModel<typeof teamMembers>;
type TeamInvite = InferSelectModel<typeof teamInvites>;
type NewTeam = InferInsertModel<typeof teams>;
type NewTeamMember = InferInsertModel<typeof teamMembers>;
type NewTeamInvite = InferInsertModel<typeof teamInvites>;

export type TeamRole = 'owner' | 'admin' | 'member' | 'viewer';

export async function createTeam(input: NewTeam): Promise<Team> {
  try {
    const db = getPgClient();
    const [row] = await db.insert(teams).values(input).returning();
    if (!row) throw new RepoError('unknown', 'insert returned no row');
    return row;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getTeamById(id: bigint): Promise<Team | null> {
  try {
    const db = getPgClient();
    const rows = await db.select().from(teams).where(eq(teams.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listTeamMembers(teamId: number): Promise<TeamMember[]> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.teamId, teamId));
    return rows;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listUserTeams(userId: string): Promise<TeamMember[]> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.userId, userId));
    return rows;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function addMember(input: NewTeamMember): Promise<TeamMember> {
  try {
    const db = getPgClient();
    const [row] = await db
      .insert(teamMembers)
      .values(input)
      .onConflictDoUpdate({
        target: [teamMembers.teamId, teamMembers.userId],
        set: { role: input.role },
      })
      .returning();
    if (!row) throw new RepoError('unknown', 'upsert returned no row');
    return row;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function removeMember(
  teamId: number,
  userId: string,
): Promise<void> {
  try {
    const db = getPgClient();
    await db
      .delete(teamMembers)
      .where(
        and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)),
      );
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function createInvite(input: NewTeamInvite): Promise<TeamInvite> {
  try {
    const db = getPgClient();
    const [row] = await db.insert(teamInvites).values(input).returning();
    if (!row) throw new RepoError('unknown', 'insert returned no row');
    return row;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getInviteByToken(token: string): Promise<TeamInvite | null> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(teamInvites)
      .where(eq(teamInvites.token, token))
      .limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function acceptInvite(id: string): Promise<TeamInvite> {
  try {
    const db = getPgClient();
    const [row] = await db
      .update(teamInvites)
      .set({ acceptedAt: new Date().toISOString() })
      .where(eq(teamInvites.id, id))
      .returning();
    if (!row) throw new RepoError('not_found', 'no such invite');
    return row;
  } catch (err) {
    throw asRepoError(err, 'not_found');
  }
}
