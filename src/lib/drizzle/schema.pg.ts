/**
 * Drizzle schema for the Postgres backend — Phase A.
 *
 * PARALLEL MIRROR of schema.sqlite.ts. The PG dialect uses the same
 * shape as SQLite (bigint user_id, integer IDs) so:
 *   - drizzle-kit can generate migrations without an interactive
 *     "schemas conflict" prompt (the previous v2 file used a Supabase
 *     `auth.users` projection that broke generation in non-TTY).
 *   - The repos written in sub-task #1e can target `getDb()` directly
 *     without branching on the active dialect.
 *
 * PG-as-primary with Supabase Auth (uuid user_id) is explicitly out of
 * scope for Phase A. When someone picks that up, this file will need a
 * second bigint→uuid migration + a stub `users` table for FK targets.
 *
 * The actual v2 aspirational shape is preserved in the git history of
 * this file (commit before Phase A) for reference.
 */
import {
  pgTable, bigserial, text, integer, timestamp,
  bigint, index, boolean, check, primaryKey, unique,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// ───────────────────────────────────────────────────────────────────────
// 1. USERS
// ───────────────────────────────────────────────────────────────────────
export const users = pgTable('users', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  email: text().notNull().unique(),
  name: text(),
  passwordHash: text('password_hash').notNull(),
  role: text({ enum: ['user', 'admin'] }).notNull().default('user'),
  tokensUsed: integer('tokens_used').notNull().default(0),
  tokensQuota: integer('tokens_quota').notNull().default(50_000),
  tokensResetAt: timestamp('tokens_reset_at', { withTimezone: true, mode: 'string' }),
  dailyTokensUsed: integer('daily_tokens_used').notNull().default(0),
  dailyTokensResetAt: timestamp('daily_tokens_reset_at', { withTimezone: true, mode: 'string' }),
  onboardedAt: timestamp('onboarded_at', { withTimezone: true, mode: 'string' }),
  lastDigestAt: timestamp('last_digest_at', { withTimezone: true, mode: 'string' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

// ───────────────────────────────────────────────────────────────────────
// 2. PROMPTS
// ───────────────────────────────────────────────────────────────────────
export const prompts = pgTable('prompts', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  folderId: bigint('folder_id', { mode: 'number' }).references(() => folders.id, { onDelete: 'set null' }),
  deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'string' }),
  slug: text().notNull().unique(),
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
  isPublic: boolean('is_public').notNull().default(false),
  viewCount: integer('view_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  index('idx_prompts_user').using('btree', table.userId, table.createdAt.desc()),
  index('idx_prompts_public').using('btree', table.isPublic, table.createdAt.desc()).where(sql`is_public = true`),
]);

// ───────────────────────────────────────────────────────────────────────
// 3. VIETQR PAYMENTS
// ───────────────────────────────────────────────────────────────────────
export const vietqrPayments = pgTable('vietqr_payments', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  plan: text().notNull(),
  amountVnd: integer('amount_vnd').notNull(),
  addInfo: text('add_info').notNull(),
  orderCode: text('order_code').notNull().unique(),
  status: text({ enum: ['pending', 'confirmed', 'expired', 'failed', 'cancelled'] }).notNull().default('pending'),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
  confirmedBy: bigint('confirmed_by', { mode: 'number' }).references(() => users.id),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true, mode: 'string' }),
  cassoReference: text('casso_reference'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  index('idx_vietqr_status').using('btree', table.status, table.createdAt.desc()),
]);

