/**
 * Drizzle schema for the SQLite (libSQL / Turso) backend — Phase A.
 *
 * This file mirrors the legacy DDL spread across:
 *   - src/lib/db.ts          ensureSchema() + ensureVnpaySchema()
 *   - src/lib/subscriptions.ts ensureBillingSchema() (ALTERs + extra tables)
 *   - src/lib/audit.ts       ensureAuditTable()
 *   - src/lib/api-keys.ts    ensureApiKeysTable()
 *   - src/lib/taxonomy.ts    ensureTaxonomyTables() (idempotent ALTERs too)
 *
 * The DDL is the source of truth; this Drizzle file is a *typed mirror*
 * of it so repos can use Drizzle's query builder for type-safe reads /
 * writes. New tables / columns MUST be added here first, then mirrored
 * into db.ts ensureSchema() for the bootstrap path. The reverse is NOT
 * allowed — keeping Drizzle as the single source of truth is the whole
 * point of Phase A sub-task #1.
 *
 * The runtime bootstrap continues to live in `src/lib/db.ts` until the
 * Drizzle-first port (1e) is complete; this commit only establishes the
 * type-level mirror. Migrations are regenerated in 1c.
 *
 * user_id / FK columns stay as `integer` (mode: 'number') to match the
 * existing `userId: number` callers — see plan §1a decision.
 */
import { sqliteTable, text, integer, index, unique, primaryKey, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// ───────────────────────────────────────────────────────────────────────
// 1. USERS (extends db.ts users + subscriptions.ts ALTERs)
// ───────────────────────────────────────────────────────────────────────
export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull().unique(),
  name: text('name'),
  passwordHash: text('password_hash').notNull(),
  // From ensureSchema (db.ts)
  dailyTokensUsed: integer('daily_tokens_used').notNull().default(0),
  dailyTokensResetAt: text('daily_tokens_reset_at'),
  // From ensureBillingSchema (subscriptions.ts)
  role: text('role', { enum: ['user', 'admin'] }).notNull().default('user'),
  tokensUsed: integer('tokens_used').notNull().default(0),
  tokensQuota: integer('tokens_quota').notNull().default(50_000),
  tokensResetAt: text('tokens_reset_at'),
  onboardedAt: text('onboarded_at'),
  lastDigestAt: text('last_digest_at'),
  // M2 (GTM plan): bounce / complaint suppression. Set by the
  // Resend webhook at /api/webhooks/resend when an email hard-bounces
  // or a user marks the message as spam. Read at the top of sendEmail()
  // to skip transactional mail for bounced addresses.
  bouncedAt: text('bounced_at'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  updatedAt: text('updated_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
});

// ───────────────────────────────────────────────────────────────────────
// 2. PROMPTS
// ───────────────────────────────────────────────────────────────────────
export const prompts = sqliteTable('prompts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  // Added by taxonomy.ts ensureTaxonomyTables() (idempotent ALTER)
  folderId: integer('folder_id').references(() => folders.id, { onDelete: 'set null' }),
  deletedAt: text('deleted_at'),
  // From ensureSchema (db.ts)
  slug: text('slug').notNull().unique(),
  original: text('original').notNull(),
  enhanced: text('enhanced').notNull(),
  changes: text('changes').notNull(),
  quality: text('quality').notNull(),
  model: text('model').notNull(),
  framework: text('framework').notNull(),
  language: text('language').notNull(),
  persona: text('persona'),
  granularity: text('granularity'),
  outputFormat: text('output_format'),
  isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(false),
  viewCount: integer('view_count').notNull().default(0),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  index('idx_prompts_user').on(table.userId, sql`created_at DESC`),
  index('idx_prompts_public').on(table.isPublic, sql`created_at DESC`),
  // duplicatedFrom is referenced by some community code but not in
  // the legacy SQLite schema. Documented as a missing column; we
  // intentionally don't add it here until the v2 Drizzle port surfaces
  // the gap. See plan §1a "out of scope for now".
]);

