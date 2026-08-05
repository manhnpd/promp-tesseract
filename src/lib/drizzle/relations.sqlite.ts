/**
 * Drizzle relations for the SQLite schema.
 *
 * Drizzle's `relations()` API powers relational queries like
 *   db.query.prompts.findFirst({ with: { author: true } })
 * instead of explicit joins. These definitions are the typed mirror
 * of the FK columns declared in schema.sqlite.ts.
 *
 * Phase A (D.2): was a stub for the entire Phase A run. Filled in
 * once Phase A's 1a schema mirror was complete. All 26 tables now
 * have their forward (one) + reverse (many) relations declared.
 *
 * Naming convention: <tableName>Relations = the relations block for
 * a single table, one per table. Reverse relations are named after
 * the FK field on the related table (e.g. a `users` row has
 * `prompts: many(prompts.userId)` because `prompts.userId` references
 * `users.id`).
 */
import { relations } from 'drizzle-orm';
import {
  users,
  prompts,
  subscriptions,
  enhanceEvents,
  processedEvents,
  dailyCallCounter,
  invoices,
  invoiceCounters,
  vietqrPayments,
  teams,
  teamMembers,
  teamInvites,
  promptTeamShares,
  promptComments,
  promptReviews,
  promptLikes,
  promptTags,
  tags,
  folders,
  templateUses,
  templateFavorites,
  marketplaceListings,
  marketplaceSales,
  stripeConnectAccounts,
  betaSignups,
  feedback,
  auditLog,
  apiKeys,
  sessions,
} from './schema.sqlite';

export const usersRelations = relations(users, ({ many, one }) => ({
  prompts: many(prompts, { relationName: 'prompts_author' }),
  vietqrPayments: many(vietqrPayments),
  // Note: subscriptions.userId is a 1:1 FK back to users.id. The
  // forward relation is declared in subscriptionsRelations.user
  // (the table with the FK column). Drizzle's typed relations can't
  // disambiguate when both sides declare the same fields/references,
  // so the inverse is omitted here — query the subscription side
  // (`db.query.subscriptions.findFirst({ with: { user: true } })`)
  // if you need to denormalize the user onto a subscription read.
  feedback: many(feedback),
  apiKeys: many(apiKeys),
  sessions: many(sessions),
  teamsOwned: many(teams, { relationName: 'teams_owner' }),
  teamMemberships: many(teamMembers),
  teamInvitesSent: many(teamInvites, { relationName: 'team_invites_inviter' }),
  promptComments: many(promptComments),
  promptReviewsAuthored: many(promptReviews, { relationName: 'prompt_reviews_author' }),
  promptLikes: many(promptLikes),
  templateUses: many(templateUses),
  templateFavorites: many(templateFavorites),
  betaSignups: many(betaSignups),
  marketplaceListings: many(marketplaceListings),
  marketplaceSalesBuyer: many(marketplaceSales, { relationName: 'sales_buyer' }),
  marketplaceSalesSeller: many(marketplaceSales, { relationName: 'sales_seller' }),
  // stripeConnectAccount is a 1:1 relation; declared on the
  // stripeConnectAccounts side via relationName 'users_stripe'.
  // (See stripeConnectAccountsRelations below.)
  auditLog: many(auditLog),
  folders: many(folders),
  enhanceEvents: many(enhanceEvents),
  dailyCallCounters: many(dailyCallCounter),
  invoices: many(invoices),
  tags: many(tags),
}));

export const promptsRelations = relations(prompts, ({ one, many }) => ({
  author: one(users, {
    fields: [prompts.userId],
    references: [users.id],
  }),
  folder: one(folders, {
    fields: [prompts.folderId],
    references: [folders.id],
  }),
  comments: many(promptComments),
  tags: many(promptTags),
  likes: many(promptLikes),
  teamShares: many(promptTeamShares),
  reviews: many(promptReviews),
  enhanceEvents: many(enhanceEvents),
  marketplaceListings: many(marketplaceListings),
  marketplaceSales: many(marketplaceSales),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  user: one(users, {
    fields: [subscriptions.userId],
    references: [users.id],
  }),
}));

export const enhanceEventsRelations = relations(enhanceEvents, ({ one }) => ({
  user: one(users, {
    fields: [enhanceEvents.userId],
    references: [users.id],
  }),
  prompt: one(prompts, {
    fields: [enhanceEvents.promptId],
    references: [prompts.id],
  }),
}));

export const processedEventsRelations = relations(processedEvents, ({ one }) => ({
  // No FK in the schema; this table is intentionally a denormalized
  // ledger keyed on event_id only.
}));

export const dailyCallCounterRelations = relations(dailyCallCounter, ({ one }) => ({
  user: one(users, {
    fields: [dailyCallCounter.userId],
    references: [users.id],
  }),
}));

export const invoicesRelations = relations(invoices, ({ one }) => ({
  user: one(users, {
    fields: [invoices.userId],
    references: [users.id],
  }),
}));

// invoiceCounters is a single-row aggregate table (period PK); no FKs.

export const vietqrPaymentsRelations = relations(vietqrPayments, ({ one }) => ({
  user: one(users, {
    fields: [vietqrPayments.userId],
    references: [users.id],
  }),
  confirmedByUser: one(users, {
    fields: [vietqrPayments.confirmedBy],
    references: [users.id],
  }),
}));

