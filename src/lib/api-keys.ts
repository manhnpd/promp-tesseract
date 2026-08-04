/**
 * API keys — thin re-export shim.
 *
 * Phase A (sub-task #1e.5): the implementation now lives in
 * `src/lib/repos/api-keys.ts` (Drizzle). This file remains so the
 * single consumer (`/api/v1/keys`) keeps working without an
 * import-path rewrite. Will be deleted in 1f.
 */
export {
  createApiKey,
  listApiKeys,
  revokeApiKey,
  validateApiKey,
  ensureApiKeysTable,
  type ApiKey,
} from './repos/api-keys';
