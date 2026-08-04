/**
 * Tags + Folders — thin re-export shim.
 *
 * Phase A (sub-task #1e.1): the implementation now lives in
 * `src/lib/repos/taxonomy.ts` (Drizzle). This file remains so existing
 * callers (`import { ... } from '@/lib/taxonomy'`) keep working
 * without an import-path rewrite. It will be deleted in 1f when the
 * legacy `src/lib/db.ts` is removed and all callers are ported to
 * import from the repo directly.
 *
 * `ensureTaxonomyTables()` was the legacy idempotent-CREATE bootstrap.
 * It's no longer needed — Drizzle migrations (npm run db:gen) own the
 * schema. Kept here as a no-op for the 1e.1 transition so the
 * `manage/route.ts` caller doesn't break; will be removed in 1f.
 */
export {
  createTag,
  listTags,
  setPromptTags,
  getPromptTags,
  getPromptTagsBulk,
  createFolder,
  listFolders,
  softDeletePrompt,
  listDeletedPrompts,
  emptyTrash,
  restorePrompt,
  permanentlyDeletePrompt,
  moveToFolder,
  duplicatePrompt,
  type Tag,
  type Folder,
  type DuplicatePromptResult,
} from './repos/taxonomy';

/** @deprecated Drizzle migrations own the schema now. No-op for backward compat. */
export async function ensureTaxonomyTables(): Promise<void> {
  // Intentionally empty. The Drizzle migration
  // (drizzle/migrations.sqlite/0000_*.sql) creates tags, folders,
  // prompt_tags, prompt_likes + the folder_id/deleted_at/duplicated_from
  // columns on prompts. This function remains only so the existing
  // `import { ensureTaxonomyTables } from '@/lib/taxonomy'` callers
  // don't break during the 1e transition; remove in 1f.
}
