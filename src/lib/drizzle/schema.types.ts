/**
 * Shared schema types.
 *
 * Spec §5.1: types must be identical between schema.sqlite.ts and
 * schema.pg.ts. Today only the PG schema is populated. With v2 (Supabase
 * Auth + new data tables), there is no `users` table here — user
 * identity comes from Supabase's auth.users. Use the authUsers table
 * when you need to read user fields (rarely — usually the route's
 * Supabase session is the source of truth).
 */
export type {
  authUsers,
  subscriptions, folders, prompts, tags, promptTags, promptLikes,
  vietqrPayments, teams, teamMembers, teamInvites, promptTeamShares,
  promptComments, promptReviews, stripeConnectAccounts,
  marketplaceListings, marketplaceSales, templateUses, templateFavorites,
} from './schema.pg';

import type { authUsers, prompts } from './schema.pg';

/** Public-facing User is just the auth.users row (UUID + email). */
export type User = typeof authUsers.$inferSelect;
export type Prompt = typeof prompts.$inferSelect;
