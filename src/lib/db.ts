// Phase A (1f): this file is the legacy raw-SQL access layer. New
// code should use the Drizzle repos at `src/lib/repos/*` instead.
// The file remains because ~50 consumer files (API routes, pages,
// cron handlers) still call queryOne/All/Run/withTransaction +
// ensureSchema/ensureBillingSchema directly. Migrating those
// consumers to the repos is tracked as a follow-up; until then
// this layer is the source of truth for the non-repo code paths.
//
// Do not add new call sites to queryOne/All/Run — add a function to
// the appropriate repo and import from `src/lib/repos/*` instead.
import { createClient, type Client, type InArgs, type Value } from '@libsql/client';

/**
 * Database client. Uses Turso (libSQL) if configured via env, otherwise local SQLite file.
 *
 * - Local dev (default): `file:./data/app.db`
 * - Turso cloud: `TURSO_DATABASE_URL=libsql://...` + `TURSO_AUTH_TOKEN=...`
 *
 * `node:fs` and `node:path` are lazy-imported only when the local SQLite
 * branch is hit (Turso path is pure HTTP). This keeps the module safe to
 * tree-shake into server-only bundles that get pulled into client chunks
 * via shared layouts / error boundaries.
 */

const TURSO_URL = process.env.TURSO_DATABASE_URL;
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN;

declare global {
   
  var __db__: Client | undefined;
}

async function buildClient(): Promise<Client> {
  if (TURSO_URL) {
    return createClient({ url: TURSO_URL, authToken: TURSO_TOKEN });
  }
  // Local SQLite: lazy-load Node-only modules
  const path = (await import('node:path')).default;
  const { existsSync, mkdirSync } = await import('node:fs');
  const DB_DIR = path.join(process.cwd(), 'data');
  const LOCAL_PATH = path.join(DB_DIR, 'app.db');
  if (!existsSync(DB_DIR)) mkdirSync(DB_DIR, { recursive: true });
  return createClient({ url: `file:${LOCAL_PATH}` });
}

async function getClient(): Promise<Client> {
  if (!global.__db__) {
    global.__db__ = await buildClient();
  }
  return global.__db__;
}

