/**
 * Community queries — thin re-export shim.
 *
 * Phase A (sub-task #1e.3): the implementation now lives in
 * `src/lib/repos/community-queries.ts` (Drizzle). This file remains
 * so existing callers (`import { ... } from '@/lib/community-queries'`)
 * keep working without an import-path rewrite. Will be deleted in
 * 1f when the legacy `src/lib/db.ts` is removed.
 */
export {
  toggleLike,
  getLikeCount,
  userLikesSet,
  listTrending,
  ensureLikesTable,
  type TrendingPrompt,
} from './repos/community-queries';
