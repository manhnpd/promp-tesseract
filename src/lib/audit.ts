/**
 * Audit log — thin re-export shim.
 *
 * Phase A (sub-task #1e.4): the implementation now lives in
 * `src/lib/repos/audit.ts` (Drizzle). This file remains so existing
 * callers (`import { ... } from '@/lib/audit'`) keep working without
 * an import-path rewrite. Will be deleted in 1f when the legacy
 * `src/lib/db.ts` is removed.
 */
export {
  logAudit,
  listAuditPaginated,
  listAuditActionTypes,
  ensureAuditTable,
  type AuditEntry,
  type AuditFilters,
  type AuditPage,
} from './repos/audit';
