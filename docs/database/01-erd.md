gửi# Database ERD — Mermaid Diagrams

> **Source of truth** for Prompt Optimizer's data model. Generated from `src/lib/db.ts`, `src/lib/subscriptions.ts`, `src/lib/taxonomy.ts`, `src/lib/audit.ts`.
> **Last updated:** 2026-07-07 · **Status:** Live · **DB engine:** libSQL / Turso (SQLite-compatible)

---

## 1. Conceptual ERD (Mermaid `erDiagram`)

Mức tổng quan — phù hợp để present cho stakeholders và onboard dev mới.

```mermaid
erDiagram
    USERS ||--o{ PROMPTS : "owns"
    USERS ||--o{ TAGS : "creates"t
    USERS ||--o{ FOLDERS : "creates"
    USERS ||--o| SUBSCRIPTIONS : "has"
    USERS ||--o{ VIETQR_PAYMENTS : "initiates"
    USERS ||--o{ AUDIT_LOG : "performs"![alt text](image.png)
    USERS ||--o{ PROMPTS : "publishes (is_public)"
    PROMPTS ||--o{ PROMPT_TAGS : "tagged"
    TAGS ||--o{ PROMPT_TAGS : "applied"
    FOLDERS ||--o{ PROMPTS : "organizes"
    SUBSCRIPTIONS ||--|| USERS : "belongs to"

    USERS {
        int id PK
        text email UK
        text name
        text password_hash
        text role "user|admin"
        int tokens_used
        int tokens_quota
        text tokens_reset_at
        timestamp created_at
        timestamp updated_at
    }

    PROMPTS {
        int id PK
        int user_id FK
        text slug UK
        text original
        text enhanced
        text changes "JSON array"
        text quality "JSON 5-dim"
        text model
        text framework
        text language
        text persona
        text granularity
        text output_format
        int is_public "0|1"
        int view_count
        int folder_id FK "nullable"
        text deleted_at "soft delete"
        timestamp created_at
    }

    TAGS {
        int id PK
        int user_id FK
        text slug
        text name
        text color "default gray"
        timestamp created_at
    }

    PROMPT_TAGS {
        int prompt_id PK_FK
        int tag_id PK_FK
    }

    FOLDERS {
        int id PK
        int user_id FK
        text name
        text slug
        text color
        timestamp created_at
    }

    SUBSCRIPTIONS {
        int user_id PK_FK
        text plan "free|pro|team"
        text status "active|canceled|past_due|incomplete"
        int current_period_end "unix ts"
        text stripe_customer_id
        text stripe_subscription_id
        timestamp updated_at
    }

    VIETQR_PAYMENTS {
        int id PK
        int user_id FK
        text plan
        int amount_vnd
        text add_info
        text order_code UK
        text status "pending|confirmed"
        text expires_at
        int confirmed_by
        text confirmed_at
        timestamp created_at
    }

    AUDIT_LOG {
        int id PK
        int actor_id
        text actor_email
        text action
        text target_type "user|prompt|system"
        text target_id
        text metadata "JSON"
        text ip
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
    USERS ||--o{ AUDIT_LOG : "performs (actor_id NULL = system)"
    PROMPTS ||--o{ PROMPT_TAGS : "M:N junction"
    TAGS ||--o{ PROMPT_TAGS : "M:N junction"
    FOLDERS ||--o{ PROMPTS : "ON DELETE SET NULL"
    SUBSCRIPTIONS ||--|| USERS : "PK=user_id"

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
        text stripe_customer_id "nullable"
        text stripe_subscription_id "nullable"
        timestamp updated_at "default now()"
    }

    VIETQR_PAYMENTS {
        int id PK "AUTOINCREMENT"
        int user_id FK "NOT NULL, ON DELETE CASCADE"
        text plan "NOT NULL, pro|team"
        int amount_vnd "NOT NULL"
        text add_info "NOT NULL, transfer note"
        text order_code UK "NOT NULL"
        text status "NOT NULL, default 'pending', values: pending|confirmed"
        text expires_at "NOT NULL, ISO date"
        int confirmed_by "nullable, FK to users.id conceptually"
        text confirmed_at "ISO date, nullable"
        timestamp created_at "default now()"
        text __index__ "idx_vietqr_status (status, created_at DESC)"
    }

    AUDIT_LOG {
        int id PK "AUTOINCREMENT"
        int actor_id "nullable, FK conceptually"
        text actor_email "nullable, backup if user deleted"
        text action "NOT NULL, e.g. oauth_login, admin_role_change, vietqr_confirm"
        text target_type "NOT NULL, values: user|prompt|system"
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
| `users` | `audit_log` | 1:N (actor) | `actor_id` (nullable) | (SET NULL) |
| `folders` | `prompts` | 1:N | `folder_id` (nullable) | SET NULL |
| `prompts` | `prompt_tags` | 1:N | `prompt_id` | CASCADE |
| `tags` | `prompt_tags` | 1:N | `tag_id` | CASCADE |

---

## 4. Cascade behavior matrix

Khi xóa 1 `users` row, tất cả dữ liệu liên quan sẽ bị cascade theo:

| Action | CASCADE | SET NULL | No effect |
|---|---|---|---|
| DELETE `users(id=5)` | prompts, tags, folders, vietqr_payments, subscriptions | audit_log.actor_id (if set) | — |
| DELETE `folders(id=3)` | — | prompts.folder_id (if set) | — |
| DELETE `prompts(id=10)` | prompt_tags | — | — |
| DELETE `tags(id=7)` | prompt_tags | — | — |

---

## 5. Storage growth estimates (Turso)

Giả định 10K MAU, mỗi user tạo ~50 prompt/tháng, mỗi prompt ~5KB JSON.

```mermaid
xychart-beta
    title "Storage growth over 12 months (10K MAU)"
    x-axis "Month" [M1, M3, M6, M9, M12]
    y-axis "Storage (GB)" 0 --> 100
    line "Total" [1, 6, 18, 35, 60]
    line "prompts (80%)" [0.8, 4.8, 14.4, 28, 48]
    line "users + metadata (20%)" [0.2, 1.2, 3.6, 7, 12]
```

| Time | prompts | users/metadata | Total | Turso tier |
|---|---|---|---|---|
| M1 | 0.8 GB | 0.2 GB | 1 GB | Free (9 GB) |
| M3 | 4.8 GB | 1.2 GB | 6 GB | Free |
| M6 | 14.4 GB | 3.6 GB | 18 GB | **Scale ($29/mo, 9 GB + 1B rows)** |
| M9 | 28 GB | 7 GB | 35 GB | Scale |
| M12 | 48 GB | 12 GB | 60 GB | Scale + consider Enterprise |

**Recommendation:** Upgrade to Turso Scale khi đạt ~4-5 tháng (khi storage > 5 GB).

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
    commit id: "v0.7" tag: "current"
```

Mỗi lần migration dùng `CREATE TABLE IF NOT EXISTS` (idempotent) hoặc `ALTER TABLE ... ADD COLUMN` wrapped trong try/catch (ignore lỗi "column already exists").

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
| User's tags | `SELECT * FROM tags WHERE user_id = ? ORDER BY name` | (no index — table scan OK for small N) |
| User's pending VietQR | `SELECT * FROM vietqr_payments WHERE user_id = ? AND status = 'pending' ORDER BY created_at DESC` | idx_vietqr_status |
| Admin recent actions on a user | `SELECT * FROM audit_log WHERE target_type = 'user' AND target_id = ? ORDER BY created_at DESC LIMIT 50` | idx_audit_target |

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
