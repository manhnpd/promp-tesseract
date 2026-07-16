import { pgTable, unique, bigserial, text, integer, timestamp, foreignKey, bigint, index, boolean, check, primaryKey } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const users = pgTable("users", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	email: text().notNull(),
	name: text(),
	passwordHash: text("password_hash").notNull(),
	role: text().default('user').notNull(),
	tokensUsed: integer("tokens_used").default(0).notNull(),
	tokensQuota: integer("tokens_quota").default(50000).notNull(),
	tokensResetAt: timestamp("tokens_reset_at", { withTimezone: true, mode: 'string' }).default(sql`(now() + '1 mon'::interval)`),
	onboardedAt: timestamp("onboarded_at", { withTimezone: true, mode: 'string' }),
	lastDigestAt: timestamp("last_digest_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	unique("users_email_key").on(table.email),
]);

export const folders = pgTable("folders", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }).notNull(),
	name: text().notNull(),
	slug: text().notNull(),
	color: text().default('gray'),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "folders_user_id_fkey"
		}).onDelete("cascade"),
	unique("folders_user_id_slug_key").on(table.userId, table.slug),
]);

export const subscriptions = pgTable("subscriptions", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }).primaryKey().notNull(),
	plan: text().default('free').notNull(),
	status: text().default('active').notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	currentPeriodEnd: bigint("current_period_end", { mode: "number" }),
	stripeCustomerId: text("stripe_customer_id"),
	stripeSubscriptionId: text("stripe_subscription_id"),
	paymentFailedCount: integer("payment_failed_count").default(0).notNull(),
	lastPaymentFailedAt: timestamp("last_payment_failed_at", { withTimezone: true, mode: 'string' }),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "subscriptions_user_id_fkey"
		}).onDelete("cascade"),
]);

export const prompts = pgTable("prompts", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	folderId: bigint("folder_id", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	duplicatedFrom: bigint("duplicated_from", { mode: "number" }),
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
	outputFormat: text("output_format"),
	isPublic: boolean("is_public").default(false).notNull(),
	viewCount: integer("view_count").default(0).notNull(),
	deletedAt: timestamp("deleted_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_prompts_public").using("btree", table.isPublic.asc().nullsLast().op("timestamptz_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")).where(sql`(is_public = true)`),
	index("idx_prompts_user").using("btree", table.userId.asc().nullsLast().op("int8_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "prompts_user_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.folderId],
			foreignColumns: [folders.id],
			name: "prompts_folder_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.duplicatedFrom],
			foreignColumns: [table.id],
			name: "prompts_duplicated_from_fkey"
		}).onDelete("set null"),
	unique("prompts_slug_key").on(table.slug),
]);

export const tags = pgTable("tags", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }).notNull(),
	slug: text().notNull(),
	name: text().notNull(),
	color: text().default('gray'),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "tags_user_id_fkey"
		}).onDelete("cascade"),
	unique("tags_user_id_slug_key").on(table.userId, table.slug),
]);

export const vietqrPayments = pgTable("vietqr_payments", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }).notNull(),
	plan: text().notNull(),
	amountVnd: integer("amount_vnd").notNull(),
	addInfo: text("add_info").notNull(),
	orderCode: text("order_code").notNull(),
	status: text().default('pending').notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	confirmedBy: bigint("confirmed_by", { mode: "number" }),
	confirmedAt: timestamp("confirmed_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_vietqr_status").using("btree", table.status.asc().nullsLast().op("text_ops"), table.createdAt.desc().nullsFirst().op("text_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "vietqr_payments_user_id_fkey"
		}).onDelete("cascade"),
	unique("vietqr_payments_order_code_key").on(table.orderCode),
]);

export const teams = pgTable("teams", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	name: text().notNull(),
	slug: text().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	ownerId: bigint("owner_id", { mode: "number" }).notNull(),
	plan: text().default('team').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.ownerId],
			foreignColumns: [users.id],
			name: "teams_owner_id_fkey"
		}).onDelete("cascade"),
	unique("teams_slug_key").on(table.slug),
]);

