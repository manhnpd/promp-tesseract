# Database ERD — Mermaid Diagrams

> **Source of truth** for PrompTesseract's data model. Generated from `src/lib/db.ts`, `src/lib/subscriptions.ts`, `src/lib/taxonomy.ts`, `src/lib/audit.ts`.
> **Last updated:** 2026-07-20 · **Status:** Live · **DB engine:** libSQL / Turso (SQLite-compatible)

> **Recent changes (Phase 1–4):** added `processed_events` (webhook dedup), `daily_call_counter` (per-day usage), `invoices` + `invoice_counters` (VAT invoices); expanded `vietqr_payments.status` enum (succeeded/cancelled/failed/expired/refunded) + new `casso_reference` column; expanded `subscriptions` with dunning counter; expanded `audit_log.target_type` to include `invoice`/`order`.

---

## 1. Conceptual ERD (Mermaid `erDiagram`)

Mức tổng quan — phù hợp để present cho stakeholders và onboard dev mới.

```mermaid
erDiagram
    USERS ||--o{ PROMPTS : "owns"
    USERS ||--o{ TAGS : "creates"
    USERS ||--o{ FOLDERS : "creates"
    USERS ||--o| SUBSCRIPTIONS : "has"
    USERS ||--o{ VIETQR_PAYMENTS : "initiates"
    USERS ||--o{ INVOICES : "receives"
    USERS ||--o{ ENHANCE_EVENTS : "generates"
    USERS ||--o{ DAILY_CALL_COUNTER : "consumes"
    USERS ||--o{ AUDIT_LOG : "performs"

    PROMPTS ||--o{ PROMPT_TAGS : "tagged"
    TAGS ||--o{ PROMPT_TAGS : "applied"
    FOLDERS ||--o{ PROMPTS : "organizes"
    SUBSCRIPTIONS ||--|| USERS : "belongs to"

    USERS {
        int id PK
        text email UK
        text name
        text role "user|admin"
        int tokens_used
        int tokens_quota
        text tokens_reset_at
        timestamp created_at
    }

    PROMPTS {
        int id PK
        int user_id FK
        text slug UK
        text original
        text enhanced
        text changes "JSON"
        text quality "JSON 5-dim"
        text model
        text framework
        text language
        int is_public
    }

    SUBSCRIPTIONS {
        int user_id PK_FK
        text plan "free|pro|team"
        text status "active|canceled|past_due|incomplete"
        int current_period_end
        text stripe_customer_id "LEGACY — retained for historical data; unused"
        text stripe_subscription_id "LEGACY — retained for historical data; unused"
        int payment_failed_count "dunning"
        text last_payment_failed_at
    }

    VIETQR_PAYMENTS {
        int id PK
        int user_id FK
        text plan
        int amount_vnd
        text add_info
        text order_code UK
        text status "pending|succeeded|confirmed|cancelled|failed|expired|refunded"
        text casso_reference "Casso auto-confirm txn id"
        text expires_at
    }

    INVOICES {
        int id PK
        int user_id FK
        text invoice_number UK "PT-YYYYMM-NNNN"
        text plan
        int amount_vnd "subtotal before VAT"
        int vat_vnd "10% of amount_vnd"
        text currency "default VND"
        text status "draft|issued|paid|refunded|void"
        text issued_at
        text paid_at
        text refunded_at
        text stripe_invoice_id "LEGACY — retained for historical data; unused"
        text payos_order_code
    }

    INVOICE_COUNTERS {
        text period PK "YYYY-MM"
        int last_seq "monotonic"
    }

    PROCESSED_EVENTS {
        text event_id PK "payos:sha256|vnpay:txnRef:payDate|...; legacy Stripe event IDs remain for compatibility"
        text type
        text gateway "payos|momo|vnpay|sepay|casso; legacy Stripe values remain for compatibility"
        timestamp processed_at
    }

    DAILY_CALL_COUNTER {
        int user_id PK_FK
        text day PK "YYYY-MM-DD UTC"
        int calls
    }

    ENHANCE_EVENTS {
        text id PK
        int user_id FK
        text prompt_id FK
        int tokens_in
        int tokens_out
        text model
        text framework
    }

    AUDIT_LOG {
        int id PK
        int actor_id
        text action
        text target_type "user|prompt|system|invoice|order"
        text target_id
        text metadata "JSON"
        timestamp created_at
    }
```

---

## 2. Logical ERD — chi tiết với indexes (Mermaid)

