/**
 * Team activity — thin re-export shim.
 *
 * Phase A (sub-task #1e.9): the implementation now lives in
 * `src/lib/repos/teams-activity.ts` (Drizzle). This file remains
 * for backward compat. Will be deleted in 1f.
 */
export {
  listTeamActivity,
  type TeamEvent,
  type TeamEventKind,
} from '../repos/teams-activity';