// ───────────────────────────────────────────────────────────────────────
// 3. VIETQR PAYMENTS
// ───────────────────────────────────────────────────────────────────────
export const vietqrPayments = sqliteTable('vietqr_payments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  plan: text('plan').notNull(),
  amountVnd: integer('amount_vnd').notNull(),
  addInfo: text('add_info').notNull(),
  orderCode: text('order_code').notNull().unique(),
  status: text('status', { enum: ['pending', 'confirmed', 'expired', 'failed', 'cancelled'] }).notNull().default('pending'),
  expiresAt: text('expires_at').notNull(),
  confirmedBy: integer('confirmed_by').references(() => users.id),
  confirmedAt: text('confirmed_at'),
  // Added by ensureBillingSchema (subscriptions.ts)
  cassoReference: text('casso_reference'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  index('idx_vietqr_status').on(table.status, sql`created_at DESC`),
]);

// ───────────────────────────────────────────────────────────────────────
// 4. SUBSCRIPTIONS (ensureBillingSchema)
// ───────────────────────────────────────────────────────────────────────
export const subscriptions = sqliteTable('subscriptions', {
  userId: integer('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  plan: text('plan', { enum: ['free', 'pro', 'team'] }).notNull().default('free'),
  status: text('status', { enum: ['active', 'canceled', 'past_due', 'incomplete'] }).notNull().default('active'),
  currentPeriodEnd: integer('current_period_end'),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  // Phase 5 — dunning (added in ensureBillingSchema ALTERs)
  paymentFailedCount: integer('payment_failed_count').notNull().default(0),
  lastPaymentFailedAt: text('last_payment_failed_at'),
  updatedAt: text('updated_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
});

// ───────────────────────────────────────────────────────────────────────
// 5. ENHANCE EVENTS (usage ledger)
// ───────────────────────────────────────────────────────────────────────
export const enhanceEvents = sqliteTable('enhance_events', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  // Stored as text because the legacy schema stored prompt_id as TEXT
  // (not INTEGER) — see subscriptions.ts:118. This is a known oddity;
  // do not change without auditing every call site.
  promptId: text('prompt_id').references(() => prompts.id, { onDelete: 'set null' }),
  tokensIn: integer('tokens_in').notNull().default(0),
  tokensOut: integer('tokens_out').notNull().default(0),
  model: text('model'),
  framework: text('framework'),
  language: text('language'),
  createdAt: text('created_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  index('idx_enhance_events_user_created').on(table.userId, sql`created_at DESC`),
]);

// ───────────────────────────────────────────────────────────────────────
// 6. PROCESSED EVENTS (webhook dedup + fail-rate source)
// ───────────────────────────────────────────────────────────────────────
export const processedEvents = sqliteTable('processed_events', {
  eventId: text('event_id').primaryKey(),
  type: text('type').notNull(),
  // Added by ensureBillingSchema ALTER — 'stripe' is the legacy default
  // retained for backward-compat; new rows use the gateway's actual name.
  gateway: text('gateway').default('stripe'),
  processedAt: text('processed_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  index('idx_processed_events_gateway').on(table.gateway, sql`processed_at DESC`),
]);

// ───────────────────────────────────────────────────────────────────────
// 7. DAILY CALL COUNTER (per-plan daily limit enforcement)
// ───────────────────────────────────────────────────────────────────────
export const dailyCallCounter = sqliteTable('daily_call_counter', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  // 'YYYY-MM-DD' UTC. The count resets implicitly when the day rolls over.
  day: text('day').notNull(),
  calls: integer('calls').notNull().default(0),
}, (table) => [
  primaryKey({ columns: [table.userId, table.day] }),
]);

// ───────────────────────────────────────────────────────────────────────
// 8. INVOICES
// ───────────────────────────────────────────────────────────────────────
export const invoices = sqliteTable('invoices', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  invoiceNumber: text('invoice_number').notNull().unique(),
  plan: text('plan').notNull(),
  amountVnd: integer('amount_vnd').notNull(),
  vatVnd: integer('vat_vnd').notNull(),
  currency: text('currency').notNull().default('VND'),
  status: text('status', { enum: ['draft', 'issued', 'paid', 'refunded', 'void'] }).notNull().default('issued'),
  issuedAt: text('issued_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  paidAt: text('paid_at'),
  refundedAt: text('refunded_at'),
  stripeInvoiceId: text('stripe_invoice_id'),
  payosOrderCode: text('payos_order_code'),
  pdfPath: text('pdf_path'),
}, (table) => [
  index('idx_invoices_user').on(table.userId, sql`issued_at DESC`),
  index('idx_invoices_paid').on(table.paidAt),
  index('idx_invoices_stripe').on(table.stripeInvoiceId),
]);

// ───────────────────────────────────────────────────────────────────────
// 9. INVOICE COUNTERS (monotonic per-month numbering)
// ───────────────────────────────────────────────────────────────────────
export const invoiceCounters = sqliteTable('invoice_counters', {
  // 'YYYY-MM' UTC period
  period: text('period').primaryKey(),
  lastSeq: integer('last_seq').notNull().default(0),
});

// ───────────────────────────────────────────────────────────────────────
// 10. TEAMS
// ───────────────────────────────────────────────────────────────────────
export const teams = sqliteTable('teams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  ownerId: integer('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  plan: text('plan').notNull().default('team'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  updatedAt: text('updated_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
});

export const teamMembers = sqliteTable('team_members', {
  teamId: integer('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['owner', 'admin', 'member', 'viewer'] }).notNull().default('member'),
  joinedAt: text('joined_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  primaryKey({ columns: [table.teamId, table.userId] }),
  check('team_members_role_check', sql`role IN ('owner','admin','member','viewer')`),
]);

export const teamInvites = sqliteTable('team_invites', {
  id: text('id').primaryKey(),
  teamId: integer('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  role: text('role', { enum: ['admin', 'member', 'viewer'] }).notNull().default('member'),
  token: text('token').notNull().unique(),
  invitedBy: integer('invited_by').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: text('expires_at').notNull(),
  acceptedAt: text('accepted_at'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  check('team_invites_role_check', sql`role IN ('admin','member','viewer')`),
]);

// ───────────────────────────────────────────────────────────────────────
// 11. PROMPT_TEAM_SHARES
// ───────────────────────────────────────────────────────────────────────
export const promptTeamShares = sqliteTable('prompt_team_shares', {
  promptId: integer('prompt_id').notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  teamId: integer('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  permission: text('permission', { enum: ['read', 'write', 'admin'] }).notNull().default('read'),
  sharedBy: integer('shared_by').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sharedAt: text('shared_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.teamId] }),
  check('prompt_team_shares_permission_check', sql`permission IN ('read','write','admin')`),
]);

// ───────────────────────────────────────────────────────────────────────
// 12. PROMPT_COMMENTS
// ───────────────────────────────────────────────────────────────────────
export const promptComments = sqliteTable('prompt_comments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  promptId: integer('prompt_id').notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  parentId: integer('parent_id'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  // Added by ensureVnpaySchema ALTERs
  updatedAt: text('updated_at'),
  deletedAt: text('deleted_at'),
}, (table) => [
  index('idx_prompt_comments_prompt').on(table.promptId, table.createdAt),
]);

// ───────────────────────────────────────────────────────────────────────
// 13. PROMPT_REVIEWS
// ───────────────────────────────────────────────────────────────────────
export const promptReviews = sqliteTable('prompt_reviews', {
  promptId: integer('prompt_id').notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  reviewerId: integer('reviewer_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  body: text('body'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.reviewerId] }),
  check('prompt_reviews_rating_check', sql`rating BETWEEN 1 AND 5`),
]);

// ───────────────────────────────────────────────────────────────────────
// 14. STRIPE CONNECT ACCOUNTS (marketplace seller onboarding)
// ───────────────────────────────────────────────────────────────────────
export const stripeConnectAccounts = sqliteTable('stripe_connect_accounts', {
  userId: integer('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  stripeAccountId: text('stripe_account_id').notNull().unique(),
  chargesEnabled: integer('charges_enabled', { mode: 'boolean' }).notNull().default(false),
  payoutsEnabled: integer('payouts_enabled', { mode: 'boolean' }).notNull().default(false),
  detailsSubmitted: integer('details_submitted', { mode: 'boolean' }).notNull().default(false),
  country: text('country'),
  defaultCurrency: text('default_currency'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  updatedAt: text('updated_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
});

// ───────────────────────────────────────────────────────────────────────
// 15. MARKETPLACE LISTINGS
// ───────────────────────────────────────────────────────────────────────
export const marketplaceListings = sqliteTable('marketplace_listings', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sellerId: integer('seller_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description').notNull(),
  promptBody: text('prompt_body').notNull(),
  category: text('category').notNull().default('general'),
  tags: text('tags').notNull().default('[]'),
  priceCents: integer('price_cents').notNull().default(0),
  currency: text('currency').notNull().default('usd'),
  status: text('status', { enum: ['draft', 'published', 'unlisted', 'removed'] }).notNull().default('draft'),
  previewLines: integer('preview_lines').notNull().default(5),
  viewCount: integer('view_count').notNull().default(0),
  purchaseCount: integer('purchase_count').notNull().default(0),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  updatedAt: text('updated_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  publishedAt: text('published_at'),
}, (table) => [
  index('idx_marketplace_listings_status_published').on(table.status, sql`published_at DESC`),
  index('idx_marketplace_listings_category').on(table.category, table.status),
  check('marketplace_listings_status_check', sql`status IN ('draft','published','unlisted','removed')`),
]);

// ───────────────────────────────────────────────────────────────────────
// 16. MARKETPLACE SALES
// ───────────────────────────────────────────────────────────────────────
export const marketplaceSales = sqliteTable('marketplace_sales', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  listingId: integer('listing_id').notNull().references(() => marketplaceListings.id),
  buyerId: integer('buyer_id').notNull().references(() => users.id),
  sellerId: integer('seller_id').notNull().references(() => users.id),
  // Stripe was removed in Phase Polish but the column stays for legacy
  // rows; new rows never set it. The Drizzle-first port (1e) will drop
  // the column when the marketplace code is rewritten.
  stripePaymentIntentId: text('stripe_payment_intent_id').unique(),
  paymentMethod: text('payment_method', { enum: ['stripe', 'vnpay', 'momo', 'sepay'] }).notNull().default('stripe'),
  vnpayTxnRef: text('vnpay_txn_ref').unique(),
  momoOrderId: text('momo_order_id').unique(),
  momoTransId: text('momo_trans_id'),
  sepayOrderId: text('sepay_order_id').unique(),
  sepayReference: text('sepay_reference'),
  // Phase 5 — disputes + refunds
  disputedAt: text('disputed_at'),
  refundId: text('refund_id'),
  refundedAt: text('refunded_at'),
  refundReason: text('refund_reason'),
  amountCents: integer('amount_cents').notNull(),
  platformFeeCents: integer('platform_fee_cents').notNull(),
  currency: text('currency').notNull(),
  status: text('status', { enum: ['pending', 'succeeded', 'refunded', 'failed'] }).notNull().default('pending'),
  licenseGrantedAt: text('license_granted_at'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  index('idx_marketplace_sales_buyer').on(table.buyerId, sql`created_at DESC`),
  index('idx_marketplace_sales_seller').on(table.sellerId, sql`created_at DESC`),
  index('idx_marketplace_sales_vnpay_ref').on(table.vnpayTxnRef),
  check('marketplace_sales_payment_method_check', sql`payment_method IN ('stripe','vnpay','momo','sepay')`),
  check('marketplace_sales_status_check', sql`status IN ('pending','succeeded','refunded','failed')`),
]);

// ───────────────────────────────────────────────────────────────────────
// 17. TEMPLATE USES + FAVORITES (analytics)
// ───────────────────────────────────────────────────────────────────────
export const templateUses = sqliteTable('template_uses', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  // user_id is nullable because the view event can be anonymous.
  userId: integer('user_id').references(() => users.id),
  templateId: text('template_id').notNull(),
  action: text('action', { enum: ['view', 'use', 'copy'] }).notNull(),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  index('idx_template_uses_template_id').on(table.templateId, sql`created_at DESC`),
  check('template_uses_action_check', sql`action IN ('view','use','copy')`),
]);

export const templateFavorites = sqliteTable('template_favorites', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  templateId: text('template_id').notNull(),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  primaryKey({ columns: [table.userId, table.templateId] }),
]);

// ───────────────────────────────────────────────────────────────────────
// 18. SESSIONS (auth hardening — per-device session tracking)
// ───────────────────────────────────────────────────────────────────────
export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: text('created_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  lastSeenAt: text('last_seen_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  expiresAt: text('expires_at').notNull(),
  revokedAt: text('revoked_at'),
  ip: text('ip'),
  userAgent: text('user_agent'),
  deviceLabel: text('device_label'),
  rotationGen: integer('rotation_gen').notNull().default(1),
}, (table) => [
  // Active-session lookup uses a partial index — see legacy
  // `idx_sessions_user_active ON sessions(user_id) WHERE revoked_at IS NULL`.
  index('idx_sessions_user_active').on(table.userId).where(sql`revoked_at IS NULL`),
  // Cleanup job scan.
  index('idx_sessions_expires').on(table.expiresAt).where(sql`revoked_at IS NULL`),
]);

// ───────────────────────────────────────────────────────────────────────
// 19. BETA_SIGNUPS + FEEDBACK (admin reads)
// ───────────────────────────────────────────────────────────────────────
export const betaSignups = sqliteTable('beta_signups', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull(),
  name: text('name'),
  useCase: text('use_case'),
  source: text('source'),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: text('created_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
});

export const feedback = sqliteTable('feedback', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  category: text('category').notNull().default('general'),
  message: text('message').notNull(),
  page: text('page'),
  userAgent: text('user_agent'),
  createdAt: text('created_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
});

// ───────────────────────────────────────────────────────────────────────
// 20. AUDIT LOG
// ───────────────────────────────────────────────────────────────────────
export const auditLog = sqliteTable('audit_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  actorId: integer('actor_id'),
  actorEmail: text('actor_email'),
  action: text('action').notNull(),
  targetType: text('target_type', {
    enum: ['prompt', 'user', 'system', 'template', 'invoice', 'order'],
  }).notNull(),
  targetId: text('target_id'),
  metadata: text('metadata'),
  ip: text('ip'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  index('idx_audit_target').on(table.targetType, table.targetId),
  index('idx_audit_actor').on(table.actorId, sql`created_at DESC`),
]);

// ───────────────────────────────────────────────────────────────────────
// 21. API KEYS (Phase 4 public API)
// ───────────────────────────────────────────────────────────────────────
export const apiKeys = sqliteTable('api_keys', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  keyHash: text('key_hash').notNull(),
  prefix: text('prefix').notNull(),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  lastUsedAt: integer('last_used_at'),
  revoked: integer('revoked', { mode: 'boolean' }).notNull().default(false),
}, (table) => [
  index('idx_apikeys_user').on(table.userId, sql`created_at DESC`),
]);

// ───────────────────────────────────────────────────────────────────────
// 22. TAXONOMY (tags + folders + prompt_tags + prompt_likes)
//
// These four tables are runtime-created by `src/lib/taxonomy.ts` (not in
// `db.ts` ensureSchema). They're included here so Drizzle has the full
// type surface and the Drizzle-first port can drop the lazy CREATE
// blocks.
// ───────────────────────────────────────────────────────────────────────
export const tags = sqliteTable('tags', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  slug: text('slug').notNull(),
  name: text('name').notNull(),
  color: text('color').default('gray'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  unique('tags_user_id_slug_key').on(table.userId, table.slug),
]);

export const folders = sqliteTable('folders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  color: text('color').default('gray'),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  unique('folders_user_id_slug_key').on(table.userId, table.slug),
]);

export const promptTags = sqliteTable('prompt_tags', {
  promptId: integer('prompt_id').notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  tagId: integer('tag_id').notNull().references(() => tags.id, { onDelete: 'cascade' }),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.tagId] }),
]);

export const promptLikes = sqliteTable('prompt_likes', {
  promptId: integer('prompt_id').notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: text('created_at').default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
}, (table) => [
  primaryKey({ columns: [table.promptId, table.userId] }),
  index('idx_likes_user').on(table.userId),
  index('idx_likes_prompt').on(table.promptId),
]);
