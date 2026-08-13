/**
 * Shared schema types.
 *
 * Phase A: the SQLite schema is now the source of truth for the
 * actively-used runtime (DATABASE_DIALECT=sqlite, default). The PG
 * schema remains a v2 aspirational shape; PG-as-primary is explicitly
 * out of scope for Phase A per the approved plan.
 *
 * Re-exports SQLite types so repos can `import type { Prompts } from
 * '@/lib/drizzle/schema.types'`. PG types remain exported for any
 * future v2 work.
 */
export type {
  // SQLite (Phase A active)
  users, prompts, vietqrPayments, subscriptions, enhanceEvents,
  processedEvents, dailyCallCounter, invoices, invoiceCounters,
  teams, teamMembers, teamInvites, promptTeamShares,
  promptComments, promptReviews, stripeConnectAccounts,
  marketplaceListings, marketplaceSales, templateUses, templateFavorites,
  sessions, betaSignups, feedback, auditLog, apiKeys,
  tags, folders, promptTags, promptLikes,
} from './schema.sqlite';

export type {
  // PG (parallel mirror of SQLite, unused at runtime)
  users as pgUsers,
  subscriptions as pgSubscriptions, folders as pgFolders, prompts as pgPrompts,
  tags as pgTags, promptTags as pgPromptTags, promptLikes as pgPromptLikes,
  vietqrPayments as pgVietqrPayments, teams as pgTeams, teamMembers as pgTeamMembers,
  teamInvites as pgTeamInvites, promptTeamShares as pgPromptTeamShares,
  promptComments as pgPromptComments, promptReviews as pgPromptReviews,
  stripeConnectAccounts as pgStripeConnectAccounts,
  marketplaceListings as pgMarketplaceListings, marketplaceSales as pgMarketplaceSales,
  templateUses as pgTemplateUses, templateFavorites as pgTemplateFavorites,
  sessions as pgSessions, enhanceEvents as pgEnhanceEvents, processedEvents as pgProcessedEvents,
  dailyCallCounter as pgDailyCallCounter, invoices as pgInvoices, invoiceCounters as pgInvoiceCounters,
  betaSignups as pgBetaSignups, feedback as pgFeedback, auditLog as pgAuditLog, apiKeys as pgApiKeys,
} from './schema.pg';

import type { users as usersTable, prompts as promptsTable } from './schema.sqlite';
import type { users as pgUsers, prompts as pgPrompts } from './schema.pg';

/** Public-facing User (SQLite) — the runtime user record. */
export type User = typeof usersTable.$inferSelect;
export type Prompt = typeof promptsTable.$inferSelect;

/** Public-facing User (PG) — mirror of the SQLite users row. */
export type PgUser = typeof pgUsers.$inferSelect;
export type PgPrompt = typeof pgPrompts.$inferSelect;
