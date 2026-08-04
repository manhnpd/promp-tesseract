/**
 * Prompts query shim — Phase A (sub-task #1e.3).
 *
 * The implementation now lives in `src/lib/repos/queries.ts` (Drizzle).
 * This file remains so existing callers (`import { ... } from
 * '@/lib/queries'`) keep working without an import-path rewrite.
 * Will be deleted in 1f when the legacy `src/lib/db.ts` is removed
 * and all callers are ported to import from the repo directly.
 *
 * The duplicate `listDeletedPrompts` / `emptyTrash` functions in the
 * legacy file have been removed — the canonical versions live in
 * `src/lib/repos/taxonomy.ts` (1e.1). Callers that need them should
 * import from `@/lib/taxonomy` instead.
 */
export { listPromptsPaginated, type PaginatedResult, type PromptFilters } from './repos/queries';