export const teamInvites = pgTable("team_invites", {
	id: text().primaryKey().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	teamId: bigint("team_id", { mode: "number" }).notNull(),
	email: text().notNull(),
	role: text().default('member').notNull(),
	token: text().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	invitedBy: bigint("invited_by", { mode: "number" }).notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }).notNull(),
	acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.teamId],
			foreignColumns: [teams.id],
			name: "team_invites_team_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.invitedBy],
			foreignColumns: [users.id],
			name: "team_invites_invited_by_fkey"
		}).onDelete("cascade"),
	unique("team_invites_token_key").on(table.token),
	check("team_invites_role_check", sql`role = ANY (ARRAY['admin'::text, 'member'::text, 'viewer'::text])`),
]);

export const promptComments = pgTable("prompt_comments", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	promptId: bigint("prompt_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }).notNull(),
	body: text().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	parentId: bigint("parent_id", { mode: "number" }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
	deletedAt: timestamp("deleted_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("idx_prompt_comments_prompt").using("btree", table.promptId.asc().nullsLast().op("int8_ops"), table.createdAt.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.promptId],
			foreignColumns: [prompts.id],
			name: "prompt_comments_prompt_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "prompt_comments_user_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.parentId],
			foreignColumns: [table.id],
			name: "prompt_comments_parent_id_fkey"
		}).onDelete("cascade"),
]);

export const stripeConnectAccounts = pgTable("stripe_connect_accounts", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }).primaryKey().notNull(),
	stripeAccountId: text("stripe_account_id").notNull(),
	chargesEnabled: boolean("charges_enabled").default(false).notNull(),
	payoutsEnabled: boolean("payouts_enabled").default(false).notNull(),
	detailsSubmitted: boolean("details_submitted").default(false).notNull(),
	country: text(),
	defaultCurrency: text("default_currency"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "stripe_connect_accounts_user_id_fkey"
		}).onDelete("cascade"),
	unique("stripe_connect_accounts_stripe_account_id_key").on(table.stripeAccountId),
]);

export const marketplaceListings = pgTable("marketplace_listings", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	sellerId: bigint("seller_id", { mode: "number" }).notNull(),
	title: text().notNull(),
	description: text().notNull(),
	promptBody: text("prompt_body").notNull(),
	category: text().default('general').notNull(),
	tags: text().default('[]').notNull(),
	priceCents: integer("price_cents").default(0).notNull(),
	currency: text().default('usd').notNull(),
	status: text().default('draft').notNull(),
	previewLines: integer("preview_lines").default(5).notNull(),
	viewCount: integer("view_count").default(0).notNull(),
	purchaseCount: integer("purchase_count").default(0).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	publishedAt: timestamp("published_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("idx_marketplace_listings_category").using("btree", table.category.asc().nullsLast().op("text_ops"), table.status.asc().nullsLast().op("text_ops")),
	index("idx_marketplace_listings_status_published").using("btree", table.status.asc().nullsLast().op("timestamptz_ops"), table.publishedAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.sellerId],
			foreignColumns: [users.id],
			name: "marketplace_listings_seller_id_fkey"
		}).onDelete("cascade"),
	check("marketplace_listings_status_check", sql`status = ANY (ARRAY['draft'::text, 'published'::text, 'unlisted'::text, 'removed'::text])`),
]);

export const marketplaceSales = pgTable("marketplace_sales", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	listingId: bigint("listing_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	buyerId: bigint("buyer_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	sellerId: bigint("seller_id", { mode: "number" }).notNull(),
	stripePaymentIntentId: text("stripe_payment_intent_id"),
	paymentMethod: text("payment_method").default('stripe').notNull(),
	vnpayTxnRef: text("vnpay_txn_ref"),
	momoOrderId: text("momo_order_id"),
	momoTransId: text("momo_trans_id"),
	sepayOrderId: text("sepay_order_id"),
	sepayReference: text("sepay_reference"),
	disputedAt: timestamp("disputed_at", { withTimezone: true, mode: 'string' }),
	refundId: text("refund_id"),
	refundedAt: timestamp("refunded_at", { withTimezone: true, mode: 'string' }),
	refundReason: text("refund_reason"),
	amountCents: integer("amount_cents").notNull(),
	platformFeeCents: integer("platform_fee_cents").notNull(),
	currency: text().notNull(),
	status: text().default('pending').notNull(),
	licenseGrantedAt: timestamp("license_granted_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_marketplace_sales_buyer").using("btree", table.buyerId.asc().nullsLast().op("int8_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_marketplace_sales_seller").using("btree", table.sellerId.asc().nullsLast().op("int8_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_marketplace_sales_vnpay_ref").using("btree", table.vnpayTxnRef.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.listingId],
			foreignColumns: [marketplaceListings.id],
			name: "marketplace_sales_listing_id_fkey"
		}),
	foreignKey({
			columns: [table.buyerId],
			foreignColumns: [users.id],
			name: "marketplace_sales_buyer_id_fkey"
		}),
	foreignKey({
			columns: [table.sellerId],
			foreignColumns: [users.id],
			name: "marketplace_sales_seller_id_fkey"
		}),
	unique("marketplace_sales_stripe_payment_intent_id_key").on(table.stripePaymentIntentId),
	unique("marketplace_sales_vnpay_txn_ref_key").on(table.vnpayTxnRef),
	unique("marketplace_sales_momo_order_id_key").on(table.momoOrderId),
	unique("marketplace_sales_sepay_order_id_key").on(table.sepayOrderId),
	check("marketplace_sales_payment_method_check", sql`payment_method = ANY (ARRAY['stripe'::text, 'vnpay'::text, 'momo'::text, 'sepay'::text, 'mock'::text])`),
	check("marketplace_sales_status_check", sql`status = ANY (ARRAY['pending'::text, 'succeeded'::text, 'refunded'::text, 'failed'::text])`),
]);

