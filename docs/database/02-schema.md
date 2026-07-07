# Database Schema — DDL Reference

> **Source of truth:** `src/lib/db.ts`, `src/lib/subscriptions.ts`, `src/lib/taxonomy.ts`, `src/lib/audit.ts`
> **DB engine:** SQLite / libSQL (Turso)
> **Last updated:** 2026-07-07
> **Companion doc:** [01-erd.md](./01-erd.md) (Mermaid diagrams)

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

## 2. Billing schema — `src/lib/subscriptions.ts`

### 2.1. `subscriptions`

```sql
CREATE TABLE IF NOT EXISTS subscriptions (
  user_id INTEGER PRIMARY KEY,
  plan TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'active',
  current_period_end INTEGER,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

**Columns:**

| Column | Type | Constraint | Default | Description |
|---|---|---|---|---|
| `user_id` | INTEGER | PK, FK → users(id) | — | 1 user ↔ 1 subscription |
| `plan` | TEXT | NOT NULL | `'free'` | `'free' \| 'pro' \| 'team'` |
| `status` | TEXT | NOT NULL | `'active'` | `'active' \| 'canceled' \| 'past_due' \| 'incomplete'` |
| `current_period_end` | INTEGER | NULL | NULL | Unix timestamp |
| `stripe_customer_id` | TEXT | NULL | NULL | Stripe customer ID |
| `stripe_subscription_id` | TEXT | NULL | NULL | Stripe subscription ID |
| `updated_at` | TEXT | DEFAULT now | now() | |

**Effective plan calculation:**
```js
const effectivePlan = (sub?.status === 'active' && (sub.plan === 'pro' || sub.plan === 'team'))
  ? sub.plan
  : 'free';
```

---

## 3. Taxonomy schema — `src/lib/taxonomy.ts`

### 3.1. `tags`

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

### 3.2. `prompt_tags` (junction)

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

### 3.3. `folders`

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
| `add_info` | TEXT | NOT NULL | — | Bank transfer note (e.g. `PRO PO123456`) |
| `order_code` | TEXT | UNIQUE, NOT NULL | — | Unique order code (also in add_info) |
| `status` | TEXT | NOT NULL | `'pending'` | `'pending' \| 'confirmed'` |
| `expires_at` | TEXT | NOT NULL | — | ISO date — QR code expires |
| `confirmed_by` | INTEGER | NULL | NULL | Admin user_id (FK conceptually) |
| `confirmed_at` | TEXT | NULL | NULL | ISO date when admin confirmed |
| `created_at` | TEXT | DEFAULT now | now() | |

**Indexes:** `idx_vietqr_status ON (status, created_at DESC)` — for Admin pending list

**Flow:**
```
1. User clicks Upgrade → POST /api/billing/vietqr-checkout
   → INSERT INTO vietqr_payments (status='pending')
   → Returns QR code + addInfo
2. User scans QR + transfers
3. Admin sees money in bank app
4. Admin clicks Confirm in /admin/vietqr
   → POST /api/admin/billing/confirm-vietqr
   → UPDATE vietqr_payments SET status='confirmed', confirmed_by=?, confirmed_at=?
   → UPDATE users.tokens_quota via setUserPlan
```

---

## 5. Audit schema — `src/lib/audit.ts`

### 5.1. `audit_log`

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
| `action` | TEXT | NOT NULL | — | Event name: `oauth_login`, `admin_role_change`, `vietqr_confirm`, ... |
| `target_type` | TEXT | NOT NULL | — | `'user' \| 'prompt' \| 'system'` |
| `target_id` | TEXT | NULL | NULL | String ID of target |
| `metadata` | TEXT | NULL | NULL | JSON blob with event-specific data |
| `ip` | TEXT | NULL | NULL | IP address |
| `created_at` | TEXT | DEFAULT now | now() | |

**Indexes:** `idx_audit_target ON (target_type, target_id)` — for "show me all actions on user X"

---

## 6. Migration history

| Version | Date | Change | File |
|---|---|---|---|
| v0.1 | 2026-06-XX | Initial: users + prompts | `src/lib/db.ts` |
| v0.2 | 2026-06-XX | + subscriptions table | `src/lib/subscriptions.ts` |
| v0.3 | 2026-06-XX | + tags, folders, prompt_tags | `src/lib/taxonomy.ts` |
| v0.4 | 2026-06-XX | + users.role, users.tokens_* | `src/lib/subscriptions.ts` |
| v0.5 | 2026-06-XX | + vietqr_payments | `src/lib/db.ts` |
| v0.6 | 2026-06-XX | + audit_log | `src/lib/audit.ts` |
| v0.7 | 2026-07-XX | + prompts.folder_id, deleted_at | `src/lib/taxonomy.ts` |

---

## 7. How to add a new migration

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

---

## 8. How to read this doc

- Mỗi bảng có section riêng với CREATE TABLE statement + column table
- "Query patterns" subsection cho mỗi bảng lớn (prompts, audit_log)
- Cascade behavior: xem [01-erd.md § 4](./01-erd.md) — bảng cascade matrix
- Nếu cần ERD visual: xem [01-erd.md](./01-erd.md) có Mermaid diagrams

---

> **Owner:** Tech lead · **Reviewers:** Backend devs · **Cadence:** Update on any schema change
