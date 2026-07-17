/**
 * Drizzle schema for Postgres — v2 (Supabase Auth + new data tables).
 *
 * Spec §4.2 / §5.1: this is the production-bound schema for the
 * libSQL → PG migration. Differences from the original pulled schema:
 *   - No `users` table. User identity lives in Supabase's auth.users
 *     (managed by Supabase Auth). All FKs reference authUsers.id.
 *   - All user_id columns are UUID, not BIGINT. Same for confirmed_by,
 *     invited_by, owner_id, seller_id, buyer_id, shared_by,
 *     reviewer_id, parent_id (template_uses.user_id is nullable).
 *
 * This file was hand-written from scripts/schema-postgres-v2-auth.sql.
 * The drizzle-kit pull workflow is currently broken for hybrid
 * schemas (Supabase Auth + app tables), so this file is the
 * canonical source. Pull is disabled for PG until we figure out
 * the auth schema's introspect quirks.
 */
import {
  pgTable, pgSchema, unique, bigserial, text, integer, timestamp,
  foreignKey, bigint, index, boolean, check, primaryKey, uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// Supabase-managed auth schema. We declare a minimal projection of
// auth.users so the rest of the schema can FK to it. The actual
// table is owned by Supabase; we never write to it from app code.
const auth = pgSchema('auth');
export const authUsers = auth.table('users', {
  id: uuid('id').primaryKey().notNull(),
  email: text(),
});

/* ----------------------- 1. SUBSCRIPTIONS ----------------------- */
export const subscriptions = pgTable('subscriptions', {
  userId: uuid('user_id').primaryKey().notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  plan: text().default('free').notNull(),
  status: text().default('active').notNull(),
  currentPeriodEnd: bigint('current_period_end', { mode: 'number' }),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  paymentFailedCount: integer('payment_failed_count').default(0).notNull(),
  lastPaymentFailedAt: timestamp('last_payment_failed_at', { withTimezone: true, mode: 'string' }),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

/* ----------------------- 2. FOLDERS ----------------------- */
export const folders = pgTable('folders', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: uuid('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  slug: text().notNull(),
  color: text().default('gray'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  unique('folders_user_id_slug_key').on(table.userId, table.slug),
]);

/* ----------------------- 3. PROMPTS ----------------------- */
export const prompts = pgTable('prompts', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: uuid('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  folderId: bigint('folder_id', { mode: 'number' }).references(() => folders.id, { onDelete: 'set null' }),
  duplicatedFrom: bigint('duplicated_from', { mode: 'number' }),
  slug: text().notNull(),
  original: text().notNull(),
  enhanced: text().notNull(),
  changes: text().notNull(),
  quality: text().notNull(),
  model: text().notNull(),
  framework: text().notNull(),
  language: text().notNull(),
  persona: text(),
  granularity: text(),
  outputFormat: text('output_format'),
  isPublic: boolean('is_public').default(false).notNull(),
  viewCount: integer('view_count').default(0).notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'string' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  index('idx_prompts_public').using('btree', table.isPublic, table.createdAt.desc()).where(sql`(is_public = true)`),
  index('idx_prompts_user').using('btree', table.userId, table.createdAt.desc()),
  unique('prompts_slug_key').on(table.slug),
]);

/* ----------------------- 4. TAGS ----------------------- */
export const tags = pgTable('tags', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: uuid('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  slug: text().notNull(),
  name: text().notNull(),
  color: text().default('gray'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  unique('tags_user_id_slug_key').on(table.userId, table.slug),
]);

/* ----------------------- 5. PROMPT_TAGS ----------------------- */
export const promptTags = pgTable('prompt_tags', {
  promptId: bigint('prompt_id', { mode: 'number' }).notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  tagId: bigint('tag_id', { mode: 'number' }).notNull().references(() => tags.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.tagId], name: 'prompt_tags_pkey' }),
]);

/* ----------------------- 6. PROMPT_LIKES ----------------------- */
export const promptLikes = pgTable('prompt_likes', {
  promptId: bigint('prompt_id', { mode: 'number' }).notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.userId], name: 'prompt_likes_pkey' }),
  index('idx_likes_user').using('btree', table.userId),
  index('idx_likes_prompt').using('btree', table.promptId),
]);

