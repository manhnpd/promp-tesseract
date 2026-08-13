/**
 * Team ACL — thin re-export shim.
 *
 * Phase A (sub-task #1e.9): the implementation now lives in
 * `src/lib/repos/teams-acl.ts` (Drizzle). This file remains so
 * existing callers keep working without an import-path rewrite.
 * Will be deleted in 1f.
 */
export {
  getTeamMembership,
  listUserTeams,
  getSharePermission,
  rolePermits,
  canReadPrompt,
  canWritePrompt,
  canAdminPrompt,
  canManageTeam,
  isTeamOwner,
  type TeamRole,
  type SharePermission,
  type TeamMembership,
} from '../repos/teams-acl';