Mức chi tiết — dùng cho implementation và code review. Bao gồm indexes và constraints.

```mermaid
erDiagram
    USERS ||--o{ PROMPTS : "owns"
    USERS ||--o{ TAGS : "owns (UNIQUE user_id+slug)"
    USERS ||--o{ FOLDERS : "owns (UNIQUE user_id+slug)"
    USERS ||--o| SUBSCRIPTIONS : "1:1"
    USERS ||--o{ VIETQR_PAYMENTS : "initiates"
    USERS ||--o{ INVOICES : "receives"
    USERS ||--o{ ENHANCE_EVENTS : "telemetry"
    USERS ||--o{ DAILY_CALL_COUNTER : "rate-limit"
    USERS ||--o{ AUDIT_LOG : "performs (actor_id NULL = system)"
    PROMPTS ||--o{ PROMPT_TAGS : "M:N junction"
    TAGS ||--o{ PROMPT_TAGS : "M:N junction"
    FOLDERS ||--o{ PROMPTS : "ON DELETE SET NULL"
    SUBSCRIPTIONS ||--|| USERS : "PK=user_id"
    INVOICE_COUNTERS ||--o{ INVOICES : "1:N by period"

    USERS {
        int id PK "AUTOINCREMENT"
        text email UK "NOT NULL, lowercase"
        text name "nullable"
        text password_hash "NOT NULL, bcrypt"
        text role "default 'user', values: user|admin"
        int tokens_used "default 0, monotonic within month"
        int tokens_quota "default 50000, plan-tied"
        text tokens_reset_at "ISO date, default 1st of next month"
        timestamp created_at "default now()"
        timestamp updated_at "default now()"
    }

    PROMPTS {
        int id PK "AUTOINCREMENT"
        int user_id FK "NOT NULL, ON DELETE CASCADE"
        text slug UK "URL-friendly, derived from enhanced"
        text original "max 8000 chars"
        text enhanced "max 16000 chars"
        text changes "JSON: [{what, why}], max 20 items"
        text quality "JSON: {clarity, specificity, completeness, structure, effectiveness}, 0-100 each"
        text model "claude-haiku|gpt-4o-mini|gemini-flash"
        text framework "auto|costar|crispe|risen|ape"
        text language "vi|en"
        text persona "general|expert|developer|marketer|teacher|analyst|creative|support (nullable)"
        text granularity "minimal|moderate|rewrite (nullable)"
        text output_format "markdown|paragraph|bullet|numbered|table|json|code (nullable)"
        int is_public "0|1, default 0"
        int view_count "default 0"
        int folder_id FK "nullable, ON DELETE SET NULL"
        text deleted_at "soft delete timestamp, nullable"
        timestamp created_at "default now()"
        text __index__ "idx_prompts_user (user_id, created_at DESC)"
        text __index__ "idx_prompts_public (is_public, created_at DESC)"
    }

    TAGS {
        int id PK "AUTOINCREMENT"
        int user_id FK "NOT NULL, ON DELETE CASCADE"
        text slug "NOT NULL"
        text name "NOT NULL"
        text color "default 'gray'"
        timestamp created_at "default now()"
        text __unique__ "(user_id, slug)"
    }

    PROMPT_TAGS {
        int prompt_id PK_FK "NOT NULL, ON DELETE CASCADE"
        int tag_id PK_FK "NOT NULL, ON DELETE CASCADE"
        text __primary_key__ "(prompt_id, tag_id)"
    }

    FOLDERS {
        int id PK "AUTOINCREMENT"
        int user_id FK "NOT NULL, ON DELETE CASCADE"
        text name "NOT NULL"
        text slug "NOT NULL"
        text color "default 'gray'"
        timestamp created_at "default now()"
        text __unique__ "(user_id, slug)"
    }

    SUBSCRIPTIONS {
        int user_id PK_FK "PK = user_id, 1:1 with users"
        text plan "NOT NULL, default 'free', values: free|pro|team"
        text status "NOT NULL, default 'active', values: active|canceled|past_due|incomplete"
        int current_period_end "unix timestamp, nullable"
        text stripe_customer_id "nullable — LEGACY; retained for historical data, unused"
        text stripe_subscription_id "nullable — LEGACY; retained for historical data, unused"
        int payment_failed_count "NOT NULL, default 0 — dunning counter (Phase 2)"
        text last_payment_failed_at "ISO date, nullable — set on every invoice.payment_failed"
        timestamp updated_at "default now()"
    }

    VIETQR_PAYMENTS {
        int id PK "AUTOINCREMENT"
        int user_id FK "NOT NULL, ON DELETE CASCADE"
        text plan "NOT NULL, pro|team"
        int amount_vnd "NOT NULL"
        text add_info "NOT NULL, transfer note"
        text order_code UK "NOT NULL — also PayOS orderCode"
        text status "NOT NULL, default 'pending', values: pending|confirmed|succeeded|cancelled|failed|expired|refunded"
        text expires_at "NOT NULL, ISO date"
        int confirmed_by "nullable, admin user id"
        text confirmed_at "ISO date, nullable"
        text casso_reference "Casso bank transaction id, nullable (Phase 4B)"
        timestamp created_at "default now()"
        text __index__ "idx_vietqr_status (status, created_at DESC)"
    }

    INVOICES {
        int id PK "AUTOINCREMENT"
        int user_id FK "NOT NULL, ON DELETE CASCADE"
        text invoice_number UK "NOT NULL, format PT-YYYYMM-NNNN"
        text plan "NOT NULL, free|pro|team"
        int amount_vnd "NOT NULL — subtotal before VAT"
        int vat_vnd "NOT NULL — 10% of amount_vnd"
        text currency "NOT NULL, default 'VND'"
        text status "NOT NULL, default 'issued', values: draft|issued|paid|refunded|void"
        text issued_at "NOT NULL, default now()"
        text paid_at "ISO date, nullable"
        text refunded_at "ISO date, nullable"
        text stripe_invoice_id "nullable, indexed — LEGACY; retained for historical data, unused"
        text payos_order_code "nullable — PayOS / VietQR order code"
        text pdf_path "nullable — local PDF cache (Phase 3 streams inline)"
        text __index__ "idx_invoices_user (user_id, issued_at DESC)"
        text __index__ "idx_invoices_paid (paid_at)"
        text __index__ "idx_invoices_stripe (legacy stripe_invoice_id; retained for compatibility)"
    }

    INVOICE_COUNTERS {
        text period PK "NOT NULL, format YYYY-MM"
        int last_seq "NOT NULL, default 0 — monotonic per UTC month"
    }

    PROCESSED_EVENTS {
        text event_id PK "NOT NULL — gateway-prefixed: payos:sha256 | momo:orderId:transId | vnpay:txnRef:payDate | sepay:orderId:reference | casso:tid:description; legacy Stripe IDs retained"
        text type "NOT NULL — e.g. payos.success, momo.succeeded"
        text gateway "NOT NULL, default 'payos', values: payos|momo|vnpay|sepay|casso; legacy Stripe values retained"
        timestamp processed_at "NOT NULL, default now()"
        text __index__ "idx_processed_events_gateway (gateway, processed_at DESC)"
    }

    DAILY_CALL_COUNTER {
        int user_id PK_FK "NOT NULL"
        text day PK "NOT NULL, YYYY-MM-DD UTC — implicit reset on day rollover"
        int calls "NOT NULL, default 0 — incremented per AI route call"
    }

    ENHANCE_EVENTS {
        text id PK "uuid"
        int user_id FK "NOT NULL, ON DELETE CASCADE"
        text prompt_id FK "nullable, ON DELETE SET NULL"
        int tokens_in "default 0"
        int tokens_out "default 0"
        text model "nullable"
        text framework "nullable"
        text language "nullable"
        timestamp created_at "NOT NULL, default now()"
        text __index__ "idx_enhance_events_user_created (user_id, created_at DESC)"
    }

    AUDIT_LOG {
        int id PK "AUTOINCREMENT"
        int actor_id "nullable, FK conceptually"
        text actor_email "nullable, backup if user deleted"
        text action "NOT NULL, e.g. oauth_login, vietqr_confirm_admin, legacy stripe_refund_subscription, subscription_reconciled, invoice.recurring_issued, dunning_remind_sent, payos_refund, vietqr_refund_manual"
        text target_type "NOT NULL, values: user|prompt|system|invoice|order (Phase 3 added invoice+order)"
        text target_id "string ID, nullable"
        text metadata "JSON blob, nullable"
        text ip "nullable"
        timestamp created_at "default now()"
        text __index__ "idx_audit_target (target_type, target_id)"
    }
```

