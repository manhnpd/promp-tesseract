-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`email` text NOT NULL,
	`name` text,
	`password_hash` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')),
	`updated_at` text DEFAULT (datetime('now')),
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `prompts` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`user_id` integer NOT NULL,
	`slug` text NOT NULL,
	`original` text NOT NULL,
	`enhanced` text NOT NULL,
	`changes` text NOT NULL,
	`quality` text NOT NULL,
	`model` text NOT NULL,
	`framework` text NOT NULL,
	`language` text NOT NULL,
	`persona` text,
	`granularity` text,
	`output_format` text,
	`is_public` integer DEFAULT 0,
	`view_count` integer DEFAULT 0,
	`created_at` text DEFAULT (datetime('now')),
	`folder_id` integer,
	`deleted_at` text,
	`duplicated_from` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`duplicated_from`) REFERENCES `prompts`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`folder_id`) REFERENCES `folders`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE INDEX `idx_prompts_public` ON `prompts` (`is_public`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_prompts_user` ON `prompts` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `tags` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`user_id` integer NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`color` text DEFAULT 'gray',
	`created_at` text DEFAULT (datetime('now')),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `prompt_tags` (
	`prompt_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	PRIMARY KEY(`prompt_id`, `tag_id`),
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`prompt_id`) REFERENCES `prompts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `folders` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`user_id` integer NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`color` text DEFAULT 'gray',
	`created_at` text DEFAULT (datetime('now')),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `prompt_likes` (
	`prompt_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`created_at` text DEFAULT (datetime('now')),
	PRIMARY KEY(`prompt_id`, `user_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`prompt_id`) REFERENCES `prompts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE INDEX `idx_likes_user` ON `prompt_likes` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_likes_prompt` ON `prompt_likes` (`prompt_id`);--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`user_id` integer PRIMARY KEY,
	`plan` text DEFAULT 'free' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`current_period_end` integer,
	`stripe_customer_id` text,
	`stripe_subscription_id` text,
	`updated_at` text DEFAULT (datetime('now')),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `vietqr_payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`user_id` integer NOT NULL,
	`plan` text NOT NULL,
	`amount_vnd` integer NOT NULL,
	`add_info` text NOT NULL,
	`order_code` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`expires_at` text NOT NULL,
	`confirmed_by` integer,
	`confirmed_at` text,
	`created_at` text DEFAULT (datetime('now')),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE INDEX `idx_vietqr_status` ON `vietqr_payments` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `teams` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`owner_id` integer NOT NULL,
	`plan` text DEFAULT 'team' NOT NULL,
	`created_at` text DEFAULT (datetime('now')),
	`updated_at` text DEFAULT (datetime('now')),
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `team_members` (
	`team_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`joined_at` text DEFAULT (datetime('now')),
	PRIMARY KEY(`team_id`, `user_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `team_invites` (
	`id` text PRIMARY KEY,
	`team_id` integer NOT NULL,
	`email` text NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`token` text NOT NULL,
	`invited_by` integer NOT NULL,
	`expires_at` text NOT NULL,
	`accepted_at` text,
	`created_at` text DEFAULT (datetime('now')),
	FOREIGN KEY (`invited_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `prompt_team_shares` (
	`prompt_id` integer NOT NULL,
	`team_id` integer NOT NULL,
	`permission` text DEFAULT 'read' NOT NULL,
	`shared_by` integer NOT NULL,
	`shared_at` text DEFAULT (datetime('now')),
	PRIMARY KEY(`prompt_id`, `team_id`),
	FOREIGN KEY (`shared_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`prompt_id`) REFERENCES `prompts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `prompt_comments` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`prompt_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`body` text NOT NULL,
	`parent_id` integer,
	`created_at` text DEFAULT (datetime('now')),
	`updated_at` text,
	`deleted_at` text,
	FOREIGN KEY (`parent_id`) REFERENCES `prompt_comments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`prompt_id`) REFERENCES `prompts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE INDEX `idx_prompt_comments_prompt` ON `prompt_comments` (`prompt_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `prompt_reviews` (
	`prompt_id` integer NOT NULL,
	`reviewer_id` integer NOT NULL,
	`rating` integer NOT NULL,
	`body` text,
	`created_at` text DEFAULT (datetime('now')),
	PRIMARY KEY(`prompt_id`, `reviewer_id`),
	FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`prompt_id`) REFERENCES `prompts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `stripe_connect_accounts` (
	`user_id` integer PRIMARY KEY,
	`stripe_account_id` text NOT NULL,
	`charges_enabled` integer DEFAULT 0 NOT NULL,
	`payouts_enabled` integer DEFAULT 0 NOT NULL,
	`details_submitted` integer DEFAULT 0 NOT NULL,
	`country` text,
	`default_currency` text,
	`created_at` text DEFAULT (datetime('now')),
	`updated_at` text DEFAULT (datetime('now')),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE TABLE `marketplace_listings` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`seller_id` integer NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`prompt_body` text NOT NULL,
	`category` text DEFAULT 'general' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`price_cents` integer DEFAULT 0 NOT NULL,
	`currency` text DEFAULT 'usd' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`preview_lines` integer DEFAULT 5 NOT NULL,
	`view_count` integer DEFAULT 0 NOT NULL,
	`purchase_count` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (datetime('now')),
	`updated_at` text DEFAULT (datetime('now')),
	`published_at` text,
	FOREIGN KEY (`seller_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE INDEX `idx_marketplace_listings_category` ON `marketplace_listings` (`category`,`status`);--> statement-breakpoint
CREATE INDEX `idx_marketplace_listings_status_published` ON `marketplace_listings` (`status`,`published_at`);--> statement-breakpoint
CREATE TABLE `marketplace_sales` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`listing_id` integer NOT NULL,
	`buyer_id` integer NOT NULL,
	`seller_id` integer NOT NULL,
	`stripe_payment_intent_id` text,
	`payment_method` text DEFAULT 'stripe' NOT NULL,
	`vnpay_txn_ref` text,
	`momo_order_id` text,
	`momo_trans_id` text,
	`sepay_order_id` text,
	`sepay_reference` text,
	`disputed_at` text,
	`refund_id` text,
	`refunded_at` text,
	`refund_reason` text,
	`amount_cents` integer NOT NULL,
	`platform_fee_cents` integer NOT NULL,
	`currency` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`license_granted_at` text,
	`created_at` text DEFAULT (datetime('now')),
	FOREIGN KEY (`seller_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`buyer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`listing_id`) REFERENCES `marketplace_listings`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE INDEX `idx_marketplace_sales_vnpay_ref` ON `marketplace_sales` (`vnpay_txn_ref`);--> statement-breakpoint
CREATE INDEX `idx_marketplace_sales_seller` ON `marketplace_sales` (`seller_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_marketplace_sales_buyer` ON `marketplace_sales` (`buyer_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `template_uses` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`user_id` integer,
	`template_id` text NOT NULL,
	`action` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')),
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);
--> statement-breakpoint
CREATE INDEX `idx_template_uses_template_id` ON `template_uses` (`template_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `template_favorites` (
	`user_id` integer NOT NULL,
	`template_id` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')),
	PRIMARY KEY(`user_id`, `template_id`),
	CONSTRAINT "team_members_check_1" CHECK(role IN ('owner','admin','member','viewer'),
	CONSTRAINT "team_invites_check_2" CHECK(role IN ('admin','member','viewer'),
	CONSTRAINT "prompt_team_shares_check_3" CHECK(permission IN ('read','write','admin'),
	CONSTRAINT "prompt_reviews_check_4" CHECK(rating BETWEEN 1 AND 5),
	CONSTRAINT "marketplace_listings_check_5" CHECK(status IN ('draft','published','unlisted','removed'),
	CONSTRAINT "marketplace_sales_check_6" CHECK(payment_method IN ('stripe','vnpay','momo','sepay','mock'),
	CONSTRAINT "marketplace_sales_check_7" CHECK(status IN ('pending','succeeded','refunded','failed'),
	CONSTRAINT "template_uses_check_8" CHECK(action IN ('view', 'use', 'copy')
);

*/