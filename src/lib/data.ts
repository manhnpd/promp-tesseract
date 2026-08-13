/**
 * Auth + prompts facade — thin re-export shim.
 *
 * Phase A (sub-task #1e.8): the implementation now lives in
 * `src/lib/repos/data.ts` (Drizzle). This file remains so every
 * caller (`import { ... } from '@/lib/data'` — used by every
 * page via `dataGetUser()`, every auth route, the gallery, the
 * dashboard) keeps working without an import-path rewrite. Will
 * be deleted in 1f.
 */
export {
  dataSignUp,
  dataSignIn,
  dataSignOut,
  dataGetUser,
  dataListAllUsers,
  dataSavePrompt,
  dataListMyPrompts,
  dataListPublicPrompts,
  dataGetPrompt,
  dataUpdatePrompt,
  isSupabaseConfigured,
  dbBackend,
  type PromptRow,
  type UserMe,
  type AdminUserSummary,
} from './repos/data';