---

## 3. Relationship cardinality cheat-sheet

Bảng tóm tắt mối quan hệ — dễ tra cứu nhanh.

| Parent | Child | Cardinality | FK name | ON DELETE |
|---|---|---|---|---|
| `users` | `prompts` | 1:N | `user_id` | CASCADE |
| `users` | `tags` | 1:N | `user_id` | CASCADE |
| `users` | `folders` | 1:N | `user_id` | CASCADE |
| `users` | `subscriptions` | 1:1 | `user_id` (PK) | (CASCADE) |
| `users` | `vietqr_payments` | 1:N | `user_id` | CASCADE |
| `users` | `invoices` | 1:N | `user_id` | CASCADE |
| `users` | `enhance_events` | 1:N | `user_id` | CASCADE |
| `users` | `daily_call_counter` | 1:N | `user_id` (PK part) | CASCADE |
| `users` | `audit_log` | 1:N (actor) | `actor_id` (nullable) | (SET NULL) |
| `folders` | `prompts` | 1:N | `folder_id` (nullable) | SET NULL |
| `prompts` | `prompt_tags` | 1:N | `prompt_id` | CASCADE |
| `tags` | `prompt_tags` | 1:N | `tag_id` | CASCADE |
| `invoice_counters` | `invoices` | 1:N by period | (no FK — counter incremented atomically) | — |

