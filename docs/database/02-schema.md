# Database Schema — DDL Reference

> **Source of truth:** `src/lib/db.ts`, `src/lib/subscriptions.ts`, `src/lib/taxonomy.ts`, `src/lib/audit.ts`
> **DB engine:** SQLite / libSQL (Turso)
> **Last updated:** 2026-07-20
> **Companion doc:** [01-erd.md](./01-erd.md) (Mermaid diagrams)

> **Recent changes (Phase 1–5):** added `processed_events` (webhook dedup with gateway column), `daily_call_counter` (per-day usage), `invoices` + `invoice_counters` (VAT invoices), `enhance_events` (telemetry); expanded `vietqr_payments.status` enum (succeeded/cancelled/failed/expired/refunded) + new `casso_reference` column; expanded `subscriptions` with dunning counter; expanded `audit_log.target_type` to include `invoice`/`order`.

---

## Conventions

- Migrations chạy qua hàm `ensureSchema()` / `ensureBillingSchema()` ở first request
- Tất cả dùng `CREATE TABLE IF NOT EXISTS` (idempotent)
- ALTER TABLE wrap trong try/catch để tolerate "column already exists"
- Tên bảng: snake_case, **plural** (users, prompts, tags, ...)
- Tên cột: snake_case (created_at, user_id, view_count, ...)
- Index: prefix `idx_` cho non-unique, dùng tên bảng + cột
- UNIQUE constraint: prefix `uq_` hoặc inline (chưa dùng prefix ở schema hiện tại)
- FK: luôn specify ON DELETE (CASCADE hoặc SET NULL)

---

## 1. Core schema — `src/lib/db.ts`

### 1.1. `users`

```sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',   -- 'user' | 'admin'
  tokens_used INTEGER NOT NULL DEFAULT 0,
  tokens_quota INTEGER NOT NULL DEFAULT 50000,
  tokens_reset_at TEXT DEFAULT (datetime('now', 'start of month', '+1 month')),
  onboarded_at TEXT,
  last_digest_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | — | Unique user ID |
| `email` | TEXT | UNIQUE, NOT NULL | — | Lowercase email (validated server-side) |
| `name` | TEXT | NULL | NULL | Display name (optional) |
| `password_hash` | TEXT | NOT NULL | — | bcrypt(12) hash; for OAuth users, set to hash of random UUID |
| `role` | TEXT | NOT NULL | `'user'` | `'user'` (default) or `'admin'` (set via `ADMIN_EMAILS` env) |
| `tokens_used` | INTEGER | NOT NULL | `0` | Tokens consumed in current period (monotonic until reset) |
| `tokens_quota` | INTEGER | NOT NULL | `50000` | Monthly quota (plan-tied) |
| `tokens_reset_at` | TEXT | (default ISO) | First day of next month UTC | When to reset `tokens_used` to 0 |
| `onboarded_at` | TEXT | NULL | NULL | Phase 2: first time onboarding completed |
| `last_digest_at` | TEXT | NULL | NULL | Phase 2: last weekly digest send |
| `created_at` | TEXT | DEFAULT now | now() | |
| `updated_at` | TEXT | DEFAULT now | now() | |

**Notes:**
- `email` must be lowercase (Zod schema validates + `toLowerCase()` in API routes)
- `tokens_reset_at` lazy-reset: `getTokenUsage()` checks if `now() > tokens_reset_at` → resets if needed
- `tokens_quota ≥ 10,000,000` is treated as "unlimited" tier (team plan)

---

### 1.2. `prompts`

```sql
CREATE TABLE IF NOT EXISTS prompts (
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
  folder_id INTEGER REFERENCES folders(id) ON DELETE SET NULL,
  deleted_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_prompts_user ON prompts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prompts_public ON prompts(is_public, created_at DESC);
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | — | |
| `user_id` | INTEGER | FK → users(id), NOT NULL | — | ON DELETE CASCADE |
| `slug` | TEXT | UNIQUE, NOT NULL | — | URL-friendly (e.g. `prompt-compiler-design`) |
| `original` | TEXT | NOT NULL | — | User's original input (max 8000) |
| `enhanced` | TEXT | NOT NULL | — | AI-optimized version (max 16000) |
| `changes` | TEXT | NOT NULL | — | JSON: `[{what, why}]`, max 20 items |
| `quality` | TEXT | NOT NULL | — | JSON: `{clarity, specificity, completeness, structure, effectiveness}` each 0-100 |
| `model` | TEXT | NOT NULL | — | `'claude-haiku' \| 'gpt-4o-mini' \| 'gemini-flash'` |
| `framework` | TEXT | NOT NULL | — | `'auto' \| 'costar' \| 'crispe' \| 'risen' \| 'ape'` |
| `language` | TEXT | NOT NULL | — | `'vi' \| 'en'` |
| `persona` | TEXT | NULL | NULL | Optional persona |
| `granularity` | TEXT | NULL | NULL | Optional granularity |
| `output_format` | TEXT | NULL | NULL | Optional output format |
| `is_public` | INTEGER | NOT NULL | `0` | `0` = private, `1` = public (in Gallery) |
| `view_count` | INTEGER | NOT NULL | `0` | Incremented on each gallery view |
| `folder_id` | INTEGER | FK → folders(id), NULL | NULL | ON DELETE SET NULL |
| `deleted_at` | TEXT | NULL | NULL | Soft delete (filter out in queries) |
| `created_at` | TEXT | DEFAULT now | now() | |

**Indexes:**
- `idx_prompts_user ON (user_id, created_at DESC)` — for "My Prompts" page (per-user, newest first)
- `idx_prompts_public ON (is_public, created_at DESC)` — for Gallery (public, newest first)

**Query patterns:**
```sql
-- My prompts (page 1)
SELECT * FROM prompts
WHERE user_id = ? AND deleted_at IS NULL
ORDER BY created_at DESC LIMIT 20;

-- Public gallery
SELECT * FROM prompts
WHERE is_public = 1 AND deleted_at IS NULL
ORDER BY view_count DESC, created_at DESC LIMIT 50;

-- Soft delete
UPDATE prompts SET deleted_at = datetime('now') WHERE id = ? AND user_id = ?;
```

---

## 2. Taxonomy schema — `src/lib/taxonomy.ts`

### 2.1. `tags`

```sql
CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  color TEXT DEFAULT 'gray',
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (user_id, slug)
);
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | — | |
| `user_id` | INTEGER | FK → users(id), NOT NULL | — | ON DELETE CASCADE |
| `slug` | TEXT | NOT NULL, UNIQUE with user_id | — | URL-friendly per user |
| `name` | TEXT | NOT NULL | — | Display name |
| `color` | TEXT | NOT NULL | `'gray'` | Color name (gray/red/orange/...) |
| `created_at` | TEXT | DEFAULT now | now() | |

**Unique:** `(user_id, slug)` — each user has unique tag slugs

---

### 2.2. `prompt_tags` (junction)

```sql
CREATE TABLE IF NOT EXISTS prompt_tags (
  prompt_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL,
  PRIMARY KEY (prompt_id, tag_id),
  FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE CASCADE,
  FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);
```

**Composite PK:** `(prompt_id, tag_id)` — prevents duplicate tag assignments

---

### 2.3. `folders`

```sql
CREATE TABLE IF NOT EXISTS folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  color TEXT DEFAULT 'gray',
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (user_id, slug)
);

