/**
 * Team ACL — single source of truth for "can user X do action Y on team T / prompt P".
 *
 * Decision rules per roadmap §Phase 5:
 *   - Single-owner prompts: original owner always has admin on their own prompt
 *   - Team-shared prompts: highest of {owner-permission, share-permission, role-permission}
 *   - Members table: role ∈ {owner, admin, member, viewer}; permissions stack hierarchically
 */

import { queryOne, queryAll } from '@/lib/db';

export type TeamRole = 'owner' | 'admin' | 'member' | 'viewer';
export type SharePermission = 'read' | 'write' | 'admin';

export interface TeamMembership {
  team_id: number;
  user_id: number;
  role: TeamRole;
}

export async function getTeamMembership(teamId: number, userId: number): Promise<TeamMembership | null> {
  return queryOne<TeamMembership>(
    `SELECT team_id, user_id, role FROM team_members WHERE team_id = ? AND user_id = ?`,
    [teamId, userId],
  );
}

export async function listUserTeams(userId: number): Promise<TeamMembership[]> {
  return queryAll<TeamMembership>(
    `SELECT team_id, user_id, role FROM team_members WHERE user_id = ? ORDER BY joined_at DESC`,
    [userId],
  );
}

export async function getSharePermission(promptId: number, teamId: number): Promise<SharePermission | null> {
  const row = await queryOne<{ permission: SharePermission }>(
    `SELECT permission FROM prompt_team_shares WHERE prompt_id = ? AND team_id = ?`,
    [promptId, teamId],
  );
  return row?.permission ?? null;
}

const ROLE_LEVEL: Record<TeamRole, number> = { viewer: 1, member: 2, admin: 3, owner: 4 };
const PERM_LEVEL: Record<SharePermission, number> = { read: 1, write: 2, admin: 3 };

export function rolePermits(role: TeamRole, required: 'read' | 'write' | 'admin'): boolean {
  const need = required === 'read' ? 1 : required === 'write' ? 2 : 3;
  return ROLE_LEVEL[role] >= need;
}

/** Can user read prompt? Owner: always. Otherwise: must be team member AND (no share row OR share allows read). */
export async function canReadPrompt(userId: number, promptOwnerId: number, promptId: number): Promise<boolean> {
  if (Number(userId) === Number(promptOwnerId)) return true;
  if (await promptIsPublic(promptId)) return true;
  const teams = await listUserTeams(Number(userId));
  for (const m of teams) {
    const share = await getSharePermission(promptId, m.team_id);
    if (share !== null) return true; // any share level grants read
  }
  return false;
}

/** Can user write (edit) prompt? Owner: yes. Team member with 'write' or 'admin' share: yes. */
export async function canWritePrompt(userId: number, promptOwnerId: number, promptId: number): Promise<boolean> {
  if (Number(userId) === Number(promptOwnerId)) return true;
  const teams = await listUserTeams(Number(userId));
  for (const m of teams) {
    const share = await getSharePermission(promptId, m.team_id);
    if (share && PERM_LEVEL[share] >= PERM_LEVEL.write) return true;
  }
  return false;
}

/** Can user share/unshare prompt? Owner: yes. Team admin with 'admin' share: yes. */
export async function canAdminPrompt(userId: number, promptOwnerId: number, promptId: number): Promise<boolean> {
  if (Number(userId) === Number(promptOwnerId)) return true;
  const teams = await listUserTeams(Number(userId));
  for (const m of teams) {
    if (m.role !== 'admin' && m.role !== 'owner') continue;
    const share = await getSharePermission(promptId, m.team_id);
    if (share === 'admin') return true;
  }
  return false;
}

/** Can user manage team members / invites? Only owner + admin of that team. */
export async function canManageTeam(userId: number, teamId: number): Promise<boolean> {
  const m = await getTeamMembership(teamId, Number(userId));
  return !!m && (m.role === 'owner' || m.role === 'admin');
}

export async function isTeamOwner(userId: number, teamId: number): Promise<boolean> {
  const m = await getTeamMembership(teamId, Number(userId));
  return m?.role === 'owner';
}

async function promptIsPublic(promptId: number): Promise<boolean> {
  const row = await queryOne<{ is_public: number }>(
    `SELECT is_public FROM prompts WHERE id = ?`,
    [promptId],
  );
  return row?.is_public === 1;
}