---

## 4. Cascade behavior matrix

Khi xóa 1 `users` row, tất cả dữ liệu liên quan sẽ bị cascade theo:

| Action | CASCADE | SET NULL | No effect |
|---|---|---|---|
| DELETE `users(id=5)` | prompts, tags, folders, vietqr_payments, subscriptions, invoices, enhance_events, daily_call_counter | audit_log.actor_id (if set), prompts.folder_id (if set) | processed_events (no FK), invoice_counters (no FK), audit_log rows where actor_id is NULL |
| DELETE `folders(id=3)` | — | prompts.folder_id (if set) | — |
| DELETE `prompts(id=10)` | prompt_tags, enhance_events.prompt_id | enhance_events.prompt_id | — |

---

## 5. Storage growth estimates (Turso)

Giả định 10K MAU, mỗi user tạo ~50 prompt/tháng, mỗi prompt ~5KB JSON. Bao gồm cả invoices + processed_events + daily_call_counter (Phase 1-3 thêm vào).

```mermaid
xychart-beta
    title "Storage growth over 12 months (10K MAU)"
    x-axis "Month" [M1, M3, M6, M9, M12]
    y-axis "Storage (GB)" 0 --> 100
    line "Total" [1.2, 6.5, 19.5, 37, 63]
    line "prompts (75%)" [0.8, 4.8, 14.4, 28, 48]
    line "users + metadata (15%)" [0.18, 1.1, 3, 6.5, 11.5]
    line "billing tables (10%)" [0.22, 0.6, 2.1, 2.5, 3.5]
```

| Time | prompts | users/metadata | billing (invoices, dedup, audit) | Total | Turso tier |
|---|---|---|---|---|---|
| M1 | 0.8 GB | 0.2 GB | 0.2 GB | 1.2 GB | Free (9 GB) |
| M3 | 4.8 GB | 1.1 GB | 0.6 GB | 6.5 GB | Free |
| M6 | 14.4 GB | 3.0 GB | 2.1 GB | 19.5 GB | **Scale ($29/mo, 9 GB + 1B rows)** |
| M9 | 28.0 GB | 6.5 GB | 2.5 GB | 37.0 GB | Scale |
| M12 | 48.0 GB | 11.5 GB | 3.5 GB | 63.0 GB | Scale + consider Enterprise |

**Recommendation:** Upgrade to Turso Scale khi đạt ~4-5 tháng (khi storage > 5 GB). The new billing tables add ~10% overhead but stay bounded thanks to Phase 2 GC cron (`/api/cron/cleanup-payment-tables`).

---

## 6. Migration history

Các lần thay đổi schema theo thời gian (chronological):

```mermaid
gitGraph
    commit id: "v0.1" tag: "users + prompts"
    commit id: "v0.2" tag: "+ subs"
    commit id: "v0.3" tag: "+ tags + folders"
    commit id: "v0.4" tag: "+ role + tokens_quota"
    commit id: "v0.5" tag: "+ vietqr_payments"
    commit id: "v0.6" tag: "+ audit_log"
    commit id: "v0.7" tag: "+ enhance_events"
    commit id: "v0.8" tag: "+ daily_call_counter"
    commit id: "v0.9 Phase 2" tag: "+ processed_events (webhook dedup)"
    commit id: "v1.0 Phase 2" tag: "+ subscriptions.payment_failed_count"
    commit id: "v1.1 Phase 3" tag: "+ invoices + invoice_counters"
    commit id: "v1.2 Phase 3" tag: "audit_log.target_type += invoice,order"
    commit id: "v1.3 Phase 4B" tag: "+ vietqr_payments.casso_reference"
    commit id: "v1.4 Phase 4B" tag: "current"
```