-- Add folder_id column to prompts (idempotent)
ALTER TABLE prompts ADD COLUMN folder_id INTEGER REFERENCES folders(id) ON DELETE SET NULL;
ALTER TABLE prompts ADD COLUMN deleted_at TEXT;
```

**Unique:** `(user_id, slug)` — per-user folder slugs

---

## 3. Billing schema — `src/lib/subscriptions.ts` (`ensureBillingSchema()`)

The billing tables are all created by `ensureBillingSchema()` in `src/lib/subscriptions.ts`. They're idempotent and run on every request that touches billing data.

### 3.1. `subscriptions`

```sql
CREATE TABLE IF NOT EXISTS subscriptions (
  user_id INTEGER PRIMARY KEY,
  plan TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'active',
  current_period_end INTEGER,
  stripe_customer_id TEXT, -- LEGACY: retained for historical data; unused
  stripe_subscription_id TEXT, -- LEGACY: retained for historical data; unused
  payment_failed_count INTEGER NOT NULL DEFAULT 0,
  last_payment_failed_at TEXT,
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Idempotent alters for older deployments
ALTER TABLE subscriptions ADD COLUMN payment_failed_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE subscriptions ADD COLUMN last_payment_failed_at TEXT;
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `user_id` | INTEGER | PK, FK → users(id) | — | 1 user ↔ 1 subscription |
| `plan` | TEXT | NOT NULL | `'free'` | `'free' \| 'pro' \| 'team'` |
| `status` | TEXT | NOT NULL | `'active'` | `'active' \| 'canceled' \| 'past_due' \| 'incomplete'` |
| `current_period_end` | INTEGER | NULL | NULL | Legacy gateway period timestamp; not populated by current payment paths |
| `stripe_customer_id` | TEXT | NULL | NULL | LEGACY — retained for historical data compatibility; unused |
| `stripe_subscription_id` | TEXT | NULL | NULL | LEGACY — retained for historical data compatibility; unused |
| `payment_failed_count` | INTEGER | NOT NULL | `0` | **Phase 2 dunning** — increments on `invoice.payment_failed`, resets on `invoice.payment_succeeded` |
| `last_payment_failed_at` | TEXT | NULL | NULL | ISO date of most recent failed payment |
| `updated_at` | TEXT | DEFAULT now | now() | |

**Effective plan calculation:**
```js
const effectivePlan = (sub?.status === 'active' && (sub.plan === 'pro' || sub.plan === 'team'))
  ? sub.plan
  : 'free';
```

**Dunning banner trigger:** `/components/billing/PaymentFailedBanner.tsx` reads `payment_failed_count > 0` and shows the payment-failed notice.

---

### 3.2. `daily_call_counter`

```sql
CREATE TABLE IF NOT EXISTS daily_call_counter (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,    -- 'YYYY-MM-DD' UTC
  calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `user_id` | INTEGER | PK part | — | FK to users (composite PK) |
| `day` | TEXT | PK part | — | Calendar day in UTC; new day starts a fresh count automatically |
| `calls` | INTEGER | NOT NULL | `0` | Number of AI-route calls today |

**Pattern:**
```sql
INSERT INTO daily_call_counter (user_id, day, calls) VALUES (?, ?, 1)
ON CONFLICT(user_id, day) DO UPDATE SET calls = calls + 1
```

`/api/cron/cleanup-payment-tables` prunes rows where `day < (today - 7 days)`.

---

### 3.3. `processed_events` (Phase 2 webhook dedup)

```sql
CREATE TABLE IF NOT EXISTS processed_events (
  event_id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  gateway TEXT DEFAULT 'payos', -- legacy Stripe gateway values remain readable
  processed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_processed_events_gateway ON processed_events(gateway, processed_at DESC);
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `event_id` | TEXT | PK | — | Gateway-prefixed: `payos:<sha256>`, `momo:<orderId>:<transId>`, `vnpay:<txnRef>:<payDate>`, `sepay:<orderId>:<reference>`, `casso:<tid>:<description>`; legacy Stripe IDs remain readable |
| `type` | TEXT | NOT NULL | — | Event type (e.g. `payos.success`, `momo.succeeded`) |
| `gateway` | TEXT | NOT NULL | `'payos'` | One of: `payos`, `momo`, `vnpay`, `sepay`, `casso`; legacy Stripe values remain readable |
| `processed_at` | TEXT | NOT NULL | now() | |

**Usage in webhook handlers:**
```sql
-- Check (cheap, hits PK)
SELECT 1 FROM processed_events WHERE event_id = ?;

-- Record (insert after successful state change)
INSERT OR IGNORE INTO processed_events (event_id, type, gateway) VALUES (?, ?, ?);
```

`/api/cron/cleanup-payment-tables` prunes rows where `processed_at < (today - 90 days)`.

---

### 3.4. `enhance_events`

```sql
CREATE TABLE IF NOT EXISTS enhance_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt_id TEXT REFERENCES prompts(id) ON DELETE SET NULL,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  model TEXT,
  framework TEXT,
  language TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_enhance_events_user_created ON enhance_events(user_id, created_at DESC);
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `id` | TEXT | PK | — | UUID |
| `user_id` | TEXT | FK → users(id), NOT NULL | — | ON DELETE CASCADE |
| `prompt_id` | TEXT | FK → prompts(id), NULL | NULL | ON DELETE SET NULL |
| `tokens_in` | INTEGER | NOT NULL | `0` | Input tokens consumed |
| `tokens_out` | INTEGER | NOT NULL | `0` | Output tokens generated |
| `model` | TEXT | NULL | NULL | AI model used |
| `framework` | TEXT | NULL | NULL | Prompt framework |
| `language` | TEXT | NULL | NULL | Output language |
| `created_at` | TEXT | NOT NULL | now() | |

Used by weekly digest cron (`/api/cron/weekly-digest`) to compute "prompts created" metrics.

---

## 4. Vietnamese payment schema — `src/lib/db.ts`

### 4.1. `vietqr_payments`

```sql
CREATE TABLE IF NOT EXISTS vietqr_payments (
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
  casso_reference TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_vietqr_status ON vietqr_payments(status, created_at DESC);
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | — | |
| `user_id` | INTEGER | FK → users(id), NOT NULL | — | ON DELETE CASCADE |
| `plan` | TEXT | NOT NULL | — | `'pro' \| 'team'` |
| `amount_vnd` | INTEGER | NOT NULL | — | Amount in VND (e.g. 225000 for Pro) |
| `add_info` | TEXT | NOT NULL | — | Bank transfer note (e.g. `PRO PO123456`); reused for Casso `description` matching |
| `order_code` | TEXT | UNIQUE, NOT NULL | — | Unique order code (also stored in add_info) |
| `status` | TEXT | NOT NULL | `'pending'` | `'pending' \| 'confirmed' \| 'succeeded' \| 'cancelled' \| 'failed' \| 'expired' \| 'refunded'` (Phase 4B expanded from `'pending' \| 'confirmed'`) |
| `expires_at` | TEXT | NOT NULL | — | ISO date — QR code expires |
| `confirmed_by` | INTEGER | NULL | NULL | Admin user_id (FK conceptually) |
| `confirmed_at` | TEXT | NULL | NULL | ISO date when admin confirmed |
| `casso_reference` | TEXT | NULL | NULL | **Phase 4B** — Casso bank transaction id when auto-confirmed |
| `created_at` | TEXT | DEFAULT now | now() | |

**Indexes:** `idx_vietqr_status ON (status, created_at DESC)` — for Admin pending list

**Status lifecycle:**
```
pending → succeeded  (PayOS webhook, Casso webhook, admin manual confirm)
pending → confirmed  (legacy admin confirm path — kept for backward compat)
pending → expired    (cron: expires_at < now-1h)
pending → failed     (PayOS non-00 code)
pending → cancelled  (PayOS cancel code)
{any} → refunded      (admin manual VND refund, PayOS refund)
```

`/api/cron/cleanup-payment-tables` flips `pending → expired` for rows past `expires_at`.

---

## 5. Invoice schema (Phase 3)

### 5.1. `invoices`

```sql
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  invoice_number TEXT UNIQUE NOT NULL,
  plan TEXT NOT NULL,
  amount_vnd INTEGER NOT NULL,
  vat_vnd INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'VND',
  status TEXT NOT NULL DEFAULT 'issued',
  issued_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT,
  refunded_at TEXT,
  stripe_invoice_id TEXT, -- LEGACY: retained for historical data; unused
  payos_order_code TEXT,
  pdf_path TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_invoices_user ON invoices(user_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_paid ON invoices(paid_at);
CREATE INDEX IF NOT EXISTS idx_invoices_stripe ON invoices(stripe_invoice_id); -- LEGACY compatibility index
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | — | |
| `user_id` | INTEGER | FK → users(id), NOT NULL | — | ON DELETE CASCADE |
| `invoice_number` | TEXT | UNIQUE, NOT NULL | — | Format `PT-YYYYMM-NNNN` (atomic via `invoice_counters`) |
| `plan` | TEXT | NOT NULL | — | `'free' \| 'pro' \| 'team'` (free upgrades don't write rows) |
| `amount_vnd` | INTEGER | NOT NULL | — | Subtotal before VAT |
| `vat_vnd` | INTEGER | NOT NULL | — | 10% of amount_vnd |
| `currency` | TEXT | NOT NULL | `'VND'` | ISO 4217 |
| `status` | TEXT | NOT NULL | `'issued'` | `'draft' \| 'issued' \| 'paid' \| 'refunded' \| 'void'` |
| `issued_at` | TEXT | NOT NULL | now() | ISO timestamp |
| `paid_at` | TEXT | NULL | NULL | Set when status flips to 'paid' |
| `refunded_at` | TEXT | NULL | NULL | Set when status flips to 'refunded' |
| `stripe_invoice_id` | TEXT | NULL | NULL | LEGACY — retained for historical data compatibility; unused |
| `payos_order_code` | TEXT | NULL | NULL | PayOS orderCode OR VietQR orderCode (reused) |
| `pdf_path` | TEXT | NULL | NULL | Optional local PDF cache (currently PDFs stream inline from `/api/billing/invoice/[id]`) |

**Indexes:**
- `idx_invoices_user (user_id, issued_at DESC)` — "my last 5 invoices" on `/billing`
- `idx_invoices_paid (paid_at)` — monthly MRR query for admin dashboard
- `idx_invoices_stripe (stripe_invoice_id)` — LEGACY compatibility index for historical invoice rows

**Total formula**: `totalVnd = amount_vnd + vat_vnd` (computed on response, not stored).

---

### 5.2. `invoice_counters`

```sql
CREATE TABLE IF NOT EXISTS invoice_counters (
  period TEXT PRIMARY KEY,
  last_seq INTEGER NOT NULL DEFAULT 0
);
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `period` | TEXT | PK | — | Format `YYYY-MM` (UTC month) |
| `last_seq` | INTEGER | NOT NULL | `0` | Monotonic counter — increments via `generateInvoiceNumber()` |

**Usage** (`src/lib/invoice.ts`):
```ts
// Inside withTransaction:
const row = tx.execute('SELECT last_seq FROM invoice_counters WHERE period = ?', [period]);
const next = (row.last_seq ?? 0) + 1;
tx.execute('INSERT INTO invoice_counters (period, last_seq) VALUES (?, ?) ON CONFLICT(period) DO UPDATE SET last_seq = excluded.last_seq', [period, next]);
return `PT-${period}-${String(next).padStart(4, '0')}`;
```

---

## 6. Audit schema — `src/lib/audit.ts`

### 6.1. `audit_log`

```sql
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER,
  actor_email TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  metadata TEXT,
  ip TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_log(target_type, target_id);
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | — | |
| `actor_id` | INTEGER | NULL | NULL | User who acted (FK conceptually) |
| `actor_email` | TEXT | NULL | NULL | Backup if user deleted |
| `action` | TEXT | NOT NULL | — | Event name, e.g. `oauth_login`, `admin_role_change`, `vietqr_confirm_admin`, legacy `stripe_refund_subscription`, `subscription_reconciled`, `invoice.recurring_issued`, `dunning_remind_sent`, `payos_refund`, `vietqr_refund_manual` |
| `target_type` | TEXT | NOT NULL | — | `'user' \| 'prompt' \| 'system' \| 'invoice' \| 'order'` (Phase 3 added `invoice`/`order`) |
| `target_id` | TEXT | NULL | NULL | String ID of target |
| `metadata` | TEXT | NULL | NULL | JSON blob with event-specific data |
| `ip` | TEXT | NULL | NULL | IP address |
| `created_at` | TEXT | DEFAULT now | now() | |

**Indexes:** `idx_audit_target ON (target_type, target_id)` — for "show me all actions on user X"

**Phase 3 actions recorded:**
- `stripe_refund_subscription` (targetType: `invoice`) — LEGACY audit action retained in historical rows
- `payos_refund` (targetType: `order`)
- `vietqr_refund_manual` (targetType: `order`)
- `invoice.recurring_issued` (targetType: `invoice`)
- `dunning_remind_sent` (targetType: `user`)
- `subscription_reconciled` (targetType: `user`)
- `casso_auto_confirm` (targetType: `order`)

---

## 7. Cron schedule reference

| Cron | Schedule | Purpose |
|---|---|---|
| `/api/cron/quota-warning` | `0 9 25 * *` (Vercel) | Email users at ≥85% quota |
| `/api/cron/weekly-digest` | `0 2 * * 0` (Vercel) | Weekly activity digest |
| `/api/cron/cleanup-payment-tables` | (manual) | Expire pending VietQR + GC processed_events + daily_call_counter |
| `/api/cron/issue-monthly-invoices` | `0 9 1 * *` (Vercel, Phase 3) | Recurring invoice issuance |

---

## 8. Migration history

| Version | Date | Change | File |
|---|---|---|---|
| v0.1 | 2026-06-XX | Initial: users + prompts | `src/lib/db.ts` |
| v0.2 | 2026-06-XX | + subscriptions table | `src/lib/subscriptions.ts` |
| v0.3 | 2026-06-XX | + tags, folders, prompt_tags | `src/lib/taxonomy.ts` |
| v0.4 | 2026-06-XX | + users.role, users.tokens_* | `src/lib/subscriptions.ts` |
| v0.5 | 2026-06-XX | + vietqr_payments | `src/lib/db.ts` |
| v0.6 | 2026-06-XX | + audit_log | `src/lib/audit.ts` |
| v0.7 | 2026-07-XX | + prompts.folder_id, deleted_at | `src/lib/taxonomy.ts` |
| v0.8 | 2026-07-XX | + users.onboarded_at, last_digest_at | `src/lib/subscriptions.ts` |
| v0.9 | 2026-07-XX | + daily_call_counter | `src/lib/subscriptions.ts` |
| v0.10 | 2026-07-XX | + enhance_events | `src/lib/subscriptions.ts` |
| **v1.1 Phase 2** | 2026-07-20 | + processed_events (webhook dedup, gateway column, idx) | `src/lib/subscriptions.ts` |
| **v1.2 Phase 2** | 2026-07-20 | + subscriptions.payment_failed_count + last_payment_failed_at | `src/lib/subscriptions.ts` |
| **v1.3 Phase 3** | 2026-07-20 | + invoices + invoice_counters + 3 indexes | `src/lib/subscriptions.ts` |
| **v1.4 Phase 3** | 2026-07-20 | + audit_log.target_type values 'invoice'/'order' | `src/lib/audit.ts` |
| **v1.5 Phase 4B** | 2026-07-20 | + vietqr_payments.casso_reference | `src/lib/subscriptions.ts` |
| **v1.6 Phase 4B** | 2026-07-20 | + vietqr_payments.status enum expansion (Phase 4B added succeeded/cancelled/failed/expired/refunded) | `src/lib/db.ts` |
| **v1.7 Phase 5** | 2026-07-20 | + No new tables — live FX + cache invalidation + Vietnamese font | — |

---

## 9. How to add a new migration

Khi cần thay đổi schema, ví dụ thêm cột mới:

```ts
// In src/lib/db.ts, src/lib/subscriptions.ts, or src/lib/taxonomy.ts
try {
  await db.queryRun(
    'ALTER TABLE prompts ADD COLUMN favorite_count INTEGER NOT NULL DEFAULT 0'
  );
} catch {
  /* column already exists — idempotent */
}
```

**Best practices:**
- Migrations chạy mỗi lần server start → phải idempotent
- Dùng try/catch cho ALTER TABLE (lỗi "duplicate column" là OK)
- Sau khi merge, update `docs/database/01-erd.md` + `02-schema.md` trong cùng PR
- Status enum changes: thêm value mới thì OK (SQLite no-op). Xóa value → migrate data trước.
- Composite indexes (e.g. `(user_id, issued_at DESC)`): drop + recreate nếu cần thay đổi column order

---

## 10. How to read this doc

- Mỗi bảng có section riêng với CREATE TABLE statement + column table
- "Query patterns" subsection cho mỗi bảng lớn (prompts, audit_log, invoices)
- Cascade behavior: xem [01-erd.md § 4](./01-erd.md) — bảng cascade matrix
- Nếu cần ERD visual: xem [01-erd.md](./01-erd.md) có Mermaid diagrams

---

> **Owner:** Tech lead · **Reviewers:** Backend devs · **Cadence:** Update on any schema change
