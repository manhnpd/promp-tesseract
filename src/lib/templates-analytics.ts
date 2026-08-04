/**
 * Templates usage analytics — thin re-export shim.
 *
 * Phase A (sub-task #1e.2): the server-side implementation now lives
 * in `src/lib/repos/templates-analytics.ts` (Drizzle). The client-side
 * `trackUse` fire-and-forget fetch is in
 * `src/lib/templates-analytics-client.ts` (unchanged). This file
 * remains so existing callers (`import { ... } from
 * '@/lib/templates-analytics'`) keep working without an import-path
 * rewrite. Will be deleted in 1f.
 */
export {
  getPopularity,
  getRecent,
  getFavoritedByUser,
  getPopularThisWeek,
  addFavorite,
  removeFavorite,
  isFavorited,
  recordUse,
  type UseAction,
  trackUse,
} from './repos/templates-analytics';