// ───────────────────────────────────────────────────────────────────────
// 4. SUBSCRIPTIONS
// ───────────────────────────────────────────────────────────────────────
export const subscriptions = pgTable('subscriptions', {
  userId: bigint('user_id', { mode: 'number' }).primaryKey().notNull().references(() => users.id, { onDelete: 'cascade' }),
  plan: text({ enum: ['free', 'pro', 'team'] }).notNull().default('free'),
  status: text({ enum: ['active', 'canceled', 'past_due', 'incomplete'] }).notNull().default('active'),
  currentPeriodEnd: bigint('current_period_end', { mode: 'number' }),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  paymentFailedCount: integer('payment_failed_count').notNull().default(0),
  lastPaymentFailedAt: timestamp('last_payment_failed_at', { withTimezone: true, mode: 'string' }),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

// ───────────────────────────────────────────────────────────────────────
// 5. ENHANCE EVENTS
// ───────────────────────────────────────────────────────────────────────
export const enhanceEvents = pgTable('enhance_events', {
  id: text().primaryKey().notNull(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  // prompt_id stays text in PG to match the SQLite oddity (see
  // schema.sqlite.ts:enhanceEvents). Do not change without auditing
  // every call site.
  promptId: text('prompt_id').references(() => prompts.id, { onDelete: 'set null' }),
  tokensIn: integer('tokens_in').notNull().default(0),
  tokensOut: integer('tokens_out').notNull().default(0),
  model: text(),
  framework: text(),
  language: text(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
}, (table) => [
  index('idx_enhance_events_user_created').using('btree', table.userId, table.createdAt.desc()),
]);

// ───────────────────────────────────────────────────────────────────────
// 6. PROCESSED EVENTS
// ───────────────────────────────────────────────────────────────────────
export const processedEvents = pgTable('processed_events', {
  eventId: text('event_id').primaryKey().notNull(),
  type: text().notNull(),
  gateway: text().default('stripe'),
  processedAt: timestamp('processed_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
}, (table) => [
  index('idx_processed_events_gateway').using('btree', table.gateway, table.processedAt.desc()),
]);

// ───────────────────────────────────────────────────────────────────────
// 7. DAILY CALL COUNTER
// ───────────────────────────────────────────────────────────────────────
export const dailyCallCounter = pgTable('daily_call_counter', {
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  day: text().notNull(),
  calls: integer().notNull().default(0),
}, (table) => [
  primaryKey({ columns: [table.userId, table.day] }),
]);

// ───────────────────────────────────────────────────────────────────────
// 8. INVOICES
// ───────────────────────────────────────────────────────────────────────
export const invoices = pgTable('invoices', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  invoiceNumber: text('invoice_number').notNull().unique(),
  plan: text().notNull(),
  amountVnd: integer('amount_vnd').notNull(),
  vatVnd: integer('vat_vnd').notNull(),
  currency: text().notNull().default('VND'),
  status: text({ enum: ['draft', 'issued', 'paid', 'refunded', 'void'] }).notNull().default('issued'),
  issuedAt: timestamp('issued_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  paidAt: timestamp('paid_at', { withTimezone: true, mode: 'string' }),
  refundedAt: timestamp('refunded_at', { withTimezone: true, mode: 'string' }),
  stripeInvoiceId: text('stripe_invoice_id'),
  payosOrderCode: text('payos_order_code'),
  pdfPath: text('pdf_path'),
}, (table) => [
  index('idx_invoices_user').using('btree', table.userId, table.issuedAt.desc()),
  index('idx_invoices_paid').using('btree', table.paidAt),
  index('idx_invoices_stripe').using('btree', table.stripeInvoiceId),
]);

// ───────────────────────────────────────────────────────────────────────
// 9. INVOICE COUNTERS
// ───────────────────────────────────────────────────────────────────────
export const invoiceCounters = pgTable('invoice_counters', {
  period: text().primaryKey().notNull(),
  lastSeq: integer('last_seq').notNull().default(0),
});

// ───────────────────────────────────────────────────────────────────────
// 10. TEAMS
// ───────────────────────────────────────────────────────────────────────
export const teams = pgTable('teams', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  ownerId: bigint('owner_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  plan: text().notNull().default('team'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const teamMembers = pgTable('team_members', {
  teamId: bigint('team_id', { mode: 'number' }).notNull().references(() => teams.id, { onDelete: 'cascade' }),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text({ enum: ['owner', 'admin', 'member', 'viewer'] }).notNull().default('member'),
  joinedAt: timestamp('joined_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.teamId, table.userId] }),
  check('team_members_role_check', sql`role IN ('owner','admin','member','viewer')`),
]);

export const teamInvites = pgTable('team_invites', {
  id: text().primaryKey().notNull(),
  teamId: bigint('team_id', { mode: 'number' }).notNull().references(() => teams.id, { onDelete: 'cascade' }),
  email: text().notNull(),
  role: text({ enum: ['admin', 'member', 'viewer'] }).notNull().default('member'),
  token: text().notNull().unique(),
  invitedBy: bigint('invited_by', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true, mode: 'string' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  check('team_invites_role_check', sql`role IN ('admin','member','viewer')`),
]);

// ───────────────────────────────────────────────────────────────────────
// 11. PROMPT_TEAM_SHARES
// ───────────────────────────────────────────────────────────────────────
export const promptTeamShares = pgTable('prompt_team_shares', {
  promptId: bigint('prompt_id', { mode: 'number' }).notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  teamId: bigint('team_id', { mode: 'number' }).notNull().references(() => teams.id, { onDelete: 'cascade' }),
  permission: text({ enum: ['read', 'write', 'admin'] }).notNull().default('read'),
  sharedBy: bigint('shared_by', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  sharedAt: timestamp('shared_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.teamId] }),
  check('prompt_team_shares_permission_check', sql`permission IN ('read','write','admin')`),
]);

// ───────────────────────────────────────────────────────────────────────
// 12. PROMPT_COMMENTS
// ───────────────────────────────────────────────────────────────────────
export const promptComments = pgTable('prompt_comments', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  promptId: bigint('prompt_id', { mode: 'number' }).notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  body: text().notNull(),
  parentId: bigint('parent_id', { mode: 'number' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }),
  deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'string' }),
}, (table) => [
  index('idx_prompt_comments_prompt').using('btree', table.promptId, table.createdAt),
]);

// ───────────────────────────────────────────────────────────────────────
// 13. PROMPT_REVIEWS
// ───────────────────────────────────────────────────────────────────────
export const promptReviews = pgTable('prompt_reviews', {
  promptId: bigint('prompt_id', { mode: 'number' }).notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  reviewerId: bigint('reviewer_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  rating: integer().notNull(),
  body: text(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.reviewerId] }),
  check('prompt_reviews_rating_check', sql`rating BETWEEN 1 AND 5`),
]);

// ───────────────────────────────────────────────────────────────────────
// 14. STRIPE CONNECT ACCOUNTS
// ───────────────────────────────────────────────────────────────────────
export const stripeConnectAccounts = pgTable('stripe_connect_accounts', {
  userId: bigint('user_id', { mode: 'number' }).primaryKey().notNull().references(() => users.id, { onDelete: 'cascade' }),
  stripeAccountId: text('stripe_account_id').notNull().unique(),
  chargesEnabled: boolean('charges_enabled').notNull().default(false),
  payoutsEnabled: boolean('payouts_enabled').notNull().default(false),
  detailsSubmitted: boolean('details_submitted').notNull().default(false),
  country: text(),
  defaultCurrency: text('default_currency'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

// ───────────────────────────────────────────────────────────────────────
// 15. MARKETPLACE LISTINGS
// ───────────────────────────────────────────────────────────────────────
export const marketplaceListings = pgTable('marketplace_listings', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  sellerId: bigint('seller_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  description: text().notNull(),
  promptBody: text('prompt_body').notNull(),
  category: text().notNull().default('general'),
  tags: text().notNull().default('[]'),
  priceCents: integer('price_cents').notNull().default(0),
  currency: text().notNull().default('usd'),
  status: text({ enum: ['draft', 'published', 'unlisted', 'removed'] }).notNull().default('draft'),
  previewLines: integer('preview_lines').notNull().default(5),
  viewCount: integer('view_count').notNull().default(0),
  purchaseCount: integer('purchase_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true, mode: 'string' }),
}, (table) => [
  index('idx_marketplace_listings_status_published').using('btree', table.status, table.publishedAt.desc()),
  index('idx_marketplace_listings_category').using('btree', table.category, table.status),
  check('marketplace_listings_status_check', sql`status IN ('draft','published','unlisted','removed')`),
]);

// ───────────────────────────────────────────────────────────────────────
// 16. MARKETPLACE SALES
// ───────────────────────────────────────────────────────────────────────
export const marketplaceSales = pgTable('marketplace_sales', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  listingId: bigint('listing_id', { mode: 'number' }).notNull().references(() => marketplaceListings.id),
  buyerId: bigint('buyer_id', { mode: 'number' }).notNull().references(() => users.id),
  sellerId: bigint('seller_id', { mode: 'number' }).notNull().references(() => users.id),
  stripePaymentIntentId: text('stripe_payment_intent_id').unique(),
  paymentMethod: text('payment_method', { enum: ['stripe', 'vnpay', 'momo', 'sepay'] }).notNull().default('stripe'),
  vnpayTxnRef: text('vnpay_txn_ref').unique(),
  momoOrderId: text('momo_order_id').unique(),
  momoTransId: text('momo_trans_id'),
  sepayOrderId: text('sepay_order_id').unique(),
  sepayReference: text('sepay_reference'),
  disputedAt: timestamp('disputed_at', { withTimezone: true, mode: 'string' }),
  refundId: text('refund_id'),
  refundedAt: timestamp('refunded_at', { withTimezone: true, mode: 'string' }),
  refundReason: text('refund_reason'),
  amountCents: integer('amount_cents').notNull(),
  platformFeeCents: integer('platform_fee_cents').notNull(),
  currency: text().notNull(),
  status: text({ enum: ['pending', 'succeeded', 'refunded', 'failed'] }).notNull().default('pending'),
  licenseGrantedAt: timestamp('license_granted_at', { withTimezone: true, mode: 'string' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  index('idx_marketplace_sales_buyer').using('btree', table.buyerId, table.createdAt.desc()),
  index('idx_marketplace_sales_seller').using('btree', table.sellerId, table.createdAt.desc()),
  index('idx_marketplace_sales_vnpay_ref').using('btree', table.vnpayTxnRef),
  check('marketplace_sales_payment_method_check', sql`payment_method IN ('stripe','vnpay','momo','sepay')`),
  check('marketplace_sales_status_check', sql`status IN ('pending','succeeded','refunded','failed')`),
]);

// ───────────────────────────────────────────────────────────────────────
// 17. TEMPLATE USES + FAVORITES
// ───────────────────────────────────────────────────────────────────────
export const templateUses = pgTable('template_uses', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: bigint('user_id', { mode: 'number' }).references(() => users.id),
  templateId: text('template_id').notNull(),
  action: text({ enum: ['view', 'use', 'copy'] }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  index('idx_template_uses_template_id').using('btree', table.templateId, table.createdAt.desc()),
  check('template_uses_action_check', sql`action IN ('view','use','copy')`),
]);

export const templateFavorites = pgTable('template_favorites', {
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  templateId: text('template_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.templateId] }),
]);

// ───────────────────────────────────────────────────────────────────────
// 18. SESSIONS
// ───────────────────────────────────────────────────────────────────────
export const sessions = pgTable('sessions', {
  id: text().primaryKey().notNull(),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'string' }),
  ip: text(),
  userAgent: text('user_agent'),
  deviceLabel: text('device_label'),
  rotationGen: integer('rotation_gen').notNull().default(1),
}, (table) => [
  index('idx_sessions_user_active').using('btree', table.userId).where(sql`revoked_at IS NULL`),
  index('idx_sessions_expires').using('btree', table.expiresAt).where(sql`revoked_at IS NULL`),
]);

// ───────────────────────────────────────────────────────────────────────
// 19. BETA_SIGNUPS + FEEDBACK
// ───────────────────────────────────────────────────────────────────────
export const betaSignups = pgTable('beta_signups', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  email: text().notNull(),
  name: text(),
  useCase: text('use_case'),
  source: text(),
  userId: bigint('user_id', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});

export const feedback = pgTable('feedback', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: bigint('user_id', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
  category: text().notNull().default('general'),
  message: text().notNull(),
  page: text(),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});

// ───────────────────────────────────────────────────────────────────────
// 20. AUDIT LOG
// ───────────────────────────────────────────────────────────────────────
export const auditLog = pgTable('audit_log', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  actorId: bigint('actor_id', { mode: 'number' }),
  actorEmail: text('actor_email'),
  action: text().notNull(),
  targetType: text('target_type', { enum: ['prompt', 'user', 'system', 'template', 'invoice', 'order'] }).notNull(),
  targetId: text('target_id'),
  metadata: text(),
  ip: text(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  index('idx_audit_target').using('btree', table.targetType, table.targetId),
  index('idx_audit_actor').using('btree', table.actorId, table.createdAt.desc()),
]);

// ───────────────────────────────────────────────────────────────────────
// 21. API KEYS
// ───────────────────────────────────────────────────────────────────────
export const apiKeys = pgTable('api_keys', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  keyHash: text('key_hash').notNull(),
  prefix: text().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  lastUsedAt: bigint('last_used_at', { mode: 'number' }),
  revoked: boolean().notNull().default(false),
}, (table) => [
  index('idx_apikeys_user').using('btree', table.userId, table.createdAt.desc()),
]);

// ───────────────────────────────────────────────────────────────────────
// 22. TAXONOMY
// ───────────────────────────────────────────────────────────────────────
export const tags = pgTable('tags', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  slug: text().notNull(),
  name: text().notNull(),
  color: text().default('gray'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  unique('tags_user_id_slug_key').on(table.userId, table.slug),
]);

export const folders = pgTable('folders', {
  id: bigserial({ mode: 'bigint' }).primaryKey().notNull(),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  slug: text().notNull(),
  color: text().default('gray'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  unique('folders_user_id_slug_key').on(table.userId, table.slug),
]);

export const promptTags = pgTable('prompt_tags', {
  promptId: bigint('prompt_id', { mode: 'number' }).notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  tagId: bigint('tag_id', { mode: 'number' }).notNull().references(() => tags.id, { onDelete: 'cascade' }),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.tagId] }),
]);

export const promptLikes = pgTable('prompt_likes', {
  promptId: bigint('prompt_id', { mode: 'number' }).notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.userId] }),
  index('idx_likes_user').using('btree', table.userId),
  index('idx_likes_prompt').using('btree', table.promptId),
]);
