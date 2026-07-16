import { sqliteTable, AnySQLiteColumn, check, integer, text, index, foreignKey, primaryKey } from "drizzle-orm/sqlite-core"
  import { sql } from "drizzle-orm"

export const users = sqliteTable("users", {
	id: integer().primaryKey({ autoIncrement: true }),
	email: text().notNull(),
	name: text(),
	passwordHash: text("password_hash").notNull(),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
	updatedAt: text("updated_at").default("sql`(datetime('now'))`"),
},
(table) => [
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const prompts = sqliteTable("prompts", {
	id: integer().primaryKey({ autoIncrement: true }),
	userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" } ),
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
	isPublic: integer("is_public").default(0),
	viewCount: integer("view_count").default(0),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
	folderId: integer("folder_id").references(() => folders.id, { onDelete: "set null" } ),
	deletedAt: text("deleted_at"),
	duplicatedFrom: integer("duplicated_from"),
},
(table) => [
	index("idx_prompts_public").on(table.isPublic, table.createdAt),
	index("idx_prompts_user").on(table.userId, table.createdAt),
	foreignKey(() => ({
			columns: [table.duplicatedFrom],
			foreignColumns: [table.id],
			name: "prompts_duplicated_from_prompts_id_fk"
		})).onDelete("set null"),
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const tags = sqliteTable("tags", {
	id: integer().primaryKey({ autoIncrement: true }),
	userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" } ),
	slug: text().notNull(),
	name: text().notNull(),
	color: text().default("gray"),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
},
(table) => [
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const promptTags = sqliteTable("prompt_tags", {
	promptId: integer("prompt_id").notNull().references(() => prompts.id, { onDelete: "cascade" } ),
	tagId: integer("tag_id").notNull().references(() => tags.id, { onDelete: "cascade" } ),
},
(table) => [
	primaryKey({ columns: [table.promptId, table.tagId], name: "prompt_tags_prompt_id_tag_id_pk"})
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const folders = sqliteTable("folders", {
	id: integer().primaryKey({ autoIncrement: true }),
	userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" } ),
	name: text().notNull(),
	slug: text().notNull(),
	color: text().default("gray"),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
},
(table) => [
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const promptLikes = sqliteTable("prompt_likes", {
	promptId: integer("prompt_id").notNull().references(() => prompts.id, { onDelete: "cascade" } ),
	userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" } ),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
},
(table) => [
	index("idx_likes_user").on(table.userId),
	index("idx_likes_prompt").on(table.promptId),
	primaryKey({ columns: [table.promptId, table.userId], name: "prompt_likes_prompt_id_user_id_pk"})
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const subscriptions = sqliteTable("subscriptions", {
	userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" } ),
	plan: text().default("free").notNull(),
	status: text().default("active").notNull(),
	currentPeriodEnd: integer("current_period_end"),
	stripeCustomerId: text("stripe_customer_id"),
	stripeSubscriptionId: text("stripe_subscription_id"),
	updatedAt: text("updated_at").default("sql`(datetime('now'))`"),
},
(table) => [
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const vietqrPayments = sqliteTable("vietqr_payments", {
	id: integer().primaryKey({ autoIncrement: true }),
	userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" } ),
	plan: text().notNull(),
	amountVnd: integer("amount_vnd").notNull(),
	addInfo: text("add_info").notNull(),
	orderCode: text("order_code").notNull(),
	status: text().default("pending").notNull(),
	expiresAt: text("expires_at").notNull(),
	confirmedBy: integer("confirmed_by"),
	confirmedAt: text("confirmed_at"),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
},
(table) => [
	index("idx_vietqr_status").on(table.status, table.createdAt),
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const teams = sqliteTable("teams", {
	id: integer().primaryKey({ autoIncrement: true }),
	name: text().notNull(),
	slug: text().notNull(),
	ownerId: integer("owner_id").notNull().references(() => users.id, { onDelete: "cascade" } ),
	plan: text().default("team").notNull(),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
	updatedAt: text("updated_at").default("sql`(datetime('now'))`"),
},
(table) => [
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const teamMembers = sqliteTable("team_members", {
	teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" } ),
	userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" } ),
	role: text().default("member").notNull(),
	joinedAt: text("joined_at").default("sql`(datetime('now'))`"),
},
(table) => [
	primaryKey({ columns: [table.teamId, table.userId], name: "team_members_team_id_user_id_pk"})
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const teamInvites = sqliteTable("team_invites", {
	id: text().primaryKey(),
	teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" } ),
	email: text().notNull(),
	role: text().default("member").notNull(),
	token: text().notNull(),
	invitedBy: integer("invited_by").notNull().references(() => users.id, { onDelete: "cascade" } ),
	expiresAt: text("expires_at").notNull(),
	acceptedAt: text("accepted_at"),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
},
(table) => [
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const promptTeamShares = sqliteTable("prompt_team_shares", {
	promptId: integer("prompt_id").notNull().references(() => prompts.id, { onDelete: "cascade" } ),
	teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" } ),
	permission: text().default("read").notNull(),
	sharedBy: integer("shared_by").notNull().references(() => users.id, { onDelete: "cascade" } ),
	sharedAt: text("shared_at").default("sql`(datetime('now'))`"),
},
(table) => [
	primaryKey({ columns: [table.promptId, table.teamId], name: "prompt_team_shares_prompt_id_team_id_pk"})
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const promptComments = sqliteTable("prompt_comments", {
	id: integer().primaryKey({ autoIncrement: true }),
	promptId: integer("prompt_id").notNull().references(() => prompts.id, { onDelete: "cascade" } ),
	userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" } ),
	body: text().notNull(),
	parentId: integer("parent_id"),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
	updatedAt: text("updated_at"),
	deletedAt: text("deleted_at"),
},
(table) => [
	index("idx_prompt_comments_prompt").on(table.promptId, table.createdAt),
	foreignKey(() => ({
			columns: [table.parentId],
			foreignColumns: [table.id],
			name: "prompt_comments_parent_id_prompt_comments_id_fk"
		})).onDelete("cascade"),
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const promptReviews = sqliteTable("prompt_reviews", {
	promptId: integer("prompt_id").notNull().references(() => prompts.id, { onDelete: "cascade" } ),
	reviewerId: integer("reviewer_id").notNull().references(() => users.id, { onDelete: "cascade" } ),
	rating: integer().notNull(),
	body: text(),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
},
(table) => [
	primaryKey({ columns: [table.promptId, table.reviewerId], name: "prompt_reviews_prompt_id_reviewer_id_pk"})
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const stripeConnectAccounts = sqliteTable("stripe_connect_accounts", {
	userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" } ),
	stripeAccountId: text("stripe_account_id").notNull(),
	chargesEnabled: integer("charges_enabled").default(0).notNull(),
	payoutsEnabled: integer("payouts_enabled").default(0).notNull(),
	detailsSubmitted: integer("details_submitted").default(0).notNull(),
	country: text(),
	defaultCurrency: text("default_currency"),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
	updatedAt: text("updated_at").default("sql`(datetime('now'))`"),
},
(table) => [
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const marketplaceListings = sqliteTable("marketplace_listings", {
	id: integer().primaryKey({ autoIncrement: true }),
	sellerId: integer("seller_id").notNull().references(() => users.id, { onDelete: "cascade" } ),
	title: text().notNull(),
	description: text().notNull(),
	promptBody: text("prompt_body").notNull(),
	category: text().default("general").notNull(),
	tags: text().default("[]").notNull(),
	priceCents: integer("price_cents").default(0).notNull(),
	currency: text().default("usd").notNull(),
	status: text().default("draft").notNull(),
	previewLines: integer("preview_lines").default(5).notNull(),
	viewCount: integer("view_count").default(0).notNull(),
	purchaseCount: integer("purchase_count").default(0).notNull(),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
	updatedAt: text("updated_at").default("sql`(datetime('now'))`"),
	publishedAt: text("published_at"),
},
(table) => [
	index("idx_marketplace_listings_category").on(table.category, table.status),
	index("idx_marketplace_listings_status_published").on(table.status, table.publishedAt),
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const marketplaceSales = sqliteTable("marketplace_sales", {
	id: integer().primaryKey({ autoIncrement: true }),
	listingId: integer("listing_id").notNull().references(() => marketplaceListings.id),
	buyerId: integer("buyer_id").notNull().references(() => users.id),
	sellerId: integer("seller_id").notNull().references(() => users.id),
	stripePaymentIntentId: text("stripe_payment_intent_id"),
	paymentMethod: text("payment_method").default("stripe").notNull(),
	vnpayTxnRef: text("vnpay_txn_ref"),
	momoOrderId: text("momo_order_id"),
	momoTransId: text("momo_trans_id"),
	sepayOrderId: text("sepay_order_id"),
	sepayReference: text("sepay_reference"),
	disputedAt: text("disputed_at"),
	refundId: text("refund_id"),
	refundedAt: text("refunded_at"),
	refundReason: text("refund_reason"),
	amountCents: integer("amount_cents").notNull(),
	platformFeeCents: integer("platform_fee_cents").notNull(),
	currency: text().notNull(),
	status: text().default("pending").notNull(),
	licenseGrantedAt: text("license_granted_at"),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
},
(table) => [
	index("idx_marketplace_sales_vnpay_ref").on(table.vnpayTxnRef),
	index("idx_marketplace_sales_seller").on(table.sellerId, table.createdAt),
	index("idx_marketplace_sales_buyer").on(table.buyerId, table.createdAt),
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const templateUses = sqliteTable("template_uses", {
	id: integer().primaryKey({ autoIncrement: true }),
	userId: integer("user_id"),
	templateId: text("template_id").notNull(),
	action: text().notNull(),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
},
(table) => [
	index("idx_template_uses_template_id").on(table.templateId, table.createdAt),
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

export const templateFavorites = sqliteTable("template_favorites", {
	userId: integer("user_id").notNull(),
	templateId: text("template_id").notNull(),
	createdAt: text("created_at").default("sql`(datetime('now'))`"),
},
(table) => [
	primaryKey({ columns: [table.userId, table.templateId], name: "template_favorites_user_id_template_id_pk"})
	check("team_members_check_1", sql`role IN ('owner','admin','member','viewer'`),
	check("team_invites_check_2", sql`role IN ('admin','member','viewer'`),
	check("prompt_team_shares_check_3", sql`permission IN ('read','write','admin'`),
	check("prompt_reviews_check_4", sql`rating BETWEEN 1 AND 5`),
	check("marketplace_listings_check_5", sql`status IN ('draft','published','unlisted','removed'`),
	check("marketplace_sales_check_6", sql`payment_method IN ('stripe','vnpay','momo','sepay','mock'`),
	check("marketplace_sales_check_7", sql`status IN ('pending','succeeded','refunded','failed'`),
	check("template_uses_check_8", sql`action IN ('view', 'use', 'copy'`),
]);