async function ensureSchema() {
  const c = await getClient();
  await c.batch(
    [
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        name TEXT,
        password_hash TEXT NOT NULL,
        daily_tokens_used INTEGER NOT NULL DEFAULT 0,
        daily_tokens_reset_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        -- M2 (GTM plan): bounce / complaint suppression. Set by
        -- the Resend webhook at /api/webhooks/resend. Idempotent
        -- on fresh installs; existing deployments get this column
        -- from the Drizzle migration applied on first deploy.
        bounced_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS prompts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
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
        is_public INTEGER DEFAULT 0,
        view_count INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_prompts_user ON prompts(user_id, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_prompts_public ON prompts(is_public, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS vietqr_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        plan TEXT NOT NULL,
        amount_vnd INTEGER NOT NULL,
        add_info TEXT NOT NULL,
        order_code TEXT UNIQUE NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        expires_at TEXT NOT NULL,
        confirmed_by INTEGER,
        confirmed_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_vietqr_status ON vietqr_payments(status, created_at DESC)`,

      // Phase 5: Team collaboration schema
      `CREATE TABLE IF NOT EXISTS teams (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        owner_id INTEGER NOT NULL,
        plan TEXT NOT NULL DEFAULT 'team',
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS team_members (
        team_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member','viewer')),
        joined_at TEXT DEFAULT (datetime('now')),
        PRIMARY KEY (team_id, user_id),
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS team_invites (
        id TEXT PRIMARY KEY,
        team_id INTEGER NOT NULL,
        email TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin','member','viewer')),
        token TEXT UNIQUE NOT NULL,
        invited_by INTEGER NOT NULL,
        expires_at TEXT NOT NULL,
        accepted_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS prompt_team_shares (
        prompt_id INTEGER NOT NULL,
        team_id INTEGER NOT NULL,
        permission TEXT NOT NULL DEFAULT 'read' CHECK (permission IN ('read','write','admin')),
        shared_by INTEGER NOT NULL,
        shared_at TEXT DEFAULT (datetime('now')),
        PRIMARY KEY (prompt_id, team_id),
        FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE CASCADE,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (shared_by) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS prompt_comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        prompt_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        body TEXT NOT NULL,
        parent_id INTEGER,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT,
        deleted_at TEXT,
        FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (parent_id) REFERENCES prompt_comments(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_prompt_comments_prompt ON prompt_comments(prompt_id, created_at)`,
      `CREATE TABLE IF NOT EXISTS prompt_reviews (
        prompt_id INTEGER NOT NULL,
        reviewer_id INTEGER NOT NULL,
        rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
        body TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        PRIMARY KEY (prompt_id, reviewer_id),
        FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE CASCADE,
        FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE
      )`,

      // Phase 6: Marketplace schema
      `CREATE TABLE IF NOT EXISTS stripe_connect_accounts (
        user_id INTEGER PRIMARY KEY,
        stripe_account_id TEXT UNIQUE NOT NULL,
        charges_enabled INTEGER NOT NULL DEFAULT 0,
        payouts_enabled INTEGER NOT NULL DEFAULT 0,
        details_submitted INTEGER NOT NULL DEFAULT 0,
        country TEXT,
        default_currency TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS marketplace_listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        seller_id INTEGER NOT NULL,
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
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        published_at TEXT,
        FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_marketplace_listings_status_published ON marketplace_listings(status, published_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_marketplace_listings_category ON marketplace_listings(category, status)`,
      `CREATE TABLE IF NOT EXISTS marketplace_sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        listing_id INTEGER NOT NULL,
        buyer_id INTEGER NOT NULL,
        seller_id INTEGER NOT NULL,
        stripe_payment_intent_id TEXT UNIQUE,
        payment_method TEXT NOT NULL DEFAULT 'stripe' CHECK (payment_method IN ('stripe','vnpay','momo','sepay')),
        vnpay_txn_ref TEXT UNIQUE,
        momo_order_id TEXT UNIQUE,
        momo_trans_id TEXT,
        sepay_order_id TEXT UNIQUE,
        sepay_reference TEXT,
        disputed_at TEXT,
        refund_id TEXT,
        refunded_at TEXT,
        refund_reason TEXT,
        amount_cents INTEGER NOT NULL,
        platform_fee_cents INTEGER NOT NULL,
        currency TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','refunded','failed')),
        license_granted_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (listing_id) REFERENCES marketplace_listings(id),
        FOREIGN KEY (buyer_id) REFERENCES users(id),
        FOREIGN KEY (seller_id) REFERENCES users(id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_marketplace_sales_buyer ON marketplace_sales(buyer_id, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_marketplace_sales_seller ON marketplace_sales(seller_id, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_marketplace_sales_vnpay_ref ON marketplace_sales(vnpay_txn_ref)`,

      // Stage D — Templates analytics
      `CREATE TABLE IF NOT EXISTS template_uses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        template_id TEXT NOT NULL,
        action TEXT NOT NULL CHECK (action IN ('view', 'use', 'copy')),
        created_at TEXT DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_template_uses_template_id
        ON template_uses(template_id, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS template_favorites (
        user_id INTEGER NOT NULL,
        template_id TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, template_id)
      )`,
      // Session 3A: per-device session tracking. See
      // docs/superpowers/specs/2026-07-17-auth-session-hardening-design.md
      `CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
        expires_at TEXT NOT NULL,
        revoked_at TEXT,
        ip TEXT,
        user_agent TEXT,
        device_label TEXT,
        rotation_gen INTEGER NOT NULL DEFAULT 1
      )`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_user_active ON sessions(user_id) WHERE revoked_at IS NULL`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at) WHERE revoked_at IS NULL`,

      // Phase 2: beta_signups (leads from /beta) + feedback (in-app
      // feedback widget). Read by the admin dashboard for outreach.
      `CREATE TABLE IF NOT EXISTS beta_signups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL,
        name TEXT,
        use_case TEXT,
        source TEXT,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        category TEXT NOT NULL DEFAULT 'general',
        message TEXT NOT NULL,
        page TEXT,
        user_agent TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    ],
    'write',
  );
}

/**
 * Idempotent migration for existing deployments. Adds the Phase 2 (VNPay)
 * + Phase 3 (MoMo) columns to `marketplace_sales`. Safe to call on every
 * request — each ALTER swallows "column already exists" errors. Kept
 * separate from the batch above because libSQL batch fails atomically.
 *
 * Call this from any code path that reads or writes marketplace_sales to
 * ensure existing DBs are migrated (fresh installs get the columns from
 * the CREATE TABLE in ensureSchema).
 */
export async function ensureVnpaySchema(): Promise<void> {
  const c = await getClient();
  const alters = [
    `ALTER TABLE marketplace_sales ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'stripe'`,
    `ALTER TABLE marketplace_sales ADD COLUMN vnpay_txn_ref TEXT`,
    // Phase 3 (MoMo)
    `ALTER TABLE marketplace_sales ADD COLUMN momo_order_id TEXT`,
    `ALTER TABLE marketplace_sales ADD COLUMN momo_trans_id TEXT`,
    // Phase 4 (SePay)
    `ALTER TABLE marketplace_sales ADD COLUMN sepay_order_id TEXT`,
    `ALTER TABLE marketplace_sales ADD COLUMN sepay_reference TEXT`,
    // Phase 5 — disputes + dunning (subscriptions table is managed in subscriptions.ts)
    `ALTER TABLE marketplace_sales ADD COLUMN disputed_at TEXT`,
    `ALTER TABLE marketplace_sales ADD COLUMN refund_id TEXT`,
    `ALTER TABLE marketplace_sales ADD COLUMN refunded_at TEXT`,
    `ALTER TABLE marketplace_sales ADD COLUMN refund_reason TEXT`,
    // Comment edit/delete support
    `ALTER TABLE prompt_comments ADD COLUMN updated_at TEXT`,
    `ALTER TABLE prompt_comments ADD COLUMN deleted_at TEXT`,
  ];
  for (const sql of alters) {
    try {
      await c.execute(sql);
    } catch {
      // Column already exists — safe to ignore.
    }
  }
}

/* ====================================================================== */
/*  Async-friendly helpers (mimic better-sqlite3's prepare/get/all/run)   */
/* ====================================================================== */

export interface QueryRow {
  [column: string]: Value;
}

export async function queryOne<T = QueryRow>(sql: string, args: InArgs = []): Promise<T | null> {
  const r = await (await getClient()).execute({ sql, args });
  const row = r.rows[0];
  return (row ? (row as unknown as T) : null);
}

export async function queryAll<T = QueryRow>(sql: string, args: InArgs = []): Promise<T[]> {
  const r = await (await getClient()).execute({ sql, args });
  return r.rows as unknown as T[];
}

export async function queryRun(
  sql: string,
  args: InArgs = [],
): Promise<{ lastInsertRowid: number; changes: number }> {
  const r = await (await getClient()).execute({ sql, args });
  return {
    lastInsertRowid: Number(r.lastInsertRowid ?? 0),
    changes: Number(r.rowsAffected ?? 0),
  };
}

/**
 * Run `fn` inside a libSQL write transaction. On libSQL the transaction
 * is serialized per-connection; a concurrent caller on the same Client
 * will block until commit. Used by getTokenUsage (auto-reset + read) and
 * setUserPlan (upsert + update) where the read-then-write window would
 * otherwise race with tryConsumeTokens.
 */
export async function withTransaction<T>(
  fn: (tx: { execute: Client['execute'] }) => Promise<T>,
): Promise<T> {
  const c = await getClient();
  const tx = await c.transaction('write');
  try {
    const out = await fn({ execute: tx.execute.bind(tx) });
    await tx.commit();
    return out;
  } catch (e) {
    try {
      await tx.rollback();
    } catch {
      /* ignore rollback errors */
    }
    throw e;
  }
}

/* ====================================================================== */
/*  Backwards-compat: keep `db.prepare()` object that LOOKS synchronous.  */
/*  In practice, data.ts uses queryOne/queryAll/queryRun directly.        */
/* ====================================================================== */

// High #2: memoize the in-flight ready() promise so concurrent cold-start
// callers don't all race to run ensureSchema(). On a partial-failure (one
// batch fails mid-flight against Turso) the promise is reset so the next
// caller can retry.
let schemaPromise: Promise<void> | null = null;

export type SqlValue = string | number | null;
export const db = {
  backend: () => (TURSO_URL ? 'turso' : 'sqlite'),
  /** Initialise schema on first call. Returns once schema is ready. */
  async ready() {
    if (!schemaPromise) {
      schemaPromise = ensureSchema().catch((err) => {
        schemaPromise = null;
        throw err;
      });
    }
    return schemaPromise;
  },
  queryOne,
  queryAll,
  queryRun,
};

export function dbBackend(): 'turso' | 'sqlite' {
  return TURSO_URL ? 'turso' : 'sqlite';
}
