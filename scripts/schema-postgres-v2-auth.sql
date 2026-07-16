-- =====================================================================
-- PrompTesseract - Postgres schema v2 (Supabase Auth + new data tables)
-- =====================================================================
-- This is the production-bound schema for the libSQL → PG migration
-- (option B from the migration planning discussion).
--
-- Key differences from scripts/schema-postgres.sql:
--   - No CREATE TABLE users. User identity lives in Supabase's auth.users
--     (managed by Supabase Auth). All FKs that previously pointed to
--     users(id BIGSERIAL) now point to auth.users(id UUID).
--   - All user_id columns are UUID, not BIGINT.
--   - The same 18 data tables are preserved (the full set from
--     scripts/schema-postgres.sql minus users).
--
-- Apply order: depends on Supabase project. Supabase has its own
-- auth schema already; we just add the data tables on top.
-- =====================================================================

-- 1. SUBSCRIPTIONS (FK → auth.users)
CREATE TABLE IF NOT EXISTS subscriptions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'active',
  current_period_end BIGINT,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  payment_failed_count INTEGER NOT NULL DEFAULT 0,
  last_payment_failed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. FOLDERS (FK → auth.users)
CREATE TABLE IF NOT EXISTS folders (
  id BIGSERIAL PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  color TEXT DEFAULT 'gray',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, slug)
);

-- 3. PROMPTS (FK → auth.users, folders, prompts)
CREATE TABLE IF NOT EXISTS prompts (
  id BIGSERIAL PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  folder_id BIGINT REFERENCES folders(id) ON DELETE SET NULL,
  duplicated_from BIGINT REFERENCES prompts(id) ON DELETE SET NULL,
  slug TEXT UNIQUE NOT NULL,
  original TEXT NOT NULL,
  enhanced TEXT NOT NULL,
  changes TEXT NOT NULL,
  quality TEXT NOT NULL,
  model TEXT NOT NULL,
  framework TEXT NOT NULL,
  language TEXT NOT NULL,
  persona TEXT,
  granularity TEXT,
  output_format TEXT,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  view_count INTEGER NOT NULL DEFAULT 0,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_prompts_user ON prompts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prompts_public ON prompts(is_public, created_at DESC) WHERE is_public = TRUE;

-- 4. TAGS (FK → auth.users)
CREATE TABLE IF NOT EXISTS tags (
  id BIGSERIAL PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  color TEXT DEFAULT 'gray',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, slug)
);

-- 5. PROMPT_TAGS (FK → prompts, tags)
CREATE TABLE IF NOT EXISTS prompt_tags (
  prompt_id BIGINT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  tag_id BIGINT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (prompt_id, tag_id)
);

-- 6. PROMPT_LIKES (FK → prompts, auth.users)
CREATE TABLE IF NOT EXISTS prompt_likes (
  prompt_id BIGINT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (prompt_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_likes_user ON prompt_likes(user_id);
CREATE INDEX IF NOT EXISTS idx_likes_prompt ON prompt_likes(prompt_id);

-- 7. VIETQR PAYMENTS (FK → auth.users)
CREATE TABLE IF NOT EXISTS vietqr_payments (
  id BIGSERIAL PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL,
  amount_vnd INTEGER NOT NULL,
  add_info TEXT NOT NULL,
  order_code TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  expires_at TIMESTAMPTZ NOT NULL,
  confirmed_by uuid REFERENCES auth.users(id),
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vietqr_status ON vietqr_payments(status, created_at DESC);

-- 8. TEAMS (FK → auth.users for owner)
CREATE TABLE IF NOT EXISTS teams (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL DEFAULT 'team',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. TEAM_MEMBERS (FK → teams, auth.users)
CREATE TABLE IF NOT EXISTS team_members (
  team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member','viewer')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, user_id)
);

-- 10. TEAM_INVITES (FK → teams, auth.users for inviter)
CREATE TABLE IF NOT EXISTS team_invites (
  id TEXT PRIMARY KEY,
  team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin','member','viewer')),
  token TEXT UNIQUE NOT NULL,
  invited_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. PROMPT_TEAM_SHARES (FK → prompts, teams, auth.users for shared_by)
CREATE TABLE IF NOT EXISTS prompt_team_shares (
  prompt_id BIGINT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  permission TEXT NOT NULL DEFAULT 'read' CHECK (permission IN ('read','write','admin')),
  shared_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shared_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (prompt_id, team_id)
);

-- 12. PROMPT_COMMENTS (FK → prompts, auth.users, prompt_comments self-ref)
CREATE TABLE IF NOT EXISTS prompt_comments (
  id BIGSERIAL PRIMARY KEY,
  prompt_id BIGINT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  parent_id BIGINT REFERENCES prompt_comments(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_prompt_comments_prompt ON prompt_comments(prompt_id, created_at);

-- 13. PROMPT_REVIEWS (FK → prompts, auth.users)
CREATE TABLE IF NOT EXISTS prompt_reviews (
  prompt_id BIGINT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (prompt_id, reviewer_id)
);

-- 14. STRIPE CONNECT (FK → auth.users)
CREATE TABLE IF NOT EXISTS stripe_connect_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_account_id TEXT UNIQUE NOT NULL,
  charges_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  payouts_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  details_submitted BOOLEAN NOT NULL DEFAULT FALSE,
  country TEXT,
  default_currency TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 15. MARKETPLACE LISTINGS (FK → auth.users for seller)
CREATE TABLE IF NOT EXISTS marketplace_listings (
  id BIGSERIAL PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  prompt_body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  tags TEXT NOT NULL DEFAULT '[]',
  price_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'usd',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','unlisted','removed')),
  preview_lines INTEGER NOT NULL DEFAULT 5,
  view_count INTEGER NOT NULL DEFAULT 0,
  purchase_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_marketplace_listings_status_published ON marketplace_listings(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_listings_category ON marketplace_listings(category, status);

-- 16. MARKETPLACE SALES (FK → marketplace_listings, auth.users for buyer/seller)
CREATE TABLE IF NOT EXISTS marketplace_sales (
  id BIGSERIAL PRIMARY KEY,
  listing_id BIGINT NOT NULL REFERENCES marketplace_listings(id),
  buyer_id uuid NOT NULL REFERENCES auth.users(id),
  seller_id uuid NOT NULL REFERENCES auth.users(id),
  stripe_payment_intent_id TEXT UNIQUE,
  payment_method TEXT NOT NULL DEFAULT 'stripe' CHECK (payment_method IN ('stripe','vnpay','momo','sepay','mock')),
  vnpay_txn_ref TEXT UNIQUE,
  momo_order_id TEXT UNIQUE,
  momo_trans_id TEXT,
  sepay_order_id TEXT UNIQUE,
  sepay_reference TEXT,
  disputed_at TIMESTAMPTZ,
  refund_id TEXT,
  refunded_at TIMESTAMPTZ,
  refund_reason TEXT,
  amount_cents INTEGER NOT NULL,
  platform_fee_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','refunded','failed')),
  license_granted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_marketplace_sales_buyer ON marketplace_sales(buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_sales_seller ON marketplace_sales(seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_sales_vnpay_ref ON marketplace_sales(vnpay_txn_ref);

-- 17. TEMPLATE_USES (FK → auth.users nullable)
CREATE TABLE IF NOT EXISTS template_uses (
  id BIGSERIAL PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id),
  template_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('view','use','copy')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_template_uses_template_id ON template_uses(template_id, created_at DESC);

-- 18. TEMPLATE_FAVORITES (FK → auth.users)
CREATE TABLE IF NOT EXISTS template_favorites (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, template_id)
);