/* ----------------------- 7. VIETQR PAYMENTS ----------------------- */
export const vietqrPayments = pgTable('vietqr_payments', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: uuid('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  plan: text().notNull(),
  amountVnd: integer('amount_vnd').notNull(),
  addInfo: text('add_info').notNull(),
  orderCode: text('order_code').notNull(),
  status: text().default('pending').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
  confirmedBy: uuid('confirmed_by').references(() => authUsers.id),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true, mode: 'string' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  index('idx_vietqr_status').using('btree', table.status, table.createdAt.desc()),
  unique('vietqr_payments_order_code_key').on(table.orderCode),
]);

/* ----------------------- 8. TEAMS ----------------------- */
export const teams = pgTable('teams', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  name: text().notNull(),
  slug: text().notNull(),
  ownerId: uuid('owner_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  plan: text().default('team').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  unique('teams_slug_key').on(table.slug),
]);

/* ----------------------- 9. TEAM_MEMBERS ----------------------- */
export const teamMembers = pgTable('team_members', {
  teamId: bigint('team_id', { mode: 'number' }).notNull().references(() => teams.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  role: text().default('member').notNull(),
  joinedAt: timestamp('joined_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.teamId, table.userId], name: 'team_members_pkey' }),
  check('team_members_role_check', sql`role IN ('owner','admin','member','viewer')`),
]);

/* ----------------------- 10. TEAM_INVITES ----------------------- */
export const teamInvites = pgTable('team_invites', {
  id: text().primaryKey().notNull(),
  teamId: bigint('team_id', { mode: 'number' }).notNull().references(() => teams.id, { onDelete: 'cascade' }),
  email: text().notNull(),
  role: text().default('member').notNull(),
  token: text().notNull(),
  invitedBy: uuid('invited_by').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true, mode: 'string' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  unique('team_invites_token_key').on(table.token),
  check('team_invites_role_check', sql`role IN ('admin','member','viewer')`),
]);

/* ----------------------- 11. PROMPT_TEAM_SHARES ----------------------- */
export const promptTeamShares = pgTable('prompt_team_shares', {
  promptId: bigint('prompt_id', { mode: 'number' }).notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  teamId: bigint('team_id', { mode: 'number' }).notNull().references(() => teams.id, { onDelete: 'cascade' }),
  permission: text().default('read').notNull(),
  sharedBy: uuid('shared_by').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  sharedAt: timestamp('shared_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.teamId], name: 'prompt_team_shares_pkey' }),
  check('prompt_team_shares_permission_check', sql`permission IN ('read','write','admin')`),
]);

/* ----------------------- 12. PROMPT_COMMENTS ----------------------- */
export const promptComments = pgTable('prompt_comments', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  promptId: bigint('prompt_id', { mode: 'number' }).notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  body: text().notNull(),
  parentId: bigint('parent_id', { mode: 'number' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }),
  deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'string' }),
}, (table) => [
  index('idx_prompt_comments_prompt').using('btree', table.promptId, table.createdAt),
]);

/* ----------------------- 13. PROMPT_REVIEWS ----------------------- */
export const promptReviews = pgTable('prompt_reviews', {
  promptId: bigint('prompt_id', { mode: 'number' }).notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  reviewerId: uuid('reviewer_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  rating: integer().notNull(),
  body: text(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.reviewerId], name: 'prompt_reviews_pkey' }),
  check('prompt_reviews_rating_check', sql`rating BETWEEN 1 AND 5`),
]);

/* ----------------------- 14. STRIPE CONNECT ----------------------- */
export const stripeConnectAccounts = pgTable('stripe_connect_accounts', {
  userId: uuid('user_id').primaryKey().notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  stripeAccountId: text('stripe_account_id').notNull(),
  chargesEnabled: boolean('charges_enabled').default(false).notNull(),
  payoutsEnabled: boolean('payouts_enabled').default(false).notNull(),
  detailsSubmitted: boolean('details_submitted').default(false).notNull(),
  country: text(),
  defaultCurrency: text('default_currency'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  unique('stripe_connect_accounts_stripe_account_id_key').on(table.stripeAccountId),
]);

/* ----------------------- 15. MARKETPLACE LISTINGS ----------------------- */
export const marketplaceListings = pgTable('marketplace_listings', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  sellerId: uuid('seller_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  description: text().notNull(),
  promptBody: text('prompt_body').notNull(),
  category: text().default('general').notNull(),
  tags: text().default('[]').notNull(),
  priceCents: integer('price_cents').default(0).notNull(),
  currency: text().default('usd').notNull(),
  status: text().default('draft').notNull(),
  previewLines: integer('preview_lines').default(5).notNull(),
  viewCount: integer('view_count').default(0).notNull(),
  purchaseCount: integer('purchase_count').default(0).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true, mode: 'string' }),
}, (table) => [
  index('idx_marketplace_listings_status_published').using('btree', table.status, table.publishedAt.desc()),
  index('idx_marketplace_listings_category').using('btree', table.category, table.status),
  check('marketplace_listings_status_check', sql`status IN ('draft','published','unlisted','removed')`),
]);