Mỗi lần migration dùng `CREATE TABLE IF NOT EXISTS` (idempotent) hoặc `ALTER TABLE ... ADD COLUMN` wrapped trong try/catch (ignore lỗi "column already exists"). `ensureBillingSchema()` in `src/lib/subscriptions.ts` is the single migration entry point and runs on every request that touches billing.

---

## 7. Query patterns index

Các câu query thường gặp — index cho dev.

| Use case | SQL | Index hit |
|---|---|---|
| Login | `SELECT * FROM users WHERE email = ?` | PK + UNIQUE(email) |
| My prompts (page 1) | `SELECT * FROM prompts WHERE user_id = ? ORDER BY created_at DESC LIMIT 20` | idx_prompts_user |
| Public gallery | `SELECT * FROM prompts WHERE is_public = 1 AND deleted_at IS NULL ORDER BY view_count DESC, created_at DESC LIMIT 50` | idx_prompts_public |
| Token quota check | `SELECT tokens_used, tokens_quota, tokens_reset_at FROM users WHERE id = ?` | PK |
| Atomic quota increment | `UPDATE users SET tokens_used = tokens_used + ? WHERE id = ? AND (tokens_quota >= 10000000 OR tokens_used + ? <= tokens_quota)` | PK |
| Reset quota (lazy) | `UPDATE users SET tokens_used = 0, tokens_reset_at = ? WHERE id = ? AND tokens_reset_at <= ?` | PK |
| Daily call check | `SELECT calls FROM daily_call_counter WHERE user_id = ? AND day = ?` | PK (user_id, day) |
| Atomic daily increment | `INSERT INTO daily_call_counter (user_id, day, calls) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET calls = calls + 1` | PK |
| Webhook dedup check | `SELECT 1 FROM processed_events WHERE event_id = ?` | PK |
| Webhook dedup record | `INSERT OR IGNORE INTO processed_events (event_id, type, gateway) VALUES (?, ?, ?)` | PK |
| User's recent invoices | `SELECT * FROM invoices WHERE user_id = ? ORDER BY issued_at DESC LIMIT 5` | idx_invoices_user |
| Generate next invoice number | `SELECT last_seq FROM invoice_counters WHERE period = ?` (then UPSERT) | PK |
| Admin dashboard MRR | `SELECT SUM(amount_vnd + vat_vnd) FROM invoices WHERE status='paid' AND paid_at >= ?` | idx_invoices_paid |
| Dunning queue | `SELECT s.user_id, u.email, s.payment_failed_count FROM subscriptions s JOIN users u ON u.id=s.user_id WHERE s.payment_failed_count > 0 ORDER BY s.payment_failed_count DESC` | PK (subscriptions) |
| User's pending VietQR | `SELECT * FROM vietqr_payments WHERE user_id = ? AND status = 'pending' ORDER BY created_at DESC` | idx_vietqr_status |
| Casso auto-confirm lookup | `SELECT * FROM vietqr_payments WHERE add_info LIKE ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1` | idx_vietqr_status |
| Admin recent actions on a user | `SELECT * FROM audit_log WHERE target_type = ? AND target_id = ? ORDER BY created_at DESC LIMIT 50` | idx_audit_target |

---

## 8. How to read this doc

- **Mermaid blocks** render in GitHub, GitLab, VS Code preview, and most modern Markdown viewers
- If your viewer doesn't support Mermaid, copy the code into https://mermaid.live
- Update this file whenever a table is added/removed/renamed
- For DDL-level detail, see `02-schema.md` (DDL reference) and `../../src/lib/db.ts` (source of truth)
- For ERD-as-code, this file is the canonical version

---

## 9. Related docs

- `01-overview.md` (in `docs/architecture/`) — full project overview
- `02-schema.md` (in `docs/database/`) — raw DDL reference
- `01-overview.md` § 2.5 — Data model summary
- `01-overview.md` § 4.3 — Future roadmap
- `001-accountmenu-rebuild.md` (in `docs/decisions/`) — example ADL

---

> **Owner:** Tech lead · **Reviewers:** PM + Senior engineers · **Cadence:** Update on any schema change · **PR check:** ERD must be updated in same PR as schema migration