export const templateUses = pgTable("template_uses", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }),
	templateId: text("template_id").notNull(),
	action: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_template_uses_template_id").using("btree", table.templateId.asc().nullsLast().op("text_ops"), table.createdAt.desc().nullsFirst().op("text_ops")),
	check("template_uses_action_check", sql`action = ANY (ARRAY['view'::text, 'use'::text, 'copy'::text])`),
]);

export const promptTags = pgTable("prompt_tags", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	promptId: bigint("prompt_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	tagId: bigint("tag_id", { mode: "number" }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.promptId],
			foreignColumns: [prompts.id],
			name: "prompt_tags_prompt_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.tagId],
			foreignColumns: [tags.id],
			name: "prompt_tags_tag_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.promptId, table.tagId], name: "prompt_tags_pkey"}),
]);

export const promptLikes = pgTable("prompt_likes", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	promptId: bigint("prompt_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.promptId],
			foreignColumns: [prompts.id],
			name: "prompt_likes_prompt_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "prompt_likes_user_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.promptId, table.userId], name: "prompt_likes_pkey"}),
]);

export const templateFavorites = pgTable("template_favorites", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }).notNull(),
	templateId: text("template_id").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "template_favorites_user_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.userId, table.templateId], name: "template_favorites_pkey"}),
]);

export const teamMembers = pgTable("team_members", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	teamId: bigint("team_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userId: bigint("user_id", { mode: "number" }).notNull(),
	role: text().default('member').notNull(),
	joinedAt: timestamp("joined_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.teamId],
			foreignColumns: [teams.id],
			name: "team_members_team_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "team_members_user_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.teamId, table.userId], name: "team_members_pkey"}),
	check("team_members_role_check", sql`role = ANY (ARRAY['owner'::text, 'admin'::text, 'member'::text, 'viewer'::text])`),
]);

export const promptReviews = pgTable("prompt_reviews", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	promptId: bigint("prompt_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	reviewerId: bigint("reviewer_id", { mode: "number" }).notNull(),
	rating: integer().notNull(),
	body: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.promptId],
			foreignColumns: [prompts.id],
			name: "prompt_reviews_prompt_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.reviewerId],
			foreignColumns: [users.id],
			name: "prompt_reviews_reviewer_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.promptId, table.reviewerId], name: "prompt_reviews_pkey"}),
	check("prompt_reviews_rating_check", sql`(rating >= 1) AND (rating <= 5)`),
]);

export const promptTeamShares = pgTable("prompt_team_shares", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	promptId: bigint("prompt_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	teamId: bigint("team_id", { mode: "number" }).notNull(),
	permission: text().default('read').notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	sharedBy: bigint("shared_by", { mode: "number" }).notNull(),
	sharedAt: timestamp("shared_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.promptId],
			foreignColumns: [prompts.id],
			name: "prompt_team_shares_prompt_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.teamId],
			foreignColumns: [teams.id],
			name: "prompt_team_shares_team_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.sharedBy],
			foreignColumns: [users.id],
			name: "prompt_team_shares_shared_by_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.promptId, table.teamId], name: "prompt_team_shares_pkey"}),
	check("prompt_team_shares_permission_check", sql`permission = ANY (ARRAY['read'::text, 'write'::text, 'admin'::text])`),
]);