/* ----------------------- 16. MARKETPLACE SALES ----------------------- */
export const marketplaceSales = pgTable('marketplace_sales', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  listingId: bigint('listing_id', { mode: 'number' }).notNull().references(() => marketplaceListings.id),
  buyerId: uuid('buyer_id').notNull().references(() => authUsers.id),
  sellerId: uuid('seller_id').notNull().references(() => authUsers.id),
  stripePaymentIntentId: text('stripe_payment_intent_id'),
  paymentMethod: text('payment_method').default('stripe').notNull(),
  vnpayTxnRef: text('vnpay_txn_ref'),
  momoOrderId: text('momo_order_id'),
  momoTransId: text('momo_trans_id'),
  sepayOrderId: text('sepay_order_id'),
  sepayReference: text('sepay_reference'),
  disputedAt: timestamp('disputed_at', { withTimezone: true, mode: 'string' }),
  refundId: text('refund_id'),
  refundedAt: timestamp('refunded_at', { withTimezone: true, mode: 'string' }),
  refundReason: text('refund_reason'),
  amountCents: integer('amount_cents').notNull(),
  platformFeeCents: integer('platform_fee_cents').notNull(),
  currency: text().notNull(),
  status: text().default('pending').notNull(),
  licenseGrantedAt: timestamp('license_granted_at', { withTimezone: true, mode: 'string' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  index('idx_marketplace_sales_buyer').using('btree', table.buyerId, table.createdAt.desc()),
  index('idx_marketplace_sales_seller').using('btree', table.sellerId, table.createdAt.desc()),
  index('idx_marketplace_sales_vnpay_ref').using('btree', table.vnpayTxnRef),
  unique('marketplace_sales_stripe_payment_intent_id_key').on(table.stripePaymentIntentId),
  unique('marketplace_sales_vnpay_txn_ref_key').on(table.vnpayTxnRef),
  unique('marketplace_sales_momo_order_id_key').on(table.momoOrderId),
  unique('marketplace_sales_sepay_order_id_key').on(table.sepayOrderId),
  check('marketplace_sales_payment_method_check', sql`payment_method IN ('stripe','vnpay','momo','sepay','mock')`),
  check('marketplace_sales_status_check', sql`status IN ('pending','succeeded','refunded','failed')`),
]);

/* ----------------------- 17. TEMPLATE_USES ----------------------- */
export const templateUses = pgTable('template_uses', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: uuid('user_id').references(() => authUsers.id),
  templateId: text('template_id').notNull(),
  action: text().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  index('idx_template_uses_template_id').using('btree', table.templateId, table.createdAt.desc()),
  check('template_uses_action_check', sql`action IN ('view','use','copy')`),
]);

/* ----------------------- 18. TEMPLATE_FAVORITES ----------------------- */
export const templateFavorites = pgTable('template_favorites', {
  userId: uuid('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  templateId: text('template_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.templateId], name: 'template_favorites_pkey' }),
]);

/* ----------------------- 20. SESSIONS (auth hardening) ----------------------- */
// Per docs/superpowers/specs/2026-07-17-auth-session-hardening-design.md
// §4. Cookie carries sha256(id) so a DB row leak doesn't leak the
// cookie value. Partial indexes keep the hot path (active sessions)
// small and fast.
export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().notNull(),
  // FK to users(id) — added by the migration DDL. We don't reference
  // the users table here because schema.pg.ts is the v2 port (no
  // `users` table) and adding a stub would conflict with the actual
  // deployed schema. The DDL generated from this file (and any
  // hand-written migration) must include
  //   `REFERENCES users(id) ON DELETE CASCADE`.
  userId: bigint('user_id', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'string' }),
  ip: text('ip'),
  userAgent: text('user_agent'),
  deviceLabel: text('device_label'),
  rotationGen: integer('rotation_gen').default(1).notNull(),
}, (table) => [
  // Lookup active sessions for a user.
  index('idx_sessions_user_active').using('btree', table.userId)
    .where(sql`revoked_at IS NULL`),
  // Cleanup job: scan expired sessions.
  index('idx_sessions_expires').using('btree', table.expiresAt)
    .where(sql`revoked_at IS NULL`),
]);