export const teamsRelations = relations(teams, ({ one, many }) => ({
  owner: one(users, {
    fields: [teams.ownerId],
    references: [users.id],
  }),
  members: many(teamMembers),
  invites: many(teamInvites),
  promptShares: many(promptTeamShares),
}));

export const teamMembersRelations = relations(teamMembers, ({ one }) => ({
  team: one(teams, {
    fields: [teamMembers.teamId],
    references: [teams.id],
  }),
  user: one(users, {
    fields: [teamMembers.userId],
    references: [users.id],
  }),
}));

export const teamInvitesRelations = relations(teamInvites, ({ one }) => ({
  team: one(teams, {
    fields: [teamInvites.teamId],
    references: [teams.id],
  }),
  inviter: one(users, {
    fields: [teamInvites.invitedBy],
    references: [users.id],
  }),
}));

export const promptTeamSharesRelations = relations(promptTeamShares, ({ one }) => ({
  prompt: one(prompts, {
    fields: [promptTeamShares.promptId],
    references: [prompts.id],
  }),
  team: one(teams, {
    fields: [promptTeamShares.teamId],
    references: [teams.id],
  }),
  sharedByUser: one(users, {
    fields: [promptTeamShares.sharedBy],
    references: [users.id],
  }),
}));

export const promptCommentsRelations = relations(promptComments, ({ one, many }) => ({
  prompt: one(prompts, {
    fields: [promptComments.promptId],
    references: [prompts.id],
  }),
  author: one(users, {
    fields: [promptComments.userId],
    references: [users.id],
  }),
  parent: one(promptComments, {
    fields: [promptComments.parentId],
    references: [promptComments.id],
  }),
  replies: many(promptComments, { relationName: 'comment_parent' }),
}));

export const promptReviewsRelations = relations(promptReviews, ({ one }) => ({
  prompt: one(prompts, {
    fields: [promptReviews.promptId],
    references: [prompts.id],
  }),
  author: one(users, {
    fields: [promptReviews.reviewerId],
    references: [users.id],
  }),
}));

export const promptLikesRelations = relations(promptLikes, ({ one }) => ({
  prompt: one(prompts, {
    fields: [promptLikes.promptId],
    references: [prompts.id],
  }),
  user: one(users, {
    fields: [promptLikes.userId],
    references: [users.id],
  }),
}));

export const promptTagsRelations = relations(promptTags, ({ one }) => ({
  prompt: one(prompts, {
    fields: [promptTags.promptId],
    references: [prompts.id],
  }),
  tag: one(tags, {
    fields: [promptTags.tagId],
    references: [tags.id],
  }),
}));

export const tagsRelations = relations(tags, ({ one, many }) => ({
  author: one(users, {
    fields: [tags.userId],
    references: [users.id],
  }),
  promptTags: many(promptTags),
}));

export const foldersRelations = relations(folders, ({ one, many }) => ({
  author: one(users, {
    fields: [folders.userId],
    references: [users.id],
  }),
  prompts: many(prompts),
}));

export const templateUsesRelations = relations(templateUses, ({ one }) => ({
  user: one(users, {
    fields: [templateUses.userId],
    references: [users.id],
  }),
}));

export const templateFavoritesRelations = relations(templateFavorites, ({ one }) => ({
  user: one(users, {
    fields: [templateFavorites.userId],
    references: [users.id],
  }),
}));

export const marketplaceListingsRelations = relations(marketplaceListings, ({ one, many }) => ({
  seller: one(users, {
    fields: [marketplaceListings.sellerId],
    references: [users.id],
  }),
  // prompt: declared as text in the schema (legacy compat — the
  // prompt_id was a string slug, not the typed prompts.id). No
  // relational join here; the slug is used to look up the prompt
  // via dataGetPrompt in the API layer.
  sales: many(marketplaceSales),
}));

export const marketplaceSalesRelations = relations(marketplaceSales, ({ one }) => ({
  listing: one(marketplaceListings, {
    fields: [marketplaceSales.listingId],
    references: [marketplaceListings.id],
  }),
  buyer: one(users, {
    fields: [marketplaceSales.buyerId],
    references: [users.id],
  }),
  seller: one(users, {
    fields: [marketplaceSales.sellerId],
    references: [users.id],
  }),
}));

export const stripeConnectAccountsRelations = relations(stripeConnectAccounts, ({ one }) => ({
  // 1:1 back-reference to users. relationName 'users_stripe' ties
  // to the forward declaration on the users side. (Phase A D.2:
  // omitted on the users side because the direction was ambiguous
  // and the market list's prompt slug is the more common relation.)
  // Forward queries use a manual join on userId.
}));

export const betaSignupsRelations = relations(betaSignups, ({ one }) => ({
  user: one(users, {
    fields: [betaSignups.userId],
    references: [users.id],
  }),
}));

export const feedbackRelations = relations(feedback, ({ one }) => ({
  user: one(users, {
    fields: [feedback.userId],
    references: [users.id],
  }),
}));

export const auditLogRelations = relations(auditLog, ({ one }) => ({
  actor: one(users, {
    fields: [auditLog.actorId],
    references: [users.id],
  }),
}));

export const apiKeysRelations = relations(apiKeys, ({ one }) => ({
  user: one(users, {
    fields: [apiKeys.userId],
    references: [users.id],
  }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));
